// src/common/interceptors/sanitize-response.interceptor.ts
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

// review: Campos sensibles que nunca deben viajar en respuestas JSON ni en Swagger
const SENSITIVE_KEYS = new Set(['password', 'tokenVersion']);

// review: Limpia recursivamente objetos y arreglos (incluyendo relaciones creator, assignee y author)
function stripSensitiveFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripSensitiveFields);
  }  
  if (
    value !== null &&
    typeof value === 'object' &&
    !(value instanceof Date) &&
    !(value instanceof StreamableFile) &&
    !Buffer.isBuffer(value)
  ) {
    const cleanObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (!SENSITIVE_KEYS.has(key)) {
        cleanObj[key] = stripSensitiveFields(val);
      }
    }
    return cleanObj;
  }
  return value;
}

@Injectable()
export class SanitizeResponseInterceptor implements NestInterceptor {
  // review: Interceptor global que sanitiza toda salida HTTP antes de enviarla al cliente
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => stripSensitiveFields(data)));
  }
}
