import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UserRole } from '../auth/authenticated-user.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(role?: UserRole) {
    const users = this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'lastLoginAt',
      'createdAt',
      'updatedAt',
    )
      .where((user) => user.deletedAt.isNull())
      .orderBy((user) => user.name.asc());

    return role ? users.where({ role }).all() : users.all();
  }
}
