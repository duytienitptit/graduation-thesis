'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { ErrorNote } from '@/components/error-note';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  ApiError,
  apiUrl,
  createTelegramLink,
  DesignerSummary,
  DesignerTaskRow,
  getDesignerMe,
  getDesignerTasks,
  takeTask,
  WaitingTaskRow,
} from '@/lib/api';
import { useUser } from '@/lib/use-user';

const STATE_LABELS: Record<DesignerSummary['state'], string> = {
  FREE: 'Rảnh',
  BUSY: 'Bận',
  PAUSED: 'Tạm dừng',
};

const doneDate = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date(iso))
    : '';

function TaskRow({ task }: { task: DesignerTaskRow }) {
  return (
    <Link
      href={`/designer/tasks/${task.id}`}
      className="group block py-3 outline-none hover:bg-white focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-baseline justify-between gap-4">
        <span className="font-medium group-hover:text-cobalt">
          {task.productName}
          {task.viewLabel && (
            <span className="font-normal text-muted-foreground">, chỉ {task.viewLabel}</span>
          )}
        </span>
        <span className="text-sm text-muted-foreground">
          {task.status === 'DONE'
            ? doneDate(task.doneAt)
            : task.status === 'CLOSED'
              ? `Đã đóng ${doneDate(task.closedAt)}`
              : `Khách: ${task.customerName}`}
        </span>
      </span>
      <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{task.requirement}</span>
    </Link>
  );
}

const since = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso));

const TAKE_ERRORS: Record<string, string> = {
  'already-taken': 'Task này vừa có designer khác nhận.',
  'designer-busy': 'Bạn chỉ nhận được task khi đang Rảnh. Hãy làm xong task hiện tại trước.',
};

function WaitingRow({
  task,
  canTake,
  busy,
  onTake,
}: {
  task: WaitingTaskRow;
  canTake: boolean;
  busy: boolean;
  onTake: () => void;
}) {
  return (
    <div className="flex gap-4 py-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={task.imageUrl}
        alt={`Ảnh mẫu của ${task.productName}`}
        className="size-24 shrink-0 rounded-md border border-mist object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {task.productName}, {task.colourName.toLowerCase()}
          {task.viewLabel && (
            <span className="font-normal text-muted-foreground">, chỉ {task.viewLabel}</span>
          )}
        </p>
        <p className="text-sm text-muted-foreground">
          Khách: {task.customerName} · chờ từ {since(task.queuedAt)}
        </p>
        <p className="mt-1 line-clamp-3 text-sm">{task.requirement}</p>
      </div>
      <Button className="shrink-0 self-center" disabled={!canTake || busy} onClick={onTake}>
        Nhận task
      </Button>
    </div>
  );
}

