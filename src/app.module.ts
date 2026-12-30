// src/app.module.ts

import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { LastSeenInterceptor } from './common/interceptors/last-seen.interceptor.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { UsersModule } from './users/users.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // review: v2.3 · Habilita tareas programadas (@Cron) para cierre automático de comunicados vencidos
    ScheduleModule.forRoot(),

    // review: JwtModule global unificado con las variables de entorno del .env
    JwtModule.registerAsync({
      global: true,
      useFactory: () => {
        const secret = process.env['JWT_SECRET'];
        if (!secret) {
          throw new Error('La variable de entorno JWT_SECRET es obligatoria.');
        }
        return {
          secret,
          signOptions: {
            expiresIn: (process.env['JWT_EXPIRES_IN'] ?? '8h') as never,
          },
        };
      },
    }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'proyecto-scrum',
    }),

    // review: v2.1 · Rate Limiting global (máximo 60 peticiones por minuto por IP)
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 60,
      },
    ]),

    PrismaModule,
    AuthModule,
    NotificationsModule,
    UsersModule,
    TasksModule,
    CategoriesModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // review: v2.1 · Guardia global contra abuso de peticiones (HTTP 429 Too Many Requests)
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // review: Protección JWT y de Roles aplicada de forma uniforme en toda la API
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_INTERCEPTOR, useClass: LastSeenInterceptor },
  ],
  // [v2.6 · NEW] Exporta AppService para compartir la caché de 10s con AuthModule
  exports: [AppService],
})
export class AppModule {}

