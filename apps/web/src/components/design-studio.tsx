'use client';

import { MessagesSquare } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { AiTextNote } from '@/components/ai-text-note';
import { ConfirmDialog } from '@/components/common';
import { MessageComposer } from '@/components/message-composer';
import { ErrorNote } from '@/components/error-note';
import { KitFilling, ProductViews } from '@/components/product-views';
import { RegionGuide, RegionPicker } from '@/components/region-picker';
import { BackFields } from '@/components/studio/back-fields';
import { Button, buttonVariants } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import {
  type Answers,
  ApiError,
  chatPath,
  chooseMainImage,
  createImage,
  createTask,
  DesignTask,
  editImage,
  redrawText,
  getWorkspace,
  Workspace,
} from '@/lib/api';
import { onSocket, socketOpen } from '@/lib/socket';
import { backFromAnswers, buildBackAnswers, missingBack } from '@/lib/back-answers';
import { KIT_MAKES } from '@/lib/template-labels';
import { cn } from '@/lib/utils';
import { closeUpLabel } from '@/lib/views';
import { type EditRegion, KIT_TURNS } from '@shirt-design/shared';

const MAX_REQUEST_LENGTH = 1000;

const resetTime = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso));

/** A designer task that ended without a result: what happened, and a link to its chat. */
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
        <Link
          href={chatPath(task.id)}
          className="mt-2 inline-block font-medium underline underline-offset-4"
        >
          Xem lại chat với designer
        </Link>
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
  /** The customer chose a designer at the questions: the request form is open at once. */
  startWithDesigner?: boolean;
  /** Told about every workspace the studio loads, so the page knows which steps are open. */
  onWorkspace?: (workspace: Workspace) => void;
  /** The back content was saved, so the page's copy of the answers is old. */
  onAnswers?: () => void;
  /** Opens step 2 once the views are approved. */
  onContinue?: () => void;
}

