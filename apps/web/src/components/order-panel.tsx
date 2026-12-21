'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DepositPanel, DepositReceipt } from '@/components/deposit-panel';
import { useOrderEvents } from '@/lib/use-order-events';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import {
  ApiError,
  AppliedDiscount,
  getDeposit,
  getOrder,
  listOrders,
  DepositState,
  CheckoutDetails,
  money,
  Order,
  orderCode,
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
      switch (order.customerCheck) {
        case 'WAITING':
          return 'Cửa hàng đã nhận cọc. Bạn hãy xem lại đơn và bấm "Đơn đúng, xác nhận" để đơn được chuyển cho xưởng mà không cần gọi.';
        case 'CONFIRMED':
          return 'Bạn đã xác nhận đơn. Cửa hàng sẽ kiểm tra lần cuối rồi chuyển cho xưởng in.';
        case 'OVERDUE':
          return 'Cửa hàng sẽ gọi qua số bạn để lại để xác nhận đơn. Bạn vẫn có thể tự xác nhận trong trang đơn hàng.';
        default:
          return 'Đơn đã được gửi tới quản lí. Cửa hàng sẽ gọi qua số bạn để lại để xác nhận thông tin trước khi bàn giao cho xưởng.';
      }
    case 'CALLBACK':
      return order.nextContactAt
        ? `Cửa hàng sẽ gọi lại cho bạn khoảng ${new Date(order.nextContactAt).toLocaleString('vi-VN')}.`
        : 'Cửa hàng sẽ gọi lại cho bạn sớm.';
    case 'NEGOTIATING':
      return order.customerCheck === 'CHANGES'
        ? 'Bạn đã báo cần sửa. Cửa hàng sẽ gọi qua số bạn để lại để sửa đơn cùng bạn.'
        : 'Cửa hàng đang trao đổi với bạn về đơn này.';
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
      return order.depositPaidAt
        ? 'Đơn đã hủy. Khoản cọc đã được ghi nhận; vui lòng liên hệ cửa hàng để xử lí khoản cọc.'
        : 'Đơn đã bị hủy. Nếu cần, bạn hãy liên hệ cửa hàng.';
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

export function PriceLine({ quote, coupon }: { quote: Quote | null; coupon?: AppliedDiscount }) {
  if (!quote) return <>Cửa hàng sẽ báo giá khi gọi cho bạn</>;
  return (
    <span className="tabular-nums">
      <strong className="font-medium text-foreground">{money(quote.total)}</strong>
      <span className="text-muted-foreground">
        {' '}
        ({quote.quantity} áo · {money(quote.unitPrice)}/áo bình quân
        {quote.discountPercent ? `, đã giảm ${quote.discountPercent}%` : ''})
      </span>
      {coupon && (
        <span className="mt-1 block break-words text-sm text-muted-foreground">
          Mã {coupon.code}: −{money(coupon.discountAmount)}
        </span>
      )}
    </span>
  );
}

/** Payment confirmation creates the order on the server, even if the customer closes the page. */
export function OrderPanel({
  lockedProductId,
  designId,
}: {
  lockedProductId: string;
  designId: string;
}) {
  const { user } = useApp();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [note, setNote] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [checkoutStarted, setCheckoutStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (user?.role !== 'CUSTOMER') return;
    getDeposit(lockedProductId)
      .then(async (deposit) => {
        if (deposit.orderId) {
          setOrder(await getOrder(deposit.orderId));
          return;
        }
        setOrder((previous) => previous ?? null);
        // A returning customer gets the phone and address of their latest order filled in,
        // unless the form already holds a draft or the deposit's saved details.
        const orders = await listOrders().catch(() => [] as Order[]);
        const last = [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        if (last) {
          setPhone((current) => current || last.phone);
          setDeliveryAddress((current) => current || last.deliveryAddress);
          if (last.contactName) setContactName((current) => current || last.contactName);
        }
      })
      .catch((e: ApiError) => setError(e.message));
  }, [lockedProductId, user?.id, user?.role]);
  useEffect(reload, [reload]);
  useOrderEvents(reload, user?.role === 'CUSTOMER');

  useEffect(() => {
    if (!user) return;
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(`faxtech-checkout-${lockedProductId}`) ?? '{}',
      );
      setPhone(typeof saved.phone === 'string' ? saved.phone : '');
      setContactName(typeof saved.contactName === 'string' ? saved.contactName : user.name);
      setDeliveryAddress(typeof saved.deliveryAddress === 'string' ? saved.deliveryAddress : '');
      setNote(typeof saved.note === 'string' ? saved.note : '');
    } catch {
      setContactName(user.name);
    }
  }, [lockedProductId, user?.id]);

  function beforePay(): CheckoutDetails | null {
    if (
      !isPhone(phone.trim()) ||
      contactName.trim().length < 2 ||
      deliveryAddress.trim().length < 5
    ) {
      setError('Hãy nhập đủ tên người nhận, số điện thoại và địa chỉ trước khi đặt cọc.');
      return null;
    }
    const details = {
      phone: phone.trim(),
      contactName: contactName.trim(),
      deliveryAddress: deliveryAddress.trim(),
      note: note.trim(),
    };
    try {
      sessionStorage.setItem(`faxtech-checkout-${lockedProductId}`, JSON.stringify(details));
    } catch {
      /* Optional local draft only. */
    }
    setError(null);
    return details;
  }

  const onDeposit = useCallback(
    (deposit: DepositState) => {
      setCheckoutStarted(
        ['CREATING', 'PENDING'].includes(deposit.status) ||
          (deposit.status === 'PAID' && !!deposit.orderId),
      );
      if (deposit.checkoutDetails && !deposit.needsDetails) {
        setPhone(deposit.checkoutDetails.phone);
        setContactName(deposit.checkoutDetails.contactName);
        setDeliveryAddress(deposit.checkoutDetails.deliveryAddress);
        setNote(deposit.checkoutDetails.note ?? '');
      }
      if (deposit.orderId) {
        getOrder(deposit.orderId)
          .then(setOrder)
          .catch(() => setError('Đã nhận cọc. Chưa tải được đơn hàng; hãy tải lại trang để xem.'));
        try {
          sessionStorage.removeItem(`faxtech-checkout-${lockedProductId}`);
        } catch {
          /* Optional local draft only. */
        }
      }
    },
    [lockedProductId],
  );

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
              ? order.depositPaidAt
                ? 'Đã nhận cọc và chuyển đơn cho quản lí'
                : 'Đã gửi đơn. Bạn chờ cửa hàng gọi nhé.'
              : ORDER_STATUS_LABELS[order.status]}
          </h2>
          <Badge tone={orderTone(order.status)}>{ORDER_STATUS_LABELS[order.status]}</Badge>
        </div>

        <p className="mt-3 break-words text-sm">
          Mã đơn: <strong className="font-medium tabular-nums">{orderCode(order)}</strong>
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {nextStep(order)}
        </p>

        <dl className="mt-5 grid gap-2 rounded-md bg-surface-subtle p-4 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Tên người nhận</dt>
          <dd>{order.contactName || user?.name || 'Chưa có tên người nhận'}</dd>
          <dt className="text-muted-foreground">Địa chỉ nhận hàng</dt>
          <dd className="whitespace-pre-line break-words">
            {order.deliveryAddress || 'Chưa có địa chỉ nhận hàng'}
          </dd>
          <dt className="text-muted-foreground">Số điện thoại</dt>
          <dd className="font-medium text-foreground tabular-nums">{order.phone}</dd>
          <dt className="text-muted-foreground">Tạm tính</dt>
          <dd>
            <PriceLine quote={order.snapshot.quote} coupon={order.snapshot.coupon} />
          </dd>
        </dl>

        <DepositReceipt
          amount={order.depositAmount}
          total={order.snapshot.quote?.total}
          paidAt={order.depositPaidAt}
          transactionId={order.depositTransId}
        />
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link
            href={`/orders/${order.id}${order.customerCheck === 'WAITING' || order.customerCheck === 'OVERDUE' ? '#xac-nhan' : ''}`}
            className={buttonVariants({ size: 'lg' })}
          >
            {order.customerCheck === 'WAITING' || order.customerCheck === 'OVERDUE'
              ? 'Xem và xác nhận đơn'
              : 'Xem đơn hàng'}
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
        Thông tin nhận hàng
      </h2>
      {error && <ErrorNote className="mt-4">{error}</ErrorNote>}
      <form onSubmit={(event) => event.preventDefault()} className="mt-6 grid max-w-2xl gap-4">
        <FieldLabel className="font-medium">
          <span>Số điện thoại *</span>
          <Input
            type="tel"
            required
            readOnly={checkoutStarted}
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
            readOnly={checkoutStarted}
            required
            minLength={2}
            value={contactName}
            maxLength={120}
            onChange={(e) => setContactName(e.target.value)}
            autoComplete="name"
          />
        </FieldLabel>
        <FieldLabel className="font-medium">
          <span>Địa chỉ nhận hàng *</span>
          <Textarea
            readOnly={checkoutStarted}
            required
            minLength={5}
            maxLength={500}
            rows={3}
            autoComplete="street-address"
            value={deliveryAddress}
            onChange={(event) => setDeliveryAddress(event.target.value)}
            placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố…"
          />
        </FieldLabel>
        <FieldLabel className="font-medium">
          <span>Ghi chú cho cửa hàng</span>
          <Textarea
            readOnly={checkoutStarted}
            rows={3}
            value={note}
            maxLength={3000}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: gọi sau 18 giờ, cần áo trước ngày 15"
          />
        </FieldLabel>
        {checkoutStarted && (
          <p className="text-sm text-muted-foreground">
            Thông tin nhận hàng đã được lưu cùng yêu cầu cọc. Nếu cần thay đổi, hãy báo cửa hàng khi
            xác nhận đơn.
          </p>
        )}
        <DepositPanel
          lockedProductId={lockedProductId}
          designId={designId}
          beforePay={beforePay}
          onChange={onDeposit}
        />
      </form>
    </section>
  );
}
