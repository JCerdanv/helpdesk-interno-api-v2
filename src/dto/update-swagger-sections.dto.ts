// src/dto/update-swagger-sections.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateSwaggerSectionsDto {
  @ApiPropertyOptional({
    example: true,
    description: 'Mostrar bloque Curl en ejecución en vivo',
  })
  @IsOptional()
  @IsBoolean({ message: 'showCurl debe ser booleano (true o false).' })
  showCurl?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Mostrar bloque Request URL',
  })
  @IsOptional()
  @IsBoolean({ message: 'showRequestUrl debe ser booleano (true o false).' })
  showRequestUrl?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Mostrar tabla Server response completa',
  })
  @IsOptional()
  @IsBoolean({ message: 'showServerResponse debe ser booleano (true o false).' })
  showServerResponse?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Mostrar sub-bloque Response body',
  })
  @IsOptional()
  @IsBoolean({ message: 'showResponseBody debe ser booleano (true o false).' })
  showResponseBody?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Mostrar sub-bloque Response headers',
  })
  @IsOptional()
  @IsBoolean({
    message: 'showResponseHeaders debe ser booleano (true o false).',
  })
  showResponseHeaders?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Mostrar bloque Request duration (tiempo de respuesta en ms)',
  })
  @IsOptional()
  @IsBoolean({
    message: 'showRequestDuration debe ser booleano (true o false).',
  })
  showRequestDuration?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Mostrar tabla estática Code | Description (200, 401, 403...)',
  })
  @IsOptional()
  @IsBoolean({ message: 'showResponsesSpec debe ser booleano (true o false).' })
  showResponsesSpec?: boolean;
}
