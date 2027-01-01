// src/app.controller.ts

import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Patch,
  ServiceUnavailableException,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
// [v2.7 · NEW] Importación de Throttle para limitar abuso en ruta pública de salud
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

import {
  CurrentUser,
  type AuthenticatedUser,
} from './common/decorators/current-user.decorator.js';
import { Public } from './common/decorators/public.decorator.js';
import { Roles } from './common/decorators/roles.decorator.js';
import { UpdateSwaggerSectionsDto } from './dto/update-swagger-sections.dto.js';
import { AppService } from './app.service.js';

class ToggleSwaggerUxDto {
  @IsBoolean({ message: 'El campo enabled debe ser booleano (true o false).' })
  enabled!: boolean;
}

// [v2.6 · NEW] DTO para actualizar modo mantenimiento y cierre de registro público
class UpdateAccessControlDto {
  @IsOptional()
  @IsBoolean({ message: 'maintenanceMode debe ser booleano (true o false).' })
  maintenanceMode?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'registrationClosed debe ser booleano (true o false).' })
  registrationClosed?: boolean;

  @IsOptional()
  @IsString({ message: 'maintenanceMessage debe ser un texto.' })
  maintenanceMessage?: string;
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

  // [v2.7 · UPDATE] Endpoint de monitoreo público (6 req/min por IP) con auditoría de ping a Supabase cada 12h
  // [v2.8.1 · UPDATE] Expone telemetría nativa de memoria RAM (memoryMb / memoryLimitMb) en tiempo real
  @Public()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Get('health')
  @ApiOperation({
    summary: '[PÚBLICO] Salud de Render, memoria RAM y ping a Supabase (cada 12h)',
    description:
      'Mantiene activo Render, reporta consumo real de memoria RSS en MB, consulta Supabase cada 12h y limita el abuso a 6 req/min por IP.',
  })
  async healthCheck() {
    switch (process.env.ENABLE_HEALTH_CHECK) {
      case 'true':
        break;
      default:
        throw new NotFoundException('El endpoint de salud está deshabilitado.');
    }

    const dbHealth = await this.appService.checkDatabaseHealth();

    if (!dbHealth.connected) {
      // [v2.8.1 · UPDATE] Respuesta estructurada 503 con telemetría nativa de memoria RAM
      throw new ServiceUnavailableException({
        status: 'error',
        message: 'Base de datos PostgreSQL (Supabase) no disponible.',
        service: 'HelpDesk_v2',
        database: 'disconnected',
        mode: dbHealth.mode,
        lastDatabaseCheck: dbHealth.lastDatabaseCheck,
        nextDatabaseCheck: dbHealth.nextDatabaseCheck,
        // [v2.8.1 · NEW] Consumo real de memoria RAM (RSS) del proceso Node.js en MB
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        memoryLimitMb: 512,
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    }

    return {
      status: 'ok',
      service: 'HelpDesk_v2',
      database: 'connected',
      mode: dbHealth.mode,
      lastDatabaseCheck: dbHealth.lastDatabaseCheck,
      nextDatabaseCheck: dbHealth.nextDatabaseCheck,
      // [v2.8.1 · NEW] Consumo real de memoria RAM (RSS) del proceso Node.js en MB
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      memoryLimitMb: 512,
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  // [v2.6 · NEW] Consulta pública de estado de mantenimiento y cierre de registro
  @Public()
  @Get('system/access-control')
  @ApiOperation({
    summary: '[PÚBLICO] Consultar estado de mantenimiento y cierre de registro',
    description:
      'Indica si el sistema tiene los accesos cerrados por mantenimiento/auditoría o el registro de nuevos usuarios deshabilitado.',
  })
  getSystemAccessControl() {
    return this.appService.getAccessControl();
  }

  // [v2.6 · NEW] Interruptor exclusivo para ADMIN (el ADMIN nunca queda restringido)
  @Patch('system/access-control')
  @Roles('ADMIN')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: '[ADMIN] Activar o desactivar cierre de accesos / cierre de registro',
    description:
      'Persiste en PostgreSQL el bloqueo de accesos para AGENTE/EMPLEADO y/o el cierre de registro público. El ADMIN conserva acceso total.',
  })
  async updateSystemAccessControl(
    @Body() dto: UpdateAccessControlDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const state = await this.appService.updateAccessControl(dto, actor.ecorreo);
    return {
      message: 'Política de acceso y mantenimiento actualizada en base de datos.',
      accessControl: state,
    };
  }

  @Public()
  @Get('swagger-ux')
  @ApiOperation({
    summary: '[PÚBLICO] Consultar estado de mejoras UX de Swagger',
  })
  getSwaggerUx() {
    return this.appService.getSwaggerUxStatus();
  }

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

  // [v2.6.1 · UPDATE] 100% autenticado: lee users.preferences desde PostgreSQL del usuario conectado
  @Get('swagger-ux/sections')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: '[AUTENTICADO] Consultar preferencias UX de secciones Swagger en PostgreSQL',
    description:
      'Devuelve las preferencias personalizadas de visualización (Curl, Request URL, Server response, Response body, Response headers, Request duration y Responses spec) almacenadas en PostgreSQL (users.preferences) para el usuario autenticado (ADMIN, AGENTE o EMPLEADO).',
  })
  getSwaggerSections(@CurrentUser() user: AuthenticatedUser) {
    return this.appService.getUserSwaggerSections(user.id);
  }

  // [v2.6.1 · UPDATE] 100% autenticado: persiste users.preferences en PostgreSQL para el usuario conectado
  @Patch('swagger-ux/sections')
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: '[AUTENTICADO] Personalizar visibilidad de secciones Swagger UI en PostgreSQL',
    description:
      'Permite a cualquier usuario autenticado (ADMIN, AGENTE o EMPLEADO) encender o apagar individualmente Curl, Request URL, Server response, Response body, Response headers, Request duration o la tabla Code | Description, guardando el cambio directamente en PostgreSQL (users.preferences).',
  })
  async updateSwaggerSections(
    @Body() dto: UpdateSwaggerSectionsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const sections = await this.appService.updateUserSwaggerSections(user.id, dto);
    return {
      message: 'Preferencias UX de secciones Swagger UI guardadas en PostgreSQL.',
      sections,
    };
  }
}
