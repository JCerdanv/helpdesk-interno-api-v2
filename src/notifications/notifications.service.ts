// src/notifications/notifications.service.ts

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service.js';
// [v2.6.2 · NEW] Generador de identificador temporal para inserción atómica con autoincrement()
import { randomUUID } from 'node:crypto';

// [v2.7.0 · NEW] Emisor de eventos internos para notificaciones en tiempo real (SSE)
import { EventEmitter2 } from '@nestjs/event-emitter';


export type NotificationEventType =
  | 'TICKET_CREATED'
  | 'TICKET_ASSIGNED'
  | 'STATUS_CHANGED'
  | 'NEW_COMMENT';

export interface DispatchNotificationPayload {
  userId: string;
  ticketId?: string | null;
  type: NotificationEventType;
  title: string;
  message: string;
  sendEmail?: boolean;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly transporter: Transporter | null = null;

  // [v2.8.0 · NEW] Flag en memoria para evitar consultas @Cron cada minuto cuando no hay comunicados programados activos
  private hasPendingScheduledBroadcasts = true;

    
  constructor(
    private readonly prisma: PrismaService,
    // [v2.7.0 · NEW] 
    private readonly eventEmitter: EventEmitter2,
  


    ) {
    // [BLOQUE 1] Inicializa transporte SMTP compatible con Ethereal, Mailtrap, Resend o Gmail
    const host = process.env['SMTP_HOST']?.trim();
    const port = Number(process.env['SMTP_PORT'] ?? 587);
    const secure = process.env['SMTP_SECURE'] === 'true' || port === 465;
    const user = process.env['SMTP_USER']?.trim();
    const pass = process.env['SMTP_PASS']?.trim();

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });
      this.logger.log(
        `Canal SMTP configurado en ${host}:${port} (secure=${secure})`,
      );
    } else {
      this.logger.log(
        'Canal SMTP sin credenciales en .env: operando en modo persistencia BD + log de consola.',
      );
    }
  }

  private isSandboxSmtp(): boolean {
    const host = (process.env['SMTP_HOST'] ?? '').toLowerCase();
    return (
      host.includes('ethereal.email') ||
      host.includes('mailtrap.io') ||
      host.includes('localhost') ||
      host.includes('127.0.0.1')
    );
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }





  // [v2.9.0 · NEW] Helper aislado para envío SMTP en comunicados masivos sin re-insertar en BD
  private async sendBroadcastEmailSafe(
    recipient: { name: string; ecorreo: string },
    title: string,
    message: string,
  ): Promise<void> {
    if (!this.transporter) return;
    const normalizedEmail = recipient.ecorreo.trim().toLowerCase();
    if (normalizedEmail.endsWith('.local') && !this.isSandboxSmtp()) return;

    try {
      const from =
        process.env['SMTP_FROM']?.trim() ||
        `"Help Desk Interno" <${process.env['SMTP_USER']}>`;
      await this.transporter.sendMail({
        from,
        to: recipient.ecorreo,
        subject: `[Help Desk] ${title}`,
        text: `Hola ${recipient.name},\n\n${message}\n\nEquipo de Soporte TI`,
        html: `
          <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
            <div style="background:#0f172a;color:#38bdf8;padding:14px 20px;font-weight:700;font-size:15px;">
              Help Desk Interno · Comunicado Oficial
            </div>
            <div style="padding:20px;color:#1e293b;line-height:1.5;font-size:14px;">
              <p style="margin-top:0;">Hola <strong>${this.escapeHtml(recipient.name)}</strong>,</p>
              <h3 style="margin:0 0 8px 0;color:#0f172a;font-size:16px;">${this.escapeHtml(title)}</h3>
              <p style="margin:0 0 16px 0;color:#334155;">${this.escapeHtml(message)}</p>
              <div style="font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:10px;">
                Comunicado Interno · Equipo de Soporte TI
              </div>
            </div>
          </div>
        `,
      });
    } catch (error) {
      this.logger.warn(
        `Fallo controlado SMTP en broadcast hacia ${recipient.ecorreo}: ${String(error)}`,
      );
    }
  }








  // [BLOQUE 2] Despacha notificación interna en PostgreSQL + correo SMTP sin bloquear el flujo principal
  async dispatch(payload: DispatchNotificationPayload): Promise<void> {
    try {
      await this.prisma.orm.public.Notification.create({
        userId: payload.userId,
        ticketId: payload.ticketId ?? null,
        type: payload.type,
        title: payload.title,
        message: payload.message,
      });

      // [v2.7.0 · NEW] Empuja evento instantáneo al stream SSE del destinatario
      this.eventEmitter.emit('notification.created', {
        userId: payload.userId,
        ticketId: payload.ticketId ?? null,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        createdAt: new Date().toISOString(),
      });


      if (payload.sendEmail !== false) {
        const recipient = await this.prisma.orm.public.User.select(
          'name',
          'ecorreo',
          'isActive',
        )
          .where({ id: payload.userId })
          .first();

        if (recipient && recipient.isActive) {
          const normalizedEmail = recipient.ecorreo.trim().toLowerCase();
          const isLocalSeedEmail = normalizedEmail.endsWith('.local');

          // Guarda contra rebotes SMTP reales hacia correos ficticios (*.local) del seed
          if (this.transporter && isLocalSeedEmail && !this.isSandboxSmtp()) {
            this.logger.debug(
              `Envío SMTP real omitido para dominio ficticio (${normalizedEmail}). Guardado en BD.`,
            );
            return;
          }

          if (this.transporter) {
            const from =
              process.env['SMTP_FROM']?.trim() ||
              `"Help Desk Interno" <${process.env['SMTP_USER']}>`;

            const safeName = this.escapeHtml(recipient.name);
            const safeTitle = this.escapeHtml(payload.title);
            const safeMessage = this.escapeHtml(payload.message);

            const info = await this.transporter.sendMail({
              from,
              to: recipient.ecorreo,
              subject: `[Help Desk] ${payload.title}`,
              text: `Hola ${recipient.name},\n\n${payload.message}\n\nEquipo de Soporte TI`,
              html: `
                <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
                  <div style="background:#0f172a;color:#38bdf8;padding:14px 20px;font-weight:700;font-size:15px;">
                    Help Desk Interno · Notificación
                  </div>
                  <div style="padding:20px;color:#1e293b;line-height:1.5;font-size:14px;">
                    <p style="margin-top:0;">Hola <strong>${safeName}</strong>,</p>
                    <h3 style="margin:0 0 8px 0;color:#0f172a;font-size:16px;">${safeTitle}</h3>
                    <p style="margin:0 0 16px 0;color:#334155;">${safeMessage}</p>
                    <div style="font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:10px;">
                      Evento: ${payload.type} · Equipo de Soporte TI
                    </div>
                  </div>
                </div>
              `,
            });

            const previewUrl = nodemailer.getTestMessageUrl(info);
            if (previewUrl) {
              this.logger.log(
                `Correo Ethereal enviado a ${recipient.ecorreo} -> Vista previa: ${previewUrl}`,
              );
            } else {
              this.logger.log(`Correo enviado a ${recipient.ecorreo}`);
            }
          } else {
            this.logger.log(
              `[Notificación simulada -> ${recipient.ecorreo}] ${payload.title}: ${payload.message}`,
            );
          }
        }
      }
    } catch (error) {
      this.logger.warn(
        `Fallo controlado al despachar notificación (${payload.type}) para usuario ${payload.userId}: ${String(error)}`,
      );
    }
  }

  // [BLOQUE 3] Envío individual directo desde ADMIN o AGENTE
  async sendDirectNotification(
    dto: {
      userId: string;
      ticketId?: string;
      title: string;
      message: string;
    },
    sender: { id: string; name: string; role: string },
  ) {
    const recipient = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
      'isActive',
      'deletedAt',
    )
      .where({ id: dto.userId })
      .first();

    if (!recipient || recipient.deletedAt !== null || !recipient.isActive) {
      throw new NotFoundException(
        'El usuario destinatario no existe o está inactivo.',
      );
    }

    if (dto.ticketId) {
      const ticket = await this.prisma.orm.public.Ticket.select('id', 'deletedAt')
        .where({ id: dto.ticketId })
        .first();
      if (!ticket || ticket.deletedAt !== null) {
        throw new NotFoundException('El ticket vinculado no existe.');
      }
    }

    const formattedTitle = `[${sender.role} · ${sender.name}] ${dto.title}`;

    await this.dispatch({
      userId: recipient.id,
      ticketId: dto.ticketId ?? null,
      type: 'TICKET_ASSIGNED',
      title: formattedTitle,
      message: dto.message,
    });

    return {
      message: `Recordatorio enviado correctamente a ${recipient.name} (${recipient.role}).`,
    };
  }









    
      
    
  

  // [BLOQUE 4] Emisión de Comunicado Masivo + Ticket Antecedente + Plazo Límite Opcional
  async sendBroadcastNotification(
    dto: {
      targetRole?: 'ALL' | 'AGENTE' | 'EMPLEADO';
      expiresInMinutes?: number;
      title: string;
      message: string;
    },
    sender: { id: string; name: string; role: string },
  ) {
    const target = dto.targetRole ?? 'ALL';

    let query = this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
    )
      .where((f) => f.deletedAt.isNull())
      .where((f) => f.isActive.eq(true));

    if (target !== 'ALL') {
      query = query.where((f) => f.role.eq(target));
    }

    const recipients = await query.all();
    const filteredRecipients = recipients.filter((u) => u.id !== sender.id);

    const hasDeadline =
      typeof dto.expiresInMinutes === 'number' && dto.expiresInMinutes > 0;
    const deadlineAt = hasDeadline
      ? new Date(Date.now() + dto.expiresInMinutes! * 60_000)
      : null;
    const deadlineLabel = deadlineAt
      ? deadlineAt.toLocaleString('es-PE', { timeZone: 'America/Lima' })
      : 'Sin límite (cierre manual)';

    const internalCat = await this.prisma.orm.public.Category.select('id')
      .where((f) => f.slug.eq('comunicacion-interna'))
      .where((f) => f.deletedAt.isNull())
      .first();

    let broadcastTicket: { id: string; code: string } | null = null;

    
    // [v2.6.2 · UPDATE] Usa autoincrement() atómico de PostgreSQL en lugar de SELECT MAX + 1 para evitar colisiones
    if (internalCat) {
      broadcastTicket = await this.prisma.client.transaction(async (tx) => {
        const inserted = await tx.orm.public.Ticket.select('id', 'ticketNumber').create({
          code: `TMP-${randomUUID().slice(0, 8)}`,
          title: `[COMUNICADO · ${target}] ${dto.title}`,
          description: `${dto.message}\n\n---\nEmitido por: ${sender.name} (${sender.role}) · Destinatarios: ${filteredRecipients.length} · Plazo límite: ${deadlineLabel}`,
          status: 'EN_PROCESO',
          priority: 'ALTA',
          channel: 'WEB',
          creatorId: sender.id,
          assigneeId: sender.id,
          categoryId: internalCat.id,
        });

        const generatedCode = `TCK-${String(inserted.ticketNumber).padStart(4, '0')}`;

        const created = await tx.orm.public.Ticket.select('id', 'code')
          .where({ id: inserted.id })
          .update({ code: generatedCode });

        if (!created) {
          throw new NotFoundException(
            'No se pudo asignar el código correlativo al ticket antecedente.',
          );
        }

        await tx.orm.public.TicketHistory.create({
          ticketId: created.id,
          actorId: sender.id,
          action: 'BROADCAST_CREATED',
          field: 'status',
          oldValue: null,
          newValue: 'EN_PROCESO',
          metadata: {
            targetRole: target,
            recipientsCount: filteredRecipients.length,
            expiresInMinutes: dto.expiresInMinutes ?? null,
            deadlineAt: deadlineAt ? deadlineAt.toISOString() : null,
          } as never,
        });

        return created;
      });
    }



    const formattedTitle = `📢 [${sender.role} · ${sender.name}] ${dto.title}`;

    // [v2.9.0 · UPDATE] Inserción concurrente acotada por el pool (max 5) y despacho SSE/SMTP desacoplado para PgBouncer (6543)
    if (filteredRecipients.length > 0) {
      await Promise.all(
        filteredRecipients.map((recipient) =>
          this.prisma.orm.public.Notification.create({
            userId: recipient.id,
            ticketId: broadcastTicket?.id ?? null,
            type: 'TICKET_ASSIGNED',
            title: formattedTitle,
            message: dto.message,
          }),
        ),
      );

      const nowIso = new Date().toISOString();
      for (const recipient of filteredRecipients) {
        this.eventEmitter.emit('notification.created', {
          userId: recipient.id,
          ticketId: broadcastTicket?.id ?? null,
          type: 'TICKET_ASSIGNED',
          title: formattedTitle,
          message: dto.message,
          createdAt: nowIso,
        });
      }

      // [v2.9.0 · NEW] Envío SMTP en segundo plano sin retener conexiones del pool ni bloquear la respuesta HTTP
      if (this.transporter) {
        void Promise.allSettled(
          filteredRecipients.map((recipient) =>
            this.sendBroadcastEmailSafe(recipient, formattedTitle, dto.message),
          ),
        );
      }
    }

    // [v2.8.0 · NEW] Habilita vigilancia @Cron únicamente si el comunicado tiene plazo de cierre automático
    if (hasDeadline) {
      this.hasPendingScheduledBroadcasts = true;
    }

    return {
      message: `Comunicado enviado a ${filteredRecipients.length} usuario(s) activo(s) (${target}).`,
      recipientsCount: filteredRecipients.length,
      targetRole: target,
      deadlineAt: deadlineAt ? deadlineAt.toISOString() : null,
      antecedentTicket: broadcastTicket,
    };
  }






  // [BLOQUE 5] Edita un comunicado abierto, deja fe de erratas y resetea isRead=false para todo el personal
  async updateAndResetBroadcast(
    ticketId: string,
    dto: {
      title?: string;
      message?: string;
      expiresInMinutes?: number;
    },
    actor: { id: string; name: string; role: string },
  ) {
    if (
      !dto.title?.trim() &&
      !dto.message?.trim() &&
      dto.expiresInMinutes === undefined
    ) {
      throw new BadRequestException(
        'Debes proporcionar al menos un nuevo título, mensaje o tiempo límite.',
      );
    }

    const ticket = await this.prisma.orm.public.Ticket.select(
      'id',
      'code',
      'title',
      'description',
      'status',
      'creatorId',
      'deletedAt',
    )
      .where({ id: ticketId })
      .first();

    if (!ticket || ticket.deletedAt !== null) {
      throw new NotFoundException(
        'El ticket antecedente del comunicado no existe.',
      );
    }

    if (!ticket.title.startsWith('[COMUNICADO')) {
      throw new ForbiddenException(
        'Este ticket no corresponde a un comunicado masivo.',
      );
    }

    if (ticket.status === 'CERRADO') {
      throw new ForbiddenException(
        `El comunicado ${ticket.code} ya está CERRADO y no puede editarse.`,
      );
    }

    if (actor.role !== 'ADMIN' && ticket.creatorId !== actor.id) {
      throw new ForbiddenException(
        'Solo el emisor del comunicado o un ADMIN puede editarlo.',
      );
    }

    const prefixMatch = ticket.title.match(/^(\[COMUNICADO[^\]]*\])\s*/);
    const prefix = prefixMatch ? prefixMatch[1] : '[COMUNICADO]';
    const cleanNewTitle = dto.title?.trim()
      ? `${prefix} ${dto.title.trim()}`
      : ticket.title;

    const currentBody =
      ticket.description.split('\n\n---\n')[0] ?? ticket.description;
    const newBody = dto.message?.trim() ? dto.message.trim() : currentBody;

    const hasNewDeadline =
      typeof dto.expiresInMinutes === 'number' && dto.expiresInMinutes > 0;
    const newDeadlineAt = hasNewDeadline
      ? new Date(Date.now() + dto.expiresInMinutes! * 60_000)
      : null;

    const existingNotifications =
      await this.prisma.orm.public.Notification.select('id', 'userId')
        .where((f) => f.ticketId.eq(ticket.id))
        .all();

    const updatedAtStr = new Date().toLocaleString('es-PE', {
      timeZone: 'America/Lima',
    });

    const formattedNotifTitle = `📢 [ACTUALIZADO · ${actor.role} ${actor.name}] ${
      dto.title?.trim() || ticket.title.replace(/^\[COMUNICADO[^\]]*\]\s*/, '')
    }`;

    await this.prisma.client.transaction(async (tx) => {
      await tx.orm.public.Ticket.where({ id: ticket.id }).update({
        title: cleanNewTitle,
        description: `${newBody}\n\n---\nActualizado por: ${actor.name} (${actor.role}) el ${updatedAtStr} · Destinatarios: ${existingNotifications.length}`,
      });

      await tx.orm.public.Comment.create({
        ticketId: ticket.id,
        authorId: actor.id,
        isInternal: false,
        content: [
          `🔄 COMUNICADO ACTUALIZADO Y REINICIADO (${updatedAtStr})`,
          `• Editado por: ${actor.name} (${actor.role})`,
          `• Nuevo título: ${cleanNewTitle}`,
          `• Nuevo mensaje: ${newBody}`,
          `• Acción: Se reinició la confirmación de lectura a PENDIENTE para los ${existingNotifications.length} destinatarios.`,
        ].join('\n'),
      });

      await tx.orm.public.TicketHistory.create({
        ticketId: ticket.id,
        actorId: actor.id,
        action: 'BROADCAST_UPDATED_RESET',
        field: 'title',
        oldValue: ticket.title,
        newValue: cleanNewTitle,
        metadata: {
          recipientsResetCount: existingNotifications.length,
          ...(newDeadlineAt
            ? {
                expiresInMinutes: dto.expiresInMinutes,
                deadlineAt: newDeadlineAt.toISOString(),
              }
            : {}),
        } as never,
      });

      await tx.orm.public.Notification.where((f) => f.ticketId.eq(ticket.id)).update({
        title: formattedNotifTitle,
        message: newBody,
        isRead: false,
      });
    });


    // [v2.8.0 · NEW] Reactiva vigilancia @Cron si al editar se estableció un nuevo plazo límite
    if (hasNewDeadline) {
      this.hasPendingScheduledBroadcasts = true;
    }


    return {
      message: `Comunicado ${ticket.code} actualizado y alerta reiniciada para ${existingNotifications.length} usuario(s).`,
      ticketId: ticket.id,
      ticketCode: ticket.code,
      recipientsResetCount: existingNotifications.length,
    };
  }
  








    
  

  // [BLOQUE 6] Cierra el ticket antecedente del comunicado (manual o automático) y redacta el Acta Final
  async closeBroadcastAntecedent(
    ticketId: string,
    actor: { id: string; name: string; role: string },
    closingNote?: string,
    closeType: 'MANUAL' | 'AUTO_EXPIRED' = 'MANUAL',
  ) {
    const ticket = await this.prisma.orm.public.Ticket.select(
      'id',
      'code',
      'title',
      'status',
      'creatorId',
      'deletedAt',
    )
      .where({ id: ticketId })
      .first();

    if (!ticket || ticket.deletedAt !== null) {
      throw new NotFoundException(
        'El ticket antecedente del comunicado no existe.',
      );
    }

    if (!ticket.title.startsWith('[COMUNICADO')) {
      throw new ForbiddenException(
        'Este ticket no corresponde a un comunicado masivo.',
      );
    }

    if (actor.role !== 'ADMIN' && ticket.creatorId !== actor.id) {
      throw new ForbiddenException(
        'Solo el emisor del comunicado o un ADMIN puede cerrar este antecedente.',
      );
    }

    if (ticket.status === 'CERRADO') {
      return {
        message: `El comunicado ${ticket.code} ya se encontraba CERRADO.`,
        ticketCode: ticket.code,
      };
    }

    const [notifications, users] = await Promise.all([
      this.prisma.orm.public.Notification.select('id', 'userId', 'isRead')
        .where((f) => f.ticketId.eq(ticket.id))
        .all(),
      this.prisma.orm.public.User.select('id', 'name', 'role').all(),
    ]);

    const userMap = new Map(users.map((u) => [u.id, `${u.name} (${u.role})`]));
    const confirmedList: string[] = [];
    const pendingList: string[] = [];

    for (const n of notifications) {
      const label = userMap.get(n.userId) ?? n.userId;
      if (n.isRead) {
        confirmedList.push(label);
      } else {
        pendingList.push(label);
      }
    }

    const totalRecipients = notifications.length;
    const confirmedCount = confirmedList.length;
    const pct =
      totalRecipients > 0
        ? Math.round((confirmedCount / totalRecipients) * 100)
        : 100;

    const closedAtStr = new Date().toLocaleString('es-PE', {
      timeZone: 'America/Lima',
    });

    const modeLabel =
      closeType === 'AUTO_EXPIRED'
        ? 'Cierre automático por vencimiento de plazo'
        : `Cierre manual por ${actor.name} (${actor.role})`;

    const summaryLines = [
      `📋 ACTA AUTOMÁTICA DE CIERRE DE COMUNICADO (${ticket.code})`,
      `• Modalidad y fecha: ${modeLabel} el ${closedAtStr}`,
      `• Nivel de lectura: ${confirmedCount} de ${totalRecipients} destinatarios (${pct}%)`,
      confirmedList.length > 0
        ? `• Confirmaron lectura: ${confirmedList.join(', ')}`
        : '• Confirmaron lectura: Ninguno',
      pendingList.length > 0
        ? `• Sin confirmar al cierre: ${pendingList.join(', ')}`
        : '• Sin confirmar al cierre: 0 (100% enterado)',
      closingNote?.trim() ? `• Nota de cierre: ${closingNote.trim()}` : null,
    ].filter(Boolean);

    const now = new Date();

    await this.prisma.client.transaction(async (tx) => {
      await tx.orm.public.Comment.create({
        ticketId: ticket.id,
        authorId: actor.id,
        isInternal: false,
        content: summaryLines.join('\n'),
      });

      await tx.orm.public.Ticket.where({ id: ticket.id }).update({
        status: 'CERRADO',
        resolvedAt: now,
        closedAt: now,
      });

      await tx.orm.public.TicketHistory.create({
        ticketId: ticket.id,
        actorId: actor.id,
        action:
          closeType === 'AUTO_EXPIRED'
            ? 'BROADCAST_AUTO_CLOSED'
            : 'BROADCAST_CLOSED',
        field: 'status',
        oldValue: ticket.status,
        newValue: 'CERRADO',
        metadata: {
          closeType,
          totalRecipients,
          confirmedCount,
          readPercentage: pct,
        } as never,
      });

      await tx.orm.public.Notification.where((f) => f.ticketId.eq(ticket.id))
        .where((f) => f.isRead.eq(false))
        .update({ isRead: true });
    });

    return {
      message: `Comunicado ${ticket.code} cerrado (${closeType}) y acta registrada (${confirmedCount}/${totalRecipients} confirmados).`,
      ticketId: ticket.id,
      ticketCode: ticket.code,
      closeType,
      readStats: {
        totalRecipients,
        confirmedCount,
        pendingCount: pendingList.length,
        percentage: pct,
      },
    };
  }

  
  
  // [BLOQUE 7] Tarea programada cada minuto: cierra automáticamente comunicados cuyo plazo límite expiró
  // [v2.8.0 · UPDATE] Salida temprana en 0 ms cuando no existen comunicados con plazo activo
  @Cron(CronExpression.EVERY_MINUTE)
  async autoCloseExpiredBroadcasts(): Promise<void> {
    if (!this.hasPendingScheduledBroadcasts) return;

    try {
      const openBroadcasts = await this.prisma.orm.public.Ticket.select(
        'id',
        'code',
        'title',
        'creatorId',
      )
        .where((f) => f.status.eq('EN_PROCESO'))
        .where((f) => f.deletedAt.isNull())
        .all();

      const candidateTickets = openBroadcasts.filter((t) =>
        t.title.startsWith('[COMUNICADO'),
      );
      if (candidateTickets.length === 0) {
        // [v2.8.0 · NEW] Apaga el sondeo periódico hasta que se emita un nuevo comunicado con plazo
        this.hasPendingScheduledBroadcasts = false;
        return;
      }

      const now = Date.now();
      let activeScheduledCount = 0;

      for (const ticket of candidateTickets) {
        const histories = await this.prisma.orm.public.TicketHistory.select(
          'metadata',
          'createdAt',
        )
          .where((f) => f.ticketId.eq(ticket.id))
          .orderBy((f) => f.createdAt.desc())
          .all();

        const entryWithDeadline = histories.find((h) => {
          const meta = h.metadata as Record<string, unknown> | null;
          return meta && typeof meta['deadlineAt'] === 'string';
        });

        if (!entryWithDeadline) continue;

        const meta = entryWithDeadline.metadata as Record<string, unknown>;
        const deadlineMs = new Date(String(meta['deadlineAt'])).getTime();

        if (Number.isFinite(deadlineMs) && deadlineMs <= now) {
          const creator = await this.prisma.orm.public.User.select(
            'id',
            'name',
            'role',
          )
            .where({ id: ticket.creatorId })
            .first();

          await this.closeBroadcastAntecedent(
            ticket.id,
            {
              id: creator?.id ?? ticket.creatorId,
              name: creator?.name ?? 'Sistema Automático',
              role: creator?.role ?? 'ADMIN',
            },
            'Cierre automático al cumplirse el tiempo límite configurado.',
            'AUTO_EXPIRED',
          );

          this.logger.log(
            `Comunicado ${ticket.code} cerrado automáticamente por vencimiento de plazo.`,
          );
        } else if (Number.isFinite(deadlineMs) && deadlineMs > now) {
          activeScheduledCount++;
        }
      }

      // [v2.8.0 · NEW] Si no quedan comunicados abiertos con plazo pendiente, detiene consultas futuras
      if (activeScheduledCount === 0) {
        this.hasPendingScheduledBroadcasts = false;
      }
    } catch (error) {
      this.logger.warn(
        `Error controlado en cierre automático de comunicados: ${String(error)}`,
      );
    }
  }










      

 

  // [BLOQUE 8] Analítica de comunicados a nivel de Emisor y Receptor
  async getBroadcastMetrics() {
    const [tickets, notifications, histories, users] = await Promise.all([
      this.prisma.orm.public.Ticket.select(
        'id',
        'code',
        'title',
        'status',
        'creatorId',
        'createdAt',
        'closedAt',
      )
        .where((f) => f.deletedAt.isNull())
        .all(),
      this.prisma.orm.public.Notification.select(
        'id',
        'userId',
        'ticketId',
        'isRead',
      ).all(),
      this.prisma.orm.public.TicketHistory.select('ticketId', 'action').all(),
      this.prisma.orm.public.User.select('id', 'name', 'role', 'isActive')
        .where((f) => f.deletedAt.isNull())
        .all(),
    ]);

    const broadcastTickets = tickets.filter((t) =>
      t.title.startsWith('[COMUNICADO'),
    );
    const broadcastIds = new Set(broadcastTickets.map((t) => t.id));
    const broadcastNotifs = notifications.filter(
      (n) => n.ticketId && broadcastIds.has(n.ticketId),
    );

    const userMap = new Map(users.map((u) => [u.id, u]));
    const autoClosedSet = new Set(
      histories
        .filter((h) => h.action === 'BROADCAST_AUTO_CLOSED')
        .map((h) => h.ticketId),
    );

    // 1. Métricas por Emisor
    const senderStatsMap = new Map<
      string,
      {
        userId: string;
        name: string;
        role: string;
        issuedCount: number;
        openCount: number;
        closedManualCount: number;
        closedAutoCount: number;
        totalRecipients: number;
        confirmedRecipients: number;
      }
    >();

    for (const bt of broadcastTickets) {
      const u = userMap.get(bt.creatorId);
      const entry = senderStatsMap.get(bt.creatorId) ?? {
        userId: bt.creatorId,
        name: u?.name ?? 'Usuario',
        role: u?.role ?? 'ADMIN',
        issuedCount: 0,
        openCount: 0,
        closedManualCount: 0,
        closedAutoCount: 0,
        totalRecipients: 0,
        confirmedRecipients: 0,
      };

      entry.issuedCount++;
      if (bt.status === 'CERRADO') {
        if (autoClosedSet.has(bt.id)) entry.closedAutoCount++;
        else entry.closedManualCount++;
      } else {
        entry.openCount++;
      }

      const ticketNotifs = broadcastNotifs.filter((n) => n.ticketId === bt.id);
      entry.totalRecipients += ticketNotifs.length;
      entry.confirmedRecipients += ticketNotifs.filter((n) => n.isRead).length;

      senderStatsMap.set(bt.creatorId, entry);
    }

    const bySender = Array.from(senderStatsMap.values()).map((s) => ({
      ...s,
      readRatePercentage:
        s.totalRecipients > 0
          ? Math.round((s.confirmedRecipients / s.totalRecipients) * 100)
          : 100,
    }));

    // 2. Métricas por Receptor
    const receiverStatsMap = new Map<
      string,
      {
        userId: string;
        name: string;
        role: string;
        receivedCount: number;
        confirmedCount: number;
        pendingCount: number;
      }
    >();

    for (const n of broadcastNotifs) {
      const u = userMap.get(n.userId);
      const entry = receiverStatsMap.get(n.userId) ?? {
        userId: n.userId,
        name: u?.name ?? 'Colaborador',
        role: u?.role ?? 'EMPLEADO',
        receivedCount: 0,
        confirmedCount: 0,
        pendingCount: 0,
      };

      entry.receivedCount++;
      if (n.isRead) entry.confirmedCount++;
      else entry.pendingCount++;

      receiverStatsMap.set(n.userId, entry);
    }

    const byReceiver = Array.from(receiverStatsMap.values())
      .map((r) => ({
        ...r,
        compliancePercentage:
          r.receivedCount > 0
            ? Math.round((r.confirmedCount / r.receivedCount) * 100)
            : 100,
      }))
      .sort((a, b) => b.compliancePercentage - a.compliancePercentage);

    const totalConfirmed = broadcastNotifs.filter((n) => n.isRead).length;

    return {
      summary: {
        totalBroadcasts: broadcastTickets.length,
        openBroadcasts: broadcastTickets.filter((t) => t.status !== 'CERRADO')
          .length,
        closedManualBroadcasts: broadcastTickets.filter(
          (t) => t.status === 'CERRADO' && !autoClosedSet.has(t.id),
        ).length,
        closedAutoBroadcasts: broadcastTickets.filter(
          (t) => t.status === 'CERRADO' && autoClosedSet.has(t.id),
        ).length,
        overallReadPercentage:
          broadcastNotifs.length > 0
            ? Math.round((totalConfirmed / broadcastNotifs.length) * 100)
            : 100,
      },
      bySender,
      byReceiver,
    };
  }

  // [BLOQUE 9] Bandeja personal y confirmación individual ("✅ Enterado")
  async findMyNotifications(userId: string, onlyUnread = false) {
    let query = this.prisma.orm.public.Notification.select(
      'id',
      'ticketId',
      'type',
      'title',
      'message',
      'isRead',
      'createdAt',
    ).where((f) => f.userId.eq(userId));

    if (onlyUnread) {
      query = query.where((f) => f.isRead.eq(false));
    }

    return query.orderBy((f) => f.createdAt.desc()).all();
  }

  async getUnreadCount(userId: string) {
    const unread = await this.findMyNotifications(userId, true);
    return {
      unreadCount: unread.length,
    };
  }

  async markAsRead(notificationId: string, userId: string) {
    const notification = await this.prisma.orm.public.Notification.select(
      'id',
      'userId',
      'ticketId',
      'title',
      'isRead',
    )
      .where({ id: notificationId })
      .first();

    if (!notification) {
      throw new NotFoundException('La notificación solicitada no existe.');
    }

    if (notification.userId !== userId) {
      throw new ForbiddenException(
        'No tienes permiso para modificar una notificación de otro usuario.',
      );
    }

    const updated = await this.prisma.orm.public.Notification.select(
      'id',
      'title',
      'isRead',
    )
      .where({ id: notificationId })
      .update({ isRead: true });

    // Si estaba sin leer y es un comunicado (📢) con ticket antecedente, deja constancia de lectura
    if (
      !notification.isRead &&
      notification.ticketId &&
      notification.title.startsWith('📢')
    ) {
      try {
        const [reader, ticket] = await Promise.all([
          this.prisma.orm.public.User.select('name', 'role')
            .where({ id: userId })
            .first(),
          this.prisma.orm.public.Ticket.select('id', 'status')
            .where({ id: notification.ticketId })
            .first(),
        ]);

        if (reader && ticket && ticket.status !== 'CERRADO') {
          const timestamp = new Date().toLocaleString('es-PE', {
            timeZone: 'America/Lima',
          });
          await this.prisma.orm.public.Comment.create({
            ticketId: ticket.id,
            authorId: userId,
            isInternal: false,
            content: `✅ Confirmación de lectura: ${reader.name} (${reader.role}) marcó como enterado este comunicado el ${timestamp}.`,
          });
        }
      } catch (err) {
        this.logger.warn(
          `No se pudo registrar constancia de lectura en ticket ${notification.ticketId}: ${String(err)}`,
        );
      }
    }

    return {
      message: 'Notificación marcada como leída.',
      notification: updated,
    };
  }

  async markAllAsRead(userId: string) {
    await this.prisma.orm.public.Notification.where((f) => f.userId.eq(userId))
      .where((f) => f.isRead.eq(false))
      .update({ isRead: true });

    return {
      message: 'Todas tus notificaciones fueron marcadas como leídas.',
    };
  }







  // [v2.5] [BLOQUE 10] Auditoría direccional de comunicación (ADMIN->AGENTE, ADMIN->EMPLEADO, AGENTE->EMPLEADO) y correctivos
  async getInternalNotificationsAudit() {
    const [allNotifications, allTickets, users] = await Promise.all([
      this.prisma.orm.public.Notification.select(
        'id',
        'userId',
        'ticketId',
        'type',
        'title',
        'isRead',
        'createdAt',
      ).all(),
      this.prisma.orm.public.Ticket.select(
        'id',
        'code',
        'title',
        'status',
        'creatorId',
      )
        .where((f) => f.deletedAt.isNull())
        .all(),
      this.prisma.orm.public.User.select('id', 'name', 'role', 'isActive')
        .where((f) => f.deletedAt.isNull())
        .all(),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));
    const ticketMap = new Map(allTickets.map((t) => [t.id, t]));




    // [v2.7.0 · UPDATE] Incluye canal ascendente EMPLEADO -> ADMIN/AGENTE en la auditoría direccional
    type FlowKey =
      | 'ADMIN_TO_AGENTE'
      | 'ADMIN_TO_EMPLEADO'
      | 'AGENTE_TO_EMPLEADO'
      | 'EMPLEADO_TO_SOPORTE'
      | 'OTROS_SISTEMA';

    const flows: Record<
      FlowKey,
      { label: string; total: number; read: number; unread: number; readRate: number }
    > = {
      ADMIN_TO_AGENTE: {
        label: 'ADMIN ➔ AGENTE (Directivas y coordinación técnica)',
        total: 0,
        read: 0,
        unread: 0,
        readRate: 100,
      },
      ADMIN_TO_EMPLEADO: {
        label: 'ADMIN ➔ EMPLEADO (Comunicados institucionales y avisos)',
        total: 0,
        read: 0,
        unread: 0,
        readRate: 100,
      },
      AGENTE_TO_EMPLEADO: {
        label: 'AGENTE ➔ EMPLEADO (Seguimiento y recordatorios de tickets)',
        total: 0,
        read: 0,
        unread: 0,
        readRate: 100,
      },
      EMPLEADO_TO_SOPORTE: {
        label: 'EMPLEADO ➔ ADMIN / AGENTE (Consultas directas y seguimiento)',
        total: 0,
        read: 0,
        unread: 0,
        readRate: 100,
      },
      OTROS_SISTEMA: {
        label: 'SISTEMA / AUTOMÁTICAS (Eventos de ciclo de vida)',
        total: 0,
        read: 0,
        unread: 0,
        readRate: 100,
      },
    };




    const unreadByUser = new Map<
      string,
      { userId: string; name: string; role: string; unreadCount: number }
    >();

    for (const n of allNotifications) {
      const receiver = userMap.get(n.userId);
      const receiverRole = receiver?.role ?? 'EMPLEADO';

      
      // [v2.5] Identifica el rol emisor de forma estricta (sin falsos positivos por texto libre)
      let senderRole: string | null = null;
      if (n.ticketId && ticketMap.has(n.ticketId)) {
        const linkedTicket = ticketMap.get(n.ticketId)!;
        if (linkedTicket.title.startsWith('[COMUNICADO')) {
          senderRole = userMap.get(linkedTicket.creatorId)?.role ?? 'ADMIN';
        }
      }
      



      if (!senderRole) {
        if (
          n.title.startsWith('[ADMIN ·') ||
          n.title.startsWith('📢 [ACTUALIZADO · ADMIN')
        ) {
          senderRole = 'ADMIN';
        } else if (
          n.title.startsWith('[AGENTE ·') ||
          n.title.startsWith('📢 [ACTUALIZADO · AGENTE')
        ) {
          senderRole = 'AGENTE';
        } else if (n.title.startsWith('[EMPLEADO ·')) {
          // [v2.7.0 · NEW] Reconoce mensajes directos enviados por EMPLEADO
          senderRole = 'EMPLEADO';
        }
      }

      let flowKey: FlowKey = 'OTROS_SISTEMA';
      if (senderRole === 'ADMIN' && receiverRole === 'AGENTE') {
        flowKey = 'ADMIN_TO_AGENTE';
      } else if (senderRole === 'ADMIN' && receiverRole === 'EMPLEADO') {
        flowKey = 'ADMIN_TO_EMPLEADO';
      } else if (senderRole === 'AGENTE' && receiverRole === 'EMPLEADO') {
        flowKey = 'AGENTE_TO_EMPLEADO';
      } else if (
        senderRole === 'EMPLEADO' &&
        (receiverRole === 'ADMIN' || receiverRole === 'AGENTE')
      ) {
        flowKey = 'EMPLEADO_TO_SOPORTE';
      }



      flows[flowKey].total++;
      if (n.isRead) {
        flows[flowKey].read++;
      } else {
        flows[flowKey].unread++;
        const currentLag = unreadByUser.get(n.userId) ?? {
          userId: n.userId,
          name: receiver?.name ?? 'Usuario',
          role: receiverRole,
          unreadCount: 0,
        };
        currentLag.unreadCount++;
        unreadByUser.set(n.userId, currentLag);
      }
    }


    // [v2.5] Calcula porcentaje de efectividad por cada canal direccional
    (Object.keys(flows) as FlowKey[]).forEach((k) => {
      const f = flows[k];
      f.readRate = f.total > 0 ? Math.round((f.read / f.total) * 100) : 100;
    });

    const totalNotifications = allNotifications.length;
    const totalRead = allNotifications.filter((n) => n.isRead).length;
    const totalUnread = totalNotifications - totalRead;
    const globalReadRate =
      totalNotifications > 0
        ? Math.round((totalRead / totalNotifications) * 100)
        : 100;

    // [v2.5] Top 5 usuarios con mayor acumulación de notificaciones sin leer
    const topLaggingUsers = Array.from(unreadByUser.values())
      .sort((a, b) => b.unreadCount - a.unreadCount)
      .slice(0, 5);

    // [v2.5] Motor de diagnóstico y correctivos sugeridos por flujo
    const correctives: Array<{
      channel: string;
      severity: 'ALTA' | 'MEDIA' | 'OPTIMA';
      finding: string;
      action: string;
    }> = [];

    if (flows.ADMIN_TO_AGENTE.total > 0 && flows.ADMIN_TO_AGENTE.readRate < 85) {
      correctives.push({
        channel: 'ADMIN ➔ AGENTE',
        severity: 'ALTA',
        finding: `Efectividad de lectura en ${flows.ADMIN_TO_AGENTE.readRate}% (${flows.ADMIN_TO_AGENTE.unread} pendientes).`,
        action:
          'Exigir confirmación "Enterado" al inicio de turno y fijar plazo límite (expiresInMinutes) en directivas operativas.',
      });
    }

    if (flows.ADMIN_TO_EMPLEADO.total > 0 && flows.ADMIN_TO_EMPLEADO.readRate < 75) {
      correctives.push({
        channel: 'ADMIN ➔ EMPLEADO',
        severity: 'MEDIA',
        finding: `Lectura institucional en ${flows.ADMIN_TO_EMPLEADO.readRate}% (${flows.ADMIN_TO_EMPLEADO.unread} sin confirmar).`,
        action:
          'Redactar asuntos más concretos, segmentar por rol cuando aplique y cerrar comunicados con acta de seguimiento.',
      });
    }

    if (flows.AGENTE_TO_EMPLEADO.total > 0 && flows.AGENTE_TO_EMPLEADO.readRate < 70) {
      correctives.push({
        channel: 'AGENTE ➔ EMPLEADO',
        severity: 'MEDIA',
        finding: `Respuesta/lectura en seguimiento de tickets en ${flows.AGENTE_TO_EMPLEADO.readRate}%.`,
        action:
          'Reforzar recordatorios directos vinculados al ticketId y validar entrega SMTP cuando el colaborador no responda en Swagger.',
      });
    }


    // [v2.7.0 · NEW] Correctivo si los mensajes ascendentes de EMPLEADO tienen baja tasa de lectura por soporte
    if (flows.EMPLEADO_TO_SOPORTE.total > 0 && flows.EMPLEADO_TO_SOPORTE.readRate < 80) {
      correctives.push({
        channel: 'EMPLEADO ➔ ADMIN / AGENTE',
        severity: 'MEDIA',
        finding: `Atención a consultas directas de colaboradores en ${flows.EMPLEADO_TO_SOPORTE.readRate}% (${flows.EMPLEADO_TO_SOPORTE.unread} sin leer).`,
        action:
          'Revisar la pastilla de alertas en vivo durante el turno para dar acuse de recibo rápido a solicitudes internas.',
      });
    }


    if (correctives.length === 0) {
      correctives.push({
        channel: 'TODOS LOS CANALES',
        severity: 'OPTIMA',
        finding: `Tasa global de lectura saludable (${globalReadRate}%).`,
        action:
          'Mantener la política actual de comunicados con plazo límite y seguimiento en bandeja operativa.',
      });
    }

    return {
      generatedAt: new Date().toISOString(),
      summary: {
        totalNotifications,
        totalRead,
        totalUnread,
        globalReadRate,
      },
      flows,
      topLaggingUsers,
      correctives,
    };
  }



}
