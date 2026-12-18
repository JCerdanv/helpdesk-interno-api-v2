// src/common/decorators/public.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

// review: Marca rutas públicas omitidas por JwtAuthGuard
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);