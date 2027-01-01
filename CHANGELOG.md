# Changelog.md

Todos los nuevos cambios notables en **Help Desk Interno API** se documentan en este archivo.

## - 2027-01-01

### ⚡ Rendimiento y Optimización (Performance)
- **Pool de Base de Datos y Supabase (`src/prisma/db.ts`):** Inyección automática de parámetros estrictos de conexión (`connection_limit=5`, `pool_timeout=5`, `connect_timeout=5`) y soporte para el Transaction Pooler de Supabase (`puerto 6543` con `?pgbouncer=true`) en producción.
- **Caché y Consultas SQL:** Incorporación de micro-caché en memoria de 15 segundos en `getSwaggerUxStatus`, filtrado directo de `lastSeenAt` en PostgreSQL para `findOnlineUsers` y bandera inteligente en `@Cron` (`hasPendingScheduledBroadcasts`) para eliminar consultas vacías cada minuto.
- **Gestión de Memoria (RAM en Render 512 MB):** Configuración de `--max-old-space-size=380` en `start:prod`, poda automática de entradas expiradas en `LastSeenInterceptor` y control opcional de carga de Swagger UI vía `ENABLE_SWAGGER`.

### 🧹 Limpieza y Documentación (Chore & Docs)
- Removida la dependencia `@nestjs/observe` para reducir ~30-40 MB de RAM base y acelerar el arranque.
- Sincronizado `docs/database/helpdesk-schema.dbml` con `src/prisma/contract.prisma` (`TicketChannel`, `contactInfo`, `firstResponseAt` y Soft Delete en `comments`) y actualizada la frecuencia de monitoreo en `README.md` a **5 minutos**.
