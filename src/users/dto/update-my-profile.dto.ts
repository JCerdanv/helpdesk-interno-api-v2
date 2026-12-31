// src/users/dto/update-my-profile.dto.ts
// [v2.6.1 · UPDATE] Datos personales + preferencias UX personalizadas de Swagger persistidas en PostgreSQL (users.preferences)

import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class UserPreferencesDto {
  @ApiPropertyOptional({ example: true, description: 'Mostrar bloque Curl en Swagger UI' })
  @IsOptional()
  @IsBoolean({ message: 'showCurl debe ser booleano.' })
  showCurl?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Mostrar bloque Request URL' })
  @IsOptional()
  @IsBoolean({ message: 'showRequestUrl debe ser booleano.' })
  showRequestUrl?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Mostrar tabla Server response' })
  @IsOptional()
  @IsBoolean({ message: 'showServerResponse debe ser booleano.' })
  showServerResponse?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Mostrar sub-bloque Response body' })
  @IsOptional()
  @IsBoolean({ message: 'showResponseBody debe ser booleano.' })
  showResponseBody?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Mostrar sub-bloque Response headers' })
  @IsOptional()
  @IsBoolean({ message: 'showResponseHeaders debe ser booleano.' })
  showResponseHeaders?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Mostrar bloque Request duration' })
  @IsOptional()
  @IsBoolean({ message: 'showRequestDuration debe ser booleano.' })
  showRequestDuration?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Mostrar tabla estática Code | Description' })
  @IsOptional()
  @IsBoolean({ message: 'showResponsesSpec debe ser booleano.' })
  showResponsesSpec?: boolean;

  // [v2.6.1 · NEW] Permite reenviar sin error 400 la marca temporal devuelta por GET /api/auth/profile
  @IsOptional()
  @IsString()
  preferencesUpdatedAt?: string;
}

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

  @ApiPropertyOptional({
    type: UserPreferencesDto,
    description:
      'Personalización UX de parámetros de respuesta en Swagger UI (Curl, Request URL, Server response, Response body, Response headers, Request duration y Responses spec) persistida en PostgreSQL (users.preferences).',
  })
  @IsOptional()
  @IsObject({ message: 'preferences debe ser un objeto válido.' })
  @ValidateNested()
  @Type(() => UserPreferencesDto)
  preferences?: UserPreferencesDto;
}
