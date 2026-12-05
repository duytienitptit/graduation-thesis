'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useOrderEvents } from '@/lib/use-order-events';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import {
  ApiError,
  createOrder,
  listOrders,
  money,
  Order,
  ORDER_STATUS_LABELS,
  Quote,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';

// The API's phone rule: 9 to 15 digits, with spaces, dots, dashes or brackets, an optional +.
const PHONE = /^\+?[0-9][0-9 .()-]{7,18}[0-9]$/;
const isPhone = (value: string) => {
  const digits = value.replace(/\D/g, '').length;
  return PHONE.test(value) && digits >= 9 && digits <= 15;
};

/** What happens next, in the customer's words, for each order status. */
export function nextStep(order: Order) {
  switch (order.status) {
    case 'WAITING_CONTACT':
      return 'Cửa hàng sẽ gọi cho bạn qua số đã để lại để xác nhận kích cỡ, số lượng và giá. Bạn chưa phải trả tiền lúc này.';
    case 'CALLBACK':
      return order.nextContactAt
        ? `Cửa hàng sẽ gọi lại cho bạn khoảng ${new Date(order.nextContactAt).toLocaleString('vi-VN')}.`
        : 'Cửa hàng sẽ gọi lại cho bạn sớm.';
    case 'NEGOTIATING':
      return 'Cửa hàng đang trao đổi với bạn về đơn này.';
    case 'CONFIRMED':
      return 'Đơn đã được xác nhận. Cửa hàng sẽ chuyển đơn cho xưởng in.';
    case 'HANDED_OFF':
      return 'Đơn đã được chuyển cho xưởng in.';
    case 'RECEIVED':
      return 'Xưởng đã tiếp nhận hồ sơ và sẽ bắt đầu sản xuất áo của bạn.';
    case 'IN_PRODUCTION':
      return 'Xưởng đang sản xuất áo theo mẫu và thông số bạn đã chốt.';
    case 'PRODUCED':
      return 'Áo đã sản xuất xong. Xưởng đang chuẩn bị gửi hàng.';
    case 'SHIPPED':
      return 'Xưởng đã gửi hàng. Bạn có thể liên hệ cửa hàng để biết thêm thông tin giao nhận.';
    case 'CANCELLED':
      return 'Đơn đã bị hủy. Nếu cần, bạn hãy liên hệ cửa hàng.';
  }
}

export function orderTone(status: Order['status']) {
  switch (status) {
    case 'CONFIRMED':
    case 'HANDED_OFF':
    case 'RECEIVED':
    case 'PRODUCED':
    case 'SHIPPED':
      return 'success' as const;
    case 'IN_PRODUCTION':
    case 'NEGOTIATING':
      return 'active' as const;
    case 'WAITING_CONTACT':
    case 'CALLBACK':
      return 'pending' as const;
    case 'CANCELLED':
      return 'danger' as const;
  }
}

export function PriceLine({ quote }: { quote: Quote | null }) {
  if (!quote) return <>Cửa hàng sẽ báo giá khi gọi cho bạn</>;
  return (
    <span className="tabular-nums">
      <strong className="font-medium text-foreground">{money(quote.total)}</strong>
      <span className="text-muted-foreground">
        {' '}
        ({quote.quantity} áo × {money(quote.unitPrice)}
        {quote.discountPercent ? `, đã giảm ${quote.discountPercent}%` : ''})
      </span>
    </span>
  );
}

