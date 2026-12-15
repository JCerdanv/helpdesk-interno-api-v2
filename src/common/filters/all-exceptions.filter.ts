// src/common/filters/all-exceptions.filter.ts

import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Error interno del servidor';
    let error = 'Internal Server Error';

    // review: 1. Errores HTTP controlados de NestJS (400, 401, 403, 404, 409)
    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const body = res as Record<string, unknown>;
        message = (body.message as string | string[]) ?? exception.message;
        error = (body.error as string) ?? exception.name;
      }
    } else if (typeof exception === 'object' && exception !== null) {
      // review: 2. Errores nativos de PostgreSQL (pg driver) traducidos a HTTP sin exponer SQL interno
      const pgErr = exception as { code?: string; detail?: string };
      if (pgErr.code === '23505') {
        statusCode = HttpStatus.CONFLICT;
        error = 'Conflict';
        message = 'Ya existe un registro con ese valor único (correo, nombre o código).';
      } else if (pgErr.code === '23503') {
        statusCode = HttpStatus.BAD_REQUEST;
        error = 'Bad Request';
        message = 'Operación rechazada por integridad referencial: existen registros relacionados o la referencia no existe.';
      }
    }

    if (statusCode >= 500) {
      this.logger.error(
        `[${request.method}] ${request.url} -> ${statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    // review: Formato uniforme exigido en la rúbrica del viernes para toda la API
    response.status(statusCode).json({
      statusCode,
      error,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
