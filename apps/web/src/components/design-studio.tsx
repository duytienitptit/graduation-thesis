'use client';

import { ChevronDown } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { AiTextNote } from '@/components/ai-text-note';
import { ErrorNote } from '@/components/error-note';
import { ProductViews } from '@/components/product-views';
import { BackFields } from '@/components/studio/back-fields';
import { TaskChatPanel } from '@/components/task-chat';
import { TaskWaiting } from '@/components/task-waiting';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import {
  type Answers,
  ApiError,
  apiUrl,
  chooseMainImage,
  createImage,
  createTask,
  DesignTask,
  editImage,
  redrawText,
  getWorkspace,
  Workspace,
} from '@/lib/api';
import { backFromAnswers, buildBackAnswers, missingBack } from '@/lib/back-answers';
import { cn } from '@/lib/utils';
import { closeUpLabel } from '@/lib/views';

const MAX_REQUEST_LENGTH = 1000;

const resetTime = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso));

/** A designer task that ended without a result: what happened, and the chat to look back at. */
function EndedTask({ task }: { task: DesignTask }) {
  return (
    <div
      className="mb-5 rounded-md border border-status-danger-border bg-status-danger-bg p-4 text-sm text-foreground"
      data-testid="task-ended"
    >
      <p role="status" className="leading-relaxed">
        {task.status === 'CLOSED'
          ? `Designer đã đóng yêu cầu với lý do: "${task.closeReason}".`
          : 'Bạn đã hủy yêu cầu designer.'}{' '}
        Bạn có thể sửa tiếp bằng AI hoặc nhờ designer lần nữa.
      </p>
      {task.status === 'CLOSED' && (
        <details className="group mt-3 border-t border-status-danger-border pt-3">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span>Xem lại chat với designer</span>
            <ChevronDown
              aria-hidden="true"
              className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
            />
          </summary>
          <TaskChatPanel taskId={task.id} />
        </details>
      )}
    </div>
  );
}

interface StudioProps {
  sessionId: string;
  /** A printed shirt: the edit hint talks about the print, not a logo or collar. */
  printed: boolean;
  answers: Answers;
  hasLogo: boolean;
  logoPosition?: string;
  /** Told about every workspace the studio loads, so the page knows which steps are open. */
  onWorkspace?: (workspace: Workspace) => void;
  /** The back content was saved, so the page's copy of the answers is old. */
  onAnswers?: () => void;
  /** Opens step 2 once the 3 views are approved. */
  onContinue?: () => void;
}

