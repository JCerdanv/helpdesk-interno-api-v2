// src/auth/auth.module.ts

import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

// review: JwtAuthGuard y RolesGuard ahora son globales en AppModule
@Module({
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
