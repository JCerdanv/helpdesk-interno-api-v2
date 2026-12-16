// src/tasks/dto/create-task.dto.ts

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

// review: Conjunto cerrado de prioridades permitido por el modelo de datos
export enum TicketPriorityDto {
  BAJA = 'BAJA',
  MEDIA = 'MEDIA',
  ALTA = 'ALTA',
  URGENTE = 'URGENTE',
}

// review: Canales omnicanal soportados para el ingreso de solicitudes
export enum TicketChannelDto {
  WEB = 'WEB',
  WHATSAPP = 'WHATSAPP',
  FACEBOOK = 'FACEBOOK',
  TELEFONO = 'TELEFONO',
  SMS = 'SMS',
  CORREO = 'CORREO',
}

export class CreateTaskDto {
  @ApiProperty({
    example: 'Sin conexión a internet en sala de reuniones',
    description: 'Título corto y descriptivo de la incidencia.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El título debe ser un texto.' })
  @IsNotEmpty({ message: 'El título es obligatorio.' })
  @MaxLength(150, { message: 'El título no puede superar los 150 caracteres.' })
  title!: string;

  @ApiProperty({
    example: 'El punto de red de la pared no entrega dirección IP al conectar la laptop.',
    description: 'Descripción detallada del problema o requerimiento.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'La descripción debe ser un texto.' })
  @IsNotEmpty({ message: 'La descripción es obligatoria.' })
  description!: string;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'UUID de una categoría activa existente.',
  })
  @IsUUID('4', { message: 'El categoryId debe ser un UUID v4 válido.' })
  @IsNotEmpty({ message: 'La categoría es obligatoria.' })
  categoryId!: string;

  @ApiPropertyOptional({
    enum: TicketPriorityDto,
    default: TicketPriorityDto.MEDIA,
    description: 'Prioridad de atención del ticket.',
  })
  @IsOptional()
  @IsEnum(TicketPriorityDto, {
    message: 'La prioridad debe ser BAJA, MEDIA, ALTA o URGENTE.',
  })
  priority?: TicketPriorityDto;

  @ApiPropertyOptional({
    enum: TicketChannelDto,
    default: TicketChannelDto.WEB,
    description: 'Canal omnicanal por el cual ingresó la solicitud.',
  })
  @IsOptional()
  @IsEnum(TicketChannelDto, {
    message: 'El canal debe ser WEB, WHATSAPP, FACEBOOK, TELEFONO, SMS o CORREO.',
  })
  channel?: TicketChannelDto;

  @ApiPropertyOptional({
    example: '+51 987 654 321',
    description: 'Teléfono, WhatsApp o perfil de contacto opcional del solicitante.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString({ message: 'El dato de contacto debe ser un texto.' })
  @MaxLength(150, { message: 'El dato de contacto no puede superar los 150 caracteres.' })
  contactInfo?: string;
}
