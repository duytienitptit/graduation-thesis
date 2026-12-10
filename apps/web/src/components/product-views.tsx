'use client';

import { FormEvent, useState } from 'react';
import { AiTextNote } from '@/components/ai-text-note';
import { closeUpLabel, viewLabel } from '@/lib/views';
import { ErrorNote } from '@/components/error-note';
import { TaskChatPanel } from '@/components/task-chat';
import { TaskWaiting } from '@/components/task-waiting';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { BackFields } from '@/components/studio/back-fields';
import {
  type Answers,
  ApiError,
  approveView,
  changeBack,
  createViewTask,
  generateView,
  isOpenTask,
  ProductView,
  regenerateView,
  Workspace,
} from '@/lib/api';
import { backFromAnswers, buildBackAnswers, missingBack } from '@/lib/back-answers';

interface Props {
  sessionId: string;
  workspace: Workspace;
  /** A team kit's back asks for a name and number; a printed shirt's back for a print. */
  team: boolean;
  answers: Answers;
  hasLogo: boolean;
  logoPosition?: string;
}

export function ProductViews({
  sessionId,
  workspace,
  team,
  answers,
  hasLogo,
  logoPosition,
  reload,
  onAnswers,
  onContinue,
}: Props & {
  reload: () => Promise<void>;
  /** The saved answers changed: the team list reads whether names and numbers are printed. */
  onAnswers?: () => void;
  onContinue?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askingFor, setAskingFor] = useState<string | null>(null);
  const [requirement, setRequirement] = useState('');
  // The view whose "Tạo lại" box is open, and what the customer wants changed.
  const [redoFor, setRedoFor] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [back, setBack] = useState(() => backFromAnswers(answers));
  const [changingBack, setChangingBack] = useState(false);
  const [triedBack, setTriedBack] = useState(false);

  const { usage, status } = workspace;
  const locked = status === 'LOCKED';
  // An extra view left unapproved is not part of the locked product.
  const views = locked
    ? workspace.views.filter((view) => view.status === 'APPROVED')
    : workspace.views;
  const required = views.filter((view) => view.type !== 'EXTRA');
  const allApproved = required.length === 3 && required.every((view) => view.status === 'APPROVED');
  const working = views.some((view) => view.jobStatus === 'QUEUED' || view.jobStatus === 'RUNNING');
  const noCredits = usage.remaining === 0;
  const withDesigner = views.filter((view) => isOpenTask(view.task));
  // A designer's front came with the designer's own back content, so the customer is not asked.
  const asksBack = views.some((view) => view.type === 'FRONT' && view.source !== 'DESIGNER');
  const backMissing = missingBack(team, back);
  // Only the front and back carry the answers' texts.
  const hasText = (view: ProductView) =>
    view.type === 'FRONT'
      ? workspace.printedTexts.front.length > 0
      : view.type === 'BACK' && workspace.printedTexts.back.length > 0;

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

  async function submitRedo(event: FormEvent, viewId: string) {
    event.preventDefault();
    if (await run(() => regenerateView(sessionId, viewId, note))) {
      setRedoFor(null);
      setNote('');
    }
  }

  /** The back answers to send, or null after showing what is missing. */
  function checkedBack() {
    setTriedBack(true);
    return backMissing.length ? null : buildBackAnswers(team, back);
  }

  async function submitBack(event: FormEvent, view: ProductView) {
    event.preventDefault();
    const content = checkedBack();
    if (!content) return;
    const send = view.status === 'PENDING' ? generateView : changeBack;
    if (await run(() => send(sessionId, view.id, content))) {
      setChangingBack(false);
      onAnswers?.();
    }
  }

  async function submitViewTask(event: FormEvent, view: ProductView) {
    event.preventDefault();
    if (!requirement.trim()) return;
    const withBack = view.type === 'BACK' && asksBack;
    const content = withBack ? checkedBack() : undefined;
    if (content === null) return;
    if (await run(() => createViewTask(sessionId, view.id, requirement, content))) {
      setAskingFor(null);
      setRequirement('');
      if (withBack) onAnswers?.();
    }
  }

  const backFields = (
    <>
      <BackFields team={team} values={back} onChange={setBack} />
      {triedBack && backMissing.length > 0 && (
        <p role="alert" className="text-xs font-medium text-destructive">
          Còn thiếu: {backMissing.join(', ')}.
        </p>
      )}
    </>
  );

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
          Duyệt từng góc của sản phẩm. Góc chưa ưng có thể tạo lại riêng hoặc nhờ designer chỉnh
          sửa, các góc đã duyệt giữ nguyên.
        </p>
      )}

      {hasLogo && logoPosition && (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Áo thật sẽ in logo ở {logoPosition.toLowerCase()}, dù ảnh có thể đặt khác.
        </p>
      )}
      {/* One note for the whole grid, not one under every view with text. */}
      {!locked &&
        views.some((view) => view.status === 'READY' && view.source === 'AI' && hasText(view)) && (
          <AiTextNote className="mt-2" />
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
          const backHere = view.type === 'BACK' && asksBack;
          const pending = view.status === 'PENDING';
          const showBackForm =
            backHere &&
            !locked &&
            !generating &&
            !designerOpen &&
            askingFor !== view.id &&
            (pending || (changingBack && view.status === 'READY'));
          const backForm = showBackForm && (
            <form
              onSubmit={(event) => void submitBack(event, view)}
              className="mt-3 space-y-3 rounded-md border border-border bg-surface-subtle p-3.5"
              data-testid="back-form"
            >
              <p className="text-sm font-medium text-foreground">Mặt sau in gì?</p>
              {backFields}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" type="submit" disabled={busy || noCredits}>
                  {pending ? 'Tạo mặt sau' : 'Vẽ lại mặt sau'}
                </Button>
                {!pending && (
                  <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => setChangingBack(false)}
                  >
                    Thôi
                  </Button>
                )}
                <span className="text-xs text-muted-foreground">Dùng 1 lượt</span>
              </div>
            </form>
          );
          return (
            <li key={view.id} data-testid={`view-${view.type}`} className="flex flex-col">
              <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-sm bg-surface-stone">
                {view.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
                  <img src={view.imageUrl} alt={label} className="size-full object-contain" />
                ) : (
                  !generating && (
                    <p className="px-4 text-center text-sm text-muted-foreground">
                      {backHere ? 'Chọn nội dung bên dưới để tạo mặt sau.' : 'Chưa có ảnh.'}
                    </p>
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
                    {view.task!.status === 'ASSIGNED'
                      ? 'Designer đang làm góc này'
                      : 'Đang tìm designer'}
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

              {pending && backForm}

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
                      {redoFor !== view.id && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || noCredits}
                          onClick={() => {
                            setRedoFor(view.id);
                            setNote('');
                            setAskingFor(null);
                            setChangingBack(false);
                          }}
                        >
                          Tạo lại
                        </Button>
                      )}
                      {backHere && !changingBack && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || noCredits}
                          onClick={() => {
                            setChangingBack(true);
                            setRedoFor(null);
                            setAskingFor(null);
                          }}
                        >
                          {team ? 'Đổi tên, số' : 'Đổi nội dung'}
                        </Button>
                      )}
                    </>
                  )}
                  {pending && !backHere && (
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
                        setRedoFor(null);
                        setChangingBack(false);
                      }}
                    >
                      Nhờ designer
                    </Button>
                  )}
                </div>
              )}

              {!pending && backForm}

              {!locked &&
                redoFor === view.id &&
                view.status === 'READY' &&
                !generating &&
                !designerOpen && (
                  <form
                    onSubmit={(event) => void submitRedo(event, view.id)}
                    className="mt-3 rounded-md border border-border bg-surface-subtle p-3.5"
                    data-testid={`view-redo-${view.type}`}
                  >
                    <label
                      htmlFor={`view-redo-${view.id}`}
                      className="block text-sm font-medium text-foreground"
                    >
                      Góc này cần sửa gì?
                    </label>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      Không bắt buộc. Có mô tả thì AI sửa ngay trên ảnh này; để trống thì AI vẽ lại
                      góc này từ mặt trước. Dùng 1 lượt.
                    </p>
                    <Textarea
                      id={`view-redo-${view.id}`}
                      rows={3}
                      maxLength={1000}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="Ví dụ: chữ Tiến bị sai dấu, số 7 to hơn"
                      className="mt-2.5 bg-background"
                    />
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button size="sm" type="submit" disabled={busy || noCredits}>
                        {note.trim() ? 'Sửa góc này' : 'Vẽ lại góc này'}
                      </Button>
                      <Button
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => setRedoFor(null)}
                      >
                        Thôi
                      </Button>
                    </div>
                  </form>
                )}

              {!locked && askingFor === view.id && canAskDesigner && (
                <form
                  onSubmit={(event) => void submitViewTask(event, view)}
                  className="mt-3 rounded-md border border-border bg-surface-subtle p-3.5"
                >
                  {backHere && (
                    <div className="mb-4 space-y-3 border-b border-border pb-4">
                      <p className="text-sm font-medium text-foreground">Mặt sau in gì?</p>
                      {backFields}
                    </div>
                  )}
                  <label
                    htmlFor={`view-task-${view.id}`}
                    className="block text-sm font-medium text-foreground"
                  >
                    {pending ? 'Designer cần làm gì?' : 'Góc này cần sửa gì?'}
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
          <p className="mt-6 text-xs text-muted-foreground tabular-nums" data-testid="usage">
            {noCredits
              ? `Bạn đã dùng hết ${usage.limit} lượt hôm nay.`
              : `Còn ${usage.remaining} trong ${usage.limit} lượt hôm nay.`}
          </p>

          <div className="mt-8 border-t border-border pt-6">
            <Button
              size="lg"
              disabled={!allApproved || working || withDesigner.length > 0 || !onContinue}
              onClick={onContinue}
            >
              Tiếp tục: Số lượng và size
            </Button>
            {withDesigner.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Đang có designer làm một góc. Bạn tiếp tục được khi designer làm xong.
              </p>
            )}
            {!allApproved && (
              <p className="mt-2 text-xs text-muted-foreground">
                Hãy duyệt đủ mặt trước, mặt sau và {closeUpLabel(hasLogo).toLowerCase()} để sang
                bước số lượng và size.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
