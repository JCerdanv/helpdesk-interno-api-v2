// src/app.controller.ts

import { Controller, Get, NotFoundException } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator.js';
import { AppService } from './app.service.js';

// review: @Public() a nivel de clase libera todas las rutas de este controlador del JwtAuthGuard global
@Public()
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // review: Ruta raíz de la API (GET /api) para verificación básica de respuesta
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // review: Endpoint ligero de monitoreo (GET /api/health) para UptimeRobot sin consultar PostgreSQL/Prisma
  @Get('health')
  healthCheck() {
    // review: Controla mediante .env (ENABLE_HEALTH_CHECK=true) si el monitoreo público está habilitado
    if (process.env.ENABLE_HEALTH_CHECK !== 'true') {
      // review: Lanza 404 uniforme (capturado por AllExceptionsFilter) cuando la variable no es 'true'
      throw new NotFoundException('El endpoint de salud está deshabilitado.');
    }

    // review: Retorna estado mínimo en memoria para mantener activo el contenedor gratuito de Render
    return {
      status: 'ok',
      service: 'HelpDesk_v2',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
