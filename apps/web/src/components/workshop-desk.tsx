'use client';

import { ColourName } from '@/components/colour-name';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Download, PackageOpen, Search } from 'lucide-react';
import { downloadRosterCsv, MemberList } from '@/components/kit-roster';
import { Badge, PageTitle, NumberedPager, time } from '@/components/admin-ui';
import { ErrorNote } from '@/components/error-note';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  ACTION_LABELS,
  actionsFor,
  DeskOrderDetail,
  listWorkshopOrders,
  WorkshopOverview,
  OrderActionName,
} from '@/lib/admin-api';
import { orderCode, OrderStatus, WORKSHOP_STATUSES } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

const STAGES: Partial<
  Record<
    OrderStatus,
    { label: string; title: string; help: string; next: string; tone: 'amber' | 'green' }
  >
> = {
  HANDED_OFF: {
    label: 'Chờ tiếp nhận',
    title: 'Kiểm tra hồ sơ để tiếp nhận đơn',
    help: 'Xem thông số, ghi chú bàn giao và đủ 3 góc thiết kế bên dưới. Khi hồ sơ đã đầy đủ, hãy tiếp nhận đơn.',
    next: 'Kiểm tra hồ sơ và tiếp nhận đơn',
    tone: 'amber',
  },
  RECEIVED: {
    label: 'Đã tiếp nhận',
    title: 'Đơn đã sẵn sàng để sản xuất',
    help: 'Chuẩn bị áo, vật tư và mẫu in theo hồ sơ đã chốt. Cập nhật khi xưởng thực sự bắt đầu sản xuất.',
    next: 'Chuẩn bị và bắt đầu sản xuất',
    tone: 'amber',
  },
  IN_PRODUCTION: {
    label: 'Đang sản xuất',
    title: 'Cập nhật khi sản xuất hoàn tất',
    help: 'Sản xuất theo mẫu đã chốt. Kiểm tra chất lượng và đủ số lượng trước khi xác nhận hoàn tất.',
    next: 'Kiểm tra chất lượng và số lượng',
    tone: 'amber',
  },
  PRODUCED: {
    label: 'Chờ gửi hàng',
    title: 'Sản xuất xong, chờ gửi hàng',
    help: 'Kiểm tra đóng gói. Sau khi đã bàn giao hàng để vận chuyển, hãy xác nhận và ghi lại thông tin gửi hàng.',
    next: 'Đóng gói và gửi hàng',
    tone: 'green',
  },
  SHIPPED: {
    label: 'Đã gửi hàng',
    title: 'Xưởng đã gửi hàng',
    help: 'Công việc của xưởng đã hoàn tất. Bạn có thể xem lại hồ sơ và các lần cập nhật trong lịch sử sản xuất.',
    next: 'Xem lại hồ sơ và lịch sử',
    tone: 'green',
  },
};

export const WORKSHOP_ACTION_HELP: Partial<
  Record<OrderActionName, { result: string; example: string }>
> = {
  RECEIVE: {
    result: 'Đơn sẽ chuyển sang Đã tiếp nhận. Chỉ xác nhận khi xưởng đã nhận đủ hồ sơ.',
    example: 'Ví dụ: Đã kiểm tra đủ 3 ảnh, màu áo và số lượng.',
  },
  START_PRODUCTION: {
    result:
      'Đơn sẽ chuyển sang Đang sản xuất. Khách hàng và chăm sóc khách hàng sẽ thấy tiến độ mới.',
    example: 'Ví dụ: Bắt đầu in 20 áo, đã chuẩn bị đủ vật tư.',
  },
  COMPLETE_PRODUCTION: {
    result: 'Đơn sẽ chuyển sang Đã sản xuất xong và chờ gửi hàng.',
    example: 'Ví dụ: Đã kiểm tra đủ số lượng, mẫu in và chất lượng.',
  },
  SHIP: {
    result:
      'Đơn sẽ chuyển sang Đã gửi hàng. Hãy xác nhận sau khi hàng đã được bàn giao để vận chuyển.',
    example: 'Ghi ngày gửi, đơn vị vận chuyển hoặc mã vận đơn nếu có.',
  },
};

