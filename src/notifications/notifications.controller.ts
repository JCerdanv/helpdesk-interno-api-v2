// src/notifications/notifications.controller.ts

import {
  Body, 
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { SendNotificationDto } from './dto/send-notification.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('Notificaciones')
@ApiBearerAuth('bearer')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: '[AUTENTICADO] US-18 · Consultar mi bandeja de notificaciones',
  })
  @ApiQuery({
    name: 'onlyUnread',
    required: false,
    type: Boolean,
    example: false,
    description: 'Si es true, devuelve únicamente las notificaciones sin leer.',
  })
  @ApiOkResponse({ description: 'Listado de notificaciones del usuario.' })
  findMyNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query('onlyUnread') onlyUnread?: string,
  ) {
    // review: Evalúa estrictamente 'true' para evitar que enableImplicitConversion convierta "false" en true
    return this.notificationsService.findMyNotifications(
      user.id,
      onlyUnread === 'true',
    );
  }

  @Get('unread-count')
  @ApiOperation({
    summary: '[AUTENTICADO] Obtener contador de notificaciones sin leer',
  })
  @ApiOkResponse({ description: 'Cantidad de notificaciones pendientes.' })
  getUnreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.getUnreadCount(user.id);
  }

  @Patch('read-all')
  @ApiOperation({
    summary: '[AUTENTICADO] Marcar todas mis notificaciones como leídas',
  })
  @ApiOkResponse({ description: 'Bandeja actualizada.' })
  markAllAsRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllAsRead(user.id);
  }

  @Patch(':id/read')
  @ApiOperation({
    summary: '[AUTENTICADO] Marcar una notificación específica como leída',
  })
  @ApiOkResponse({ description: 'Notificación marcada como leída.' })
  markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notificationsService.markAsRead(id, user.id);
  }

  // review: v2.0 · Enviar alerta o recordatorio directo a un empleado o agente
  @Post('send')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary: '[ADMIN, AGENTE] Enviar alerta o recordatorio directo a un usuario',
    description:
      'Permite al administrador o agente enviar un recordatorio de ticket pendiente o aviso directo que aparece en tiempo real en la bandeja del destinatario.',
  })
  @ApiOkResponse({ description: 'Alerta enviada correctamente.' })
  sendNotification(
    @Body() dto: SendNotificationDto,
    @CurrentUser() sender: AuthenticatedUser,
  ) {
    return this.notificationsService.sendDirectNotification(dto, sender);
  }

}
