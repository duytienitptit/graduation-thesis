import { Role } from '../../generated/prisma/enums.js';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/**
 * The only thing the rest of the app needs from login.
 * SessionAuthService (Person 1's email and password login) provides it.
 */
export abstract class AuthPort {
  abstract verifyToken(token: string): Promise<AuthUser | null>;
}
