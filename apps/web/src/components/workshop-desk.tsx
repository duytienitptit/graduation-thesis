'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, CheckCircle2, PackageOpen, Search } from 'lucide-react';
import { Badge, PageTitle, Pager, shortId, time, useLoad } from '@/components/admin-ui';
import { ErrorNote } from '@/components/error-note';
import { Button, buttonVariants } from '@/components/ui/button';
import { ACTION_LABELS, actionsFor, DeskOrderDetail, listDeskOrders, OrderActionName } from '@/lib/admin-api';
import { OrderStatus, WORKSHOP_STATUSES } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

const STAGES: Partial<Record<OrderStatus, { label: string; title: string; help: string; next: string; tone: 'amber' | 'green' }>> = {
  HANDED_OFF: { label: 'Chờ tiếp nhận', title: 'Kiểm tra hồ sơ để tiếp nhận đơn', help: 'Xem thông số, ghi chú bàn giao và đủ 3 góc thiết kế bên dưới. Khi hồ sơ đã đầy đủ, hãy tiếp nhận đơn.', next: 'Kiểm tra hồ sơ và tiếp nhận đơn', tone: 'amber' },
  RECEIVED: { label: 'Đã tiếp nhận', title: 'Đơn đã sẵn sàng để sản xuất', help: 'Chuẩn bị áo, vật tư và mẫu in theo hồ sơ đã chốt. Cập nhật khi xưởng thực sự bắt đầu sản xuất.', next: 'Chuẩn bị và bắt đầu sản xuất', tone: 'amber' },
  IN_PRODUCTION: { label: 'Đang sản xuất', title: 'Cập nhật khi sản xuất hoàn tất', help: 'Sản xuất theo mẫu đã chốt. Kiểm tra chất lượng và đủ số lượng trước khi xác nhận hoàn tất.', next: 'Kiểm tra chất lượng và số lượng', tone: 'amber' },
  PRODUCED: { label: 'Chờ gửi hàng', title: 'Sản xuất xong, chờ gửi hàng', help: 'Kiểm tra đóng gói. Sau khi đã bàn giao hàng để vận chuyển, hãy xác nhận và ghi lại thông tin gửi hàng.', next: 'Đóng gói và gửi hàng', tone: 'green' },
  SHIPPED: { label: 'Đã gửi hàng', title: 'Xưởng đã gửi hàng', help: 'Công việc của xưởng đã hoàn tất. Bạn có thể xem lại hồ sơ và các lần cập nhật trong lịch sử sản xuất.', next: 'Xem lại hồ sơ và lịch sử', tone: 'green' },
};