export function WorkshopBadge({ status }: { status: OrderStatus }) {
  const stage = STAGES[status];
  return stage ? <Badge tone={stage.tone}>{stage.label}</Badge> : null;
}

export function WorkshopOrderList({ basePath }: { basePath: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('oldest');
  const [data, setData] = useState<WorkshopOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh((value) => value + 1), []);
  useOrderEvents(reload);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    listWorkshopOrders({ page, status, search: search.trim(), sort }, true)
      .then((result) => {
        if (!current) return;
        const last = Math.max(1, Math.ceil(result.total / result.pageSize));
        if (page > last) {
          setPage(last);
          return;
        }
        setData(result);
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
  const rows = data?.items;
  const filtered = !!status || !!search.trim();
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const all = WORKSHOP_STATUSES.reduce((sum, key) => sum + (data?.counts[key] ?? 0), 0);

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Đơn sản xuất"
        text="Mở đơn để kiểm tra mẫu in, tiếp nhận và cập nhật từng công đoạn cho đến khi gửi hàng."
      />

      <div className="mb-6">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo công đoạn">
          {(['', ...WORKSHOP_STATUSES] as const).map((key) => (
            <Button
              key={key}
              variant={status === key ? 'default' : 'outline'}
              size="sm"
              aria-pressed={status === key}
              onClick={() => {
                setStatus(key);
                setPage(1);
              }}
            >
              {key ? STAGES[key]?.label : 'Tất cả'}
              {data && <span className="tabular-nums">{key ? (data.counts[key] ?? 0) : all}</span>}
            </Button>
          ))}
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 flex-1 basis-64 gap-2">
          <span className="text-sm font-medium">Tìm đơn</span>
          <span className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
            />
            <input
              className="!pl-10"
              type="search"
              value={search}
              maxLength={120}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Mã đơn, khách hàng, điện thoại hoặc sản phẩm…"
            />
          </span>
        </label>
        <label className="grid gap-2 max-sm:w-full">
          <span className="text-sm font-medium">Sắp xếp</span>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="oldest">Cập nhật lâu nhất trước</option>
            <option value="newest">Cập nhật mới nhất trước</option>
          </select>
        </label>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorNote>{error}</ErrorNote>
          <Button className="mt-3" variant="outline" onClick={reload}>
            Thử tải lại
          </Button>
        </div>
      )}
      {loading && !error && (
        <div role="status" aria-label="Đang tải đơn sản xuất" className="grid gap-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
            />
          ))}
          <span className="sr-only">Đang tải đơn sản xuất…</span>
        </div>
      )}

      {!loading && rows?.length === 0 && !error && (
        <section className="rounded-md border border-border px-6 py-12 text-center">
          <PackageOpen aria-hidden className="mx-auto mb-4 size-8 text-muted-foreground" />
          <h2 className="text-lg font-medium">
            {filtered ? 'Không tìm thấy đơn phù hợp' : 'Chưa có đơn ở trang này'}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            {filtered
              ? 'Thử từ khóa khác hoặc bỏ bộ lọc để xem lại các đơn của xưởng.'
              : 'Khi chăm sóc khách hàng xác nhận và bàn giao hồ sơ, đơn sẽ xuất hiện ở mục Chờ tiếp nhận. Xưởng mở đơn, kiểm tra mẫu và bắt đầu xử lí từ đó.'}
          </p>
          {filtered && (
            <Button
              className="mt-5"
              variant="outline"
              onClick={() => {
                setSearch('');
                setStatus('');
                setPage(1);
              }}
            >
              Bỏ bộ lọc
            </Button>
          )}
        </section>
      )}

      {!!rows?.length && !loading && !error && (
        <>
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            Hiển thị {rows.length}/{data?.total} đơn · Trang {page}/{pages}
          </p>
          <ul className="divide-y divide-border rounded-md border border-border">
            {rows.map((o) => (
              <li
                key={o.id}
                className="grid items-center gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_5rem_14rem_auto]"
              >
                <div className="min-w-0">
                  <Link
                    href={`${basePath}/${o.id}`}
                    className="font-medium break-words underline-offset-4 hover:underline"
                  >
                    {orderCode(o)}
                  </Link>
                  <p className="mt-1 text-sm break-words">
                    {o.snapshot.product.name}
                    {o.contactName ? ` · Người nhận: ${o.contactName}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                    Cập nhật {time(o.updatedAt)}
                  </p>
                </div>
                <p className="text-sm">
                  <span className="font-medium tabular-nums">{o.snapshot.quantity}</span> áo
                </p>
                <div>
                  <WorkshopBadge status={o.status} />
                </div>
                <Link
                  href={`${basePath}/${o.id}`}
                  aria-label={`Xem đơn ${orderCode(o)}`}
                  className={buttonVariants({
                    variant: 'outline',
                    className: 'max-lg:justify-self-start',
                  })}
                >
                  Xem đơn <ArrowRight aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {data && !error && (
        <NumberedPager
          page={page}
          pages={pages}
          total={data.total}
          setPage={setPage}
          disabled={loading}
        />
      )}
    </div>
  );
}

export function WorkshopNextStep({
  order,
  onAction,
}: {
  order: DeskOrderDetail;
  onAction: (action: OrderActionName) => void;
}) {
  const stage = STAGES[order.status];
  if (!stage) return null;
  const action = actionsFor('PRODUCTION', order.status)[0];
  return (
    <section
      aria-labelledby="workshop-next-heading"
      className="mb-6 flex flex-wrap items-center justify-between gap-5 rounded-md border border-border bg-surface-subtle p-5 sm:p-6"
    >
      <div className="max-w-2xl flex-1 basis-72">
        <h2 id="workshop-next-heading" className="flex items-center gap-2 text-lg font-medium">
          {!action && <CheckCircle2 aria-hidden className="size-5" />}
          {stage.title}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">{stage.help}</p>
      </div>
      {action && (
        <Button onClick={() => onAction(action)} className="max-sm:w-full">
          {ACTION_LABELS[action]}
          <ArrowRight aria-hidden />
        </Button>
      )}
    </section>
  );
}

export function WorkshopSpecifications({ order }: { order: DeskOrderDetail }) {
  const { snapshot: s } = order;
  return (
    <section className="panel">
      <h2 className="text-lg font-medium">Thông số sản xuất</h2>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
        <div>
          <dt className="text-sm text-muted-foreground">Số lượng</dt>
          <dd className="mt-1 text-xl font-medium tabular-nums">{s.quantity} áo</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Kích cỡ</dt>
          <dd className="mt-1 text-xl font-medium">{s.size}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Màu áo</dt>
          <dd className="mt-2 text-sm">
            <ColourName spec={s} />
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Chất liệu</dt>
          <dd className="mt-2 text-sm break-words">{s.material.name}</dd>
        </div>
      </dl>
      {!!s.members?.length && (
        <div className="mt-6 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-medium">Danh sách in ({s.members.length} áo)</h3>
            {s.members.some((m) => m.name || m.number) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadRosterCsv(s.members!, `${orderCode(order)}-danh-sach.csv`)}
              >
                <Download aria-hidden /> Tải danh sách (CSV)
              </Button>
            )}
          </div>
          <MemberList members={s.members} />
        </div>
      )}
      <div className="mt-6 border-t border-border pt-4">
        <h3 className="text-sm font-medium">Ghi chú bàn giao</h3>
        <p className="mt-2 whitespace-pre-line break-words text-sm text-muted-foreground">
          {order.handoffNote || 'Không có ghi chú thêm. Sản xuất theo thông số và mẫu đã chốt.'}
        </p>
      </div>
    </section>
  );
}
