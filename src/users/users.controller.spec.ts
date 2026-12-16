import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('UsersController', () => {
  const usersService = { findAll: vi.fn().mockResolvedValue([]) };
  let controller: UsersController;

  beforeEach(async () => {
    usersService.findAll.mockReset();
    usersService.findAll.mockResolvedValue([]);

    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: usersService }],
    }).compile();

    controller = moduleRef.get(UsersController);
  });

  it.each(['ADMIN', 'AGENTE'] as const)(
    'allows %s to list users',
    async (role) => {
      await expect(
        controller.findAll(
          {
            id: 'user-id',
            name: 'Usuario',
            ecorreo: 'usuario@empresa.com',
            role,
            isActive: true,
          },
          {},
        ),
      ).resolves.toEqual([]);

      expect(usersService.findAll).toHaveBeenCalledOnce();
    },
  );

  it('denies employees access to the user list', async () => {
    await expect(
      controller.findAll(
        {
          id: 'employee-id',
          name: 'Ana Torres',
          ecorreo: 'ana@empresa.com',
          role: 'EMPLEADO',
          isActive: true,
        },
        {},
      ),
    ).rejects.toThrow(
      new ForbiddenException('Solo ADMIN y AGENTE pueden listar usuarios.'),
    );

    expect(usersService.findAll).not.toHaveBeenCalled();
  });
});
