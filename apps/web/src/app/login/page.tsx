'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError, login, register } from '@/lib/api';

const FIELD =
  'w-full border border-mist bg-white px-3 py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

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

export default function LoginPage() {
  const router = useRouter();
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
      if (signingUp) await register(String(form.get('name')), email, password);
      else await login(email, password);
      router.replace('/');
    } catch (e) {
      setError(message(e as ApiError, signingUp));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl items-center gap-12 px-4 py-12 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:gap-20">
      <h1 className="overprint text-[clamp(3.75rem,11vw,8.5rem)] font-extrabold">
        Áo in theo đúng ý bạn
      </h1>

      <section aria-labelledby="login-heading">
        <h2 id="login-heading" className="text-lg font-semibold">
          {signingUp ? 'Tạo tài khoản' : 'Đăng nhập'}
        </h2>

        {error && (
          <p role="alert" className="mt-4 border-l-4 border-magenta pl-3 text-sm">
            {error}
          </p>
        )}

        <form onSubmit={submit} className="mt-6 grid gap-4">
          {signingUp && (
            <label className="grid gap-1 text-sm font-medium">
              Họ và tên
              <input name="name" autoComplete="name" required minLength={2} maxLength={100} className={FIELD} />
            </label>
          )}
          <label className="grid gap-1 text-sm font-medium">
            Email
            <input name="email" type="email" autoComplete="email" required className={FIELD} />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Mật khẩu
            <input
              name="password"
              type="password"
              autoComplete={signingUp ? 'new-password' : 'current-password'}
              required
              minLength={signingUp ? 10 : undefined}
              maxLength={128}
              className={FIELD}
            />
            {signingUp && <span className="font-normal text-muted-foreground">Ít nhất 10 kí tự.</span>}
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang xử lí…' : signingUp ? 'Tạo tài khoản' : 'Đăng nhập'}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => {
            setSigningUp(!signingUp);
            setError(null);
          }}
          className="mt-4 text-sm underline underline-offset-4 outline-none hover:text-cobalt focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {signingUp ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Tạo tài khoản'}
        </button>
      </section>
    </main>
  );
}
