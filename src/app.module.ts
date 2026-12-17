import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { CategoriesModule } from './categories/categories.module.js';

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
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'proyecto-scrum',
    }),
    PrismaModule,
    AuthModule,
    NotificationsModule,
    UsersModule,
    TasksModule,
    CategoriesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
