'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { TaskChat } from '@/components/task-chat';
import { TaskFinish } from '@/components/task-finish';
import { Button } from '@/components/ui/button';
import { apiUrl, type TaskDetail } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useTaskRoom } from '@/lib/use-task-room';

/** A storage image that says so when its link fails, as expired links do. */
function RefImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={cn(
          'grid place-items-center rounded-sm bg-surface-subtle p-3 text-center text-xs text-muted-foreground',
          className,
        )}
      >
        Không tải được ảnh. Tải lại trang để thử lại.
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={cn('rounded-sm bg-surface-stone object-contain', className)}
    />
  );
}

type Panel = 'info' | 'finish';

/** What the customer asked for: the request, the picture, their uploads and answers. */
function TaskInfo({ task }: { task: TaskDetail }) {
  const image = task.referenceImageUrl ?? (task.templateImage && `${apiUrl}${task.templateImage}`);
  const imageTitle = task.targetView
    ? task.targetView.type === 'FRONT'
      ? 'Mặt trước hiện tại'
      : 'Mặt trước khách đang dùng'
    : task.referenceImageUrl
      ? 'Ảnh AI khách gửi'
      : image
        ? 'Mẫu khách chọn'
        : 'Chưa có ảnh AI';
  // Size and count stay empty until the customer fills in the order list.
  const facts = [
    task.product.colour,
    task.product.material,
    task.product.size && `size ${task.product.size}`,
    task.product.quantity > 0 && `${task.product.quantity} áo`,
  ].filter(Boolean);

  return (
    <div className="space-y-5 text-sm">
      <section>
        <h2 className="font-semibold">Khách cần</h2>
        <p
          className="mt-1 leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]"
          data-testid="task-requirement"
        >
          {task.requirement}
        </p>
        <p className="mt-1.5 text-muted-foreground tabular-nums">{facts.join(' · ')}</p>
      </section>

      <section>
        <h2 className="font-semibold">{imageTitle}</h2>
        {image ? (
          <a href={image} target="_blank" rel="noreferrer" className="mt-2 block">
            <RefImage src={image} alt={imageTitle} className="max-h-72 w-full" />
          </a>
        ) : (
          <p className="mt-1 leading-relaxed text-muted-foreground">
            Bạn làm mẫu từ câu trả lời bên dưới.
          </p>
        )}
      </section>

      {task.uploads.length > 0 && (
        <section>
          <h2 className="font-semibold">Ảnh khách tải lên</h2>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {task.uploads.map((url) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noreferrer" className="block">
                  <RefImage src={url} alt="Ảnh khách tải lên" className="aspect-square w-full" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {task.answers.length > 0 && (
        <section>
          <h2 className="font-semibold">Câu trả lời của khách</h2>
          <dl className="mt-1 divide-y divide-border">
            {task.answers.map((answer) => (
              <div key={answer.id} className="py-2">
                <dt className="text-xs text-muted-foreground">{answer.label}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {answer.text}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

/** One line above the chat: where the task stands and what the designer does next. */
function statusLine(task: TaskDetail) {
  if (task.status === 'CLOSED') return `Task đã đóng. Lý do: ${task.closeReason}`;
  if (task.status === 'WAITING') return 'Chưa có designer nhận.';
  if (task.status === 'CANCELLED') return 'Yêu cầu đã hủy.';
  if (task.status === 'DONE') return 'Task đã hoàn thành.';
  if (task.status !== 'ASSIGNED') return null;
  // What to do next is for the designer, not for a manager who only reads.
  if (task.side === 'ADMIN') return null;
  if (task.finalVersionId) return 'Đã gửi bản cuối. Vào Bàn giao để hoàn thành.';
  if (task.targetView) return `Chỉ làm một góc: ${task.targetView.label}.`;
  if (task.agreedVersionId) return 'Khách đã đồng ý mẫu. Vào Bàn giao để gửi bản cuối.';
  return null;
}

/** One task's chat with what the customer asked for beside it. A manager can only read it. */
export function TaskConversation({ id, backHref }: { id: string; backHref: string }) {
  const room = useTaskRoom(id);
  const { task, error } = room;
  const [panel, setPanel] = useState<Panel | null>(null);
  const canFinish = task?.status === 'ASSIGNED' && task.side === 'DESIGNER';
  // The hand-over closes by itself once the task has ended.
  const shown = panel === 'finish' && !canFinish ? null : panel;
  const line = task && statusLine(task);

  const tab = (name: Panel, label: string) => (
    <Button
      type="button"
      size="sm"
      variant={shown === name ? 'default' : 'outline'}
      className="max-sm:px-2.5"
      aria-expanded={shown === name}
      aria-controls="task-panel"
      onClick={() => setPanel(shown === name ? null : name)}
    >
      {label}
    </Button>
  );

  return (
    <>
      <header className="flex items-center gap-2 border-b border-border p-3 sm:gap-3 sm:px-5">
        <Link
          href={backHref}
          aria-label="Danh sách tin nhắn"
          // A manager has no list beside the chat, so the way back always shows.
          className={cn('p-2', backHref === '/designer' && 'md:hidden')}
        >
          <ArrowLeft className="size-5" />
        </Link>
        {task && (
          <>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold">{task.customerName}</h2>
              <p className="truncate text-xs text-muted-foreground">
                {[
                  task.side === 'ADMIN' && task.designerName,
                  task.product.name,
                  task.product.colour,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5 sm:gap-2">
              {tab('info', 'Yêu cầu')}
              {canFinish && tab('finish', 'Bàn giao')}
            </div>
          </>
        )}
      </header>

      {error && (
        <ErrorNote className="m-4">
          {[400, 403, 404].includes(error.status ?? 0)
            ? 'Không tìm thấy task này, hoặc task không phải của bạn.'
            : error.message}
        </ErrorNote>
      )}
      {line && (
        <p
          role="status"
          className="border-b border-border bg-surface-subtle px-4 py-2 text-xs leading-relaxed text-muted-foreground sm:px-5"
        >
          {line}
        </p>
      )}
      {!task && !error && <p className="m-auto p-5 text-sm text-muted-foreground">Đang tải…</p>}

      {task && (
        <div className="flex min-h-0 flex-1">
          {/* The panel sits beside the chat on a wide screen and covers it on a narrow one. */}
          <div className={cn('flex min-w-0 flex-1 flex-col', shown && 'max-xl:hidden')}>
            <TaskChat room={room} expanded />
          </div>
          <aside
            id="task-panel"
            aria-label={shown === 'finish' ? 'Bàn giao' : 'Yêu cầu của khách'}
            className={cn(
              'min-w-0 overflow-y-auto p-4 sm:p-5 xl:w-80 xl:shrink-0 xl:border-l xl:border-border max-xl:flex-1',
              !shown && 'hidden',
            )}
          >
            <div className={shown === 'info' ? undefined : 'hidden'}>
              <TaskInfo task={task} />
            </div>
            {/* Stays mounted, so chosen files survive a look at the request. */}
            {canFinish && (
              <div className={shown === 'finish' ? undefined : 'hidden'}>
                <TaskFinish task={task} reload={room.reloadTask} />
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
