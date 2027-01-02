# Help Desk Interno API v2.9.0

---

API REST escalable construida con **NestJS 12**, **TypeScript**, **Prisma ORM** y **PostgreSQL (Supabase)** para la gestión integral de tickets de soporte técnico, coordinación interna, trazabilidad histórica, métricas SLA/CSAT, comunicados masivos, control de acceso en base de datos y experiencia UX personalizada por usuario en Swagger UI.

---

## Novedades de la versión v2.9.0

* **Conteo Agregado `COUNT(*)` en PostgreSQL (`PrismaService` · `TasksService` · `AppService`):** Sustitución de descargas completas de arreglos de IDs (`.select('id').all()`) por consultas SQL parametrizadas `SELECT COUNT(*)::int AS total` en la paginación de tickets (`GET /api/tasks`) y en el sensor de integridad del Seed (`GET /api/swagger-ux`).
* **Despacho Concurrente Acotado en Comunicados Masivos (`POST /api/notifications/broadcast`):** Inserción paralela controlada por el pool (`max: 5`) y envío de notificaciones SSE + correos SMTP desacoplado en segundo plano para evitar bloqueos o errores de transacción con el Transaction Pooler de Supabase (puerto `6543`).

## Novedades de la versión v2.8.0

* **Telemetría Nativa de Memoria RAM y Protección de Reportes (`v2.8.1`):** Expone `memoryMb` (`process.memoryUsage().rss`) y `memoryLimitMb` (`512`) en tiempo real dentro de `GET /api/health` y limita las exportaciones CSV y auditorías PDF a `6 req/min` por IP (`@Throttle`) para proteger el pool ante picos concurrentes.

* **Resiliencia de Pool y Soporte Supabase Pooler (`src/prisma/db.ts`):** Límite estricto de **5 conexiones simultáneas** y *timeouts* cortos (`connection_limit=5`, `pool_timeout=5`, `connect_timeout=5`), optimizado para el **Transaction Pooler de Supabase (puerto `6543`)** en producción.
* **Caché de Sensor Seed y `@Cron` Inteligente (`AppService` · `NotificationsService`):** Caché en memoria de **15 segundos** en `GET /api/swagger-ux` (reduciendo >95% las lecturas repetitivas), filtrado directo de `lastSeenAt` en SQL para `GET /api/users/online` y salida temprana en `0 ms` para el `@Cron` cuando no hay comunicados programados activos.
* **Optimización de Memoria RAM para Render (512 MB):** Ajuste de heap V8 (`--max-old-space-size=380` en `start:prod`), eliminación de `@nestjs/observe` (~30–40 MB menos de RAM base), poda automática de caché en `LastSeenInterceptor` y soporte opcional `ENABLE_SWAGGER=false`.

## Novedades de la versión v2.7.0

* **Monitoreo Inteligente Render + Supabase (`GET /api/health`):** Mantiene activo el contenedor en Render cada 10 minutos mientras ejecuta una consulta real a PostgreSQL (Supabase) cada **12 horas** mediante caché en memoria (`mode: 'live' | 'cached'`) y bloqueo de peticiones simultáneas (`inFlightCheck`).
* **Protección Anti-Abuso en Salud Pública (`@Throttle`):** Limita `GET /api/health` a **6 peticiones por minuto por IP** (`HTTP 429`), evitando saturación manual o automatizada sin bloquear los *pings* legítimos de UptimeRobot.
* **Auditoría Temporal en Respuesta Health:** Expone `mode`, `lastDatabaseCheck` y `nextDatabaseCheck` en formato ISO 8601 para auditar en vivo el estado de conexión con Supabase.

## Novedades de la versión v2.6.2

* **Correlativo Atómico en Comunicados (`NotificationsService`):** Elimina condiciones de carrera en la emisión simultánea de comunicados masivos mediante la secuencia atómica `autoincrement()` de PostgreSQL dentro de transacciones.
* **Optimización de Escrituras de Presencia (`JwtAuthGuard` + `LastSeenInterceptor`):** Suprime actualizaciones redundantes de `lastSeenAt` por cada petición HTTP, delegando el registro exclusivamente a `LastSeenInterceptor` con ventana *throttle* de 30 segundos.
* **Sincronización Integral de Esquema DBML, Guardias y Pruebas:** Alinea `docs/database/helpdesk-schema.dbml` con las 8 tablas de Prisma 8 (`refresh_tokens`, `system_configs`, `users.preferences`, `users.lastSeenAt`), elimina decoradores `@UseGuards` duplicados en controladores y actualiza la suite E2E con prefijo `/api`.


## Novedades de la versión v2.6.1

