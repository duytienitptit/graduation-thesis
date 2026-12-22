'use client';

import { FormEvent, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input } from '@/components/ui/input';
import { ApiError, forgotPassword } from '@/lib/api';
import { SHOP_PHONE_LABEL, SHOP_ZALO_URL } from '@/lib/contact';

function explain(error: ApiError) {
  if (error.code === 'too-many-tries')
    return 'Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.';
  if (error.status === 400) return 'Hãy nhập email hợp lệ.';
  return error.message;
}

/** Asks for a reset link, inside the login form. The API never says whether the email has an account. */
export function ForgotPassword({
  initialEmail,
  onBack,
}: {
  initialEmail: string;
  onBack: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await forgotPassword(email);
      setSentTo(email.trim());
    } catch (e) {
      setError(explain(e as ApiError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2 className="text-lg font-medium">Quên mật khẩu</h2>
      {sentTo ? (
        <p role="status" className="mt-2 text-[0.9375rem] leading-relaxed">
          Nếu <strong className="font-medium break-all">{sentTo}</strong> đã có tài khoản, bạn sẽ
          nhận được link đặt lại mật khẩu trong ít phút. Link dùng được một lần, trong 30 phút. Chưa
          thấy thư thì bạn xem thử mục thư rác nhé.
        </p>
      ) : (
        <form className="mt-2 flex flex-col gap-4" onSubmit={submit}>
          <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">
            Nhập email của tài khoản. FaxTech sẽ gửi link để bạn đặt mật khẩu mới.
          </p>
          <FieldLabel className="font-medium">
            <span>Email</span>
            <Input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="ban@lop12a.vn"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 rounded-md"
            />
          </FieldLabel>
          {error && <ErrorNote className="mt-0">{error}</ErrorNote>}
          <Button type="submit" className="h-11 w-full text-[0.9375rem]" disabled={busy}>
            {busy ? 'Đang gửi…' : 'Gửi link đặt lại'}
          </Button>
        </form>
      )}
      <p className="mt-4 text-sm text-muted-foreground">
        Không mở được hộp thư? Nhắn Zalo{' '}
        <a
          href={SHOP_ZALO_URL}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-foreground underline underline-offset-4 tabular-nums"
        >
          {SHOP_PHONE_LABEL}
        </a>{' '}
        để được đặt lại.
      </p>
      <button
        type="button"
        className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={onBack}
      >
        Quay lại đăng nhập
      </button>
    </div>
  );
}
