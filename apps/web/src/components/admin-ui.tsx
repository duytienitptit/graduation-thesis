'use client';

import { useCallback, useEffect, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { DEPOSIT_PERCENT } from '@shirt-design/shared';

/** Loads once and again on `reload()`; keeps the last data while reloading. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  const reload = useCallback(() => {
    setError(null);
    run()
      .then(setData)
      .catch((e: ApiError) => setError(explain(e)));
  }, [run]);
  useEffect(reload, [reload]);
  return { data, error, reload };
}

/** Explains the API's error codes in Vietnamese, or falls back to the message. */
const ERRORS: Record<string, string> = {
  'stale-revision': 'Đơn vừa được người khác cập nhật. Trang đã tải lại, hãy kiểm tra rồi làm lại.',
  'wrong-status': 'Trạng thái đơn không cho phép thao tác này nữa.',
  'deposit-required': `Đơn cần được đặt cọc ${DEPOSIT_PERCENT}% trước khi gửi.`,
  'deposit-price-locked':
    'Đơn đã nhận cọc. Tổng tiền được giữ theo giá lúc thanh toán; chỉ chỉnh thông tin nhận hàng.',
  'no-price': 'Đơn chưa có giá. Hãy điều chỉnh đơn và nhập đơn giá trước khi xác nhận.',
  'not-confirmed':
    'Đơn đã thay đổi sau khi xác nhận. Hãy xác nhận lại với khách trước khi bàn giao.',
  'callback-time': 'Thời gian hẹn gọi lại phải ở tương lai.',
  'bad-size': 'Sản phẩm không có kích cỡ này.',
  'not-assigned': 'Task không còn ở trạng thái đang làm.',
  'not-open': 'Task đã kết thúc.',
  'designer-has-task': 'Designer đang giữ task, hãy trả task về hàng chờ trước.',
  'email-taken': 'Email này đã có tài khoản.',
  'own-password': 'Mật khẩu của chính bạn thì đổi ở trang Tài khoản cá nhân.',
  'last-admin': 'Không thể bỏ quyền hoặc khóa quản trị viên cuối cùng.',
  'account-off': 'Tài khoản đang bị khóa, hãy mở lại tài khoản trước.',
  'bad-range': 'Khoảng ngày không hợp lệ.',
  'range-too-long': 'Khoảng ngày tối đa một năm.',
  'invalid-image': 'Tệp không phải ảnh PNG, JPG hoặc WebP. Hãy chọn ảnh khác.',
  'image-required': 'Mẫu cần một ảnh.',
  'back-required': 'Áo trong nhóm này cần cả ảnh mặt sau, có tên và số mẫu.',
  'invalid-defaults': 'Câu trả lời mặc định của mẫu không hợp với loại áo.',
  'nothing-to-change': 'Không có gì thay đổi.',
};

export const explain = (e: unknown) => {
  const failure = e as ApiError;
  return (failure.code && ERRORS[failure.code]) || failure.message;
};

/** Runs an action, keeping its error and busy state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(explain(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}

export function PageTitle({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">{title}</h1>
        {text && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{text}</p>}
      </div>
      {children}
    </div>
  );
}

export function Loading({ error, data }: { error: string | null; data: unknown }) {
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (data === null) return <p className="text-muted-foreground">Đang tải…</p>;
  return null;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="panel text-muted-foreground">{children}</p>;
}

/** Match the API page size; most admin screens use 50 rows. */
export function Pager({
  page,
  setPage,
  count,
  pageSize = 50,
}: {
  page: number;
  setPage: (p: number) => void;
  count: number;
  pageSize?: number;
}) {
  if (page === 1 && count < pageSize) return null;
  return (
    <div className="mt-4 flex items-center gap-3">
      <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
        Trước
      </Button>
      <span className="text-sm">Trang {page}</span>
      <Button variant="outline" disabled={count < pageSize} onClick={() => setPage(page + 1)}>
        Tiếp
      </Button>
    </div>
  );
}

/** Exact numbered navigation for server-counted lists; stays visible on one page. */
export function NumberedPager({
  page,
  pages,
  total,
  setPage,
  disabled = false,
}: {
  page: number;
  pages: number;
  total: number;
  setPage: (page: number) => void;
  disabled?: boolean;
}) {
  const numbers = Array.from(new Set([1, pages, page - 1, page, page + 1]))
    .filter((value) => value >= 1 && value <= pages)
    .sort((a, b) => a - b);
  return (
    <nav aria-label="Các trang đơn sản xuất" className="mt-6 flex flex-wrap items-center gap-2">
      <p className="w-full text-sm text-muted-foreground">
        Trang {page}/{pages} · {total} đơn · 20 đơn/trang
      </p>
      <Button variant="outline" disabled={disabled || page <= 1} onClick={() => setPage(page - 1)}>
        Trước
      </Button>
      {numbers.map((number, index) => (
        <span key={number} className="contents">
          {index > 0 && number - numbers[index - 1] > 1 && (
            <span aria-hidden className="px-1 text-muted-foreground">
              …
            </span>
          )}
          <Button
            size="icon"
            variant={page === number ? 'default' : 'outline'}
            aria-label={`Trang ${number}`}
            aria-current={page === number ? 'page' : undefined}
            disabled={disabled}
            onClick={() => setPage(number)}
          >
            {number}
          </Button>
        </span>
      ))}
      <Button
        variant="outline"
        disabled={disabled || page >= pages}
        onClick={() => setPage(page + 1)}
      >
        Tiếp
      </Button>
    </nav>
  );
}

export function Badge({
  tone,
  children,
}: {
  tone?: 'green' | 'amber' | 'red';
  children: React.ReactNode;
}) {
  return <span className={`badge ${tone ?? ''}`}>{children}</span>;
}

export const time = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(iso))
    : '';

export const shortId = (id: string) => id.slice(0, 8);
