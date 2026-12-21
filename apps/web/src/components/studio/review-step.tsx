'use client';

import { ConfirmDialog } from '@/components/common';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { MemberList } from '@/components/kit-roster';
import { PriceLine } from '@/components/order-panel';
import { Button, buttonVariants } from '@/components/ui/button';
import { ApiError, getDeposit, lockProduct, type DesignSession, type Workspace } from '@/lib/api';
import { hasLogo, viewLabel } from '@/lib/views';
import { DEPOSIT_PERCENT } from '@shirt-design/shared';

/** Step 3: one look at the whole order, then lock the product. The deposit is step 4, its own page. */
export function ReviewStep({
  session,
  workspace,
  onBack,
  onLocked,
}: {
  session: DesignSession;
  workspace: Workspace;
  onBack: () => void;
  onLocked: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const spec = session.specSnapshot;
  const locked = workspace.status === 'LOCKED';
  const views = workspace.views.filter((v) => v.status === 'APPROVED' && v.imageUrl);
  const members = spec.kitOrder?.members ?? [];
  const named = members.some((m) => m.name || m.number);
  // Once locked: the order, if the deposit has sent one.
  const [orderId, setOrderId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!workspace.lockedProductId) return;
    getDeposit(workspace.lockedProductId)
      .then((deposit) => setOrderId(deposit.orderId ?? null))
      .catch(() => setOrderId(null));
  }, [workspace.lockedProductId]);

  async function lock() {
    setBusy(true);
    setError('');
    try {
      await lockProduct(session.id);
      onLocked();
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <section aria-label="Duyệt và đặt hàng" className="space-y-6">
      <h2 className="text-xl font-medium tracking-tight sm:text-2xl">Kiểm tra lại trước khi đặt</h2>

      <ul className="grid grid-cols-3 gap-3 sm:max-w-2xl">
        {views.map((view) => (
          <li key={view.id} className="overflow-hidden rounded-md border border-border bg-card">
            <img
              src={view.imageUrl!}
              alt={viewLabel(view, hasLogo(session.answers))}
              className="aspect-square w-full bg-surface-stone object-contain"
            />
            <p className="px-2 py-1.5 text-xs font-medium">
              {viewLabel(view, hasLogo(session.answers))}
            </p>
          </li>
        ))}
      </ul>

      <dl className="grid max-w-2xl gap-x-4 gap-y-2 rounded-md bg-surface-subtle p-4 text-sm sm:grid-cols-[9rem_1fr]">
        <dt className="text-muted-foreground">Loại áo</dt>
        <dd>{spec.product.name}</dd>
        <dt className="text-muted-foreground">Màu áo</dt>
        <dd>{spec.colourFromDesign ? 'Theo thiết kế' : spec.colour.name}</dd>
        <dt className="text-muted-foreground">Chất liệu</dt>
        <dd>{spec.material.name}</dd>
        <dt className="text-muted-foreground">Size và số lượng</dt>
        <dd className="tabular-nums">
          {spec.size || '—'} · {spec.quantity} áo
        </dd>
        <dt className="text-muted-foreground">Tạm tính</dt>
        <dd>
          <PriceLine quote={spec.quote ?? null} />
        </dd>
      </dl>
      {named && (
        <details className="max-w-2xl text-sm" open={members.length <= 12}>
          <summary className="cursor-pointer font-medium">Danh sách {members.length} áo</summary>
          <MemberList members={members} />
        </details>
      )}

      {locked ? (
        <div className="max-w-2xl space-y-4 border-t border-border pt-5">
          <p
            role="status"
            className="rounded-md border border-status-success-border bg-status-success-bg px-4 py-3 text-sm font-medium text-status-success-fg"
          >
            {orderId
              ? 'Sản phẩm đã được chốt và đã gửi đơn.'
              : 'Sản phẩm đã được chốt. Bước cuối là đặt cọc để gửi đơn.'}
          </p>
          {orderId !== undefined && (
            <Link
              href={orderId ? `/orders/${orderId}` : `/design/${session.id}/dat-coc`}
              className={buttonVariants({ size: 'lg' })}
            >
              {orderId ? 'Xem đơn hàng' : 'Đặt cọc'}
            </Link>
          )}
        </div>
      ) : (
        <div className="max-w-2xl border-t border-border pt-5">
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="outline" onClick={onBack}>
              Quay lại: Số lượng và size
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setError('');
                setConfirming(true);
              }}
            >
              Chốt sản phẩm
            </Button>
          </div>
          {confirming && (
            <ConfirmDialog
              title="Chốt sản phẩm?"
              confirmLabel="Chốt sản phẩm"
              busy={busy}
              error={error}
              onCancel={() => setConfirming(false)}
              onConfirm={lock}
            >
              Sau khi chốt, bạn sẽ không thể sửa ảnh hoặc danh sách áo. Nếu muốn thay đổi, bạn cần
              làm lại từ mẫu này.
              <span className="mt-3 block">
                Ở bước tiếp theo, bạn sẽ nhập thông tin nhận hàng và đặt cọc{' '}
                <strong>{DEPOSIT_PERCENT}%</strong>.
              </span>
            </ConfirmDialog>
          )}
        </div>
      )}
    </section>
  );
}
