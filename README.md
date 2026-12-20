# Help Desk Interno API v2.0 — Backend

API REST escalable desarrollada con **NestJS 12**, **Prisma ORM 8** y **PostgreSQL** para la gestión integral de incidencias internas (tickets), soporte omnicanal, trazabilidad de auditoría, métricas de rendimiento, monitoreo de personal en línea y notificaciones operativas en tiempo real.

---

## Stack Tecnológico

* **Runtime & Framework:** Node.js 24 · NestJS 12 · TypeScript
* **Base de Datos & ORM:** PostgreSQL 15+ (compatible con Supabase Pooler) · Prisma ORM 8 (`@prisma/orm-postgres`)
* **Seguridad & Validación:** JWT (`@nestjs/jwt`) · `bcryptjs` · `class-validator`
* **Observabilidad & Docs:** Swagger OpenAPI (`/api/docs`) con bóveda multi-sesión JWT, filtro dinámico por rol y pastillas flotantes arrastrables
* **Calidad Global:** `ValidationPipe`, `AllExceptionsFilter` (respuestas de error uniformes), `SanitizeResponseInterceptor` (exclusión automática de `password` y `tokenVersion`) y `LastSeenInterceptor` (rastreo de actividad en línea)

---

## Modelo de Datos y Diagrama Entidad-Relación (DER)

El diseño implementa **6 tablas normalizadas** y **5 enums** de negocio con soporte para **UUID v4**, secuencia atómica (`ticket_number`), códigos humanos (`TCK-0001`), **Soft Delete** (`deletedAt`, `deletedById`, `isActive`), **Hard Delete** controlado por integridad referencial, tiempos de **SLA**, calificación **CSAT (1–5)** y bitácora forense (`ticket_histories`).

> **Archivo fuente DBML:** `docs/database/helpdesk-schema.dbml`

```mermaid
erDiagram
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
        timestamp deletedAt
        uuid deletedById
        timestamp createdAt
        timestamp updatedAt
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
```

---

## Instalación y Arranque Rápido

1. **Clonar el repositorio e instalar dependencias:**
   ```bash
   git clone https://github.com
   cd helpdesk-interno-api-v2
   pnpm install
   ```

2. **Configurar las variables de entorno:**
   Copia el archivo de ejemplo y ajusta tu `DATABASE_URL` de PostgreSQL (`>= 15`) y tu `JWT_SECRET`:
   ```bash
   cp .env.example .env
   ```
   > **Nota para Supabase:** Si conectas a una base de datos en Supabase (Session Pooler puerto `5432`), agrega `?sslmode=no-verify` al final de `DATABASE_URL`.

3. **Emitir el contrato de Prisma 8, crear tablas y ejecutar el Seed:**
   ```bash
   pnpm prisma contract emit
   pnpm prisma db init
   pnpm tsx src/prisma/seed.ts
   ```

4. **Iniciar el servidor en modo desarrollo:**
   ```bash
   pnpm run start:dev
   ```
   * **API Base:** `http://localhost:3000/api`
   * **Swagger UI Interactivo:** `http://localhost:3000/api/docs`
   * **Health Check (Monitoreo):** `http://localhost:3000/api/health` *(habilitado con `ENABLE_HEALTH_CHECK=true` en `.env` para monitoreo continuo sin consultas a PostgreSQL)*

### Monitoreo de Disponibilidad (`GET /api/health`)

El servidor expone un endpoint público y ligero (`@Public()`) diseñado para servicios de monitoreo externo (como **UptimeRobot**) que mantiene activo el contenedor en entornos *cloud* sin consumir conexiones de base de datos:

* **Activación:** Requiere `ENABLE_HEALTH_CHECK=true` en el entorno (devuelve `404 Not Found` si está deshabilitado).
* **Respuesta (`200 OK`):**
  ```json
  {
    "status": "ok",
    "service": "HelpDesk_v2",
    "uptime": 25,
    "timestamp": "2026-12-20T11:29:40.199Z"
  }
  ```

---

