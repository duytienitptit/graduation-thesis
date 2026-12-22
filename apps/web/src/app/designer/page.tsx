'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { InboxPlaceholder, taskTime, useDesignerInbox } from '@/components/designer-inbox';
import { ErrorNote } from '@/components/error-note';
import { MessageComposer } from '@/components/message-composer';
import { TemplateAttachment } from '@/components/task-chat';
import { ApiError, sendFirstReply, type WaitingTaskRow } from '@/lib/api';

const TAKE_ERRORS: Record<string, string> = {
  'already-taken': 'Task này vừa có designer khác nhận.',
  'designer-paused': 'Bạn đang tạm dừng nhận yêu cầu.',
};

/** A request nobody has answered yet. The first reply takes it and opens the full chat. */
function WaitingChat({ task, onError }: { task: WaitingTaskRow; onError: (text: string) => void }) {
  const router = useRouter();
  const { me, refresh } = useDesignerInbox();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const paused = me?.state === 'PAUSED';

  async function reply() {
    if (busy || paused || !text.trim()) return;
    setBusy(true);
    onError('');
    try {
      await sendFirstReply(task.id, text.trim());
      router.replace(`/designer/tasks/${task.id}`);
    } catch (e) {
      const failure = e as ApiError;
      onError((failure.code && TAKE_ERRORS[failure.code]) ?? failure.message);
      setBusy(false);
    }
    refresh();
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-border p-3 sm:px-5">
        <Link href="/designer" aria-label="Danh sách tin nhắn" className="p-2 md:hidden">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{task.customerName}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {[task.productName, task.colourName, task.viewLabel].filter(Boolean).join(' · ')}
          </p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-start gap-1.5 overflow-y-auto p-3 sm:p-5">
        <time
          className="mt-auto self-center pb-2 text-xs text-muted-foreground"
          dateTime={task.queuedAt}
        >
          {taskTime(task.queuedAt)}
        </time>
        {task.imageUrl ? (
          <a href={task.imageUrl} target="_blank" rel="noreferrer">
            <img
              src={task.imageUrl}
              alt="Ảnh phiên bản đính kèm"
              className="size-44 rounded-lg bg-surface-stone object-contain"
            />
          </a>
        ) : (
          task.templateImage && (
            <TemplateAttachment front={task.templateImage} back={task.templateBackImage} />
          )
        )}
        <p className="max-w-[85%] rounded-lg bg-surface-subtle px-4 py-2 text-[15px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] sm:max-w-[min(70%,40rem)]">
          {task.requirement}
        </p>
      </div>
      <form
        className="shrink-0 px-2 pb-2 sm:px-5 sm:pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          void reply();
        }}
      >
        <p className="px-1 pb-2 text-xs text-muted-foreground">
          {paused
            ? 'Bạn đang tạm dừng nhận yêu cầu.'
            : 'Designer trả lời đầu tiên sẽ phụ trách yêu cầu này.'}
        </p>
        {!paused && (
          <MessageComposer
            integrated
            label="Trả lời khách"
            value={text}
            onChange={setText}
            placeholder="Nhắn cho khách…"
            disabled={busy}
            sendLabel="Gửi trả lời"
          />
        )}
      </form>
    </>
  );
}

export default function DesignerPage() {
  const { tasks } = useDesignerInbox();
  const id = useSearchParams().get('cho');
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const selected = tasks?.waiting.find((task) => task.id === id);
  // Stays after the request leaves the list, to say why.
  const failure = error && error.id === id ? error.text : '';

  return (
    <>
      {failure && <ErrorNote className="m-4">{failure}</ErrorNote>}
      {selected ? (
        <WaitingChat
          key={selected.id}
          task={selected}
          onError={(text) => setError({ id: selected.id, text })}
        />
      ) : (
        <>
          {id && (
            <Link
              href="/designer"
              aria-label="Danh sách tin nhắn"
              className="m-3 self-start p-2 md:hidden"
            >
              <ArrowLeft className="size-5" />
            </Link>
          )}
          <InboxPlaceholder>
            {!id
              ? 'Chọn một cuộc trò chuyện để xem tin nhắn.'
              : tasks
                ? 'Yêu cầu này không còn trong hàng chờ.'
                : 'Đang tải…'}
          </InboxPlaceholder>
        </>
      )}
    </>
  );
}
