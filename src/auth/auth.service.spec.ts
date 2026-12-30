// src/auth/auth.service.spec.ts
import { ConflictException, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AppService } from '../app.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';

type CreatedUserInput = {
  name: string;
  ecorreo: string;
  phone?: string;
  password: string;
};

describe('AuthService', () => {
  let service: AuthService;
  let findUser: ReturnType<typeof vi.fn>;
  let createUser: ReturnType<typeof vi.fn>;
  let updateUser: ReturnType<typeof vi.fn>;
  let whereUser: ReturnType<typeof vi.fn>;
  let findRefreshToken: ReturnType<typeof vi.fn>;
  let createRefreshToken: ReturnType<typeof vi.fn>;
  let updateRefreshToken: ReturnType<typeof vi.fn>;
  let whereRefreshToken: ReturnType<typeof vi.fn>;
  let signAsync: ReturnType<typeof vi.fn>;
  let userModel: {
    select: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
  };
  let refreshTokenModel: {
    select: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    // [v2.6 · NEW] Silencia advertencias controladas del Logger durante pruebas unitarias
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});

    findUser = vi.fn().mockResolvedValue(null);
    updateUser = vi.fn().mockResolvedValue({});
    signAsync = vi.fn().mockResolvedValue('signed-jwt-token');
    createUser = vi.fn().mockImplementation(async (data: CreatedUserInput) => ({
      id: 'user-id',
      name: data.name,
      ecorreo: data.ecorreo,
      phone: data.phone ?? null,
      role: 'EMPLEADO',
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    }));
    whereUser = vi.fn().mockReturnValue({
      first: findUser,
      update: updateUser,
    });
    userModel = {
      select: vi.fn().mockReturnValue({
        where: whereUser,
        create: createUser,
      }),
      where: whereUser,
    };

    findRefreshToken = vi.fn().mockResolvedValue(null);
    createRefreshToken = vi.fn().mockResolvedValue({ id: 'rt-id' });
    updateRefreshToken = vi.fn().mockResolvedValue({});
    whereRefreshToken = vi.fn().mockReturnValue({
      first: findRefreshToken,
      update: updateRefreshToken,
      where: vi.fn().mockReturnValue({ update: updateRefreshToken }),
    });
    refreshTokenModel = {
      select: vi.fn().mockReturnValue({
        where: whereRefreshToken,
      }),
      where: whereRefreshToken,
      create: createRefreshToken,
    };

    const ormMock = {
      public: {
        User: userModel,
        RefreshToken: refreshTokenModel,
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: AppService,
          useValue: {
            getAccessControl: vi.fn().mockResolvedValue({
              maintenanceMode: false,
              registrationClosed: false,
              maintenanceMessage: '',
              updatedBy: null,
              updatedAt: null,
            }),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            orm: ormMock,
            client: {
              transaction: vi.fn(
                async (cb: (tx: { orm: typeof ormMock }) => Promise<unknown>) =>
                  cb({ orm: ormMock }),
              ),
            },
          },
        },
        {
          provide: JwtService,
          useValue: { signAsync },
        },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  it('hashes the password and returns only public user data', async () => {
    const result = await service.register({
      name: ' Ana Torres ',
      ecorreo: 'ANA@EMPRESA.COM',
      password: 'ClaveSegura123',
    } as RegisterDto);

    const savedUser = createUser.mock.calls[0]?.[0] as CreatedUserInput;
    expect(await bcrypt.compare('ClaveSegura123', savedUser.password)).toBe(
      true,
    );
    expect(savedUser.password).not.toBe('ClaveSegura123');
    expect(savedUser.ecorreo).toBe('ana@empresa.com');
    expect(savedUser).not.toHaveProperty('phone');
    expect(result.user).not.toHaveProperty('password');
    expect(result.message).toBe('La cuenta se creó correctamente.');
  });

  it('rejects an already registered email without creating a user', async () => {
    findUser.mockResolvedValue({ id: 'existing-id' });

    await expect(
      service.register({
        name: 'Ana Torres',
        ecorreo: 'ana@empresa.com',
        password: 'ClaveSegura123',
      } as RegisterDto),
    ).rejects.toThrow(
      new ConflictException('El correo electrónico ya está registrado.'),
    );
    expect(createUser).not.toHaveBeenCalled();
  });

  it('rejects passwords longer than bcrypt supports before querying the database', async () => {
    await expect(
      service.register({
        name: 'Ana Torres',
        ecorreo: 'ana@empresa.com',
        password: 'a'.repeat(73),
      } as RegisterDto),
    ).rejects.toThrow('La contraseña no puede superar los 72 bytes.');

    expect(whereUser).not.toHaveBeenCalled();
  });

  it('converts a database uniqueness race into a clear conflict', async () => {
    const duplicateError = Object.assign(new Error('duplicate key'), {
      code: '23505',
    });
    createUser.mockRejectedValue(duplicateError);

    await expect(
      service.register({
        name: 'Ana Torres',
        ecorreo: 'ana@empresa.com',
        password: 'ClaveSegura123',
      } as RegisterDto),
    ).rejects.toThrow('El correo electrónico ya está registrado.');
  });

  it('issues an access_token and refresh_token pair after verifying the stored password', async () => {
    const password = await bcrypt.hash('ClaveSegura123', 10);
    findUser.mockResolvedValue({
      id: 'admin-id',
      name: 'Roberto Admin',
      ecorreo: 'admin@helpdesk.local',
      role: 'ADMIN',
      password,
      isActive: true,
      tokenVersion: 1,
      deletedAt: null,
    });

    const result = await service.login(
      {
        ecorreo: 'ADMIN@HELPDESK.LOCAL',
        password: 'ClaveSegura123',
      },
      'Vitest-Agent/1.0',
    );

    expect(result).toEqual({
      access_token: 'signed-jwt-token',
      refresh_token: expect.any(String),
      idleTimeoutMinutes: Number(process.env['IDLE_TIMEOUT_ADMIN_MINUTES'] ?? 7),
      user: {
        id: 'admin-id',
        name: 'Roberto Admin',
        ecorreo: 'admin@helpdesk.local',
        role: 'ADMIN',
      },
    });
    expect(createRefreshToken).toHaveBeenCalledTimes(1);
    expect(signAsync).toHaveBeenCalledWith({
      sub: 'admin-id',
      ecorreo: 'admin@helpdesk.local',
      role: 'ADMIN',
      tokenVersion: 1,
    });
  });

  it('rejects invalid login credentials without issuing a JWT', async () => {
    await expect(
      service.login({
        ecorreo: 'desconocido@empresa.com',
        password: 'ClaveSegura123',
      }),
    ).rejects.toThrow(
      'El correo electrónico o la contraseña no son correctos.',
    );
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('revokes refresh token and clears lastSeenAt on logout', async () => {
    findRefreshToken.mockResolvedValue({
      id: 'rt-1',
      userId: 'agente-id',
      revokedAt: null,
    });

    const result = await service.logout('raw-refresh-token-value');

    expect(result).toEqual({ message: 'Sesión cerrada correctamente.' });
    expect(updateRefreshToken).toHaveBeenCalledWith({
      revokedAt: expect.any(Date),
    });
    expect(updateUser).toHaveBeenCalledWith({ lastSeenAt: null });
  });
});
