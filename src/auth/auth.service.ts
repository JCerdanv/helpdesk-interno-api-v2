// src/auth/auth.service.ts

import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { AppService } from '../app.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DEFAULT_USER_PREFERENCES } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

const DUMMY_PASSWORD_HASH = bcrypt.hashSync('login-timing-placeholder', 10);

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

// review: v2.1 · Genera hash SHA-256 determinístico para almacenar el refresh token sin exponerlo en texto plano
function hashRefreshToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly appService: AppService,
  ) {}

  // review: v2.1 · Lee tiempos de inactividad por rol desde .env como fuente única de verdad
  getSessionPolicy() {
    const parseMinutes = (raw: string | undefined, fallback: number) => {
      const n = Number(raw);
      return Number.isFinite(n) && n > 0 ? n : fallback;
    };

    return {
      accessTokenExpiresIn: process.env['JWT_EXPIRES_IN'] ?? '15m',
      refreshTokenExpiresDays: parseMinutes(
        process.env['JWT_REFRESH_EXPIRES_DAYS'],
        7,
      ),
      idleTimeoutByRoleMinutes: {
        ADMIN: parseMinutes(process.env['IDLE_TIMEOUT_ADMIN_MINUTES'], 7),
        AGENTE: parseMinutes(process.env['IDLE_TIMEOUT_AGENTE_MINUTES'], 15),
        EMPLEADO: parseMinutes(process.env['IDLE_TIMEOUT_EMPLEADO_MINUTES'], 10),
      },
    };
  }

  // review: v2.1 · Devuelve los minutos máximos de inactividad permitidos para un rol específico
  getIdleTimeoutMinutesForRole(role: 'ADMIN' | 'AGENTE' | 'EMPLEADO'): number {
    const policy = this.getSessionPolicy();
    return policy.idleTimeoutByRoleMinutes[role] ?? 10;
  }

  // review: v2.1 · Emite par de tokens (access_token corto + refresh_token persistido con hash)
  private async issueTokenPair(
    user: {
      id: string;
      name: string;
      ecorreo: string;
      role: 'ADMIN' | 'AGENTE' | 'EMPLEADO';
      tokenVersion: number;
    },
    userAgent?: string,
  ) {
    const payload = {
      sub: user.id,
      ecorreo: user.ecorreo,
      role: user.role,
      tokenVersion: user.tokenVersion,
    };

    const access_token = await this.jwtService.signAsync(payload);

    const rawRefreshToken = randomBytes(48).toString('hex');
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const policy = this.getSessionPolicy();
    const expiresAt = new Date(
      Date.now() + policy.refreshTokenExpiresDays * 24 * 60 * 60 * 1000,
    );

    await this.prisma.orm.public.RefreshToken.create({
      tokenHash,
      userId: user.id,
      expiresAt,
      ...(userAgent ? { userAgent: userAgent.slice(0, 255) } : {}),
    });

    return {
      access_token,
      refresh_token: rawRefreshToken,
      idleTimeoutMinutes: this.getIdleTimeoutMinutesForRole(user.role),
      user: {
        id: user.id,
        name: user.name,
        ecorreo: user.ecorreo,
        role: user.role,
      },
    };
  }

  // [v2.6 · UPDATE] Bloquea auto-registro público si el ADMIN cerró altas o activó mantenimiento
  async register(input: RegisterDto) {
    const flags = await this.appService.getAccessControl();
    if (flags.registrationClosed || flags.maintenanceMode) {
      throw new ServiceUnavailableException(
        flags.maintenanceMode
          ? flags.maintenanceMessage
          : 'El registro de nuevos usuarios se encuentra cerrado temporalmente por mantenimiento.',
      );
    }

    if (Buffer.byteLength(input.password, 'utf8') > 72) {
      throw new BadRequestException(
        'La contraseña no puede superar los 72 bytes.',
      );
    }

    const ecorreo = input.ecorreo.trim().toLowerCase();
    const existingUser = await this.prisma.orm.public.User.select('id')
      .where({ ecorreo })
      .first();

    if (existingUser) {
      throw new ConflictException('El correo electrónico ya está registrado.');
    }

    const password = await bcrypt.hash(
      input.password,
      Number(process.env['BCRYPT_SALT_ROUNDS'] ?? 10),
    );

    try {
      const user = await this.prisma.orm.public.User.select(
        'id',
        'name',
        'ecorreo',
        'phone',
        'role',
        'isActive',
        'createdAt',
        'updatedAt',
      ).create({
        name: input.name.trim(),
        ecorreo,
        password,
        ...(input.phone === undefined ? {} : { phone: input.phone }),
      });

      return {
        message: 'La cuenta se creó correctamente.',
        user,
      };
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        throw new ConflictException(
          'El correo electrónico ya está registrado.',
        );
      }

      throw error;
    }
  }

  // [v2.6 · UPDATE] Devuelve perfil con preferencias normalizadas, marca temporal y claves nuevas aún no configuradas
  async getProfile(userId: string) {
    const profile = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'preferences',
      'lastLoginAt',
      'lastSeenAt',
    )
      .where({ id: userId })
      .first();

    if (!profile) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }

    const storedPrefs =
      profile.preferences &&
      typeof profile.preferences === 'object' &&
      !Array.isArray(profile.preferences)
        ? (profile.preferences as Record<string, unknown>)
        : {};

    const defaultKeys = Object.keys(DEFAULT_USER_PREFERENCES);
    const missingKeys = defaultKeys.filter((k) => !(k in storedPrefs));

    return {
      ...profile,
      preferences: {
        ...DEFAULT_USER_PREFERENCES,
        ...storedPrefs,
      },
      preferencesMeta: {
        lastUpdatedAt:
          typeof storedPrefs['preferencesUpdatedAt'] === 'string'
            ? storedPrefs['preferencesUpdatedAt']
            : null,
        pendingNewOptions: missingKeys,
      },
    };
  }

   
      


  // [v2.6 · UPDATE] En modo mantenimiento/auditoría, solo el rol ADMIN puede iniciar sesión
  async login(input: LoginDto, userAgent?: string) {
    const ecorreo = input.ecorreo.trim().toLowerCase();

    const user = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
      'password',
      'isActive',
      'tokenVersion',
      'deletedAt',
    )
      .where({ ecorreo })
      .first();

    const passwordMatches = await bcrypt.compare(
      input.password,
      user?.password ?? DUMMY_PASSWORD_HASH,
    );

    if (
      !user ||
      !passwordMatches ||
      !user.isActive ||
      user.deletedAt !== null
    ) {
      throw new UnauthorizedException(
        'El correo electrónico o la contraseña no son correctos.',
      );
    }

    // [v2.6 · NEW] Valida bloqueo de acceso por mantenimiento o auditoría (ADMIN siempre habilitado)
    const flags = await this.appService.getAccessControl();
    if (flags.maintenanceMode && user.role !== 'ADMIN') {
      throw new ServiceUnavailableException(flags.maintenanceMessage);
    }

    // review: Registra marca temporal de último acceso y actividad inicial
    const now = new Date();
    await this.prisma.orm.public.User.where({ id: user.id }).update({
      lastLoginAt: now,
      lastSeenAt: now,
    });

    return this.issueTokenPair(
      {
        id: user.id,
        name: user.name,
        ecorreo: user.ecorreo,
        role: user.role,
        tokenVersion: user.tokenVersion,
      },
      userAgent,
    );
  }

  // [v2.6 · UPDATE] Renueva tokens aplicando rotación, inactividad por rol y bloqueo de mantenimiento
  async refresh(rawRefreshToken: string, userAgent?: string) {
    const tokenHash = hashRefreshToken(rawRefreshToken);

    const stored = await this.prisma.orm.public.RefreshToken.select(
      'id',
      'userId',
      'expiresAt',
      'revokedAt',
    )
      .where({ tokenHash })
      .first();

    if (!stored) {
      throw new UnauthorizedException('El refresh token no es válido.');
    }

    const now = new Date();

    // review: Si el token ya estaba revocado o vencido, rechazar de inmediato
    if (stored.revokedAt !== null || new Date(stored.expiresAt) <= now) {
      throw new UnauthorizedException(
        'La sesión ha expirado o fue revocada. Inicia sesión nuevamente.',
      );
    }

    const user = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
      'isActive',
      'tokenVersion',
      'lastSeenAt',
      'deletedAt',
    )
      .where({ id: stored.userId })
      .first();

    if (!user || !user.isActive || user.deletedAt !== null) {
      throw new UnauthorizedException('La cuenta de usuario no está activa.');
    }

    // [v2.6 · NEW] Impide renovar sesión a AGENTE/EMPLEADO mientras dure el mantenimiento/auditoría
    const flags = await this.appService.getAccessControl();
    if (flags.maintenanceMode && user.role !== 'ADMIN') {
      throw new ServiceUnavailableException(flags.maintenanceMessage);
    }

    // review: Validación de inactividad máxima según el rol del usuario
    const maxIdleMinutes = this.getIdleTimeoutMinutesForRole(user.role);
    const lastActivityMs = user.lastSeenAt
      ? new Date(user.lastSeenAt).getTime()
      : 0;
    const idleElapsedMs = now.getTime() - lastActivityMs;

    if (idleElapsedMs > maxIdleMinutes * 60_000) {
      await this.prisma.orm.public.RefreshToken.where({ id: stored.id }).update({
        revokedAt: now,
      });
      throw new UnauthorizedException(
        `Sesión cerrada por inactividad (límite de ${maxIdleMinutes} minutos para rol ${user.role}).`,
      );
    }

    // review: Rotación atómica: revoca el refresh token actual y emite un par nuevo
    await this.prisma.orm.public.RefreshToken.where({ id: stored.id }).update({
      revokedAt: now,
    });

    await this.prisma.orm.public.User.where({ id: user.id }).update({
      lastSeenAt: now,
    });

    return this.issueTokenPair(
      {
        id: user.id,
        name: user.name,
        ecorreo: user.ecorreo,
        role: user.role,
        tokenVersion: user.tokenVersion,
      },
      userAgent,
    );
  }

  // review: v2.1 · Cierra la sesión actual revocando el refresh token y limpiando lastSeenAt para salir de /api/users/online al instante
  async logout(rawRefreshToken: string) {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const stored = await this.prisma.orm.public.RefreshToken.select(
      'id',
      'userId',
      'revokedAt',
    )
      .where({ tokenHash })
      .first();

    if (stored) {
      await this.prisma.client.transaction(async (tx) => {
        if (stored.revokedAt === null) {
          await tx.orm.public.RefreshToken.where({ id: stored.id }).update({
            revokedAt: new Date(),
          });
        }

        await tx.orm.public.User.where({ id: stored.userId }).update({
          lastSeenAt: null,
        });
      });
    }

    return { message: 'Sesión cerrada correctamente.' };
  }

  // review: v2.1 · Cierra todas las sesiones activas del usuario en todos los navegadores/dispositivos
  async logoutAll(userId: string) {
    const user = await this.prisma.orm.public.User.select(
      'id',
      'tokenVersion',
    )
      .where({ id: userId })
      .first();

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }

    const now = new Date();
    await this.prisma.client.transaction(async (tx) => {
      await tx.orm.public.RefreshToken.where((f) =>
        f.userId.eq(userId),
      )
        .where((f) => f.revokedAt.isNull())
        .update({ revokedAt: now });

      await tx.orm.public.User.where({ id: userId }).update({
        tokenVersion: user.tokenVersion + 1,
        lastSeenAt: null,
      });
    });

    return {
      message:
        'Todas las sesiones activas fueron revocadas correctamente en todos los dispositivos.',
    };
  }




  // [v2.7.0 · NEW] Emite un token efímero de 60s exclusivo para abrir el stream SSE sin exponer el accessToken principal

  // EventSource nativo del navegador no permite enviar la cabecera 
  // Authorization: Bearer, crearemos un token efímero firmado con 
  // propósito 'sse-stream' válido por 60 segundos y verificado contra
  //  tokenVersion.


  createStreamToken(user: {
    id: string;
    ecorreo: string;
    role: 'ADMIN' | 'AGENTE' | 'EMPLEADO';
    tokenVersion: number;
  }) {
    const streamToken = this.jwtService.sign(
      {
        sub: user.id,
        email: user.ecorreo,
        role: user.role,
        tokenVersion: user.tokenVersion,
        purpose: 'sse-stream',
      },
    { expiresIn: '60s' },
  );
  return { streamToken, expiresInSeconds: 60 };
}



  // [v2.7.0 · NEW] Valida el token efímero del stream SSE verificando vigencia, propósito y tokenVersion activo
  async verifyStreamToken(streamToken: string): Promise<string> {
    if (!streamToken?.trim()) {
      throw new UnauthorizedException('Token de stream SSE requerido.');
    }

    let payload: {
      sub: string;
      tokenVersion: number;
      purpose?: string;
    };

    try {
      payload = this.jwtService.verify(streamToken);
    } catch {
      throw new UnauthorizedException('Token de stream SSE inválido o expirado.');
    }

    if (payload.purpose !== 'sse-stream' || !payload.sub) {
      throw new UnauthorizedException('Propósito de token inválido para SSE.');
    }

    const dbUser = await this.prisma.orm.public.User.select(
      'id',
      'isActive',
      'deletedAt',
      'tokenVersion',
    )
      .where({ id: payload.sub })
      .first();

    if (
      !dbUser ||
      dbUser.deletedAt !== null ||
      !dbUser.isActive ||
      dbUser.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('Sesión revocada o usuario inactivo.');
    }

    return dbUser.id;
  }
}
