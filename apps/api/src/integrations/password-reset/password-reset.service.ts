import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { webOrigins } from '../../common/web-origins.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RealtimeGateway } from '../../realtime/realtime.gateway.js';
import { hashPassword } from '../auth/password.js';
import { setPassword } from '../auth/set-password.js';
import { MailPort } from '../mail/mail.port.js';

const LINK_MINUTES = 30;
/** Links that work at once for one account, so nobody can flood a mailbox. */
const MAX_LIVE_LINKS = 3;

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

/** A forgotten password: a link sent by email proves who owns the account. */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly webOrigin: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly mail: MailPort,
    config: ConfigService,
  ) {
    [this.webOrigin] = webOrigins(config);
  }

  /** Says nothing about whether a link was sent: an unknown email looks the same to the caller. */
  async request(email: string) {
    const now = new Date();
    // Expired links are cleared here, so they need no scheduler.
    await this.prisma.passwordReset.deleteMany({ where: { expiresAt: { lte: now } } });

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, active: true, _count: { select: { passwordResets: true } } },
    });
    if (!user?.active || user._count.passwordResets >= MAX_LIVE_LINKS) return;

    const token = randomBytes(32).toString('hex');
    await this.prisma.passwordReset.create({
      data: {
        hash: digest(token),
        userId: user.id,
        expiresAt: new Date(now.getTime() + LINK_MINUTES * 60_000),
      },
    });
    // Not awaited: the mail server's delay would tell that the account exists.
    this.mail
      .send({ to: email, subject: 'Đặt lại mật khẩu FaxTech', text: this.text(token) })
      .catch((error: Error) => this.logger.error(`Reset email not sent: ${error.message}`));
  }

  /** Each link works once; the new password logs the account out everywhere. */
  async reset(token: string, password: string) {
    const hash = digest(token);
    const usable = { hash, expiresAt: { gt: new Date() }, user: { active: true } };
    const link = await this.prisma.passwordReset.findFirst({ where: usable });
    if (!link) throw new BadRequestException({ code: 'bad-reset-link' });

    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction(async (tx) => {
      // Deleting claims the link, so two requests at once cannot both use it.
      const { count } = await tx.passwordReset.deleteMany({ where: usable });
      if (!count) throw new BadRequestException({ code: 'bad-reset-link' });
      await setPassword(tx, link.userId, passwordHash);
    });
    this.realtime.disconnectUser(link.userId);
  }

  private text(token: string) {
    // After "#", so the token stays in the browser and out of server logs.
    const link = `${this.webOrigin}/login/reset#${token}`;
    return [
      'Chào bạn,',
      '',
      'Có người vừa yêu cầu đặt lại mật khẩu cho tài khoản FaxTech dùng email này.',
      `Mở link dưới đây để đặt mật khẩu mới. Link dùng được một lần, trong ${LINK_MINUTES} phút:`,
      '',
      link,
      '',
      'Nếu không phải bạn, hãy bỏ qua thư này. Mật khẩu của bạn vẫn giữ nguyên.',
      '',
      'FaxTech',
    ].join('\n');
  }
}
