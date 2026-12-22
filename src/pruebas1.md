# Guion de Prueba Rápida: Comunicación Interna y Métricas Separadas

Este guion permite validar en menos de 3 minutos el flujo completo de **Comunicación Interna**, notificaciones en tiempo real, plantillas rápidas, métricas separadas (`technicalSupport` vs `internalCoordination`) y desconexión instantánea (`lastSeenAt: null`) utilizando 3 navegadores independientes.

---

## Preparación: Iniciar sesión en 3 navegadores

Abre **`http://localhost:3000/api/docs`** en tres exploradores distintos e inicia sesión usando **`POST /api/auth/login`**:

* **Navegador 1 (Opera) → `ADMIN`:** `admin@helpdesk.local` / `Password123!`
* **Navegador 2 (Firefox) → `AGENTE`:** `agente.sofia@helpdesk.local` / `Password123!`
* **Navegador 3 (Edge / Brave) → `EMPLEADO`:** `empleado.ana@helpdesk.local` / `Password123!`

> **Verificación inicial:** En **Opera (`ADMIN`)**, haz clic sobre la pastilla flotante **`🟢 Personal en línea`** (abajo a la derecha) y confirma que aparecen Sofía y Ana conectadas.

---

## Paso 1 · Obtener el UUID de `Comunicación Interna` (Opera · `ADMIN`)

1. Abre y ejecuta **`GET /api/categories`**.
2. Busca el elemento con `"slug": "comunicacion-interna"`.
3. Copia el valor de su campo **`id`** (UUID).

---

## Paso 2 · Crear un aviso de Coordinación Interna (Edge/Brave · `EMPLEADO` Ana)

1. Abre **`POST /api/tasks`** y haz clic en **"Try it out"**.
2. Pega el UUID copiado y envía el siguiente cuerpo JSON:

```json
{
  "title": "Coordinación de ventana de mantenimiento área contable",
  "description": "Solicito coordinar horario disponible hoy para actualizar el sistema ERP sin interrumpir cierre.",
  "priority": "URGENTE",
  "channel": "WEB",
  "categoryId": "PEGA_AQUI_EL_UUID_DE_COMUNICACION_INTERNA"
}

sugerido ba0ee0cb-3681-4085-ae29-4c666eed73af en prueba anterior
```

3. Verifica en la barra superior de Edge/Brave que aparece el botón **`Ticket activo: TCK-0046 · <UUID>`**. Haz clic sobre él para copiar el UUID del ticket.

---

## Paso 3 · Asignar el ticket al Agente (Opera · `ADMIN` Roberto)

1. Abre **`PATCH /api/tasks/{id}/assign`** y pega el UUID de **`TCK-0046`** en el parámetro `id`.
2. En el selector visual **`👤 Asignar rápido a:`**, selecciona **Sofía Vargas (`agente.sofia@helpdesk.local`)** y ejecuta.
3. **Resultado esperado:**
   * En **Firefox (`AGENTE` Sofía)**, en menos de 30 segundos aparecerá **`TCK-0046`** en primer lugar de su **Bandeja Operativa** (prioridad `URGENTE`) junto con la alerta **`🔔 1 nuevas`**.

---

## Paso 4 · Responder con plantilla rápida y resolver (Firefox · `AGENTE` Sofía)

1. En **Firefox (`AGENTE` Sofía)**, haz clic en el botón **`📋 TCK-0046`** dentro de su Bandeja Operativa (copia el UUID y rellena automáticamente el campo `id` en endpoints abiertos).
2. Ejecuta **`GET /api/tasks/{id}/quick-replies`** y verifica:
   * Aparece `"category": "Comunicación Interna"`.
   * Se incluye la plantilla **`INTERNAL_COORDINATION`**.
3. Copia el `copyText` de `INTERNAL_COORDINATION` y envíalo en **`POST /api/tasks/{id}/comments`**:

```json
{
  "content": "Hola Jesus Admin, respecto a la coordinación interna TCK-0046 (\"Coordinación de ventana de mantenimiento área contable\"), confirmamos recepción y priorización con el equipo. Te mantenemos al tanto por este hilo.",
  "isInternal": false
}
```

4. Marca el caso como resuelto en **`PATCH /api/tasks/{id}/status`**:

```json
{
  "status": "RESUELTO"
}
```

---

## Paso 5 · Confirmar métricas separadas (Opera · `ADMIN` Roberto)

1. En **Opera (`ADMIN`)**, ejecuta **`GET /api/tasks/metrics`**.
2. Verifica en la respuesta JSON (`200 OK`) que los indicadores técnicos no se contaminaron:

```json
{
  "totalTickets": 46,
  "technicalSupport": {
    "totalTickets": 45
  },
  "internalCoordination": {
    "categorySlug": "comunicacion-interna",
    "configured": true,
    "totalTickets": 1,
    "pendingTickets": 0,
    "completedTickets": 1
  }
}
```

---

## Paso 6 · Validar desconexión instantánea (`Salir`)

1. En **Firefox (`AGENTE` Sofía)** y **Edge/Brave (`EMPLEADO` Ana)**, haz clic en el botón rojo **`Salir`** de la barra superior.
2. En **Opera (`ADMIN`)**, haz clic sobre la pastilla flotante **`🟢 Personal en línea`** para refrescarla al instante: **Sofía y Ana desaparecerán inmediatamente** de la lista en línea.


## Palabras clave en el buscador (Ctrl + K) según el paso

Paso del ejercicio	Palabra clave en el filtro (Ctrl + K)	Endpoints que quedan visibles
Paso 1 · Obtener categoría	categories	GET /api/categories (y rutas de categorías según tu rol).
Paso 2 · Crear ticket	tasks	POST /api/tasks y GET /api/tasks.
Paso 3 · Asignar ticket	assign	PATCH /api/tasks/{id}/assign.
Paso 4 · Responder y resolver	quick-replies → comments → status	Muestra exactamente uno por uno cada endpoint del flujo del agente.
Paso 5 · Validar métricas	metrics	GET /api/tasks/metrics.

