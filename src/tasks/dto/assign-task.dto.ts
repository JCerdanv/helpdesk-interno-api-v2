// src/tasks/dto/assign-task.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

// review: DTO para asignar un ticket exclusivamente a un usuario activo con rol AGENTE (US-14)
export class AssignTaskDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'UUID de un usuario activo con rol AGENTE.',
  })
  @IsUUID('4', { message: 'El assigneeId debe ser un UUID v4 válido.' })
  @IsNotEmpty({ message: 'El agente asignado es obligatorio.' })
  assigneeId!: string;
}
