// src/notifications/notifications.controller.ts

// [v2.7.0 · NEW] Dependencias para Server-Sent Events (SSE) en tiempo real
import {
  Body,
  Controller,
  Get,
  MessageEvent,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Sse,
  UnauthorizedException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { from, fromEvent, Observable } from 'rxjs';
import { filter, map, switchMap } from 'rxjs/operators';
import { AuthService } from '../auth/auth.service.js';
import { Public } from '../common/decorators/public.decorator.js';

// [v2.6.2 · UPDATE] Eliminados UseGuards, JwtAuthGuard y RolesGuard redundantes (ya registrados globalmente en AppModule)
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
// [v2.8.1 · NEW] Importa Throttle para proteger auditorías completas de notificaciones contra ráfagas
import { Throttle } from '@nestjs/throttler';

import { IsBooleanString, IsOptional } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  BroadcastNotificationDto,
  CloseBroadcastDto,
  UpdateBroadcastDto,
} from './dto/broadcast-notification.dto.js';
import { SendNotificationDto } from './dto/send-notification.dto.js';
import { NotificationsService } from './notifications.service.js';


class ListNotificationsQueryDto {
  @IsOptional()
  @IsBooleanString({
    message: 'onlyUnread debe ser true o false.',
  })
  onlyUnread?: string;
}

@ApiTags('Notificaciones')
@ApiBearerAuth('bearer')
// [v2.6.2 · UPDATE] Guardias JWT y Roles heredados del registro global APP_GUARD
@Controller('notifications')
export class NotificationsController {

  constructor(   
    private readonly notificationsService: NotificationsService,
    // [v2.7.0 · NEW]
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
  ) {}


  // [BLOQUE 1] Envío individual de aviso directo a un usuario específico
  // [v2.7.0 · UPDATE] Habilita envío directo simétrico para ADMIN, AGENTE y EMPLEADO
  @Post('send')
  //@Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    // summary: '[ADMIN, AGENTE] Enviar recordatorio o alerta directa',
    // description:
    //  'Permite al administrador o agente enviar un mensaje directo persistente (y correo si está configurado) a cualquier usuario activo.',
    summary: '[AUTENTICADO] Enviar recordatorio, consulta rápida o alerta directa',
    description:
      'Permite a cualquier usuario autenticado (ADMIN, AGENTE o EMPLEADO) enviar un mensaje directo persistente a otro usuario activo.',
  })
  sendDirectNotification(
    @Body() dto: SendNotificationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notificationsService.sendDirectNotification(dto, user);
  }

  // [BLOQUE 2] Emisión masiva de comunicado con creación automática de Ticket Antecedente
  @Post('broadcast')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary: '[ADMIN, AGENTE] Emitir comunicado masivo con ticket antecedente',
    description:
      'Difunde un comunicado a todo el personal activo o por rol, con plazo opcional de cierre automático y ticket maestro en Comunicacion Interna.',
  })
  sendBroadcast(
    @Body() dto: BroadcastNotificationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notificationsService.sendBroadcastNotification(dto, user);
  }

