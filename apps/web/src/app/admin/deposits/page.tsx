'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Loading, PageTitle, Pager, shortId, time, useLoad } from '@/components/admin-ui';
import { RoleGate } from '@/components/role-gate';
import { Badge } from '@/components/ui/badge';
import { api, money } from '@/lib/api';
import { useOrderEvents } from '@/lib/use-order-events';

interface Review {
  id: string;
  reason: string;
  paymentId: string | null;
  createdAt: string;
  amount: number;
  content: string;
}
const REASONS: Record<string, string> = {
  'amount-mismatch': 'Số tiền không khớp',
  'unknown-payment-code': 'Không khớp mã đặt cọc',
  'extra-transfer': 'Có thêm giao dịch sau khi nhận đủ cọc',
  'cancelled-qr': 'Chuyển vào mã QR khách đã hủy',
  'missing-checkout-details': 'Thiếu thông tin nhận hàng',
};

interface Transaction {
  id: string;
  lockedProductId: string;
  status: string;
  amount: number;
  total: number;
  provider: string;
  paymentCode: string | null;
  environment: string;
  transId: string | null;
  paidAt: string | null;
  createdAt: string;
  customer: { name: string; email: string };
  orderId: string | null;
  orderCode: string | null;
}
const LABELS: Record<string, string> = {
  CREATING: 'Đang khởi tạo',
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã nhận cọc',
  FAILED: 'Chưa thành công',
  CANCELLED: 'Khách đã hủy QR',
};

function Transactions() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(
    () =>
      api<{
        items: Transaction[];
        total: number;
        reviews: Review[];
        automaticConfirmation: boolean;
      }>(`/deposits/admin/list?page=${page}`),
    [page],
  );
  useOrderEvents(reload, true, 'deposit.changed');
  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle title="Giao dịch tiền cọc" text="Khoản cọc đã nhận và đơn đi kèm." />
      <Loading data={data} error={error} />
      {data && (
        <>
          {!data.automaticConfirmation && (
            <p className="mb-4 rounded-md border border-border p-4 text-sm">
              Chưa kết nối dịch vụ xác nhận tiền tự động. Các mã QR đang chờ đối soát; hệ thống chưa
              tự ghi nhận cọc hoặc tạo đơn mới.
            </p>
          )}
          <p className="mb-4 text-sm text-muted-foreground">
            {data.total} giao dịch · Trang {page}
          </p>
          {!data.items.length ? (
            <p className="panel text-sm text-muted-foreground">
              Chưa có giao dịch tiền cọc. Giao dịch sẽ xuất hiện khi khách bắt đầu thanh toán.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {data.items.map((item) => (
                <li key={item.id} className="grid gap-4 p-5 lg:grid-cols-3">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{item.customer.name}</p>
                    <p className="mt-1 break-words text-sm text-muted-foreground">
                      {item.customer.email}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {item.provider === 'SEPAY' ? 'Chuyển khoản ngân hàng' : 'MoMo'}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Yêu cầu #{shortId(item.lockedProductId)} · {time(item.createdAt)}
                    </p>
                  </div>
                  <div className="text-sm">
                    <Badge
                      tone={
                        item.status === 'PAID'
                          ? 'success'
                          : item.status === 'FAILED'
                            ? 'danger'
                            : item.status === 'CANCELLED'
                              ? 'neutral'
                              : 'pending'
                      }
                    >
                      {LABELS[item.status]}
                    </Badge>
                    <p className="mt-2 font-medium tabular-nums">
                      {item.status === 'PAID' ? 'Đã nhận: ' : 'Cọc cần thanh toán: '}
                      {money(item.amount)}
                    </p>
                    <p className="mt-1 text-muted-foreground">Giá trị đơn: {money(item.total)}</p>
                    {item.environment === 'sandbox' && (
                      <p className="mt-1 text-xs text-muted-foreground">Giao dịch thử nghiệm</p>
                    )}
                  </div>
                  <div className="min-w-0 text-sm">
                    <p className="text-muted-foreground">Mã giao dịch</p>
                    <p className="mt-1 break-all">{item.transId || 'Chưa có'}</p>
                    {item.paidAt && (
                      <p className="mt-1 text-muted-foreground">Nhận cọc lúc {time(item.paidAt)}</p>
                    )}
                    {item.orderId ? (
                      <Link
                        className="mt-3 inline-block min-h-11 py-2.5 font-medium underline underline-offset-4"
                        href={`/admin/orders/${item.orderId}`}
                      >
                        Xem đơn {item.orderCode || shortId(item.orderId)}
                      </Link>
                    ) : (
                      <p className="mt-3">
                        {item.status === 'PAID'
                          ? 'Đã nhận cọc, cần kiểm tra thông tin đặt hàng'
                          : item.status === 'CANCELLED'
                            ? 'Khách đổi mã giảm giá và tạo QR khác'
                            : 'Chờ nhận đủ cọc để tự tạo đơn'}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {!!data.reviews.length && (
            <section className="mt-8">
              <h2 className="text-xl font-medium">Giao dịch cần đối soát</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Tối đa 20 giao dịch gần nhất chưa khớp tự động. Kiểm tra sao kê và liên hệ khách
                trước khi xử lí tiền cọc.
              </p>
              <ul className="mt-4 divide-y divide-border rounded-md border border-border">
                {data.reviews.map((item) => (
                  <li key={item.id} className="grid gap-2 p-5 text-sm sm:grid-cols-2">
                    <div>
                      <p className="font-medium">{REASONS[item.reason] ?? item.reason}</p>
                      <p className="mt-1 break-all text-muted-foreground">
                        {item.id} · {time(item.createdAt)}
                      </p>
                    </div>
                    <div>
                      <p className="font-medium tabular-nums">{money(item.amount)}</p>
                      <p className="mt-1 break-words">{item.content}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Pager page={page} setPage={setPage} count={data.items.length} />
        </>
      )}
    </div>
  );
}

export default function AdminDepositsPage() {
  return <RoleGate roles={['ADMIN']}>{() => <Transactions />}</RoleGate>;
}
