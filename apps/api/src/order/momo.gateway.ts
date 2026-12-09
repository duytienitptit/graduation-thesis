import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface MomoResult {
  partnerCode: string;
  orderId: string;
  requestId: string;
  amount: number;
  resultCode: number;
  transId?: string | number;
  message?: string;
  extraData?: string;
  orderInfo?: string;
  orderType?: string;
  payType?: string;
  responseTime?: number;
  signature?: string;
  payUrl?: string;
}

export const IPN_FIELDS = [
  'accessKey',
  'amount',
  'extraData',
  'message',
  'orderId',
  'orderInfo',
  'orderType',
  'partnerCode',
  'payType',
  'requestId',
  'responseTime',
  'resultCode',
  'transId',
] as const;
export function momoSignature(
  secret: string,
  data: Record<string, unknown>,
  fields: readonly string[],
) {
  return createHmac('sha256', secret)
    .update(fields.map((key) => `${key}=${data[key] ?? ''}`).join('&'))
    .digest('hex');
}

@Injectable()
export class MomoGateway {
  constructor(private readonly config: ConfigService) {}

  settings() {
    const partnerCode = this.config.get<string>('MOMO_PARTNER_CODE')?.trim() ?? '';
    const accessKey = this.config.get<string>('MOMO_ACCESS_KEY')?.trim() ?? '';
    const secretKey = this.config.get<string>('MOMO_SECRET_KEY')?.trim() ?? '';
    const ipnUrl = this.config.get<string>('MOMO_IPN_URL')?.trim() ?? '';
    const environment = this.config.get<string>('MOMO_ENVIRONMENT') ?? 'sandbox';
    const origin = (this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000')
      .split(',')[0]
      .trim();
    let configured = !!(partnerCode && accessKey && secretKey && ipnUrl);
    try {
      const ipn = new URL(ipnUrl);
      configured &&=
        ipn.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(ipn.hostname);
      const web = new URL(origin);
      configured &&= ['https:', 'http:'].includes(web.protocol) && !web.username && !web.password;
      if (environment === 'production') configured &&= web.protocol === 'https:';
    } catch {
      configured = false;
    }
    configured &&= ['sandbox', 'production'].includes(environment);
    return { partnerCode, accessKey, secretKey, ipnUrl, environment, origin, configured };
  }

  private required() {
    const settings = this.settings();
    if (!settings.configured)
      throw new ServiceUnavailableException({ code: 'momo-not-configured' });
    return settings;
  }

  async create(id: string, amount: number, sessionId: string) {
    const s = this.required();
    // Back on the deposit page, which reads the payment state itself.
    const redirectUrl = `${s.origin}/design/${sessionId}/dat-coc?payment=return`;
    const body = {
      partnerCode: s.partnerCode,
      requestId: id,
      orderId: id,
      amount,
      orderInfo: `FaxTech - Coc 30% ${id}`,
      redirectUrl,
      ipnUrl: s.ipnUrl,
      extraData: '',
      requestType: 'captureWallet',
      autoCapture: true,
      lang: 'vi',
    };
    const signature = momoSignature(s.secretKey, { ...body, accessKey: s.accessKey }, [
      'accessKey',
      'amount',
      'extraData',
      'ipnUrl',
      'orderId',
      'orderInfo',
      'partnerCode',
      'redirectUrl',
      'requestId',
      'requestType',
    ]);
    const result = await this.call('create', { ...body, signature });
    if (
      result.partnerCode !== s.partnerCode ||
      result.orderId !== id ||
      result.requestId !== id ||
      result.amount !== amount
    )
      throw new BadGatewayException({ code: 'momo-response-mismatch' });
    const expected = momoSignature(s.secretKey, { ...result, accessKey: s.accessKey }, [
      'accessKey',
      'amount',
      'message',
      'orderId',
      'partnerCode',
      'payUrl',
      'requestId',
      'responseTime',
      'resultCode',
    ]);
    if (!this.equal(expected, result.signature))
      throw new BadGatewayException({ code: 'momo-invalid-signature' });
    if (result.resultCode !== 0 || !result.payUrl)
      throw new BadGatewayException({ code: 'momo-create-failed' });
    const url = new URL(result.payUrl);
    const expectedHost = s.environment === 'sandbox' ? 'test-payment.momo.vn' : 'payment.momo.vn';
    if (url.protocol !== 'https:' || url.hostname !== expectedHost || url.username || url.password)
      throw new BadGatewayException({ code: 'momo-invalid-pay-url' });
    return { payUrl: result.payUrl };
  }

  async query(id: string): Promise<MomoResult> {
    const s = this.required();
    const body = { partnerCode: s.partnerCode, orderId: id, requestId: randomUUID(), lang: 'vi' };
    const signature = momoSignature(s.secretKey, { ...body, accessKey: s.accessKey }, [
      'accessKey',
      'orderId',
      'partnerCode',
      'requestId',
    ]);
    const result = await this.call('query', { ...body, signature });
    if (
      result.partnerCode !== s.partnerCode ||
      result.orderId !== id ||
      result.requestId !== body.requestId
    )
      throw new BadGatewayException({ code: 'momo-response-mismatch' });
    return result;
  }

  verifyIpn(body: MomoResult) {
    const s = this.required();
    const expected = momoSignature(s.secretKey, { ...body, accessKey: s.accessKey }, IPN_FIELDS);
    return body.partnerCode === s.partnerCode && this.equal(expected, body.signature);
  }

  private equal(expected: string, actual?: string) {
    return (
      typeof actual === 'string' &&
      /^[a-f0-9]{64}$/i.test(actual) &&
      timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'))
    );
  }

  private async call(path: 'create' | 'query', body: object): Promise<MomoResult> {
    const s = this.required();
    const host = s.environment === 'sandbox' ? 'test-payment.momo.vn' : 'payment.momo.vn';
    try {
      const res = await fetch(`https://${host}/v2/gateway/api/${path}`, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(35000),
      });
      if (!res.ok) throw new Error('MoMo HTTP failure');
      return (await res.json()) as MomoResult;
    } catch {
      throw new BadGatewayException({ code: 'momo-unavailable' });
    }
  }
}
