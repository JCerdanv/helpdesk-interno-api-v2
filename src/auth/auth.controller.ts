// src/auth/auth.controller.ts

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator.js';
// [v2.7.0 · NEW] 
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/decorators/current-user.decorator.js';

import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RegisterDto } from './dto/register.dto.js';

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // v2.2 · Extrae el User-Agent desde el request sin exponer parámetros obligatorios en Swagger
  private extractUserAgent(
    headers?: Record<string, string | string[] | undefined>,
  ): string | undefined {
    const rawAgent = headers?.['user-agent'];
    switch (true) {
      case Array.isArray(rawAgent):
        return rawAgent[0];
      case typeof rawAgent === 'string':
        return rawAgent;
      default:
        return undefined;
    }
  }

  // review: v2.1 · Consulta pública de tiempos de expiración e inactividad por rol definidos en .env
  @Public()
  @Get('session-policy')
  @ApiOperation({
    summary: '[PÚBLICO] Consultar política de sesión e inactividad por rol',
    description:
      'Devuelve la vigencia de tokens y los minutos máximos de inactividad configurados para ADMIN, AGENTE y EMPLEADO.',
  })
  @ApiOkResponse({ description: 'Política de sesión obtenida correctamente.' })
  getSessionPolicy() {
    return this.authService.getSessionPolicy();
  }

  // review: Rate limiting estricto (máx. 5 registros/minuto por IP)
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Crear una cuenta de empleado' })
  @ApiCreatedResponse({ description: 'La cuenta se creó correctamente.' })
  @ApiBadRequestResponse({
    description: 'Los datos enviados no son válidos o están incompletos.',
  })
  @ApiConflictResponse({
    description: 'El correo electrónico ya está registrado.',
  })
  @ApiTooManyRequestsResponse({
    description: 'Demasiados intentos. Intenta nuevamente en 1 minuto.',
  })
  register(@Body() input: RegisterDto) {
    return this.authService.register(input);
  }

  // review: Rate limiting estricto contra fuerza bruta (máx. 5 intentos/minuto por IP)
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Iniciar sesión y obtener access_token + refresh_token',
  })
  @ApiOkResponse({ description: 'Par de tokens JWT emitido.' })
  @ApiBadRequestResponse({
    description: 'Las credenciales tienen un formato inválido.',
  })
  @ApiUnauthorizedResponse({ description: 'Credenciales incorrectas.' })
  @ApiTooManyRequestsResponse({
    description: 'Demasiados intentos de inicio de sesión. Espera 1 minuto.',
  })
  login(
    @Body() input: LoginDto,
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
  ) {
    return this.authService.login(input, this.extractUserAgent(req.headers));
  }

  // review: v2.1 · Rotación de Refresh Token condicionada a actividad reciente según el rol
  @Public()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '[PÚBLICO] Renovar sesión mediante refresh_token',
    description:
      'Emite un nuevo access_token y refresh_token siempre que el usuario no haya superado el tiempo de inactividad de su rol.',
  })
  @ApiOkResponse({ description: 'Tokens renovados correctamente.' })
  @ApiUnauthorizedResponse({
    description: 'Refresh token inválido, revocado o sesión expirada por inactividad.',
  })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
  ) {
    return this.authService.refresh(
      dto.refreshToken,
      this.extractUserAgent(req.headers),
    );
  }

  // review: v2.1 · Cierre de sesión individual revocando el refresh_token en PostgreSQL
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cerrar sesión actual revocando el refresh_token' })
  @ApiOkResponse({ description: 'Sesión cerrada correctamente.' })
  logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  // review: v2.1 · Cierre global de todas las sesiones del usuario en todos los dispositivos
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: '[AUTENTICADO] Revocar todas mis sesiones activas en todos los dispositivos',
  })
  @ApiOkResponse({ description: 'Todas las sesiones fueron revocadas.' })
  logoutAll(@Req() request: { user: { id: string } }) {
    return this.authService.logoutAll(request.user.id);
  }

  // review: US-05 · Consultar perfil completo del usuario autenticado (incluye phone, lastLoginAt y lastSeenAt)
  @Get('profile')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: '[AUTENTICADO] Obtener el perfil del usuario autenticado' })
  @ApiOkResponse({ description: 'Perfil obtenido correctamente.' })
  @ApiUnauthorizedResponse({
    description: 'Token inválido o no proporcionado.',
  })
  profile(
    @Req()
    request: {
      user: {
        id: string;
        name: string;
        ecorreo: string;
        role: string;
      };
    },
  ) {
    return this.authService.getProfile(request.user.id);
  }

  // [v2.7.0 · NEW] Endpoint protegido para obtener ticket efímero (60s) de conexión SSE
  @Post('stream-token')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('bearer')
  @ApiOperation({
    summary: '[AUTENTICADO] Obtener ticket efímero (60s) para suscripción SSE en tiempo real',
  })
  getStreamToken(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.createStreamToken(user);
  }


}
