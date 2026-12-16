import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      user?: {
        id: string;
        name: string;
        ecorreo: string;
        phone: string | null;
        role: string;
      };
    }>();

    const authorization = request.headers.authorization;
    const [scheme, token] = authorization?.split(' ') ?? [];

    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Token de autenticación requerido.');
    }

    let payload: { sub: string; tokenVersion: number };

    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Token inválido o expirado.');
    }

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.tokenVersion !== 'number'
    ) {
      throw new UnauthorizedException('Token inválido.');
    }

    const user = await this.prisma.orm.public.User.select(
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

    if (
      !user ||
      !user.isActive ||
      user.deletedAt !== null ||
      user.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('La sesión no es válida.');
    }

    request.user = {
      id: user.id,
      name: user.name,
      ecorreo: user.ecorreo,
      phone: user.phone,
      role: user.role,
    };

    return true;
  }
}
