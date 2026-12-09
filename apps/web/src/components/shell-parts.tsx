'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AuthForm } from '@/components/auth-form';
import { Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS } from '@/lib/api';
import { homeFor, useApp } from '@/lib/app-context';
import { cn } from '@/lib/utils';

/* The shell's wordmark, the phone menu and the login dialog. */

export type NavItem = { href: string; label: string; icon: typeof Sparkles; also?: string[] };

export function BrandWordmark({ href = '/' }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 rounded-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <svg aria-hidden="true" viewBox="0 0 32 20" fill="none" className="h-4 w-7 shrink-0">
        <path d="M2 17L10.5 3H18L9.5 17H2Z" fill="currentColor" />
        <path d="M14.5 17L20.5 7H29.5L26.5 12H20.8L17.8 17H14.5Z" fill="currentColor" />
      </svg>
      <span className="font-display text-[1.375rem] leading-none tracking-[0.02em] uppercase">
        FAXTECH
      </span>
    </Link>
  );
}

export function MobileNavDrawer({
  open,
  onOpenChange,
  brandHref,
  nav,
  current,
  user,
  onLoginPage,
  askLogin,
  logout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brandHref: string;
  nav: NavItem[];
  current: NavItem | undefined;
  user: ReturnType<typeof useApp>['user'];
  onLoginPage: boolean;
  askLogin: () => void;
  logout: () => Promise<void>;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-foreground/45 backdrop-blur-[2px] transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <DialogPrimitive.Popup
          aria-label="Menu điều hướng"
          className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,88vw)] flex-col border-r border-border bg-background p-5 shadow-[var(--shadow-dialog)] transition-transform duration-200 ease-[var(--ease-out-expo)] outline-none data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full"
        >
          <div className="flex items-center justify-between border-b border-border pb-4">
            <BrandWordmark href={brandHref} />
            <DialogPrimitive.Close
              render={<Button variant="ghost" size="icon-sm" aria-label="Đóng menu" />}
            >
              <X className="size-5" />
            </DialogPrimitive.Close>
          </div>

          <nav aria-label="Menu di động" className="mt-4 flex-1 space-y-1 overflow-y-auto">
            {nav.map((item) => {
              const active = item === current;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onOpenChange(false)}
                  className={cn(
                    'flex min-h-12 items-center gap-3 rounded-sm px-3.5 py-2.5 text-base font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-foreground text-background'
                      : 'text-foreground hover:bg-surface-subtle',
                  )}
                >
                  <item.icon className="size-[18px] shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-border pt-4">
            {user ? (
              <div className="flex items-center justify-between gap-3">
                <Link
                  href="/account"
                  onClick={() => onOpenChange(false)}
                  className="min-w-0 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <p className="truncate text-sm font-medium text-foreground underline-offset-4 hover:underline">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {ROLE_LABELS[user.role]} · Tài khoản
                  </p>
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onOpenChange(false);
                    void logout();
                  }}
                >
                  Đăng xuất
                </Button>
              </div>
            ) : (
              !onLoginPage && (
                <Button
                  className="w-full"
                  onClick={() => {
                    onOpenChange(false);
                    askLogin();
                  }}
                >
                  Đăng nhập
                </Button>
              )
            )}
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function LoginDialog({ close }: { close: () => void }) {
  const { setUser } = useApp();
  const router = useRouter();
  const [signingUp, setSigningUp] = useState(false);
  return (
    <Modal title={signingUp ? 'Tạo tài khoản FaxTech' : 'Đăng nhập FaxTech'} close={close}>
      <AuthForm
        onModeChange={setSigningUp}
        onDone={(user) => {
          setUser(user);
          close();
          // Customers stay where they were; staff go to their own area.
          if (user.role !== 'CUSTOMER') router.push(homeFor(user.role));
        }}
      />
    </Modal>
  );
}
