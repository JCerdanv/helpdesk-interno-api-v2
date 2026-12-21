// src/auth/dto/refresh-token.dto.ts

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    example: '9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c...',
    description: 'Refresh token emitido en /api/auth/login o /api/auth/refresh.',
  })
  @IsString({ message: 'El refreshToken debe ser un texto.' })
  @IsNotEmpty({ message: 'El refreshToken es obligatorio.' })
  @MinLength(32, { message: 'El refreshToken no tiene un formato válido.' })
  refreshToken!: string;
}