* **Persistencia UX Unificada en PostgreSQL (`users.preferences`):** Se elimina por completo el almacenamiento local en archivo (`data/swagger-sections.json`) y la caché duplicada en `localStorage`. Las preferencias visuales de Swagger UI (`showCurl`, `showRequestUrl`, `showServerResponse`, `showResponseBody`, `showResponseHeaders`, `showRequestDuration`, `showResponsesSpec`) viven exclusivamente en la columna JSONB `preferences` de la tabla `users`.
* **Endpoints `/api/swagger-ux/sections` 100% Autenticados:** Tanto `GET /api/swagger-ux/sections` como `PATCH /api/swagger-ux/sections` requieren autenticación Bearer JWT (`ADMIN`, `AGENTE` o `EMPLEADO`). Para visitantes sin sesión activa, Swagger UI conserva su comportamiento estándar sin ocultar bloques.
* **Sincronización Total con `PATCH /api/users/me`:** Actualizar el perfil personal o sus preferencias desde `PATCH /api/users/me` fusiona de forma segura las claves en `users.preferences` (ignorando metadatos internos como `preferencesUpdatedAt` sin provocar `400 Bad Request`) y actualiza la interfaz de Swagger UI al instante.
* **Control Global de Acceso y Mantenimiento (`system_configs`):** Interruptor persistido en PostgreSQL (`GET / PATCH /api/system/access-control`) que permite al `ADMIN` activar el modo mantenimiento o cerrar el auto-registro público desde la barra superior de Swagger UI (`🛡️ Control Acceso`), manteniendo siempre acceso total para administradores.

---

## Stack Tecnológico

* **Backend:** NestJS 12 (`@nestjs/common`, `@nestjs/core`, `@nestjs/jwt`, `@nestjs/schedule`, `@nestjs/throttler`)
* **Base de Datos y ORM:** PostgreSQL (Supabase) + Prisma ORM (`prisma-client`)
* **Documentación Interactiva:** Swagger UI (`@nestjs/swagger`) con script UX personalizado (`src/config/swagger-custom.ts`)
* **Validación y Seguridad:** `class-validator`, `class-transformer`, `bcrypt`, `helmet`, Rate Limiting global (60 req/min por IP)
* **Pruebas:** Vitest + Supertest (`pnpm test` y `pnpm run test:e2e`)

---

## Modelo de Datos y Diagrama Entidad-Relación (DER)

El diseño implementa **8 tablas normalizadas** (`users`, `refresh_tokens`, `categories`, `tickets`, `comments`, `ticket_histories`, `notifications`, `system_configs`) y **5 enums** de negocio con soporte para **UUID v4**, secuencia atómica (`ticket_number`), códigos humanos (`TCK-0001`), **Soft Delete** (`deletedAt`, `deletedById`, `isActive`), **Hard Delete** controlado por integridad referencial, tiempos de **SLA**, calificación **CSAT (1–5)**, preferencias persistentes por usuario (`users.preferences`), configuración global de mantenimiento/acceso (`system_configs`) y bitácora forense transaccional (`ticket_histories`).

