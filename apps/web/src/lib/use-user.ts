'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useApp } from '@/lib/app-context';

/** The logged-in user. Sends anyone not logged in to the login screen, then back here. */
export function useUser() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, ready, error } = useApp();

  useEffect(() => {
    if (ready && !user && !error) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, error, router, pathname]);

  return { user, error };
}
