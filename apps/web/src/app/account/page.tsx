'use client';

import { FormEvent, useState } from 'react';
import { Heading } from '@/components/common';
import { RoleGate } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError, changePassword, ROLE_LABELS, type User } from '@/lib/api';

const MIN_LENGTH = 10;

function explain(error: ApiError) {
  if (error.code === 'wrong-password') return 'Mật khẩu hiện tại không đúng.';
  if (error.status === 429) return 'Bạn thử quá nhiều lần. Hãy đợi vài phút rồi thử lại.';
  return error.message;
}

/** The account's details, and a new password: changing it ends every login, this one too. */
function Account({ user }: { user: User }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const current = String(form.get('current'));
    const next = String(form.get('next'));
    if (next !== String(form.get('repeat')))
      return setError('Hai lần nhập mật khẩu mới chưa giống nhau.');
    if (next === current) return setError('Mật khẩu mới cần khác mật khẩu hiện tại.');
    setBusy(true);
    setError('');
    try {
      await changePassword(current, next);
      // The API has ended every session, so the next page is the login form.
      window.location.assign('/login?doi-mat-khau=1');
    } catch (e) {
      setError(explain(e as ApiError));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl pb-16">
      <Heading title="Tài khoản" />
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-b border-border pb-6 text-sm">
        <dt className="text-muted-foreground">Họ tên</dt>
        <dd className="font-medium">{user.name}</dd>
        <dt className="text-muted-foreground">Email</dt>
        <dd className="font-medium break-all">{user.email}</dd>
        <dt className="text-muted-foreground">Vai trò</dt>
        <dd className="font-medium">{ROLE_LABELS[user.role]}</dd>
      </dl>

      <form onSubmit={submit} className="mt-6 space-y-4" data-testid="password-form">
        <div>
          <h2 className="text-lg font-medium">Đổi mật khẩu</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sau khi đổi, mọi nơi đang đăng nhập tài khoản này sẽ bị đăng xuất. Bạn đăng nhập lại
            bằng mật khẩu mới.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="current-password" className="text-sm font-medium">
            Mật khẩu hiện tại
          </label>
          <PasswordInput
            id="current-password"
            name="current"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-password" className="text-sm font-medium">
            Mật khẩu mới
          </label>
          <PasswordInput
            id="new-password"
            name="next"
            autoComplete="new-password"
            required
            minLength={MIN_LENGTH}
            maxLength={128}
          />
          <span className="text-xs text-muted-foreground">Tối thiểu {MIN_LENGTH} kí tự.</span>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="repeat-password" className="text-sm font-medium">
            Nhập lại mật khẩu mới
          </label>
          <PasswordInput
            id="repeat-password"
            name="repeat"
            autoComplete="new-password"
            required
            minLength={MIN_LENGTH}
            maxLength={128}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang đổi…' : 'Đổi mật khẩu'}
        </Button>
      </form>
    </div>
  );
}

export default function AccountPage() {
  return (
    <RoleGate roles={['CUSTOMER', 'DESIGNER', 'PRODUCTION', 'ADMIN']}>
      {(user) => <Account user={user} />}
    </RoleGate>
  );
}
