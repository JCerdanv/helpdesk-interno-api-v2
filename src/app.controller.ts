// src/app.controller.ts

import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Patch,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { Public } from './common/decorators/public.decorator.js';
import { Roles } from './common/decorators/roles.decorator.js';
import { UpdateSwaggerSectionsDto } from './dto/update-swagger-sections.dto.js';
import { AppService } from './app.service.js';

class ToggleSwaggerUxDto {
  @IsBoolean({ message: 'El campo enabled debe ser booleano (true o false).' })
  enabled!: boolean;
}

@ApiTags('Sistema')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // review: Ruta raíz de la API (GET /api) para verificación básica de respuesta
  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // review: Endpoint ligero de monitoreo (GET /api/health) para UptimeRobot sin consultar base de datos
  @Public()
  @Get('health')
  healthCheck() {
    // review: Controla mediante .env (ENABLE_HEALTH_CHECK=true) si el monitoreo público está activo
    switch (process.env.ENABLE_HEALTH_CHECK) {
      case 'true':
        break;
      default:
        // review: Lanza 404 uniforme (capturado por AllExceptionsFilter) cuando la variable no es 'true'
        throw new NotFoundException('El endpoint de salud está deshabilitado.');
    }

    // review: Retorna estado mínimo en memoria para mantener activo el contenedor gratuito en Render
    return {
      status: 'ok',
      service: 'HelpDesk_v2',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  // review: Consulta pública para que Swagger UI sepa en vivo si debe mostrar o apagar sus mejoras UX
  @Public()
  @Get('swagger-ux')
  @ApiOperation({
    summary: '[PÚBLICO] Consultar estado de mejoras UX de Swagger',
  })
  getSwaggerUx() {
    return this.appService.getSwaggerUxStatus();
  }

  // review: Interruptor exclusivo para ADMIN que activa o desactiva en vivo todas las mejoras UX de Swagger
  @Patch('swagger-ux')
  @Roles('ADMIN')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: '[ADMIN] Activar o desactivar mejoras UX de Swagger en vivo',
    description:
      'Permite al administrador encender o apagar las pastillas flotantes, filtros por rol y reloj de inactividad sin reiniciar el servidor.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { enabled: { type: 'boolean', example: true } },
      required: ['enabled'],
    },
  })
  toggleSwaggerUx(@Body() dto: ToggleSwaggerUxDto) {
    return this.appService.setSwaggerUxStatus(dto.enabled);
  }

  // review: v2.3 · Consulta pública de visibilidad granular de cajas en Swagger UI
  @Public()
  @Get('swagger-ux/sections')
  @ApiOperation({
    summary: '[PÚBLICO] Consultar visibilidad granular de cajas en Swagger UI',
    description:
      'Devuelve qué bloques (Curl, Request URL, Server response, Response body, Response headers, Code/Description) están visibles.',
  })
  getSwaggerSections() {
    return this.appService.getSwaggerSections();
  }

  // review: v2.3 · Actualiza en vivo qué cajas específicas de Swagger UI se muestran u ocultan
  @Patch('swagger-ux/sections')
  @Roles('ADMIN')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: '[ADMIN] Mostrar u ocultar cajas específicas de Swagger UI en vivo',
    description:
      'Permite encender o apagar individualmente Curl, Request URL, Server response, Response body, Response headers o la tabla Code | Description.',
  })
  updateSwaggerSections(@Body() dto: UpdateSwaggerSectionsDto) {
    return {
      message: 'Visibilidad de secciones Swagger UI actualizada.',
      sections: this.appService.setSwaggerSections(dto),
    };
  }
}
