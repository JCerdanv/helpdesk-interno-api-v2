// src/common/decorators/roles.decorator.ts

import { SetMetadata } from '@nestjs/common';

export type AppRole = 'ADMIN' | 'AGENTE' | 'EMPLEADO';

export const ROLES_KEY = 'roles';

// review: Decorador para restringir endpoints por rol (ADMIN, AGENTE, EMPLEADO)
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