export default function DesignerPage() {
  const { user } = useUser();
  const router = useRouter();
  const [taking, setTaking] = useState<string | null>(null);
  const [me, setMe] = useState<DesignerSummary | null>(null);
  const [tasks, setTasks] = useState<Awaited<ReturnType<typeof getDesignerTasks>> | null>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([getDesignerMe(), getDesignerTasks()])
      .then(([summary, list]) => {
        setMe(summary);
        setTasks(list);
      })
      .catch((e: ApiError) => setError(e.message));
  }, []);

  useEffect(() => {
    if (user?.role !== 'DESIGNER') return;
    load();
    // Linking finishes in Telegram, so check again on return to this tab.
    window.addEventListener('focus', load);
    // A task taken on Telegram shows up here without a reload.
    const socket = io(apiUrl, { withCredentials: true });
    socket.on('design.task', load);
    // A new task waits, or someone took one: the waiting list changes for everyone.
    socket.on('design.queue', load);
    return () => {
      window.removeEventListener('focus', load);
      socket.disconnect();
    };
  }, [load, user]);

  async function take(taskId: string) {
    setTaking(taskId);
    setError(null);
    try {
      await takeTask(taskId);
      router.push(`/designer/tasks/${taskId}`);
    } catch (e) {
      const failure = e as ApiError;
      setError((failure.code && TAKE_ERRORS[failure.code]) ?? failure.message);
      load();
    } finally {
      setTaking(null);
    }
  }

  async function createLink() {
    setBusy(true);
    setError(null);
    try {
      setLinkUrl((await createTelegramLink()).url);
    } catch (e) {
      const failure = e as ApiError;
      setError(
        failure.status === 503
          ? 'Bot Telegram chưa chạy. Hãy báo quản lí.'
          : failure.message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">

      <div>
        <h1 className="overprint text-6xl font-extrabold sm:text-7xl">Khu vực designer</h1>

        {error && <ErrorNote>{error}</ErrorNote>}

        {me && (
          <>
            <p className="mt-6">
              Trạng thái của bạn: <span className="font-semibold">{STATE_LABELS[me.state]}</span>
            </p>

            <section className="mt-8 border-t border-mist pt-6" data-testid="current-task">
              <h2 className="font-semibold">Task đang làm</h2>
              {tasks?.current ? (
                <TaskRow task={tasks.current} />
              ) : (
                <p className="mt-2 text-muted-foreground">
                  Bạn chưa có task nào. Nhận task đang chờ ở dưới, hoặc bấm Nhận trên Telegram.
                </p>
              )}
            </section>

            <section className="mt-8 border-t border-mist pt-6" data-testid="waiting-tasks">
              <h2 className="font-semibold">
                Task đang chờ{tasks?.waiting.length ? ` (${tasks.waiting.length})` : ''}
              </h2>
              {tasks?.waiting.length ? (
                <>
                  {me.state !== 'FREE' && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {me.state === 'BUSY'
                        ? 'Bạn đang làm một task. Làm xong mới nhận được task mới.'
                        : 'Bạn đang tạm dừng nên chưa nhận được task. Hãy báo quản lí nếu muốn làm lại.'}
                    </p>
                  )}
                  <ul className="mt-2 divide-y divide-mist">
                    {tasks.waiting.map((task) => (
                      <li key={task.id}>
                        <WaitingRow
                          task={task}
                          canTake={me.state === 'FREE'}
                          busy={taking !== null}
                          onTake={() => void take(task.id)}
                        />
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-2 text-muted-foreground">Chưa có task nào đang chờ.</p>
              )}
            </section>

            <section className="mt-8 border-t border-mist pt-6">
              <h2 className="font-semibold">Telegram</h2>
              {me.telegramLinked ? (
                <p className="mt-2 text-muted-foreground" data-testid="telegram-state">
                  Đã liên kết{me.telegramUsername ? ` với @${me.telegramUsername}` : ''}. Bạn sẽ được
                  báo task mới trên Telegram và có thể nhận ngay ở đó.
                </p>
              ) : (
                <p className="mt-2 text-muted-foreground" data-testid="telegram-state">
                  Liên kết Telegram để được báo ngay khi có task mới.
                </p>
              )}

              {linkUrl ? (
                <>
                  <a
                    href={linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`${buttonVariants({ size: 'lg' })} mt-4`}
                  >
                    Mở Telegram
                  </a>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Link dùng một lần, hết hạn sau 15 phút. Mở xong bấm Start trong Telegram.
                  </p>
                </>
              ) : (
                <Button size="lg" className="mt-4" disabled={busy} onClick={() => void createLink()}>
                  {me.telegramLinked ? 'Liên kết lại' : 'Liên kết Telegram'}
                </Button>
              )}
            </section>

            {!!tasks?.past.length && (
              <section className="mt-8 border-t border-mist pt-6" data-testid="past-tasks">
                <h2 className="font-semibold">Task đã làm</h2>
                <ul className="mt-2 divide-y divide-mist">
                  {tasks.past.map((task) => (
                    <li key={task.id}>
                      <TaskRow task={task} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
