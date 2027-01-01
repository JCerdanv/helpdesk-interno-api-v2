// src/prisma/db.ts

import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

try {
  process.loadEnvFile();
} catch {}

export const contract = contractFromJson<Contract>(contractJson);

// [v2.6.2 · UPDATE] Fallback seguro a string vacío para evitar TypeError al importar en entornos CI sin .env
const rawDatabaseUrl = process.env['DATABASE_URL'] ?? '';
const isSupabase = rawDatabaseUrl.includes('supabase.com');

// [v2.8.0 · NEW] Inyecta parámetros estrictos de pool (5 conexiones max, 5s timeout) en la URL para 512 MB RAM
function buildPooledDatabaseUrl(baseUrl: string): string {
  if (!baseUrl) return '';
  try {
    const parsed = new URL(baseUrl);
    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '5');
    }
    if (!parsed.searchParams.has('pool_timeout')) {
      parsed.searchParams.set('pool_timeout', '5');
    }
    if (!parsed.searchParams.has('connect_timeout')) {
      parsed.searchParams.set('connect_timeout', '5');
    }
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

const databaseUrl = buildPooledDatabaseUrl(rawDatabaseUrl);

// [v2.8.0 · UPDATE] Inicializa el cliente con límites de pool y timeouts aplicados en la URL de conexión
export const db = postgres({
  contract,
  url: databaseUrl,
  ...(isSupabase ? { ssl: { rejectUnauthorized: false } } : {}),
});

