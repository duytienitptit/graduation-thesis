'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { PageTitle, time } from '@/components/admin-ui';
import { ErrorNote } from '@/components/error-note';
import { Button, buttonVariants } from '@/components/ui/button';
import { WorkshopBadge } from '@/components/workshop-desk';
import { listWorkshopOrders, WorkshopOverview } from '@/lib/admin-api';
import { colourFromDesign, orderCode, OrderStatus, WORKSHOP_STATUSES } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

const LABELS: Partial<Record<OrderStatus, string>> = {
  HANDED_OFF: 'Chờ tiếp nhận',
  RECEIVED: 'Đã tiếp nhận',
  IN_PRODUCTION: 'Đang sản xuất',
  PRODUCED: 'Chờ gửi hàng',
  SHIPPED: 'Đã gửi hàng',
};

export function AdminWorkshop() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('oldest');
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<WorkshopOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => setRefresh((value) => value + 1), []);
  useOrderEvents(reload);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    listWorkshopOrders({ page, status, search, sort })
      .then((result) => {
        if (current) setData(result);
      })
      .catch((failure: Error) => {
        if (current) setError(failure.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [page, status, search, sort, refresh]);

  // Search as the admin types, like /workshop, once typing pauses.
  useEffect(() => {
    const next = input.trim();
    if (next === search) return;
    const timer = setTimeout(() => {
      setSearch(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [input, search]);

  function clear() {
    setInput('');
    setSearch('');
    setStatus('');
    setPage(1);
  }

  const all = WORKSHOP_STATUSES.reduce((total, key) => total + (data?.counts[key] ?? 0), 0);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Đơn xưởng"
        text="Các đơn đã bàn giao: tiếp nhận, sản xuất, hoàn tất và gửi hàng."
      />

      <div className="mb-6">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Lọc đơn xưởng theo công đoạn"
        >
          {(['', ...WORKSHOP_STATUSES] as const).map((key) => (
            <Button
              key={key}
              size="sm"
              variant={status === key ? 'default' : 'outline'}
              aria-pressed={status === key}
              onClick={() => {
                setStatus(key);
                setPage(1);
              }}
            >
              {key ? LABELS[key] : 'Tất cả'}{' '}
              <span className="tabular-nums">
                {data ? (key ? (data.counts[key] ?? 0) : all) : '—'}
              </span>
            </Button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(event) => event.preventDefault()}
        className="mb-5 flex flex-wrap items-end gap-3"
      >
        <label className="grid min-w-0 flex-1 basis-64 gap-2">
          <span className="text-sm font-medium">Tìm đơn xưởng</span>
          <input
            type="search"
            maxLength={120}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Mã đơn, sản phẩm, tên khách hoặc số điện thoại…"
          />
        </label>
        <label className="grid gap-2 max-sm:w-full">
          <span className="text-sm font-medium">Sắp xếp</span>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="oldest">Cập nhật lâu nhất trước</option>
            <option value="newest">Cập nhật mới nhất trước</option>
          </select>
        </label>
        {(status || search) && (
          <Button variant="outline" type="button" onClick={clear}>
            Bỏ bộ lọc
          </Button>
        )}
      </form>

      {error && (
        <div className="mb-5">
          <ErrorNote>{error}</ErrorNote>
          <Button variant="outline" className="mt-3" onClick={reload}>
            Thử tải lại
          </Button>
        </div>
      )}
      {loading && (
        <p role="status" className="mb-4 text-sm text-muted-foreground">
          Đang cập nhật danh sách đơn xưởng…
        </p>
      )}
      {data && !error && (
        <div aria-busy={loading}>
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            {data.total} đơn{search && <> với từ khóa “{search}”</>}
            {status && <> · {LABELS[status]}</>}
          </p>
          {!data.items.length ? (
            <section className="rounded-md border border-border p-8 text-center">
              <h2 className="text-lg font-medium">
                {status || search
                  ? 'Không có đơn phù hợp'
                  : page > 1
                    ? 'Không có đơn ở trang này'
                    : 'Chưa có đơn bàn giao cho xưởng'}
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
                {status || search
                  ? 'Thử từ khóa khác hoặc bỏ bộ lọc để xem các đơn đã bàn giao.'
                  : 'Sau khi xác nhận và bàn giao tại mục Đơn hàng, bạn có thể theo dõi tiến độ tại đây.'}
              </p>
              {page > 1 && (
                <Button className="mt-4" variant="outline" onClick={() => setPage(1)}>
                  Về trang đầu
                </Button>
              )}
            </section>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {data.items.map((order) => (
                <li
                  key={order.id}
                  className="grid items-start gap-5 p-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/admin/workshop/${order.id}`}
                      className="font-medium break-words underline-offset-4 hover:underline"
                    >
                      {order.snapshot.product.name}
                    </Link>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {orderCode(order)} · {order.snapshot.quantity} áo · Size {order.snapshot.size}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {colourFromDesign(order.snapshot)
                        ? 'Màu theo thiết kế'
                        : order.snapshot.colour.name}{' '}
                      · {order.snapshot.material.name}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                      Bàn giao: {time(order.handedOffAt) || 'Chưa ghi nhận thời gian'}
                    </p>
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium break-words">
                      {order.contactName || order.customer?.name || 'Chưa có tên liên hệ'}
                    </p>
                    <p className="mt-1 text-muted-foreground">{order.phone}</p>
                    <p className="mt-2 whitespace-pre-line break-words text-muted-foreground">
                      {order.deliveryAddress || 'Chưa có địa chỉ nhận hàng'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <WorkshopBadge status={order.status} />
                    <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                      Cập nhật: {time(order.lastWorkshopUpdate?.createdAt ?? order.updatedAt)}
                    </p>
                    {order.lastWorkshopUpdate?.actor && (
                      <p className="mt-1 text-sm">{order.lastWorkshopUpdate.actor.name}</p>
                    )}
                    {order.lastWorkshopUpdate?.note && (
                      <p className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">
                        {order.lastWorkshopUpdate.note}
                      </p>
                    )}
                  </div>
                  <Link
                    className={buttonVariants({
                      variant: 'outline',
                      className: 'justify-self-start',
                    })}
                    href={`/admin/workshop/${order.id}`}
                    aria-label={`Theo dõi đơn ${orderCode(order)}`}
                  >
                    Theo dõi
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(pages > 1 || page > 1) && (
            <nav
              className="mt-5 flex flex-wrap items-center gap-3"
              aria-label="Phân trang đơn xưởng"
            >
              <Button
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => value - 1)}
              >
                Trước
              </Button>
              <span className="text-sm tabular-nums">
                Trang {page}/{pages}
              </span>
              <Button
                variant="outline"
                disabled={page >= pages || loading}
                onClick={() => setPage((value) => value + 1)}
              >
                Tiếp
              </Button>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
