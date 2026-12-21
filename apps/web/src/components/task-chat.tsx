'use client';

import { MessageComposer } from '@/components/message-composer';

import { ChangeEvent, FormEvent, Fragment, useEffect, useRef, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import {
  agreeToSample,
  ApiError,
  apiUrl,
  markTaskSeen,
  sendSample,
  sendTaskMessage,
  TaskDetail,
  TaskMessage,
  uploadChatFile,
  uploadChatImage,
} from '@/lib/api';
import { TaskRoom, useTaskRoom } from '@/lib/use-task-room';
import { cn } from '@/lib/utils';

const sentAt = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso));

function ChatImage({ url, alt, preview = false }: { url: string; alt: string; preview?: boolean }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="mt-2 block overflow-hidden rounded-sm"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- expiring storage link */}
      <img
        src={url}
        alt={alt}
        className={cn(
          'w-full border border-border bg-surface-stone object-contain',
          preview ? 'max-h-44' : 'max-h-72',
        )}
      />
    </a>
  );
}

function Attachment({ attachment }: { attachment: NonNullable<TaskMessage['attachment']> }) {
  if (attachment.mimeType.startsWith('image/')) {
    return <ChatImage url={attachment.url} alt="Ảnh đính kèm" />;
  }
  return (
    <a
      href={attachment.url}
      target="_blank"
      rel="noreferrer"
      className="mt-2 inline-flex min-h-9 items-center rounded-sm border border-border-strong bg-surface-subtle px-3 text-xs font-medium text-foreground underline underline-offset-4 hover:border-foreground"
    >
      Mở tệp PDF
    </a>
  );
}

