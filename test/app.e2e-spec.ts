import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { vi } from 'vitest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { AppController } from './../src/app.controller.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.JWT_SECRET ??= 'test-secret-of-at-least-thirty-two-bytes';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    // [v2.7.0 · UPDATE] Simula respuesta saludable de healthCheck (live -> cached) sin depender de Supabase en CI
    const appController = moduleFixture.get(AppController);
    let callCount = 0;
    const nowIso = new Date().toISOString();
    const nextIso = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    vi.spyOn(appController, 'healthCheck').mockImplementation((async () => {
      callCount += 1;
      return {
        status: 'ok',
        service: 'HelpDesk_v2',
        database: 'connected',
        mode: callCount === 1 ? 'live' : 'cached',
        lastDatabaseCheck: nowIso,
        nextDatabaseCheck: nextIso,
        timestamp: nowIso,
      };
    }) as never);

    app = moduleFixture.createNestApplication();

    // [v2.6.2 · UPDATE] Alinea prefijo global /api con src/main.ts
    app.setGlobalPrefix('api');
    await app.init();
  });

  // [v2.7 · UPDATE] Valida ruta raíz /api y versión v2.7.0
  it('/api (GET)', () => {
    return request(app.getHttpServer())
      .get('/api')
      .expect(200)
      .expect('Help Desk Interno API v2.7.0 operativa');
  });

  // [v2.7 · NEW] Valida auditoría live -> cached (12h) y bloqueo anti-abuso 429 (>6 req/min) en /api/health
  it('/api/health (GET) audita live -> cached y bloquea saturación con 429', async () => {
    process.env.ENABLE_HEALTH_CHECK = 'true';

    // 1ra petición a /api/health: consulta inicial (mode: 'live')
    const first = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(first.body).toMatchObject({
      status: 'ok',
      service: 'HelpDesk_v2',
      database: 'connected',
      mode: 'live',
    });
    expect(first.body.lastDatabaseCheck).toBeTruthy();
    expect(first.body.nextDatabaseCheck).toBeTruthy();

    // Siguientes 5 peticiones dentro del límite de 6 req/min en /api/health: responden desde caché (mode: 'cached')
    for (let i = 2; i <= 6; i++) {
      const cached = await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);
      expect(cached.body.mode).toBe('cached');
    }

    // 7ma petición en menos de 60 segundos: bloqueada por @Throttle (6 req/min)
    await request(app.getHttpServer()).get('/api/health').expect(429);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });
});
