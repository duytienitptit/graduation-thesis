'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { getDesignerTasks, type TaskMessage } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { onSocket } from '@/lib/socket';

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
            notify(
              `Task mới: ${fresh[0].productName}`,
              fresh[0].requirement,
              `/designer?cho=${fresh[0].id}`,
              open,
            );
          else if (fresh.length > 1)
            notify(
              `${fresh.length} task mới đang chờ`,
              'Mở hộp thư để nhận task.',
              '/designer',
              open,
            );
        },
        () => undefined,
      );
    };

    return onSocket({
      // Also after a reconnect, which covers anything missed while offline.
      connect: check,
      'design.queue': check,
      'task.message': (message: TaskMessage) => {
        if (message.senderRole !== 'CUSTOMER') return;
        notify(
          `${message.senderName} vừa nhắn tin`,
          message.text ?? 'Khách vừa gửi một tệp.',
          `/designer/tasks/${message.taskId}`,
          open,
        );
      },
    });
  }, [user, router]);

  // Next.js writes the page title again after a navigation, also one that only changes the query,
  // so the count goes back on whenever the title changes.
  useEffect(() => {
    if (waiting === null) return;
    const apply = () => {
      const base = document.title.replace(COUNT, '');
      const wanted = waiting ? `(${waiting}) ${base}` : base;
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => {
      observer.disconnect();
      document.title = document.title.replace(COUNT, '');
    };
  }, [waiting]);

  return null;
}

/** The foot of the designer's conversation list: asks the browser for permission once. */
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
    <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
      <p
        className="text-xs leading-relaxed text-muted-foreground"
        data-testid="notice-state"
        title={
          permission === 'granted'
            ? 'Khi bạn ở tab khác, trình duyệt sẽ báo lúc có task mới hoặc khách nhắn tin. Hãy để trang này luôn mở.'
            : undefined
        }
      >
        {permission === 'granted'
          ? 'Thông báo: Đã bật.'
          : permission === 'denied'
            ? 'Trình duyệt đang chặn thông báo. Mở cài đặt trang (biểu tượng cạnh địa chỉ web) để cho phép lại.'
            : permission === 'unsupported'
              ? 'Trình duyệt này không hỗ trợ thông báo. Số task đang chờ vẫn hiện trên tên tab.'
              : 'Nhận thông báo khi có task mới hoặc khách nhắn tin.'}
      </p>
      {permission === 'default' && (
        <Button
          size="sm"
          variant="outline"
          className="shrink-0"
          disabled={asking}
          onClick={() => void ask()}
        >
          Bật thông báo
        </Button>
      )}
    </div>
  );
}
