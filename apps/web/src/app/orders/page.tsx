'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { buttonVariants } from '@/components/ui/button';
import { ApiError, listOrders, money, Order, ORDER_STATUS_LABELS } from '@/lib/api';
import { useUser } from '@/lib/use-user';

/** The customer's orders, newest first; the shell's sidebar links here. */
export default function OrdersPage() {
  const { user, error: userError } = useUser();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== 'CUSTOMER') return;
    listOrders()
      .then(setOrders)
      .catch((e: ApiError) => setError(e.message));
  }, [user]);

  return (
    <div className="mx-auto max-w-4xl">
      {userError && <ErrorNote>{userError}</ErrorNote>}

      {user?.role === 'CUSTOMER' && (
        <>
          <h1 className="overprint text-6xl font-extrabold sm:text-7xl">Đơn hàng</h1>
          <p className="mt-3 text-muted-foreground">
            Mỗi đơn được cửa hàng gọi điện xác nhận trước khi chuyển cho xưởng in.
          </p>

          {error && <ErrorNote>{error}</ErrorNote>}

          {orders?.length === 0 && (
            <div className="mt-8">
              <p className="text-muted-foreground">
                Bạn chưa có đơn nào. Chốt một thiết kế rồi gửi đơn để cửa hàng gọi cho bạn.
              </p>
              <Link href="/designs" className={`${buttonVariants({ size: 'lg' })} mt-4`}>
                Xem thiết kế của tôi
              </Link>
            </div>
          )}

          {!!orders?.length && (
            <ul className="mt-8 divide-y divide-mist border-y border-mist">
              {orders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-1 py-4 outline-none transition-colors hover:bg-white focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="flex items-center gap-3 font-medium">
                      <span
                        aria-hidden
                        className="size-4 rounded-full border border-mist"
                        style={{ background: order.snapshot.colour.hex }}
                      />
                      {order.snapshot.product.name}, {order.snapshot.colour.name.toLowerCase()}, size{' '}
                      {order.snapshot.size} × {order.snapshot.quantity}
                    </span>
                    <span className="flex items-center gap-4 text-sm">
                      {order.snapshot.quote && <span>{money(order.snapshot.quote.total)}</span>}
                      <span className="text-muted-foreground">{ORDER_STATUS_LABELS[order.status]}</span>
                    </span>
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