// src/notifications/notifications.controller.ts

  // [BLOQUE 2B] Analítica de comunicados a nivel de Emisor y Receptor
  @Get('broadcast/metrics')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary: '[ADMIN, AGENTE] Métricas de comunicados por Emisor y Receptor',
    description:
      'Devuelve el resumen global de comunicados emitidos, tasa de confirmación por emisor y porcentaje de cumplimiento por receptor.',
  })
  getBroadcastMetrics() {
    return this.notificationsService.getBroadcastMetrics();
  }

  // [v2.5] [BLOQUE 2C] Auditoría de uso interno de notificaciones (solo ADMIN) para evaluación en pantalla y PDF
  @Get('internal-audit')
  @Roles('ADMIN')
  // [v2.8.1 · NEW] Limita auditorías globales a 6 req/min por IP para evitar picos de lectura en Supabase
  @Throttle({ default: { limit: 6, ttl: 60_000 } })

  @ApiOperation({
    summary: '[ADMIN] Auditoría de uso interno de notificaciones y recomendaciones',
    description:
      'Evalúa tasas de lectura en comunicados vs. alertas operativas, pendientes por rol y sugerencias de mejora interna.',
  })
  getInternalAudit() {
    return this.notificationsService.getInternalNotificationsAudit();
  }


  // [BLOQUE 3] Edición de comunicado abierto + fe de erratas + reinicio de confirmación (isRead=false)
  @Patch('broadcast/:ticketId')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary:
      '[ADMIN, AGENTE] Editar comunicado activo y reiniciar confirmación de lectura',
    description:
      'Actualiza el mensaje del comunicado abierto, deja constancia de edición en comentarios y vuelve a marcar las notificaciones como no leídas.',
  })
  updateBroadcast(
    @Param('ticketId', new ParseUUIDPipe({ version: '4' })) ticketId: string,
    @Body() dto: UpdateBroadcastDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notificationsService.updateAndResetBroadcast(
      ticketId,
      dto,
      user,
    );
  }

  // [BLOQUE 4] Cierre formal del comunicado con generación automática de Acta de Lectura
  @Patch('broadcast/:ticketId/close')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary:
      '[ADMIN, AGENTE] Cerrar comunicado masivo y generar acta automática',
    description:
      'Calcula porcentaje de lectura, inserta el acta final en comentarios del ticket antecedente, limpia alertas restantes y cierra el caso.',
  })
  closeBroadcast(
    @Param('ticketId', new ParseUUIDPipe({ version: '4' })) ticketId: string,
    @Body() dto: CloseBroadcastDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notificationsService.closeBroadcastAntecedent(
      ticketId,
      user,
      dto?.closingNote,
    );
  }

  // [BLOQUE 5] Consulta de bandeja personal del usuario autenticado
  @Get()
  @ApiOperation({
    summary: '[AUTENTICADO] Listar mis notificaciones internas',
    description:
      'Devuelve las notificaciones del usuario autenticado ordenadas de la más reciente a la más antigua.',
  })
  @ApiQuery({
    name: 'onlyUnread',
    required: false,
    type: Boolean,
    description: 'Si es true, filtra únicamente notificaciones sin leer.',
  })
  findMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.notificationsService.findMyNotifications(
      user.id,
      query.onlyUnread === 'true',
    );
  }

  @Get('unread-count')
  @ApiOperation({
    summary: '[AUTENTICADO] Contar notificaciones sin leer',
  })
  getUnreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.getUnreadCount(user.id);
  }

  // [BLOQUE 6] Marcado individual como leída (dispara constancia de lectura si es comunicado)
  @Patch(':id/read')
  @ApiOperation({
    summary: '[AUTENTICADO] Marcar una notificación como leída (o Enterado)',
  })
  markAsRead(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notificationsService.markAsRead(id, user.id);
  }

  @Patch('read-all')
  @ApiOperation({
    summary: '[AUTENTICADO] Marcar todas mis notificaciones como leídas',
  })
  markAllAsRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllAsRead(user.id);
  }



  // [BLOQUE 7] Canal SSE en tiempo real autenticado por ticket efímero (?streamToken=...)
  // [v2.7.0 · NEW] Canal SSE en tiempo real autenticado por ticket efímero (?streamToken=...)
  @Public()
  @Sse('stream')
  @ApiOperation({
    summary: '[SSE] Suscripción en tiempo real a alertas y notificaciones del usuario',
  })
  streamNotifications(
    @Query('streamToken') streamToken?: string,
  ): Observable<MessageEvent> {
    if (!streamToken) {
      throw new UnauthorizedException('Parámetro streamToken requerido.');
    }

    return from(this.authService.verifyStreamToken(streamToken)).pipe(
      switchMap((verifiedUserId) =>
        fromEvent<{
          userId: string;
          ticketId: string | null;
          type: string;
          title: string;
          message: string;
          createdAt: string;
        }>(this.eventEmitter, 'notification.created').pipe(
          filter((event) => event.userId === verifiedUserId),
          map(
            (event): MessageEvent => ({
              type: 'notification',
              data: event,
            }),
          ),
        ),
      ),
    );
  }


}
