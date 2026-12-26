// src/common/decorators/current-user.decorator.ts

import { createParamDecorator, ExecutionContext } from '@nestjs/common';
// import type { AppRole } from './roles.decorator.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  ecorreo: string;
  phone: string | null;
  role: 'ADMIN' | 'AGENTE' | 'EMPLEADO';
  tokenVersion: number;
}

// review: Extrae el usuario autenticado inyectado por JwtAuthGuard en request.user
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return request.user;
  },
);
