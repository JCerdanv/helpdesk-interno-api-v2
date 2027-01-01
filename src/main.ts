// src/main.ts

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
// [v2.5] Tipos explícitos de Express para el middleware de seguridad HTTP y control de caché
import type { NextFunction, Request, Response } from 'express';
// [v2.8.0 · UPDATE] Eliminado ObserveInstrument de @nestjs/observe para optimizar arranque y RAM
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { SanitizeResponseInterceptor } from './common/interceptors/sanitize-response.interceptor.js';
import { createSpanishValidationException } from './common/validation.js';
import { swaggerCustomJsStr } from './config/swagger-custom.js';
import {
  SWAGGER_API_DESCRIPTION,
  SWAGGER_API_TITLE,
  SWAGGER_API_VERSION,
} from './config/swagger-docs.js';

// Carga variables desde .env en entorno local (en producción como Render se ignoran si ya existen en el sistema)
try {
  process.loadEnvFile();
} catch {}

async function bootstrap() {
  // [v2.8.0 · UPDATE] Inicialización limpia sin instrumentación en memoria de @nestjs/observe
  const app = await NestFactory.create(AppModule);

  // [v2.5] Acceso a la instancia subyacente de Express para configurar políticas a nivel de servidor HTTP
  const httpAdapter = app.getHttpAdapter().getInstance();

  // [v2.5] Confía únicamente en el primer salto de proxy (balanceador de Render)
  // [v2.5] Evita suplantación de cabeceras X-Forwarded-* y corrige la detección de IP real en ThrottlerGuard
  httpAdapter.set('trust proxy', 1);

  // [v2.5] Oculta la cabecera 'X-Powered-By: Express' para no exponer tecnología del servidor
  httpAdapter.disable('x-powered-by');

  // [v2.5] Lista blanca de encabezados Host permitidos (entorno local + subdominio gratuito de Render)
  const allowedHosts = new Set(
    [
      'localhost',
      '127.0.0.1',
      process.env.RENDER_EXTERNAL_HOSTNAME?.trim().toLowerCase(),
      ...(process.env.ALLOWED_HOSTS?.split(',').map((h) => h.trim().toLowerCase()) ?? []),
    ].filter(Boolean),
  );

  // [v2.5] Middleware de blindaje HTTP contra Host Header Poisoning y Cache Key Injection
  app.use((req: Request, res: Response, next: NextFunction) => {
    // [v2.5] Extrae el dominio sin puerto y bloquea peticiones con Host no autorizado en producción
    const rawHost = (req.headers.host ?? '').split(':')[0].toLowerCase();
    if (process.env.NODE_ENV === 'production' && rawHost && !allowedHosts.has(rawHost)) {
      res.status(400).json({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Encabezado Host no permitido.',
        path: req.url,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // [v2.5] Impide que proxies intermedios (Edge/CDN) o navegadores almacenen respuestas dinámicas o tokens
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Prefijo global de rutas de la API (ej. /api)
  const apiPrefix = process.env.API_PREFIX ?? 'api';
  app.setGlobalPrefix(apiPrefix);

  // [v2.5] Orígenes permitidos por defecto (desarrollo local + URL pública asignada por Render)
  const defaultOrigins = [
    'http://localhost:3000',
    'http://localhost:5173',
    process.env.RENDER_EXTERNAL_URL?.trim(),
  ].filter((origin): origin is string => Boolean(origin));

  // [v2.5] Política CORS estricta: usa CORS_ORIGIN si es explícito y evita abrir a '*' cuando credentials es true
  const rawCors = process.env.CORS_ORIGIN?.trim();
  const corsOrigin =
    rawCors && rawCors !== '*'
      ? rawCors.split(',').map((origin) => origin.trim())
      : defaultOrigins;

  app.enableCors({
    origin: corsOrigin,
    credentials: true,
  });

  // Validación global estricta de DTOs (elimina propiedades no declaradas y rechaza campos extra)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      exceptionFactory: createSpanishValidationException,
    }),
  );

  // Filtro global para estandarizar respuestas de error HTTP en español
  app.useGlobalFilters(new AllExceptionsFilter());

  // Interceptor global para sanitizar y estructurar respuestas salientes
  app.useGlobalInterceptors(new SanitizeResponseInterceptor());

  // [v2.8.1 · UPDATE] Swagger UI habilitado por defecto; puede desactivarse con ENABLE_SWAGGER=false para ahorrar RAM
  if (process.env.ENABLE_SWAGGER !== 'false') {
    // Configuración base de OpenAPI / Swagger UI
    const swaggerConfig = new DocumentBuilder()
      .setTitle(SWAGGER_API_TITLE)
      .setDescription(SWAGGER_API_DESCRIPTION)
      .setVersion(SWAGGER_API_VERSION)
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Ingresa el token JWT generado en /api/auth/login',
        },
        'bearer',
      )
      .build();

    // Generación del documento OpenAPI e inyección de interfaz personalizada (swagger-custom.ts)
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(`${apiPrefix}/docs`, app, document, {
      customJsStr: swaggerCustomJsStr,
      swaggerOptions: {
        persistAuthorization: true,
        docExpansion: 'list',
        defaultModelsExpandDepth: 0,
        filter: true,
        displayRequestDuration: true,
      },
    });
  }

  // Arranque del servidor HTTP en el puerto asignado por el entorno
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`Servidor corriendo en: http://localhost:${port}/${apiPrefix}`);
  if (process.env.ENABLE_SWAGGER !== 'false') {
    console.log(
      `Documentación Swagger UI (UX v${SWAGGER_API_VERSION}): http://localhost:${port}/${apiPrefix}/docs`,
    );
  }
}

await bootstrap();
