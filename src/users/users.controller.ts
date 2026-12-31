// src/users/users.controller.ts

import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CreateInternalUserDto } from './dto/create-internal-user.dto.js';
import { ListUsersQueryDto } from './dto/list-users-query.dto.js';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Usuarios')
@ApiBearerAuth('bearer')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // review: Listado de usuarios activos protegido por RolesGuard global (US-07)
  @Get()
  @Roles('ADMIN', 'AGENTE')
  @ApiOperation({
    summary: '[ADMIN, AGENTE] Listar usuarios activos',
    description:
      'Permite al personal interno listar usuarios activos y filtrarlos opcionalmente por rol.',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    enum: ['ADMIN', 'AGENTE', 'EMPLEADO'],
    description: 'Filtrar listado por rol',
  })
  @ApiQuery({
    name: 'includeInactive',
    required: false,
    type: Boolean,
    description: 'Incluir usuarios desactivados (isActive = false)',
  })
  @ApiResponse({ status: 200, description: 'Listado de usuarios obtenido.' })
  @ApiResponse({ status: 401, description: 'No autenticado.' })
  @ApiResponse({ status: 403, description: 'Prohibido: solo ADMIN o AGENTE.' })
  findAll(@Query() query: ListUsersQueryDto) {
    // review: Evalúa estrictamente 'true' para evitar que enableImplicitConversion convierta "false" en true
    return this.usersService.findAll(
      query.role,
      query.includeInactive === 'true',
    );
  }


  // review: v2.0 · Monitoreo ejecutivo de personal conectado en tiempo real
  @Get('online')
  @Roles('ADMIN')
  @ApiOperation({
    summary: '[ADMIN] Consultar personal actualmente en línea',
    description:
      'Devuelve los usuarios activos (ADMIN, AGENTE, EMPLEADO) con actividad reciente en los últimos minutos.',
  })
  @ApiQuery({
    name: 'minutes',
    required: false,
    type: Number,
    example: 5,
    description: 'Ventana de actividad en minutos (por defecto 5).',
  })
  @ApiResponse({ status: 200, description: 'Listado de personal conectado.' })
  findOnline(@Query('minutes') minutes?: string) {
    const parsed = Number(minutes);
    const windowMinutes = Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
    return this.usersService.findOnlineUsers(windowMinutes);
  }

  // review: US-06 · Alta de cuentas internas (ADMIN o AGENTE)
  @Post()
  @Roles('ADMIN')
  @ApiOperation({
    summary: '[ADMIN] Crear cuenta interna (ADMIN o AGENTE)',
    description:
      'Permite a un administrador registrar personal de soporte o administradores sin pasar por el auto-registro de empleados.',
  })
  @ApiResponse({ status: 201, description: 'Cuenta interna creada correctamente.' })
  @ApiResponse({ status: 403, description: 'Prohibido: solo un ADMIN puede crear cuentas internas.' })
  @ApiResponse({ status: 409, description: 'El correo electrónico ya está registrado.' })
  createInternalUser(@Body() dto: CreateInternalUserDto) {
    return this.usersService.createInternalUser(dto);
  }


  // [v2.6.1 · UPDATE] Autogestión de perfil personal y personalización UX de respuestas Swagger en PostgreSQL
  @Patch('me')
  @ApiOperation({
    summary: '[AUTENTICADO] Actualizar datos personales y preferencias UX de Swagger (PostgreSQL)',
    description:
      'Permite a cualquier usuario autenticado (ADMIN, AGENTE, EMPLEADO) actualizar sus datos personales (nombre, correo, teléfono, contraseña) y personalizar la visualización de los parámetros de respuesta en Swagger UI (preferences: Curl, Request URL, Server response, Response body, Response headers, Request duration y Responses spec), guardando esta experiencia UX personalizada directamente en PostgreSQL (users.preferences).',
  })
  @ApiResponse({
    status: 200,
    description: 'Perfil y preferencias UX personalizadas guardadas en PostgreSQL.',
  })
  @ApiResponse({ status: 409, description: 'El correo electrónico ya está en uso.' })
  updateMyProfile(
    @Body() dto: UpdateMyProfileDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.updateUser(actor.id, dto, actor);
  }

  // review: v2.0 · Administración de cuentas por ADMIN (bloqueado sobre otros ADMIN)
  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({
    summary: '[ADMIN] Actualizar datos y rol de un AGENTE o EMPLEADO',
    description:
      'Permite a un ADMIN editar datos personales, rol o estado activo de un AGENTE o EMPLEADO. Bloquea modificar a otro ADMIN.',
  })
  @ApiParam({ name: 'id', description: 'UUID del usuario (AGENTE o EMPLEADO)' })
  @ApiBody({
    type: UpdateUserDto,
    examples: {
      adminEditaSubordinado: {
        summary: 'ADMIN edita usuario y rol (Solo ADMIN -> AGENTE/EMPLEADO)',
        value: {
          name: 'Luis Mendoza',
          phone: '+51 987 654 322',
          role: 'AGENTE',
          isActive: true,
        },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Usuario actualizado correctamente.' })
  @ApiResponse({
    status: 403,
    description: 'Prohibido: un ADMIN no puede editar a otro ADMIN.',
  })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado.' })
  updateUserByAdmin(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.usersService.updateUser(id, dto, actor);
  }

  // review: US-06 · Cambio de rol de usuario existente
  @Patch(':id/role')
  @Roles('ADMIN')
  @ApiOperation({
    summary: '[ADMIN] Cambiar el rol de un usuario',
    description:
      'Permite promover o modificar el rol de un usuario (ADMIN, AGENTE, EMPLEADO) e invalida sesiones previas.',
  })
  @ApiParam({ name: 'id', description: 'UUID del usuario' })
  @ApiResponse({ status: 200, description: 'Rol actualizado correctamente.' })
  @ApiResponse({ status: 403, description: 'Prohibido: solo un ADMIN puede cambiar roles.' })
  @ApiResponse({ status: 404, description: 'Usuario no encontrado o inactivo.' })
  updateRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.usersService.updateRole(id, dto);
  }
}
