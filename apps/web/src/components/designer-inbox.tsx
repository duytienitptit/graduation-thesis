'use client';

import { MessagesSquare } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ConversationRow } from '@/components/conversation-row';
import { NoticeSettings } from '@/components/designer-notices';
import {
  apiUrl,
  getDesignerMe,
  getDesignerTasks,
  type DesignerSummary,
  type DesignerTaskRow,
} from '@/lib/api';
import { onSocket, socketOpen } from '@/lib/socket';
import { cn } from '@/lib/utils';

type Tasks = Awaited<ReturnType<typeof getDesignerTasks>>;

const InboxContext = createContext<{
  me: DesignerSummary | null;
  tasks: Tasks | null;
  refresh: () => void;
}>({ me: null, tasks: null, refresh: () => {} });
export const useDesignerInbox = () => useContext(InboxContext);

const STATE_LABELS: Record<DesignerSummary['state'], string> = {
  FREE: 'Rảnh',
  BUSY: 'Đang có khách',
  PAUSED: 'Tạm dừng',
};

const date = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
export const taskTime = (iso: string) => date.format(new Date(iso));

const withView = (title: string, view: string | null) => (view ? `${title} · ${view}` : title);

function Group({
  title,
  testId,
  empty,
  children,
}: {
  title: string;
  testId: string;
  empty?: string;
  children: React.ReactNode[];
}) {
  return (
    <section data-testid={testId} className="pb-3">
      <h2 className="px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground lg:px-3">
        {title} ({children.length})
      </h2>
      {children.length ? (
        <ul>{children}</ul>
      ) : (
        <p className="px-2 py-1.5 text-sm text-muted-foreground lg:px-3">{empty}</p>
      )}
    </section>
  );
}

/** The designer's inbox, laid out like the customer's: conversations left, the open one right. */
export function DesignerInbox({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const waitingId = useSearchParams().get('cho');
  const taskId = pathname.startsWith('/designer/tasks/') ? pathname.split('/')[3] : null;
  const open = !!(taskId || waitingId);

  const [me, setMe] = useState<DesignerSummary | null>(null);
  const [tasks, setTasks] = useState<Tasks | null>(null);
  const [error, setError] = useState(false);
  const latest = useRef(0);

  const refresh = useCallback(() => {
    const mine = ++latest.current;
    Promise.all([getDesignerMe(), getDesignerTasks()]).then(
      ([summary, list]) => {
        // A slower, older answer must not undo a newer one.
        if (mine !== latest.current) return;
        setMe(summary);
        setTasks(list);
        setError(false);
      },
      () => {
        if (mine === latest.current) setError(true);
      },
    );
  }, []);

  useEffect(() => {
    if (!socketOpen()) refresh();
    // Coming back to the tab shows what changed meanwhile.
    window.addEventListener('focus', refresh);
    const stop = onSocket({
      connect: refresh,
      // Given back or cancelled tasks, messages, read receipts, and tasks that wait or were taken.
      'design.task': refresh,
      'task.message': refresh,
      'task.receipt': refresh,
      'design.queue': refresh,
    });
    return () => {
      latest.current++;
      window.removeEventListener('focus', refresh);
      stop();
    };
  }, [refresh]);

  const taskRow = (task: DesignerTaskRow, status?: string) => (
    <li key={task.id}>
      <ConversationRow
        href={`/designer/tasks/${task.id}`}
        active={task.id === taskId}
        image={task.image && apiUrl + task.image}
        title={task.customerName}
        preview={(task.own ? 'Bạn: ' : '') + task.preview}
        meta={[status, withView(task.title, task.viewLabel), taskTime(task.updatedAt)]
          .filter(Boolean)
          .join(' · ')}
        // A finished task can no longer be answered, so it does not ask for attention.
        unread={task.status === 'ASSIGNED' ? task.unread : 0}
      />
    </li>
  );

  return (
    <InboxContext.Provider value={{ me, tasks, refresh }}>
      <div className="mx-auto grid grid-cols-1 h-[calc(100dvh-6rem)] min-h-80 max-w-6xl overflow-hidden rounded-md border border-border md:grid-cols-[minmax(275px,33%)_1fr]">
        <aside
          className={cn(
            'flex min-h-0 min-w-0 flex-col md:border-r md:border-border',
            open && 'max-md:hidden',
          )}
        >
          <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <h1 className="text-xl font-semibold">Tin nhắn</h1>
            {me && (
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2 rounded-full',
                    me.state === 'PAUSED' ? 'bg-border-strong' : 'bg-foreground',
                  )}
                />
                <span className="sr-only">Trạng thái của bạn: </span>
                <span>{STATE_LABELS[me.state]}</span>
              </span>
            )}
          </header>
          {error && (
            <p role="alert" className="p-4 text-sm">
              Chưa tải được tin nhắn.{' '}
              <button type="button" className="underline" onClick={refresh}>
                Thử lại
              </button>
            </p>
          )}
          {!tasks && !error && <p className="p-5 text-sm">Đang tải tin nhắn…</p>}
          <nav aria-label="Hội thoại với khách" className="min-h-0 flex-1 overflow-y-auto p-2">
            {tasks && (
              <>
                <Group
                  title="Chờ trả lời"
                  testId="waiting-tasks"
                  empty="Chưa có tin nhắn nào đang chờ."
                >
                  {tasks.waiting.map((task) => (
                    <li key={task.id}>
                      <ConversationRow
                        href={`/designer?cho=${task.id}`}
                        active={task.id === waitingId}
                        image={task.imageUrl ?? (task.templateImage && apiUrl + task.templateImage)}
                        title={task.customerName}
                        preview={task.requirement}
                        meta={`${withView(task.productName, task.viewLabel)} · ${taskTime(task.queuedAt)}`}
                      />
                    </li>
                  ))}
                </Group>
                <Group
                  title="Đang trao đổi"
                  testId="current-task"
                  empty="Bạn chưa có task nào. Trả lời khách để bắt đầu."
                >
                  {tasks.current.map((task) => taskRow(task))}
                </Group>
                {tasks.past.length > 0 && (
                  <Group title="Đã kết thúc" testId="past-tasks">
                    {tasks.past.map((task) =>
                      taskRow(task, task.status === 'DONE' ? 'Hoàn thành' : 'Đã đóng'),
                    )}
                  </Group>
                )}
              </>
            )}
          </nav>
          <NoticeSettings />
        </aside>
        <section
          aria-label="Trò chuyện với khách"
          className={cn('flex min-h-0 min-w-0 flex-col', !open && 'max-md:hidden')}
        >
          {children}
        </section>
      </div>
    </InboxContext.Provider>
  );
}

/** Stands in the right pane when no conversation is open. */
export function InboxPlaceholder({ children }: { children: React.ReactNode }) {
  return (
    <div className="m-auto space-y-3 p-5 text-center text-sm text-muted-foreground">
      <MessagesSquare aria-hidden="true" className="mx-auto size-9 text-foreground" />
      <p>{children}</p>
    </div>
  );
}