## Credenciales de Prueba (Seed)

El script `src/prisma/seed.ts` limpia y reinicia las secuencias (`RESTART IDENTITY`), poblando **8 usuarios** (incluyendo 1 con Soft Delete), **7 categorías** (incluyendo `Telefonía IP` con `0` tickets) y **45 tickets** variados (`TCK-0001` a `TCK-0045`).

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

## Registro, Autogestión de Perfil y Administración de Cuentas

* **Registro público (`POST /api/auth/register`):** Crea cuentas con rol `EMPLEADO` (`name`, `ecorreo`, `password` mínimo 8 caracteres y `phone` opcional) y rechaza cualquier intento de enviar `role`.
* **Inicio de sesión y perfil (`POST /api/auth/login` · `GET /api/auth/profile`):** Devuelve el JWT de acceso (`access_token`) y consulta los datos completos del usuario autenticado (`phone`, `lastLoginAt`, `lastSeenAt`).
* **Autogestión de datos personales (`PATCH /api/users/me`):** Permite a cualquier usuario autenticado (`ADMIN`, `AGENTE`, `EMPLEADO`) actualizar su `name`, `ecorreo`, `phone` o `password` sin modificar su rol ni estado activo. En Swagger UI el formulario se autocompleta automáticamente con los datos actuales de la sesión.
* **Administración de cuentas y roles (`ADMIN`):**
  * `POST /api/users`: Creación de cuentas internas (`ADMIN` o `AGENTE`).
  * `PATCH /api/users/:id`: Edición de datos personales, rol o estado activo de un `AGENTE` o `EMPLEADO` (bloqueado sobre otros `ADMIN`).
  * `PATCH /api/users/:id/role`: Cambio directo de rol con invalidación de sesiones previas (`tokenVersion`).
  * `GET /api/users`: Listado de usuarios con filtros opcionales `?role=` e `?includeInactive=true`.
  * `GET /api/users/online`: Monitoreo ejecutivo en tiempo real del personal conectado (actividad registrada mediante `LastSeenInterceptor`).

---

## Reglas de Negocio, Roles y Ciclo de Vida

### Matriz de Permisos por Rol (`Role`)

| Recurso / Acción | `EMPLEADO` | `AGENTE` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| **Perfil y Cuentas** (`GET /auth/profile`, `PATCH /users/me`, `POST/PATCH /users`) | Consultar su perfil y editar sus propios datos (`PATCH /users/me`) | Listar usuarios activos, consultar su perfil y editar sus propios datos | Listar usuarios, crear cuentas internas, editar subordinados (`AGENTE`/`EMPLEADO`) y monitorear en línea (`GET /users/online`) |
| **Catálogo de Categorías** (`GET /categories`) | Lectura (activas) | Lectura (activas) | CRUD completo + Soft Delete |
| **Crear Ticket** (`POST /tasks`) | Sí (`creatorId` = JWT) | Sí | Sí |
| **Listar / Ver Tickets** (`GET /tasks`, `GET /tasks/:id`) | Solo tickets propios | Todos los tickets (paginación SQL) | Todos los tickets (paginación SQL) |
| **Asignar Agente** (`PATCH /tasks/:id/assign`) | No | Solo autoasignarse tickets sin asignar | Asignar o reasignar a cualquier `AGENTE` activo |
| **Cambiar Estado** (`PATCH /tasks/:id/status`) | Confirmar `CERRADO` o reabrir desde `RESUELTO` | Solo tickets asignados a él (`EN_PROCESO` -> `RESUELTO`) | Todas las transiciones válidas |
| **Comentarios** (`POST/GET /tasks/:id/comments`) | Solo en tickets propios (públicos) | Todos + notas internas (`isInternal`) | Todos + notas internas (`isInternal`) |
| **Alertas y Recordatorios** (`GET /notifications`, `POST /notifications/send`) | Consultar y marcar sus notificaciones | Consultar notificaciones y enviar recordatorios directos | Consultar notificaciones y enviar recordatorios ejecutivos directos |
| **Calificación CSAT** (`PATCH /tasks/:id/rate`) | Solo en tickets propios (`RESUELTO`/`CERRADO`) | No | No |
| **Métricas y Exportación CSV** (`GET /tasks/metrics`) | No | Consulta de métricas y exportación CSV | Consulta de métricas y exportación CSV |

