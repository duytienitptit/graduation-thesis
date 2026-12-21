import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches } from 'class-validator';
import { emailCase } from '../../common/transforms.js';
import { Public } from '../auth/auth.decorators.js';
import { LoginRateLimitGuard } from '../auth/auth.guards.js';
import { PasswordResetService } from './password-reset.service.js';

class ForgotDto {
  @Transform(emailCase)
  @IsEmail()
  email!: string;
}

class ResetDto {
  @IsString()
  @Matches(/^[0-9a-f]{64}$/)
  token!: string;

  @IsString()
  @Length(10, 128)
  password!: string;
}

@Public()
@UseGuards(LoginRateLimitGuard)
@Controller('auth/password')
export class PasswordResetController {
  constructor(private readonly resets: PasswordResetService) {}

  /** Emails a reset link; the answer is the same for an email without an account. */
  @Post('forgot')
  @HttpCode(200)
  async forgot(@Body() body: ForgotDto) {
    await this.resets.request(body.email);
    return { ok: true };
  }

  @Post('reset')
  @HttpCode(200)
  async reset(@Body() body: ResetDto) {
    await this.resets.reset(body.token, body.password);
    return { ok: true };
  }
}
