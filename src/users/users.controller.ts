import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { USER_ROLES, ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Usuarios')
@ApiBearerAuth('bearer')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Listar usuarios (solo ADMIN y AGENTE)' })
  @ApiQuery({ name: 'role', required: false, enum: USER_ROLES })
  @ApiOkResponse({ description: 'Lista de usuarios sin datos de contraseña.' })
  @ApiUnauthorizedResponse({ description: 'Se requiere un token JWT válido.' })
  @ApiForbiddenResponse({
    description: 'Solo ADMIN y AGENTE pueden listar usuarios.',
  })
  @ApiBadRequestResponse({ description: 'El filtro de rol no es válido.' })
  async findAll(
    @CurrentUser() user: AuthenticatedUser | null,
    @Query() query: ListUsersQueryDto,
  ) {
    if (!user) {
      throw new UnauthorizedException(
        'Debes iniciar sesión para listar usuarios.',
      );
    }

    if (user.role !== 'ADMIN' && user.role !== 'AGENTE') {
      throw new ForbiddenException(
        'Solo ADMIN y AGENTE pueden listar usuarios.',
      );
    }

    if (query.role && !USER_ROLES.includes(query.role)) {
      throw new BadRequestException('El filtro de rol no es válido.');
    }

    return this.usersService.findAll(query.role);
  }
}
