import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';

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
  constructor(private readonly prisma: PrismaService) {}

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
}
