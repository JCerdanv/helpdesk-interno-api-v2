// src/users/dto/list-users-query.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { AppRole } from '../../common/decorators/roles.decorator.js';

export const USER_ROLES = [
  'ADMIN',
  'AGENTE',
  'EMPLEADO',
] as const satisfies readonly AppRole[];

export class ListUsersQueryDto {
  @ApiPropertyOptional({ enum: USER_ROLES, description: 'Filtrar por rol.' })
  @IsOptional()
  @IsIn(USER_ROLES, {
    message: 'El rol debe ser ADMIN, AGENTE o EMPLEADO.',
  })
  role?: AppRole;
}
