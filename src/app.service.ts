// src/app.service.ts

import { Injectable } from '@nestjs/common';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

// [v2.6 · NEW] Estado de control de acceso global persistido en PostgreSQL
export interface SystemAccessControlState {
  maintenanceMode: boolean;
  registrationClosed: boolean;
  maintenanceMessage: string;
  updatedBy: string | null;
  updatedAt: Date | string | null;
}

@Injectable()
export class AppService {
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

  // [v2.6 · NEW] Caché en memoria de 10 segundos para evitar consultar SystemConfig en cada petición HTTP
  private accessControlCache: {
    data: SystemAccessControlState;
    expiresAt: number;
  } | null = null;
  private readonly accessControlTtlMs = 10_000;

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

  // [v2.6 · UPDATE] Versión actualizada a v2.6.0 en la ruta raíz
  getHello(): string {
    return 'Help Desk Interno API v2.6.0 operativa';
  }

  // [v2.6 · NEW] Consulta real mínima a PostgreSQL (Supabase) para evitar pausa por inactividad de 7 días
  async checkDatabaseHealth(): Promise<boolean> {
    try {
      await this.prisma.orm.public.Category.select('id').first();
      return true;
    } catch {
      return false;
    }
  }

  // [v2.6 · NEW] Consulta (o inicializa) la configuración global con caché de 10 segundos
  async getAccessControl(): Promise<SystemAccessControlState> {
    const now = Date.now();
    if (this.accessControlCache && this.accessControlCache.expiresAt > now) {
      return this.accessControlCache.data;
    }

    const defaultMsg =
      'Sistema en mantenimiento o auditoría programada. Solo personal Administrador tiene acceso temporalmente.';

    try {
      let cfg = await this.prisma.orm.public.SystemConfig.select(
        'id',
        'maintenanceMode',
        'registrationClosed',
        'maintenanceMessage',
        'updatedBy',
        'updatedAt',
      )
        .where({ id: 'global' })
        .first();

      if (!cfg) {
        cfg = await this.prisma.orm.public.SystemConfig.select(
          'id',
          'maintenanceMode',
          'registrationClosed',
          'maintenanceMessage',
          'updatedBy',
          'updatedAt',
        ).create({
          id: 'global',
          maintenanceMode: false,
          registrationClosed: false,
          maintenanceMessage: defaultMsg,
        });
      }

      const state: SystemAccessControlState = {
        maintenanceMode: cfg.maintenanceMode,
        registrationClosed: cfg.registrationClosed,
        maintenanceMessage: cfg.maintenanceMessage ?? defaultMsg,
        updatedBy: cfg.updatedBy ?? null,
        updatedAt: cfg.updatedAt ?? null,
      };

      this.accessControlCache = {
        data: state,
        expiresAt: now + this.accessControlTtlMs,
      };
      return state;
    } catch {
      return {
        maintenanceMode: false,
        registrationClosed: false,
        maintenanceMessage: defaultMsg,
        updatedBy: null,
        updatedAt: null,
      };
    }
  }

  // [v2.6 · NEW] Actualiza en PostgreSQL y refresca la caché al instante (0 ms de espera para el ADMIN)
  async updateAccessControl(
    patch: {
      maintenanceMode?: boolean;
      registrationClosed?: boolean;
      maintenanceMessage?: string;
    },
    adminEmail: string,
  ): Promise<SystemAccessControlState> {
    const current = await this.getAccessControl();

    const nextMaintenance =
      typeof patch.maintenanceMode === 'boolean'
        ? patch.maintenanceMode
        : current.maintenanceMode;
    const nextRegistration =
      typeof patch.registrationClosed === 'boolean'
        ? patch.registrationClosed
        : current.registrationClosed;
    const nextMessage =
      typeof patch.maintenanceMessage === 'string' &&
      patch.maintenanceMessage.trim().length > 0
        ? patch.maintenanceMessage.trim()
        : current.maintenanceMessage;

    const updated = await this.prisma.orm.public.SystemConfig.select(
      'id',
      'maintenanceMode',
      'registrationClosed',
      'maintenanceMessage',
      'updatedBy',
      'updatedAt',
    )
      .where({ id: 'global' })
      .update({
        maintenanceMode: nextMaintenance,
        registrationClosed: nextRegistration,
        maintenanceMessage: nextMessage,
        updatedBy: adminEmail,
      });

    const nextState: SystemAccessControlState = {
      maintenanceMode: updated?.maintenanceMode ?? nextMaintenance,
      registrationClosed: updated?.registrationClosed ?? nextRegistration,
      maintenanceMessage: updated?.maintenanceMessage ?? nextMessage,
      updatedBy: updated?.updatedBy ?? adminEmail,
      updatedAt: updated?.updatedAt ?? new Date().toISOString(),
    };


    // [v2.6 · NEW] Actualiza caché inmediatamente para que el cambio surta efecto al instante
    this.accessControlCache = {
      data: nextState,
      expiresAt: Date.now() + this.accessControlTtlMs,
    };

    return nextState;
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
