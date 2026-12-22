'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { ApiError, cancelTask, type Conversation, type DesignTask } from '@/lib/api';

const WAIT_NOTES: Record<NonNullable<DesignTask['waitReason']>, string> = {
  'out-of-hours': 'Ngoài giờ làm việc (9:00 – 17:00 mỗi ngày), yêu cầu của bạn đang chờ xử lý.',
  'no-working-designer':
    'Các designer đang tạm nghỉ. Yêu cầu của bạn vẫn nằm trong hàng chờ, bạn cứ nhắn trước.',
};

/** Above a chat nobody has taken yet: why it waits, and the cancel button until a designer takes it. */
export function TaskWaiting({
  task,
  onChange,
}: {
  task: Pick<Conversation, 'id' | 'waitReason' | 'noTakerNotice'>;
  onChange: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await cancelTask(task.id);
    } catch (e) {
      const failure = e as ApiError;
      setError(
        failure.code === 'not-waiting'
          ? 'Designer vừa nhận yêu cầu này nên không hủy được nữa.'
          : failure.message,
      );
    } finally {
      onChange();
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div data-testid="task-waiting" className="border-b border-border bg-surface-subtle">
      <div className="flex items-center justify-between gap-3 py-2 pr-2 pl-4 sm:pr-3 sm:pl-5">
        <p role="status" className="text-xs leading-relaxed text-muted-foreground">
          {task.noTakerNotice
            ? 'Đã hơn 2 giờ làm việc mà chưa designer nào nhận. Yêu cầu vẫn nằm trong hàng chờ.'
            : task.waitReason
              ? WAIT_NOTES[task.waitReason]
              : 'Đang tìm designer. Bạn cứ nhắn trước, designer sẽ đọc khi nhận yêu cầu.'}
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="px-3 text-muted-foreground hover:text-destructive"
          title="Hủy được cho đến khi designer nhận"
          onClick={() => setConfirming(true)}
        >
          Hủy yêu cầu
        </Button>
      </div>
      {error && <ErrorNote className="mx-4 mb-3">{error}</ErrorNote>}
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
  );
}
