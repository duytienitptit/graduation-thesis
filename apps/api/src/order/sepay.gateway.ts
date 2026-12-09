import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SepayGateway {
  constructor(private readonly config: ConfigService) {}
  settings() {
    const bankCode = this.config.get<string>('SEPAY_BANK_CODE')?.trim() ?? '';
    const bankGateway = this.config.get<string>('SEPAY_BANK_GATEWAY')?.trim() ?? '';
    const accountNumber = this.config.get<string>('SEPAY_ACCOUNT_NUMBER')?.trim() ?? '';
    const accountName = this.config.get<string>('SEPAY_ACCOUNT_NAME')?.trim() ?? '';
    const secret = this.config.get<string>('SEPAY_WEBHOOK_SECRET') ?? '';
    const callback = this.config.get<string>('SEPAY_WEBHOOK_URL') ?? '';
    const environment = this.config.get<string>('SEPAY_ENVIRONMENT') ?? 'sandbox';
    const qrConfigured = !!(
      bankCode &&
      bankGateway &&
      /^\d{6,30}$/.test(accountNumber) &&
      accountName &&
      ['sandbox', 'production'].includes(environment)
    );
    let configured = qrConfigured && secret.length >= 16;
    try {
      const url = new URL(callback);
      configured &&=
        url.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    } catch {
      configured = false;
    }
    configured &&= ['sandbox', 'production'].includes(environment);
    return {
      bankCode,
      bankGateway,
      accountNumber,
      accountName,
      secret,
      qrConfigured,
      configured,
      environment,
    };
  }
  verify(raw: Buffer | undefined, signature?: string, timestamp?: string) {
    const s = this.settings();
    if (
      !s.configured ||
      !raw ||
      !signature ||
      !timestamp ||
      !/^\d{10}$/.test(timestamp) ||
      !/^sha256=[a-f0-9]{64}$/i.test(signature)
    )
      return false;
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
    const expected = createHmac('sha256', s.secret)
      .update(timestamp)
      .update('.')
      .update(raw)
      .digest();
    return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
  }
  qr(bank: { bankCode: string; accountNumber: string }, amount: number, code: string) {
    const params = new URLSearchParams({
      acc: bank.accountNumber,
      bank: bank.bankCode,
      amount: String(amount),
      des: code,
    });
    return `https://vietqr.app/img?${params}`;
  }
}
