// src/app.service.ts

import { Injectable } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
// [v2.5] Importa PrismaService para consultar el conteo real de tickets sin crear endpoints extra
import { PrismaService } from './prisma/prisma.service.js';

export interface SwaggerSectionsVisibility {
  showCurl: boolean;
  showRequestUrl: boolean;
  showServerResponse: boolean;
  showResponseBody: boolean;
  showResponseHeaders: boolean;
  showRequestDuration: boolean;
  showResponsesSpec: boolean;
}

@Injectable()
export class AppService {
  // [v2.5] Inyección de PrismaService para consultar el estado real del Seed (INTACT_SEED vs MODIFIED_DATA)
  constructor(private readonly prisma: PrismaService) {}

  // review: v2.4 · Archivo local para persistir la última configuración de secciones elegida por el ADMIN
  private readonly sectionsFilePath = join(
    process.cwd(),
    'data',
    'swagger-sections.json',
  );


  // review: Estado vivo de mejoras UX de Swagger inicializado desde .env (ENABLE_SWAGGER_CUSTOM_UX)
  private swaggerCustomUxEnabled =
    process.env['ENABLE_SWAGGER_CUSTOM_UX'] !== 'false';

  // review: v2.3 & v2.4 · Visibilidad granular cargada desde disco (o .env si es la primera vez)
  private swaggerSections: SwaggerSectionsVisibility =
    this.loadSwaggerSections();

  private parseEnvBool(key: string, fallback = true): boolean {
    const raw = process.env[key];
    if (raw === undefined) return fallback;
    return raw.trim().toLowerCase() !== 'false';
  }

  private getDefaultSectionsFromEnv(): SwaggerSectionsVisibility {
    return {
      showCurl: this.parseEnvBool('SWAGGER_SHOW_CURL', true),
      showRequestUrl: this.parseEnvBool('SWAGGER_SHOW_REQUEST_URL', true),
      showServerResponse: this.parseEnvBool('SWAGGER_SHOW_SERVER_RESPONSE', true),
      showResponseBody: this.parseEnvBool('SWAGGER_SHOW_RESPONSE_BODY', true),
      showResponseHeaders: this.parseEnvBool('SWAGGER_SHOW_RESPONSE_HEADERS', true),
      showRequestDuration: this.parseEnvBool('SWAGGER_SHOW_REQUEST_DURATION', true),
      showResponsesSpec: this.parseEnvBool('SWAGGER_SHOW_RESPONSES_SPEC', true),
    };
  }

  private loadSwaggerSections(): SwaggerSectionsVisibility {
    const defaults = this.getDefaultSectionsFromEnv();
    try {
      if (existsSync(this.sectionsFilePath)) {
        const parsed = JSON.parse(
          readFileSync(this.sectionsFilePath, 'utf8'),
        ) as Partial<SwaggerSectionsVisibility>;
        return {
          showCurl:
            typeof parsed.showCurl === 'boolean'
              ? parsed.showCurl
              : defaults.showCurl,
          showRequestUrl:
            typeof parsed.showRequestUrl === 'boolean'
              ? parsed.showRequestUrl
              : defaults.showRequestUrl,
          showServerResponse:
            typeof parsed.showServerResponse === 'boolean'
              ? parsed.showServerResponse
              : defaults.showServerResponse,
          showResponseBody:
            typeof parsed.showResponseBody === 'boolean'
              ? parsed.showResponseBody
              : defaults.showResponseBody,
          showResponseHeaders:
            typeof parsed.showResponseHeaders === 'boolean'
              ? parsed.showResponseHeaders
              : defaults.showResponseHeaders,
          showRequestDuration:
            typeof parsed.showRequestDuration === 'boolean'
              ? parsed.showRequestDuration
              : defaults.showRequestDuration,
          showResponsesSpec:
            typeof parsed.showResponsesSpec === 'boolean'
              ? parsed.showResponsesSpec
              : defaults.showResponsesSpec,
        };
      }
    } catch {}
    return defaults;
  }

  private persistSwaggerSections(): void {
    try {
      mkdirSync(dirname(this.sectionsFilePath), { recursive: true });
      writeFileSync(
        this.sectionsFilePath,
        JSON.stringify(this.swaggerSections, null, 2),
        'utf8',
      );
    } catch {}
  }


  // [v2.5] Versión actualizada a v2.5.0 en la ruta raíz
  getHello(): string {
    return 'Help Desk Interno API v2.5.0 operativa';
  }

  // [v2.5] Devuelve estado UX + validación ligera de si la BD mantiene el Seed intacto (45 tickets) o tiene cambios
  async getSwaggerUxStatus() {
    const seedBaseline = 45;
    let totalTickets = seedBaseline;
    let seedStatus: 'INTACT_SEED' | 'MODIFIED_DATA' | 'UNKNOWN' = 'UNKNOWN';

    try {
      const tickets = await this.prisma.orm.public.Ticket.select(
        'id',
        'createdAt',
        'updatedAt',
      )
        .where((f) => f.deletedAt.isNull())
        .all();

      totalTickets = tickets.length;

      // [v2.5] Detecta si cambió la cantidad base (45) o si algún ticket del seed fue editado tras su creación
      const anyTicketEdited = tickets.some(
        (t) =>
          new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime() >
          2000,
      );

      seedStatus =
        totalTickets === seedBaseline && !anyTicketEdited
          ? 'INTACT_SEED'
          : 'MODIFIED_DATA';
    } catch {}

    return {
      enabled: this.swaggerCustomUxEnabled,
      source: 'runtime-admin-toggle',
      // [v2.5] Control de estado del Seed para presentaciones y manuales
      seedBaseline,
      totalTickets,
      seedStatus,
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

  // review: v2.3 & v2.4 · Actualiza en vivo qué cajas de Swagger UI se muestran u ocultan y lo guarda en disco
  setSwaggerSections(
    patch: Partial<SwaggerSectionsVisibility>,
  ): SwaggerSectionsVisibility {
    this.swaggerSections = {
      ...this.swaggerSections,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, v]) => typeof v === 'boolean'),
      ),
    };
    this.persistSwaggerSections();
    return this.getSwaggerSections();
  }
}
