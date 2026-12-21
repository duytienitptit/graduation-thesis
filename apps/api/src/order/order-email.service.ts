import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { webOrigins } from '../common/web-origins.js';
import { MailPort } from '../integrations/mail/mail.port.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { OrderSnapshot } from './order-snapshot.js';

const money = (value: number) => `${value.toLocaleString('vi-VN')} đ`;

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );

/** "M 3 · L 2" for a team list, or "M × 2" for one size. */
function sizes(snapshot: OrderSnapshot) {
  if (!snapshot.members?.length) return `Size ${snapshot.size} × ${snapshot.quantity}`;
  const counts = new Map<string, number>();
  for (const member of snapshot.members)
    counts.set(member.size, (counts.get(member.size) ?? 0) + 1);
  return [...counts].map(([size, count]) => `${size} ${count}`).join(' · ');
}

/**
 * The order check sent after the deposit. Both buttons only open the order page: the answer is
 * given there, so a mail scanner that opens links by itself changes nothing.
 */
@Injectable()
export class OrderEmailService {
  private readonly logger = new Logger(OrderEmailService.name);
  private readonly webOrigin: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailPort,
    config: ConfigService,
  ) {
    [this.webOrigin] = webOrigins(config);
  }

  /** Never throws and is not awaited: without the email, the manager phones after a day. */
  sendCheck(orderId: string) {
    void this.send(orderId).catch((error: Error) =>
      this.logger.error(`Order email not sent: ${error.message}`),
    );
  }

  private async send(orderId: string) {
    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { customer: { select: { name: true, email: true } } },
    });
    const snapshot = order.snapshot as unknown as OrderSnapshot;
    const total = snapshot.quote?.total ?? 0;
    const link = `${this.webOrigin}/orders/${order.id}#xac-nhan`;
    const rows: [string, string][] = [
      ['Mã đơn', order.code],
      [
        'Sản phẩm',
        `${snapshot.product.name} · ${snapshot.colour.name} · ${snapshot.material.name}`,
      ],
      ['Số lượng', `${snapshot.quantity} áo (${sizes(snapshot)})`],
      ['Tổng tiền', money(total)],
      ['Đã cọc', money(order.depositAmount)],
      ['Còn lại', money(Math.max(0, total - order.depositAmount))],
      ['Người nhận', order.contactName || order.customer.name],
      ['Số điện thoại', order.phone],
      ['Địa chỉ giao', order.deliveryAddress],
      ...(order.note ? ([['Ghi chú', order.note]] as [string, string][]) : []),
    ];
    const greeting = `Chào ${order.contactName || order.customer.name},`;
    const intro = `Cửa hàng đã nhận cọc cho đơn ${order.code}. Bạn hãy xem lại đơn dưới đây.`;
    const ask =
      'Nếu mọi thông tin đều đúng, bấm "Đơn đúng, xác nhận" để cửa hàng chuyển đơn sang xưởng mà không cần gọi. Nếu cần sửa, bấm "Cần sửa" và cửa hàng sẽ gọi cho bạn.';
    const later = 'Nếu sau 1 ngày bạn chưa trả lời, cửa hàng sẽ gọi cho bạn để xác nhận.';

    const text = [
      greeting,
      '',
      intro,
      '',
      ...rows.map(([label, value]) => `${label}: ${value}`),
      '',
      ask,
      `Mở đơn để trả lời: ${link}`,
      '',
      later,
      '',
      'FaxTech',
    ].join('\n');

    const button = (label: string, colour: string) =>
      `<a href="${escape(link)}" style="display:inline-block;padding:10px 18px;margin:0 8px 8px 0;border-radius:6px;background:${colour};color:#ffffff;text-decoration:none;font-weight:600">${label}</a>`;
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f2933;max-width:560px">
<p>${escape(greeting)}</p>
<p>${escape(intro)}</p>
<table style="border-collapse:collapse;margin:12px 0">${rows
      .map(
        ([label, value]) =>
          `<tr><td style="padding:4px 16px 4px 0;color:#52606d;vertical-align:top">${escape(label)}</td><td style="padding:4px 0">${escape(value)}</td></tr>`,
      )
      .join('')}</table>
<p>${escape(ask)}</p>
<p>${button('Đơn đúng, xác nhận', '#1f7a4d')}${button('Cần sửa', '#52606d')}</p>
<p style="color:#52606d">${escape(later)}</p>
<p>FaxTech</p>
</div>`;

    await this.mail.send({
      to: order.customer.email,
      subject: `Xác nhận đơn ${order.code} — FaxTech`,
      text,
      html,
    });
  }
}
