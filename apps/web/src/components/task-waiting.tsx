'use client';

import { ConfirmDialog } from '@/components/common';

import { useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { TaskChatPanel } from '@/components/task-chat';
import { Button } from '@/components/ui/button';
import { ApiError, cancelTask, DesignTask } from '@/lib/api';

const WAIT_NOTES: Record<NonNullable<DesignTask['waitReason']>, string> = {
  'out-of-hours':
    'Hiện ngoài giờ làm việc. Yêu cầu của bạn đã vào hàng chờ để designer xử lý trong giờ làm việc.',
  'no-free-designer':
    'Hiện chưa có designer rảnh. Yêu cầu đang nằm trong hàng chờ trên trang designer.',
};

/** A task nobody has taken yet: why it waits, a chat to write in meanwhile, and the cancel button until a designer takes it. */
export function TaskWaiting({
  task,
  title = 'Đang tìm designer…',
  onChange,
}: {
  task: DesignTask;
  title?: string;
  onChange: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelTask(task.id);
      await onChange();
    } catch (e) {
      const failure = e as ApiError;
      setError(
        failure.code === 'not-waiting'
          ? 'Designer vừa nhận yêu cầu này nên không hủy được nữa.'
          : failure.message,
      );
      await onChange();
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div data-testid="task-waiting">
      <h2 className="text-xl font-medium tracking-tight text-foreground sm:text-2xl">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Designer làm việc từ 9:00 đến 17:00 mỗi ngày.
      </p>
      {task.waitReason && (
        <p className="mt-1.5 text-sm leading-relaxed text-foreground">
          {WAIT_NOTES[task.waitReason]}
        </p>
      )}
      {task.noTakerNotice && (
        <p
          role="status"
          className="mt-3 rounded-md border border-status-pending-border bg-status-pending-bg px-3.5 py-2.5 text-sm leading-relaxed text-status-pending-fg"
        >
          Đã hơn 2 giờ làm việc mà chưa designer nào nhận. Yêu cầu vẫn tiếp tục nằm trong hàng chờ
          để designer nhận ngay khi rảnh.
        </p>
      )}

      <TaskChatPanel taskId={task.id} />

      {error && <ErrorNote className="mt-4">{error}</ErrorNote>}

      <div className="mt-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
            Hủy yêu cầu
          </Button>
          <p className="text-xs text-muted-foreground">Hủy được cho đến khi designer nhận.</p>
        </div>

        {confirming && (
          <ConfirmDialog
            title="Hủy yêu cầu thiết kế?"
            confirmLabel="Hủy yêu cầu"
            cancelLabel="Tiếp tục chờ"
            busy={busy}
            destructive
            onCancel={() => setConfirming(false)}
            onConfirm={cancel}
          >
            Bạn có thể quay lại sửa bằng AI hoặc nhờ designer lần nữa.
          </ConfirmDialog>
        )}
      </div>
    </div>
  );
}
