'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { AuthForm } from '@/components/auth-form';
import { homeFor, useApp } from '@/lib/app-context';

function LoginPanel() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { user, setUser } = useApp();

  useEffect(() => {
    if (!user) return;
    // Only paths on this site, so a link cannot send someone elsewhere after login.
    const local = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
    router.replace(local ?? homeFor(user.role));
  }, [user, next, router]);

  return (
    <section className="panel mx-auto max-w-md">
      <h1 className="mb-2">Chào mừng trở lại</h1>
      <AuthForm onDone={setUser} />
    </section>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginPanel />
    </Suspense>
  );
}
