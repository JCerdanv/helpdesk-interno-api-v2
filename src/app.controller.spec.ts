// src/app.controller.spec.ts

import {
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController (v2.6 Health Check)', () => {
  let controller: AppController;
  let checkDatabaseHealth: ReturnType<typeof vi.fn>;
  const originalEnv = process.env.ENABLE_HEALTH_CHECK;

  beforeEach(async () => {
    checkDatabaseHealth = vi.fn().mockResolvedValue(true);

    const moduleRef = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: AppService,
          useValue: {
            getHello: vi.fn().mockReturnValue('Help Desk Interno API v2.6.0 operativa'),
            checkDatabaseHealth,
            getAccessControl: vi.fn().mockResolvedValue({
              maintenanceMode: false,
              registrationClosed: false,
              maintenanceMessage: '',
              updatedBy: null,
              updatedAt: null,
            }),
            updateAccessControl: vi.fn(),
            getSwaggerUxStatus: vi.fn(),
            setSwaggerUxStatus: vi.fn(),
            getSwaggerSections: vi.fn(),
            setSwaggerSections: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = moduleRef.get(AppController);
  });

  afterEach(() => {
    process.env.ENABLE_HEALTH_CHECK = originalEnv;
  });

  it('lanza NotFoundException (404) cuando ENABLE_HEALTH_CHECK no es "true"', async () => {
    process.env.ENABLE_HEALTH_CHECK = 'false';

    await expect(controller.healthCheck()).rejects.toThrow(
      new NotFoundException('El endpoint de salud está deshabilitado.'),
    );
    expect(checkDatabaseHealth).not.toHaveBeenCalled();
  });

  it('devuelve status "ok" y database "connected" cuando Supabase responde', async () => {
    process.env.ENABLE_HEALTH_CHECK = 'true';
    checkDatabaseHealth.mockResolvedValue(true);

    const result = await controller.healthCheck();

    expect(checkDatabaseHealth).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: 'ok',
      service: 'HelpDesk_v2',
      database: 'connected',
    });
  });

  it('lanza ServiceUnavailableException (503) cuando falla la consulta a Supabase', async () => {
    process.env.ENABLE_HEALTH_CHECK = 'true';
    checkDatabaseHealth.mockResolvedValue(false);

    await expect(controller.healthCheck()).rejects.toThrow(
      new ServiceUnavailableException(
        'Base de datos PostgreSQL (Supabase) no disponible.',
      ),
    );
  });
});
