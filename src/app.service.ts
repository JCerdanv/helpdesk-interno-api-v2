// src/app.service.ts

import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service.js';
import { DEFAULT_USER_PREFERENCES } from './users/users.service.js';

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

  // review: Estado vivo de mejoras UX de Swagger inicializado desde .env (ENABLE_SWAGGER_CUSTOM_UX)
  private swaggerCustomUxEnabled =
    process.env['ENABLE_SWAGGER_CUSTOM_UX'] !== 'false';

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

  private getDefaultSections(): SwaggerSectionsVisibility {
    return {
      showCurl: this.parseEnvBool('SWAGGER_SHOW_CURL', DEFAULT_USER_PREFERENCES.showCurl),
      showRequestUrl: this.parseEnvBool('SWAGGER_SHOW_REQUEST_URL', DEFAULT_USER_PREFERENCES.showRequestUrl),
      showServerResponse: this.parseEnvBool('SWAGGER_SHOW_SERVER_RESPONSE', DEFAULT_USER_PREFERENCES.showServerResponse),
      showResponseBody: this.parseEnvBool('SWAGGER_SHOW_RESPONSE_BODY', DEFAULT_USER_PREFERENCES.showResponseBody),
      showResponseHeaders: this.parseEnvBool('SWAGGER_SHOW_RESPONSE_HEADERS', DEFAULT_USER_PREFERENCES.showResponseHeaders),
      showRequestDuration: this.parseEnvBool('SWAGGER_SHOW_REQUEST_DURATION', DEFAULT_USER_PREFERENCES.showRequestDuration),
      showResponsesSpec: this.parseEnvBool('SWAGGER_SHOW_RESPONSES_SPEC', DEFAULT_USER_PREFERENCES.showResponsesSpec),
    };
  }

  // [v2.6.2 · UPDATE] Versión actualizada a v2.6.2 en la ruta raíz
  getHello(): string {
    return 'Help Desk Interno API v2.6.2 operativa';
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
    this.swaggerCustomUxEnabled = Boolean(enabled);

    return {
      message: this.swaggerCustomUxEnabled
        ? 'Mejoras visuales y operativas de Swagger ACTIVADAS.'
        : 'Mejoras visuales y operativas de Swagger DESACTIVADAS (modo nativo).',
      enabled: this.swaggerCustomUxEnabled,
    };
  }

  // [v2.6.1 · NEW] Lee preferencias UX personalizadas del usuario autenticado desde PostgreSQL (users.preferences)
  async getUserSwaggerSections(userId: string): Promise<SwaggerSectionsVisibility> {
    const defaults = this.getDefaultSections();
    const user = await this.prisma.orm.public.User.select('preferences')
      .where({ id: userId })
      .first();

    const stored =
      user?.preferences &&
      typeof user.preferences === 'object' &&
      !Array.isArray(user.preferences)
        ? (user.preferences as Partial<SwaggerSectionsVisibility>)
        : {};

    return {
      showCurl: typeof stored.showCurl === 'boolean' ? stored.showCurl : defaults.showCurl,
      showRequestUrl: typeof stored.showRequestUrl === 'boolean' ? stored.showRequestUrl : defaults.showRequestUrl,
      showServerResponse: typeof stored.showServerResponse === 'boolean' ? stored.showServerResponse : defaults.showServerResponse,
      showResponseBody: typeof stored.showResponseBody === 'boolean' ? stored.showResponseBody : defaults.showResponseBody,
      showResponseHeaders: typeof stored.showResponseHeaders === 'boolean' ? stored.showResponseHeaders : defaults.showResponseHeaders,
      showRequestDuration: typeof stored.showRequestDuration === 'boolean' ? stored.showRequestDuration : defaults.showRequestDuration,
      showResponsesSpec: typeof stored.showResponsesSpec === 'boolean' ? stored.showResponsesSpec : defaults.showResponsesSpec,
    };
  }

  // [v2.6.1 · NEW] Guarda preferencias UX personalizadas del usuario autenticado en PostgreSQL (users.preferences)
  async updateUserSwaggerSections(
    userId: string,
    patch: Partial<SwaggerSectionsVisibility>,
    ): Promise<SwaggerSectionsVisibility> {
    const user = await this.prisma.orm.public.User.select('preferences')
      .where({ id: userId })
      .first();

    const existingRaw =
      user?.preferences &&
      typeof user.preferences === 'object' &&
      !Array.isArray(user.preferences)
        ? (user.preferences as Record<string, unknown>)
        : {};

    const current = await this.getUserSwaggerSections(userId);
    const next: SwaggerSectionsVisibility = {
      ...current,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, v]) => typeof v === 'boolean'),
      ),
    };
    await this.prisma.orm.public.User.where({ id: userId }).update({
      preferences: {
        ...existingRaw,
        ...next,
        preferencesUpdatedAt: new Date().toISOString(),
        } as never,
      });
    
    return next;
  }
}
