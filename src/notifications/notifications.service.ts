// src/notifications/notifications.service.ts

import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service.js';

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

  constructor(private readonly prisma: PrismaService) {
    // review: Inicializa transporte SMTP solo si están configuradas las variables en .env
    const host = process.env['SMTP_HOST'];
    const port = Number(process.env['SMTP_PORT'] ?? 587);
    const user = process.env['SMTP_USER'];
    const pass = process.env['SMTP_PASS'];

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      this.logger.log(`Canal SMTP configurado en ${host}:${port}`);
    } else {
      this.logger.log(
        'Canal SMTP sin credenciales en .env: operando en modo persistencia BD + log de consola.',
      );
    }
  }

  // review: US-18, US-19 y US-20 · Despacha notificación en BD + correo de forma desacoplada (nunca lanza excepción)
  async dispatch(payload: DispatchNotificationPayload): Promise<void> {
    try {
      await this.prisma.orm.public.Notification.create({
        userId: payload.userId,
        ticketId: payload.ticketId ?? null,
        type: payload.type,
        title: payload.title,
        message: payload.message,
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
          if (this.transporter) {
            await this.transporter.sendMail({
              from: `"Help Desk Interno" <${process.env['SMTP_USER']}>`,
              to: recipient.ecorreo,
              subject: `[Help Desk] ${payload.title}`,
              text: `Hola ${recipient.name},\n\n${payload.message}\n\nEquipo de Soporte TI`,
            });
            this.logger.log(
              `Correo enviado a ${recipient.ecorreo} (${payload.type})`,
            );
          } else {
            this.logger.log(
              `[Notificación simulada -> ${recipient.ecorreo}] ${payload.title}: ${payload.message}`,
            );
          }
        }
      }
    } catch (error) {
      // review: Aislamiento de fallos: una caída de SMTP jamás revierte el ticket o comentario
      this.logger.warn(
        `Fallo controlado al despachar notificación (${payload.type}) para usuario ${payload.userId}: ${String(error)}`,
      );
    }
  }



    // review: v2.0 · Envío directo de recordatorios o alertas ejecutivas desde ADMIN o AGENTE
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





  // review: US-18 · Consulta la bandeja de notificaciones del usuario autenticado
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

  // review: Devuelve el total de notificaciones sin leer para badges en frontend o Swagger
  async getUnreadCount(userId: string) {
    const unread = await this.findMyNotifications(userId, true);
    return {
      unreadCount: unread.length,
    };
  }

  // review: Marca una notificación individual como leída verificando propiedad
  async markAsRead(notificationId: string, userId: string) {
    const notification = await this.prisma.orm.public.Notification.select(
      'id',
      'userId',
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

    return {
      message: 'Notificación marcada como leída.',
      notification: updated,
    };
  }

  // review: Marca todas las notificaciones pendientes del usuario como leídas
  async markAllAsRead(userId: string) {
    await this.prisma.orm.public.Notification.where((f) => f.userId.eq(userId))
      .where((f) => f.isRead.eq(false))
      .update({ isRead: true });

    return {
      message: 'Todas tus notificaciones fueron marcadas como leídas.',
    };
  }
}
