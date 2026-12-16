// src/common/guards/jwt-auth.guard.ts

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';
import type { AppRole } from '../decorators/roles.decorator.js';

interface JwtPayload {
  sub?: string;
  ecorreo?: string;
  email?: string;
  role?: AppRole;
  tokenVersion?: number;
  exp?: number;
}

// review: Verifica firma HS256 con JWT_SECRET sin dependencias extra y valida vigencia en BD (isActive + tokenVersion)
function verifyHs256Jwt(token: string, secret: string): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new UnauthorizedException('Token JWT con formato inválido.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const expectedSig = createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  const sigBuf = Buffer.from(signatureB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new UnauthorizedException('Firma del token JWT inválida.');
  }

  const payload = JSON.parse(
    Buffer.from(payloadB64, 'base64url').toString('utf8'),
  ) as JwtPayload;

  if (payload.exp && Math.floor(Date.now() / 1000) >= payload.exp) {
    throw new UnauthorizedException('La sesión ha expirado. Inicia sesión nuevamente.');
  }

  return payload;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();

    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autenticación requerido.');
    }

    const token = authHeader.slice(7).trim();
    const secret = process.env['JWT_SECRET'];
    if (!secret) {
      throw new UnauthorizedException('Configuración JWT_SECRET no disponible.');
    }

    const payload = verifyHs256Jwt(token, secret);
    if (!payload.sub) {
      throw new UnauthorizedException('El token no contiene identificador de usuario.');
    }

    const dbUser = await this.prisma.orm.public.User.select(
      'id',
      'ecorreo',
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

    if (
      typeof payload.tokenVersion === 'number' &&
      payload.tokenVersion !== dbUser.tokenVersion
    ) {
      throw new UnauthorizedException('La sesión fue revocada. Inicia sesión nuevamente.');
    }

    request.user = {
      id: dbUser.id,
      ecorreo: dbUser.ecorreo,
      role: dbUser.role,
      tokenVersion: dbUser.tokenVersion,
    };

    return true;
  }
}
