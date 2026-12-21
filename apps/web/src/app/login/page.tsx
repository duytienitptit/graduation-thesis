'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { AuthForm } from '@/components/auth-form';
import { homeFor, useApp } from '@/lib/app-context';

function safeLocalPath(next: string | null) {
  if (!next || !/^\/(?!\/|\\)/.test(next)) return null;
  try {
    const parsed = new URL(next, window.location.origin);
    return parsed.origin === window.location.origin
      ? `${parsed.pathname}${parsed.search}${parsed.hash}`
      : null;
  } catch {
    return null;
  }
}

function LoginPanel() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const changed = params.get('doi-mat-khau') === '1';
  const forgot = params.get('quen-mat-khau') === '1';
  const { user, setUser } = useApp();
  const [signingUp, setSigningUp] = useState(false);

  useEffect(() => {
    if (!user) return;
    // Only paths on this site, so a link cannot send someone elsewhere after login.
    router.replace(safeLocalPath(next) ?? homeFor(user.role));
  }, [user, next, router]);

  return (
    <div className="mx-auto w-full max-w-[420px] py-8 sm:py-14">
      <h1 className="text-[1.75rem] leading-tight font-medium tracking-tight text-foreground">
        {signingUp ? 'Tạo tài khoản FaxTech' : 'Đăng nhập FaxTech'}
      </h1>
      {changed && !signingUp && (
        <p
          role="status"
          className="mt-3 rounded-md border border-status-success-border bg-status-success-bg px-3 py-2 text-sm text-status-success-fg"
        >
          Đã đổi mật khẩu. Bạn đăng nhập lại bằng mật khẩu mới nhé.
        </p>
      )}
      <div className="mt-3">
        <AuthForm onDone={setUser} onModeChange={setSigningUp} forgotFirst={forgot} />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginPanel />
    </Suspense>
  );
}
