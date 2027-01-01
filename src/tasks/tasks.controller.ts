// src/tasks/tasks.controller.ts

// [v2.6.2 · UPDATE] Eliminados UseGuards, JwtAuthGuard y RolesGuard redundantes (ya registrados globalmente en AppModule)
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
// [v2.8.1 · NEW] Importa Throttle para proteger exportaciones CSV pesadas contra ráfagas
import { Throttle } from '@nestjs/throttler';

import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AssignTaskDto } from './dto/assign-task.dto.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import { CreateTaskDto } from './dto/create-task.dto.js';
import { FilterTasksDto } from './dto/filter-tasks.dto.js';
import { RateTaskDto } from './dto/rate-task.dto.js';
import { UpdateTaskStatusDto } from './dto/update-task-status.dto.js';
import { TasksService } from './tasks.service.js';

@ApiTags('Tickets (Incidencias)')
@ApiBearerAuth('bearer')
// [v2.6.2 · UPDATE] Guardias JWT y Roles heredados del registro global APP_GUARD
@Controller('tasks')
export class TasksController {

  constructor(private readonly tasksService: TasksService) {}

  @Post()
  @ApiOperation({ summary: '[AUTENTICADO] US-10 · Reportar una nueva incidencia (Ticket)' })
  @ApiCreatedResponse({ description: 'Ticket creado correctamente.' })
  create(
    @Body() dto: CreateTaskDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.create(dto, user);
  }

  @Get()
  @ApiOperation({
    summary: '[AUTENTICADO] US-11 / US-12 · Listar tickets (EMPLEADO ve los suyos; ADMIN/AGENTE ven todos)',
  })
  @ApiOkResponse({ description: 'Listado de tickets filtrados.' })
  findAll(
    @Query() filters: FilterTasksDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.findAll(filters, user);
  }

  @Get('metrics')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({ summary: '[ADMIN, AGENTE] US-17 · Consultar métricas agregadas del Help Desk' })
  @ApiOkResponse({ description: 'Métricas por estado, categoría, SLA y CSAT.' })
  getMetrics() {
    return this.tasksService.getMetrics();
  }

  
  @Get('metrics/productivity/export')
  @Roles('ADMIN', 'AGENTE')
  // [v2.8.1 · NEW] Limita descargas CSV agregadas a 6 req/min por IP para proteger el pool de 5 conexiones
  @Throttle({ default: { limit: 6, ttl: 60_000 } })

  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="productividad-personal.csv"')
  @ApiProduces('text/csv')
  
  
  // [v2.6.2 · UPDATE] Alinea descripción OpenAPI con la codificación real UTF-8 con BOM
  @ApiOperation({
    summary: '[ADMIN, AGENTE] Valor agregado · Exportar productividad diaria del personal a CSV (UTF-8 BOM para Excel)',
  })
  @ApiOkResponse({ description: 'Archivo CSV descargable en codificación UTF-8 con BOM listo para Excel.' })

  exportProductivityCsv() {
    return this.tasksService.exportProductivityCsv();
  }

  @Get(':id')
  @ApiOperation({ summary: '[AUTENTICADO] Ver detalle de un ticket y sus comentarios' })
  @ApiOkResponse({ description: 'Detalle completo del ticket.' })
  @ApiNotFoundResponse({ description: 'El ticket no existe.' })
  @ApiForbiddenResponse({ description: 'No puedes ver tickets de otro empleado.' })
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.findOne(id, user);
  }

  @Get(':id/quick-replies')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary: '[ADMIN, AGENTE] Valor agregado · Plantillas de respuesta rápida listas para copiar y pegar',
  })
  @ApiOkResponse({ description: 'Plantillas interpoladas con datos del ticket.' })
  getQuickReplies(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.getQuickReplies(id, user);
  }

  @Patch(':id/assign')
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({ summary: '[ADMIN, AGENTE] US-14 · Asignar ticket a un agente disponible' })
  @ApiOkResponse({ description: 'Ticket asignado correctamente.' })
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignTaskDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.assign(id, dto, user);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: '[AUTENTICADO] US-13 / US-19 · Cambiar estado y notificar al creador' })
  @ApiOkResponse({ description: 'Estado actualizado correctamente.' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.updateStatus(id, dto, user);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: '[AUTENTICADO] US-15 · Agregar comentario en un ticket abierto/activo' })
  @ApiCreatedResponse({ description: 'Comentario registrado.' })
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.addComment(id, dto, user);
  }

  @Get(':id/comments')
  @ApiOperation({ summary: '[AUTENTICADO] US-16 · Ver historial cronológico de comentarios' })
  @ApiOkResponse({ description: 'Comentarios del ticket.' })
  getComments(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.getComments(id, user);
  }

  @Patch(':id/rate')
  @Roles('EMPLEADO')
  @ApiOperation({ summary: '[EMPLEADO] Valor agregado · Calificar atención recibida (CSAT 1-5)' })
  @ApiOkResponse({ description: 'Calificación registrada.' })
  rateTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RateTaskDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tasksService.rateTicket(id, dto, user);
  }
}
