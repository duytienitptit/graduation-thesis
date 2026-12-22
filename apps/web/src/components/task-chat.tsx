'use client';

import Link from 'next/link';

import { useApp } from '@/lib/app-context';
import { ConfirmDialog } from '@/components/common';
import { MessageComposer } from '@/components/message-composer';

import { ChangeEvent, FormEvent, Fragment, useEffect, useRef, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import {
  agreeToSample,
  ApiError,
  apiUrl,
  approveInChat,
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
    <div className="w-fit rounded-lg bg-surface-stone p-2">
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
                  className="aspect-[3/4] w-20 sm:w-24 rounded-md object-contain"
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
  onApprove: (versionId: string) => void;
}

function Bubble({ message, task, busy, onAgree, onApprove }: BubbleProps) {
  const own = message.senderRole === task.side;
  const agreed = !!message.versionId && message.versionId === task.agreedVersionId;
  const deciding = task.side === 'CUSTOMER' && task.status === 'ASSIGNED';
  const canAgree = deciding && !agreed && !task.targetView;
  // A view task needs no final: approving any image the designer sent ends it.
  const canApprove = deciding && !!task.targetView && !!message.versionId;
  const final = message.kind === 'FINAL';
  // A newer final, a new sample or going back to the queue ends a final; the task knows which counts.
  const ended = final && message.versionId !== task.finalVersionId;

  const plain = message.kind === 'TEXT' && !message.imageUrl && !message.attachment;
  return (
    <li
      title={message.senderName + ' · ' + sentAt(message.createdAt)}
      data-testid={`message-${message.kind}`}
      className={cn(
        'max-w-[85%] rounded-lg px-4 py-2 [overflow-wrap:anywhere] sm:max-w-[min(70%,40rem)]',
        own ? 'ml-auto' : 'mr-auto',
        plain && own ? 'bg-foreground text-white' : 'bg-surface-subtle',
      )}
    >
      <p
        className={
          plain && task.side !== 'ADMIN' ? 'sr-only' : 'text-xs text-muted-foreground tabular-nums'
        }
      >
        {message.senderName} · {sentAt(message.createdAt)}
      </p>

      {message.kind === 'SAMPLE' && (
        <p className="mt-1.5 text-sm font-medium text-foreground">Ảnh mẫu</p>
      )}
      {final && (
        <p className="mt-1.5 text-sm font-medium text-foreground">
          Bản cuối{ended ? ' (không còn dùng)' : ''}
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
        <p className="whitespace-pre-wrap text-[15px] leading-6">
          {final && <span className="font-medium">Mặt sau: </span>}
          {message.text}
        </p>
      )}

      {final && message.attachment && (
        <p className="mt-2 text-xs font-medium text-foreground">Ảnh mặt sau</p>
      )}
      {message.attachment && <Attachment attachment={message.attachment} />}

      {(message.kind === 'SAMPLE' || (final && task.targetView)) && agreed && (
        <div role="status" className="mt-2.5">
          <Badge tone="success">
            {task.side === 'CUSTOMER' ? 'Bạn' : 'Khách'} đã{' '}
            {task.targetView ? 'duyệt ảnh này' : 'đồng ý mẫu này'}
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
      {(message.kind === 'SAMPLE' || final) && canApprove && (
        <Button
          size="sm"
          className="mt-2.5"
          disabled={busy}
          onClick={() => onApprove(message.versionId!)}
        >
          Duyệt ảnh này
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

export function TaskChat({ room, expanded = false }: { room: TaskRoom; expanded?: boolean }) {
  const { task, messages } = room;
  const { user } = useApp();
  const draftKey = task && user ? `faxtech:chat:${user.id}:${task.id}` : null;
  const [text, setText] = useState('');
  useEffect(() => {
    if (!draftKey) return;
    try {
      setText(sessionStorage.getItem(draftKey) ?? '');
    } catch {
      setText('');
    }
  }, [draftKey]);
  function editDraft(value: string) {
    setText(value);
    if (!draftKey) return;
    try {
      if (value) sessionStorage.setItem(draftKey, value);
      else sessionStorage.removeItem(draftKey);
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The image the customer is about to approve; approving ends the chat, so it is asked once. */
  const [approving, setApproving] = useState<string | null>(null);
  /** An image the designer attached, until they say whether the customer should approve it. */
  const [picked, setPicked] = useState<File | null>(null);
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
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    // Keep the latest message visible when the composer grows or lines reflow.
    const observer = new ResizeObserver(() => {
      if (following.current) box.scrollTop = box.scrollHeight;
      lastTop.current = box.scrollTop;
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [task?.id]);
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
      try {
        if (draftKey && sessionStorage.getItem(draftKey) === text)
          sessionStorage.removeItem(draftKey);
      } catch {
        /* Keep chat usable without storage. */
      }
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

  async function approve(versionId: string) {
    setBusy(true);
    setError(null);
    try {
      await approveInChat(taskId, versionId);
    } catch (e) {
      setError(failureText(e));
    } finally {
      setApproving(null);
      await room.reloadTask().catch(() => undefined);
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
    if (designer && file.type.startsWith('image/')) setPicked(file);
    else sendFile(file);
  }

  function sendFile(file: File) {
    setPicked(null);
    void run(async () => {
      const fileId = await uploadChatFile(file);
      await sendTaskMessage(taskId, { fileId, text: text.trim() || undefined });
    });
  }

  function onSample(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) sendAsSample(file);
  }

  function sendAsSample(file: File) {
    setPicked(null);
    void run(async () => {
      const fileId = await uploadChatImage(file, 'CHAT');
      await sendSample(taskId, fileId, text.trim() || undefined);
    });
  }

  return (
    <div data-testid="task-chat" className={expanded ? 'flex min-h-0 flex-1 flex-col' : undefined}>
      <ol
        ref={list}
        aria-label="Tin nhắn"
        aria-live="polite"
        onScroll={onScroll}
        onLoadCapture={follow}
        className={cn(
          'flex flex-col gap-1.5 overflow-y-auto overscroll-contain bg-background p-3 sm:p-5 [&>li]:shrink-0',
          expanded
            ? 'min-h-0 flex-1 [&>li:first-child]:mt-auto'
            : 'h-[clamp(18rem,55dvh,40rem)] rounded-xl border border-border',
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
              'max-w-[88%] rounded-lg px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words',
              task.side === 'CUSTOMER'
                ? 'ml-auto rounded-br-sm bg-foreground text-white'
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
            <Bubble
              message={message}
              task={task}
              busy={busy}
              onAgree={agree}
              onApprove={setApproving}
            />
            {message === lastOwn && task.side !== 'ADMIN' && (
              <li className="ml-auto text-xs text-muted-foreground">
                {sentAt(message.createdAt)} ·{' '}
                <span data-testid="message-status">{statusText(message)}</span>
              </li>
            )}
          </Fragment>
        ))}
      </ol>

      {error && <ErrorNote className="mt-3">{error}</ErrorNote>}

      {open ? (
        <form
          onSubmit={submit}
          className={expanded ? 'shrink-0 px-2 pb-2 sm:px-5 sm:pb-4' : 'mt-3'}
        >
          {picked && (
            <div
              role="group"
              aria-label="Loại ảnh"
              data-testid="picked-image"
              className="mb-2 rounded-xl border border-border bg-surface-subtle p-3"
            >
              <p className="text-sm font-medium break-words text-foreground">
                Gửi “{picked.name}” cho khách để làm gì?
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => sendAsSample(picked)}>
                  Ảnh mẫu để khách duyệt
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => sendFile(picked)}>
                  Chỉ để tham khảo
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setPicked(null)}>
                  Bỏ ảnh
                </Button>
              </div>
            </div>
          )}
          <MessageComposer
            integrated
            onAttach={() => fileInput.current?.click()}
            label="Tin nhắn"
            placeholder={designer ? 'Nhắn cho khách…' : 'Nhắn cho designer…'}
            value={text}
            onChange={editDraft}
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
          {designer && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="mt-2"
              onClick={() => sampleInput.current?.click()}
            >
              Gửi ảnh mẫu
            </Button>
          )}
        </form>
      ) : (
        <p className="p-3 text-center text-xs text-muted-foreground">
          {task.status === 'CLOSED'
            ? 'Designer đã đóng cuộc trò chuyện.'
            : waiting || task.status === 'ASSIGNED'
              ? 'Bạn chỉ xem được chat này.'
              : task.status === 'CANCELLED'
                ? 'Yêu cầu đã hủy.'
                : 'Yêu cầu đã hoàn thành.'}
          {task.status === 'DONE' && task.side === 'CUSTOMER' && (
            <>
              {' '}
              <Link
                href={`/design/${task.sessionId}?buoc=1`}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Tiếp tục thiết kế
              </Link>
            </>
          )}
        </p>
      )}

      {approving && (
        <ConfirmDialog
          title="Duyệt ảnh này?"
          confirmLabel="Duyệt ảnh"
          busy={busy}
          onCancel={() => setApproving(null)}
          onConfirm={() => void approve(approving)}
        >
          Ảnh sẽ được dùng cho {task.targetView?.label} của áo và cuộc trò chuyện này kết thúc. Nếu
          còn muốn sửa, bạn hãy nhắn cho designer trước khi duyệt.
        </ConfirmDialog>
      )}
    </div>
  );
}

/** The customer's chat, with what was sent to the designer beside it while they work. */
export function TaskChatPanel({ taskId, expanded }: { taskId: string; expanded?: boolean }) {
  const room = useTaskRoom(taskId);
  const { task, error } = room;

  return (
    <div className={expanded ? 'flex min-h-0 flex-1 flex-col' : 'mt-4'}>
      {error && (
        <ErrorNote className={expanded ? 'm-4' : 'mb-3'}>
          {[400, 403, 404].includes(error.status ?? 0)
            ? 'Không tìm thấy cuộc trò chuyện.'
            : error.message}
        </ErrorNote>
      )}
      {task?.status === 'ASSIGNED' && task.targetView && task.finalVersionId && (
        <p
          role="status"
          className="mb-3 rounded-md border border-status-active-border bg-status-active-bg px-3.5 py-2.5 text-sm text-status-active-fg"
        >
          Designer đã gửi ảnh góc này. Bấm “Duyệt ảnh này” dưới ảnh nếu bạn ưng.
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
      <TaskChat room={room} expanded={expanded} />
    </div>
  );
}
