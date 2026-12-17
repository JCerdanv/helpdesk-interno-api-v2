// src/users/users.controller.ts
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Usuarios')
@ApiBearerAuth('access-token')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // review: Listado de usuarios protegido por RolesGuard global (US-07)
  @Get()
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary: 'Listar usuarios (Solo ADMIN y AGENTE)',
    description:
      'Permite al personal interno listar usuarios y filtrarlos opcionalmente por rol.',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    enum: ['ADMIN', 'AGENTE', 'EMPLEADO'],
    description: 'Filtrar listado por rol',
  })
  @ApiResponse({ status: 200, description: 'Listado de usuarios obtenido.' })
  @ApiResponse({ status: 401, description: 'No autenticado.' })
  @ApiResponse({
    status: 403,
    description: 'Prohibido: solo ADMIN o AGENTE.',
  })
  findAll(@Query() query: ListUsersQueryDto) {
    return this.usersService.findAll(query.role);
  }
}
