import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiOkResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Crear una cuenta de empleado' })
  @ApiCreatedResponse({ description: 'La cuenta se creó correctamente.' })
  @ApiBadRequestResponse({
    description: 'Los datos enviados no son válidos o están incompletos.',
  })
  @ApiConflictResponse({
    description: 'El correo electrónico ya está registrado.',
  })
  register(@Body() input: RegisterDto) {
    return this.authService.register(input);
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Iniciar sesión y obtener un token JWT' })
  @ApiOkResponse({ description: 'Autenticación exitosa.' })
  @ApiUnauthorizedResponse({
    description: 'Las credenciales no son válidas.',
  })
  login(@Body() input: LoginDto) {
    return this.authService.login(input);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener el perfil del usuario autenticado' })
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
        phone: string | null;
        role: string;
      };
    },
  ) {
    return request.user;
  }
}
