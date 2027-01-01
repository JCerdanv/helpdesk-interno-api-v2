// test/health.e2e-spec.ts
// [v2.6 · NEW] Prueba E2E real para GET /api/health (200 OK + database: connected, 503 y Cache-Control: no-store)

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

import { AppService } from '../src/app.service.js'; 

describe('Health Check E2E (GET /api/health)', () => {
  let app: INestApplication;
  let firstCategoryMock: ReturnType<typeof vi.fn>;
  const originalEnv = process.env.ENABLE_HEALTH_CHECK;

  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-e2e-jwt-secret';
    firstCategoryMock = vi.fn().mockResolvedValue({ id: 'cat-1' });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({
        orm: {
          public: {
            Category: {
              select: vi.fn().mockReturnValue({
                first: firstCategoryMock,
              }),
            },
          },
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.use((_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      next();
    });
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    process.env.ENABLE_HEALTH_CHECK = originalEnv;
    await app.close();
  });



  it('GET /api/health responde 200 OK con database: "connected", mode y Cache-Control: no-store', async () => {
    process.env.ENABLE_HEALTH_CHECK = 'true';
    firstCategoryMock.mockResolvedValueOnce({ id: 'cat-1' });

    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);

    expect(res.headers['cache-control']).toContain('no-store');


    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'HelpDesk_v2',
      database: 'connected',
      mode: 'live',
      // [v2.8.1 · NEW] Verifica telemetría nativa de memoria RSS y tope de 512 MB
      memoryLimitMb: 512,
    });
    expect(typeof res.body.memoryMb).toBe('number');
    expect(res.body.memoryMb).toBeGreaterThan(0);
    expect(res.body.lastDatabaseCheck).toBeTruthy();
    expect(res.body.nextDatabaseCheck).toBeTruthy();

  });



  it('GET /api/health responde 503 Service Unavailable cuando falla PostgreSQL', async () => {
    process.env.ENABLE_HEALTH_CHECK = 'true';
    // [v2.7 · UPDATE] Reinicia marca de tiempo en caché para forzar consulta real a BD en este test
    (app.get(AppService) as unknown as { lastSupabasePingAt: number }).lastSupabasePingAt = 0;
    firstCategoryMock.mockRejectedValueOnce(new Error('DB connection lost'));

    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(503);

    expect(res.body).toMatchObject({
      statusCode: 503,
      message: 'Base de datos PostgreSQL (Supabase) no disponible.',
    });
  });
});
