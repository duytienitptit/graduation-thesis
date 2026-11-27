import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { webOrigins } from '../../common/web-origins.js';
import { Role } from '../../generated/prisma/enums.js';
import { IS_PUBLIC, ROLES } from './auth.decorators.js';
import { AuthPort } from './auth.port.js';
import { sessionToken } from './session-token.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The browser adds the login cookie by itself, so changes from another site's page are refused. */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly origins: string[];

  constructor(config: ConfigService) {
    this.origins = webOrigins(config);
  }

  canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true;
    const { method, headers } = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(method) || !headers.origin || this.origins.includes(headers.origin)) {
      return true;
    }
    throw new ForbiddenException({ code: 'bad-origin' });
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthPort,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest();
    const token = sessionToken(request.headers);
    const user = token ? await this.auth.verifyToken(token) : null;
    if (!user) throw new UnauthorizedException();

    request.user = user;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (!roles?.length) return true;
    return roles.includes(context.switchToHttp().getRequest().user?.role);
  }
}

const TRIES_PER_MINUTE = 30;

/** Slows password guessing: 30 tries a minute per address and route. */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, { count: number; until: number }>();

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    for (const [key, window] of this.windows) if (window.until <= now) this.windows.delete(key);

    const key = `${request.ip}:${request.path}`;
    const window = this.windows.get(key) ?? { count: 0, until: now + 60_000 };
    window.count += 1;
    this.windows.set(key, window);
    if (window.count > TRIES_PER_MINUTE) {
      throw new HttpException({ code: 'too-many-tries' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}

/** Routes that stand in for something a browser test cannot do must never exist in production. */
@Injectable()
export class DevOnlyGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate() {
    if (this.config.get('NODE_ENV') === 'production') throw new NotFoundException();
    return true;
  }
}
