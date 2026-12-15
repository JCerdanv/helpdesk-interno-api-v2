// src/prisma/prisma.service.ts

import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { db } from './db.js';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  // review: Expone el cliente tipado de Prisma 8 (db.orm.public.<Modelo>) a todos los servicios
  public readonly orm = db.orm;
  public readonly client = db;

  // review: Cierra la conexión de PostgreSQL de forma limpia cuando NestJS se detiene
  async onModuleDestroy() {
    await (db as unknown as { $disconnect?: () => Promise<void> }).$disconnect?.();
  }
}
