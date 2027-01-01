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
  // [v2.8.0 · NEW] Umbral máximo de entradas en caché antes de ejecutar poda de registros expirados
  private readonly maxCacheEntries = 500;

  constructor(private readonly prisma: PrismaService) {}

  // [v2.8.0 · NEW] Elimina marcas temporales vencidas para evitar crecimiento ilimitado en RAM
  private pruneExpiredEntries(now: number): void {
    if (this.lastTouchByUser.size <= this.maxCacheEntries) return;

    for (const [id, timestamp] of this.lastTouchByUser.entries()) {
      if (now - timestamp >= this.throttleMs) {
        this.lastTouchByUser.delete(id);
      }
    }
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const userId = request.user?.id;

    if (userId) {
      const now = Date.now();
      const lastTouch = this.lastTouchByUser.get(userId) ?? 0;

      if (now - lastTouch >= this.throttleMs) {
        // [v2.8.0 · NEW] Limpia entradas expiradas antes de registrar la nueva actividad
        this.pruneExpiredEntries(now);
        this.lastTouchByUser.set(userId, now);
        void this.prisma.orm.public.User.where({ id: userId })
          .update({ lastSeenAt: new Date(now) })
          .catch(() => {});
      }
    }

    return next.handle();
  }
}
