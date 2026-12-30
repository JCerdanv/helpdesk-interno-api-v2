// src/common/guards/jwt-auth.guard.ts
// [v2.6 · UPDATE] Valida JWT, tokenVersion, lastSeenAt y modo mantenimiento/auditoría (ADMIN siempre libre)

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { AppService } from '../../app.service.js'
import { PrismaService } from '../../prisma/prisma.service.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';

interface JwtPayload {
  sub: string;
  ecorreo: string;
  role: 'ADMIN' | 'AGENTE' | 'EMPLEADO';
  tokenVersion?: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly appService: AppService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Token de autenticación requerido en cabecera Authorization: Bearer <token>.',
      );
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException('El token Bearer está vacío.');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: process.env['JWT_SECRET'] || 'dev-secret-change-in-production',
      });
    } catch {
      throw new UnauthorizedException(
        'El token de sesión es inválido o ha expirado.',
      );
    }

    const dbUser = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',      
      'role',
      'isActive',
      'tokenVersion',
      'deletedAt',
    )
      .where({ id: payload.sub })
      .first();

    if (!dbUser || !dbUser.isActive || dbUser.deletedAt !== null) {
      throw new UnauthorizedException(
        'La cuenta de usuario ya no está activa o fue eliminada.',
      );
    }

    if (
      payload.tokenVersion !== undefined &&
      dbUser.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException(
        'La sesión fue revocada tras un cambio de rol o contraseña. Inicia sesión nuevamente.',
      );
    }

    // [v2.6 · NEW] Si hay mantenimiento/auditoría activo, bloquea peticiones en curso de AGENTE/EMPLEADO; ADMIN pasa libre
    if (dbUser.role !== 'ADMIN') {
      const flags = await this.appService.getAccessControl();
      if (flags.maintenanceMode) {
        throw new ServiceUnavailableException(flags.maintenanceMessage);
      }
    }

    // review: Actualiza lastSeenAt en segundo plano para monitoreo de personal en línea sin frenar la petición
    void this.prisma.orm.public.User.where({ id: dbUser.id })
      .update({ lastSeenAt: new Date() })
      .catch(() => undefined);

    request.user = {
      id: dbUser.id,
      name: dbUser.name,
      ecorreo: dbUser.ecorreo,
      phone: dbUser.phone,      
      role: dbUser.role,
      tokenVersion: dbUser.tokenVersion,
    };

    return true;
  }
}
