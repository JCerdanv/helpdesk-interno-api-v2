// src/tasks/dto/rate-task.dto.ts

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// review: DTO para encuesta de satisfacción CSAT (1 a 5 estrellas) al resolver o cerrar un ticket
export class RateTaskDto {
  @ApiProperty({
    example: 5,
    minimum: 1,
    maximum: 5,
    description: 'Calificación de satisfacción CSAT de 1 a 5 estrellas.',
  })
  @IsInt({ message: 'La calificación debe ser un número entero.' })
  @Min(1, { message: 'La calificación mínima es 1.' })
  @Max(5, { message: 'La calificación máxima es 5.' })
  rating!: number;

  @ApiPropertyOptional({
    example: 'Atención rápida y clara por parte del agente.',
    description: 'Comentario opcional de retroalimentación.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString({ message: 'El comentario debe ser un texto.' })
  @MaxLength(300, { message: 'El comentario no puede superar los 300 caracteres.' })
  ratingComment?: string;
}
