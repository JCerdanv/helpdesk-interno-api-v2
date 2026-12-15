import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

export function createSpanishValidationException(
  errors: ValidationError[],
): BadRequestException {
  const messages = errors.flatMap(({ constraints }) =>
    Object.values(constraints ?? {}).map((message) => {
      const forbiddenProperty = /^property (.+) should not exist$/.exec(
        message,
      );
      return forbiddenProperty
        ? `La propiedad ${forbiddenProperty[1]} no está permitida.`
        : message;
    }),
  );

  return new BadRequestException(messages);
}
