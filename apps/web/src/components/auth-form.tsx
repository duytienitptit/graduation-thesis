'use client';

import { FormEvent, useRef, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { ForgotPassword } from '@/components/forgot-password';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError, login, register, User } from '@/lib/api';

function message(error: ApiError, signingUp: boolean) {
  if (error.code === 'wrong-login') return 'Email hoặc mật khẩu không đúng.';
  if (error.code === 'email-taken') return 'Email này đã có tài khoản. Hãy đăng nhập.';
  if (error.code === 'too-many-tries')
    return 'Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.';
  if (error.status === 400) {
    return signingUp
      ? 'Hãy nhập họ tên từ 2 kí tự, email hợp lệ và mật khẩu từ 10 kí tự.'
      : 'Hãy nhập email hợp lệ và mật khẩu.';
  }
  return error.message;
}

/**
 * Login, or sign-up as a customer, used by the login page and the login dialog. `onModeChange`
 * lets the page or dialog title follow the mode; `forgotFirst` opens on the forgotten password.
 */
export function AuthForm({
  onDone,
  onModeChange,
  forgotFirst = false,
}: {
  onDone: (user: User) => void;
  onModeChange?: (signingUp: boolean) => void;
  forgotFirst?: boolean;
}) {
  const [signingUp, setSigningUp] = useState(false);
  const [forgot, setForgot] = useState(forgotFirst);
  const emailField = useRef<HTMLInputElement>(null);
  // Kept between the two forms, so nobody types the email twice.
  const [typedEmail, setTypedEmail] = useState('');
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

  if (forgot) {
    return <ForgotPassword initialEmail={typedEmail} onBack={() => setForgot(false)} />;
  }

  return (
    <div>
      <p className="mb-6 text-[0.9375rem] leading-relaxed text-muted-foreground">
        Lưu bản thiết kế, làm việc cùng designer và theo dõi tiến độ đơn áo nhóm.
      </p>

      <form className="flex flex-col gap-4" onSubmit={submit}>
        {signingUp && (
          <FieldLabel className="font-medium">
            <span>Họ và tên</span>
            <Input
              name="name"
              autoComplete="name"
              placeholder="Nguyễn Văn A"
              required
              minLength={2}
              maxLength={100}
              className="h-12 rounded-md"
            />
          </FieldLabel>
        )}

        <FieldLabel className="font-medium">
          <span>Email</span>
          <Input
            ref={emailField}
            defaultValue={typedEmail}
            name="email"
            type="email"
            autoComplete="email"
            placeholder="ban@lop12a.vn"
            required
            autoFocus
            className="h-12 rounded-md"
          />
        </FieldLabel>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="auth-password" className="text-sm font-medium text-foreground">
            Mật khẩu
          </label>
          {/* A new key on a mode change clears the typed password and hides it again. */}
          <PasswordInput
            key={signingUp ? 'sign-up' : 'log-in'}
            id="auth-password"
            name="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            placeholder={signingUp ? 'Tối thiểu 10 kí tự' : '••••••••••'}
            required
            minLength={signingUp ? 10 : undefined}
            maxLength={128}
            className="h-12 rounded-md"
          />
          {signingUp ? (
            <span className="text-xs text-muted-foreground">Tối thiểu 10 kí tự.</span>
          ) : (
            <button
              type="button"
              className="inline-flex min-h-11 items-center self-start text-sm font-medium text-foreground underline underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => {
                setTypedEmail(emailField.current?.value ?? '');
                setError(null);
                setForgot(true);
              }}
            >
              Quên mật khẩu?
            </button>
          )}
        </div>

        {error && <ErrorNote className="mt-1">{error}</ErrorNote>}

        <Button type="submit" className="mt-2 h-11 w-full text-[0.9375rem]" disabled={busy}>
          {busy ? 'Đang xử lí…' : signingUp ? 'Tạo tài khoản' : 'Đăng nhập'}
        </Button>
      </form>

      <div className="mt-5 pt-2">
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onClick={() => {
            setSigningUp(!signingUp);
            onModeChange?.(!signingUp);
            setError(null);
          }}
        >
          {signingUp ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng kí'}
        </button>
      </div>
    </div>
  );
}
