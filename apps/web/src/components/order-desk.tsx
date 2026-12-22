'use client';

import { ColourName, colourSuffix } from '@/components/colour-name';
import { MemberList } from './kit-roster';
import { Download } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { OrderRecipient } from '@/components/order-recipient';
import { hasLogo, viewLabel } from '@/lib/views';
import {
  WorkshopBadge,
  WorkshopNextStep,
  WorkshopOrderList,
  WorkshopSpecifications,
} from '@/components/workshop-desk';
import { DepositReceipt } from '@/components/deposit-panel';
import { ProductionProgress } from '@/components/production-progress';
import { useOrderEvents } from '@/lib/use-order-events';
import { Badge, Empty, Loading, PageTitle, Pager, time, useLoad } from '@/components/admin-ui';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  ACTION_LABELS,
  actionsFor,
  DeskOrderDetail,
  getDeskOrder,
  listDeskOrders,
  OrderActionName,
} from '@/lib/admin-api';
import {
  apiUrl,
  orderCode,
  money,
  ORDER_STATUS_LABELS,
  OrderStatus,
  ROLE_LABELS,
  Role,
  WORKSHOP_STATUSES,
} from '@/lib/api';
import { isWorkshopStatus } from '@shirt-design/shared';
import { ActionDialog } from '@/components/order-action-dialog';
import { CustomerCheckBadge, ManagerCheckPanel } from '@/components/order-check';

const STATUS_TONE: Partial<Record<OrderStatus, 'green' | 'amber' | 'red'>> = {
  WAITING_CONTACT: 'amber',
  CALLBACK: 'amber',
  NEGOTIATING: 'amber',
  CONFIRMED: 'green',
  HANDED_OFF: 'green',
  RECEIVED: 'green',
  IN_PRODUCTION: 'amber',
  PRODUCED: 'green',
  SHIPPED: 'green',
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
  RECEIVE: 'Đã tiếp nhận đơn',
  START_PRODUCTION: 'Bắt đầu sản xuất',
  COMPLETE_PRODUCTION: 'Sản xuất hoàn tất',
  SHIP: 'Đã gửi hàng',
  CUSTOMER_CONFIRMED: 'Khách tự xác nhận đơn',
  CUSTOMER_CHANGES: 'Khách báo cần sửa',
};

/** A self-confirmed order is confirmed from the customer's panel, so the call-based button hides. */
function deskActions(role: Role, order: DeskOrderDetail) {
  const selfConfirmed = order.customerCheck === 'CONFIRMED' && order.status === 'WAITING_CONTACT';
  return actionsFor(role, order.status).filter((name) => !(selfConfirmed && name === 'CONFIRM'));
}

export function OrderBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

/** The order list: every order for an admin, the handed-off ones for the workshop. */
export function OrderDeskList(props: { role: Role; basePath: string }) {
  return props.role === 'PRODUCTION' ? (
    <WorkshopOrderList basePath={props.basePath} />
  ) : (
    <StaffOrderDeskList {...props} />
  );
}

