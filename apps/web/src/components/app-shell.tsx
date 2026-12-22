'use client';

import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  MessagesSquare,
  LogOut,
  Menu,
  Package,
  Palette,
  Printer,
  ScrollText,
  Shirt,
  ShoppingBag,
  Sparkles,
  Users,
  Wallet,
  TicketPercent,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { ZaloContact } from '@/components/shop-contact';
import { MessageReceipts, useInbox } from '@/components/message-receipts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS, Role } from '@/lib/api';
import { AppProvider, homeFor, useApp } from '@/lib/app-context';
import { SHOP_PHONE_LABEL, SHOP_ZALO_URL } from '@/lib/contact';
import { cn } from '@/lib/utils';
import { DEPOSIT_PERCENT } from '@shirt-design/shared';
import {
  BrandWordmark,
  LoginDialog,
  MobileNavDrawer,
  type NavItem,
} from '@/components/shell-parts';

const NAV: Record<Role | 'GUEST', NavItem[]> = {
  GUEST: [
    { href: '/', label: 'Trang chủ', icon: Sparkles },
    { href: '/gallery', label: 'Thư viện mẫu', icon: LayoutGrid },
  ],
  CUSTOMER: [
    { href: '/', label: 'Trang chủ', icon: Sparkles },
    { href: '/gallery', label: 'Thư viện mẫu', icon: LayoutGrid },
    { href: '/designs', label: 'Thiết kế của tôi', icon: Palette, also: ['/design/'] },
    { href: '/orders', label: 'Đơn hàng của tôi', icon: ShoppingBag },
    { href: '/messages', label: 'Tin nhắn', icon: MessagesSquare },
  ],
  DESIGNER: [{ href: '/designer', label: 'Tin nhắn', icon: MessagesSquare }],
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
    { href: '/admin/templates', label: 'Mẫu áo', icon: Shirt },
    { href: '/admin/logs', label: 'Nhật kí', icon: ScrollText },
  ],
  PRODUCTION: [{ href: '/workshop', label: 'Đơn sản xuất', icon: Printer }],
};

const isActive = (item: NavItem, path: string) =>
  path === item.href ||
  (item.href !== '/' && path.startsWith(`${item.href}/`)) ||
  !!item.also?.some((prefix) => path.startsWith(prefix));

/** Role-aware workspace frame: horizontal header for guests, customers and designers, compact sidebar for managers and the workshop. */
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
      <MessageReceipts>
        <Frame>{children}</Frame>
      </MessageReceipts>
      {authOpen && <LoginDialog close={() => setAuthOpen(false)} />}
      {toast && (
        <div
          role="status"
          className={cn(
            'fixed right-4 bottom-[calc(1rem+var(--bottom-bar,0px))] z-50 flex max-w-md items-center gap-3 rounded-full border px-4 py-2.5 text-sm font-medium shadow-[var(--shadow-md)]',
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

  const { threads } = useInbox();
  const unread = threads?.reduce((total, row) => total + row.unread, 0) ?? 0;
  const badge = unread > 0 && (
    <span className="absolute -right-2 top-0.5 rounded-full bg-foreground px-1.5 py-0.5 text-[11px] leading-3 text-white lg:top-1">
      {unread > 99 ? '99+' : unread}
      <span className="sr-only"> chưa đọc</span>
    </span>
  );
  const roleKey = user?.role ?? 'GUEST';
  const nav = NAV[roleKey];
  // A designer has one page, the inbox, so it gets the customer's frame instead of a sidebar.
  const isStaff = user?.role === 'ADMIN' || user?.role === 'PRODUCTION';
  const home = user ? homeFor(user.role) : '/';
  // The most specific match, so /admin/orders is not also Tổng quan (/admin).
  const current = nav
    .filter((item) => isActive(item, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0];
  // The login page has its own form; a second login button there would only confuse.
  const onLoginPage = pathname === '/login';

  useEffect(() => setMenu(false), [pathname]);

  if (user && isStaff) {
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
              <Link
                href="/account"
                title="Tài khoản"
                className="min-w-0 rounded-sm hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </Link>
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
          <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-border bg-background px-4 lg:h-15 lg:px-8">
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
              <Badge tone="neutral" className="max-[380px]:hidden lg:hidden">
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
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-background">
      {/* The shop's promises, on the home page only: elsewhere they take room from the work. */}
      {pathname === '/' && (
        <div className="bg-surface-subtle">
          <div className="mx-auto flex min-h-9 max-w-[1440px] items-center justify-center gap-4 px-4 py-1.5 text-xs font-medium text-foreground sm:justify-between sm:px-10">
            <span className="hidden truncate sm:inline">
              Áo đội tuyển · Áo bóng đá thiết kế · Áo in hình
            </span>
            <div className="hidden shrink-0 items-center gap-3 sm:flex">
              <span>Duyệt mẫu xong mới in</span>
              <span aria-hidden="true" className="text-border-strong">
                |
              </span>
              <span>Đặt cọc {DEPOSIT_PERCENT}%</span>
              <span aria-hidden="true" className="text-border-strong">
                |
              </span>
              <span>Bạn xác nhận đơn trước khi in</span>
            </div>
            <span className="shrink-0 sm:hidden">
              Duyệt mẫu xong mới in · Cọc {DEPOSIT_PERCENT}%
            </span>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-40 h-15 bg-background">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-10">
          <BrandWordmark href={home} />

          <nav
            aria-label="Điều hướng chính"
            className="hidden h-full items-center gap-4 lg:flex xl:gap-6"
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
                    active
                      ? 'after:bg-foreground'
                      : 'after:bg-transparent hover:after:bg-foreground',
                  )}
                >
                  {item.label}
                  {item.href === '/messages' && badge}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 max-sm:gap-1">
            {/* For customers; staff have no use for the shop's own Zalo. */}
            {user?.role !== 'DESIGNER' && <ZaloContact />}
            {user?.role === 'CUSTOMER' && (
              <Link
                href="/messages"
                aria-label="Tin nhắn"
                className="relative flex min-h-10 items-center lg:hidden"
              >
                <MessagesSquare className="size-5" />
                {badge}
              </Link>
            )}
            {user ? (
              <>
                <Link
                  href="/account"
                  title="Tài khoản"
                  className="hidden items-center gap-2 rounded-full bg-surface-subtle py-1.5 pr-3.5 pl-2 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex"
                >
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-foreground text-xs font-medium text-background">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-36 truncate text-sm font-medium text-foreground lg:max-xl:sr-only">
                    {user.name}
                  </span>
                </Link>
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

      <footer className="border-t border-border bg-background pb-[var(--bottom-bar,0px)]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pr-24 sm:pl-10">
          <p>
            <span className="font-medium text-foreground">FaxTech</span> · Áo in hình, áo đá bóng
          </p>
          {/* For customers and visitors; a designer has their own menu and no use for the shop's Zalo. */}
          {user?.role !== 'DESIGNER' && (
            <nav aria-label="Liên kết cuối trang" className="flex flex-wrap gap-x-5 gap-y-2">
              <Link href="/gallery" className="hover:text-foreground">
                Thư viện mẫu
              </Link>
              <Link href="/messages" className="hover:text-foreground">
                Tin nhắn
              </Link>
              <span>
                Zalo{' '}
                <a
                  href={SHOP_ZALO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-foreground tabular-nums hover:underline"
                >
                  {SHOP_PHONE_LABEL}
                </a>
              </span>
            </nav>
          )}
          <p>© 2026 FaxTech</p>
        </div>
      </footer>

      <MobileNavDrawer
        open={menu}
        onOpenChange={setMenu}
        brandHref={home}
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
