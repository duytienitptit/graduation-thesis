'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { nextStep, PriceLine } from '@/components/order-panel';
import {
  ApiError,
  getOrder,
  ORDER_EVENT_LABELS,
  ORDER_STATUS_LABELS,
  OrderDetail,
} from '@/lib/api';
import { useUser } from '@/lib/use-user';

const VIEW_LABELS: Record<string, string> = {
  FRONT: 'Mặt trước',
  BACK: 'Mặt sau',
  CLOSE_UP: 'Cận cảnh',
};

/** One order: where it stands, what was ordered, the locked images and what happened. */
export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { user, error: userError } = useUser();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== 'CUSTOMER') return;
    getOrder(id)
      .then(setOrder)
      .catch((e: ApiError) =>
        setError(e.status === 404 ? 'Không tìm thấy đơn hàng này.' : e.message),
      );
  }, [user, id]);

  const time = (value: string) => new Date(value).toLocaleString('vi-VN');

  return (
    <div className="mx-auto max-w-4xl">
      {userError && <ErrorNote>{userError}</ErrorNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
      <Link href="/orders" className="text-sm text-muted-foreground hover:underline">
        ← Đơn hàng của tôi
      </Link>

      {order && (
        <>
          <h1 className="mt-3 text-4xl font-extrabold">
            {order.snapshot.product.name}, {order.snapshot.colour.name.toLowerCase()}
          </h1>

          <section className="panel mt-6" aria-label="Trạng thái đơn" data-testid="order-status">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {ORDER_STATUS_LABELS[order.status]}
            </p>
            <p className="mt-2">{nextStep(order)}</p>
          </section>

          <section className="panel mt-6" aria-label="Thông tin đơn">
            <dl className="grid gap-2 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted-foreground">Chất liệu</dt>
              <dd>{order.snapshot.material.name}</dd>
              <dt className="text-muted-foreground">Kích cỡ</dt>
              <dd>{order.snapshot.size}</dd>
              <dt className="text-muted-foreground">Số lượng</dt>
              <dd>{order.snapshot.quantity} áo</dd>
              <dt className="text-muted-foreground">{order.status === 'CONFIRMED' || order.status === 'HANDED_OFF' || order.status === 'RECEIVED' ? 'Giá đã chốt' : 'Tạm tính'}</dt>
              <dd>
                <PriceLine quote={order.snapshot.quote} />
              </dd>
              <dt className="text-muted-foreground">Số điện thoại</dt>
              <dd>{order.phone}</dd>
              {order.contactName && (
                <>
                  <dt className="text-muted-foreground">Người nhận cuộc gọi</dt>
                  <dd>{order.contactName}</dd>
                </>
              )}
              {order.note && (
                <>
                  <dt className="text-muted-foreground">Ghi chú</dt>
                  <dd className="whitespace-pre-line">{order.note}</dd>
                </>
              )}
            </dl>
            <p className="mt-4 text-sm">
              <Link href={`/design/${order.design.sessionId}`} className="underline">
                Xem lại thiết kế
              </Link>
            </p>
          </section>

          {!!order.design.views.length && (
            <ul className="mt-6 grid gap-4 sm:grid-cols-3">
              {order.design.views.map((view, i) => (
                <li key={i} className="panel !p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={view.imageUrl} alt={VIEW_LABELS[view.type] ?? view.description ?? 'Góc thêm'} className="aspect-square w-full object-cover" />
                  <p className="mt-2 text-sm font-medium">{VIEW_LABELS[view.type] ?? view.description ?? 'Góc thêm'}</p>
                </li>
              ))}
            </ul>
          )}

          <section className="mt-8" aria-label="Lịch sử đơn">
            <h2 className="text-xl font-bold">Lịch sử</h2>
            <ol className="mt-3 border-l border-mist pl-4">
              {order.events.map((event) => (
                <li key={event.id} className="py-2">
                  <span className="font-medium">{ORDER_EVENT_LABELS[event.action]}</span>
                  <span className="ml-3 text-sm text-muted-foreground">{time(event.createdAt)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
