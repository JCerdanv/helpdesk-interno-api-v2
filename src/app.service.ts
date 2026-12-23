// src/app.service.ts

import { Injectable } from '@nestjs/common';

export interface SwaggerSectionsVisibility {
  showCurl: boolean;
  showRequestUrl: boolean;
  showServerResponse: boolean;
  showResponseBody: boolean;
  showResponseHeaders: boolean;
  showResponsesSpec: boolean;
}

@Injectable()
export class AppService {
  // review: Estado vivo de mejoras UX de Swagger inicializado desde .env (ENABLE_SWAGGER_CUSTOM_UX)
  private swaggerCustomUxEnabled =
    process.env['ENABLE_SWAGGER_CUSTOM_UX'] !== 'false';

  private parseEnvBool(key: string, fallback = true): boolean {
    const raw = process.env[key];
    if (raw === undefined) return fallback;
    return raw.trim().toLowerCase() !== 'false';
  }

  // review: v2.3 · Visibilidad granular de cajas en Swagger UI inicializada desde .env
  private swaggerSections: SwaggerSectionsVisibility = {
    showCurl: this.parseEnvBool('SWAGGER_SHOW_CURL', true),
    showRequestUrl: this.parseEnvBool('SWAGGER_SHOW_REQUEST_URL', true),
    showServerResponse: this.parseEnvBool('SWAGGER_SHOW_SERVER_RESPONSE', true),
    showResponseBody: this.parseEnvBool('SWAGGER_SHOW_RESPONSE_BODY', true),
    showResponseHeaders: this.parseEnvBool('SWAGGER_SHOW_RESPONSE_HEADERS', true),
    showResponsesSpec: this.parseEnvBool('SWAGGER_SHOW_RESPONSES_SPEC', true),
  };

  getHello(): string {
    return 'Help Desk Interno API v2.3 operativa';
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

  // review: v2.3 · Consulta la visibilidad granular actual de las secciones de Swagger UI
  getSwaggerSections(): SwaggerSectionsVisibility {
    return { ...this.swaggerSections };
  }

  // review: v2.3 · Actualiza en vivo qué cajas de Swagger UI se muestran u ocultan
  setSwaggerSections(
    patch: Partial<SwaggerSectionsVisibility>,
  ): SwaggerSectionsVisibility {
    this.swaggerSections = {
      ...this.swaggerSections,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, v]) => typeof v === 'boolean'),
      ),
    };
    return this.getSwaggerSections();
  }
}
