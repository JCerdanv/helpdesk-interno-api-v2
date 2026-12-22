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
  private transporter: Transporter | null = null;

  constructor(private readonly prisma: PrismaService) {
    this.initMailTransporter();
  }

  // review: Inicializa el transporte SMTP leyendo .env (compatible con Ethereal, Mailtrap, Resend o Gmail App Password)
  private initMailTransporter() {
    const host = process.env['SMTP_HOST']?.trim();
    const port = Number(process.env['SMTP_PORT'] ?? 587);
    const secure = process.env['SMTP_SECURE'] === 'true' || port === 465;
    const user = process.env['SMTP_USER']?.trim();
    const pass = process.env['SMTP_PASS']?.trim();

    if (!host || !user || !pass) {
      this.logger.log(
        'Canal SMTP sin credenciales en .env: operando en modo persistencia BD + log de consola.',
      );
      this.transporter = null;
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });

    this.logger.log(
      `Canal SMTP inicializado en ${host}:${port} (secure=${secure})`,
    );
  }

  // review: Identifica si el servidor SMTP configurado es una bandeja simulada (Ethereal / Mailtrap / local)
  private isSandboxSmtp(): boolean {
    const host = (process.env['SMTP_HOST'] ?? '').toLowerCase();
    return (
      host.includes('ethereal.email') ||
      host.includes('mailtrap.io') ||
      host.includes('localhost') ||
      host.includes('127.0.0.1')
    );
  }

  // review: Escapa caracteres HTML básicos en title/message antes de incrustarlos en la plantilla de correo
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // review: US-18, US-19 y US-20 · Despacha notificación en BD + correo de forma desacoplada (nunca lanza excepción)
  async dispatch(payload: DispatchNotificationPayload): Promise<void> {
    try {
      const recipient = await this.prisma.orm.public.User.select(
        'id',
        'name',
        'ecorreo',
        'isActive',
        'deletedAt',
      )
        .where({ id: payload.userId })
        .first();

      if (!recipient || recipient.deletedAt !== null || !recipient.isActive) {
        this.logger.warn(
          `Notificación omitida: destinatario ${payload.userId} no existe o está inactivo.`,
        );
        return;
      }

      await this.prisma.orm.public.Notification.create({
        userId: recipient.id,
        ticketId: payload.ticketId ?? null,
        type: payload.type,
        title: payload.title.trim(),
        message: payload.message.trim(),
      });

      if (payload.sendEmail !== false) {
        await this.sendEmailSafe({
          to: recipient.ecorreo,
          recipientName: recipient.name,
          title: payload.title,
          message: payload.message,
          type: payload.type,
        });
      }
    } catch (error) {
      // review: Aislamiento de fallos: una caída de SMTP jamás revierte el ticket o comentario




        this.logger.warn(
        `Fallo controlado al despachar notificación (${payload.type}) para usuario ${payload.userId}: ${String(error)}`,
      );
    }
  }

  // review: Protege contra rebotes cuando se usa SMTP real (Resend/Gmail) con usuarios ficticios *.local del seed
  private async sendEmailSafe(params: {
    to: string;
    recipientName: string;
    title: string;
    message: string;
    type: NotificationEventType;
  }): Promise<void> {
    if (!this.transporter) {
      this.logger.log(
        `[Notificación simulada -> ${params.to}] ${params.title}: ${params.message}`,
      );
      return;
    }

    const normalizedEmail = params.to.trim().toLowerCase();
    const isLocalSeedEmail = normalizedEmail.endsWith('.local');

    if (isLocalSeedEmail && !this.isSandboxSmtp()) {
      this.logger.debug(
        `Envío SMTP real omitido para dominio ficticio de prueba (${normalizedEmail}). Notificación guardada en BD.`,
      );
      return;
    }

    const from =
      process.env['SMTP_FROM']?.trim() ||
      `"Help Desk Interno" <${process.env['SMTP_USER']}>`;

    const safeName = this.escapeHtml(params.recipientName);
    const safeTitle = this.escapeHtml(params.title);
    const safeMessage = this.escapeHtml(params.message);

    try {
      const info = await this.transporter.sendMail({
        from,
        to: params.to,
        subject: `[Help Desk] ${params.title}`,
        text: `Hola ${params.recipientName},\n\n${params.message}\n\nEquipo de Soporte TI`,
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
                Evento: ${params.type} · Equipo de Soporte TI
              </div>
            </div>
          </div>
        `,
      });

      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        this.logger.log(
          `Correo Ethereal enviado a ${params.to} (${params.type}) -> Vista previa: ${previewUrl}`,
        );
      } else {
        this.logger.log(`Correo enviado a ${params.to} (${params.type})`);
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`No se pudo enviar correo SMTP a ${params.to}: ${errMsg}`);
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
