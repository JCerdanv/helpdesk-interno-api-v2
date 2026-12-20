// src/notifications/dto/send-notification.dto.ts

import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class SendNotificationDto {
  @ApiProperty({
    example: '00000000-0000-0000-0000-000000000000',
    description: 'UUID del usuario destinatario (AGENTE o EMPLEADO).',
  })
  @IsUUID('4', { message: 'El userId debe ser un UUID válido.' })
  userId!: string;

  @ApiPropertyOptional({
    example: '00000000-0000-0000-0000-000000000000',
    description: 'UUID opcional del ticket relacionado.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'El ticketId debe ser un UUID válido.' })
  ticketId?: string;

  @ApiProperty({
    example: 'Recordatorio urgente de atención',
    description: 'Título breve del aviso o recordatorio.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El título debe ser un texto.' })
  @IsNotEmpty({ message: 'El título es obligatorio.' })
  @MaxLength(150, { message: 'El título no debe superar los 150 caracteres.' })
  title!: string;

  @ApiProperty({
    example: 'Por favor priorizar el ticket urgente asignado antes del cierre de turno.',
    description: 'Contenido del recordatorio o mensaje.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El mensaje debe ser un texto.' })
  @IsNotEmpty({ message: 'El mensaje es obligatorio.' })
  @MaxLength(1000, { message: 'El mensaje no debe superar los 1000 caracteres.' })
  message!: string;
}
