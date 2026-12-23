// src/notifications/dto/broadcast-notification.dto.ts

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

// [BLOQUE 1] DTO para emitir un nuevo comunicado masivo con tiempo límite opcional
export class BroadcastNotificationDto {
  @ApiPropertyOptional({
    enum: ['ALL', 'AGENTE', 'EMPLEADO'],
    default: 'ALL',
    description:
      'Público objetivo: ALL (todo el personal activo), AGENTE o EMPLEADO.',
  })
  @IsOptional()
  @IsIn(['ALL', 'AGENTE', 'EMPLEADO'], {
    message: 'targetRole debe ser ALL, AGENTE o EMPLEADO.',
  })
  targetRole?: 'ALL' | 'AGENTE' | 'EMPLEADO';

  @ApiPropertyOptional({
    example: 60,
    description:
      'Tiempo límite opcional en minutos (1 a 1440) para cierre automático con acta. Si se omite, queda para cierre manual.',
  })
  @IsOptional()
  @IsInt({ message: 'expiresInMinutes debe ser un número entero.' })
  @Min(1, { message: 'El tiempo límite mínimo es 1 minuto.' })
  @Max(1440, { message: 'El tiempo límite máximo es 1440 minutos (24 horas).' })
  expiresInMinutes?: number;

  @ApiProperty({
    example: 'Reunión general 11:00 AM · Horario de atención',
    description: 'Título o asunto corto del comunicado',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'El título del comunicado es obligatorio.' })
  @MinLength(4)
  @MaxLength(120)
  title!: string;

  @ApiProperty({
    example:
      'Hoy reunión interna a las 11:00 AM. Atención al público hasta las 10:45 AM; todo lo pendiente se reprograma al volver a las 3:00 PM.',
    description: 'Cuerpo completo del aviso operativo',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'El mensaje del comunicado es obligatorio.' })
  @MinLength(5)
  @MaxLength(1000)
  message!: string;
}

// [BLOQUE 2] DTO para editar un comunicado activo y reiniciar lectura (opcionalmente renovando plazo)
export class UpdateBroadcastDto {
  @ApiPropertyOptional({
    example: 'Reunión reprogramada 11:30 AM · Horario de atención',
    description: 'Nuevo título opcional del comunicado',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({
    example:
      'Fe de erratas: La reunión pasa a las 11:30 AM. Atención al público hasta las 11:15 AM.',
    description: 'Nuevo mensaje opcional del comunicado',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  message?: string;

  @ApiPropertyOptional({
    example: 30,
    description:
      'Nuevo tiempo límite opcional en minutos a partir de la actualización.',
  })
  @IsOptional()
  @IsInt({ message: 'expiresInMinutes debe ser un número entero.' })
  @Min(1)
  @Max(1440)
  expiresInMinutes?: number;
}

// [BLOQUE 3] DTO para cierre manual con nota opcional en el Acta Automática
export class CloseBroadcastDto {
  @ApiPropertyOptional({
    example:
      'Reunión concluida con normalidad. Se reanuda atención en ventanilla.',
    description: 'Observación final opcional que se incluirá en el Acta de Cierre',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(500)
  closingNote?: string;
}
