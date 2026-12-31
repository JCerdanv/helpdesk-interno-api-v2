// src/app.controller.spec.ts

import {
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import type { AuthenticatedUser } from './common/decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from './common/decorators/public.decorator.js';
import { ROLES_KEY } from './common/decorators/roles.decorator.js';

describe('AppController', () => {
  let appController: AppController;
  let checkDatabaseHealth: ReturnType<typeof vi.fn>;
  let getUserSwaggerSections: ReturnType<typeof vi.fn>;
  let updateUserSwaggerSections: ReturnType<typeof vi.fn>;

  const mockUser: AuthenticatedUser = {
    id: 'user-uuid-123',
    name: 'Sofía Vargas',
    ecorreo: 'agente.sofia@helpdesk.local',
    phone: '+51 999 200 001',
    role: 'AGENTE',
    tokenVersion: 1,
  };

  const defaultSections = {
    showCurl: true,
    showRequestUrl: true,
    showServerResponse: true,
    showResponseBody: true,
    showResponseHeaders: true,
    showRequestDuration: true,
    showResponsesSpec: true,
  };

  beforeEach(async () => {
    checkDatabaseHealth = vi.fn().mockResolvedValue(true);
    getUserSwaggerSections = vi.fn().mockResolvedValue(defaultSections);
    updateUserSwaggerSections = vi.fn();

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: AppService,
          useValue: {
            getHello: vi
              .fn()
              .mockReturnValue('Help Desk Interno API v2.6.2 operativa'),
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
            getUserSwaggerSections,
            updateUserSwaggerSections,
          },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Help Desk Interno API v2.6.2 operativa"', () => {
      expect(appController.getHello()).toBe(
        'Help Desk Interno API v2.6.2 operativa',
      );
    });
  });

  describe('health', () => {
    it('debe lanzar NotFoundException cuando ENABLE_HEALTH_CHECK no es true', async () => {
      process.env.ENABLE_HEALTH_CHECK = 'false';

      await expect(appController.healthCheck()).rejects.toThrow(
        NotFoundException,
      );
    });

    it('debe devolver estado ok cuando ENABLE_HEALTH_CHECK=true y la BD responde', async () => {
      process.env.ENABLE_HEALTH_CHECK = 'true';
      checkDatabaseHealth.mockResolvedValueOnce(true);

      const res = await appController.healthCheck();

      expect(res.status).toBe('ok');
      expect(res.service).toBe('HelpDesk_v2');
      expect(res.database).toBe('connected');
      expect(checkDatabaseHealth).toHaveBeenCalledTimes(1);
    });

    it('debe lanzar ServiceUnavailableException si falla la conexión con Supabase', async () => {
      process.env.ENABLE_HEALTH_CHECK = 'true';
      checkDatabaseHealth.mockResolvedValueOnce(false);

      await expect(appController.healthCheck()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe('swagger-ux/sections (autenticado en PostgreSQL)', () => {
    it('debe exigir autenticación (sin @Public) y permitir cualquier rol autenticado (sin @Roles restrictivo)', () => {
      const reflector = new Reflector();

      const isGetPublic = reflector.get<boolean>(
        IS_PUBLIC_KEY,
        AppController.prototype.getSwaggerSections,
      );
      const isPatchPublic = reflector.get<boolean>(
        IS_PUBLIC_KEY,
        AppController.prototype.updateSwaggerSections,
      );
      const patchRoles = reflector.get<string[]>(
        ROLES_KEY,
        AppController.prototype.updateSwaggerSections,
      );

      expect(isGetPublic).toBeUndefined();
      expect(isPatchPublic).toBeUndefined();
      expect(patchRoles).toBeUndefined();
    });

    it('getSwaggerSections debe consultar users.preferences del usuario autenticado', async () => {
      const result = await appController.getSwaggerSections(mockUser);

      expect(getUserSwaggerSections).toHaveBeenCalledTimes(1);
      expect(getUserSwaggerSections).toHaveBeenCalledWith(mockUser.id);
      expect(result).toEqual(defaultSections);
    });

    it('updateSwaggerSections debe actualizar users.preferences del usuario autenticado y devolver el estado guardado', async () => {
      const patchDto = { showCurl: false, showResponseHeaders: false };
      const updatedSections = { ...defaultSections, ...patchDto };
      updateUserSwaggerSections.mockResolvedValueOnce(updatedSections);

      const result = await appController.updateSwaggerSections(
        patchDto,
        mockUser,
      );

      expect(updateUserSwaggerSections).toHaveBeenCalledTimes(1);
      expect(updateUserSwaggerSections).toHaveBeenCalledWith(
        mockUser.id,
        patchDto,
      );
      expect(result).toEqual({
        message: 'Preferencias UX de secciones Swagger UI guardadas en PostgreSQL.',
        sections: updatedSections,
      });
    });
  });
});
