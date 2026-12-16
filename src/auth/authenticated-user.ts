import type { Models } from '../prisma/contract.d.js';

export type UserRole = Models.public_User['role'];

export interface AuthenticatedUser extends Pick<
  Models.public_User,
  'id' | 'name' | 'ecorreo' | 'isActive' | 'role'
> {}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthenticatedUser;
    refreshTokens: false;
  }
}
