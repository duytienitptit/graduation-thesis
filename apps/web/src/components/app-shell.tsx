'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Menu,
  Package,
  Palette,
  Printer,
  ScrollText,
  ShoppingBag,
  Sparkles,
  Users,
  Wallet,
  TicketPercent,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AuthForm } from '@/components/auth-form';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS, Role } from '@/lib/api';
import { AppProvider, homeFor, useApp } from '@/lib/app-context';
import { cn } from '@/lib/utils';

type NavItem = { href: string; label: string; icon: typeof Sparkles; also?: string[] };

const NAV: Record<Role | 'GUEST', NavItem[]> = {
  GUEST: [
    { href: '/', label: 'Trang chủ', icon: Sparkles },
    { href: '/studio', label: 'Thiết kế với AI', icon: Sparkles },
    { href: '/gallery', label: 'Thư viện mẫu', icon: LayoutGrid },
  ],
  CUSTOMER: [
    { href: '/', label: 'Trang chủ', icon: Sparkles },
    { href: '/studio', label: 'Thiết kế với AI', icon: Sparkles },
    { href: '/gallery', label: 'Thư viện mẫu', icon: LayoutGrid },
    { href: '/designs', label: 'Thiết kế của tôi', icon: Palette, also: ['/design/'] },
    { href: '/orders', label: 'Đơn hàng của tôi', icon: ShoppingBag },
    { href: '/support', label: 'Hỗ trợ', icon: LifeBuoy },
  ],
  DESIGNER: [
    { href: '/designer', label: 'Không gian thiết kế', icon: Palette },
    { href: '/support', label: 'Hỗ trợ', icon: LifeBuoy },
  ],
  ADMIN: [
    { href: '/admin', label: 'Tổng quan', icon: LayoutDashboard },
    { href: '/admin/orders', label: 'Đơn hàng', icon: ShoppingBag },
    { href: '/admin/deposits', label: 'Tiền cọc', icon: Wallet },
    { href: '/admin/discount-codes', label: 'Mã giảm giá', icon: TicketPercent },
    { href: '/admin/workshop', label: 'Đơn xưởng', icon: Printer },
    { href: '/admin/tasks', label: 'Task designer', icon: ClipboardList },
    { href: '/admin/designers', label: 'Designer', icon: Palette },
    { href: '/admin/users', label: 'Tài khoản', icon: Users },
    { href: '/admin/products', label: 'Sản phẩm & giá', icon: Package },
    { href: '/admin/logs', label: 'Nhật kí', icon: ScrollText },
    { href: '/admin/support', label: 'Hỗ trợ', icon: LifeBuoy },
  ],
  PRODUCTION: [
    { href: '/workshop', label: 'Đơn sản xuất', icon: Printer },
    { href: '/support', label: 'Hỗ trợ', icon: LifeBuoy },
  ],
};

const isActive = (item: NavItem, path: string) =>
  path === item.href ||
  (item.href !== '/' && path.startsWith(`${item.href}/`)) ||
  !!item.also?.some((prefix) => path.startsWith(prefix));

