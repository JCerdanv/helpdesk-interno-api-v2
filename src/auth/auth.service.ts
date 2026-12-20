// src/auth/auth.service.ts

import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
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

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(input: RegisterDto) {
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

  async getProfile(userId: string) {
    const profile = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'lastLoginAt',
      'lastSeenAt',
    )
      .where({ id: userId })
      .first();

    if (!profile) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }
    return profile;
  }


  async login(input: LoginDto) {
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

    // review: Registra marca temporal de último acceso
    const now = new Date();
    await this.prisma.orm.public.User.where({ id: user.id }).update({
      // lastLoginAt: new Date(),
      lastLoginAt: now,
      lastSeenAt: now,
    });

    const payload = {
      sub: user.id,
      ecorreo: user.ecorreo,
      role: user.role,
      tokenVersion: user.tokenVersion,
    };

    const access_token = await this.jwtService.signAsync(payload);

    return {
      access_token,
      user: {
        id: user.id,
        name: user.name,
        ecorreo: user.ecorreo,
        role: user.role,
      },
    };
  }
}
