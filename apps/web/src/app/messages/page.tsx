'use client';

import { ArrowLeft, ChevronRight, MessagesSquare, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/common';
import { ConversationRow } from '@/components/conversation-row';
import { useApp } from '@/lib/app-context';
import { RoleGate } from '@/components/role-gate';
import { useInbox } from '@/components/message-receipts';
import { TaskChatPanel } from '@/components/task-chat';
import { TaskWaiting } from '@/components/task-waiting';
import { apiUrl, ApiError, chatPath, removeConversation, type Conversation } from '@/lib/api';
import { cn } from '@/lib/utils';

const labels = {
  WAITING: 'Đang tìm designer',
  ASSIGNED: 'Đang trao đổi',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã hủy',
  DONE: 'Đã hoàn thành',
};
const date = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
function title(row: Conversation) {
  return row.view ? row.title + ' · ' + row.view : row.title;
}

export default function Messages() {
  return <RoleGate roles={['CUSTOMER']}>{(user) => <Inbox key={user.id} />}</RoleGate>;
}

function Inbox() {
  const { threads, error, refresh } = useInbox();
  const id = useSearchParams().get('chat');
  const selected = threads?.find((t) => t.id === id);
  const router = useRouter();
  const { notify, user } = useApp();
  // Keep the status that the customer saw, even if a socket event updates the list.
  const [pending, setPending] = useState<Conversation | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const waiting = pending?.status === 'WAITING';

  async function confirmRemoval() {
    if (!pending || busy) return;
    setBusy(true);
    setFailure('');
    try {
      await removeConversation(pending);
      if (user) {
        try {
          sessionStorage.removeItem(`faxtech:chat:${user.id}:${pending.id}`);
        } catch {
          /* Storage is optional. */
        }
      }
      setPending(null);
      if (id === pending.id) router.replace('/messages', { scroll: false });
      refresh();
      notify(waiting ? 'Đã xóa hội thoại và hủy yêu cầu.' : 'Đã xóa hội thoại khỏi hộp thư.');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setPending(null);
        refresh();
        notify('Trạng thái yêu cầu vừa thay đổi. Hãy kiểm tra lại trước khi xóa.', true);
      } else {
        setFailure('Chưa xóa được hội thoại. Vui lòng thử lại.');
      }
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    refresh();
  }, [refresh]);
  return (
    <div className="mx-auto grid grid-cols-1 h-[calc(100dvh-6rem)] min-h-80 max-w-6xl overflow-hidden rounded-md border border-border md:grid-cols-[minmax(275px,33%)_1fr]">
      <aside
        className={cn(
          'flex min-h-0 min-w-0 flex-col md:border-r md:border-border',
          id && 'max-md:hidden',
        )}
      >
        <h1 className="border-b border-border px-5 py-4 text-xl font-semibold">Tin nhắn</h1>
        {error && (
          <p role="alert" className="p-4 text-sm">
            Chưa tải được tin nhắn.{' '}
            <button className="underline" onClick={refresh}>
              Thử lại
            </button>
          </p>
        )}
        {!threads && !error && <p className="p-5 text-sm">Đang tải tin nhắn…</p>}
        {threads?.length === 0 && (
          <div className="p-5 text-sm">
            Bạn chưa có cuộc trò chuyện nào.{' '}
            <Link href="/gallery" className="font-medium underline">
              Chọn mẫu áo
            </Link>{' '}
            để nhắn cho designer.
          </div>
        )}
        <nav aria-label="Hội thoại với designer" className="min-h-0 overflow-y-auto p-2">
          {threads?.map((row) => (
            <ConversationRow
              key={row.id}
              href={chatPath(row.id)}
              active={row.id === id}
              image={row.image && apiUrl + row.image}
              title={title(row)}
              preview={(row.own ? 'Bạn: ' : '') + row.preview}
              meta={`${labels[row.status]} · ${date.format(new Date(row.updatedAt))}`}
              unread={row.unread}
              action={
                <button
                  type="button"
                  aria-label={`Xóa hội thoại ${title(row)}`}
                  title="Xóa hội thoại"
                  className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-red-50 hover:text-destructive focus-visible:outline-2 focus-visible:outline-destructive max-md:size-11"
                  onClick={() => {
                    setFailure('');
                    setPending(row);
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              }
            />
          ))}
        </nav>
      </aside>
      <section
        aria-label="Trò chuyện với designer"
        className={cn('flex min-h-0 min-w-0 flex-col', !id && 'max-md:hidden')}
      >
        {id && (
          <header className="flex items-center gap-3 border-b border-border p-3 sm:px-5">
            <Link href="/messages" aria-label="Danh sách tin nhắn" className="p-2 md:hidden">
              <ArrowLeft className="size-5" />
            </Link>
            {selected && (
              <>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-semibold">{title(selected)}</h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {selected.designerName ? selected.designerName + ' · ' : ''}
                    {labels[selected.status]}
                  </p>
                </div>
                <Link
                  href={`/design/${selected.sessionId}?buoc=1`}
                  className="inline-flex shrink-0 items-center text-sm font-medium text-foreground"
                >
                  Xem thiết kế
                  <ChevronRight className="size-4" />
                </Link>
              </>
            )}
          </header>
        )}
        {selected?.status === 'WAITING' && (
          <TaskWaiting key={'wait-' + selected.id} task={selected} onChange={refresh} />
        )}
        {/* A chat removed from the inbox still opens from its design. */}
        {id && (selected || threads) ? (
          <TaskChatPanel key={id} taskId={id} expanded />
        ) : (
          <div className="m-auto space-y-3 p-5 text-center text-sm text-muted-foreground">
            <MessagesSquare aria-hidden="true" className="mx-auto size-9 text-foreground" />
            <p>
              {!id
                ? 'Chọn một cuộc trò chuyện để xem tin nhắn.'
                : error
                  ? 'Chưa tải được cuộc trò chuyện.'
                  : 'Đang tải…'}
            </p>
          </div>
        )}
      </section>
      {pending && (
        <ConfirmDialog
          title={waiting ? 'Xóa hội thoại và hủy yêu cầu?' : 'Xóa hội thoại?'}
          confirmLabel={waiting ? 'Xóa và hủy yêu cầu' : 'Xóa khỏi hộp thư'}
          cancelLabel="Giữ lại"
          busy={busy}
          destructive
          onCancel={() => setPending(null)}
          onConfirm={confirmRemoval}
          error={failure}
        >
          <span className="mb-3 block rounded-xl bg-surface-subtle p-3 text-sm">
            <strong className="block">{title(pending)}</strong>
            <span className="block text-xs text-muted-foreground">
              {labels[pending.status]} · {date.format(new Date(pending.updatedAt))}
            </span>
            <span className="mt-1 line-clamp-2 break-words">
              {pending.own ? 'Bạn: ' : ''}
              {pending.preview}
            </span>
          </span>
          {waiting
            ? 'Designer chưa nhận yêu cầu này. Khi bạn xóa, yêu cầu cũng sẽ bị hủy và rời hàng chờ. Mẫu áo vẫn được giữ trong Thiết kế của tôi.'
            : pending.status === 'ASSIGNED'
              ? 'Designer vẫn tiếp tục làm mẫu. Hội thoại chỉ bị xóa khỏi hộp thư của bạn và sẽ hiện lại khi có tin nhắn mới.'
              : 'Hội thoại sẽ bị xóa khỏi hộp thư của bạn. Thiết kế và đơn hàng vẫn được giữ nguyên.'}
        </ConfirmDialog>
      )}
    </div>
  );
}
