// src/notifications/notifications.controller.ts

import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('Notificaciones')
@ApiBearerAuth('bearer')
@UseGuards(JwtAuthGuard)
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
}
