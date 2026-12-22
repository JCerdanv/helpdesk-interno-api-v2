// src/app.service.ts

import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  // review: Estado vivo de mejoras UX de Swagger inicializado desde .env (ENABLE_SWAGGER_CUSTOM_UX)
  private swaggerCustomUxEnabled =
    process.env['ENABLE_SWAGGER_CUSTOM_UX'] !== 'false';

  getHello(): string {
    return 'Help Desk Interno API v2.2 operativa';
  }

  getSwaggerUxStatus() {
    return {
      enabled: this.swaggerCustomUxEnabled,
      source: 'runtime-admin-toggle',
    };
  }

  setSwaggerUxStatus(enabled: boolean) {
    switch (enabled) {
      case true:
        this.swaggerCustomUxEnabled = true;
        break;
      default:
        this.swaggerCustomUxEnabled = false;
        break;
    }

    return {
      message: this.swaggerCustomUxEnabled
        ? 'Mejoras visuales y operativas de Swagger ACTIVADAS.'
        : 'Mejoras visuales y operativas de Swagger DESACTIVADAS (modo nativo).',
      enabled: this.swaggerCustomUxEnabled,
    };
  }
}
