'use client';

import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError, login, register, User } from '@/lib/api';

function message(error: ApiError, signingUp: boolean) {
  if (error.code === 'wrong-login') return 'Email hoặc mật khẩu không đúng.';
  if (error.code === 'email-taken') return 'Email này đã có tài khoản. Hãy đăng nhập.';
  if (error.code === 'too-many-tries') return 'Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.';
  if (error.status === 400) {
    return signingUp
      ? 'Hãy nhập họ tên từ 2 kí tự, email hợp lệ và mật khẩu từ 10 kí tự.'
      : 'Hãy nhập email hợp lệ và mật khẩu.';
  }
  return error.message;
}

/** Login, or sign-up as a customer, used by the login page and the login dialog. */
export function AuthForm({ onDone }: { onDone: (user: User) => void }) {
  const [signingUp, setSigningUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email'));
    const password = String(form.get('password'));
    setBusy(true);
    setError(null);
    try {
      onDone(
        signingUp
          ? await register(String(form.get('name')), email, password)
          : await login(email, password),
      );
    } catch (e) {
      setError(message(e as ApiError, signingUp));
      setBusy(false);
    }
  }

  return (
    <>
      <p className="muted mb-5">Lưu ý tưởng, cộng tác cùng designer và theo dõi từng đơn hàng.</p>
      <form className="form-stack" onSubmit={submit}>
        {signingUp && (
          <label>
            Họ và tên
            <input name="name" autoComplete="name" required minLength={2} maxLength={100} />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required autoFocus />
        </label>
        <label>
          Mật khẩu
          <input
            name="password"
            type="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            required
            minLength={signingUp ? 10 : undefined}
            maxLength={128}
          />
          {signingUp && <small>Tối thiểu 10 kí tự.</small>}
        </label>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang xử lí…' : signingUp ? 'Tạo tài khoản' : 'Đăng nhập'}
        </Button>
      </form>
      <button
        type="button"
        className="text-link mt-5"
        onClick={() => {
          setSigningUp(!signingUp);
          setError(null);
        }}
      >
        {signingUp ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng kí'}
      </button>
    </>
  );
}
