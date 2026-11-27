import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import {
  AuthGuard,
  DevOnlyGuard,
  LoginRateLimitGuard,
  OriginGuard,
  RolesGuard,
} from './auth.guards.js';
import { AuthPort } from './auth.port.js';
import { SessionAuthService } from './session-auth.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    SessionAuthService,
    DevOnlyGuard,
    LoginRateLimitGuard,
    { provide: AuthPort, useExisting: SessionAuthService },
    // In this order: where the request comes from, who sends it, then what they may do.
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthPort, SessionAuthService, DevOnlyGuard],
})
export class AuthModule {}
