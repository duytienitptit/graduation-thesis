'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError, resetPassword } from '@/lib/api';

const MIN_LENGTH = 10;

function explain(error: ApiError) {
  if (error.code === 'too-many-tries')
    return 'Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.';
  if (error.status === 400) return `Mật khẩu cần từ ${MIN_LENGTH} đến 128 kí tự.`;
  return error.message;
}

/** Opened from the reset email. The token comes after "#", so no server log ever holds it. */
export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null);
  const [badLink, setBadLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (/^[0-9a-f]{64}$/.test(value)) setToken(value);
    else setBadLink(true);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const form = new FormData(event.currentTarget);
    const next = String(form.get('next'));
    if (next !== String(form.get('repeat')))
      return setError('Hai lần nhập mật khẩu mới chưa giống nhau.');
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token, next);
      // A full load: this browser may still hold a login that the API has just ended.
      window.location.assign('/login?doi-mat-khau=1');
    } catch (e) {
      const failure = e as ApiError;
      if (failure.code === 'bad-reset-link') setBadLink(true);
      else setError(explain(failure));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[420px] py-8 sm:py-14">
      <h1 className="text-[1.75rem] leading-tight font-medium tracking-tight text-foreground">
        Đặt mật khẩu mới
      </h1>
      {badLink ? (
        <>
          <ErrorNote>Link này không đúng, đã dùng rồi hoặc đã hết hạn.</ErrorNote>
          <Link
            href="/login?quen-mat-khau=1"
            className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground"
          >
            Gửi link mới
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-4" data-testid="reset-form">
          <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">
            Sau khi đổi, mọi nơi đang đăng nhập tài khoản này sẽ bị đăng xuất.
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reset-password" className="text-sm font-medium">
              Mật khẩu mới
            </label>
            <PasswordInput
              id="reset-password"
              name="next"
              autoComplete="new-password"
              required
              autoFocus
              minLength={MIN_LENGTH}
              maxLength={128}
              className="h-12 rounded-md"
            />
            <span className="text-xs text-muted-foreground">Tối thiểu {MIN_LENGTH} kí tự.</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reset-repeat" className="text-sm font-medium">
              Nhập lại mật khẩu mới
            </label>
            <PasswordInput
              id="reset-repeat"
              name="repeat"
              autoComplete="new-password"
              required
              minLength={MIN_LENGTH}
              maxLength={128}
              className="h-12 rounded-md"
            />
          </div>
          {error && <ErrorNote className="mt-0">{error}</ErrorNote>}
          <Button
            type="submit"
            className="h-11 w-full text-[0.9375rem]"
            disabled={busy || token === null}
          >
            {busy ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
          </Button>
        </form>
      )}
    </div>
  );
}