function BrandWordmark({ href = '/' }: { href?: string }) {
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

/** Role-aware workspace frame: horizontal retail header for guests/customers, compact sidebar for staff. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [authOpen, setAuthOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; error: boolean } | null>(null);

  const askLogin = useCallback(() => setAuthOpen(true), []);
  const notify = useCallback((message: string, error: boolean) => setToast({ message, error }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <AppProvider onAskLogin={askLogin} onNotify={notify}>
      <Frame>{children}</Frame>
      {authOpen && <LoginDialog close={() => setAuthOpen(false)} />}
      {toast && (
        <div
          role="status"
          className={cn(
            'fixed right-4 bottom-4 z-50 flex max-w-md items-center gap-3 rounded-full border px-4 py-2.5 text-sm font-medium shadow-[var(--shadow-md)]',
            toast.error
              ? 'border-status-danger-border bg-status-danger-bg text-status-danger-fg'
              : 'border-transparent bg-foreground text-background',
          )}
        >
          {toast.error ? (
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setToast(null)}
            className="ml-1 inline-flex size-7 items-center justify-center rounded-full opacity-80 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </AppProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, ready, error, logout, askLogin } = useApp();
  const [menu, setMenu] = useState(false);

  const roleKey = user?.role ?? 'GUEST';
  const nav = NAV[roleKey];
  const isStaff = Boolean(user && user.role !== 'CUSTOMER');
  // The most specific match, so /admin/orders is not also Tổng quan (/admin).
  const current = nav
    .filter((item) => isActive(item, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0];
  // The login page has its own form; a second login button there would only confuse.
  const onLoginPage = pathname === '/login';

  useEffect(() => setMenu(false), [pathname]);

  if (isStaff && user) {
    return (
      <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
        <aside className="hidden w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:sticky lg:top-0 lg:flex lg:h-dvh">
          <div className="flex h-16 items-center justify-between gap-2 border-b border-sidebar-border px-5">
            <BrandWordmark href={homeFor(user.role)} />
            <Badge tone="neutral">{ROLE_LABELS[user.role]}</Badge>
          </div>

          <nav aria-label="Điều hướng vận hành" className="flex-1 space-y-1 overflow-y-auto p-3">
            {nav.map((item) => {
              const active = item === current;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-11 items-center gap-3 rounded-sm px-3.5 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-foreground font-medium text-background'
                      : 'font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
                  )}
                >
                  <item.icon className="size-[18px] shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-sidebar-border p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Đăng xuất"
                title="Đăng xuất"
                onClick={() => void logout()}
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-xs lg:h-15 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label="Mở menu"
                aria-expanded={menu}
                onClick={() => setMenu(true)}
              >
                <Menu className="size-5" />
              </Button>
              <div className="lg:hidden">
                <BrandWordmark href={homeFor(user.role)} />
              </div>
              <span className="hidden text-[0.9375rem] font-medium text-foreground lg:inline">
                {current?.label ?? 'Chi tiết'}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Badge tone="neutral" className="lg:hidden">
                {ROLE_LABELS[user.role]}
              </Badge>
              <span className="hidden text-sm text-muted-foreground lg:inline">{user.name}</span>
              <Button
                variant="ghost"
                size="icon-sm"
                className="lg:hidden"
                aria-label="Đăng xuất"
                title="Đăng xuất"
                onClick={() => void logout()}
              >
                <LogOut className="size-4" />
              </Button>
            </div>
          </header>

          <main className="w-full flex-1 px-4 py-6 sm:px-8 sm:py-8">
            {error && <ErrorNote className="mb-6">{error}</ErrorNote>}
            {children}
          </main>

          <footer className="border-t border-border px-4 py-4 text-xs text-muted-foreground sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>© 2026 FaxTech</span>
              <span>Hệ thống vận hành thiết kế & in ấn</span>
            </div>
          </footer>
        </div>

        <MobileNavDrawer
          open={menu}
          onOpenChange={setMenu}
          brandHref={homeFor(user.role)}
          nav={nav}
          current={current}
          user={user}
          onLoginPage={onLoginPage}
          askLogin={askLogin}
          logout={logout}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <div className="bg-surface-subtle">
        <div className="mx-auto flex min-h-9 max-w-[1440px] items-center justify-between gap-4 px-4 py-1.5 text-xs font-medium text-foreground sm:px-10">
          <span className="truncate">Áo in hình · Áo đá bóng · Áo bóng chuyền</span>
          <div className="hidden shrink-0 items-center gap-3 sm:flex">
            <span>Duyệt đủ 3 góc mới in</span>
            <span aria-hidden="true" className="text-border-strong">
              |
            </span>
            <span>Đặt cọc 30%</span>
            <span aria-hidden="true" className="text-border-strong">
              |
            </span>
            <span>Gọi điện xác nhận trước khi in</span>
          </div>
          <span className="shrink-0 sm:hidden">Duyệt 3 góc · Cọc 30%</span>
        </div>
      </div>

      <header className="sticky top-0 z-40 h-15 bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-10">
          <BrandWordmark href="/" />

          <nav
            aria-label="Điều hướng chính"
            className="hidden h-full items-center gap-5 lg:flex xl:gap-7"
          >
            {nav.map((item) => {
              const active = item === current;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex h-full items-center text-base font-medium whitespace-nowrap text-foreground transition-colors outline-none after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                    active ? 'after:bg-foreground' : 'after:bg-transparent hover:after:bg-foreground',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <div className="hidden items-center gap-2 rounded-full bg-surface-subtle py-1.5 pr-3.5 pl-2 sm:flex">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-foreground text-xs font-medium text-background">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-36 truncate text-sm font-medium text-foreground">
                    {user.name}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Đăng xuất"
                  title="Đăng xuất"
                  onClick={() => void logout()}
                >
                  <LogOut className="size-4" />
                </Button>
              </>
            ) : (
              ready &&
              !onLoginPage && (
                <Button size="sm" onClick={askLogin}>
                  Đăng nhập
                </Button>
              )
            )}

            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Mở menu"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
            >
              <Menu className="size-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-2 pb-16 sm:px-10 sm:pt-3 sm:pb-20">
        {error && <ErrorNote className="mb-6">{error}</ErrorNote>}
        {children}
      </main>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-10">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 lg:grid-cols-4">
            <div>
              <p className="text-sm font-medium text-foreground">Ba dòng áo FaxTech</p>
              <ul className="mt-3 space-y-2.5 text-xs text-muted-foreground">
                <li>Áo in hình của bạn</li>
                <li>Áo đá bóng</li>
                <li>Áo bóng chuyền</li>
              </ul>
            </div>

            <div>
              <p className="text-sm font-medium text-foreground">Khám phá & Thiết kế</p>
              <ul className="mt-3 space-y-2.5 text-xs text-muted-foreground">
                <li>
                  <Link href="/studio" className="hover:text-foreground">
                    Bắt đầu thiết kế với AI
                  </Link>
                </li>
                <li>
                  <Link href="/gallery" className="hover:text-foreground">
                    Thư viện mẫu in hình
                  </Link>
                </li>
                <li>Nhờ designer chỉnh sau khi xem mẫu AI</li>
              </ul>
            </div>

            <div>
              <p className="text-sm font-medium text-foreground">Quy tắc minh bạch</p>
              <ul className="mt-3 space-y-2.5 text-xs text-muted-foreground">
                <li>Duyệt đủ 3 góc trước khi khóa mẫu</li>
                <li>Nhận cọc 30%, tự gửi đơn cho quản lí</li>
                <li>Quản lí gọi xác nhận trước khi in</li>
              </ul>
            </div>

            <div className="sm:col-span-3 lg:col-span-1 lg:text-right">
              <p className="text-xs text-muted-foreground">Việt Nam · © 2026 FaxTech</p>
            </div>
          </div>
        </div>
      </footer>

      <MobileNavDrawer
        open={menu}
        onOpenChange={setMenu}
        brandHref="/"
        nav={nav}
        current={current}
        user={user}
        onLoginPage={onLoginPage}
        askLogin={askLogin}
        logout={logout}
      />
    </div>
  );
}

function MobileNavDrawer({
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
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {ROLE_LABELS[user.role]}
                  </p>
                </div>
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

function LoginDialog({ close }: { close: () => void }) {
  const { setUser } = useApp();
  const router = useRouter();
  return (
    <Modal title="Đăng nhập FaxTech" close={close}>
      <AuthForm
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
