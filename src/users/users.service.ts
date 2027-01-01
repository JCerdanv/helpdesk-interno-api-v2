// src/users/users.service.ts
// Incluye el filtro isActive.eq(true) en findAll (punto 3.4) y los
// métodos createInternalUser y updateRole (incrementando tokenVersion
// al cambiar de rol para invalidar tokens viejos con el rol anterior)

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateInternalUserDto } from './dto/create-internal-user.dto.js';
import type { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';


// [v2.6 · NEW] Valores base por defecto: garantiza que nuevas opciones en futuras versiones se completen solas
export const DEFAULT_USER_PREFERENCES = {
  showCurl: true,
  showRequestUrl: true,
  showServerResponse: true,
  showResponseBody: true,
  showResponseHeaders: true,
  showRequestDuration: true,
  showResponsesSpec: true,
} as const;


@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  // review: US-07 · Listado de usuarios activos filtrado opcionalmente por rol
  async findAll(
    role?: 'ADMIN' | 'AGENTE' | 'EMPLEADO',
    includeInactive = false,
  ) {
    let query = this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'createdAt',
      'updatedAt',
    ).where((f) => f.deletedAt.isNull());

    if (!includeInactive) {
      query = query.where((f) => f.isActive.eq(true));
    }

    if (role) {
      query = query.where((f) => f.role.eq(role));
    }

    return query.orderBy((f) => f.name.asc()).all();
  }


  // review: US-06 · Creación exclusiva por ADMIN de cuentas internas (ADMIN o AGENTE)
  async createInternalUser(dto: CreateInternalUserDto) {
    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new BadRequestException('La contraseña no puede superar los 72 bytes.');
    }

    const ecorreo = dto.ecorreo.trim().toLowerCase();
    const existing = await this.prisma.orm.public.User.select('id')
      .where({ ecorreo })
      .first();

    if (existing) {
      throw new ConflictException('El correo electrónico ya está registrado.');
    }

    const password = await bcrypt.hash(
      dto.password,
      Number(process.env['BCRYPT_SALT_ROUNDS'] ?? 10),
    );

    const user = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'createdAt',
      'updatedAt',
    ).create({
      name: dto.name.trim(),
      ecorreo,
      password,
      role: dto.role,
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
    });

    return {
      message: `Cuenta interna con rol ${dto.role} creada correctamente.`,
      user,
    };
  }

  // review: US-06 · Cambio de rol de usuario e invalidación inmediata de sesiones previas (tokenVersion + 1)
  async updateRole(id: string, dto: UpdateUserRoleDto) {
    const user = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
      'isActive',
      'tokenVersion',
      'deletedAt',
    )
      .where({ id })
      .first();

    if (!user || user.deletedAt !== null || !user.isActive) {
      throw new NotFoundException('El usuario seleccionado no existe o está inactivo.');
    }

    const updated = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
      'isActive',
      'updatedAt',
    )
      .where({ id })
      .update({
        role: dto.role,
        tokenVersion: user.tokenVersion + 1,
      });

    return {
      message: `Rol actualizado a ${dto.role} correctamente.`,
      user: updated,
    };
  }      
    
  

  // [v2.6 · UPDATE] Actualizar datos personales y preferencias persistentes respetando jerarquía
  async updateUser(
    id: string,
    dto: UpdateUserDto & { preferences?: object },
    actor: AuthenticatedUser,
  ) {
    const target = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'tokenVersion',
      'preferences',
      'deletedAt',
    )
      .where({ id })
      .first();

    if (!target || target.deletedAt !== null) {
      throw new NotFoundException('El usuario seleccionado no existe.');
    }

    const isSelf = actor.id === target.id;

    // 1. EMPLEADO y AGENTE solo pueden editar su propio perfil
    if (actor.role !== 'ADMIN' && !isSelf) {
      throw new ForbiddenException(
        'Solo puedes actualizar tus propios datos personales.',
      );
    }

    // 2. Ningún ADMIN puede modificar los datos de otro ADMIN
    if (actor.role === 'ADMIN' && target.role === 'ADMIN' && !isSelf) {
      throw new ForbiddenException(
        'Un administrador no puede modificar los datos de otro administrador.',
      );
    }

    // 3. Bloquear cambios de role o isActive si no es un ADMIN editando a un subordinado
    const canEditRoleOrStatus = actor.role === 'ADMIN' && !isSelf;
    if (!canEditRoleOrStatus && (dto.role !== undefined || dto.isActive !== undefined)) {
      throw new ForbiddenException(
        'No tienes permisos para modificar el rol o el estado activo de esta cuenta.',
      );
    }

    // 4. [v2.6 · NEW] Bloquear edición de preferences ajenas
    if (!isSelf && dto.preferences !== undefined) {
      throw new ForbiddenException(
        'Solo puedes modificar tus propias preferencias personales.',
      );
    }

    // 5. Validar unicidad de correo si se está cambiando
    let normalizedEmail: string | undefined;
    if (dto.ecorreo !== undefined) {
      normalizedEmail = dto.ecorreo.trim().toLowerCase();
      if (normalizedEmail !== target.ecorreo) {
        const duplicate = await this.prisma.orm.public.User.select('id')
          .where({ ecorreo: normalizedEmail })
          .first();
        if (duplicate) {
          throw new ConflictException('El correo electrónico ya está registrado por otro usuario.');
        }
      }
    }

    // 6. Hashear nueva contraseña si fue enviada
    let hashedPassword: string | undefined;
    if (dto.password !== undefined) {
      if (Buffer.byteLength(dto.password, 'utf8') > 72) {
        throw new BadRequestException('La contraseña no puede superar los 72 bytes.');
      }
      hashedPassword = await bcrypt.hash(
        dto.password,
        Number(process.env['BCRYPT_SALT_ROUNDS'] ?? 10),
      );
    }

    const roleOrStatusChanged =
      (dto.role !== undefined && dto.role !== target.role) ||
      (dto.isActive !== undefined && dto.isActive !== target.isActive);

    // [v2.6 · NEW] Fusiona preferencias base + previas + nuevas y registra marca temporal de actualización
    const currentPrefs =
      target.preferences &&
      typeof target.preferences === 'object' &&
      !Array.isArray(target.preferences)
        ? (target.preferences as Record<string, unknown>)
        : {};

    const mergedPreferences =
      dto.preferences !== undefined
        ? {
            ...DEFAULT_USER_PREFERENCES,
            ...currentPrefs,
            ...dto.preferences,
            preferencesUpdatedAt: new Date().toISOString(),
          }
        : undefined;

    const updated = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'phone',
      'role',
      'isActive',
      'preferences',
      'updatedAt',
    )
      .where({ id })
      .update({
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(normalizedEmail !== undefined ? { ecorreo: normalizedEmail } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(hashedPassword !== undefined ? { password: hashedPassword } : {}),
        ...(mergedPreferences !== undefined
          ? { preferences: mergedPreferences as never }
          : {}),
        ...(canEditRoleOrStatus && dto.role !== undefined ? { role: dto.role } : {}),
        ...(canEditRoleOrStatus && dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(roleOrStatusChanged || hashedPassword !== undefined
          ? { tokenVersion: target.tokenVersion + 1 }
          : {}),
      });

    return {
      message: 'Datos del usuario actualizados correctamente.',
      user: updated,
    };
  }
  


  
  
  // review: v2.0 · Lista personal actualmente en línea (actividad en los últimos N minutos)
  // [v2.8.0 · UPDATE] Filtra lastSeenAt directamente en PostgreSQL para evitar traer todos los usuarios activos a RAM
  async findOnlineUsers(windowMinutes = 5) {
    const nowMs = Date.now();
    const thresholdDate = new Date(nowMs - windowMinutes * 60_000);

    const users = await this.prisma.orm.public.User.select(
      'id',
      'name',
      'ecorreo',
      'role',
      'lastLoginAt',
      'lastSeenAt',
    )
      .where((f) => f.deletedAt.isNull())
      .where((f) => f.isActive.eq(true))
      .where((f) => f.lastSeenAt.isNotNull())
      .where((f) => f.lastSeenAt.gte(thresholdDate))
      .all();

    const online = users
      .map((u) => {
        const lastSeenDate = new Date(u.lastSeenAt!);
        const idleSeconds = Math.max(
          0,
          Math.floor((nowMs - lastSeenDate.getTime()) / 1000),
        );
        return {
          id: u.id,
          name: u.name,
          ecorreo: u.ecorreo,
          role: u.role,
          lastLoginAt: u.lastLoginAt,
          lastSeenAt: u.lastSeenAt,
          idleSeconds,
        };
      })
      .sort((a, b) => a.idleSeconds - b.idleSeconds);

    return {
      windowMinutes,
      checkedAt: new Date(nowMs).toISOString(),
      totalOnline: online.length,
      byRole: {
        ADMIN: online.filter((u) => u.role === 'ADMIN').length,
        AGENTE: online.filter((u) => u.role === 'AGENTE').length,
        EMPLEADO: online.filter((u) => u.role === 'EMPLEADO').length,
      },
      users: online,
    };
  }

}





