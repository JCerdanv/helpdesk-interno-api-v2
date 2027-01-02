// src/prisma/prisma.service.ts

import { Injectable, OnModuleDestroy } from '@nestjs/common';
// [v2.9.0 · NEW] Pool ligero de node-postgres para ejecutar consultas agregadas COUNT(*) parametrizadas en SQL
import { Pool } from 'pg';
import { db } from './db.js';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  // review: Expone el cliente tipado de Prisma 8 (db.orm.public.<Modelo>) a todos los servicios
  public readonly orm = db.orm;
  public readonly client = db;

  // [v2.9.0 · NEW] Pool acotado (máx. 2 conexiones) exclusivo para consultas agregadas COUNT(*)
  private readonly sqlPool: Pool;

  constructor() {
    const databaseUrl = process.env['DATABASE_URL'] ?? '';
    const isSupabase = databaseUrl.includes('supabase.com');
    this.sqlPool = new Pool({
      connectionString: databaseUrl,
      max: 2,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ...(isSupabase ? { ssl: { rejectUnauthorized: false } } : {}),
    });
  }

  // [v2.9.0 · NEW] Ejecuta consultas SQL parametrizadas que devuelven { total: number }
  async queryCount(sqlText: string, params: unknown[] = []): Promise<number> {
    const result = await this.sqlPool.query<{ total: number }>(sqlText, params);
    return Number(result.rows[0]?.total ?? 0);
  }

  // review: Cierra la conexión de PostgreSQL de forma limpia cuando NestJS se detiene
  async onModuleDestroy() {
    await this.sqlPool.end().catch(() => {});
    await (db as unknown as { $disconnect?: () => Promise<void> }).$disconnect?.();
  }
}