export const WORKSHOP_ACTION_HELP: Partial<Record<OrderActionName, { result: string; example: string }>> = {
  RECEIVE: { result: 'Đơn sẽ chuyển sang Đã tiếp nhận. Chỉ xác nhận khi xưởng đã nhận đủ hồ sơ.', example: 'Ví dụ: Đã kiểm tra đủ 3 ảnh, màu áo và số lượng.' },
  START_PRODUCTION: { result: 'Đơn sẽ chuyển sang Đang sản xuất. Khách hàng và chăm sóc khách hàng sẽ thấy tiến độ mới.', example: 'Ví dụ: Bắt đầu in 20 áo, đã chuẩn bị đủ vật tư.' },
  COMPLETE_PRODUCTION: { result: 'Đơn sẽ chuyển sang Đã sản xuất xong và chờ gửi hàng.', example: 'Ví dụ: Đã kiểm tra đủ số lượng, mẫu in và chất lượng.' },
  SHIP: { result: 'Đơn sẽ chuyển sang Đã gửi hàng. Hãy xác nhận sau khi hàng đã được bàn giao để vận chuyển.', example: 'Ghi ngày gửi, đơn vị vận chuyển hoặc mã vận đơn nếu có.' },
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
  const { data, error, reload } = useLoad(() => listDeskOrders(page), [page]);
  useOrderEvents(reload);
  const query = search.trim().toLocaleLowerCase('vi');
  const rows = data?.filter(o => (!status || o.status === status) &&
    `${o.id} ${o.contactName ?? ''} ${o.phone ?? ''} ${o.deliveryAddress ?? ''} ${o.snapshot.product.name} ${o.snapshot.colour.name} ${o.snapshot.size}`.toLocaleLowerCase('vi').includes(query))
    .sort((a, b) => {
      if (sort === 'newest') return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
      // Keep unfinished work ahead of shipped orders, then show the oldest update first.
      return Number(a.status === 'SHIPPED') - Number(b.status === 'SHIPPED') || Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
    });
  const filtered = !!status || !!query;

  return <div className="mx-auto max-w-6xl">
    <PageTitle title="Đơn sản xuất" text="Mở đơn để kiểm tra mẫu in, tiếp nhận và cập nhật từng công đoạn cho đến khi gửi hàng." />

    <div className="mb-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo công đoạn">
        {(['', ...WORKSHOP_STATUSES] as const).map(key => <Button
          key={key} variant={status === key ? 'default' : 'outline'} size="sm" aria-pressed={status === key}
          onClick={() => setStatus(key)}>
          {key ? STAGES[key]?.label : 'Tất cả'}
          {data && <span className="tabular-nums">{key ? data.filter(o => o.status === key).length : data.length}</span>}
        </Button>)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Số đơn và bộ lọc áp dụng cho trang {page} đang xem.</p>
    </div>

    <div className="mb-5 flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 flex-1 basis-64 gap-2">
        <span className="text-sm font-medium">Tìm đơn</span>
        <span className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground" />
          <input className="!pl-10" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Mã đơn, khách hàng, điện thoại hoặc sản phẩm…" />
        </span>
      </label>
      <label className="grid gap-2 max-sm:w-full">
        <span className="text-sm font-medium">Sắp xếp trong trang</span>
        <select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="oldest">Đơn cần xử lí lâu nhất trước</option>
          <option value="newest">Cập nhật mới nhất trước</option>
        </select>
      </label>
    </div>

    {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote><Button className="mt-3" variant="outline" onClick={reload}>Thử tải lại</Button></div>}
    {data === null && !error && <div role="status" aria-label="Đang tải đơn sản xuất" className="grid gap-3">
      {[1, 2, 3].map(i => <div key={i} className="h-28 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none" />)}
      <span className="sr-only">Đang tải đơn sản xuất…</span>
    </div>}

    {rows?.length === 0 && !error && <section className="rounded-md border border-border px-6 py-12 text-center">
      <PackageOpen aria-hidden className="mx-auto mb-4 size-8 text-muted-foreground" />
      <h2 className="text-lg font-medium">{filtered ? 'Không tìm thấy đơn phù hợp' : 'Chưa có đơn ở trang này'}</h2>
      <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">{filtered
        ? 'Thử từ khóa khác hoặc bỏ bộ lọc để xem lại các đơn trong trang.'
        : 'Khi chăm sóc khách hàng xác nhận và bàn giao hồ sơ, đơn sẽ xuất hiện ở mục Chờ tiếp nhận. Xưởng mở đơn, kiểm tra mẫu và bắt đầu xử lí từ đó.'}</p>
      {filtered && <Button className="mt-5" variant="outline" onClick={() => { setSearch(''); setStatus(''); }}>Bỏ bộ lọc</Button>}
    </section>}

    {!!rows?.length && <>
      <p role="status" className="mb-3 text-sm text-muted-foreground">Hiển thị {rows.length}/{data?.length} đơn trong trang {page}</p>
      <ul className="divide-y divide-border rounded-md border border-border">
        {rows.map(o => <li key={o.id} className="grid items-center gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_5rem_14rem_auto]">
          <div className="min-w-0">
            <Link href={`${basePath}/${o.id}`} className="font-medium break-words underline-offset-4 hover:underline">{o.snapshot.product.name} <span className="text-muted-foreground">#{shortId(o.id)}</span></Link>
            <p className="mt-1 text-sm text-muted-foreground">{o.snapshot.colour.name} · {o.snapshot.material.name} · Size {o.snapshot.size}</p>
            <p className="mt-2 text-sm font-medium">{o.contactName || 'Chưa có tên người nhận'} · {o.phone || 'Chưa có số điện thoại'}</p>
            <p className="mt-1 text-sm text-muted-foreground break-words">{o.deliveryAddress || 'Chưa có địa chỉ nhận hàng'}</p>
            <p className="mt-2 text-xs text-muted-foreground tabular-nums">Cập nhật {time(o.updatedAt)}</p>
          </div>
          <p className="text-sm"><span className="font-medium tabular-nums">{o.snapshot.quantity}</span> áo</p>
          <div><WorkshopBadge status={o.status} /><p className="mt-2 text-sm text-muted-foreground">{STAGES[o.status]?.next}</p></div>
          <Link href={`${basePath}/${o.id}`} aria-label={`Xem đơn ${shortId(o.id)}`} className={buttonVariants({ variant: 'outline', className: 'max-lg:justify-self-start' })}>Xem đơn <ArrowRight aria-hidden /></Link>
        </li>)}
      </ul>
    </>}
    <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
  </div>;
}

export function WorkshopNextStep({ order, onAction }: { order: DeskOrderDetail; onAction: (action: OrderActionName) => void }) {
  const stage = STAGES[order.status];
  if (!stage) return null;
  const action = actionsFor('PRODUCTION', order.status)[0];
  return <section aria-labelledby="workshop-next-heading" className="mb-6 flex flex-wrap items-center justify-between gap-5 rounded-md border border-border bg-surface-subtle p-5 sm:p-6">
    <div className="max-w-2xl flex-1 basis-72">
      <h2 id="workshop-next-heading" className="flex items-center gap-2 text-lg font-medium">{!action && <CheckCircle2 aria-hidden className="size-5" />}{stage.title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{stage.help}</p>
    </div>
    {action && <Button onClick={() => onAction(action)} className="max-sm:w-full">{ACTION_LABELS[action]}<ArrowRight aria-hidden /></Button>}
  </section>;
}

export function WorkshopSpecifications({ order }: { order: DeskOrderDetail }) {
  const { snapshot: s } = order;
  return <section className="panel">
    <h2 className="text-lg font-medium">Thông số sản xuất</h2>
    <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
      <div><dt className="text-sm text-muted-foreground">Số lượng</dt><dd className="mt-1 text-xl font-medium tabular-nums">{s.quantity} áo</dd></div>
      <div><dt className="text-sm text-muted-foreground">Kích cỡ</dt><dd className="mt-1 text-xl font-medium">{s.size}</dd></div>
      <div><dt className="text-sm text-muted-foreground">Màu áo</dt><dd className="mt-2 flex items-center gap-2 text-sm"><span aria-hidden className="size-3.5 shrink-0 rounded-full border border-border-strong" style={{ background: s.colour.hex }} />{s.colour.name}</dd></div>
      <div><dt className="text-sm text-muted-foreground">Chất liệu</dt><dd className="mt-2 text-sm break-words">{s.material.name}</dd></div>
    </dl>
    <div className="mt-6 border-t border-border pt-4">
      <h3 className="text-sm font-medium">Ghi chú bàn giao</h3>
      <p className="mt-2 whitespace-pre-line break-words text-sm text-muted-foreground">{order.handoffNote || 'Không có ghi chú thêm. Sản xuất theo thông số và mẫu đã chốt.'}</p>
    </div>
  </section>;
}
