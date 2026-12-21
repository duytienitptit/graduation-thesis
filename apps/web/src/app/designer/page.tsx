'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { NoticeSettings } from '@/components/designer-notices';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { TemplateAttachment } from '@/components/task-chat';
import { MessageComposer } from '@/components/message-composer';
import { MessagesSquare } from 'lucide-react';
import {
  ApiError,
  socketUrl,
  DesignerSummary,
  DesignerTaskRow,
  getDesignerMe,
  getDesignerTasks,
  sendFirstReply,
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
      className="group -mx-2 block rounded-sm px-2 py-3 outline-none hover:bg-surface-subtle focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-baseline justify-between gap-4">
        <span className="font-medium group-hover:underline">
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

function WaitingChat({
  task,
  state,
  busy,
  onReply,
}: {
  task: WaitingTaskRow;
  state: DesignerSummary['state'];
  busy: boolean;
  onReply: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const image = task.imageUrl;
  return (
    <div className="flex min-w-0 flex-col">
      <header className="flex items-center gap-3 border-b border-border p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e5f1ec] font-semibold text-[#24584b]">
          {task.customerName.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{task.customerName}</h3>
          <p className="text-sm text-muted-foreground">
            {[task.productName, task.colourName, task.viewLabel].filter(Boolean).join(' · ')}
          </p>
        </div>
      </header>
      <div className="flex min-h-44 flex-1 flex-col items-start gap-2 overflow-y-auto p-4">
        <time className="self-center text-xs text-muted-foreground" dateTime={task.queuedAt}>
          {since(task.queuedAt)}
        </time>
        {image ? (
          <a href={image} target="_blank" rel="noreferrer">
            <img
              src={image}
              alt="Ảnh phiên bản đính kèm"
              className="size-40 rounded-xl bg-surface-stone object-contain"
            />
          </a>
        ) : (
          task.templateImage && (
            <TemplateAttachment front={task.templateImage} back={task.templateBackImage} />
          )
        )}
        <p className="max-w-[90%] rounded-2xl rounded-bl-sm bg-surface-subtle px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words">
          {task.requirement}
        </p>
      </div>
      <form
        className="space-y-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && state === 'FREE' && text.trim()) onReply(text.trim());
        }}
      >
        <p className="text-xs leading-relaxed text-muted-foreground">
          {state === 'FREE'
            ? 'Designer trả lời đầu tiên sẽ phụ trách yêu cầu này.'
            : state === 'BUSY'
              ? 'Hoàn thành yêu cầu hiện tại để trả lời khách mới.'
              : 'Bạn đang tạm dừng nhận yêu cầu.'}
        </p>
        {state === 'FREE' && (
          <MessageComposer
            label="Trả lời khách"
            value={text}
            onChange={setText}
            placeholder="Nhắn cho khách…"
            disabled={busy}
            sendLabel="Gửi trả lời"
          />
        )}
      </form>
    </div>
  );
}

function DesignerHome() {
  const { user } = useUser();
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const requestId = useRef(0);
  const [taking, setTaking] = useState<string | null>(null);
  const [me, setMe] = useState<DesignerSummary | null>(null);
  const [tasks, setTasks] = useState<Awaited<ReturnType<typeof getDesignerTasks>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const id = ++requestId.current;
    Promise.all([getDesignerMe(), getDesignerTasks()])
      .then(([summary, list]) => {
        if (id !== requestId.current) return;
        setMe(summary);
        setTasks(list);
      })
      .catch((e: ApiError) => setError(e.message));
  }, []);

  useEffect(() => {
    if (user?.role !== 'DESIGNER') return;
    load();
    // Coming back to the tab shows what changed meanwhile.
    window.addEventListener('focus', load);
    // A task given back or cancelled by a manager shows up here without a reload.
    const socket = io(socketUrl, { withCredentials: true });
    socket.on('connect', load);
    socket.on('design.task', load);
    // A new task waits, or someone took one: the waiting list changes for everyone.
    socket.on('design.queue', load);
    return () => {
      window.removeEventListener('focus', load);
      socket.disconnect();
    };
  }, [load, user]);

  const selected = tasks?.waiting.find((task) => task.id === selectedId);
  async function reply(taskId: string, text: string) {
    if (taking) return;
    setTaking(taskId);
    setError(null);
    try {
      await sendFirstReply(taskId, text);
      router.push(`/designer/tasks/${taskId}`);
    } catch (e) {
      const failure = e as ApiError;
      setError((failure.code && TAKE_ERRORS[failure.code]) ?? failure.message);
      load();
      setTaking(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
          Hộp thư designer
        </h1>

        {error && <ErrorNote>{error}</ErrorNote>}

        {me && (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Trạng thái của bạn:{' '}
              <span className="font-medium text-foreground">{STATE_LABELS[me.state]}</span>
            </p>

            <section className="mt-8 border-t border-border pt-6" data-testid="current-task">
              <h2 className="text-base font-medium text-foreground">Task đang làm</h2>
              {tasks?.current ? (
                <TaskRow task={tasks.current} />
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Bạn chưa có task nào. Trả lời khách để bắt đầu.
                </p>
              )}
            </section>

            <section
              className="mt-5 grid min-w-0 overflow-hidden rounded-xl border border-border md:h-[min(70dvh,42rem)] md:min-h-[30rem] md:grid-cols-[19rem_minmax(0,1fr)]"
              data-testid="waiting-tasks"
            >
              <div className="flex min-h-0 min-w-0 flex-col border-b border-border md:border-r md:border-b-0">
                <h2 className="flex items-center gap-2 px-4 py-4 font-semibold">
                  <MessagesSquare className="size-5" aria-hidden="true" />
                  Chờ trả lời ({tasks?.waiting.length ?? 0})
                </h2>
                <ul className="max-h-52 overflow-y-auto px-2 pb-2 md:max-h-none">
                  {tasks?.waiting.map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        aria-pressed={selectedId === task.id}
                        disabled={!!taking}
                        className="w-full cursor-pointer rounded-lg px-3 py-3 text-left hover:bg-surface-subtle focus-visible:outline-offset-[-2px] aria-pressed:bg-[#e5f1ec]"
                        onClick={() => {
                          setSelectedId(task.id);
                          setError(null);
                        }}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {task.customerName}
                          </span>
                          <time className="shrink-0 text-xs text-muted-foreground">
                            {since(task.queuedAt)}
                          </time>
                        </span>
                        <span className="mt-1 block truncate text-xs text-[#24584b]">
                          {task.productName}
                          {task.viewLabel && ' · ' + task.viewLabel}
                        </span>
                        <span className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">
                          {task.requirement}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {selected ? (
                <WaitingChat
                  key={selected.id}
                  task={selected}
                  state={me.state}
                  busy={!!taking}
                  onReply={(text) => void reply(selected.id, text)}
                />
              ) : (
                <div className="grid min-h-48 place-content-center px-6 text-center text-sm text-muted-foreground">
                  {taking
                    ? 'Đang mở cuộc trò chuyện…'
                    : selectedId
                      ? 'Yêu cầu này không còn trong hàng chờ.'
                      : tasks?.waiting.length
                        ? 'Chọn cuộc trò chuyện để xem yêu cầu của khách.'
                        : 'Chưa có tin nhắn nào đang chờ.'}
                </div>
              )}
            </section>

            <NoticeSettings />

            {!!tasks?.past.length && (
              <section className="mt-8 border-t border-border pt-6" data-testid="past-tasks">
                <h2 className="text-base font-medium text-foreground">Task đã làm</h2>
                <ul className="mt-2 divide-y divide-border">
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

export default function DesignerPage() {
  return <RoleGate roles={['DESIGNER']}>{() => <DesignerHome />}</RoleGate>;
}
