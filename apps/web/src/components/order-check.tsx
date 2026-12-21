'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import type { CustomerCheck } from '@shirt-design/shared';
import { time as deskTime, useAction } from '@/components/admin-ui';
import { ErrorNote } from '@/components/error-note';
import { Button, buttonVariants } from '@/components/ui/button';
import { actOnOrder, DeskOrderDetail } from '@/lib/admin-api';
import { ApiError, Order, replyToOrder } from '@/lib/api';

const time = (value: string | null | undefined) => (value ? deskTime(value) : '');

function explain(error: unknown) {
  if (!(error instanceof ApiError)) return 'Không gửi được câu trả lời. Hãy thử lại.';
  if (error.code === 'stale-revision')
    return 'Cửa hàng vừa cập nhật đơn này. Trang đã tải lại, bạn hãy xem lại rồi trả lời.';
  if (error.code === 'wrong-status')
    return 'Đơn đã chuyển sang bước trao đổi với cửa hàng, nên không cần trả lời ở đây nữa.';
  return error.message;
}

/**
 * The customer's own check after the deposit (`#xac-nhan`, where the order email points):
 * "Đơn đúng, xác nhận" spares the call, "Cần sửa" asks the shop to call.
 */
export function CustomerOrderCheck({ order, onChange }: { order: Order; onChange: () => void }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);

  // The order loads after the page, so the browser cannot jump to the email's #xac-nhan itself.
  useEffect(() => {
    if (window.location.hash === '#xac-nhan') ref.current?.scrollIntoView({ block: 'center' });
  }, []);

  const check = order.customerCheck;
  if (order.status !== 'WAITING_CONTACT' || !check || check === 'CHANGES') return null;

  async function send(reply: 'CONFIRMED' | 'CHANGES', event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await replyToOrder(order.id, {
        reply,
        revision: order.revision,
        ...(reply === 'CHANGES' && note.trim() ? { note: note.trim() } : {}),
      });
      setAsking(false);
      onChange();
    } catch (e) {
      setError(explain(e));
      if (e instanceof ApiError && e.code === 'stale-revision') onChange();
    } finally {
      setBusy(false);
    }
  }

  const confirmed = check === 'CONFIRMED';

  return (
    <section
      id="xac-nhan"
      ref={ref}
      className="mt-6 scroll-mt-24 rounded-md border border-border bg-card p-5 sm:p-6"
      aria-labelledby="xac-nhan-title"
      data-testid="order-check"
    >
      <h2 id="xac-nhan-title" className="text-lg font-medium tracking-tight text-foreground">
        {confirmed ? 'Bạn đã xác nhận đơn' : 'Xác nhận đơn'}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        {confirmed
          ? `Bạn đã xác nhận lúc ${time(order.customerRepliedAt!)}. Nếu thấy cần sửa trước khi cửa hàng chốt đơn, bấm "Cần sửa".`
          : check === 'OVERDUE'
            ? 'Cửa hàng sẽ gọi cho bạn để xác nhận. Bạn vẫn có thể tự xác nhận ngay bây giờ.'
            : `Xem lại kích cỡ, số lượng, giá và địa chỉ bên dưới. Nếu đúng, cửa hàng chuyển đơn cho xưởng mà không cần gọi. Nếu đến ${time(order.confirmDueAt!)} bạn chưa trả lời, cửa hàng sẽ gọi cho bạn.`}
      </p>

      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      {asking ? (
        <form className="mt-4 grid max-w-xl gap-3" onSubmit={(e) => send('CHANGES', e)}>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-foreground">Bạn muốn sửa gì? (không bắt buộc)</span>
            <textarea
              rows={3}
              maxLength={1000}
              value={note}
              disabled={busy}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: đổi 2 áo sang size L, sửa địa chỉ nhận hàng…"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              Gửi yêu cầu sửa
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setAsking(false)}
            >
              Quay lại
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {!confirmed && (
            <Button disabled={busy} onClick={() => send('CONFIRMED')}>
              Đơn đúng, xác nhận
            </Button>
          )}
          <Button variant="outline" disabled={busy} onClick={() => setAsking(true)}>
            Cần sửa
          </Button>
        </div>
      )}
    </section>
  );
}

const CHECK_LABELS = {
  CONFIRMED: 'Khách đã tự xác nhận',
  CHANGES: 'Khách báo cần sửa',
  WAITING: 'Chờ khách tự xác nhận',
  OVERDUE: 'Quá hạn, cần gọi',
} as const;

const CHECK_TONES = {
  CONFIRMED: 'green',
  CHANGES: 'amber',
  WAITING: undefined,
  OVERDUE: 'red',
} as const;

/** The customer's check as a label beside the status, for the managers' list and order page. */
export function CustomerCheckBadge({ check }: { check: CustomerCheck | null | undefined }) {
  if (!check) return null;
  return (
    <span className={`badge ${CHECK_TONES[check] ?? ''}`} data-testid="customer-check">
      {CHECK_LABELS[check]}
    </span>
  );
}

/**
 * What the customer answered, and what the manager does next. A self-confirmed order is
 * confirmed with one click; the other answers lead to a call.
 */
export function ManagerCheckPanel({
  order,
  onDone,
  onStale,
}: {
  order: DeskOrderDetail;
  onDone: () => void;
  onStale: () => void;
}) {
  const { busy, error, run } = useAction();
  const check = order.customerCheck;
  if (!check) return null;
  const changes = [...(order.events ?? [])]
    .reverse()
    .find((event) => event.action === 'CUSTOMER_CHANGES');

  async function confirm() {
    const ok = await run(() =>
      actOnOrder(order.id, {
        action: 'CONFIRM',
        note: 'Khách đã tự xác nhận qua email',
        revision: order.revision,
      }),
    );
    if (ok) onDone();
    else onStale();
  }

  const text = {
    CONFIRMED: `Khách đã tự xác nhận đơn lúc ${time(order.customerRepliedAt)}, không cần gọi. Kiểm tra lại rồi xác nhận đơn.`,
    CHANGES: `Khách báo cần sửa lúc ${time(order.customerRepliedAt)}. Hãy gọi cho khách, điều chỉnh đơn rồi xác nhận.`,
    WAITING: `Khách có thể tự xác nhận đến ${time(order.confirmDueAt)}. Bạn vẫn có thể gọi trước nếu cần.`,
    OVERDUE: `Đã quá ${time(order.confirmDueAt)} mà khách chưa trả lời. Hãy gọi cho khách để xác nhận.`,
  }[check];

  return (
    <section
      className="mb-6 rounded-md border border-border bg-surface-subtle p-5"
      aria-label="Khách tự xác nhận"
      data-testid="manager-check"
    >
      <CustomerCheckBadge check={check} />
      <p className="mt-2.5 max-w-2xl text-sm">{text}</p>
      {check === 'CHANGES' && changes?.note && (
        <p className="mt-2 max-w-2xl whitespace-pre-line break-words text-sm">
          <span className="text-muted-foreground">Khách ghi: </span>
          {changes.note}
        </p>
      )}
      {(check === 'CHANGES' || check === 'OVERDUE') && order.phone && (
        <a href={`tel:${order.phone}`} className={`${buttonVariants({ variant: 'outline' })} mt-3`}>
          Gọi {order.phone}
        </a>
      )}
      {check === 'CONFIRMED' && order.status === 'WAITING_CONTACT' && (
        <div className="mt-3">
          {error && <ErrorNote className="mb-3">{error}</ErrorNote>}
          <Button disabled={busy} onClick={confirm}>
            Xác nhận đơn
          </Button>
        </div>
      )}
    </section>
  );
}
