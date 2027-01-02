# Changelog

Todos los cambios notables en **Help Desk Interno API** se documentan en este archivo.
El formato está basado en [Keep a Changelog](https://keepachangelog.com) y este proyecto sigue [Semantic Versioning](https://semver.org).

---

## - 2027-01-01

### ⚡ Rendimiento y Resiliencia SQL (Performance)
- **Conteo Agregado `COUNT(*)` en PostgreSQL (`PrismaService` · `TasksService` · `AppService`):** Sustitución de descargas completas de arreglos de IDs (`.select('id').all()`) por consultas SQL parametrizadas `SELECT COUNT(*)::int AS total` en la paginación de tickets (`GET /api/tasks`) y en el sensor de integridad del Seed (`GET /api/swagger-ux`).
- **Despacho Concurrente Acotado en Comunicados Masivos (`POST /api/notifications/broadcast`):** Inserción paralela controlada por el pool (`max: 5`) y envío de notificaciones SSE + correos SMTP desacoplado en segundo plano para evitar bloqueos o errores de transacción con el Transaction Pooler de Supabase (puerto `6543`).

## - 2027-01-01

### ✨ Agregado (Added)
- **Telemetría Nativa de Memoria en Salud (`GET /api/health`):** Incorporación de `memoryMb` (`process.memoryUsage().rss`) y `memoryLimitMb` (`512`) en la respuesta del *Health Check* para auditar el consumo real de RAM en Render sin dependencias externas ni costo adicional.

## - 2027-01-01

### ⚡ Rendimiento y Optimización (Performance)
- **Resiliencia de Pool y Soporte Supabase Pooler (`src/prisma/db.ts`):** Inyección automática de límites estrictos (`connection_limit=5`, `pool_timeout=5`, `connect_timeout=5`) y soporte para el **Transaction Pooler de Supabase (puerto `6543`)** con `?pgbouncer=true` en producción.
- **Caché de Sensor Seed y `@Cron` Inteligente (`AppService` · `NotificationsService`):** Caché en memoria de **15 segundos** en `GET /api/swagger-ux` (reduciendo >95% las lecturas repetitivas), filtrado directo de `lastSeenAt` en SQL para `GET /api/users/online` y salida temprana en `0 ms` para el `@Cron` (`hasPendingScheduledBroadcasts`) cuando no hay comunicados programados activos.
- **Optimización de Memoria RAM para Render (512 MB):** Configuración de heap V8 (`--max-old-space-size=380` en `start:prod`), poda automática de entradas expiradas en `LastSeenInterceptor` y soporte opcional `ENABLE_SWAGGER=false`.

### 🧹 Limpieza y Documentación (Chore & Docs)
- Removida la dependencia `@nestjs/observe` para reducir ~30–40 MB de RAM base y acelerar el arranque.
- Sincronizado `docs/database/helpdesk-schema.dbml` con `src/prisma/contract.prisma` (`TicketChannel`, `contactInfo`, `firstResponseAt` y Soft Delete en `comments`) y actualizada la frecuencia de monitoreo de UptimeRobot en `README.md` a **5 minutos**.

---

## - 2027-01-01

### ✨ Agregado (Added)
- **Notificaciones en Tiempo Real (SSE) y Mensajería Simétrica:** Canal de eventos Server-Sent Events (`GET /api/notifications/stream`) desacoplado con `@nestjs/event-emitter`, *fallback* automático por *polling* en Swagger UI y mensajería directa bidireccional entre roles.
- **Monitoreo Inteligente Render + Supabase (`GET /api/health`):** Mantiene activo el contenedor en Render mientras ejecuta una consulta real a PostgreSQL (Supabase) cada **12 horas** mediante caché en memoria (`mode: 'live' | 'cached'`) y bloqueo de peticiones simultáneas (`inFlightCheck`).
- **Protección Anti-Abuso en Salud Pública (`@Throttle`):** Limita `GET /api/health` a **6 peticiones por minuto por IP** (`HTTP 429`), evitando saturación sin bloquear *pings* legítimos de monitoreo.
- **Auditoría Temporal en Respuesta Health:** Expone `mode`, `lastDatabaseCheck` y `nextDatabaseCheck` en formato ISO 8601 para auditar en vivo el estado de conexión con Supabase.

---

## - 2026-12-31

### 🔧 Cambiado y Corregido (Changed & Fixed)
- **Correlativo Atómico en Comunicados (`NotificationsService`):** Elimina condiciones de carrera en la emisión simultánea de comunicados masivos mediante la secuencia atómica `autoincrement()` de PostgreSQL dentro de transacciones.
- **Optimización de Escrituras de Presencia (`JwtAuthGuard` + `LastSeenInterceptor`):** Suprime actualizaciones redundantes de `lastSeenAt` por cada petición HTTP, delegando el registro exclusivamente a `LastSeenInterceptor` con ventana *throttle* de 30 segundos.
- **Sincronización Integral de Esquema DBML, Guardias y CI (`pnpm v10`):** Alinea `docs/database/helpdesk-schema.dbml` con las 8 tablas de Prisma 8 (`refresh_tokens`, `system_configs`, `users.preferences`, `users.lastSeenAt`), elimina decoradores `@UseGuards` duplicados, actualiza GitHub Actions a `pnpm v10` y ejecuta pruebas E2E aisladas con prefijo `/api`.

---

## - 2026-12-30

### ✨ Agregado (Added)
- **Persistencia UX Unificada en PostgreSQL (`users.preferences`):** Se elimina por completo el almacenamiento local en archivo (`data/swagger-sections.json`) y la caché duplicada en `localStorage`. Las preferencias visuales de Swagger UI (`showCurl`, `showRequestUrl`, `showServerResponse`, `showResponseBody`, `showResponseHeaders`, `showRequestDuration`, `showResponsesSpec`) viven exclusivamente en la columna JSONB `preferences` de la tabla `users`.
- **Endpoints `/api/swagger-ux/sections` 100% Autenticados:** Tanto `GET /api/swagger-ux/sections` como `PATCH /api/swagger-ux/sections` requieren autenticación Bearer JWT (`ADMIN`, `AGENTE` o `EMPLEADO`). Para visitantes sin sesión activa, Swagger UI conserva su comportamiento estándar sin ocultar bloques.
- **Sincronización Total con `PATCH /api/users/me`:** Actualizar el perfil personal o sus preferencias desde `PATCH /api/users/me` fusiona de forma segura las claves en `users.preferences` (ignorando metadatos internos como `preferencesUpdatedAt`) y actualiza Swagger UI al instante.
- **Control Global de Acceso y Mantenimiento (`system_configs`):** Interruptor persistido en PostgreSQL (`GET / PATCH /api/system/access-control`) con caché de 10 segundos que permite al `ADMIN` activar el modo mantenimiento (`503` para `AGENTE` y `EMPLEADO`) o cerrar el auto-registro público desde Swagger UI (`🛡️ Control Acceso`), manteniendo siempre acceso total para administradores.

---

## - 2026-12-25

### 🔒 Seguridad y Auditoría (Security & Audit)
- **Hardening HTTP y Control de Caché (`src/main.ts`):** Configuración de `trust proxy = 1` para entornos *cloud*, deshabilitación de `X-Powered-By`, validación estricta del encabezado `Host` contra lista blanca en producción (`ALLOWED_HOSTS` / `RENDER_EXTERNAL_HOSTNAME`), CORS restringido sin fallback abierto `*` y cabeceras `Cache-Control: no-store, no-cache, must-revalidate, private`.
- **Auditoría Direccional de Comunicación y Exportación PDF (`GET /api/notifications/internal-audit`):** Panel exclusivo para `ADMIN` que evalúa efectividad de lectura por canal (`ADMIN ➔ AGENTE`, `ADMIN ➔ EMPLEADO`, `AGENTE ➔ EMPLEADO`), identifica rezagos, propone correctivos y genera informe ejecutivo descargable en PDF + descarga directa CSV aislada en Swagger UI.
- **Integración Continua y Sensor de Integridad del Seed (`GET /api/swagger-ux`):** Pipeline automatizado con GitHub Actions CI e insignia dinámica en Swagger UI (`✓ Seed base intacto` vs. `⚠️ BD con cambios`) sobre los 45 tickets base.

---

## - 2026-12-24

### 🎨 Interfaz Swagger UI (UX)
- **Modo Enfoque Automático con Auto-Filtrado:** Al desplegar cualquier endpoint en Swagger UI, filtra automáticamente la ruta en el buscador superior, oculta el resto de rutas y categorías y muestra un banner superior (`🎯 Modo Enfoque activo`) con retorno rápido (`Esc`, `Limpiar` o `↩️ Ver todos mis endpoints`).
- **Control Granular de Cajas Swagger y Modal Arrastrable:** Controles para alternar `Request duration` y demás secciones OpenAPI, persistencia de secciones e indicador visual `✓ Ejecutado` en formularios.

---

## - 2026-12-23

### ✨ Agregado (Added)
- **Dashboard KPI Visual en Vivo (`📊 Resumen en Vivo`):** Despliega 4 tarjetas ejecutivas (Total de tickets, SLA promedio, CSAT y Tickets calificados) y barras de progreso por Estado, Prioridad y Categoría (respetando el color hexadecimal de BD) con auto-refresco cada 30 segundos.
- **Centro de Comunicados Masivos, Plazo Límite y Actas Automáticas (`POST/PATCH /api/notifications/broadcast`):** Emisión de comunicados masivos por rol (`ALL`, `AGENTE`, `EMPLEADO`) con ticket antecedente en `Comunicación Interna`, confirmación nominativa en 1 clic (`✅ Enterado`), edición con fe de erratas y cierre manual o automático cada minuto (`@Cron`) con generación de **Acta Final Automática** y analítica Emisor/Receptor (`GET /api/notifications/broadcast/metrics`).

---

## - 2026-12-22

### ✨ Agregado (Added)
- **Transacciones Atómicas y Mensajería Interna:** Consistencia transaccional en creación/asignación de tickets, mensajería directa entre personal y plantillas rápidas (`GET /api/tasks/:id/quick-replies`).
- **Búsqueda Rápida y Presencia en Vivo:** Buscador instantáneo de endpoints y monitoreo de actividad en Swagger UI.

---

## - 2026-12-21

### 🔒 Seguridad y Control de Sesión (Security)
- **Refresh Tokens con Rotación y Control de Inactividad por Rol:** Emisión de `access_token` (`15m`) y `refresh_token` rotativo con hash SHA-256 (`POST /api/auth/refresh`, `logout`, `logout-all`), aplicando tiempos máximos de inactividad diferenciados (`ADMIN`: 7 min, `AGENTE`: 15 min, `EMPLEADO`: 10 min).
- **Rate Limiting e Interruptor UX:** Protección global contra abuso de peticiones con `ThrottlerGuard` (60 req/min por IP, `HTTP 429`) e interruptor administrativo `PATCH /api/swagger-ux`.

---

## - 2026-12-20

### ✨ Agregado (Added)
- **Presencia en Línea, Pastillas Arrastrables y Gestión de Perfil:** Seguimiento de actividad (`lastSeenAt` vía `LastSeenInterceptor`), listado de personal conectado (`GET /api/users/online`), pastillas operativas flotantes y edición de perfil propio.
- **Endpoint Público de Monitoreo:** Incorporación de `GET /api/health` controlado por `ENABLE_HEALTH_CHECK`.

---

## - 2026-12-15 – 2026-12-19

### 🚀 Lanzamiento Inicial (Core Help Desk API)
- **Arquitectura Base y Persistencia:** API REST en **NestJS 12** con **Prisma 8** (contrato tipado `src/prisma/contract.prisma`) sobre **PostgreSQL / Supabase** con soporte SSL y Seed omnicanal de **8 usuarios**, **8 categorías** y **45 tickets** (`TCK-0001` a `TCK-0045`).
- **Autenticación y Control de Acceso (RBAC):** Registro público (`EMPLEADO`), login con JWT, `JwtAuthGuard`, `RolesGuard` y revocación inmediata mediante `tokenVersion`.
- **Módulos Funcionales Completos:**
  - **Tickets (`TasksModule`):** Creación, numeración correlativa atómica (`TCK-XXXX`), máquina de estados (`ABIERTO` -> `EN_PROCESO` -> `RESUELTO` -> `CERRADO`), asignación de agentes, comentarios internos/públicos (`isInternal`), calificación CSAT (1–5), métricas separadas (`technicalSupport` vs. `internalCoordination`), paginación y exportación CSV Latin-1.
  - **Categorías y Usuarios (`CategoriesModule` · `UsersModule`):** Gestión CRUD con *Soft Delete* (`deletedAt`, `deletedById`, `isActive`) y listado filtrado por rol.
  - **Notificaciones (`NotificationsModule`):** Bandeja persistente en base de datos y envío desacoplado de correos HTML sanitizados vía SMTP dinámico.
