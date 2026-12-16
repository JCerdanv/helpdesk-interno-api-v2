import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let select: ReturnType<typeof vi.fn>;
  let where: ReturnType<typeof vi.fn>;
  let orderBy: ReturnType<typeof vi.fn>;
  let all: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    all = vi.fn().mockResolvedValue([
      {
        id: 'agent-id',
        name: 'Sofía Vargas',
        ecorreo: 'agente.sofia@helpdesk.local',
        phone: null,
        role: 'AGENTE',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const query = {
      where: vi.fn(),
      orderBy: vi.fn(),
      all,
    };
    where = query.where.mockReturnValue(query);
    orderBy = query.orderBy.mockReturnValue(query);
    select = vi.fn().mockReturnValue(query);

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: PrismaService,
          useValue: { orm: { public: { User: { select } } } },
        },
      ],
    }).compile();

    service = moduleRef.get(UsersService);
  });

  it('filters by role and selects public fields only', async () => {
    const users = await service.findAll('AGENTE');

    expect(select).toHaveBeenCalledWith(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'lastLoginAt',
      'createdAt',
      'updatedAt',
    );
    expect(where).toHaveBeenNthCalledWith(2, { role: 'AGENTE' });
    expect(orderBy).toHaveBeenCalledOnce();
    expect(users[0]).not.toHaveProperty('password');
  });

  it('lists every non-deleted user when no role filter is provided', async () => {
    await service.findAll();

    expect(where).toHaveBeenCalledOnce();
    expect(all).toHaveBeenCalledOnce();
  });
});
