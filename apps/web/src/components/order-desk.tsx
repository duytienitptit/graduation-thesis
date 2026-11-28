'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { io } from 'socket.io-client';
import { useEffect } from 'react';
import { Badge, Empty, Loading, PageTitle, Pager, shortId, time, useAction, useLoad } from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import {
  ACTION_LABELS,
  actionsFor,
  actOnOrder,
  DeskOrderDetail,
  getDeskOrder,
  listDeskOrders,
  OrderActionName,
} from '@/lib/admin-api';
import {
  apiUrl,
  listProducts,
  money,
  ORDER_STATUS_LABELS,
  OrderStatus,
  ROLE_LABELS,
  Role,
} from '@/lib/api';

const STATUS_TONE: Partial<Record<OrderStatus, 'green' | 'amber' | 'red'>> = {
  WAITING_CONTACT: 'amber',
  CALLBACK: 'amber',
  NEGOTIATING: 'amber',
  CONFIRMED: 'green',
  HANDED_OFF: 'green',
  RECEIVED: 'green',
  CANCELLED: 'red',
};

/** The history as staff read it; the customer's page words it for the customer. */
const EVENT_LABELS: Record<string, string> = {
  CREATED: 'Khách gửi đơn',
  CALLBACK: 'Hẹn gọi lại',
  ADJUST: 'Điều chỉnh đơn',
  CANCEL: 'Hủy đơn',
  CONFIRM: 'Xác nhận đơn',
  HANDOFF: 'Bàn giao xưởng',
  RECEIVE: 'Xưởng đã nhận',
};

const VIEW_LABELS: Record<string, string> = { FRONT: 'Mặt trước', BACK: 'Mặt sau', CLOSE_UP: 'Cận cảnh' };

export function OrderBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

/** Reloads when any order changes; admins and the workshop are in their role rooms. */
function useOrderEvents(reload: () => void) {
  useEffect(() => {
    const socket = io(apiUrl, { withCredentials: true });
    socket.on('order.changed', reload);
    return () => {
      socket.disconnect();
    };
  }, [reload]);
}

