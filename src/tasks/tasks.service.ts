// src/tasks/tasks.service.ts

import { NotificationsService } from '../notifications/notifications.service.js';
import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AssignTaskDto } from './dto/assign-task.dto.js';
import type { CreateCommentDto } from './dto/create-comment.dto.js';
import type { CreateTaskDto } from './dto/create-task.dto.js';
import type { FilterTasksDto, TicketStatusDto } from './dto/filter-tasks.dto.js';
import type { RateTaskDto } from './dto/rate-task.dto.js';
import type { UpdateTaskStatusDto } from './dto/update-task-status.dto.js';

// review: Máquina de estados estricta (CERRADO es estado final y no puede reabrirse)
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  ABIERTO: ['EN_PROCESO'],
  EN_PROCESO: ['RESUELTO'],
  RESUELTO: ['CERRADO', 'EN_PROCESO'],
  CERRADO: [],
};

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // review: Registra cada evento crítico en ticket_histories (soporta cliente transaccional tx.orm)
  private async logHistory(
    params: {
      ticketId: string;
      actorId: string;
      action: string;
      field?: string;
      oldValue?: string | null;
      newValue?: string | null;
      metadata?: Record<string, unknown>;
    },
    ormClient: PrismaService['orm'] = this.prisma.orm,
  ) {
    await ormClient.public.TicketHistory.create({
      ticketId: params.ticketId,
      actorId: params.actorId,
      action: params.action,
      field: params.field ?? null,
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      metadata: (params.metadata as never) ?? null,
    });
  }

  // review: US-19 y US-20 · Delega la notificación al canal desacoplado (BD + SMTP)
  private async notifyUserSafe(params: {
    userId: string;
    ticketId: string;
    type: 'TICKET_CREATED' | 'TICKET_ASSIGNED' | 'STATUS_CHANGED' | 'NEW_COMMENT';
    title: string;
    message: string;
  }) {
    await this.notificationsService.dispatch(params);
  }

  // review: Escapa celdas CSV que contengan punto y coma, comillas o saltos de línea
  private escapeCsvCell(value: string | number | null | undefined): string {
    const str = String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  // review: Genera Buffer CSV en UTF-8 con BOM (\uFEFF) para que Swagger UI y Excel en español lean tildes y eñes perfectamente
  private toLatin1CsvBuffer(rows: string[]): Buffer {
    return Buffer.from('\uFEFF' + rows.join('\r\n'), 'utf8');
  }

  // review: US-10 · Reportar una nueva incidencia de forma 100% atómica (Ticket + código TCK-XXXX + TicketHistory)
  async create(dto: CreateTaskDto, user: AuthenticatedUser) {
    const category = await this.prisma.orm.public.Category.select(
      'id',
      'name',
      'isActive',
      'deletedAt',
    )
      .where({ id: dto.categoryId })
      .first();

    if (!category || category.deletedAt !== null || !category.isActive) {
      throw new BadRequestException('La categoría seleccionada no existe o está inactiva.');
    }

    // review: Transacción interactiva (todo o nada): evita tickets huérfanos con código TMP-* si falla un paso
    const created = await this.prisma.client.transaction(async (tx) => {
      const inserted = await tx.orm.public.Ticket.select('id', 'ticketNumber').create({
        code: `TMP-${randomUUID().slice(0, 8)}`,
        title: dto.title.trim(),
        description: dto.description.trim(),
        status: 'ABIERTO',
        priority: dto.priority ?? 'MEDIA',
        channel: dto.channel ?? 'WEB',
        contactInfo: dto.contactInfo ?? null,
        creatorId: user.id,
        assigneeId: null,
        categoryId: dto.categoryId,
      });

      const code = `TCK-${String(inserted.ticketNumber).padStart(4, '0')}`;

      const ticket = await tx.orm.public.Ticket.select(
        'id',
        'ticketNumber',
        'code',
        'title',
        'description',
        'status',
        'priority',
        'channel',
        'contactInfo',
        'creatorId',
        'assigneeId',
        'categoryId',
        'createdAt',
        'updatedAt',
      )
        .where({ id: inserted.id })
        .update({ code });

      if (!ticket) {
        throw new NotFoundException('No se pudo asignar el código correlativo al ticket.');
      }

      await this.logHistory(
        {
          ticketId: ticket.id,
          actorId: user.id,
          action: 'TICKET_CREATED',
          newValue: 'ABIERTO',
          metadata: {
            actorRole: user.role,
            channel: ticket.channel,
            ticketNumber: ticket.ticketNumber,
          },
        },
        tx.orm as unknown as PrismaService['orm'],
      );

      return ticket;
    });

    return {
      message: 'Incidencia reportada correctamente.',
      ticket: created,
    };
  }

  
  // review: US-11 y US-12 · EMPLEADO solo ve sus tickets; ADMIN y AGENTE ven todos con filtros y paginación vía Prisma ORM
  async findAll(filters: FilterTasksDto, user: AuthenticatedUser) {
        
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 10;
    const offset = (page - 1) * limit;

    let baseQuery = this.prisma.orm.public.Ticket.select(
      'id',
      'code',
      'title',
      'status',
      'priority',
      'channel',
      'contactInfo',
      'creatorId',
      'assigneeId',
      'categoryId',
      'firstResponseAt',
      'resolvedAt',
      'closedAt',
      'rating',
      'createdAt',
      'updatedAt',
    ).where((f) => f.deletedAt.isNull());

    if (user.role === 'EMPLEADO') {
      baseQuery = baseQuery.where((f) => f.creatorId.eq(user.id));
    } else if (filters.assigneeId) {
      baseQuery = baseQuery.where((f) => f.assigneeId.eq(filters.assigneeId!));
    }

    if (filters.status) {
      baseQuery = baseQuery.where((f) => f.status.eq(filters.status!));
    }
    if (filters.priority) {
      baseQuery = baseQuery.where((f) => f.priority.eq(filters.priority!));
    }
    if (filters.categoryId) {
      baseQuery = baseQuery.where((f) => f.categoryId.eq(filters.categoryId!));
    }

    
    // [v2.9.0 · NEW] Construye condiciones parametrizadas para ejecutar SELECT COUNT(*) directo en PostgreSQL
    const conditions: string[] = ['"deletedAt" IS NULL'];
    const params: unknown[] = [];

    if (user.role === 'EMPLEADO') {
      params.push(user.id);
      conditions.push(`"creatorId" = $${params.length}`);
    } else if (filters.assigneeId) {
      params.push(filters.assigneeId);
      conditions.push(`"assigneeId" = $${params.length}`);
    }

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`"status" = $${params.length}`);
    }
    if (filters.priority) {
      params.push(filters.priority);
      conditions.push(`"priority" = $${params.length}`);
    }
    if (filters.categoryId) {
      params.push(filters.categoryId);
      conditions.push(`"categoryId" = $${params.length}`);
    }

    const countSql = `SELECT COUNT(*)::int AS total FROM "tickets" WHERE ${conditions.join(' AND ')}`;

    // review: Ejecuta conteo total y página solicitada reutilizando el pool sin traer todos los IDs a memoria
    const [total, rows] = await Promise.all([
      this.prisma.queryCount(countSql, params),
      baseQuery
        .orderBy((f) => f.createdAt.desc())
        .limit(limit)
        .offset(offset)
        .all(),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      data: rows,
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }




  // review: US-11 y US-12 · Consulta detalle verificando propiedad (Ownership) para EMPLEADO
  async findOne(id: string, user: AuthenticatedUser) {
    const ticket = await this.prisma.orm.public.Ticket.select(
      'id',
      'code',
      'title',
      'description',
      'status',
      'priority',
      'channel',
      'contactInfo',
      'creatorId',
      'assigneeId',
      'categoryId',
      'firstResponseAt',
      'resolvedAt',
      'closedAt',
      'rating',
      'ratingComment',
      'ratedAt',
      'createdAt',
      'updatedAt',
    )
      .where((f) => f.id.eq(id))
      .where((f) => f.deletedAt.isNull())
      .first();

    if (!ticket) {
      throw new NotFoundException('El ticket solicitado no existe.');
    }

    if (user.role === 'EMPLEADO' && ticket.creatorId !== user.id) {
      throw new ForbiddenException('No tienes permiso para ver un ticket de otro usuario.');
    }

    const comments = await this.getComments(id, user, true);

    return {
      ...ticket,
      comments,
    };
  }

  // review: US-14 · Asignar ticket exclusivamente a un usuario activo con rol AGENTE de forma atómica
  async assign(id: string, dto: AssignTaskDto, actor: AuthenticatedUser) {
    const ticket = await this.findOne(id, actor);

    if (ticket.status === 'CERRADO') {
      throw new BadRequestException('No se puede reasignar un ticket que ya está CERRADO.');
    }

    if (actor.role === 'AGENTE') {
      if (ticket.assigneeId !== null) {
        throw new ForbiddenException(
          'Este ticket ya tiene un agente asignado. Solo un ADMIN puede reasignarlo.',
        );
      }
      if (dto.assigneeId !== actor.id) {
        throw new ForbiddenException(
          'Como agente solo puedes autoasignarte tickets sin asignar.',
        );
      }
    }

    const agent = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'role',
      'isActive',
      'deletedAt',
    )
      .where({ id: dto.assigneeId })
      .first();

    if (!agent || agent.deletedAt !== null || !agent.isActive) {
      throw new NotFoundException('El agente seleccionado no existe o está inactivo.');
    }

    if (agent.role !== 'AGENTE') {
      throw new BadRequestException('Solo se puede asignar tickets a usuarios con rol AGENTE.');
    }

    const shouldMoveToInProgress = ticket.status === 'ABIERTO';

    // review: Actualización del ticket y auditoría en ticket_histories dentro de una misma transacción
    const updated = await this.prisma.client.transaction(async (tx) => {
      const saved = await tx.orm.public.Ticket.select(
        'id',
        'code',
        'status',




        'assigneeId',
        'firstResponseAt',
        'updatedAt',
      )
        .where({ id })
        .update({
          assigneeId: agent.id,
          ...(shouldMoveToInProgress ? { status: 'EN_PROCESO' } : {}),
        });

      await this.logHistory(
        {
          ticketId: id,
          actorId: actor.id,
          action: 'TICKET_ASSIGNED',
          field: 'assigneeId',
          oldValue: ticket.assigneeId,
          newValue: agent.id,
          metadata: { actorRole: actor.role, agentName: agent.name },
        },
        tx.orm as unknown as PrismaService['orm'],
      );

      return saved;
    });

    // review: Notificación desacoplada tras confirmar COMMIT en PostgreSQL
    await this.notifyUserSafe({
      userId: agent.id,
      ticketId: id,
      type: 'TICKET_ASSIGNED',
      title: `Ticket asignado (${ticket.code})`,
      message: `Se te ha asignado el ticket "${ticket.title}".`,
    });

    return {
      message: `Ticket asignado a ${agent.name} correctamente.`,
      ticket: updated,
    };
  }

  // review: US-13 y US-19 · Cambiar estado de forma atómica (Ticket + TicketHistory) y notificar al creador
  async updateStatus(id: string, dto: UpdateTaskStatusDto, actor: AuthenticatedUser) {
    const ticket = await this.findOne(id, actor);
    const nextStatus = dto.status;

    if (ticket.status === nextStatus) {
      throw new BadRequestException(`El ticket ya se encuentra en estado ${nextStatus}.`);
    }

    const validNext = ALLOWED_TRANSITIONS[ticket.status] ?? [];
    if (!validNext.includes(nextStatus)) {
      throw new BadRequestException(
        `Transición de estado inválida: no se puede pasar de ${ticket.status} a ${nextStatus}.`,
      );
    }

    if (actor.role === 'AGENTE' && ticket.assigneeId !== actor.id) {
      throw new ForbiddenException(
        'Solo el agente asignado a este ticket o un ADMIN puede cambiar su estado.',
      );
    }

    // review: EMPLEADO creador solo puede confirmar CERRADO o reabrir desde RESUELTO
    if (actor.role === 'EMPLEADO') {
      if (ticket.status !== 'RESUELTO' || !['CERRADO', 'EN_PROCESO'].includes(nextStatus)) {
        throw new ForbiddenException(
          'Como empleado solo puedes confirmar el cierre o solicitar revisión de un ticket RESUELTO.',
        );
      }
    }

    const now = new Date();

    // review: Cambio de estado y registro en ticket_histories dentro de una misma transacción
    const updated = await this.prisma.client.transaction(async (tx) => {
      const saved = await tx.orm.public.Ticket.select(
        'id',
        'code',
        'status',
        'firstResponseAt',
        'resolvedAt',
        'closedAt',
        'updatedAt',
      )
        .where({ id })
        .update({
          status: nextStatus,
          ...(nextStatus === 'RESUELTO' ? { resolvedAt: now } : {}),
          ...(nextStatus === 'CERRADO' ? { closedAt: now } : {}),
        });

      await this.logHistory(
        {
          ticketId: id,
          actorId: actor.id,
          action: 'STATUS_CHANGED',
          field: 'status',
          oldValue: ticket.status,
          newValue: nextStatus,
          metadata: { actorRole: actor.role },
        },
        tx.orm as unknown as PrismaService['orm'],
      );

      return saved;
    });

    // review: US-19 · Aviso al creador del ticket tras confirmar COMMIT en PostgreSQL
    if (ticket.creatorId !== actor.id) {
      await this.notifyUserSafe({
        userId: ticket.creatorId,
        ticketId: id,
        type: 'STATUS_CHANGED',
        title: `Actualización en tu ticket ${ticket.code}`,
        message: `Tu ticket "${ticket.title}" cambió de ${ticket.status} a ${nextStatus}.`,
      });
    }

    return {
      message: `Estado actualizado a ${nextStatus}.`,
      ticket: updated,
    };
  }








  


  // review: US-15 · Agregar comentario cronológico (bloqueado si está CERRADO) y registrar SLA firstResponseAt
  async addComment(id: string, dto: CreateCommentDto, actor: AuthenticatedUser) {
    const ticket = await this.findOne(id, actor);

    if (ticket.status === 'CERRADO') {
      throw new BadRequestException('No se pueden agregar comentarios a un ticket CERRADO.');
    }

    const isInternal = actor.role === 'EMPLEADO' ? false : Boolean(dto.isInternal);

    const comment = await this.prisma.orm.public.Comment.select(
      'id',
      'content',
      'isInternal',
      'ticketId',
      'authorId',
      'createdAt',
    ).create({
      content: dto.content.trim(),
      isInternal,
      ticketId: id,
      authorId: actor.id,
    });

    if (
      !isInternal &&
      actor.role !== 'EMPLEADO' &&
      ticket.firstResponseAt === null
    ) {
      await this.prisma.orm.public.Ticket.where({ id }).update({
        firstResponseAt: new Date(),
      });
    }

    if (!isInternal) {
      const recipientId =
        actor.id === ticket.creatorId ? ticket.assigneeId : ticket.creatorId;
      if (recipientId) {
        await this.notifyUserSafe({
          userId: recipientId,
          ticketId: id,
          type: 'NEW_COMMENT',
          title: `Nuevo comentario en ${ticket.code}`,
          message: `Hay una nueva respuesta en el ticket "${ticket.title}".`,
        });
      }
    }

    return {
      message: 'Comentario registrado correctamente.',
      comment,
    };
  }

  // review: US-16 · Ver historial cronológico de comentarios del ticket
  async getComments(id: string, user: AuthenticatedUser, skipOwnershipCheck = false) {
    if (!skipOwnershipCheck) {
      await this.findOne(id, user);
    }

    let query = this.prisma.orm.public.Comment.select(
      'id',
      'content',
      'isInternal',
      'authorId',
      'createdAt',
    )
      .where((f) => f.ticketId.eq(id))
      .where((f) => f.deletedAt.isNull());

    if (user.role === 'EMPLEADO') {
      query = query.where((f) => f.isInternal.eq(false));
    }

    return query.orderBy((f) => f.createdAt.asc()).all();
  }

  // review: Valor agregado · Calificación CSAT (1-5) por el creador una vez RESUELTO o CERRADO
  async rateTicket(id: string, dto: RateTaskDto, user: AuthenticatedUser) {
    const ticket = await this.findOne(id, user);

    if (ticket.creatorId !== user.id) {
      throw new ForbiddenException('Solo el solicitante que creó el ticket puede calificarlo.');
    }

    if (!['RESUELTO', 'CERRADO'].includes(ticket.status)) {
      throw new BadRequestException(
        'Solo puedes calificar un ticket que esté RESUELTO o CERRADO.',
      );
    }

    if (ticket.ratedAt !== null) {
      throw new BadRequestException('Este ticket ya fue calificado previamente.');
    }

    const updated = await this.prisma.orm.public.Ticket.select(
      'id',
      'code',
      'rating',
      'ratingComment',
      'ratedAt',
    )
      .where({ id })
      .update({
        rating: dto.rating,
        ratingComment: dto.ratingComment ?? null,
        ratedAt: new Date(),
      });

    return {
      message: '¡Gracias por calificar la atención recibida!',
      ticket: updated,
    };
  }

  // review: Valor agregado · Plantillas de respuesta rápida listas para copiar y pegar por agentes (incluye coordinación interna)
  async getQuickReplies(id: string, user: AuthenticatedUser) {
    const ticket = await this.findOne(id, user);
    const [creator, category] = await Promise.all([
      this.prisma.orm.public.User.select('name')
        .where({ id: ticket.creatorId })
        .first(),
      this.prisma.orm.public.Category.select('name', 'slug')
        .where({ id: ticket.categoryId })
        .first(),
    ]);

    const creatorName = creator?.name ?? 'Colaborador';

    return {
      ticketCode: ticket.code,
      category: category?.name ?? null,
      channel: ticket.channel,
      contactInfo: ticket.contactInfo,
      templates: [
        {
          key: 'FIRST_CONTACT',
          title: 'Saludo e inicio de revisión',
          copyText: `Hola ${creatorName}, te saluda Soporte TI. Ya estamos atendiendo tu solicitud ${ticket.code} sobre "${ticket.title}".`,
        },
        {
          key: 'REQUEST_INFO',
          title: 'Solicitud de evidencia adicional',
          copyText: `Hola ${creatorName}, respecto a tu ticket ${ticket.code}, por favor compártenos una captura del error para agilizar la solución.`,
        },
        {
          key: 'INTERNAL_COORDINATION',
          title: 'Coordinación interna rápida (Admin / Agente / Equipo)',
          copyText: `Hola ${creatorName}, respecto a la coordinación interna ${ticket.code} ("${ticket.title}"), confirmamos recepción y priorización con el equipo. Te mantenemos al tanto por este hilo.`,
        },
        {
          key: 'RESOLVED_CONFIRM',
          title: 'Confirmación de solución y cierre',
          copyText: `Hola ${creatorName}, tu ticket ${ticket.code} ha sido marcado como RESUELTO. Por favor valida el funcionamiento y confirma para cerrar el caso y calificar la atención.`,
        },
      ],
    };
  }













        
          
            

  // review: US-17 · Métricas agregadas del Help Desk resueltas vía Prisma ORM sin conexiones pg.Client por petición
  // review: US-17 ·Add v2.2 Métricas agregadas separando Soporte Técnico puro frente a Comunicación Interna (comunicacion-interna)
  async getMetrics() {
    const [categories, tickets] = await Promise.all([
      this.prisma.orm.public.Category.select('id', 'name', 'slug', 'color')
        .where((f) => f.deletedAt.isNull())
        .orderBy((f) => f.name.asc())
        .all(),
      this.prisma.orm.public.Ticket.select(
        'status',
        'priority',
        'categoryId',
        'createdAt',
        'resolvedAt',
        'rating',
      )
        .where((f) => f.deletedAt.isNull())
        .all(),
    ]);

    const internalCategory = categories.find(
      (c) => c.slug === 'comunicacion-interna',
    );
    const internalCategoryId = internalCategory?.id ?? null;

    const byStatus: Record<TicketStatusDto, number> = {
      ABIERTO: 0,
      EN_PROCESO: 0,
      RESUELTO: 0,
      CERRADO: 0,
    };

    const byPriority: Record<string, number> = {
      BAJA: 0,
      MEDIA: 0,
      ALTA: 0,
      URGENTE: 0,
    };

    const byCategoryMap = new Map<string, number>();

    // Acumuladores exclusivos de Soporte Técnico puro
    let techTotal = 0;
    let techOpen = 0;
    let techResolvedOrClosed = 0;
    let techResolutionHoursSum = 0;
    let techResolvedCount = 0;
    let techRatingSum = 0;
    let techRatedCount = 0;

    // Acumuladores exclusivos de Comunicación Interna
    let internalTotal = 0;
    let internalOpen = 0;
    let internalResolvedOrClosed = 0;
    let internalTurnaroundHoursSum = 0;
    let internalResolvedCount = 0;

    for (const t of tickets) {
      byStatus[t.status as TicketStatusDto] =
        (byStatus[t.status as TicketStatusDto] ?? 0) + 1;

      byPriority[t.priority] = (byPriority[t.priority] ?? 0) + 1;

      byCategoryMap.set(
        t.categoryId,
        (byCategoryMap.get(t.categoryId) ?? 0) + 1,
      );

      const isInternalCoord =
        internalCategoryId !== null && t.categoryId === internalCategoryId;

      const resolutionHours =
        t.resolvedAt !== null
          ? (new Date(t.resolvedAt).getTime() - new Date(t.createdAt).getTime()) /
            3_600_000
          : null;

      if (isInternalCoord) {
        internalTotal++;
        if (t.status === 'ABIERTO' || t.status === 'EN_PROCESO') {
          internalOpen++;
        } else {
          internalResolvedOrClosed++;
        }

        if (resolutionHours !== null) {
          internalTurnaroundHoursSum += resolutionHours;
          internalResolvedCount++;
        }
      } else {
        techTotal++;
        if (t.status === 'ABIERTO' || t.status === 'EN_PROCESO') {
          techOpen++;
        } else {
          techResolvedOrClosed++;
        }

        if (resolutionHours !== null) {
          techResolutionHoursSum += resolutionHours;
          techResolvedCount++;
        }

        if (typeof t.rating === 'number') {
          techRatingSum += t.rating;
          techRatedCount++;
        }
      }
    }

    const byCategory = categories.map((cat) => ({
      categoryId: cat.id,
      name: cat.name,
      slug: cat.slug,
      color: cat.color,
      count: byCategoryMap.get(cat.id) ?? 0,
    }));

    const avgResolutionHours =
      techResolvedCount > 0
        ? Number((techResolutionHoursSum / techResolvedCount).toFixed(2))
        : 0;

    const averageRating =
      techRatedCount > 0
        ? Number((techRatingSum / techRatedCount).toFixed(2))
        : 0;

    const internalAvgTurnaroundHours =
      internalResolvedCount > 0
        ? Number((internalTurnaroundHoursSum / internalResolvedCount).toFixed(2))
        : 0;

    return {
      totalTickets: tickets.length,
      byStatus,
      byPriority,
      byCategory,
      avgResolutionHours,
      averageRating,
      ratedTicketsCount: techRatedCount,
      technicalSupport: {
        totalTickets: techTotal,
        pendingTickets: techOpen,
        completedTickets: techResolvedOrClosed,
        avgResolutionHours,
        averageRating,
        ratedTicketsCount: techRatedCount,
      },
      internalCoordination: {
        categorySlug: 'comunicacion-interna',
        configured: internalCategoryId !== null,
        totalTickets: internalTotal,
        pendingTickets: internalOpen,
        completedTickets: internalResolvedOrClosed,
        avgTurnaroundHours: internalAvgTurnaroundHours,
      },
    };
  }


  // review: Valor agregado · Exportación CSV diaria de productividad del personal en Latin-1 para Excel
  async exportProductivityCsv(): Promise<StreamableFile> {
    const agents = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
    )
      .where((f) => f.deletedAt.isNull())
      .where((f) => f.role.eq('AGENTE'))
      .all();

    const tickets = await this.prisma.orm.public.Ticket.select(
      'id',
      'assigneeId',
      'status',
      'rating',
      'createdAt',
      'firstResponseAt',
      'resolvedAt',
    )
      .where((f) => f.deletedAt.isNull())
      .all();

    const histories = await this.prisma.orm.public.TicketHistory.select(
      'id',
      'actorId',
    )
      .where((f) => f.id.isNotNull())
      .all();

    const headers = [
      'Agente',
      'Correo',
      'Rol',
      'Tickets Asignados',
      'En Proceso',
      'Resueltos',
      'Cerrados',
      'Acciones Trazabilidad',
      'Prom. 1ra Respuesta (min)',
      'Calificacion Promedio (CSAT)',
    ];

    const rows: string[] = [headers.join(';')];

    for (const agent of agents) {
      let assignedCount = 0;
      let inProgress = 0;
      let resolved = 0;
      let closed = 0;
      let firstResponseTotalMin = 0;
      let firstResponseCount = 0;
      let ratingSum = 0;
      let ratingCount = 0;

      for (const t of tickets) {
        if (t.assigneeId !== agent.id) continue;
        assignedCount++;
        if (t.status === 'EN_PROCESO') inProgress++;
        if (t.status === 'RESUELTO') resolved++;
        if (t.status === 'CERRADO') closed++;

        if (t.firstResponseAt !== null) {
          firstResponseTotalMin +=
            (new Date(t.firstResponseAt).getTime() -
              new Date(t.createdAt).getTime()) /
            60_000;
          firstResponseCount++;
        }
        if (typeof t.rating === 'number') {
          ratingSum += t.rating;
          ratingCount++;
        }
      }

      let actionsCount = 0;
      for (const h of histories) {
        if (h.actorId === agent.id) actionsCount++;
      }

      const avgFirstRespMin =
        firstResponseCount > 0
          ? (firstResponseTotalMin / firstResponseCount).toFixed(1)
          : '0.0';

      const avgCsat =
        ratingCount > 0 ? (ratingSum / ratingCount).toFixed(2) : '0.00';

      rows.push(
        [
          this.escapeCsvCell(agent.name),
          this.escapeCsvCell(agent.ecorreo),
          agent.role,
          assignedCount,
          inProgress,
          resolved,
          closed,
          actionsCount,
          avgFirstRespMin,
          avgCsat,
        ].join(';'),
      );
    }

    const generatedAt = new Date().toLocaleString('es-PE', {
      timeZone: 'America/Lima',
    });
    rows.push('');
    rows.push(
      `Generado el:;${this.escapeCsvCell(`${generatedAt} (America/Lima)`)}`,
    );
    const buffer = this.toLatin1CsvBuffer(rows);
    return new StreamableFile(buffer);
  }
}
