import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { CurrentUser, Public } from './auth.decorators.js';
import { LoginRateLimitGuard } from './auth.guards.js';
import { AuthUser } from './auth.port.js';
import { SessionAuthService } from './session-auth.service.js';
import { clearSessionCookie, sessionToken, setSessionCookie } from './session-token.js';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emailCase = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

class LoginDto {
  @Transform(emailCase)
  @IsEmail()
  email!: string;

  @IsString()
  @MaxLength(128)
  password!: string;
}

class RegisterDto {
  @Transform(trimmed)
  @IsString()
  @Length(2, 100)
  name!: string;

  @Transform(emailCase)
  @IsEmail()
  email!: string;

  @IsString()
  @Length(10, 128)
  password!: string;
}

class PasswordDto {
  @IsString()
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @Length(10, 128)
  password!: string;
}

@Controller('auth')
export class AuthController {
  private readonly production: boolean;

  constructor(
    private readonly auth: SessionAuthService,
    config: ConfigService,
  ) {
    this.production = config.get('NODE_ENV') === 'production';
  }

  @Public()
  @UseGuards(LoginRateLimitGuard)
  @Post('register')
  async register(@Body() body: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const { token, user } = await this.auth.register(body.name, body.email, body.password);
    setSessionCookie(res, token, this.production);
    return user;
  }

  @Public()
  @UseGuards(LoginRateLimitGuard)
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) {
    const session = await this.auth.login(body.email, body.password);
    if (!session) throw new UnauthorizedException({ code: 'wrong-login' });
    setSessionCookie(res, session.token, this.production);
    return session.user;
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = sessionToken(req.headers);
    if (token) await this.auth.logout(token);
    clearSessionCookie(res, this.production);
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  /** Ends every login of the account; the user logs in again with the new password. */
  @UseGuards(LoginRateLimitGuard)
  @Post('password')
  @HttpCode(200)
  async password(
    @CurrentUser() user: AuthUser,
    @Body() body: PasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!(await this.auth.changePassword(user.id, body.currentPassword, body.password))) {
      throw new ForbiddenException({ code: 'wrong-password' });
    }
    clearSessionCookie(res, this.production);
    return { ok: true };
  }
}
