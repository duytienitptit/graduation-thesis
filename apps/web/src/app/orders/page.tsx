'use client';

import { colourSuffix } from '@/components/colour-name';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useOrderEvents } from '@/lib/use-order-events';
import { Heading } from '@/components/common';
import { ColouredShirtPreview } from '@/components/shirt-preview';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { orderTone } from '@/components/order-panel';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ApiError,
  colourFromDesign,
  listOrders,
  money,
  orderCode,
  Order,
  ORDER_STATUS_LABELS,
} from '@/lib/api';
import { useUser } from '@/lib/use-user';

/** The customer's orders, newest first; the shell header links here. */
/** The approved front of the design, or the plain shirt when it has none or its link fails. */
function OrderThumb({ order }: { order: Order }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="size-14 shrink-0 overflow-hidden rounded-xs bg-surface-stone">
      {order.imageUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
        <img
          src={order.imageUrl}
          alt=""
          onError={() => setBroken(true)}
          className="size-full object-contain"
        />
      ) : (
        <ColouredShirtPreview
          shirtType={order.snapshot.product.shirtType}
          colourHex={colourFromDesign(order.snapshot) ? '#e7e5e4' : order.snapshot.colour.hex}
        />
      )}
    </div>
  );
}

function CustomerOrders() {
  const { user } = useUser();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (user?.role !== 'CUSTOMER') return;
    setError(null);
    listOrders()
      .then(setOrders)
      .catch((e: ApiError) => setError(e.message));
  }, [user?.id, user?.role]);
  useEffect(reload, [reload]);
  useOrderEvents(reload, user?.role === 'CUSTOMER');

  return (
    <div className="mx-auto max-w-5xl pb-16">
      {user?.role === 'CUSTOMER' && (
        <>
          <Heading
            title="Đơn hàng"
            text="Sau khi cọc, bạn xác nhận đơn ở đây hoặc qua email. Cửa hàng chỉ gọi khi bạn cần sửa hoặc chưa trả lời sau 1 ngày."
          />

          {error && <ErrorNote className="mb-6">{error}</ErrorNote>}

          {orders === null && !error && (
            <div className="space-y-3">
              {[0, 1, 2].map((slot) => (
                <Skeleton key={slot} className="h-20 w-full rounded-md" />
              ))}
            </div>
          )}

          {orders?.length === 0 && (
            <EmptyState
              title="Bạn chưa có đơn nào"
              description="Chốt một thiết kế rồi gửi đơn để cửa hàng gọi cho bạn."
              action={
                <Link href="/designs" className={buttonVariants({ size: 'lg' })}>
                  Xem thiết kế của tôi
                </Link>
              }
            />
          )}

          {!!orders?.length && (
            <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              {orders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="group flex flex-wrap items-center justify-between gap-4 p-4 transition-colors outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:flex-nowrap sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                      <OrderThumb order={order} />
                      <div className="min-w-0">
                        <p className="mb-1 break-words text-sm font-medium tabular-nums">
                          {orderCode(order)}
                        </p>
                        <p className="truncate text-base font-medium text-foreground tabular-nums">
                          {order.snapshot.product.name}
                          {colourSuffix(order.snapshot)}
                          {order.snapshot.size ? `, size ${order.snapshot.size}` : ''} ×{' '}
                          {order.snapshot.quantity}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums sm:text-sm">
                          {order.snapshot.material.name}
                          {order.snapshot.quote ? ` · ${money(order.snapshot.quote.total)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <Badge tone={orderTone(order.status)}>
                        {ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                      <ChevronRight
                        aria-hidden="true"
                        className="hidden size-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 sm:block"
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return <RoleGate roles={['CUSTOMER']}>{() => <CustomerOrders />}</RoleGate>;
}
