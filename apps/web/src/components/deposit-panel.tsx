'use client';

import { useCallback, useEffect, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  applyDiscount,
  removeDiscount,
  beginDeposit,
  cancelDepositQr,
  completeDepositCheckout,
  CheckoutDetails,
  DepositState,
  getDeposit,
  money,
} from '@/lib/api';
import { FieldLabel, Input } from '@/components/ui/input';
import { COUPON_ERRORS, discountError } from '@/lib/discounts';
import { useOrderEvents } from '@/lib/use-order-events';
import { ShopContact } from '@/components/shop-contact';
import { DEPOSIT_PERCENT } from '@shirt-design/shared';

export function DepositPanel({
  lockedProductId,
  designId,
  beforePay,
  onChange,
}: {
  lockedProductId: string;
  designId: string;
  beforePay: () => CheckoutDetails | null;
  onChange: (data: DepositState) => void;
}) {
  const [data, setData] = useState<DepositState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qrFailed, setQrFailed] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  useEffect(() => {
    setCouponCode(data?.couponCode ?? '');
  }, [data?.couponCode]);
  const accept = useCallback((next: DepositState) => {
    setData((previous) =>
      previous?.status === 'PAID' && next.status !== 'PAID' ? previous : next,
    );
  }, []);
  const reload = useCallback(() => {
    getDeposit(lockedProductId)
      .then(accept)
      .catch(() => setError('Chưa tải được thông tin đặt cọc. Hãy thử tải lại.'));
  }, [lockedProductId, accept]);
  useEffect(reload, [reload]);
  useOrderEvents(reload, true, 'deposit.changed');
  useEffect(() => {
    if (data) onChange(data);
  }, [data, onChange]);
  useEffect(() => {
    if (!data || !['CREATING', 'PENDING'].includes(data.status)) return;
    const timer = window.setInterval(reload, 5000);
    window.addEventListener('focus', reload);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [data?.status, reload]);

  async function pay() {
    const details = beforePay();
    if (!details) return;
    setBusy(true);
    setError('');
    try {
      const next = data?.needsDetails
        ? await completeDepositCheckout(lockedProductId, details)
        : await beginDeposit(lockedProductId, data!.total!, details);
      accept(next);
      if (next.status !== 'PAID' && next.payUrl) window.location.assign(next.payUrl);
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(
        code && COUPON_ERRORS[code]
          ? COUPON_ERRORS[code]
          : 'Chưa hoàn tất yêu cầu. Nếu bạn đã chuyển tiền, hãy tải lại thông tin cọc trước khi thử lại.',
      );
      reload();
    } finally {
      setBusy(false);
    }
  }

  async function changeCoupon(remove = false) {
    if (!remove && !/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(couponCode.trim())) {
      setCouponError('Mã gồm 3–40 kí tự: chữ A–Z, số, dấu gạch ngang hoặc gạch dưới.');
      return;
    }
    setBusy(true);
    setCouponError('');
    try {
      accept(
        remove
          ? await removeDiscount(lockedProductId)
          : await applyDiscount(lockedProductId, couponCode),
      );
    } catch (e) {
      setCouponError(discountError(e));
    } finally {
      setBusy(false);
    }
  }

  async function cancelQr() {
    setBusy(true);
    setError('');
    try {
      accept(await cancelDepositQr(lockedProductId, data!.paymentId!));
      setQrFailed(false);
      setCouponError('');
    } catch {
      setError('Chưa hủy được mã QR. Có thể cửa hàng vừa nhận được cọc; hãy xem lại trạng thái.');
      reload();
    } finally {
      setConfirmCancel(false);
      setBusy(false);
    }
  }

  const bank = data?.provider === 'SEPAY';
  const pending = data && ['CREATING', 'PENDING'].includes(data.status);
  // Any state the customer cannot finish alone ends with the shop's contacts.
  const stuck =
    !!data &&
    data.status !== 'PAID' &&
    (data.total == null ||
      !data.available ||
      !data.canPay ||
      (bank && !data.automaticConfirmation));
  return (
    <section aria-label={`Đặt cọc ${DEPOSIT_PERCENT}%`} className="border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-medium">
          Đặt cọc {DEPOSIT_PERCENT}%{bank ? ' bằng chuyển khoản QR' : ' qua MoMo'}
        </h3>
        {data?.status === 'PAID' ? (
          <Badge tone="success">Đã nhận cọc</Badge>
        ) : (
          <Badge tone="pending">{pending ? 'Chờ nhận cọc' : 'Chưa nhận cọc'}</Badge>
        )}
      </div>
      {(!data || data.available) && (
        <p className="mt-2 text-sm font-normal text-muted-foreground">
          {data?.automaticConfirmation
            ? 'Nhận đủ cọc, đơn tự chuyển cho cửa hàng. Cửa hàng gọi bạn xác nhận trước khi in.'
            : 'Quét QR để chuyển khoản cọc. Tạo QR không có nghĩa là cửa hàng đã nhận được tiền.'}
        </p>
      )}
      {!data && !error && (
        <p role="status" className="mt-4 text-sm">
          Đang tính khoản cọc…
        </p>
      )}
      {data && (
        <>
          {data.canChangeCoupon && (
            <div className="mt-5" data-testid="coupon-entry">
              <FieldLabel>
                <span>Mã giảm giá</span>
                <Input
                  value={couponCode}
                  maxLength={40}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Nhập mã cửa hàng gửi cho bạn"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (couponCode.trim() && !busy) void changeCoupon();
                    }
                  }}
                />
              </FieldLabel>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !couponCode.trim()}
                  onClick={() => changeCoupon()}
                >
                  Áp dụng mã
                </Button>
                {data.couponCode && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => changeCoupon(true)}
                  >
                    Bỏ mã
                  </Button>
                )}
              </div>
              {(couponError || data.couponIssue) && (
                <ErrorNote>
                  {couponError ||
                    COUPON_ERRORS[data.couponIssue!] ||
                    'Mã không còn dùng được. Hãy bỏ mã hoặc nhập mã khác.'}
                </ErrorNote>
              )}
              {data.coupon && !data.couponIssue && (
                <p role="status" className="mt-3 text-sm">
                  Đã áp dụng mã{' '}
                  <strong className="break-all font-medium">{data.coupon.code}</strong>.
                </p>
              )}
            </div>
          )}
          {data.canCancelQr && (
            <div className="mt-4">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setConfirmCancel(true)}
                data-testid="change-coupon"
              >
                Quay lại đổi mã giảm giá
              </Button>
              <Dialog open={confirmCancel} onOpenChange={setConfirmCancel}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Hủy mã QR này để đổi mã giảm giá?</DialogTitle>
                    <DialogDescription>
                      Mã QR hiện tại sẽ không dùng được nữa và đơn trở về giá gốc. Bạn nhập lại mã
                      giảm giá nếu có, rồi tạo QR mới. Nếu bạn đã chuyển tiền, đừng hủy; hãy chờ hệ
                      thống xác nhận.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => setConfirmCancel(false)}
                    >
                      Giữ mã QR này
                    </Button>
                    <Button type="button" disabled={busy} onClick={cancelQr}>
                      {busy ? 'Đang hủy…' : 'Hủy QR và đổi mã'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          )}
          {!data.canChangeCoupon && !data.canCancelQr && data.status !== 'PAID' && (
            <p className="mt-4 text-sm text-muted-foreground">
              Mã giảm giá cần được nhập trước khi tạo QR. Yêu cầu thanh toán này đã giữ nguyên tổng
              tiền.
            </p>
          )}
          {data.total != null ? (
            <dl className="mt-5 grid gap-3 text-sm">
              {data.coupon && (
                <>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Tổng trước mã giảm giá</dt>
                    <dd className="tabular-nums">{money(data.coupon.subtotal)}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt className="break-all">Mã {data.coupon.code}</dt>
                    <dd className="tabular-nums">−{money(data.coupon.discountAmount)}</dd>
                  </div>
                </>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">
                  {data.coupon ? 'Tổng sau giảm giá' : 'Tổng giá trị đơn'}
                </dt>
                <dd className="tabular-nums">{money(data.total)}</dd>
              </div>
              <div className="flex justify-between gap-4 border-y border-border py-3">
                <dt className="font-medium">
                  Cọc {DEPOSIT_PERCENT}% {data.status === 'PAID' ? 'đã nhận' : 'cần thanh toán'}
                </dt>
                <dd className="text-lg font-medium tabular-nums">{money(data.deposit!)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Còn lại sau khi cọc</dt>
                <dd className="tabular-nums">{money(data.remaining!)}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-sm">Đơn chưa có giá để tính cọc.</p>
          )}
          {data.status === 'PAID' ? (
            <>
              <p role="status" className="mt-4 text-sm font-medium">
                {data.orderId
                  ? 'Đã nhận cọc và chuyển đơn cho quản lí xác nhận.'
                  : 'Đã nhận cọc. Hãy hoàn tất thông tin nhận hàng để hệ thống tạo đơn.'}
              </p>
              {data.needsDetails && (
                <Button type="button" onClick={pay} disabled={busy} className="mt-4">
                  {busy ? 'Đang lưu…' : 'Hoàn tất thông tin nhận hàng'}
                </Button>
              )}
            </>
          ) : (
            <>
              {data.environment === 'sandbox' && data.available && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Đang ở chế độ thử nghiệm. Không chuyển tiền thật vào yêu cầu thử nghiệm.
                </p>
              )}
              {!data.available && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Đặt cọc {bank ? 'qua ngân hàng' : 'MoMo'} hiện chưa dùng được.
                </p>
              )}
              {bank && data.available && !data.automaticConfirmation && (
                <p role="status" className="mt-4 text-sm font-medium">
                  Chưa kết nối xác nhận tiền tự động. Khoản cọc sẽ chưa được hệ thống ghi nhận và
                  đơn chưa tự chuyển cho quản lí. Nếu đã chuyển tiền, hãy báo cửa hàng để đối soát.
                </p>
              )}
              {data.total != null && !data.canPay && (
                <p className="mt-4 text-sm">Khoản cọc nằm ngoài hạn mức thanh toán trên web.</p>
              )}
              {bank && data.qrUrl && data.bankDetails && (
                <div className="mt-5 grid gap-5 sm:grid-cols-[180px_1fr]">
                  <div>
                    {!qrFailed ? (
                      <img
                        src={data.qrUrl}
                        alt={`QR chuyển khoản cọc ${money(data.deposit!)} với nội dung ${data.paymentCode}`}
                        width={180}
                        height={180}
                        className="h-auto w-44 max-w-full"
                        onError={() => setQrFailed(true)}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <p className="text-sm">
                        Chưa tải được QR. Bạn có thể chuyển khoản theo thông tin bên cạnh.
                      </p>
                    )}
                  </div>
                  <dl className="min-w-0 space-y-2 text-sm">
                    <div>
                      <dt className="text-muted-foreground">Ngân hàng</dt>
                      <dd>{data.bankDetails.bankGateway}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Số tài khoản</dt>
                      <dd className="break-all font-medium">{data.bankDetails.accountNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Chủ tài khoản</dt>
                      <dd>{data.bankDetails.accountName}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Nội dung chuyển khoản</dt>
                      <dd className="break-all font-medium">{data.paymentCode}</dd>
                    </div>
                  </dl>
                  <p className="text-sm text-muted-foreground sm:col-span-2">
                    Kiểm tra tên người nhận trong ứng dụng ngân hàng trước khi chuyển. Chuyển đúng
                    số tiền, giữ nguyên nội dung và không chuyển thêm lần nữa khi chờ xác nhận.
                  </p>
                </div>
              )}
              {pending && (
                <p role="status" className="mt-4 text-sm">
                  {data.automaticConfirmation
                    ? 'Đang chờ xác nhận tiền cọc. Bạn có thể đóng trang; hệ thống vẫn tự tạo đơn khi nhận được xác nhận thanh toán.'
                    : 'Chờ cửa hàng đối soát khoản cọc.'}
                </p>
              )}
              {data.status === 'FAILED' && (
                <p className="mt-4 text-sm">
                  Giao dịch chưa thành công hoặc đã hủy. Bạn có thể thử thanh toán lại.
                </p>
              )}
              {stuck && <ShopContact designId={designId} />}
              {(!bank || !pending) && data.available && (
                <Button
                  type="button"
                  className="mt-5"
                  onClick={pay}
                  disabled={busy || !data.available || !data.canPay}
                >
                  {busy
                    ? 'Đang xử lí…'
                    : bank
                      ? 'Tạo mã QR đặt cọc'
                      : data.payUrl
                        ? 'Tiếp tục thanh toán MoMo'
                        : 'Đặt cọc qua MoMo'}
                </Button>
              )}
            </>
          )}
        </>
      )}
      {error && (
        <>
          <ErrorNote>{error}</ErrorNote>
          <Button type="button" variant="outline" onClick={reload} className="mt-3">
            Tải lại thông tin cọc
          </Button>
        </>
      )}
    </section>
  );
}

export function DepositReceipt({
  amount,
  total,
  paidAt,
  transactionId,
}: {
  amount?: number;
  total?: number;
  paidAt?: string | null;
  transactionId?: string | null;
}) {
  if (!amount || !paidAt) return null;
  return (
    <section
      className="mt-5 rounded-md border border-border bg-surface-subtle p-5"
      aria-label="Khoản cọc đã nhận"
    >
      <h3 className="text-lg font-medium">Khoản cọc đã nhận</h3>
      <dl className="mt-3 grid gap-2 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <dt>Đã nhận cọc</dt>
          <dd className="font-medium tabular-nums">{money(amount)}</dd>
        </div>
        {total != null && (
          <div className="flex flex-wrap justify-between gap-2">
            <dt>Còn lại</dt>
            <dd className="tabular-nums">{money(Math.max(0, total - amount))}</dd>
          </div>
        )}
        {transactionId && (
          <div>
            <dt className="text-muted-foreground">Mã giao dịch</dt>
            <dd className="break-all">{transactionId}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