export function DesignStudio({
  sessionId,
  printed,
  answers,
  hasLogo,
  logoPosition,
  startWithDesigner = false,
  onWorkspace,
  onAnswers,
  onContinue,
}: StudioProps) {
  const router = useRouter();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  /** The box to change on the image being looked at: null before it is drawn, undefined when off. */
  const [region, setRegion] = useState<EditRegion | null>();
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [askingDesigner, setAskingDesigner] = useState(startWithDesigner);
  const [requirement, setRequirement] = useState('');
  const [back, setBack] = useState(() => backFromAnswers(answers));
  const backPanel = useRef<HTMLDetailsElement>(null);
  const [triedTask, setTriedTask] = useState(false);
  // A printed shirt has a print on the front only.
  const backMissing = printed ? [] : missingBack(true, back);
  const [error, setError] = useState<string | null>(null);

  const newestVersion = useRef<string | undefined>(undefined);
  const onWorkspaceRef = useRef(onWorkspace);
  useEffect(() => {
    onWorkspaceRef.current = onWorkspace;
  }, [onWorkspace]);

  const reload = useCallback(async () => {
    try {
      const next = await getWorkspace(sessionId);
      setWorkspace(next);
      onWorkspaceRef.current?.(next);
      // A reconnect must not replace the version the customer is about to send.
      const newest = next.versions.at(-1)?.id;
      const added = newest !== newestVersion.current;
      newestVersion.current = newest;
      // The box belongs to the image it was drawn on.
      if (added) setRegion(undefined);
      setSelectedId((current) =>
        !added && next.versions.some((v) => v.id === current) ? current : (newest ?? null),
      );
    } catch (e) {
      setError((e as ApiError).message);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!socketOpen()) void reload();
    const onSessionEvent = (event: { sessionId: string }) => {
      if (event.sessionId === sessionId) void reload();
    };
    return onSocket({
      connect: () => void reload(),
      'design.image-job': onSessionEvent,
      'design.task': onSessionEvent,
    });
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
      if (failure.code === 'daily-limit') {
        await reload();
        setError(failure.message);
      } else if (failure.status === 409) setError('Ảnh trước đang được tạo. Hãy chờ một chút.');
      else setError(failure.message);
      return false;
    } finally {
      setSending(false);
    }
  }

  async function submitTask(event: FormEvent) {
    event.preventDefault();
    if (sending || !requirement.trim()) return;
    setTriedTask(true);
    if (backMissing.length) {
      if (backPanel.current) {
        backPanel.current.open = true;
        backPanel.current.querySelector<HTMLInputElement>('input:placeholder-shown')?.focus();
      }
      return;
    }
    const content = printed ? undefined : buildBackAnswers(true, back, !!workspace?.kitGroup);
    let taskId = '';
    const send = async () => {
      taskId = (await createTask(sessionId, selectedId, requirement, content)).id;
    };
    if (await run(send)) {
      setAskingDesigner(false);
      setRequirement('');
      onAnswers?.();
      router.push(chatPath(taskId));
    }
  }

  async function submitEdit(event: FormEvent) {
    event.preventDefault();
    if (!selectedId || !editText.trim()) return;
    if (await run(() => editImage(sessionId, selectedId, editText, region ?? undefined))) {
      setEditText('');
      setRegion(undefined);
    }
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
          <Link
            href={chatPath(workspace.task.id)}
            className="mt-8 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4"
          >
            <MessagesSquare aria-hidden="true" className="size-4" />
            Xem lại chat với designer
          </Link>
        )}
      </>
    );
  }

  // The chat itself is on the messages page; here the design only says who has it.
  if (workspace.status === 'DESIGNER' && workspace.task) {
    const { task } = workspace;
    const image = workspace.versions.find((version) => version.id === selectedId)?.imageUrl;
    return (
      <section
        aria-label="Làm việc với designer"
        className="mt-8 flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-6"
        data-testid="task-panel"
      >
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
          <img
            src={image}
            alt="Ảnh áo đã gửi designer"
            className="size-32 shrink-0 rounded-sm bg-surface-stone object-contain"
          />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-medium text-foreground">
            {task.status === 'ASSIGNED'
              ? `${task.designerName || 'Designer'} đang làm mẫu này`
              : 'Đang tìm designer cho mẫu này'}
          </h2>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{task.requirement}</p>
        </div>
        <Link href={chatPath(task.id)} className={cn(buttonVariants(), 'self-start sm:self-auto')}>
          <MessagesSquare aria-hidden="true" />
          Mở tin nhắn
        </Link>
      </section>
    );
  }

  const { versions, latestJob, usage } = workspace;
  const selected = versions.find((version) => version.id === selectedId);
  const generating = latestJob?.status === 'QUEUED' || latestJob?.status === 'RUNNING';
  const failed = latestJob?.status === 'FAILED';
  const outOfCredits = usage.remaining === 0;
  const canWork = workspace.status === 'ANSWERED';
  // A kit's first press makes all its pictures, so it needs a turn for each.
  const { kitGroup, galleryPrint } = workspace;
  const needed = kitGroup ? KIT_TURNS[kitGroup] : 1;
  const tooFew = usage.remaining < needed;
  const backKnown = !!kitGroup && !!answers.back_print;
  if (kitGroup === 'custom' && generating && !versions.length) {
    return <KitFilling hasLogo={hasLogo} />;
  }
  const chatMode = canWork && askingDesigner;
  const backSummary =
    [
      back.choice !== 'number' && back.choice !== 'none' && back.name,
      back.choice !== 'name' && back.choice !== 'none' && back.number && 'Số ' + back.number,
    ]
      .filter(Boolean)
      .join(' · ') || 'Để trống';
  const drawsText = workspace.printedTexts.front.length > 0;
  const picking =
    region !== undefined && canWork && !askingDesigner && !galleryPrint && !generating;

  return (
    <section aria-label="Ảnh thiết kế" className="mt-8">
      <div className="grid gap-6 md:grid-cols-12 md:items-start lg:gap-8">
        <div
          className={cn(
            'md:col-span-7',
            chatMode && (!selected || !canWork ? 'hidden' : 'max-md:order-last md:col-span-5'),
          )}
        >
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
            {selected && picking && (
              <RegionPicker
                key={selected.id}
                src={selected.imageUrl}
                region={region}
                onChange={setRegion}
              />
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

          {selected && (drawsText || printed) && canWork && !askingDesigner && (
            <AiTextNote className="mt-3">
              {drawsText && (
                <>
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
                </>
              )}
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
                        disabled={sending}
                        onClick={() => {
                          if (!active) setRegion(undefined);
                          setSelectedId(version.id);
                        }}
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

        <div
          className={cn(
            'min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6',
            chatMode
              ? selected && canWork
                ? 'md:col-span-7'
                : 'mx-auto w-full max-w-2xl md:col-span-12'
              : 'md:col-span-5',
          )}
        >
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

          {canWork && !versions.length && !generating && !askingDesigner && (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-muted-foreground">
                {kitGroup
                  ? KIT_MAKES[kitGroup]
                  : 'Hệ thống sẽ dựng mặt trước của áo từ câu trả lời của bạn.'}
              </p>
              <Button
                size="lg"
                className="w-full sm:w-auto"
                disabled={sending || tooFew}
                onClick={() => void run(() => createImage(sessionId))}
              >
                {failed ? 'Tạo lại ảnh' : kitGroup ? 'Thiết kế với AI' : 'Tạo ảnh đầu tiên'}
              </Button>
              {tooFew && !outOfCredits && (
                <p role="status" className="text-sm font-medium" data-testid="too-few-turns">
                  Mẫu này cần {needed} lượt AI, hôm nay bạn còn {usage.remaining}. Lượt mới có lúc{' '}
                  {resetTime(usage.resetsAt)}.
                </p>
              )}
              <div className="border-t border-border pt-4">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Không muốn dùng AI? Designer có thể làm mẫu cho bạn từ các câu trả lời.
                </p>
                <Button
                  size="lg"
                  variant="outline"
                  className="mt-2.5 w-full sm:w-auto"
                  disabled={sending}
                  onClick={() => setAskingDesigner(true)}
                >
                  Cần designer hỗ trợ
                </Button>
              </div>
            </div>
          )}

          {canWork && versions.length > 0 && !askingDesigner && galleryPrint && (
            <div>
              <h2 className="text-base font-medium text-foreground">Ảnh chưa đúng?</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                AI chỉ đổi màu áo và giữ nguyên hình in của mẫu. Bạn có thể tạo lại ảnh (1 lượt),
                hoặc nhờ designer nếu muốn sửa hình in.
              </p>
              <div className="mt-3.5 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={sending || generating || outOfCredits}
                  onClick={() => void run(() => createImage(sessionId))}
                  data-testid="remake-image"
                >
                  Tạo lại ảnh
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  disabled={generating}
                  onClick={() => setAskingDesigner(true)}
                >
                  Cần designer hỗ trợ
                </Button>
              </div>
            </div>
          )}

          {canWork && versions.length > 0 && !askingDesigner && !galleryPrint && (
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
              {region === undefined ? (
                <div className="mt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={sending || generating}
                    onClick={() => setRegion(null)}
                    data-testid="region-start"
                  >
                    Khoanh vùng cần sửa
                  </Button>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Không bắt buộc. Dùng khi bạn chỉ muốn sửa một chỗ trên áo.
                  </p>
                </div>
              ) : (
                <RegionGuide
                  region={region}
                  disabled={sending || generating}
                  clearLabel="Bỏ khoanh vùng"
                  onClear={() => setRegion(undefined)}
                />
              )}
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
              <div className="flex items-center gap-3 border-b border-border pb-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-subtle text-foreground">
                  <MessagesSquare aria-hidden="true" className="size-5" />
                </span>
                <div className="flex-1">
                  <h2 className="font-semibold">Chat với designer</h2>
                  <p className="text-xs text-muted-foreground">Hỗ trợ miễn phí</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={sending}
                  onClick={() => setAskingDesigner(false)}
                >
                  Quay lại
                </Button>
              </div>
              <div className="flex min-h-44 flex-col gap-3 py-5">
                <p className="max-w-[90%] self-start rounded-lg rounded-bl-sm bg-surface-subtle px-4 py-3 text-sm leading-relaxed">
                  Bạn muốn thiết kế áo như thế nào? Hãy nhắn ý tưởng hoặc những chi tiết bạn muốn
                  sửa.
                </p>
                <p className="px-1 text-xs leading-relaxed text-muted-foreground">
                  Tin đầu tiên sẽ gửi kèm {selected ? 'ảnh đang xem' : 'mẫu đã chọn (nếu có)'} và
                  câu trả lời của bạn. Chỉnh sửa bằng AI sẽ tạm dừng trong lúc chờ.
                </p>
              </div>
              {selected && (
                <a
                  href={selected.imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mb-4 flex w-fit items-center gap-3 text-sm font-medium text-foreground"
                >
                  <img
                    src={selected.imageUrl}
                    className="size-20 rounded-lg bg-surface-stone object-contain"
                    alt="Ảnh phiên bản đính kèm"
                  />
                  Đính kèm phiên bản {versions.indexOf(selected) + 1}
                </a>
              )}
              {!printed && (
                <details
                  ref={backPanel}
                  className="mb-4 rounded-lg border border-border px-3 py-2.5"
                  data-testid="task-back"
                >
                  <summary className="cursor-pointer text-sm font-medium">
                    Mặt sau áo{' '}
                    <span className="ml-1 break-words font-normal text-muted-foreground">
                      {backMissing.length ? 'Chọn nội dung in' : backSummary}
                    </span>
                  </summary>
                  <div className="mt-3 space-y-3">
                    <BackFields
                      ownStyle={!!workspace.kitGroup}
                      team
                      values={back}
                      onChange={setBack}
                    />
                  </div>
                </details>
              )}
              {triedTask && backMissing.length > 0 && (
                <p role="alert" className="mb-3 text-xs font-medium text-destructive">
                  Còn thiếu: {backMissing.join(', ')}.
                </p>
              )}
              <MessageComposer
                label="Bạn cần designer giúp gì?"
                placeholder="Nhắn cho designer…"
                value={requirement}
                onChange={setRequirement}
                disabled={sending}
                sendLabel="Gửi cho designer"
              />
            </form>
          )}

          {canWork && versions.length > 0 && !generating && !askingDesigner && (
            <div className="mt-6 border-t border-border pt-5">
              <Button
                size="lg"
                className="w-full"
                onClick={() => setConfirming(true)}
                disabled={sending || !selected}
                data-testid="choose-design"
              >
                Tôi chọn mẫu này
              </Button>
              {confirming && selected && (
                <ConfirmDialog
                  title="Chọn mẫu này?"
                  confirmLabel="Chọn mẫu này"
                  busy={sending}
                  onCancel={() => setConfirming(false)}
                  onConfirm={() =>
                    void run(() => chooseMainImage(sessionId, selected.id)).then(() =>
                      setConfirming(false),
                    )
                  }
                >
                  Sau khi chọn, bạn sẽ không thể {galleryPrint ? 'tạo lại ảnh' : 'sửa mẫu'} này bằng
                  AI. Hệ thống sẽ dùng {backKnown ? 2 : 1} lượt để tạo {backKnown && 'mặt sau và '}
                  {closeUpLabel(hasLogo).toLowerCase()}.
                  {!backKnown && !printed && ' Sau đó bạn chọn nội dung tên, số để tạo mặt sau.'}
                </ConfirmDialog>
              )}
            </div>
          )}

          {canWork && !askingDesigner && (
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
