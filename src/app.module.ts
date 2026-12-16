// src/app.module.ts

import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';

type JwtLifetime = `${number}${'ms' | 's' | 'm' | 'h' | 'd' | 'w'}`;

function isJwtLifetime(value: string): value is JwtLifetime {
  return /^\d+(?:ms|s|m|h|d|w)$/.test(value);
}

function getJwtLifetime(): JwtLifetime {
  const lifetime = process.env['JWT_EXPIRES_IN'] ?? '8h';
  if (!isJwtLifetime(lifetime)) {
    throw new Error(
      'JWT_EXPIRES_IN debe tener formato válido, por ejemplo 8h.',
    );
  }
  return lifetime;
}

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      useFactory: () => ({
        accessToken: {
          key: process.env['JWT_SECRET'] ?? '',
          issuer: 'proyecto-scrum',
          audience: 'proyecto-scrum',
          ttl: getJwtLifetime(),
        },
        refreshToken: false,
      }),
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'proyecto-scrum',
    }),
    // review: Módulo global de base de datos Prisma 8 disponible en toda la aplicación
    PrismaModule,
    AuthModule,
    UsersModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
