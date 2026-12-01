'use client';

import { FormEvent, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { TaskChatPanel } from '@/components/task-chat';
import { TaskWaiting } from '@/components/task-waiting';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import {
  addExtraView,
  ApiError,
  approveView,
  createViewTask,
  generateView,
  isOpenTask,
  lockProduct,
  ProductView,
  regenerateView,
  Workspace,
} from '@/lib/api';

const MAX_EXTRA_VIEWS = 2;

interface Props {
  sessionId: string;
  workspace: Workspace;
  hasLogo: boolean;
  logoPosition?: string;
}

function viewLabel(view: ProductView, hasLogo: boolean) {
  switch (view.type) {
    case 'FRONT':
      return 'Mặt trước';
    case 'BACK':
      return 'Mặt sau';
    case 'CLOSE_UP':
      return hasLogo ? 'Cận logo' : 'Cận hình in';
    case 'EXTRA':
      return view.description ?? 'Góc thêm';
  }
}

export function ProductViews({
  sessionId,
  workspace,
  hasLogo,
  logoPosition,
  reload,
}: Props & { reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extra, setExtra] = useState('');
  const [confirmingLock, setConfirmingLock] = useState(false);
  const [askingFor, setAskingFor] = useState<string | null>(null);
  const [requirement, setRequirement] = useState('');

  const { usage, status } = workspace;
  const locked = status === 'LOCKED';
  // An extra view left unapproved is not part of the locked product.
  const views = locked
    ? workspace.views.filter((view) => view.status === 'APPROVED')
    : workspace.views;
  const extras = views.filter((view) => view.type === 'EXTRA');
  const required = views.filter((view) => view.type !== 'EXTRA');
  const allApproved = required.length === 3 && required.every((view) => view.status === 'APPROVED');
  const working = views.some(
    (view) => view.jobStatus === 'QUEUED' || view.jobStatus === 'RUNNING',
  );
  const noCredits = usage.remaining === 0;
  const withDesigner = views.filter((view) => isOpenTask(view.task));

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await reload();
      return true;
    } catch (e) {
      const failure = e as ApiError;
      setError(
        failure.code === 'daily-limit'
          ? 'Bạn đã hết lượt hôm nay. Hãy quay lại sau 00:00.'
          : failure.code === 'view-with-designer'
            ? 'Góc này đang có designer làm. Hãy chờ designer xong.'
            : failure.message,
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submitViewTask(event: FormEvent, viewId: string) {
    event.preventDefault();
    if (!requirement.trim()) return;
    if (await run(() => createViewTask(sessionId, viewId, requirement))) {
      setAskingFor(null);
      setRequirement('');
    }
  }

  async function submitExtra(event: FormEvent) {
    event.preventDefault();
    if (extra.trim() && (await run(() => addExtraView(sessionId, extra)))) setExtra('');
  }

  return (
    <section aria-label="Các góc của sản phẩm" className="mt-8">
      {locked ? (
        <p
          role="status"
          className="rounded-md border border-status-success-border bg-status-success-bg px-4 py-3 text-sm font-medium text-status-success-fg"
        >
          Sản phẩm đã được chốt. Bạn không thể sửa ảnh nữa.
        </p>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Duyệt từng góc của sản phẩm. Góc chưa ưng có thể tạo lại riêng hoặc nhờ designer chỉnh sửa,
          các góc đã duyệt giữ nguyên.
        </p>
      )}

      {hasLogo && logoPosition && (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Vị trí logo bạn đã chọn: {logoPosition.toLowerCase()}. Ảnh có thể đặt logo khác đi, còn áo
          thật sẽ in theo vị trí bạn đã chọn.
        </p>
      )}

      {error && <ErrorNote className="mt-4">{error}</ErrorNote>}

      <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {views.map((view) => {
          const generating = view.jobStatus === 'QUEUED' || view.jobStatus === 'RUNNING';
          const failed = view.jobStatus === 'FAILED';
          const label = viewLabel(view, hasLogo);
          const designerOpen = isOpenTask(view.task);
          const canAskDesigner =
            view.type !== 'FRONT' && view.status !== 'APPROVED' && !generating && !designerOpen;
          return (
            <li key={view.id} data-testid={`view-${view.type}`} className="flex flex-col">
              <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-sm bg-surface-stone">
                {view.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
                  <img src={view.imageUrl} alt={label} className="size-full object-contain" />
                ) : (
                  !generating && (
                    <p className="px-4 text-center text-sm text-muted-foreground">Chưa có ảnh.</p>
                  )
                )}
                {generating && (
                  <p
                    role="status"
                    className="absolute inset-x-2.5 bottom-2.5 rounded-xs bg-foreground px-3 py-2 text-center text-xs font-medium text-background motion-safe:animate-pulse"
                  >
                    Đang tạo ảnh…
                  </p>
                )}
                {designerOpen && (
                  <p
                    role="status"
                    className="absolute inset-x-2.5 bottom-2.5 rounded-xs bg-foreground px-3 py-2 text-center text-xs font-medium text-background"
                  >
                    {view.task!.status === 'ASSIGNED' ? 'Designer đang làm góc này' : 'Đang tìm designer'}
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <h3 className="text-base font-medium text-foreground">{label}</h3>
                {view.status === 'APPROVED' && <Badge tone="success">Đã duyệt</Badge>}
              </div>

              {failed && !designerOpen && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
                  Không tạo được ảnh. Lượt này không bị tính.
                </p>
              )}
              {view.task?.status === 'CLOSED' && view.status !== 'APPROVED' && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Designer đã đóng yêu cầu: {view.task.closeReason}
                </p>
              )}

              {!locked && !generating && !designerOpen && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {view.status === 'READY' && (
                    <>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void run(() => approveView(sessionId, view.id))}
                      >
                        Duyệt
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || noCredits}
                        onClick={() => void run(() => regenerateView(sessionId, view.id))}
                      >
                        Tạo lại
                      </Button>
                    </>
                  )}
                  {view.status === 'PENDING' && (
                    <Button
                      size="sm"
                      disabled={busy || noCredits}
                      onClick={() => void run(() => generateView(sessionId, view.id))}
                    >
                      Tạo ảnh góc này
                    </Button>
                  )}
                  {canAskDesigner && askingFor !== view.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setAskingFor(view.id);
                        setRequirement('');
                      }}
                    >
                      Nhờ designer
                    </Button>
                  )}
                </div>
              )}

              {!locked && askingFor === view.id && canAskDesigner && (
                <form
                  onSubmit={(event) => void submitViewTask(event, view.id)}
                  className="mt-3 rounded-md border border-border bg-surface-subtle p-3.5"
                >
                  <label
                    htmlFor={`view-task-${view.id}`}
                    className="block text-sm font-medium text-foreground"
                  >
                    Góc này cần sửa gì?
                  </label>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Miễn phí. Designer nhận mặt trước đã chọn và câu trả lời của bạn.
                  </p>
                  <Textarea
                    id={`view-task-${view.id}`}
                    rows={3}
                    maxLength={2000}
                    value={requirement}
                    onChange={(event) => setRequirement(event.target.value)}
                    className="mt-2.5 bg-background"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Button size="sm" type="submit" disabled={busy || !requirement.trim()}>
                      Gửi cho designer
                    </Button>
                    <Button
                      size="sm"
                      type="button"
                      variant="outline"
                      onClick={() => setAskingFor(null)}
                    >
                      Thôi
                    </Button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>

      {withDesigner.map((view) => (
        <section
          key={view.id}
          aria-label={`Designer làm góc ${viewLabel(view, hasLogo).toLowerCase()}`}
          className="mt-10 rounded-md border border-border bg-card p-5 sm:p-6"
          data-testid={`view-task-${view.type}`}
        >
          {view.task!.status === 'WAITING' ? (
            <TaskWaiting
              task={view.task!}
              title={`Đang tìm designer cho ${viewLabel(view, hasLogo).toLowerCase()}`}
              onChange={reload}
            />
          ) : (
            <>
              <h2 className="text-xl font-medium tracking-tight text-foreground sm:text-2xl">
                {view.task!.designerName} đang làm {viewLabel(view, hasLogo).toLowerCase()}
              </h2>
              <TaskChatPanel taskId={view.task!.id} />
            </>
          )}
        </section>
      ))}

      {!locked && (
        <>
          {extras.length < MAX_EXTRA_VIEWS && (
            <form onSubmit={submitExtra} className="mt-10 max-w-xl">
              <label htmlFor="extra-view" className="block text-sm font-medium text-foreground">
                Thêm góc khác
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  Không bắt buộc · Tối đa {MAX_EXTRA_VIEWS} góc · Mỗi góc dùng 1 lượt
                </span>
              </label>
              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <Input
                  id="extra-view"
                  value={extra}
                  maxLength={300}
                  disabled={noCredits}
                  onChange={(event) => setExtra(event.target.value)}
                  placeholder="Ví dụ: cận tay áo"
                />
                <Button
                  type="submit"
                  variant="outline"
                  className="shrink-0"
                  disabled={busy || noCredits || !extra.trim()}
                >
                  Thêm góc
                </Button>
              </div>
            </form>
          )}

          <p className="mt-6 text-xs text-muted-foreground tabular-nums" data-testid="usage">
            {noCredits
              ? `Bạn đã dùng hết ${usage.limit} lượt hôm nay.`
              : `Còn ${usage.remaining} trong ${usage.limit} lượt hôm nay.`}
          </p>

          <div className="mt-8 border-t border-border pt-6">
            {confirmingLock ? (
              <div className="max-w-xl rounded-md border border-border bg-surface-subtle p-4 sm:p-5">
                <p className="text-sm leading-relaxed text-foreground">
                  Sau khi chốt, ảnh không sửa được nữa. Muốn đổi, bạn phải thiết kế lại từ đầu.
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <Button
                    size="lg"
                    disabled={busy}
                    onClick={() =>
                      void run(() => lockProduct(sessionId)).then(() => setConfirmingLock(false))
                    }
                  >
                    Chốt sản phẩm
                  </Button>
                  <Button size="lg" variant="outline" onClick={() => setConfirmingLock(false)}>
                    Xem lại
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <Button
                  size="lg"
                  disabled={!allApproved || working || withDesigner.length > 0}
                  onClick={() => setConfirmingLock(true)}
                >
                  Chốt sản phẩm
                </Button>
                {withDesigner.length > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Đang có designer làm một góc. Chốt được khi designer làm xong.
                  </p>
                )}
                {!allApproved && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Hãy duyệt đủ mặt trước, mặt sau và ảnh cận để chốt.
                  </p>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
