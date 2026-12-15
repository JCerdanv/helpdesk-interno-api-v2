// src/prisma/seed.ts

import * as bcrypt from 'bcryptjs';
import { db } from './db.js';

// review: Carga .env de forma nativa en Node.js (evitando dotenv/config)
try {
  process.loadEnvFile();
} catch {}

async function main() {
  console.log('Iniciando seed completo de Help Desk Backend...');

  // review: Hard Delete en orden inverso de dependencia usando .where().deleteAll() de Prisma 8
  await db.orm.public.Notification.where((f) => f.id.isNotNull()).deleteAll();
  await db.orm.public.TicketHistory.where((f) => f.id.isNotNull()).deleteAll();
  await db.orm.public.Comment.where((f) => f.id.isNotNull()).deleteAll();
  await db.orm.public.Ticket.where((f) => f.id.isNotNull()).deleteAll();
  await db.orm.public.Category.where((f) => f.id.isNotNull()).deleteAll();
  await db.orm.public.User.where((f) => f.id.isNotNull()).deleteAll();

  // review: Usa BCRYPT_SALT_ROUNDS del entorno para mantener consistencia con AuthService
  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);
  const defaultPassword = await bcrypt.hash('Password123!', saltRounds);

  // review: 1. Usuarios de los 3 roles obligatorios (ADMIN, AGENTE, EMPLEADO) + 1 usuario inactivo (Soft Delete)
  const [admin, agenteCarlos, agenteSofia, empleadoAna, empleadoLuis] =
    await db.orm.public.User.createAll([
      {
        name: 'Roberto Trinidad',
        ecorreo: 'admin@helpdesk.local',
        phone: '+51 999 111 001',
        password: defaultPassword,
        role: 'ADMIN',
      },
      {
        name: 'Carlos Mendoza',
        ecorreo: 'agente.carlos@helpdesk.local',
        phone: '+51 999 111 002',
        password: defaultPassword,
        role: 'AGENTE',
      },
      {
        name: 'Sofía Vargas',
        ecorreo: 'agente.sofia@helpdesk.local',
        phone: '+51 999 111 003',
        password: defaultPassword,
        role: 'AGENTE',
      },
      {
        name: 'Ana Torres',
        ecorreo: 'empleado.ana@helpdesk.local',
        phone: '+51 987 654 111',
        password: defaultPassword,
        role: 'EMPLEADO',
      },
      {
        name: 'Luis Paredes',
        ecorreo: 'empleado.luis@helpdesk.local',
        phone: '+51 987 654 222',
        password: defaultPassword,
        role: 'EMPLEADO',
      },
    ]);

  // review: Usuario dado de baja mediante Soft Delete para verificar exclusión en consultas y bloqueo JWT
  await db.orm.public.User.create({
    name: 'Ex Colaborador (Soft Delete)',
    ecorreo: 'baja@helpdesk.local',
    password: defaultPassword,
    role: 'EMPLEADO',
    isActive: false,
    tokenVersion: 1,
    deletedAt: new Date(),
    deletedById: admin.id,
  });

  // review: 2. Catálogo de categorías activas + 1 categoría archivada mediante Soft Delete
  const [catHardware, catAccesos, catRedes, catSoftware] =
    await db.orm.public.Category.createAll([
      {
        name: 'Hardware',
        slug: 'hardware',
        description: 'Fallas en laptops, monitores, impresoras y periféricos.',
        color: '#EF4444',
      },
      {
        name: 'Accesos',
        slug: 'accesos',
        description: 'Restablecimiento de contraseñas, permisos y cuentas corporativas.',
        color: '#F59E0B',
      },
      {
        name: 'Redes',
        slug: 'redes',
        description: 'Problemas de conectividad Wi-Fi, VPN y cableado estructurado.',
        color: '#3B82F6',
      },
      {
        name: 'Software',
        slug: 'software',
        description: 'Instalación de aplicaciones, licencias y errores de sistema.',
        color: '#10B981',
      },
      {
        name: 'Telefonía Legacy (Archivada)',
        slug: 'telefonia-legacy',
        description: 'Categoría retirada con Soft Delete para preservar métricas históricas.',
        color: '#6B7280',
        isActive: false,
        deletedAt: new Date(),
        deletedById: admin.id,
      },
    ]);

  const now = new Date();
  const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const oneHourAgo = new Date(now.getTime() - 1 * 60 * 60 * 1000);

  // review: 3. Tickets en los 4 estados posibles, distintos canales omnicanal, SLA y CSAT
  const [ticketAbierto, ticketEnProceso, ticketResuelto, ticketCerrado] =
    await db.orm.public.Ticket.createAll([
      {
        code: 'TCK-0001',
        title: 'Monitor secundario no enciende en estación 14',
        description: 'Al conectar el cable HDMI el segundo monitor queda en pantalla negra.',
        status: 'ABIERTO',
        priority: 'MEDIA',
        channel: 'WEB',
        creatorId: empleadoAna.id,
        categoryId: catHardware.id,
      },
      {
        code: 'TCK-0002',
        title: 'Sin acceso a VPN corporativa desde trabajo remoto',
        description: 'El cliente VPN arroja error de certificado expirado.',
        status: 'EN_PROCESO',
        priority: 'ALTA',
        channel: 'WHATSAPP',
        contactInfo: '+51 987 654 222',
        creatorId: empleadoLuis.id,
        assigneeId: agenteSofia.id,
        categoryId: catRedes.id,
        firstResponseAt: threeHoursAgo,
      },
      {
        code: 'TCK-0003',
        title: 'Activación de licencia de herramienta de diseño',
        description: 'Requiero activación de licencia para entregas del sprint.',
        status: 'RESUELTO',
        priority: 'BAJA',
        channel: 'FACEBOOK',
        contactInfo: 'https://fb.com',
        creatorId: empleadoAna.id,
        assigneeId: agenteCarlos.id,
        categoryId: catSoftware.id,
        firstResponseAt: threeHoursAgo,
        resolvedAt: oneHourAgo,
        rating: 5,
        ratingComment: 'Excelente atención y respuesta muy rápida.',
        ratedAt: now,
      },
      {
        code: 'TCK-0004',
        title: 'Desbloqueo urgente de cuenta institucional',
        description: 'Cuenta bloqueada tras actualización de credenciales.',
        status: 'CERRADO',
        priority: 'URGENTE',
        channel: 'SMS',
        contactInfo: '+51 987 654 222',
        creatorId: empleadoLuis.id,
        assigneeId: agenteCarlos.id,
        categoryId: catAccesos.id,
        firstResponseAt: threeHoursAgo,
        resolvedAt: oneHourAgo,
        closedAt: now,
        rating: 4,
        ratingComment: 'Solucionado dentro del tiempo esperado.',
        ratedAt: now,
      },
    ]);

  // review: 4. Comentarios públicos e internos (isInternal: true)
  await db.orm.public.Comment.createAll([
    {
      content: 'Hola Luis, ya revisé los logs de tu usuario VPN y estoy renovando el certificado.',
      isInternal: false,
      ticketId: ticketEnProceso.id,
      authorId: agenteSofia.id,
    },
    {
      content: 'Nota interna: Certificado regenerado en servidor Radius, pendiente validación del usuario.',
      isInternal: true,
      ticketId: ticketEnProceso.id,
      authorId: agenteSofia.id,
    },
    {
      content: 'Muchas gracias Sofía, quedo atento para volver a probar la conexión.',
      isInternal: false,
      ticketId: ticketEnProceso.id,
      authorId: empleadoLuis.id,
    },
    {
      content: 'Licencia asignada y activada en tu cuenta corporativa. Por favor confirma.',
      isInternal: false,
      ticketId: ticketResuelto.id,
      authorId: agenteCarlos.id,
    },
  ]);

  // review: 5. Bitácora de trazabilidad diaria (alimenta reporte CSV de productividad)
  await db.orm.public.TicketHistory.createAll([
    {
      ticketId: ticketEnProceso.id,
      actorId: admin.id,
      action: 'TICKET_ASSIGNED',
      field: 'assigneeId',
      oldValue: null,
      newValue: agenteSofia.id,
      metadata: { actorRole: 'ADMIN', channel: 'WHATSAPP' },
    },
    {
      ticketId: ticketEnProceso.id,
      actorId: agenteSofia.id,
      action: 'STATUS_CHANGED',
      field: 'status',
      oldValue: 'ABIERTO',
      newValue: 'EN_PROCESO',
      metadata: { actorRole: 'AGENTE' },
    },
    {
      ticketId: ticketResuelto.id,
      actorId: agenteCarlos.id,
      action: 'STATUS_CHANGED',
      field: 'status',
      oldValue: 'EN_PROCESO',
      newValue: 'RESUELTO',
      metadata: { actorRole: 'AGENTE' },
    },
    {
      ticketId: ticketCerrado.id,
      actorId: empleadoLuis.id,
      action: 'STATUS_CHANGED',
      field: 'status',
      oldValue: 'RESUELTO',
      newValue: 'CERRADO',
      metadata: { actorRole: 'EMPLEADO', rating: 4 },
    },
  ]);

  // review: 6. Notificaciones iniciales de prueba
  await db.orm.public.Notification.createAll([
    {
      userId: agenteSofia.id,
      ticketId: ticketEnProceso.id,
      type: 'TICKET_ASSIGNED',
      title: 'Nuevo ticket asignado (TCK-0002)',
      message: 'Roberto Trinidad te asignó el ticket vía WhatsApp.',
      isRead: true,
    },
    {
      userId: empleadoLuis.id,
      ticketId: ticketEnProceso.id,
      type: 'NEW_COMMENT',
      title: 'Nuevo comentario en TCK-0002',
      message: 'Sofía Vargas respondió en tu ticket.',
      isRead: false,
    },
  ]);

  console.log('Seed completado exitosamente:');
  console.log(`- Usuarios activos: 5 (Admin: ${admin.ecorreo} | Clave común: Password123!) + 1 Soft Deleted`);
  console.log(`- Categorías: 4 activas + 1 archivada`);
  console.log(
    `- Tickets: 4 (${ticketAbierto.code} ABIERTO, ${ticketEnProceso.code} EN_PROCESO, ${ticketResuelto.code} RESUELTO, ${ticketCerrado.code} CERRADO)`,
  );
}

main()
  .catch((error) => {
    console.error('Error ejecutando el seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await (db as unknown as { $disconnect?: () => Promise<void> }).$disconnect?.();
  });
