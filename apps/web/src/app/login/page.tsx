'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { AuthForm } from '@/components/auth-form';
import { homeFor, useApp } from '@/lib/app-context';

function LoginPanel() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { user, setUser } = useApp();
  const [signingUp, setSigningUp] = useState(false);

  useEffect(() => {
    if (!user) return;
    // Only paths on this site, so a link cannot send someone elsewhere after login.
    const local = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
    router.replace(local ?? homeFor(user.role));
  }, [user, next, router]);

  return (
    <div className="mx-auto w-full max-w-[420px] py-8 sm:py-14">
      <h1 className="text-[1.75rem] leading-tight font-medium tracking-tight text-foreground">
        {signingUp ? 'Tạo tài khoản FaxTech' : 'Đăng nhập FaxTech'}
      </h1>
      <div className="mt-3">
        <AuthForm onDone={setUser} onModeChange={setSigningUp} />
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
