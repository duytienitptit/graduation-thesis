'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { socketUrl, getDesignerTasks, type TaskMessage } from '@/lib/api';
import { useApp } from '@/lib/app-context';

type Permission = NotificationPermission | 'unsupported';

const supported = () => typeof window !== 'undefined' && 'Notification' in window;
const COUNT = /^\(\d+\) /;

/** Shows a browser notice only while the designer looks at another tab or window. */
function notify(title: string, body: string, href: string, open: (href: string) => void) {
  if (
    !supported() ||
    Notification.permission !== 'granted' ||
    document.visibilityState === 'visible'
  )
    return;
  const notice = new Notification(title, { body, tag: href });
  notice.onclick = () => {
    window.focus();
    open(href);
    notice.close();
  };
}

/**
 * Replaces the Telegram notices (removed 2026-12-09) on every designer page: the tab title
 * counts the waiting tasks, and a hidden tab gets a browser notice for a new waiting task or
 * a customer's message. Nothing reaches a designer who has no designer page open.
 */
export function DesignerNotices() {
  const { user } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [waiting, setWaiting] = useState<number | null>(null);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (user?.role !== 'DESIGNER') return;
    const open = (href: string) => router.push(href);
    let latest = 0;
    const check = () => {
      const mine = ++latest;
      getDesignerTasks().then(
        ({ waiting: rows }) => {
          // A slower, older answer must not undo a newer one.
          if (mine !== latest) return;
          setWaiting(rows.length);
          const known = seen.current;
          seen.current = new Set(rows.map((row) => row.id));
          if (!known) return;
          const fresh = rows.filter((row) => !known.has(row.id));
          if (fresh.length === 1)
            notify(`Task mới: ${fresh[0].productName}`, fresh[0].requirement, '/designer', open);
          else if (fresh.length > 1)
            notify(
              `${fresh.length} task mới đang chờ`,
              'Mở khu vực designer để nhận task.',
              '/designer',
              open,
            );
        },
        () => undefined,
      );
    };

    const socket = io(socketUrl, { withCredentials: true });
    // Also after a reconnect, which covers anything missed while offline.
    socket.on('connect', check);
    socket.on('design.queue', check);
    socket.on('task.message', (message: TaskMessage) => {
      if (message.senderRole !== 'CUSTOMER') return;
      notify(
        `${message.senderName} vừa nhắn tin`,
        message.text ?? 'Khách vừa gửi một tệp.',
        `/designer/tasks/${message.taskId}`,
        open,
      );
    });
    return () => {
      socket.disconnect();
    };
  }, [user, router]);

  // The page title changes on navigation, so the count goes back on after each one.
  useEffect(() => {
    if (waiting === null) return;
    const base = document.title.replace(COUNT, '');
    document.title = waiting ? `(${waiting}) ${base}` : base;
    return () => {
      document.title = document.title.replace(COUNT, '');
    };
  }, [waiting, pathname]);

  return null;
}

/** The "Thông báo" section of the designer area: asks the browser for permission once. */
export function NoticeSettings() {
  const [permission, setPermission] = useState<Permission>(() =>
    supported() ? Notification.permission : 'unsupported',
  );
  const [asking, setAsking] = useState(false);

  async function ask() {
    setAsking(true);
    try {
      setPermission(await Notification.requestPermission());
    } finally {
      setAsking(false);
    }
  }

  return (
    <section className="mt-8 border-t border-border pt-6">
      <h2 className="text-base font-medium text-foreground">Thông báo</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground" data-testid="notice-state">
        {permission === 'granted'
          ? 'Đã bật. Khi bạn đang ở tab khác, trình duyệt sẽ báo lúc có task mới hoặc khách nhắn tin. Hãy để một trang designer luôn mở.'
          : permission === 'denied'
            ? 'Trình duyệt đang chặn thông báo của trang này. Mở cài đặt trang (biểu tượng cạnh địa chỉ web) để cho phép lại.'
            : permission === 'unsupported'
              ? 'Trình duyệt này không hỗ trợ thông báo. Số task đang chờ vẫn hiện trên tên tab.'
              : 'Bật thông báo để được báo khi có task mới hoặc khách nhắn tin, kể cả khi bạn đang ở tab khác. Số task đang chờ luôn hiện trên tên tab.'}
      </p>
      {permission === 'default' && (
        <Button size="lg" className="mt-4" disabled={asking} onClick={() => void ask()}>
          Bật thông báo
        </Button>
      )}
    </section>
  );
}
