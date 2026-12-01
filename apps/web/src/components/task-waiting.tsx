'use client';

import { useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { ApiError, cancelTask, DesignTask } from '@/lib/api';

const WAIT_NOTES: Record<NonNullable<DesignTask['waitReason']>, string> = {
  'out-of-hours': 'Hiện ngoài giờ làm việc. Yêu cầu của bạn sẽ được gửi lúc 9:00.',
  'no-free-designer': 'Hiện chưa có designer rảnh. Yêu cầu sẽ được gửi ngay khi có người rảnh.',
};

const when = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso));

/** A task nobody has taken yet: why it waits, and the cancel button after 48 hours. */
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
  const canCancel = Date.now() >= new Date(task.cancellableAt).getTime();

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
        <p className="mt-1.5 text-sm leading-relaxed text-foreground">{WAIT_NOTES[task.waitReason]}</p>
      )}
      {task.noTakerNotice && (
        <p
          role="status"
          className="mt-3 rounded-md border border-status-pending-border bg-status-pending-bg px-3.5 py-2.5 text-sm leading-relaxed text-status-pending-fg"
        >
          Đã hơn 2 giờ làm việc mà chưa designer nào nhận. Yêu cầu vẫn tiếp tục chờ và được gửi lại
          lúc 9:00 mỗi ngày.
        </p>
      )}

      <div className="mt-5 rounded-md bg-surface-subtle p-3.5">
        <p className="text-xs font-medium text-foreground">Yêu cầu của bạn</p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {task.requirement}
        </p>
      </div>

      {error && <ErrorNote className="mt-4">{error}</ErrorNote>}

      <div className="mt-5">
        {!canCancel ? (
          <p className="text-xs leading-relaxed text-muted-foreground tabular-nums">
            Nếu đến {when(task.cancellableAt)} vẫn chưa ai nhận, bạn có thể hủy yêu cầu.
          </p>
        ) : confirming ? (
          <div className="rounded-md border border-border bg-surface-subtle p-3.5">
            <p className="text-sm text-foreground">
              Hủy yêu cầu này? Bạn có thể quay lại sửa bằng AI hoặc nhờ designer lần nữa.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" disabled={busy} onClick={() => void cancel()}>
                Hủy yêu cầu
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
                Tiếp tục chờ
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
            Hủy yêu cầu
          </Button>
        )}
      </div>
    </div>
  );
}
