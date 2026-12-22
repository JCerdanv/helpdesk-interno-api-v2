// src/users/users.controller.spec.ts
import { Test } from '@nestjs/testing';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('UsersController', () => {
  it('delegates findAll to UsersService with the requested role filter and includeInactive flag', async () => {
    const findAll = vi.fn().mockResolvedValue([]);
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: { findAll } }],
    }).compile();

    const controller = moduleRef.get(UsersController);
    await expect(controller.findAll({ role: 'AGENTE' })).resolves.toEqual([]);
    expect(findAll).toHaveBeenCalledWith('AGENTE', false);
  });
});
