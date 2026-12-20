// src/common/interceptors/last-seen.interceptor.ts

import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';

@Injectable()
export class LastSeenInterceptor implements NestInterceptor {
  private readonly lastTouchByUser = new Map<string, number>();
  private readonly throttleMs = 30_000;

  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const userId = request.user?.id;

    if (userId) {
      const now = Date.now();
      const lastTouch = this.lastTouchByUser.get(userId) ?? 0;

      if (now - lastTouch >= this.throttleMs) {
        this.lastTouchByUser.set(userId, now);
        void this.prisma.orm.public.User.where({ id: userId })
          .update({ lastSeenAt: new Date(now) })
          .catch(() => {});
      }
    }

    return next.handle();
  }
}
