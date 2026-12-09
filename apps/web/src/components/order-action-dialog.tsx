'use client';

import { FormEvent, useState } from 'react';
import { WORKSHOP_ACTION_HELP } from '@/components/workshop-desk';
import { useAction, useLoad } from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { ACTION_LABELS, actOnOrder, DeskOrderDetail, OrderActionName } from '@/lib/admin-api';
import { colourFromDesign, listProducts, orderCode } from '@/lib/api';

const CONFIRM_TEXT: Partial<Record<OrderActionName, string>> = {
  CONFIRM: 'Tôi đã gọi và khách đồng ý thiết kế, kích cỡ, số lượng và giá.',
  HANDOFF: 'Tôi đã kiểm tra hồ sơ in và nội dung đã chốt.',
  RECEIVE: 'Xưởng đã nhận đủ ảnh và thông số để sản xuất.',
  START_PRODUCTION: 'Xưởng bắt đầu sản xuất theo đúng mẫu và thông số đã chốt.',
  COMPLETE_PRODUCTION: 'Xưởng đã sản xuất xong số lượng áo của đơn hàng.',
  SHIP: 'Xưởng đã gửi hàng cho đơn vị vận chuyển hoặc bàn giao để giao khách.',
};

export function ActionDialog({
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
  const workshopHelp = WORKSHOP_ACTION_HELP[action];
  const [note, setNote] = useState('');
  const [when, setWhen] = useState('');
  const [size, setSize] = useState(order.snapshot.size);
  const [quantity, setQuantity] = useState(String(order.snapshot.quantity));
  const [unitPrice, setUnitPrice] = useState(String(order.snapshot.quote?.unitPrice ?? ''));
  const [phone, setPhone] = useState(order.phone ?? '');
  const [contactName, setContactName] = useState(order.contactName ?? '');
  const [deliveryAddress, setDeliveryAddress] = useState(order.deliveryAddress ?? '');
  const { data: products } = useLoad(
    () => (action === 'ADJUST' ? listProducts() : Promise.resolve([])),
    [action],
  );
  const sizes = products?.find((p) => p.id === order.snapshot.product.id)?.sizes ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const body: Record<string, unknown> = { action, note, revision: order.revision };
    if (action === 'CALLBACK') body.nextContactAt = new Date(when).toISOString();
    if (action === 'ADJUST') {
      Object.assign(body, {
        size,
        quantity: Number(quantity),
        phone,
        contactName,
        ...(deliveryAddress.trim() ? { deliveryAddress: deliveryAddress.trim() } : {}),
      });
      if (unitPrice !== '' && Number(unitPrice) !== order.snapshot.quote?.unitPrice) {
        body.unitPrice = Number(unitPrice);
      }
    }
    const ok = await run(() => actOnOrder(order.id, body));
    if (ok) done();
    else onStale();
  }

  return (
    <Modal
      title={ACTION_LABELS[action]}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit} className="grid gap-4" aria-busy={busy}>
        {workshopHelp && (
          <div>
            <p className="font-medium">
              {order.snapshot.product.name} · {orderCode(order)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {order.snapshot.quantity} áo · Size {order.snapshot.size} ·{' '}
              {colourFromDesign(order.snapshot) ? 'Màu theo thiết kế' : order.snapshot.colour.name}
            </p>
            <p className="mt-3 text-sm">{workshopHelp.result}</p>
          </div>
        )}
        {action === 'CALLBACK' && (
          <label className="grid gap-1.5">
            <span className="font-semibold">Gọi lại lúc</span>
            <input
              type="datetime-local"
              required
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </label>
        )}
        {action === 'ADJUST' && (
          <>
            <p className="text-sm text-muted-foreground">
              Chỉ đổi được kích cỡ, số lượng, đơn giá và thông tin nhận hàng; loại áo, màu và chất
              liệu giữ như thiết kế. Sau khi điều chỉnh, đơn cần được khách xác nhận lại.
            </p>
            {order.depositPaidAt && (
              <p className="text-sm text-muted-foreground">
                Đơn đã nhận cọc. Tổng tiền được giữ theo giá lúc thanh toán; bạn có thể chỉnh thông
                tin nhận hàng.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="font-semibold">Kích cỡ</span>
                <select
                  disabled={!!order.snapshot.members}
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                >
                  {[
                    order.snapshot.size,
                    ...sizes.map((s) => s.id).filter((s) => s !== order.snapshot.size),
                  ].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5">
                <span className="font-semibold">Số lượng</span>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  disabled={!!order.depositPaidAt || !!order.snapshot.members}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </label>
              <label className="grid gap-1.5">
                <span className="font-semibold">Đơn giá thống nhất (đ)</span>
                <input
                  type="number"
                  disabled={!!order.depositPaidAt}
                  min={0}
                  max={100000000}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="Để trống: giữ giá danh mục"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="font-semibold">Số điện thoại</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
              <label className="grid gap-1.5 sm:col-span-2">
                <span className="font-semibold">Tên người nhận</span>
                <input
                  maxLength={120}
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                />
              </label>
              <label className="grid gap-1.5 sm:col-span-2">
                <span className="font-semibold">Địa chỉ nhận hàng</span>
                <textarea
                  required
                  minLength={5}
                  maxLength={500}
                  rows={3}
                  value={deliveryAddress}
                  onChange={(event) => setDeliveryAddress(event.target.value)}
                  placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố…"
                />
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
                : ['RECEIVE', 'START_PRODUCTION', 'COMPLETE_PRODUCTION', 'SHIP'].includes(action)
                  ? 'Ghi chú của xưởng (bắt buộc)'
                  : 'Nội dung cuộc gọi'}
          </span>
          <textarea
            aria-label={
              ['RECEIVE', 'START_PRODUCTION', 'COMPLETE_PRODUCTION', 'SHIP'].includes(action)
                ? 'Ghi chú của xưởng'
                : undefined
            }
            placeholder={workshopHelp?.example}
            disabled={busy}
            rows={3}
            required
            minLength={3}
            maxLength={3000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {CONFIRM_TEXT[action] && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" disabled={busy} required className="mt-1 !w-auto" />
            {CONFIRM_TEXT[action]}
          </label>
        )}
        {workshopHelp && (
          <p className="text-xs text-muted-foreground">
            Ghi chú được lưu trong lịch sử sản xuất. Nhập từ 3 đến 3.000 ký tự.
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex flex-wrap justify-end gap-2">
          {workshopHelp && (
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Quay lại
            </Button>
          )}
          <Button
            type="submit"
            disabled={busy}
            variant={action === 'CANCEL' ? 'destructive' : 'default'}
          >
            {busy ? 'Đang lưu…' : ACTION_LABELS[action]}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
