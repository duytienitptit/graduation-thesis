'use client';

import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  LogOut,
  Menu,
  Package,
  Palette,
  Settings2,
  ShoppingBag,
  LifeBuoy,
  LayoutDashboard,
  ClipboardList,
  Users,
  ScrollText,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AuthForm } from '@/components/auth-form';
import { Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS, Role } from '@/lib/api';
import { AppProvider, homeFor, useApp } from '@/lib/app-context';

type NavItem = { href: string; label: string; icon: typeof Sparkles; also?: string[] };

const NAV: Record<Role | 'GUEST', NavItem[]> = {
  GUEST: [{ href: '/', label: 'Tạo sản phẩm', icon: Sparkles }],
  CUSTOMER: [
    { href: '/', label: 'Tạo sản phẩm', icon: Sparkles },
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
    { href: '/admin/tasks', label: 'Task designer', icon: ClipboardList },
    { href: '/admin/designers', label: 'Designer', icon: Palette },
    { href: '/admin/users', label: 'Tài khoản', icon: Users },
    { href: '/admin/products', label: 'Sản phẩm & giá', icon: Package },
    { href: '/admin/logs', label: 'Nhật kí', icon: ScrollText },
    { href: '/admin/support', label: 'Hỗ trợ', icon: LifeBuoy },
  ],
  PRODUCTION: [
    { href: '/workshop', label: 'Đơn cần in', icon: Printer },
    { href: '/support', label: 'Hỗ trợ', icon: LifeBuoy },
  ],
};

const isActive = (item: NavItem, path: string) =>
  path === item.href ||
  (item.href !== '/' && path.startsWith(`${item.href}/`)) ||
  !!item.also?.some((prefix) => path.startsWith(prefix));

/** FaxTech-1's workspace frame: sidebar, top bar, footer, login dialog and messages. */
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
        <div role="status" className={`toast ${toast.error ? 'toast-error' : ''}`}>
          {toast.error ? <AlertCircle size={19} /> : <CheckCircle2 size={19} />}
          <span>{toast.message}</span>
          <button aria-label="Đóng thông báo" onClick={() => setToast(null)}>
            <X size={17} />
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
  const nav = NAV[user?.role ?? 'GUEST'];
  // The most specific match, so /admin/orders is not also Tổng quan (/admin).
  const current = nav
    .filter((item) => isActive(item, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0];
  // The login page has its own form; a second login button there would only confuse.
  const onLoginPage = pathname === '/login';

  useEffect(() => setMenu(false), [pathname]);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menu ? 'mobile-open' : ''}`}>
        <Link href="/" className="brand">
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          FaxTech<span className="brand-dot">®</span>
        </Link>
        <div className="workspace-label">
          {user ? ROLE_LABELS[user.role].toUpperCase() : 'KHÔNG GIAN SÁNG TẠO'}
        </div>
        <nav>
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-link ${item === current ? 'active' : ''}`}
            >
              <item.icon size={19} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-note">
          <div className="mini-spark">
            <Sparkles size={20} />
          </div>
          <h4>
            Ý tưởng của bạn.
            <br />
            Dấu ấn riêng của bạn.
          </h4>
          <p>Từ bản phác thảo đến chiếc áo thật, trên cùng một hành trình.</p>
        </div>
        <div className="sidebar-bottom">
          {!user && !onLoginPage && (
            <button onClick={askLogin}>
              <Settings2 size={17} /> Đăng nhập hệ thống
            </button>
          )}
          <span>FAXTECH STUDIO · 2026</span>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-toggle hidden max-sm:inline-flex"
              aria-label="Mở menu"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={20} />
            </Button>
            <span className="breadcrumb">
              Không gian làm việc <span>/</span> <strong>{current?.label ?? 'Chi tiết'}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <div className="user-chip">
                  <span>{user.name.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <strong>{user.name}</strong>
                    <small>{ROLE_LABELS[user.role]}</small>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Đăng xuất"
                  title="Đăng xuất"
                  onClick={() => void logout()}
                >
                  <LogOut size={16} />
                </Button>
              </>
            ) : (
              ready &&
              !onLoginPage && (
                <Button onClick={askLogin}>
                  Đăng nhập <ArrowUpRight size={15} />
                </Button>
              )
            )}
          </div>
        </header>
        <main>
          {error && (
            <p role="alert" className="notice amber-notice mb-6">
              {error}
            </p>
          )}
          {children}
        </main>
        <footer className="page-footer">
          <span>© 2026 FaxTech Studio</span>
          <span>Thiết kế có cảm hứng. Sản xuất có quy trình.</span>
        </footer>
      </div>
    </div>
  );
}

function LoginDialog({ close }: { close: () => void }) {
  const { setUser } = useApp();
  const router = useRouter();
  return (
    <Modal title="Chào mừng bạn" close={close}>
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
