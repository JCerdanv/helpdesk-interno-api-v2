// src/common/guards/jwt-auth.guard.ts

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';

interface JwtPayload {
  sub?: string;
  ecorreo?: string;
  role?: string;
  tokenVersion?: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // review: Permite el paso libre a rutas decoradas con @Public()
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();

    const authHeader = request.headers.authorization;
    const [scheme, token] = authHeader?.split(' ') ?? [];

    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Token de autenticación requerido.');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Token inválido o expirado.');
    }

    if (!payload.sub || typeof payload.tokenVersion !== 'number') {
      throw new UnauthorizedException('Token con estructura inválida.');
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
      throw new UnauthorizedException('Cuenta inactiva o inexistente.');
    }

    if (dbUser.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException(
        'La sesión fue revocada. Inicia sesión nuevamente.',
      );
    }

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