/** After locking: send the order, then show where it stands. There is no online payment. */
export function OrderPanel({ lockedProductId }: { lockedProductId: string }) {
  const { user } = useApp();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [note, setNote] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (user?.role !== 'CUSTOMER') return;
    listOrders()
      .then((orders) => setOrder(orders.find((o) => o.lockedProductId === lockedProductId) ?? null))
      .catch((e: ApiError) => setError(e.message));
  }, [lockedProductId, user?.id, user?.role]);
  useEffect(reload, [reload]);
  useOrderEvents(reload, user?.role === 'CUSTOMER');

  useEffect(() => {
    if (user && !contactName) setContactName(user.name);
    // Only fill it in once, when the user is known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isPhone(phone.trim())) {
      setError('Số điện thoại chưa đúng. Hãy nhập 9 đến 15 chữ số, ví dụ 0912 345 678.');
      return;
    }
    if (contactName.trim().length < 2 || deliveryAddress.trim().length < 5) {
      setError('Hãy nhập tên người nhận và địa chỉ nhận hàng đầy đủ.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setOrder(
        await createOrder({
          lockedProductId,
          phone: phone.trim(),
          contactName: contactName.trim(),
          deliveryAddress: deliveryAddress.trim(),
          note: note.trim() || undefined,
        }),
      );
    } catch (e) {
      const failure = e as ApiError;
      if (failure.code === 'order-exists') {
        const orders = await listOrders().catch(() => []);
        setOrder(orders.find((o) => o.lockedProductId === lockedProductId) ?? null);
      } else {
        setError(failure.message);
      }
    } finally {
      setBusy(false);
    }
  }

  if (order === undefined) {
    return (
      <section className="panel mt-10" aria-label="Đặt hàng">
        {error ? (
          <ErrorNote>{error}</ErrorNote>
        ) : (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        )}
      </section>
    );
  }

  if (order) {
    return (
      <section
        className="mt-10 rounded-md border border-border bg-card p-6 sm:p-8"
        aria-label="Đơn hàng"
        data-testid="order-sent"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-medium tracking-tight text-foreground sm:text-2xl">
            {order.status === 'WAITING_CONTACT'
              ? 'Đã gửi đơn. Bạn chờ cửa hàng gọi nhé.'
              : ORDER_STATUS_LABELS[order.status]}
          </h2>
          <Badge tone={orderTone(order.status)}>{ORDER_STATUS_LABELS[order.status]}</Badge>
        </div>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {nextStep(order)}
        </p>

        <dl className="mt-5 grid gap-2 rounded-md bg-surface-subtle p-4 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Tên người nhận</dt>
          <dd>{order.contactName || user?.name || 'Chưa có tên người nhận'}</dd>
          <dt className="text-muted-foreground">Địa chỉ nhận hàng</dt>
          <dd className="whitespace-pre-line break-words">{order.deliveryAddress || 'Chưa có địa chỉ nhận hàng'}</dd>
          <dt className="text-muted-foreground">Số điện thoại</dt>
          <dd className="font-medium text-foreground tabular-nums">{order.phone}</dd>
          <dt className="text-muted-foreground">Tạm tính</dt>
          <dd>
            <PriceLine quote={order.snapshot.quote} />
          </dd>
        </dl>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href={`/orders/${order.id}`} className={buttonVariants({ size: 'lg' })}>
            Xem đơn hàng
          </Link>
          <Link href="/" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
            Thiết kế áo khác
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      className="mt-10 rounded-md border border-border bg-card p-6 sm:p-8"
      aria-label="Đặt hàng"
      data-testid="order-form"
    >
      <h2 className="text-xl font-medium tracking-tight text-foreground sm:text-2xl">
        Bước cuối: gửi đơn đặt hàng
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Bạn không cần thanh toán online. Sau khi gửi đơn, cửa hàng sẽ gọi cho bạn để xác nhận kích
        cỡ, số lượng và giá rồi mới chuyển đơn cho xưởng in.
      </p>
      {error && <ErrorNote className="mt-4">{error}</ErrorNote>}
      <form onSubmit={submit} className="mt-6 grid max-w-lg gap-4">
        <FieldLabel className="font-medium">
          <span>Số điện thoại *</span>
          <Input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0912 345 678"
            autoComplete="tel"
            className="tabular-nums"
          />
        </FieldLabel>
        <FieldLabel className="font-medium">
          <span>Tên người nhận *</span>
          <Input
            required minLength={2}
            value={contactName}
            maxLength={120}
            onChange={(e) => setContactName(e.target.value)}
            autoComplete="name"
          />
        </FieldLabel>
        <FieldLabel className="font-medium">
          <span>Địa chỉ nhận hàng *</span>
          <Textarea required minLength={5} maxLength={500} rows={3} autoComplete="street-address" value={deliveryAddress} onChange={event => setDeliveryAddress(event.target.value)} placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố…" />
        </FieldLabel>
        <FieldLabel className="font-medium">
          <span>Ghi chú cho cửa hàng</span>
          <Textarea
            rows={3}
            value={note}
            maxLength={3000}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: gọi sau 18 giờ, cần áo trước ngày 15"
          />
        </FieldLabel>
        <div className="pt-1">
          <Button type="submit" size="lg" disabled={busy || !phone.trim() || !contactName.trim() || !deliveryAddress.trim()}>
            {busy ? 'Đang gửi…' : 'Gửi đơn đặt hàng'}
          </Button>
        </div>
      </form>
    </section>
  );
}
