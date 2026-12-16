// src/tasks/dto/create-comment.dto.ts

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

// review: DTO para registrar comentarios públicos o notas internas de soporte (US-15)
export class CreateCommentDto {
  @ApiProperty({
    example: 'Se reinició el puerto del switch, por favor valida si ya tienes conexión.',
    description: 'Contenido del comentario en el ticket.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El comentario debe ser un texto.' })
  @IsNotEmpty({ message: 'El contenido del comentario es obligatorio.' })
  content!: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Solo ADMIN/AGENTE: marca el comentario como nota interna.',
  })
  @IsOptional()
  @IsBoolean({ message: 'isInternal debe ser booleano.' })
  isInternal?: boolean;
}
