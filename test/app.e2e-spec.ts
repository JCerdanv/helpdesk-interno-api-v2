import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env.JWT_SECRET ??= 'test-secret-of-at-least-thirty-two-bytes';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    // [v2.6.2 · UPDATE] Alinea prefijo global /api con src/main.ts
    app.setGlobalPrefix('api');
    await app.init();
  });

  // [v2.6.2 · UPDATE] Valida ruta raíz /api y versión v2.6.2
  it('/api (GET)', () => {
    return request(app.getHttpServer())
      .get('/api')
      .expect(200)
      .expect('Help Desk Interno API v2.6.2 operativa');
  });

  afterEach(async () => {
    await app.close();
  });
});
