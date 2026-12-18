// src/prisma/db.ts

import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

try {
  process.loadEnvFile();
} catch {}

export const contract = contractFromJson<Contract>(contractJson);

const databaseUrl = process.env['DATABASE_URL']!;
const isSupabase = databaseUrl.includes('supabase.com');

export const db = postgres({
  contract,
  url: databaseUrl,
  ...(isSupabase ? { ssl: { rejectUnauthorized: false } } : {}),
});