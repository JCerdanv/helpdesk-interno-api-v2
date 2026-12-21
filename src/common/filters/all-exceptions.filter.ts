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

// review: Traduce el código HTTP a su etiqueta estándar (incluye 429 Too Many Requests del Rate Limiter)
function resolveHttpErrorLabel(status: number, fallback?: string): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'Bad Request';
    case HttpStatus.UNAUTHORIZED:
      return 'Unauthorized';
    case HttpStatus.FORBIDDEN:
      return 'Forbidden';
    case HttpStatus.NOT_FOUND:
      return 'Not Found';
    case HttpStatus.CONFLICT:
      return 'Conflict';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'Too Many Requests';
    default:
      return fallback ?? 'Internal Server Error';
  }
}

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

    switch (true) {
      // review: 1. Errores HTTP controlados de NestJS (400, 401, 403, 404, 409, 429)
      case exception instanceof HttpException: {
        statusCode = exception.getStatus();
        const res = exception.getResponse();

        switch (typeof res) {
          case 'string':
            message = res;
            error = resolveHttpErrorLabel(statusCode, exception.name);
            break;
          case 'object':
            if (res !== null) {
              const body = res as Record<string, unknown>;
              message = (body.message as string | string[]) ?? exception.message;
              error =
                (body.error as string) ??
                resolveHttpErrorLabel(statusCode, exception.name);
            }
            break;
          default:
            message = exception.message;
            error = resolveHttpErrorLabel(statusCode, exception.name);
            break;
        }
        break;
      }

      // review: 2. Errores nativos de PostgreSQL (pg driver) traducidos a HTTP sin exponer SQL interno
      case typeof exception === 'object' && exception !== null: {
        const pgErr = exception as { code?: string; detail?: string };

        switch (pgErr.code) {
          case '23505':
            statusCode = HttpStatus.CONFLICT;
            error = 'Conflict';
            message =
              'Ya existe un registro con ese valor único (correo, nombre o código).';
            break;
          case '23503':
            statusCode = HttpStatus.BAD_REQUEST;
            error = 'Bad Request';
            message =
              'Operación rechazada por integridad referencial: existen registros relacionados o la referencia no existe.';
            break;
          default:
            break;
        }
        break;
      }

      default:
        break;
    }

    switch (true) {
      case statusCode >= 500:
        this.logger.error(
          `[${request.method}] ${request.url} -> ${statusCode}`,
          exception instanceof Error ? exception.stack : String(exception),
        );
        break;
      default:
        break;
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
