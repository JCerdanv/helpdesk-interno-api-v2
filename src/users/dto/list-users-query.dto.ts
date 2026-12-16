import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import type { UserRole } from '../../auth/authenticated-user.js';

export const USER_ROLES = [
  'ADMIN',
  'AGENTE',
  'EMPLEADO',
] as const satisfies readonly UserRole[];

export class ListUsersQueryDto {
  @ApiPropertyOptional({ enum: USER_ROLES, description: 'Filtrar por rol.' })
  @IsOptional()
  @IsIn(USER_ROLES, {
    message: 'El rol debe ser ADMIN, AGENTE o EMPLEADO.',
  })
  role?: UserRole;
}