> **Archivo fuente DBML:** `docs/database/helpdesk-schema.dbml`

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "gestiona sesiones (userId)"
    users ||--o{ tickets : "crea (creatorId)"
    users |o--o{ tickets : "atiende (assigneeId)"
    categories ||--o{ tickets : "clasifica (categoryId)"
    tickets ||--o{ comments : "contiene (ticketId)"
    users ||--o{ comments : "escribe (authorId)"
    tickets ||--o{ ticket_histories : "audita (ticketId)"
    users ||--o{ ticket_histories : "ejecuta (actorId)"
    users ||--o{ notifications : "recibe (userId)"
    tickets |o--o{ notifications : "origina (ticketId)"

    users {
        uuid id PK
        varchar name
        varchar ecorreo UK
        varchar phone
        varchar password
        Role role "ADMIN | AGENTE | EMPLEADO"
        boolean isActive
        int tokenVersion
        timestamp lastLoginAt
        timestamp lastSeenAt
        json preferences "Preferencias visuales v2.6"
        timestamp deletedAt
        uuid deletedById
        timestamp createdAt
        timestamp updatedAt
    }

    refresh_tokens {
        uuid id PK
        varchar tokenHash UK
        uuid userId FK
        varchar userAgent
        timestamp expiresAt
        timestamp revokedAt
        timestamp createdAt
    }

    categories {
        uuid id PK
        varchar name UK
        varchar slug UK
        varchar description
        varchar color
        boolean isActive
        timestamp deletedAt
        uuid deletedById
        timestamp createdAt
        timestamp updatedAt
    }

    tickets {
        uuid id PK
        int ticket_number UK "Autoincremental atomico"
        varchar code UK "TCK-0001"
        varchar title
        text description
        TicketStatus status "ABIERTO | EN_PROCESO | RESUELTO | CERRADO"
        TicketPriority priority "BAJA | MEDIA | ALTA | URGENTE"
        TicketChannel channel "WEB | WHATSAPP | FACEBOOK | TELEFONO | SMS | CORREO"
        varchar contactInfo
        uuid creatorId FK
        uuid assigneeId FK
        uuid categoryId FK
        timestamp firstResponseAt
        timestamp resolvedAt
        timestamp closedAt
        int rating "CSAT 1..5"
        text ratingComment
        timestamp ratedAt
        timestamp deletedAt
        uuid deletedById
        timestamp createdAt
        timestamp updatedAt
    }

    comments {
        uuid id PK
        text content
        boolean isInternal
        uuid ticketId FK
        uuid authorId FK
        timestamp deletedAt
        uuid deletedById
        timestamp createdAt
        timestamp updatedAt
    }

    ticket_histories {
        uuid id PK
        uuid ticketId FK
        uuid actorId FK
        varchar action
        varchar field
        varchar oldValue
        varchar newValue
        json metadata
        timestamp createdAt
    }

    notifications {
        uuid id PK
        uuid userId FK
        uuid ticketId FK
        NotificationType type
        varchar title
        text message
        boolean isRead
        timestamp createdAt
    }

    system_configs {
        varchar id PK "Singleton: global"
        boolean maintenanceMode "Cierre por mantenimiento/auditoria"
        boolean registrationClosed "Cierre de registro publico"
        text maintenanceMessage
        varchar updatedBy
        timestamp createdAt
        timestamp updatedAt
    }
```

### Modelo de Datos y Persistencia (8 Tablas en PostgreSQL · Prisma 8)

El esquema relacional está gestionado mediante contrato tipado (`src/prisma/contract.prisma`) e integrado sobre **PostgreSQL (Supabase)**:

1. **`users`:** Identidad, roles (`ADMIN`, `AGENTE`, `EMPLEADO`), estado activo, `tokenVersion` (revocación instantánea), marcas de presencia (`lastLoginAt`, `lastSeenAt`) y **`preferences` (`JSON`)** para persistir la configuración visual personal de cada usuario entre navegadores y dispositivos (editable vía `PATCH /api/users/me`).
2. **`refresh_tokens`:** Tokens de renovación rotativos almacenados mediante hash SHA-256 con expiración y revocación por sesión o global.
3. **`categories`:** Catálogo de áreas o categorías de atención (`TI`, `Redes`, `Accesos`, etc.).
4. **`tickets`:** Solicitudes e incidencias con número correlativo único (`ticket_number`), estado, prioridad, canal, tiempos de respuesta/resolución (`firstResponseAt`, `resolvedAt`, `closedAt`) y calificación de satisfacción (`rating`, `ratingComment`).
5. **`comments`:** Hilo de conversación cronológico por ticket con soporte para notas internas exclusivas de agentes/administradores (`isInternal`).
6. **`ticket_histories`:** Bitácora inmutable de auditoría de cambios de estado, prioridad, categoría y asignaciones.
7. **`notifications`:** Bandeja de alertas operativas por usuario y comunicados masivos con trazabilidad de lectura (`isRead`).
8. **`system_configs`:** Configuración global singleton (`id = 'global'`) que persiste en base de datos el **Modo Mantenimiento / Auditoría** (`maintenanceMode`), el **Cierre de Registro Público** (`registrationClosed`) y el mensaje informativo (`maintenanceMessage`), administrable en vivo desde Swagger UI (`PATCH /api/system/access-control`) sin restringir jamás al rol `ADMIN`.

---

## Instalación y Arranque Rápido

1. **Clonar el repositorio e instalar dependencias:**
   ```bash
   git clone https://github.com
   cd helpdesk-interno-api-v2
   pnpm install
   ```
2. **Configurar las variables de entorno:**
   Copia el archivo de ejemplo y ajusta tu `DATABASE_URL` de PostgreSQL (`>= 15`), `JWT_SECRET`, visibilidad granular de Swagger UI (`SWAGGER_SHOW_*`) y credenciales SMTP opcionales (Ethereal, Mailtrap, Resend o Gmail):
   ```bash
   cp .env.example .env
   ```
   > **Nota para Supabase Pooler en producción (puerto `6543`):** Agrega `?pgbouncer=true&connection_limit=5&pool_timeout=5&connect_timeout=5` dentro de las comillas de `DATABASE_URL` en Render para evitar saturación ante picos concurrentes (reserva el puerto `5432` para ejecutar `prisma db init` y `pnpm seed` en local).

3. **Emitir el contrato de Prisma 8, crear tablas y ejecutar el Seed:**
   ```bash
   pnpm prisma contract emit
   pnpm prisma db init
   pnpm seed
   ```

4. **Iniciar el servidor en modo desarrollo:**
   ```bash
   pnpm run start:dev
   ```
   * **API Base:** `http://localhost:3000/api`
   * **Swagger UI Interactivo (`UX v2.9.0`):** `http://localhost:3000/api/docs`
   * **Health Check (Monitoreo):** `http://localhost:3000/api/health` *(habilitado con `ENABLE_HEALTH_CHECK=true` en `.env` con ping real a Supabase cada 12h)*

### Monitoreo de Disponibilidad (`GET /api/health`)

El servidor expone un endpoint público (`@Public()`) protegido con límite de tasa (`6 req/min` por IP) diseñado para servicios de monitoreo externo (como **UptimeRobot** cada **5 minutos**) que mantiene activo el contenedor en *cloud* (Render) y consulta la base de datos en **Supabase** cada **12 horas** mediante una lectura mínima (`SELECT id FROM categories LIMIT 1`):

* **Activación:** Requiere `ENABLE_HEALTH_CHECK=true` en el entorno (devuelve `404 Not Found` si está deshabilitado, `429 Too Many Requests` si excede 6 req/min por IP, o `503 Service Unavailable` si PostgreSQL no responde).
* **Respuesta (`200 OK`):**
  ```json
  {
    "status": "ok",
    "service": "HelpDesk_v2",
    "database": "connected",
    "mode": "live",
    "lastDatabaseCheck": "2027-01-01T19:00:00.000Z",
    "nextDatabaseCheck": "2027-01-02T07:00:00.000Z",
    "memoryMb": 148,
    "memoryLimitMb": 512,
    "uptime": 25,
    "timestamp": "2027-01-01T19:00:00.000Z"
  }
  ```

---

## Credenciales de Prueba (Seed)

El script `src/prisma/seed.ts` limpia y reinicia las secuencias (`RESTART IDENTITY`), poblando **8 usuarios** (incluyendo 1 con Soft Delete), **8 categorías** (6 técnicas con tickets + `Telefonía IP` con `0` tickets + `Comunicación Interna` para coordinaciones y comunicados masivos) y **45 tickets** variados (`TCK-0001` a `TCK-0045`).

* **Contraseña común:** `Password123!`
* **Campo de inicio de sesión:** `ecorreo`

| Rol | Correo (`ecorreo`) | Nombre | Estado |
| :--- | :--- | :--- | :--- |
| **`ADMIN`** | `admin@helpdesk.local` | Roberto Admin | Activo |
| **`AGENTE`** | `agente.sofia@helpdesk.local` | Sofía Vargas | Activo |
| **`AGENTE`** | `agente.mateo@helpdesk.local` | Mateo Rojas | Activo |
| **`EMPLEADO`** | `empleado.ana@helpdesk.local` | Ana Torres | Activo |
| **`EMPLEADO`** | `empleado.luis@helpdesk.local` | Luis Mendoza | Activo |
| **`EMPLEADO`** | `empleado.carla@helpdesk.local` | Carla Paredes | Activo |
| **`EMPLEADO`** | `empleado.diego@helpdesk.local` | Diego Quispe | Activo |
| `EMPLEADO` | `baja@helpdesk.local` | Ex Colaborador (Baja) | Soft Deleted (`isActive: false`) |

---

## Autenticación, Rotación de Tokens y Administración de Cuentas

* **Registro público (`POST /api/auth/register`):** Crea cuentas con rol `EMPLEADO` (`name`, `ecorreo`, `password` mínimo 8 caracteres y `phone` opcional) y rechaza cualquier intento de enviar `role`. Si el administrador cierra el registro por mantenimiento (`registrationClosed: true`), responde `503 Service Unavailable`.
* **Inicio de sesión y renovación silenciosa (`POST /api/auth/login` · `POST /api/auth/refresh` · `GET /api/auth/session-policy`):** Emite `access_token` de vida corta (`15m`) y `refresh_token` rotativo almacenado con hash SHA-256 en PostgreSQL, aplicando tiempos máximos de inactividad configurables por rol desde `.env` (`ADMIN`: 7 min, `AGENTE`: 15 min, `EMPLEADO`: 10 min). Limpia automáticamente sesiones caducadas o revocadas ante respuestas `401`.
* **Cierre de sesión inmediato (`POST /api/auth/logout` · `POST /api/auth/logout-all`):** Revoca los tokens activos y limpia `lastSeenAt = null` de forma atómica para que el usuario desaparezca al instante de `GET /api/users/online`.
* **Autogestión de datos y preferencias persistentes (`PATCH /api/users/me` · `GET /api/auth/profile`):** Permite a cualquier usuario autenticado actualizar su `name`, `ecorreo`, `phone`, `password` (incrementando `tokenVersion`) y sus **`preferences` visuales en PostgreSQL** (sincronizadas entre navegadores/dispositivos con marca temporal `preferencesUpdatedAt`). En Swagger UI el formulario se autocompleta automáticamente con los datos actuales de la sesión.
* **Administración de cuentas, roles y control de acceso (`ADMIN`):**
  * `POST /api/users`: Creación de cuentas internas (`ADMIN` o `AGENTE`).
  * `PATCH /api/users/:id`: Edición de datos personales, rol o estado activo de un `AGENTE` o `EMPLEADO` (bloqueado sobre otros `ADMIN`).
  * `PATCH /api/users/:id/role`: Cambio directo de rol con invalidación de sesiones previas (`tokenVersion`).
  * `GET /api/users`: Listado de usuarios con filtros opcionales `?role=` e `?includeInactive=true`.
  * `GET /api/users/online`: Monitoreo ejecutivo en tiempo real del personal conectado (actividad registrada mediante `LastSeenInterceptor`).
  * `GET/PATCH /api/system/access-control` (`🛡️ Control Acceso`): Interruptor global persistido en PostgreSQL (con caché de 10 segundos e invalidación inmediata) que permite cerrar accesos por mantenimiento/auditoría (`AGENTE` y `EMPLEADO` bloqueados con `503`) y/o cerrar el registro de nuevos usuarios, manteniendo siempre libre al `ADMIN`.

---

## Reglas de Negocio, Roles y Ciclo de Vida

### Matriz de Permisos por Rol (`Role`)

| Recurso / Acción | `EMPLEADO` | `AGENTE` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| **Perfil, Preferencias y Cuentas** (`GET /auth/profile`, `PATCH /users/me`, `POST/PATCH /users`) | Consultar su perfil y editar sus propios datos y `preferences` en BD (`PATCH /users/me`) | Listar usuarios activos, consultar su perfil y editar sus propios datos y `preferences` | Listar usuarios, crear cuentas internas, editar subordinados (`AGENTE`/`EMPLEADO`), monitorear en línea (`GET /users/online`) y controlar mantenimiento (`PATCH /system/access-control`) |
| **Catálogo de Categorías** (`GET /categories`) | Lectura (activas) | Lectura (activas) | CRUD completo + Soft Delete |
| **Crear Ticket** (`POST /tasks`) | Sí (`creatorId` = JWT) | Sí | Sí |
| **Listar / Ver Tickets** (`GET /tasks`, `GET /tasks/:id`) | Solo tickets propios | Todos los tickets (paginación Prisma) | Todos los tickets (paginación Prisma) |
| **Asignar Agente** (`PATCH /tasks/:id/assign`) | No | Solo autoasignarse tickets sin asignar | Asignar o reasignar a cualquier `AGENTE` activo |
| **Cambiar Estado** (`PATCH /tasks/:id/status`) | Confirmar `CERRADO` o reabrir desde `RESUELTO` | Solo tickets asignados a él (`EN_PROCESO` -> `RESUELTO`) | Todas las transiciones válidas |
| **Comentarios y Respuestas Rápidas** (`POST/GET /tasks/:id/comments`, `GET /tasks/:id/quick-replies`) | Solo en tickets propios (públicos) | Todos + notas internas (`isInternal`) + plantillas rápidas (`INTERNAL_COORDINATION`) | Todos + notas internas (`isInternal`) + plantillas rápidas (`INTERNAL_COORDINATION`) |
| **Notificaciones, Comunicados y Auditoría (`v2.5.0`)** (`GET /notifications`, `POST /send`, `POST/PATCH /broadcast`, `GET /notifications/internal-audit`) | Consultar notificaciones y confirmar lectura con **`✅ Enterado`** | Enviar avisos directos/masivos, editar/reiniciar, cerrar con acta y ver métricas Emisor/Receptor | Todo lo anterior + **Auditoría direccional por grupos (`ADMIN ➔ AGENTE`, `ADMIN ➔ EMPLEADO`, `AGENTE ➔ EMPLEADO`) con correctivos en pantalla y descarga PDF** + configuración de cajas Swagger |
| **Calificación CSAT** (`PATCH /tasks/:id/rate`) | Solo en tickets propios (`RESUELTO`/`CERRADO`) | No | No |
| **Métricas y Exportación CSV** (`GET /tasks/metrics`, `GET /api/tasks/metrics/productivity/export`) | No | Consulta de métricas separadas, **Dashboard KPI en vivo** y exportación CSV | Consulta de métricas separadas, **Dashboard KPI en vivo** y exportación CSV |

### Máquina de Estados del Ticket (`TicketStatus`)

```text
ABIERTO ──► EN_PROCESO ──► RESUELTO ──► CERRADO (Estado final, no reabrible)
                ▲             │
                └─────────────┘ (Reapertura controlada si persiste la incidencia)
```

### Flujograma del Negocio de Atención y Ciclo de Vida (`TicketStatus`)

```mermaid
flowchart TD
    A([Inicio: Incidencia o Coordinación Interna<br/>WEB / WhatsApp / Teléfono / Correo]) --> B[POST /api/tasks<br/>Transacción atómica: Ticket + TicketHistory<br/>Código correlativo TCK-XXXX]
    B --> C[Bandeja de Soporte<br/>GET /api/tasks?status=ABIERTO]
    C --> D{¿Asignación de Agente?<br/>PATCH /api/tasks/:id/assign}
    D -->|Transacción atómica + Notificación| E[Estado: EN_PROCESO<br/>Aviso al Agente]
    E --> F[Gestión y Diagnóstico<br/>POST /api/tasks/:id/comments]
    F --> G{¿Tipo de comentario?}
    G -->|isInternal: true| H[Nota técnica interna<br/>Solo visible ADMIN / AGENTE]
    G -->|isInternal: false| I[Respuesta al Empleado<br/>Registra firstResponseAt SLA<br/>Notificación al Empleado]
    H --> F
    I --> J{¿Incidencia solucionada?<br/>PATCH /api/tasks/:id/status}
    J -->|No| F
    J -->|Sí: RESUELTO| K[Estado: RESUELTO<br/>Registra resolvedAt SLA<br/>Notificación al Empleado]
    K --> L{Validación del Empleado<br/>PATCH /api/tasks/:id/status}
    L -->|Falla persiste: Reabrir| E
    L -->|Confirma solución: CERRADO| M[Estado: CERRADO<br/>Registra closedAt · Inmutable]
    M --> N[Encuesta CSAT 1-5 estrellas<br/>PATCH /api/tasks/:id/rate]
    N --> O([Fin: Alimenta Métricas Separadas<br/>y Reporte CSV de Productividad])
```

---

## Canal de Notificaciones, Seguridad HTTP y Swagger UX (`v2.7.0`)

* **Hardening HTTP y Control de Caché (`v2.5.0` · `src/main.ts`):** Configuración de `trust proxy = 1` para entornos *cloud* (Render), deshabilitación de `X-Powered-By`, validación estricta del encabezado `Host` contra lista blanca en producción (`RENDER_EXTERNAL_HOSTNAME`), CORS restringido sin fallback abierto `*` y cabeceras `Cache-Control: no-store, no-cache, must-revalidate, private` para prevenir *Cache Key Injection* y *Host Header Poisoning*.
* **Control de Acceso y Modo Mantenimiento en Vivo (`v2.6.0` · `GET/PATCH /api/system/access-control`):** Modal emergente exclusivo para `ADMIN` (**`🛡️ Control Acceso`**) respaldado por la tabla `system_configs` en PostgreSQL y caché en memoria de 10 segundos. Permite cerrar accesos por mantenimiento/auditoría para `AGENTE` y `EMPLEADO` (bloqueando login, refresh y sesiones activas con `503`) y/o cerrar el auto-registro público (`POST /api/auth/register`), mostrando un banner rojo informativo mientras el `ADMIN` conserva acceso total para revertirlo en cualquier momento.
* **Preferencias Visuales Portables en PostgreSQL (`v2.6.0` · `PATCH /api/users/me`):** Sincroniza automáticamente la visibilidad granular de cajas de Swagger UI (`showCurl`, `showRequestUrl`, `showServerResponse`, etc.) con el campo `users.preferences` en PostgreSQL, conservando la configuración del usuario en cualquier navegador o dispositivo.
* **Integración Continua con GitHub Actions (`v2.5.0` · `.github/workflows/ci.yml`):** Pipeline automatizado en `push` y `pull_request` hacia `main` que ejecuta `pnpm install --frozen-lockfile`, `pnpm run lint`, `pnpm run build`, `pnpm test` y `pnpm run test:e2e` sobre Node.js 24 y `pnpm`.
* **Sensor de Integridad del Seed en Vivo (`v2.5.0` · `GET /api/swagger-ux`):** Renderiza junto a `Credenciales Seed (45 tickets...)` una insignia dinámica (`✓ Seed base intacto` vs. `⚠️ BD con cambios`) detectando altas, bajas o ediciones posteriores al `seed.ts` para proteger demostraciones y manuales en vivo.
* **Auditoría Direccional de Comunicación y Exportación PDF (`v2.5.0` · `GET /api/notifications/internal-audit`):** Panel exclusivo para `ADMIN` dentro del Centro de Comunicados que evalúa la efectividad de lectura por canal (`ADMIN ➔ AGENTE`, `ADMIN ➔ EMPLEADO`, `AGENTE ➔ EMPLEADO`), identifica usuarios con rezago de confirmación, propone acciones correctivas automáticas y genera un **informe ejecutivo descargable en PDF**.
* **Bandeja Persistente + Transporte SMTP Dinámico (`NotificationsService`):** Guarda cada evento en PostgreSQL y envía correos HTML sanitizados compatible con **Ethereal Email**, **Mailtrap**, **Resend** o **Gmail App Password** mediante `.env`. Incluye protección automática contra rebotes omitiendo envíos externos hacia dominios ficticios `*.local` cuando se usa SMTP real.
* **Centro de Comunicados Masivos Arrastrable, Plazo Límite y Actas Automáticas (`POST/PATCH /api/notifications/broadcast`):**
  * Modal flotante libremente arrastrable desde su barra superior (siempre centrado al volver a invocarse) que permite a `ADMIN` y `AGENTE` difundir avisos generales (`ALL`, `AGENTE`, `EMPLEADO`) con plazo límite opcional (`expiresInMinutes`), creando un **ticket antecedente** único en `Comunicación Interna`.
  * Cada destinatario confirma lectura en 1 clic desde su bandeja flotante (**`✅ Enterado`**), dejando constancia nominativa y horaria (`America/Lima`) en los comentarios del ticket.
  * Soporta edición con fe de erratas y reinicio de confirmación (`isRead = false`), además de **cierre manual o automático cada minuto (`@Cron`)** con generación de **Acta Final Automática** y porcentaje de lectura.
* **Analítica Emisor / Receptor (`GET /api/notifications/broadcast/metrics`):** Mide cuántos comunicados emitió cada `ADMIN`/`AGENTE` (manuales vs. automáticos) y el porcentaje de cumplimiento de lectura por receptor.
* **Dashboard KPI Visual en Vivo (`📊 Resumen en Vivo`):** Despliega 4 tarjetas ejecutivas (Total de tickets, SLA promedio, CSAT y Tickets calificados) y barras de progreso por Estado, Prioridad y Categoría (respetando el color hexadecimal de BD) con auto-refresco cada 30 segundos.
* **Modo Enfoque Automático con Auto-Filtrado (`v2.4.1`):** Al desplegar cualquier endpoint en Swagger UI, filtra automáticamente la ruta en el buscador superior, oculta el resto de rutas y categorías y muestra un banner superior (**`🎯 Modo Enfoque activo`**) con retorno rápido (`Esc`, `Limpiar` o **`↩️ Ver todos mis endpoints`**) al cerrarlo.
* **Control Granular y Persistente de Cajas Swagger (`GET/PATCH /api/swagger-ux/sections`):** Endpoints 100% autenticados (`ADMIN`, `AGENTE` o `EMPLEADO`) que permiten configurar en vivo qué bloques mostrar (`showCurl`, `showRequestUrl`, `showServerResponse`, `showResponseBody`, `showResponseHeaders`, `showRequestDuration` y `showResponsesSpec`) sin afectar la visualización de `Response body`, persistiendo cada cambio directamente en PostgreSQL (`users.preferences`) e indicando visualmente el envío con el botón **`✓ Ejecutado`** hasta editar algún campo o pulsar **Clear**.

---

## Estructura de Respuesta de Métricas (`GET /api/tasks/metrics` - US-17)

Las métricas separan automáticamente los indicadores puros de **Soporte Técnico (`technicalSupport`)** frente a las gestiones de **Comunicación Interna (`internalCoordination`)**:

```json
{
  "totalTickets": 46,
  "byStatus": {
    "ABIERTO": 10,
    "EN_PROCESO": 12,
    "RESUELTO": 11,
    "CERRADO": 13
  },
  "byPriority": {
    "BAJA": 8,
    "MEDIA": 14,
    "ALTA": 14,
    "URGENTE": 10
  },
  "byCategory": [
    {
      "categoryId": "uuid",
      "name": "Comunicación Interna",
      "slug": "comunicacion-interna",
      "color": "#6366F1",
      "count": 1
    }
  ],
  "avgResolutionHours": 1.05,
  "averageRating": 4.77,
  "ratedTicketsCount": 13,
  "technicalSupport": {
    "totalTickets": 45,
    "pendingTickets": 22,
    "completedTickets": 23,
    "avgResolutionHours": 1.05,
    "averageRating": 4.77,
    "ratedTicketsCount": 13
  },
  "internalCoordination": {
    "categorySlug": "comunicacion-interna",
    "configured": true,
    "totalTickets": 1,
    "pendingTickets": 0,
    "completedTickets": 1,
    "avgTurnaroundHours": 0.08
  }
}
```

---

## Endpoints Principales


### Sistema y Configuración UX (`AppController`)

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/api` | Público | Verifica estado operativo (`Help Desk Interno API v2.9.0 operativa`) |
| `GET` | `/api/health` | Público | Health check (6 req/min por IP) con consulta real a Supabase cada 12h (`mode: live \| cached`) |
| `GET` | `/api/system/access-control` | Público | Consulta el estado de `maintenanceMode` y `registrationClosed` en `system_configs` |
| `PATCH` | `/api/system/access-control` | `ADMIN` | Activa/desactiva modo mantenimiento o cierre de registro en PostgreSQL |
| `GET` | `/api/swagger-ux` | Público | Consulta si las mejoras visuales UX de Swagger están activas e integridad del Seed |
| `PATCH` | `/api/swagger-ux` | `ADMIN` | Enciende o apaga las mejoras UX de Swagger UI en tiempo real |
| `GET` | `/api/swagger-ux/sections` | Autenticado | Lee las preferencias de secciones Swagger desde `users.preferences` del usuario conectado |
| `PATCH` | `/api/swagger-ux/sections` | Autenticado | Guarda preferencias individuales de secciones Swagger en `users.preferences` del usuario conectado |

### Autenticación y Perfil (`AuthController` / `UsersController`)

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Público | Inicia sesión y devuelve `access_token`, `refresh_token` e `idleTimeoutMinutes` por rol |
| `POST` | `/api/auth/refresh` | Público | Renueva tokens de sesión si el usuario mantiene actividad reciente |
| `POST` | `/api/auth/logout` | Público | Revoca el `refresh_token` activo en PostgreSQL |
| `POST` | `/api/auth/register` | Público | Registro de nuevos empleados (sujeto a `registrationClosed` en `system_configs`) |
| `GET` | `/api/auth/profile` | Autenticado | Devuelve datos y `preferences` actuales del usuario autenticado |
| `PATCH` | `/api/users/me` | Autenticado | Actualiza datos personales (`name`, `ecorreo`, `phone`, `password`) y `preferences` UX en PostgreSQL |
| `GET` | `/api/users/online` | `ADMIN` | Lista usuarios activos en los últimos `N` minutos |

### Tickets, Métricas, Categorías y Notificaciones

| Módulo | Endpoints clave |
| :--- | :--- |
| **Tickets** | `POST /api/tasks`, `GET /api/tasks`, `GET /api/tasks/metrics`, `GET /api/tasks/metrics/productivity/export`, `PATCH /api/tasks/:id/assign`, `PATCH /api/tasks/:id/status`, `PATCH /api/tasks/:id/rate` |
| **Categorías** | `GET /api/categories`, `POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id` |
| **Notificaciones** | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, `POST /api/notifications/broadcast`, `PATCH /api/notifications/broadcast/:id`, `PATCH /api/notifications/broadcast/:id/close`, `GET /api/notifications/broadcast/metrics`, `GET /api/notifications/internal-audit` |

---

## Persistencia de Preferencias UX en PostgreSQL (`users.preferences`)

Cada usuario autenticado (`ADMIN`, `AGENTE` o `EMPLEADO`) posee su propio objeto JSONB en `users.preferences` con los siguientes valores por defecto (configurables inicialmente vía `.env`):

```json
{
  "showCurl": true,
  "showRequestUrl": true,
  "showServerResponse": true,
  "showResponseBody": true,
  "showResponseHeaders": true,
  "showRequestDuration": true,
  "showResponsesSpec": true
}
```

* Al iniciar sesión en Swagger UI (`/api/docs`), el cliente consulta `GET /api/swagger-ux/sections` con el token Bearer activo y aplica las reglas CSS correspondientes.
* Al modificar preferencias mediante `PATCH /api/swagger-ux/sections` o `PATCH /api/users/me`, los cambios se persisten en PostgreSQL y se reflejan de inmediato en Swagger UI.
* Si no hay sesión iniciada, Swagger UI no aplica filtros de ocultamiento sobre las secciones de respuesta.

---

## Scripts de Desarrollo y Pruebas

```bash
# Pruebas unitarias (Vitest)
pnpm test

# Pruebas End-to-End (Supertest)
pnpm run test:e2e

# Compilación de producción
pnpm run build
```

---

## 👨‍💻 Autor

Desarrollado por **JCerdanv** — Help Desk Interno API v2.9.0 — Backend