export function DesignStudio({
  sessionId,
  printed,
  answers,
  hasLogo,
  logoPosition,
  onWorkspace,
  onAnswers,
  onContinue,
}: StudioProps) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [askingDesigner, setAskingDesigner] = useState(false);
  const [requirement, setRequirement] = useState('');
  const [back, setBack] = useState(() => backFromAnswers(answers));
  const [triedTask, setTriedTask] = useState(false);
  const backMissing = missingBack(!printed, back);
  const [error, setError] = useState<string | null>(null);

  const onWorkspaceRef = useRef(onWorkspace);
  useEffect(() => {
    onWorkspaceRef.current = onWorkspace;
  }, [onWorkspace]);

  const reload = useCallback(async () => {
    try {
      const next = await getWorkspace(sessionId);
      setWorkspace(next);
      onWorkspaceRef.current?.(next);
      // A finished job moves the view to the newest image.
      setSelectedId((current) => {
        const known = next.versions.some((version) => version.id === current);
        const justFinished = next.latestJob?.status === 'DONE';
        return known && !justFinished ? current : (next.versions.at(-1)?.id ?? null);
      });
    } catch (e) {
      setError((e as ApiError).message);
    }
  }, [sessionId]);

  useEffect(() => {
    void reload();
    const socket = io(apiUrl, { withCredentials: true });
    socket.on('connect', () => void reload());
    const onSessionEvent = (event: { sessionId: string }) => {
      if (event.sessionId === sessionId) void reload();
    };
    socket.on('design.image-job', onSessionEvent);
    socket.on('design.task', onSessionEvent);
    return () => {
      socket.disconnect();
    };
  }, [reload, sessionId]);

  async function run(action: () => Promise<unknown>) {
    setSending(true);
    setError(null);
    try {
      await action();
      await reload();
      return true;
    } catch (e) {
      const failure = e as ApiError;
      if (failure.code === 'daily-limit') await reload();
      else if (failure.status === 409) setError('Ảnh trước đang được tạo. Hãy chờ một chút.');
      else setError(failure.message);
      return false;
    } finally {
      setSending(false);
    }
  }

  async function submitTask(event: FormEvent) {
    event.preventDefault();
    if (!selectedId || !requirement.trim()) return;
    setTriedTask(true);
    if (backMissing.length) return;
    const content = buildBackAnswers(!printed, back);
    if (await run(() => createTask(sessionId, selectedId, requirement, content))) {
      setAskingDesigner(false);
      setRequirement('');
      onAnswers?.();
    }
  }

  async function submitEdit(event: FormEvent) {
    event.preventDefault();
    if (!selectedId || !editText.trim()) return;
    if (await run(() => editImage(sessionId, selectedId, editText))) setEditText('');
  }

  if (!workspace) {
    return <p className="mt-8 text-sm text-muted-foreground">{error ?? 'Đang tải…'}</p>;
  }

  if (workspace.status === 'VIEWS' || workspace.status === 'LOCKED') {
    return (
      <>
        <ProductViews
          sessionId={sessionId}
          workspace={workspace}
          team={!printed}
          answers={answers}
          hasLogo={hasLogo}
          logoPosition={logoPosition}
          reload={reload}
          onAnswers={onAnswers}
          onContinue={onContinue}
        />
        {workspace.task?.status === 'DONE' && (
          <details className="group mt-10 rounded-md border border-border bg-surface-subtle p-4 sm:p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <span>Xem lại chat với designer</span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
              />
            </summary>
            <div className="mt-4 border-t border-border pt-4">
              <TaskChatPanel taskId={workspace.task.id} />
            </div>
          </details>
        )}
      </>
    );
  }

  if (workspace.status === 'DESIGNER' && workspace.task?.status === 'ASSIGNED') {
    return (
      <section aria-label="Làm việc với designer" className="mt-8" data-testid="task-panel">
        <h2 className="text-2xl font-medium tracking-tight text-foreground">Đã có designer nhận</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {workspace.task.designerName} đã nhận yêu cầu của bạn. Hai bên trao đổi ở đây. Khi ưng một
          mẫu, bạn bấm &quot;Đồng ý mẫu này&quot;.
        </p>
        <TaskChatPanel taskId={workspace.task.id} withBrief />
      </section>
    );
  }

  const { versions, latestJob, usage } = workspace;
  const selected = versions.find((version) => version.id === selectedId);
  const generating = latestJob?.status === 'QUEUED' || latestJob?.status === 'RUNNING';
  const failed = latestJob?.status === 'FAILED';
  const outOfCredits = usage.remaining === 0;
  const canWork = workspace.status === 'ANSWERED';
  // The answers put words on the front, and the AI drew them.
  const drawsText = workspace.printedTexts.front.length > 0;

  return (
    <section aria-label="Ảnh thiết kế" className="mt-8">
      <div className="grid gap-6 md:grid-cols-12 md:items-start lg:gap-8">
        <div className="md:col-span-7">
          <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-sm bg-surface-stone">
            {selected ? (
              // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
              <img
                src={selected.imageUrl}
                alt="Ảnh áo đang xem"
                className="size-full object-contain"
              />
            ) : (
              !generating && (
                <p className="px-6 text-center text-sm text-muted-foreground">Chưa có ảnh nào.</p>
              )
            )}
            {generating && (
              <p
                role="status"
                className="absolute inset-x-3 bottom-3 rounded-sm bg-foreground px-4 py-3 text-center text-sm font-medium text-background motion-safe:animate-pulse"
              >
                Đang tạo ảnh, thường mất khoảng 10 giây…
              </p>
            )}
          </div>

          {selected && drawsText && canWork && (
            <AiTextNote className="mt-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={sending || generating || outOfCredits}
                onClick={() => void run(() => redrawText(sessionId, selected.id))}
                data-testid="redraw-text"
              >
                Vẽ lại chữ
              </Button>
              <span className="ml-2 tabular-nums">Dùng 1 lượt</span>
            </AiTextNote>
          )}

          {versions.length > 1 && (
            <div className="mt-5">
              <h2 className="text-sm font-medium text-foreground">Các phiên bản</h2>
              <ol className="mt-2.5 flex gap-2.5 overflow-x-auto pb-2">
                {versions.map((version, index) => {
                  const active = version.id === selectedId;
                  return (
                    <li key={version.id} className="w-24 shrink-0">
                      <button
                        type="button"
                        aria-current={active}
                        aria-label={`Xem phiên bản ${index + 1}`}
                        onClick={() => setSelectedId(version.id)}
                        className={cn(
                          'block size-24 overflow-hidden rounded-sm border bg-surface-stone p-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                          active
                            ? 'border-foreground ring-1 ring-foreground'
                            : 'border-border hover:border-foreground',
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- expiring storage link */}
                        <img src={version.imageUrl} alt="" className="size-full object-contain" />
                      </button>
                      <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                        {version.editRequest ?? 'Bản đầu tiên'}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-card p-5 sm:p-6 md:col-span-5">
          {workspace.status === 'DESIGNER' && workspace.task && (
            <TaskWaiting task={workspace.task} onChange={reload} />
          )}
          {canWork &&
            (workspace.task?.status === 'CLOSED' || workspace.task?.status === 'CANCELLED') && (
              <EndedTask task={workspace.task} />
            )}

          {failed && workspace.status !== 'DESIGNER' && (
            <ErrorNote className="mb-4">
              {latestJob?.connectionFailed
                ? 'Kết nối tới dịch vụ tạo ảnh bị gián đoạn. Mẫu và các lựa chọn của bạn đã được lưu. Bạn có thể thử lại ngay tại đây.'
                : 'Dịch vụ chưa tạo được ảnh. Bạn có thể thử lại.'}{' '}
              Lượt này không bị tính.
            </ErrorNote>
          )}
          {error && <ErrorNote className="mb-4">{error}</ErrorNote>}

          {canWork && !versions.length && !generating && (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Hệ thống sẽ dựng mặt trước của áo từ câu trả lời của bạn.
              </p>
              <Button
                size="lg"
                className="w-full sm:w-auto"
                disabled={sending || outOfCredits}
                onClick={() => void run(() => createImage(sessionId))}
              >
                {failed ? 'Tạo lại ảnh' : 'Tạo ảnh đầu tiên'}
              </Button>
            </div>
          )}

          {canWork && versions.length > 0 && !askingDesigner && (
            <form onSubmit={submitEdit}>
              <label htmlFor="edit-request" className="block text-base font-medium text-foreground">
                Bạn muốn sửa gì ở ảnh này?
              </label>
              <Textarea
                id="edit-request"
                rows={4}
                maxLength={MAX_REQUEST_LENGTH}
                value={editText}
                disabled={generating}
                onChange={(event) => setEditText(event.target.value)}
                placeholder={
                  printed
                    ? 'Ví dụ: làm hình to hơn, đổi chữ sang màu trắng'
                    : 'Ví dụ: làm logo to hơn, đổi cổ áo sang cổ tròn'
                }
                className="mt-2.5"
              />
              <div className="mt-3.5 flex flex-wrap gap-2">
                <Button
                  type="submit"
                  size="lg"
                  variant="outline"
                  disabled={sending || generating || outOfCredits || !editText.trim()}
                >
                  Sửa bằng AI
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={generating}
                  onClick={() => {
                    setRequirement(editText);
                    setAskingDesigner(true);
                  }}
                >
                  Cần designer hỗ trợ
                </Button>
              </div>
            </form>
          )}

          {canWork && askingDesigner && (
            <form onSubmit={submitTask}>
              <label
                htmlFor="task-requirement"
                className="block text-base font-medium text-foreground"
              >
                Bạn cần designer giúp gì?
              </label>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Miễn phí. Designer sẽ nhận ảnh đang xem và câu trả lời của bạn. Trong lúc chờ, bạn
                không sửa bằng AI được.
              </p>
              <Textarea
                id="task-requirement"
                rows={4}
                maxLength={2000}
                value={requirement}
                onChange={(event) => setRequirement(event.target.value)}
                className="mt-3"
              />
              <div className="mt-4 space-y-3 border-t border-border pt-4" data-testid="task-back">
                <div>
                  <p className="text-base font-medium text-foreground">Mặt sau in gì?</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Designer làm luôn mặt sau cho bạn.
                  </p>
                </div>
                <BackFields team={!printed} values={back} onChange={setBack} />
                {triedTask && backMissing.length > 0 && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    Còn thiếu: {backMissing.join(', ')}.
                  </p>
                )}
              </div>
              <div className="mt-3.5 flex flex-wrap gap-2">
                <Button type="submit" size="lg" disabled={sending || !requirement.trim()}>
                  Gửi cho designer
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  onClick={() => setAskingDesigner(false)}
                >
                  Quay lại
                </Button>
              </div>
            </form>
          )}

          {canWork && versions.length > 0 && !generating && !askingDesigner && (
            <div className="mt-6 border-t border-border pt-5">
              {confirming ? (
                <div className="rounded-md bg-surface-subtle p-4">
                  <p className="text-sm leading-relaxed text-foreground">
                    Sau khi chọn, mẫu này không sửa bằng AI được nữa. Hệ thống sẽ tạo{' '}
                    {closeUpLabel(hasLogo).toLowerCase()}, dùng 1 lượt. Sau đó bạn chọn nội dung{' '}
                    {printed ? 'in' : 'tên, số'} để tạo mặt sau.
                  </p>
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <Button
                      size="lg"
                      disabled={sending || !selected}
                      onClick={() =>
                        void run(() => chooseMainImage(sessionId, selected!.id)).then(() =>
                          setConfirming(false),
                        )
                      }
                    >
                      Chọn mẫu này
                    </Button>
                    <Button size="lg" variant="outline" onClick={() => setConfirming(false)}>
                      Xem lại
                    </Button>
                  </div>
                </div>
              ) : (
                // The step's main action, so the one filled button in the panel.
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => setConfirming(true)}
                  data-testid="choose-design"
                >
                  Tôi chọn mẫu này
                </Button>
              )}
            </div>
          )}

          {canWork && (
            <p className="mt-5 text-xs text-muted-foreground tabular-nums" data-testid="usage">
              {outOfCredits
                ? `Bạn đã dùng hết ${usage.limit} lượt hôm nay. Lượt mới có lúc ${resetTime(usage.resetsAt)}. Bạn vẫn có thể nhờ designer.`
                : `Còn ${usage.remaining} trong ${usage.limit} lượt hôm nay.`}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