/** The order list: every order for an admin, the handed-off ones for the workshop. */
export function OrderDeskList({ role, basePath }: { role: Role; basePath: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [search, setSearch] = useState('');
  const { data, error, reload } = useLoad(() => listDeskOrders(page), [page]);
  useOrderEvents(reload);
  const workshop = role === 'PRODUCTION';
  const rows = data?.filter(
    (o) =>
      (!status || o.status === status) &&
      `${o.id} ${o.phone ?? ''} ${o.contactName ?? ''} ${o.customer?.name ?? ''} ${o.snapshot.product.name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title={workshop ? 'Đơn cần in' : 'Đơn hàng'}
        text={
          workshop
            ? 'Đơn quản trị đã bàn giao. Kiểm tra hồ sơ rồi bấm "Xưởng đã nhận".'
            : 'Gọi cho khách, thống nhất thông tin, xác nhận rồi bàn giao cho xưởng.'
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <input
          className="max-w-xs"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={workshop ? 'Tìm mã đơn, sản phẩm…' : 'Tìm mã đơn, khách, số điện thoại…'}
          aria-label="Tìm đơn trong trang này"
        />
        <select
          className="max-w-[14rem]"
          value={status}
          onChange={(e) => setStatus(e.target.value as OrderStatus | '')}
          aria-label="Lọc theo trạng thái"
        >
          <option value="">Mọi trạng thái</option>
          {(workshop
            ? (['HANDED_OFF', 'RECEIVED'] as OrderStatus[])
            : (Object.keys(ORDER_STATUS_LABELS) as OrderStatus[])
          ).map((key) => (
            <option key={key} value={key}>
              {ORDER_STATUS_LABELS[key]}
            </option>
          ))}
        </select>
      </div>
      <Loading error={error} data={data} />
      {rows?.length === 0 && <Empty>Không có đơn nào phù hợp.</Empty>}
      {!!rows?.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Đơn</th>
                <th>Sản phẩm</th>
                {!workshop && <th>Khách</th>}
                {!workshop && <th>Tổng tiền</th>}
                <th>Trạng thái</th>
                <th>Cập nhật</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`${basePath}/${o.id}`} className="font-semibold underline">
                      #{shortId(o.id)}
                    </Link>
                  </td>
                  <td>
                    {o.snapshot.product.name}, {o.snapshot.colour.name.toLowerCase()}
                    <small className="block text-muted-foreground">
                      Size {o.snapshot.size} × {o.snapshot.quantity}
                    </small>
                  </td>
                  {!workshop && (
                    <td>
                      {o.contactName || o.customer?.name}
                      <small className="block text-muted-foreground">{o.phone}</small>
                    </td>
                  )}
                  {!workshop && <td>{o.snapshot.quote ? money(o.snapshot.quote.total) : 'Chưa có giá'}</td>}
                  <td>
                    <OrderBadge status={o.status} />
                    {o.status === 'CALLBACK' && o.nextContactAt && (
                      <small className="block text-muted-foreground">Gọi lại: {time(o.nextContactAt)}</small>
                    )}
                  </td>
                  <td>{time(o.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
    </div>
  );
}

/** One order with what to print, its history and the actions the role and status allow. */
export function OrderDeskDetail({ id, role, basePath }: { id: string; role: Role; basePath: string }) {
  const { data: o, error, reload } = useLoad(() => getDeskOrder(id), [id]);
  const [action, setAction] = useState<OrderActionName | null>(null);
  useOrderEvents(reload);
  const workshop = role === 'PRODUCTION';

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={basePath} className="text-sm text-muted-foreground hover:underline">
        ← {workshop ? 'Đơn cần in' : 'Đơn hàng'}
      </Link>
      <Loading error={error} data={o} />
      {o && (
        <>
          <PageTitle
            title={`#${shortId(o.id)} · ${o.snapshot.product.name}`}
            text={`Đặt lúc ${time(o.createdAt)}`}
          >
            <OrderBadge status={o.status} />
          </PageTitle>

          {!!actionsFor(role, o.status).length && (
            <div className="mb-6 flex flex-wrap gap-2">
              {actionsFor(role, o.status).map((name) => (
                <Button
                  key={name}
                  variant={name === 'CANCEL' ? 'destructive' : name === 'ADJUST' || name === 'CALLBACK' ? 'outline' : 'default'}
                  onClick={() => setAction(name)}
                >
                  {ACTION_LABELS[name]}
                </Button>
              ))}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
            <div className="grid gap-6">
              <section className="panel">
                <h2 className="text-lg font-bold">Thông số in</h2>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
                  <dt className="text-muted-foreground">Loại áo</dt>
                  <dd>{o.snapshot.product.name}</dd>
                  <dt className="text-muted-foreground">Màu</dt>
                  <dd className="flex items-center gap-2">
                    <span className="inline-block size-3.5 rounded-full border" style={{ background: o.snapshot.colour.hex }} />
                    {o.snapshot.colour.name}
                  </dd>
                  <dt className="text-muted-foreground">Chất liệu</dt>
                  <dd>{o.snapshot.material.name}</dd>
                  <dt className="text-muted-foreground">Kích cỡ</dt>
                  <dd>{o.snapshot.size}</dd>
                  <dt className="text-muted-foreground">Số lượng</dt>
                  <dd>{o.snapshot.quantity} áo</dd>
                  <dt className="text-muted-foreground">Thiết kế</dt>
                  <dd>{o.design.source === 'DESIGNER' ? 'Designer làm' : 'AI tạo'}, chốt {time(o.design.lockedAt)}</dd>
                  {o.handoffNote && (
                    <>
                      <dt className="text-muted-foreground">Ghi chú bàn giao</dt>
                      <dd className="whitespace-pre-line">{o.handoffNote}</dd>
                    </>
                  )}
                </dl>
              </section>

              <section>
                <h2 className="text-lg font-bold">Ảnh đã chốt</h2>
                <ul className="mt-3 grid gap-4 sm:grid-cols-3">
                  {o.design.views.map((view, i) => (
                    <li key={i} className="panel !p-3">
                      <a href={view.imageUrl} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={view.imageUrl} alt={VIEW_LABELS[view.type] ?? view.description ?? 'Góc thêm'} className="aspect-square w-full object-cover" />
                      </a>
                      <p className="mt-2 text-sm font-medium">{VIEW_LABELS[view.type] ?? view.description ?? 'Góc thêm'}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-muted-foreground">Bấm vào ảnh để mở bản đầy đủ.</p>
              </section>
            </div>

            {!workshop && (
              <aside className="grid content-start gap-6">
                <section className="panel">
                  <h2 className="text-lg font-bold">Liên hệ</h2>
                  <dl className="mt-3 grid gap-1 text-sm">
                    <dt className="text-muted-foreground">Người nhận cuộc gọi</dt>
                    <dd>{o.contactName || '—'}</dd>
                    <dt className="mt-2 text-muted-foreground">Số điện thoại</dt>
                    <dd className="text-base font-semibold">
                      <a href={`tel:${o.phone}`}>{o.phone}</a>
                    </dd>
                    <dt className="mt-2 text-muted-foreground">Tài khoản</dt>
                    <dd>
                      {o.customer?.name} · {o.customer?.email}
                    </dd>
                    {o.note && (
                      <>
                        <dt className="mt-2 text-muted-foreground">Ghi chú của khách</dt>
                        <dd className="whitespace-pre-line">{o.note}</dd>
                      </>
                    )}
                    {o.nextContactAt && (
                      <>
                        <dt className="mt-2 text-muted-foreground">Hẹn gọi lại</dt>
                        <dd>{time(o.nextContactAt)}</dd>
                      </>
                    )}
                  </dl>
                </section>
                <section className="panel">
                  <h2 className="text-lg font-bold">Giá</h2>
                  {o.snapshot.quote ? (
                    <p className="mt-3 text-sm">
                      <span className="text-xl font-bold">{money(o.snapshot.quote.total)}</span>
                      <br />
                      {o.snapshot.quote.quantity} × {money(o.snapshot.quote.unitPrice)}
                      {o.snapshot.quote.discountPercent ? `, giảm ${o.snapshot.quote.discountPercent}%` : ''}
                    </p>
                  ) : (
                    <p className="mt-3 text-sm">Chưa có giá. Hãy điều chỉnh đơn để nhập đơn giá.</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {o.snapshot.priceSource === 'ADMIN'
                      ? 'Đơn giá do quản trị nhập sau khi gọi.'
                      : o.snapshot.priceSource === 'SAVED'
                        ? 'Danh mục không còn bán lựa chọn này; đây là giá lúc khách bắt đầu thiết kế, hãy kiểm tra lại.'
                        : o.snapshot.priceSource === 'NONE'
                          ? ''
                          : 'Giá danh mục lúc khách đặt.'}
                  </p>
                </section>
                <section className="panel">
                  <h2 className="text-lg font-bold">Lịch sử</h2>
                  <ol className="mt-3 grid gap-3 text-sm">
                    {o.events?.map((event) => (
                      <li key={event.id}>
                        <span className="font-medium">{EVENT_LABELS[event.action] ?? event.action}</span>
                        <small className="block text-muted-foreground">
                          {time(event.createdAt)}
                          {event.actor && ` · ${event.actor.name} (${ROLE_LABELS[event.actor.role]})`}
                        </small>
                        {event.note && <p className="whitespace-pre-line">{event.note}</p>}
                      </li>
                    ))}
                  </ol>
                </section>
              </aside>
            )}
          </div>

          {action && (
            <ActionDialog
              order={o}
              action={action}
              close={() => setAction(null)}
              done={() => {
                setAction(null);
                reload();
              }}
              onStale={reload}
            />
          )}
        </>
      )}
    </div>
  );
}

const CONFIRM_TEXT: Partial<Record<OrderActionName, string>> = {
  CONFIRM: 'Tôi đã gọi và khách đồng ý thiết kế, kích cỡ, số lượng và giá.',
  HANDOFF: 'Tôi đã kiểm tra hồ sơ in và nội dung đã chốt.',
  RECEIVE: 'Xưởng đã nhận đủ ảnh và thông số để in.',
};

function ActionDialog({
  order,
  action,
  close,
  done,
  onStale,
}: {
  order: DeskOrderDetail;
  action: OrderActionName;
  close: () => void;
  done: () => void;
  onStale: () => void;
}) {
  const { busy, error, run } = useAction();
  const [note, setNote] = useState('');
  const [when, setWhen] = useState('');
  const [size, setSize] = useState(order.snapshot.size);
  const [quantity, setQuantity] = useState(String(order.snapshot.quantity));
  const [unitPrice, setUnitPrice] = useState(String(order.snapshot.quote?.unitPrice ?? ''));
  const [phone, setPhone] = useState(order.phone ?? '');
  const [contactName, setContactName] = useState(order.contactName ?? '');
  const { data: products } = useLoad(
    () => (action === 'ADJUST' ? listProducts() : Promise.resolve([])),
    [action],
  );
  const sizes = products?.find((p) => p.id === order.snapshot.product.id)?.sizes ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body: Record<string, unknown> = { action, note, revision: order.revision };
    if (action === 'CALLBACK') body.nextContactAt = new Date(when).toISOString();
    if (action === 'ADJUST') {
      Object.assign(body, { size, quantity: Number(quantity), phone, contactName });
      if (unitPrice !== '' && Number(unitPrice) !== order.snapshot.quote?.unitPrice) {
        body.unitPrice = Number(unitPrice);
      }
    }
    const ok = await run(() => actOnOrder(order.id, body));
    if (ok) done();
    else onStale();
  }

  return (
    <Modal title={ACTION_LABELS[action]} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        {action === 'CALLBACK' && (
          <label className="grid gap-1.5">
            <span className="font-semibold">Gọi lại lúc</span>
            <input type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
        )}
        {action === 'ADJUST' && (
          <>
            <p className="text-sm text-muted-foreground">
              Chỉ đổi được kích cỡ, số lượng, đơn giá và liên hệ; loại áo, màu và chất liệu giữ như thiết kế. Sau khi
              điều chỉnh, đơn cần được khách xác nhận lại.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="font-semibold">Kích cỡ</span>
                <select value={size} onChange={(e) => setSize(e.target.value)}>
                  {[order.snapshot.size, ...sizes.map((s) => s.id).filter((s) => s !== order.snapshot.size)].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5">
                <span className="font-semibold">Số lượng</span>
                <input type="number" min={1} max={100000} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </label>
              <label className="grid gap-1.5">
                <span className="font-semibold">Đơn giá thống nhất (đ)</span>
                <input
                  type="number"
                  min={0}
                  max={100000000}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="Để trống: giữ giá danh mục"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="font-semibold">Số điện thoại</span>
                <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
              </label>
              <label className="grid gap-1.5 sm:col-span-2">
                <span className="font-semibold">Người nhận cuộc gọi</span>
                <input maxLength={120} value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </label>
            </div>
          </>
        )}
        <label className="grid gap-1.5">
          <span className="font-semibold">
            {action === 'CANCEL'
              ? 'Lý do hủy'
              : action === 'HANDOFF'
                ? 'Ghi chú cho xưởng'
                : action === 'RECEIVE'
                  ? 'Ghi chú của xưởng'
                  : 'Nội dung cuộc gọi'}
          </span>
          <textarea rows={3} required minLength={3} maxLength={3000} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {CONFIRM_TEXT[action] && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" required className="mt-1 !w-auto" />
            {CONFIRM_TEXT[action]}
          </label>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div>
          <Button type="submit" disabled={busy} variant={action === 'CANCEL' ? 'destructive' : 'default'}>
            {busy ? 'Đang lưu…' : ACTION_LABELS[action]}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
