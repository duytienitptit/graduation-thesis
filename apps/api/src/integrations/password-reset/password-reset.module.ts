import { Module } from '@nestjs/common';
import { RealtimeModule } from '../../realtime/realtime.module.js';
import { LoginRateLimitGuard } from '../auth/auth.guards.js';
import { MailModule } from '../mail/mail.module.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordResetService } from './password-reset.service.js';

/** Apart from AuthModule, because it closes live connections and realtime already needs auth. */
@Module({
  imports: [MailModule, RealtimeModule],
  controllers: [PasswordResetController],
  providers: [PasswordResetService, LoginRateLimitGuard],
})
export class PasswordResetModule {}
