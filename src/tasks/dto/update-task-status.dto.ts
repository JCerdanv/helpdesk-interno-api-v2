// src/tasks/dto/update-task-status.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { TicketStatusDto } from './filter-tasks.dto.js';

// review: DTO para transiciones controladas de estado (US-13)
export class UpdateTaskStatusDto {
  @ApiProperty({
    enum: TicketStatusDto,
    example: TicketStatusDto.EN_PROCESO,
    description: 'Nuevo estado válido dentro del ciclo de vida del ticket.',
  })
  @IsEnum(TicketStatusDto, {
    message: 'El estado debe ser ABIERTO, EN_PROCESO, RESUELTO o CERRADO.',
  })
  @IsNotEmpty({ message: 'El estado es obligatorio.' })
  status!: TicketStatusDto;
}