function StaffOrderDeskList({ role, basePath }: { role: Role; basePath: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [search, setSearch] = useState('');
  const { data, error, reload } = useLoad(() => listDeskOrders(page), [page]);
  useOrderEvents(reload);
  const workshop = role === 'PRODUCTION';
  const rows = data?.filter(
    (o) =>
      (!status || o.status === status) &&
      `${o.id} ${o.code ?? ''} ${o.phone ?? ''} ${o.contactName ?? ''} ${o.customer?.name ?? ''} ${o.snapshot.product.name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title={workshop ? 'Đơn sản xuất' : 'Đơn hàng'}
        text={
          workshop
            ? 'Tiếp nhận hồ sơ đã bàn giao, cập nhật tiến độ sản xuất và xác nhận khi đã gửi hàng.'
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
          {workshop ? (
            WORKSHOP_STATUSES.map((key) => (
              <option key={key} value={key}>
                {ORDER_STATUS_LABELS[key]}
              </option>
            ))
          ) : (
            <>
              <optgroup label="Khâu xác nhận đơn">
                {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[])
                  .filter((key) => !isWorkshopStatus(key))
                  .map((key) => (
                    <option key={key} value={key}>
                      {ORDER_STATUS_LABELS[key]}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Khâu sản xuất tại xưởng">
                {WORKSHOP_STATUSES.map((key) => (
                  <option key={key} value={key}>
                    {ORDER_STATUS_LABELS[key]}
                  </option>
                ))}
              </optgroup>
            </>
          )}
        </select>
      </div>
      <Loading error={error} data={data} />
      {rows?.length === 0 && (
        <Empty>
          {workshop && !status && !search
            ? 'Chưa có đơn được bàn giao. Đơn sẽ xuất hiện khi chăm sóc khách hàng xác nhận và chuyển hồ sơ cho xưởng.'
            : 'Không có đơn nào phù hợp.'}
        </Empty>
      )}
      {!!rows?.length && (
        <div className="table-wrap table-stack">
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
                  <td data-label="Đơn">
                    <Link
                      href={`${basePath}/${o.id}`}
                      className="font-semibold whitespace-nowrap underline"
                    >
                      {orderCode(o)}
                    </Link>
                  </td>
                  <td data-label="Sản phẩm">
                    {o.snapshot.product.name}
                    {colourSuffix(o.snapshot)}
                    <small className="block text-muted-foreground">
                      Size {o.snapshot.size} × {o.snapshot.quantity}
                    </small>
                  </td>
                  {!workshop && (
                    <td data-label="Khách">
                      {o.contactName || o.customer?.name}
                      <small className="block text-muted-foreground">{o.phone}</small>
                      <small className="block whitespace-pre-line text-muted-foreground">
                        {o.deliveryAddress || 'Chưa có địa chỉ nhận hàng'}
                      </small>
                    </td>
                  )}
                  {!workshop && (
                    <td data-label="Tổng tiền">
                      {o.snapshot.quote ? money(o.snapshot.quote.total) : 'Chưa có giá'}
                    </td>
                  )}
                  <td data-label="Trạng thái">
                    <OrderBadge status={o.status} />
                    {!workshop && o.customerCheck && (
                      <span className="mt-1.5 block">
                        <CustomerCheckBadge check={o.customerCheck} />
                      </span>
                    )}
                    {o.status === 'CALLBACK' && o.nextContactAt && (
                      <small className="block text-muted-foreground">
                        Gọi lại: {time(o.nextContactAt)}
                      </small>
                    )}
                  </td>
                  <td data-label="Cập nhật">{time(o.updatedAt)}</td>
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
export function OrderDeskDetail({
  id,
  role,
  basePath,
  workshopManagement = false,
}: {
  id: string;
  role: Role;
  basePath: string;
  workshopManagement?: boolean;
}) {
  const { data: o, error, reload } = useLoad(() => getDeskOrder(id), [id]);
  const [action, setAction] = useState<OrderActionName | null>(null);
  const [saved, setSaved] = useState('');
  useOrderEvents(reload);
  const workshop = role === 'PRODUCTION';

  if (workshopManagement && o && !isWorkshopStatus(o.status)) {
    return (
      <div className="mx-auto max-w-6xl">
        <Link href={basePath} className="text-sm underline">
          ← Đơn xưởng
        </Link>
        <div className="mt-5">
          <Empty>
            Đơn này chưa được bàn giao cho xưởng.{' '}
            <Link className="underline" href={`/admin/orders/${o.id}`}>
              Xem hồ sơ đơn hàng
            </Link>
          </Empty>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <Link href={basePath} className="text-sm text-muted-foreground hover:underline">
        ← {workshop ? 'Đơn sản xuất' : workshopManagement ? 'Đơn xưởng' : 'Đơn hàng'}
      </Link>
      <Loading error={error} data={o} />
      {o && (
        <>
          <PageTitle
            title={`${orderCode(o)} · ${o.snapshot.product.name}`}
            text={`Đặt lúc ${time(o.createdAt)}`}
          >
            {workshop || workshopManagement ? (
              <WorkshopBadge status={o.status} />
            ) : (
              <OrderBadge status={o.status} />
            )}
          </PageTitle>

          {workshop && saved && (
            <p role="status" className="mb-4 text-sm font-medium">
              {saved}
            </p>
          )}
          {workshop && (
            <WorkshopNextStep
              order={o}
              onAction={(name) => {
                setSaved('');
                setAction(name);
              }}
            />
          )}
          {workshopManagement && (
            <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border bg-surface-subtle p-5">
              <p className="max-w-2xl text-sm">
                Xưởng cập nhật tiến độ tại từng công đoạn. Xem lịch sử xưởng để biết người xử lí,
                thời gian và ghi chú gửi hàng.
              </p>
              <Link
                href={`/admin/orders/${o.id}`}
                className="text-sm font-medium underline underline-offset-4"
              >
                Xem hồ sơ đơn hàng
              </Link>
            </section>
          )}
          {(workshop || workshopManagement) && (
            <div className="mb-6">
              <OrderRecipient order={o} />
            </div>
          )}
          <ProductionProgress status={o.status} />

          {!workshop && !workshopManagement && (
            <ManagerCheckPanel order={o} onDone={reload} onStale={reload} />
          )}

          {!workshop && !!deskActions(role, o).length && (
            <div className="mb-6 flex flex-wrap gap-2">
              {deskActions(role, o).map((name) => (
                <Button
                  key={name}
                  variant={
                    name === 'CANCEL'
                      ? 'destructive'
                      : name === 'ADJUST' || name === 'CALLBACK'
                        ? 'outline'
                        : 'default'
                  }
                  onClick={() => setAction(name)}
                >
                  {ACTION_LABELS[name]}
                </Button>
              ))}
            </div>
          )}

          <div
            className={`grid min-w-0 gap-6 ${workshop || workshopManagement ? 'xl:grid-cols-[minmax(0,1fr)_19rem]' : 'lg:grid-cols-[1fr_22rem]'}`}
          >
            <div className="grid gap-6">
              {workshop || workshopManagement ? (
                <WorkshopSpecifications order={o} />
              ) : (
                <section className="panel">
                  <h2 className="text-lg font-bold">Thông số in</h2>
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[9rem_1fr]">
                    <dt className="text-muted-foreground">Loại áo</dt>
                    <dd>{o.snapshot.product.name}</dd>
                    <dt className="text-muted-foreground">Màu</dt>
                    <dd>
                      <ColourName spec={o.snapshot} />
                    </dd>
                    <dt className="text-muted-foreground">Chất liệu</dt>
                    <dd>{o.snapshot.material.name}</dd>
                    <dt className="text-muted-foreground">Kích cỡ</dt>
                    <dd>
                      {o.snapshot.size}
                      {o.snapshot.members && <MemberList members={o.snapshot.members} />}
                    </dd>
                    <dt className="text-muted-foreground">Số lượng</dt>
                    <dd>{o.snapshot.quantity} áo</dd>
                    <dt className="text-muted-foreground">Thiết kế</dt>
                    <dd>
                      {o.design.source === 'DESIGNER' ? 'Designer làm' : 'AI tạo'}, chốt{' '}
                      {time(o.design.lockedAt)}
                    </dd>
                    {o.handoffNote && (
                      <>
                        <dt className="text-muted-foreground">Ghi chú bàn giao</dt>
                        <dd className="whitespace-pre-line">{o.handoffNote}</dd>
                      </>
                    )}
                  </dl>
                </section>
              )}

              <section>
                <h2 className="text-lg font-medium">Ảnh đã chốt</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {workshop
                    ? 'Đối chiếu đủ các góc trước khi in. Bấm ảnh để xem bản đầy đủ, hoặc tải về để in.'
                    : 'Bấm vào ảnh để mở bản đầy đủ.'}
                </p>
                <ul className="mt-3 grid gap-4 sm:grid-cols-3">
                  {o.design.views.map((view, i) => (
                    <li key={i} className="panel !p-3">
                      <a
                        href={view.imageUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Mở ảnh ${viewLabel(view, hasLogo(o.design.answers)).toLowerCase()} trong thẻ mới`}
                        className="block rounded-xs focus-visible:outline-2 focus-visible:outline-offset-4"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={view.imageUrl}
                          alt={viewLabel(view, hasLogo(o.design.answers))}
                          className={`aspect-square w-full ${workshop || workshopManagement ? 'bg-surface-subtle object-contain' : 'object-cover'}`}
                        />
                      </a>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">
                          {viewLabel(view, hasLogo(o.design.answers))}
                        </p>
                        <a
                          href={`${apiUrl}/orders/${o.id}/views/${view.fileId}/file`}
                          aria-label={`Tải ảnh ${viewLabel(view, hasLogo(o.design.answers)).toLowerCase()}`}
                          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                        >
                          <Download aria-hidden /> Tải ảnh
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {workshop && (
              <aside className="grid content-start gap-6">
                <OrderHistory events={o.events} title="Lịch sử sản xuất" />
              </aside>
            )}

            {!workshop && (
              <aside className="grid content-start gap-6">
                {o.snapshot.coupon && (
                  <p className="text-sm">
                    Mã <strong className="break-all font-medium">{o.snapshot.coupon.code}</strong>:
                    giảm {money(o.snapshot.coupon.discountAmount)} trên{' '}
                    {money(o.snapshot.coupon.subtotal)}
                  </p>
                )}
                <DepositReceipt
                  amount={o.depositAmount}
                  total={o.snapshot.quote?.total}
                  paidAt={o.depositPaidAt}
                  transactionId={o.depositTransId}
                />
                {!workshopManagement && (
                  <section className="panel">
                    <h2 className="text-lg font-medium">Thông tin nhận hàng</h2>
                    <dl className="mt-3 grid gap-1 text-sm">
                      <dt className="text-muted-foreground">Tên người nhận</dt>
                      <dd>{o.contactName || '—'}</dd>
                      <dt className="mt-2 text-muted-foreground">Số điện thoại</dt>
                      <dd className="text-base font-semibold">
                        <a href={`tel:${o.phone}`}>{o.phone}</a>
                      </dd>
                      <dt className="mt-2 text-muted-foreground">Địa chỉ nhận hàng</dt>
                      <dd className="whitespace-pre-line break-words">
                        {o.deliveryAddress || 'Chưa có địa chỉ nhận hàng'}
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
                )}
                <section className="panel">
                  <h2 className="text-lg font-bold">Giá</h2>
                  {o.snapshot.quote ? (
                    <p className="mt-3 text-sm">
                      <span className="text-xl font-bold">{money(o.snapshot.quote.total)}</span>
                      <br />
                      {o.snapshot.quote.quantity} × {money(o.snapshot.quote.unitPrice)}
                      {o.snapshot.quote.discountPercent
                        ? `, giảm ${o.snapshot.quote.discountPercent}%`
                        : ''}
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
                <OrderHistory
                  events={
                    workshopManagement
                      ? o.events?.filter((event) =>
                          [
                            'HANDOFF',
                            'RECEIVE',
                            'START_PRODUCTION',
                            'COMPLETE_PRODUCTION',
                            'SHIP',
                          ].includes(event.action),
                        )
                      : o.events
                  }
                  title={workshopManagement ? 'Lịch sử xưởng' : 'Lịch sử'}
                />
              </aside>
            )}
          </div>

          {action && (
            <ActionDialog
              order={o}
              action={action}
              close={() => setAction(null)}
              done={() => {
                if (workshop) setSaved(`${ACTION_LABELS[action]}: đã lưu cập nhật.`);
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

function OrderHistory({ events, title }: { events: DeskOrderDetail['events']; title: string }) {
  return (
    <section className="panel">
      <h2 className="text-lg font-medium tracking-tight">{title}</h2>
      {!events?.length && <p className="mt-3 text-sm text-muted-foreground">Chưa có cập nhật.</p>}
      <ol className="mt-4 grid gap-5 text-sm">
        {events?.map((event) => (
          <li key={event.id}>
            <span className="font-medium">{EVENT_LABELS[event.action] ?? event.action}</span>
            <small className="block text-muted-foreground tabular-nums">
              {time(event.createdAt)}
              {event.actor && ` · ${event.actor.name} (${ROLE_LABELS[event.actor.role]})`}
            </small>
            {event.note && <p className="mt-1 whitespace-pre-line break-words">{event.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
