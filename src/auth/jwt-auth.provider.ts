import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from './authenticated-user.js';

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<AuthenticatedUser> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'helpdesk' });
    registry.registerProvider(this);
  }

  async validate({ sub }: JwtClaims): Promise<AuthenticatedUser | null> {
    if (!sub) {
      return null;
    }

    const user = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
      'isActive',
      'deletedAt',
    )
      .where({ id: sub })
      .first();

    if (!user || !user.isActive || user.deletedAt !== null) {
      return null;
    }

    return {
      id: user.id,
      name: user.name,
      ecorreo: user.ecorreo,
      role: user.role,
      isActive: user.isActive,
    };
  }
}
