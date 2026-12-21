'use client';

import { ColourName, colourSuffix } from '@/components/colour-name';
import { MemberList } from '@/components/kit-roster';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useOrderEvents } from '@/lib/use-order-events';
import { DepositReceipt } from '@/components/deposit-panel';
import { ProductionProgress } from '@/components/production-progress';
import { ErrorNote } from '@/components/error-note';
import { nextStep, orderTone, PriceLine } from '@/components/order-panel';
import { CustomerOrderCheck } from '@/components/order-check';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ApiError,
  getOrder,
  orderCode,
  ORDER_EVENT_LABELS,
  ORDER_STATUS_LABELS,
  OrderDetail,
} from '@/lib/api';
import { useUser } from '@/lib/use-user';
import { hasLogo, viewLabel } from '@/lib/views';

/** One order: where it stands, what was ordered, the locked images and what happened. */
export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { user, error: userError } = useUser();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (user?.role !== 'CUSTOMER') return;
    setError(null);
    getOrder(id)
      .then(setOrder)
      .catch((e: ApiError) =>
        setError(e.status === 404 ? 'Không tìm thấy đơn hàng này.' : e.message),
      );
  }, [user?.id, user?.role, id]);
  useEffect(reload, [reload]);
  useOrderEvents(reload, user?.role === 'CUSTOMER');

  const time = (value: string) => new Date(value).toLocaleString('vi-VN');

  return (
    <div className="mx-auto max-w-5xl pb-16">
      {userError && <ErrorNote>{userError}</ErrorNote>}
      {error && <ErrorNote>{error}</ErrorNote>}

      <Link
        href="/orders"
        className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>Đơn hàng của tôi</span>
      </Link>

      {!order && !error && (
        <div className="mt-4 space-y-4">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-28 w-full rounded-md" />
          <Skeleton className="h-48 w-full rounded-md" />
        </div>
      )}

      {order && (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
              {order.snapshot.product.name}
              {colourSuffix(order.snapshot)}
            </h1>
            <Link
              href={`/design/${order.design.sessionId}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              Xem lại thiết kế
            </Link>
          </div>
          <p className="mt-2 break-words text-sm text-muted-foreground">
            Mã đơn:{' '}
            <strong className="font-medium text-foreground tabular-nums">{orderCode(order)}</strong>
          </p>

          <section
            className="mt-6 rounded-md border border-border bg-surface-subtle p-5 sm:p-6"
            aria-label="Trạng thái đơn"
            data-testid="order-status"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={orderTone(order.status)}>{ORDER_STATUS_LABELS[order.status]}</Badge>
            </div>
            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-foreground">
              {nextStep(order)}
            </p>
          </section>

          <CustomerOrderCheck order={order} onChange={reload} />

          <DepositReceipt
            amount={order.depositAmount}
            total={order.snapshot.quote?.total}
            paidAt={order.depositPaidAt}
            transactionId={order.depositTransId}
          />
          <ProductionProgress status={order.status} />

          <section
            className="mt-6 rounded-md border border-border bg-card p-5 sm:p-6"
            aria-label="Thông tin đơn"
          >
            <h2 className="mb-4 text-lg font-medium tracking-tight text-foreground">
              Chi tiết đơn đặt hàng
            </h2>
            <dl className="grid gap-2.5 text-sm sm:grid-cols-[11rem_1fr]">
              <dt className="text-muted-foreground">Màu vải</dt>
              <dd className="font-medium text-foreground">
                <ColourName spec={order.snapshot} />
              </dd>
              <dt className="text-muted-foreground">Chất liệu</dt>
              <dd className="text-foreground">{order.snapshot.material.name}</dd>
              <dt className="text-muted-foreground">Kích cỡ</dt>
              <dd className="text-foreground tabular-nums">
                {order.snapshot.size}
                {order.snapshot.members && <MemberList members={order.snapshot.members} />}
              </dd>
              <dt className="text-muted-foreground">Số lượng</dt>
              <dd className="text-foreground tabular-nums">{order.snapshot.quantity} áo</dd>
              <dt className="text-muted-foreground">
                {order.status === 'CONFIRMED' ||
                order.status === 'HANDED_OFF' ||
                order.status === 'RECEIVED' ||
                order.status === 'IN_PRODUCTION' ||
                order.status === 'PRODUCED' ||
                order.status === 'SHIPPED'
                  ? 'Giá đã chốt'
                  : 'Tạm tính'}
              </dt>
              <dd>
                <PriceLine quote={order.snapshot.quote} coupon={order.snapshot.coupon} />
              </dd>
              <dt className="text-muted-foreground">Số điện thoại</dt>
              <dd className="font-medium text-foreground tabular-nums">{order.phone}</dd>
              {order.contactName && (
                <>
                  <dt className="text-muted-foreground">Tên người nhận</dt>
                  <dd className="text-foreground">{order.contactName}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Địa chỉ nhận hàng</dt>
              <dd className="whitespace-pre-line break-words text-foreground">
                {order.deliveryAddress || 'Chưa có địa chỉ nhận hàng'}
              </dd>
              {order.note && (
                <>
                  <dt className="text-muted-foreground">Ghi chú</dt>
                  <dd className="whitespace-pre-line text-foreground">{order.note}</dd>
                </>
              )}
            </dl>
          </section>

          {!!order.design.views.length && (
            <section className="mt-8" aria-label="Ảnh đã chốt">
              <h2 className="mb-4 text-lg font-medium tracking-tight text-foreground">
                Các góc đã chốt
              </h2>
              <ul className="grid gap-4 sm:grid-cols-3">
                {order.design.views.map((view, i) => {
                  const label = viewLabel(view, hasLogo(order.design.answers));
                  return (
                    <li key={i}>
                      <div className="aspect-square overflow-hidden rounded-sm bg-surface-stone p-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={view.imageUrl} alt={label} className="size-full object-contain" />
                      </div>
                      <p className="mt-2.5 text-sm font-medium text-foreground">{label}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="mt-10" aria-label="Lịch sử đơn">
            <h2 className="mb-3 text-lg font-medium tracking-tight text-foreground">Lịch sử</h2>
            <ol className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              {order.events.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm sm:px-5"
                >
                  <span className="font-medium text-foreground">
                    {ORDER_EVENT_LABELS[event.action]}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {time(event.createdAt)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