export function TemplateAttachment({ front, back }: { front: string; back?: string | null }) {
  return (
    <div className="mb-2 w-fit rounded-lg bg-surface-stone p-2">
      <div className="flex gap-2">
        {[front, back].map(
          (path, i) =>
            path && (
              <a
                key={path}
                href={apiUrl + path}
                target="_blank"
                rel="noreferrer"
                className="min-w-0"
              >
                <img
                  src={apiUrl + path}
                  alt={i ? 'Mặt sau mẫu tham khảo' : 'Mặt trước mẫu tham khảo'}
                  className="aspect-[3/4] w-28 rounded-md object-contain"
                />
              </a>
            ),
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Mẫu tham khảo</p>
    </div>
  );
}

interface BubbleProps {
  message: TaskMessage;
  task: TaskDetail;
  busy: boolean;
  onAgree: (versionId: string) => void;
}

function Bubble({ message, task, busy, onAgree }: BubbleProps) {
  const own = message.senderRole === task.side;
  const agreed = !!message.versionId && message.versionId === task.agreedVersionId;
  // A view task is approved at the views step instead.
  const canAgree =
    task.side === 'CUSTOMER' && task.status === 'ASSIGNED' && !agreed && !task.targetView;
  const final = message.kind === 'FINAL';
  const current = final && message.versionId === task.finalVersionId;

  return (
    <li
      data-testid={`message-${message.kind}`}
      className={cn(
        'max-w-[88%] rounded-2xl px-3.5 py-2.5 sm:max-w-[82%]',
        own ? 'ml-auto rounded-br-sm bg-[#e2f1eb]' : 'mr-auto rounded-bl-sm bg-surface-subtle',
      )}
    >
      <p className="text-xs text-muted-foreground tabular-nums">
        {message.senderName} · {sentAt(message.createdAt)}
      </p>

      {message.kind === 'SAMPLE' && (
        <p className="mt-1.5 text-sm font-medium text-foreground">Ảnh mẫu</p>
      )}
      {final && (
        <p className="mt-1.5 text-sm font-medium text-foreground">
          Bản cuối{!current && task.status === 'ASSIGNED' ? ' (đã thay bằng bản khác)' : ''}
        </p>
      )}

      {message.imageUrl && (
        <ChatImage
          url={message.imageUrl}
          preview={message.kind === 'TEXT'}
          alt={message.kind === 'TEXT' ? 'Ảnh phiên bản đính kèm' : final ? 'Bản cuối' : 'Ảnh mẫu'}
        />
      )}

      {message.text && (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
          {final && <span className="font-medium">Mặt sau: </span>}
          {message.text}
        </p>
      )}

      {final && message.attachment && (
        <p className="mt-2 text-xs font-medium text-foreground">Ảnh mặt sau</p>
      )}
      {message.attachment && <Attachment attachment={message.attachment} />}

      {message.kind === 'SAMPLE' && agreed && (
        <div role="status" className="mt-2.5">
          <Badge tone="success">
            {task.side === 'CUSTOMER' ? 'Bạn đã đồng ý mẫu này' : 'Khách đã đồng ý mẫu này'}
          </Badge>
        </div>
      )}
      {message.kind === 'SAMPLE' && canAgree && (
        <Button
          size="sm"
          className="mt-2.5"
          disabled={busy}
          onClick={() => onAgree(message.versionId!)}
        >
          Đồng ý mẫu này
        </Button>
      )}
    </li>
  );
}

const statusText = (message: TaskMessage) =>
  message.seenAt ? 'Đã xem' : message.receivedAt ? 'Đã nhận' : 'Đã gửi';

/** Marks the other person's messages as seen while this chat is open in the tab in front. */
function useMarkSeen({ task, messages }: TaskRoom) {
  const taskId = task?.id;
  const side = task?.side;
  const unseen = messages.findLast((message) => message.senderRole !== side && !message.seenAt)?.id;

  useEffect(() => {
    if (!taskId || side === 'ADMIN' || !unseen) return;
    const mark = () => {
      if (document.visibilityState !== 'visible') return;
      // A failed one is tried again with the next message or visit.
      void markTaskSeen(taskId).catch(() => undefined);
    };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [taskId, side, unseen]);
}

const failureText = (e: unknown) => {
  const failure = e as ApiError;
  return failure.status === 409 ? 'Task này đã kết thúc, không gửi được nữa.' : failure.message;
};

export function TaskChat({ room }: { room: TaskRoom }) {
  const { task, messages } = room;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const following = useRef(true);
  const lastTop = useRef(0);
  // State updates too late to stop a second Enter in the same moment.
  const sending = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const sampleInput = useRef<HTMLInputElement>(null);

  const follow = () => {
    if (following.current) list.current?.scrollTo({ top: list.current.scrollHeight });
  };

  useEffect(follow, [messages.length]);
  useMarkSeen(room);

  if (!task) return null;

  const taskId = task.id;
  // The customer may write while the task still waits for a designer.
  const waiting = task.status === 'WAITING';
  const open = waiting
    ? task.side === 'CUSTOMER'
    : task.status === 'ASSIGNED' && task.side !== 'ADMIN';
  const designer = task.side === 'DESIGNER';
  const lastOwn = messages.findLast((message) => message.senderRole === task.side);

  async function run(action: () => Promise<unknown>) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      // Keeps what was typed while this message was on its way.
      setText((current) => (current === text ? '' : current));
    } catch (e) {
      setError(failureText(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function agree(versionId: string) {
    setBusy(true);
    setError(null);
    try {
      await agreeToSample(taskId, versionId);
      await room.reloadTask();
    } catch (e) {
      setError(failureText(e));
    } finally {
      setBusy(false);
    }
  }

  function onScroll() {
    const box = list.current;
    if (!box) return;
    if (box.scrollTop < lastTop.current) following.current = false;
    if (box.scrollHeight - box.scrollTop - box.clientHeight < 80) following.current = true;
    lastTop.current = box.scrollTop;
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (text.trim()) void run(() => sendTaskMessage(taskId, { text }));
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void run(async () => {
      const fileId = await uploadChatFile(file);
      await sendTaskMessage(taskId, { fileId, text: text.trim() || undefined });
    });
  }

  function onSample(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    void run(async () => {
      const fileId = await uploadChatImage(file, 'CHAT');
      await sendSample(taskId, fileId, text.trim() || undefined);
    });
  }

  return (
    <div data-testid="task-chat">
      <ol
        ref={list}
        aria-label="Tin nhắn"
        aria-live="polite"
        onScroll={onScroll}
        onLoadCapture={follow}
        className={cn(
          'flex flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl border border-border bg-background p-3 sm:p-4',
          waiting ? 'h-80' : 'h-[28rem]',
        )}
      >
        {!task.referenceImageUrl && task.templateImage && (
          <li className={cn('max-w-[90%]', task.side === 'CUSTOMER' ? 'ml-auto' : 'mr-auto')}>
            <TemplateAttachment front={task.templateImage} back={task.templateBackImage} />
          </li>
        )}
        {/* Older tasks kept the opening request only on the task. */}
        {!(messages[0]?.senderRole === 'CUSTOMER' && messages[0].text === task.requirement) && (
          <li
            className={cn(
              'max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words',
              task.side === 'CUSTOMER'
                ? 'ml-auto rounded-br-sm bg-[#24584b] text-white'
                : 'mr-auto rounded-bl-sm bg-surface-subtle',
            )}
          >
            {task.referenceImageUrl && (
              <ChatImage preview url={task.referenceImageUrl} alt="Ảnh phiên bản đính kèm" />
            )}
            {task.requirement}
          </li>
        )}
        {messages.map((message) => (
          <Fragment key={message.id}>
            <Bubble message={message} task={task} busy={busy} onAgree={agree} />
            {message === lastOwn && task.side !== 'ADMIN' && (
              <li
                data-testid="message-status"
                className="-mt-2 ml-auto text-xs text-muted-foreground"
              >
                {statusText(message)}
              </li>
            )}
          </Fragment>
        ))}
      </ol>

      {error && <ErrorNote className="mt-3">{error}</ErrorNote>}

      {open ? (
        <form onSubmit={submit} className="mt-3">
          <MessageComposer
            label="Tin nhắn"
            placeholder={designer ? 'Nhắn cho khách…' : 'Nhắn cho designer…'}
            value={text}
            onChange={setText}
            disabled={busy}
          />
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,application/pdf"
            aria-label="Chọn tệp để gửi"
            data-testid="chat-file"
            className="hidden"
            onChange={onFile}
          />
          <input
            ref={sampleInput}
            type="file"
            accept="image/png,image/jpeg"
            aria-label="Chọn ảnh mẫu"
            data-testid="chat-sample"
            className="hidden"
            onChange={onSample}
          />
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              Gửi tệp
            </Button>
            {designer && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => sampleInput.current?.click()}
              >
                Gửi ảnh mẫu
              </Button>
            )}
            <p className="text-xs text-muted-foreground">PNG, JPG hoặc PDF, tối đa 10 MB</p>
          </div>
        </form>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          {task.status === 'CLOSED'
            ? 'Chat đã đóng vì designer đã đóng task.'
            : waiting || task.status === 'ASSIGNED'
              ? 'Bạn chỉ xem được chat này.'
              : 'Chat đã đóng vì task đã hoàn thành.'}
        </p>
      )}
    </div>
  );
}

/** The customer's chat, with what was sent to the designer beside it while they work. */
export function TaskChatPanel({ taskId, withBrief }: { taskId: string; withBrief?: boolean }) {
  const room = useTaskRoom(taskId);
  const { task, error } = room;

  const chat = (
    <div>
      {error && <ErrorNote className="mb-3">{error.message}</ErrorNote>}
      {task?.status === 'ASSIGNED' && task.targetView && task.finalVersionId && (
        <p
          role="status"
          className="mb-3 rounded-md border border-status-active-border bg-status-active-bg px-3.5 py-2.5 text-sm text-status-active-fg"
        >
          Designer đã gửi ảnh góc này. Khi designer bấm hoàn thành, ảnh sẽ vào góc để bạn duyệt.
        </p>
      )}
      {task?.status === 'ASSIGNED' && !task.targetView && task.agreedVersionId && (
        <p
          role="status"
          className="mb-3 rounded-md border border-status-active-border bg-status-active-bg px-3.5 py-2.5 text-sm text-status-active-fg"
        >
          {task.finalVersionId
            ? 'Designer đã gửi bản cuối. Khi designer bấm hoàn thành, hệ thống sẽ tạo các góc còn lại.'
            : 'Bạn đã đồng ý một mẫu. Designer sẽ gửi bản cuối.'}
        </p>
      )}
      <TaskChat room={room} />
    </div>
  );

  return <div className={withBrief ? 'mt-5 max-w-3xl' : 'mt-4'}>{chat}</div>;
}