### Máquina de Estados del Ticket (`TicketStatus`)

```text
ABIERTO ──► EN_PROCESO ──► RESUELTO ──► CERRADO (Estado final, no reabrible)
                ▲             │
                └─────────────┘ (Reapertura controlada si persiste la incidencia)
```

### Flujograma del Negocio de Atención y Ciclo de Vida (`TicketStatus`)

```mermaid
flowchart TD
    A([Inicio: Incidencia reportada<br/>WEB / WhatsApp / Teléfono / Correo]) --> B[POST /api/tasks<br/>Estado: ABIERTO · assigneeId: null<br/>Código correlativo TCK-XXXX]
    B --> C[Bandeja de Soporte<br/>GET /api/tasks?status=ABIERTO]
    C --> D{¿Asignación de Agente?<br/>PATCH /api/tasks/:id/assign}
    D -->|Validar rol AGENTE activo| E[Estado: EN_PROCESO<br/>Notificación al Agente]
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
    N --> O([Fin: Alimenta Métricas SQL<br/>y Reporte CSV de Productividad])
```

---

## Canal de Notificaciones, Recordatorios y Presencia en Tiempo Real (v2.0)

* **Bandeja Persistente en PostgreSQL + Correo Electrónico vía Nodemailer (SMTP):** Entrega asíncrona sin exigir sockets abiertos, complementada con consulta de pendientes (`GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`) y envío directo de recordatorios (`POST /api/notifications/send`).
* **Experiencia Ejecutiva y Operativa en Swagger UI (`swagger-custom.ts`):**
  * **Pastilla Ejecutiva (`ADMIN`):** Monitorea cada 60 segundos quién está conectado (`GET /api/users/online`), resalta ingresos/salidas del último minuto y permite copiar con un clic el UUID de cualquier agente o empleado activo (exceptuando al propio administrador) para rellenar formularios.
  * **Bandeja Operativa (`AGENTE` / `EMPLEADO`):** Lista en vivo los tickets pendientes priorizados (`URGENTE` primero) con botón de copiado rápido de UUID y visualización instantánea de alertas sin leer. Ambas pastillas son arrastrables libremente y conservan su ubicación en pantalla.

---

## Estructura de Respuesta de Métricas (`GET /api/tasks/metrics` - US-17)

La agrupación por estado, prioridad y categoría se resuelve directamente en PostgreSQL mediante consultas agregadas (`GROUP BY`). Las categorías sin tickets registrados aparecen con `count: 0` para preservar la consistencia visual en gráficos del frontend:

```json
{
  "totalTickets": 45,
  "byStatus": {
    "ABIERTO": 10,
    "EN_PROCESO": 12,
    "RESUELTO": 10,
    "CERRADO": 13
  },
  "byPriority": {
    "BAJA": 8,
    "MEDIA": 14,
    "ALTA": 14,
    "URGENTE": 9
  },
  "byCategory": [
    {
      "categoryId": "uuid",
      "name": "Telefonía IP",
      "slug": "telefonia-ip",
      "color": "#64748B",
      "count": 0
    }
  ],
  "avgResolutionHours": 1.05,
  "averageRating": 4.77,
  "ratedTicketsCount": 13
}
```

---

## Flujo de Trabajo Git

1. Crear rama desde `main` por funcionalidad: `feat/nombre-modulo` o `fix/descripcion`.
2. Mantener commits atómicos siguiendo Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).
3. Abrir **Pull Request** hacia `main` verificando compilación limpia (`pnpm run build` / `0 errors`) antes del merge.


---

## 👨‍💻 Autor

Desarrollado por **JCerdanv** — Help Desk Interno API v2.0 — Backend

