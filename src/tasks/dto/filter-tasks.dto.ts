// src/tasks/dto/filter-tasks.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { TicketPriorityDto } from './create-task.dto.js';

// review: Estados válidos del ciclo de vida del ticket
export enum TicketStatusDto {
  ABIERTO = 'ABIERTO',
  EN_PROCESO = 'EN_PROCESO',
  RESUELTO = 'RESUELTO',
  CERRADO = 'CERRADO',
}

// review: DTO de consulta con filtros de negocio y paginación estándar (page, limit)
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

  @ApiPropertyOptional({ default: 1, minimum: 1, description: 'Número de página (1-based).' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page debe ser un número entero.' })
  @Min(1, { message: 'La página mínima es 1.' })
  page?: number = 1;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50, description: 'Registros por página.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit debe ser un número entero.' })
  @Min(1, { message: 'El límite mínimo es 1.' })
  @Max(50, { message: 'El límite máximo es 50.' })
  limit?: number = 10;
}
