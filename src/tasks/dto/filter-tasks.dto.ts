// src/tasks/dto/filter-tasks.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { TicketPriorityDto } from './create-task.dto.js';

// review: Estados válidos del ciclo de vida del ticket
export enum TicketStatusDto {
  ABIERTO = 'ABIERTO',
  EN_PROCESO = 'EN_PROCESO',
  RESUELTO = 'RESUELTO',
  CERRADO = 'CERRADO',
}

// review: DTO de consulta para filtrar tickets por estado, prioridad, categoría o agente asignado
export class FilterTasksDto {
  @ApiPropertyOptional({ enum: TicketStatusDto, description: 'Filtrar por estado.' })
  @IsOptional()
  @IsEnum(TicketStatusDto, { message: 'Estado de filtro inválido.' })
  status?: TicketStatusDto;

  @ApiPropertyOptional({ enum: TicketPriorityDto, description: 'Filtrar por prioridad.' })
  @IsOptional()
  @IsEnum(TicketPriorityDto, { message: 'Prioridad de filtro inválida.' })
  priority?: TicketPriorityDto;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de categoría.' })
  @IsOptional()
  @IsUUID('4', { message: 'categoryId debe ser un UUID válido.' })
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Filtrar por UUID de agente asignado.' })
  @IsOptional()
  @IsUUID('4', { message: 'assigneeId debe ser un UUID válido.' })
  assigneeId?: string;
}
