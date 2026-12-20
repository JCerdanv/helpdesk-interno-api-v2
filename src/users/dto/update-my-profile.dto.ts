// src/users/dto/update-my-profile.dto.ts

import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class UpdateMyProfileDto {
  @ApiPropertyOptional({
    example: 'Nombre Actualizado',
    description: 'Nombre completo.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString({ message: 'El nombre debe ser un texto.' })
  @IsNotEmpty({ message: 'El nombre no puede estar vacío.' })
  name?: string;

  @ApiPropertyOptional({
    example: 'nuevo.correo@helpdesk.local',
    description: 'Correo electrónico institucional.',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsOptional()
  @IsEmail({}, { message: 'El correo electrónico debe tener un formato válido.' })
  ecorreo?: string;

  @ApiPropertyOptional({
    example: '+51 987 654 321',
    description: 'Teléfono de contacto.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser un texto.' })
  phone?: string;

  @ApiPropertyOptional({
    example: 'NuevaClave123!',
    minLength: 8,
    description: 'Nueva contraseña (opcional, mínimo 8 caracteres).',
  })
  @IsOptional()
  @IsString({ message: 'La contraseña debe ser un texto.' })
  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  password?: string;
}
