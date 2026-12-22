'use client';

import { MessageComposer } from '@/components/message-composer';

import { MessagesSquare, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { AiTextNote } from '@/components/ai-text-note';
import { closeUpLabel, viewLabel } from '@/lib/views';
import { ErrorNote } from '@/components/error-note';
import { ViewRedoDialog } from '@/components/view-redo-dialog';
import { ViewVersions } from '@/components/view-versions';
import { ZoomableView } from '@/components/zoomable-view';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { BackFields } from '@/components/studio/back-fields';
import {
  type Answers,
  ApiError,
  approveView,
  changeBack,
  chatPath,
  createViewTask,
  generateView,
  isOpenTask,
  ProductView,
  regenerateView,
  ViewVersion,
  Workspace,
} from '@/lib/api';
import { backFromAnswers, buildBackAnswers, missingBack } from '@/lib/back-answers';
import { cn } from '@/lib/utils';
import type { EditRegion } from '@shirt-design/shared';

const PLATE =
  'relative flex aspect-square items-center justify-center overflow-hidden rounded-sm bg-surface-stone';
const PLATE_STATUS =
  'absolute inset-x-2.5 bottom-2.5 rounded-xs bg-foreground px-3 py-2 text-center text-xs font-medium text-background';

/** The 3 pictures of a kit while its front is being made: the other two start by themselves. */
export function KitFilling({ hasLogo }: { hasLogo: boolean }) {
  return (
    <section aria-label="Các góc của sản phẩm" className="mt-8" data-testid="kit-filling">
      <p className="text-sm leading-relaxed text-muted-foreground">
        AI đang làm 3 ảnh của bộ áo, mỗi ảnh khoảng 10 giây. Bạn không cần bấm gì thêm.
      </p>
      <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {(['FRONT', 'BACK', 'CLOSE_UP'] as const).map((type) => (
          <li key={type} className="flex flex-col">
            <div className={PLATE}>
              {type === 'FRONT' ? (
                <p role="status" className={cn(PLATE_STATUS, 'motion-safe:animate-pulse')}>
                  Đang tạo ảnh…
                </p>
              ) : (
                <p className="px-4 text-center text-sm text-muted-foreground">
                  Tự chạy khi có mặt trước.
                </p>
              )}
            </div>
            <h3 className="mt-3 text-base font-medium text-foreground">
              {viewLabel({ type }, hasLogo)}
            </h3>
          </li>
        ))}
      </ul>
    </section>
  );
}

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
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askingFor, setAskingFor] = useState<string | null>(null);
  const [requirement, setRequirement] = useState('');
  // The view whose "Tạo lại" popup is open.
  const [redoFor, setRedoFor] = useState<string | null>(null);
  const [back, setBack] = useState(() => backFromAnswers(answers));
  const [changingBack, setChangingBack] = useState(false);
  const [triedBack, setTriedBack] = useState(false);
  // The earlier image open in each view. It counts only while the view's own image is the one it was
  // picked over, so a new image always shows by itself.
  const [picked, setPicked] = useState<Record<string, { id: string; over: string | null }>>({});

  const { usage, status } = workspace;
  const locked = status === 'LOCKED';
  // An extra view left unapproved is not part of the locked product.
  const views = locked
    ? workspace.views.filter((view) => view.status === 'APPROVED')
    : workspace.views;
  const required = views.filter((view) => view.type !== 'EXTRA');
  const allApproved = required.length > 0 && required.every((view) => view.status === 'APPROVED');
  const working = views.some((view) => view.jobStatus === 'QUEUED' || view.jobStatus === 'RUNNING');
  const frontRunning = views.some(
    (view) => view.type === 'FRONT' && ['QUEUED', 'RUNNING'].includes(view.jobStatus ?? ''),
  );
  const noCredits = usage.remaining === 0;
  const withDesigner = views.filter((view) => isOpenTask(view.task));
  const hasBack = views.some((view) => view.type === 'BACK');
  // A designer who made the whole shirt gave the back content too, so the customer is not asked.
  const asksBack = !workspace.designerBack;
  const backMissing = missingBack(team, back);
  const shownVersion = (view: ProductView) => {
    const pick = picked[view.id];
    const id = pick && pick.over === view.versionId ? pick.id : view.versionId;
    return view.versions.find((version) => version.id === id);
  };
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
          : failure.code === 'view-changed'
            ? 'Ảnh đã thay đổi. Tải lại trang để kiểm tra trước khi gửi.'
            : failure.code === 'view-with-designer'
              ? 'Góc này đang có designer làm. Hãy chờ designer xong.'
              : failure.message,
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  function pick(view: ProductView, version: ViewVersion) {
    setPicked((all) => ({ ...all, [view.id]: { id: version.id, over: view.versionId } }));
    // The back's forms then start from the name and number in the picture.
    if (view.type === 'BACK') setBack(backFromAnswers(version.backAnswers ?? answers));
  }

  /** Going on from an earlier back brings its name and number back into the saved answers. */
  function backMayChange(view: ProductView) {
    if (view.type === 'BACK') onAnswers?.();
  }

  async function submitApprove(view: ProductView) {
    if (await run(() => approveView(sessionId, view.id, shownVersion(view)?.id))) {
      setRedoFor(null);
      backMayChange(view);
    }
  }

  async function submitRedo(view: ProductView, note: string, region?: EditRegion) {
    const from = shownVersion(view)?.id;
    if (await run(() => regenerateView(sessionId, view.id, note, from, region))) {
      setRedoFor(null);
      backMayChange(view);
    }
  }

  /** The back answers to send, or null after showing what is missing. */
  function checkedBack() {
    setTriedBack(true);
    return backMissing.length ? null : buildBackAnswers(team, back, !!workspace.kitGroup);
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
    let taskId = '';
    const send = async () => {
      const from = shownVersion(view)?.id;
      const task = await createViewTask(
        sessionId,
        view.id,
        requirement,
        view.versionId,
        content,
        from,
      );
      taskId = task.id;
    };
    if (await run(send)) {
      setAskingFor(null);
      setRequirement('');
      if (withBack) onAnswers?.();
      router.push(chatPath(taskId));
    }
  }

  const backFields = (
    <>
      <BackFields ownStyle={!!workspace.kitGroup} team={team} values={back} onChange={setBack} />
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
          {views.some((view) => view.status === 'READY' && view.versions.length > 1) &&
            ' Bấm vào một bản cũ để xem, duyệt hoặc sửa tiếp từ bản đó.'}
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

      {error && !redoFor && <ErrorNote className="mt-4">{error}</ErrorNote>}

      <ul className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {views.map((view) => {
          const generating = view.jobStatus === 'QUEUED' || view.jobStatus === 'RUNNING';
          const failed = view.jobStatus === 'FAILED';
          const label = viewLabel(view, hasLogo);
          const designerOpen = isOpenTask(view.task);
          const canAskDesigner = view.status !== 'APPROVED' && !generating && !designerOpen;
          const backHere = view.type === 'BACK' && asksBack;
          const pending = view.status === 'PENDING';
          const shown = shownVersion(view);
          const imageUrl = shown?.imageUrl ?? view.imageUrl;
          const outdated = shown?.outdated ?? view.outdated;
          const shownNumber = view.versions.length > 1 && shown && view.versions.indexOf(shown) + 1;
          const redoing =
            !locked &&
            redoFor === view.id &&
            view.status === 'READY' &&
            !generating &&
            !designerOpen;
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
              <div className={PLATE}>
                {imageUrl ? (
                  <ZoomableView src={imageUrl} label={label} />
                ) : (
                  !generating && (
                    <p className="px-4 text-center text-sm text-muted-foreground">
                      {backHere ? 'Chọn nội dung bên dưới để tạo mặt sau.' : 'Chưa có ảnh.'}
                    </p>
                  )
                )}
                {generating && (
                  <p role="status" className={cn(PLATE_STATUS, 'motion-safe:animate-pulse')}>
                    Đang tạo ảnh…
                  </p>
                )}
                {designerOpen && (
                  <p role="status" className={PLATE_STATUS}>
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

              {designerOpen && (
                <Link
                  href={chatPath(view.task!.id)}
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'mt-3 self-start',
                  )}
                >
                  <MessagesSquare aria-hidden="true" />
                  Mở tin nhắn
                </Link>
              )}

              {!locked && (
                <ViewVersions
                  label={label}
                  versions={view.versions}
                  shownId={shown?.id ?? null}
                  approvedId={view.status === 'APPROVED' ? view.versionId : null}
                  disabled={busy}
                  onPick={(version) => pick(view, version)}
                />
              )}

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

              {outdated && !locked && !generating && !designerOpen && (
                <div
                  role="status"
                  data-testid={`view-outdated-${view.type}`}
                  className="mt-2 rounded-md border border-status-pending-border bg-status-pending-bg p-3 text-xs leading-relaxed text-status-pending-fg"
                >
                  <p>Mặt trước đã đổi sau khi ảnh này được vẽ, nên ảnh có thể không còn khớp.</p>
                  {view.status === 'READY' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      disabled={busy || noCredits || frontRunning}
                      onClick={() => void run(() => regenerateView(sessionId, view.id))}
                    >
                      Vẽ lại theo mặt trước mới
                    </Button>
                  )}
                </div>
              )}

              {pending && backForm}

              {!locked && !generating && !designerOpen && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {view.status === 'READY' && (
                    <>
                      <Button size="sm" disabled={busy} onClick={() => void submitApprove(view)}>
                        Duyệt
                      </Button>
                      {redoFor !== view.id && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy || noCredits}
                          onClick={() => {
                            setRedoFor(view.id);
                            setError(null);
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

              {redoing && shown && (
                <ViewRedoDialog
                  key={shown.id}
                  type={view.type}
                  label={label}
                  imageUrl={shown.imageUrl}
                  versionNumber={shownNumber || undefined}
                  busy={busy}
                  error={error}
                  onClose={() => {
                    setRedoFor(null);
                    setError(null);
                  }}
                  onSubmit={(note, region) => void submitRedo(view, note, region)}
                />
              )}

              {!locked && askingFor === view.id && canAskDesigner && (
                <form
                  onSubmit={(event) => void submitViewTask(event, view)}
                  className="relative mt-3 rounded-xl border border-border bg-background p-3"
                >
                  <Button
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                    aria-label="Đóng"
                    title="Đóng"
                    className="absolute top-1.5 right-1.5 text-muted-foreground hover:text-foreground max-sm:top-0 max-sm:right-0"
                    onClick={() => setAskingFor(null)}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                  {backHere && (
                    <div className="mb-4 space-y-3 border-b border-border pb-4">
                      <p className="text-sm font-medium text-foreground">Mặt sau in gì?</p>
                      {backFields}
                    </div>
                  )}
                  <p className="mb-3 pr-10 text-sm font-medium text-foreground">
                    {pending ? 'Designer cần làm gì?' : 'Góc này cần sửa gì?'}
                  </p>
                  {imageUrl && (
                    <a
                      href={imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"
                    >
                      <img
                        src={imageUrl}
                        alt={`Ảnh đính kèm ${label}`}
                        className="size-14 rounded-lg bg-surface-stone object-contain"
                      />
                      Đính kèm ảnh {label.toLowerCase()}
                      {shownNumber ? `, bản ${shownNumber}` : ''}
                    </a>
                  )}
                  <MessageComposer
                    label={pending ? 'Designer cần làm gì?' : 'Góc này cần sửa gì?'}
                    placeholder="Nhắn cho designer…"
                    value={requirement}
                    onChange={setRequirement}
                    disabled={busy}
                    sendLabel="Gửi cho designer"
                  />
                </form>
              )}
            </li>
          );
        })}
      </ul>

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
                Hãy duyệt đủ mặt trước{hasBack ? ', mặt sau' : ''} và{' '}
                {closeUpLabel(hasLogo).toLowerCase()} để sang bước số lượng và size.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
