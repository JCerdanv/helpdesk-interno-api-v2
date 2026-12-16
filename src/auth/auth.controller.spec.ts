import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { createSpanishValidationException } from '../common/validation.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

describe('AuthController', () => {
  let app: INestApplication;
  const authService = { login: vi.fn(), register: vi.fn() };

  beforeEach(async () => {
    authService.login.mockReset();
    authService.login.mockResolvedValue({
      accessToken: 'signed-token',
      expiresIn: 28800,
    });
    authService.register.mockReset();
    authService.register.mockResolvedValue({
      message: 'La cuenta se creó correctamente.',
      user: {
        id: 'user-id',
        name: 'Ana Torres',
        ecorreo: 'ana@empresa.com',
        phone: null,
        role: 'EMPLEADO',
        isActive: true,
      },
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        exceptionFactory: createSpanishValidationException,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('creates an account and never includes the password in the response', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Ana Torres',
        ecorreo: 'ANA@EMPRESA.COM',
        password: 'ClaveSegura123',
      })
      .expect(201)
      .expect(({ body }) => {
        expect(body.message).toBe('La cuenta se creó correctamente.');
        expect(body.user.ecorreo).toBe('ana@empresa.com');
        expect(body).not.toHaveProperty('password');
        expect(body.user).not.toHaveProperty('password');
      });

    expect(authService.register).toHaveBeenCalledWith(
      expect.objectContaining({ ecorreo: 'ana@empresa.com' }),
    );
  });

  it('rejects incomplete or extra fields before calling the service', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Ana Torres',
        ecorreo: 'ana@empresa.com',
        role: 'ADMIN',
      })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining([
        'La propiedad role no está permitida.',
        'La contraseña debe ser un texto.',
        'La contraseña debe tener al menos 8 caracteres.',
      ]),
    );
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('rejects an invalid email before calling the service', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Ana Torres',
        ecorreo: 'correo-inválido',
        password: 'ClaveSegura123',
      })
      .expect(400);

    expect(response.body.message).toContain(
      'El correo electrónico debe tener un formato válido.',
    );
    expect(authService.register).not.toHaveBeenCalled();
  });

  it('issues a token from the public login endpoint', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        ecorreo: 'ANA@EMPRESA.COM',
        password: 'ClaveSegura123',
      })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual({
          accessToken: 'signed-token',
          expiresIn: 28800,
        });
      });

    expect(authService.login).toHaveBeenCalledWith(
      expect.objectContaining({ ecorreo: 'ana@empresa.com' }),
    );
  });
});
