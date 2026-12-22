'use client';

import { ConfirmDialog } from '@/components/common';

import { FormEvent, useRef, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { ApiError, closeTask, finishTask, sendFinal, TaskDetail, uploadChatImage } from '@/lib/api';

const FAILURES: Record<string, string> = {
  'not-agreed': 'Khách chưa đồng ý mẫu nào, hoặc bạn vừa gửi mẫu mới.',
  'back-required': 'Hãy mô tả mặt sau hoặc gửi ảnh mặt sau.',
  'not-ready': 'Cần khách đồng ý mẫu và bạn đã gửi bản cuối.',
};

const failureText = (e: unknown) => {
  const failure = e as ApiError;
  return (failure.code && FAILURES[failure.code]) ?? failure.message;
};

interface ImagePickProps {
  label: string;
  testId: string;
  file: File | null;
  onPick: (file: File | null) => void;
}

/** The browser's own file box speaks the browser's language, so it stays hidden. */
function ImagePick({ label, testId, file, onPick }: ImagePickProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="mt-4">
      <p className="font-medium">{label}</p>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        aria-label={label}
        data-testid={testId}
        className="hidden"
        onChange={(event) => onPick(event.target.files?.[0] ?? null)}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={() => input.current?.click()}>
          Chọn ảnh
        </Button>
        <span className="min-w-0 truncate text-sm text-muted-foreground">
          {file?.name ?? 'Chưa chọn ảnh (PNG hoặc JPG)'}
        </span>
      </div>
    </div>
  );
}

/** The designer's last steps: the final with back content, then "Done". */
export function TaskFinish({ task, reload }: { task: TaskDetail; reload: () => Promise<void> }) {
  const [main, setMain] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [description, setDescription] = useState('');
  const [formKey, setFormKey] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [closeReason, setCloseReason] = useState('');
  const [closing, setClosing] = useState(false);

  // The customer approves a view task's image in the chat, or at the views step after "Done",
  // so it needs no "Agree" or back.
  const viewTask = !!task.targetView;
  const agreed = viewTask || !!task.agreedVersionId;
  const hasFinal = !!task.finalVersionId;
  // A printed shirt has a print on the front only.
  const asksBack = !viewTask && task.product.shirtType !== 'PRINTED';
  const backMissing = asksBack && !back && !description.trim();

  async function close() {
    setBusy(true);
    setError(null);
    try {
      await closeTask(task.id, closeReason);
      await reload();
    } catch (e) {
      setError(failureText(e));
      setClosing(false);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!main || backMissing) return;

    setBusy(true);
    setError(null);
    try {
      const fileId = await uploadChatImage(main, 'FINAL_DESIGN');
      const backFileId = back ? await uploadChatImage(back, 'FINAL_DESIGN') : undefined;
      await sendFinal(task.id, {
        fileId,
        backFileId,
        backDescription: description.trim() || undefined,
      });
      setMain(null);
      setBack(null);
      setDescription('');
      setFormKey((key) => key + 1);
      await reload();
    } catch (e) {
      setError(failureText(e));
    } finally {
      setBusy(false);
    }
  }

  async function done() {
    setBusy(true);
    setError(null);
    try {
      await finishTask(task.id);
      await reload();
    } catch (e) {
      setError(failureText(e));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  const handover = (
    <>
      {agreed && (
        <form key={formKey} onSubmit={submit} className="mt-3 max-w-lg">
          {hasFinal && (
            <p role="status" className="mb-3 text-sm font-medium text-foreground">
              Đã gửi bản cuối. Gửi lại nếu cần thay, bản mới nhất có hiệu lực.
            </p>
          )}
          <ImagePick
            label={viewTask ? `Ảnh ${task.targetView!.label}` : 'Ảnh chính (mặt trước)'}
            testId="final-image"
            file={main}
            onPick={setMain}
          />
          {asksBack && (
            <>
              <label htmlFor="back-description" className="mt-4 block text-sm font-medium">
                Mô tả mặt sau
              </label>
              <p className="text-sm text-muted-foreground">
                Cần mô tả hoặc ảnh mặt sau để AI tạo góc này.
              </p>
              <Textarea
                id="back-description"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="mt-2"
              />
              <ImagePick
                label="Ảnh mặt sau"
                testId="final-back-image"
                file={back}
                onPick={setBack}
              />
            </>
          )}
          <Button
            type="submit"
            size="lg"
            variant={hasFinal ? 'outline' : 'default'}
            className="mt-4"
            disabled={busy || !main || backMissing}
          >
            {hasFinal ? 'Gửi lại bản cuối' : 'Gửi bản cuối'}
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-border pt-5">
        <>
          <Button size="lg" disabled={!agreed || !hasFinal} onClick={() => setConfirming(true)}>
            Hoàn thành
          </Button>
          {(!agreed || !hasFinal) && (
            <p className="mt-2 text-sm text-muted-foreground">
              {viewTask
                ? 'Cần gửi ảnh góc trước.'
                : 'Cần khách đồng ý một mẫu và bạn đã gửi bản cuối.'}
            </p>
          )}
        </>

        {confirming && (
          <ConfirmDialog
            title="Hoàn thành yêu cầu?"
            confirmLabel="Xác nhận hoàn thành"
            busy={busy}
            onCancel={() => setConfirming(false)}
            onConfirm={done}
          >
            {viewTask
              ? 'Sau khi hoàn thành, chat sẽ đóng và ảnh sẽ được gửi cho khách duyệt.'
              : 'Sau khi hoàn thành, chat sẽ đóng và hệ thống tạo các góc còn lại từ bản cuối.'}
          </ConfirmDialog>
        )}
      </div>
    </>
  );

  return (
    <section aria-label="Hoàn thành task">
      <h2 className="font-semibold">{viewTask ? `Ảnh ${task.targetView!.label}` : 'Bản cuối'}</h2>

      {!agreed && (
        <p className="mt-2 text-sm text-muted-foreground" data-testid="final-hint">
          Bản cuối gửi được sau khi khách đồng ý một mẫu.
        </p>
      )}

      {error && <ErrorNote>{error}</ErrorNote>}

      {viewTask ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            Gửi ảnh mẫu trong chat. Khi khách bấm “Duyệt ảnh này”, yêu cầu tự hoàn thành.
          </p>
          <details
            className="mt-6 border-t border-border pt-4"
            data-testid="finish-without-approval"
          >
            <summary className="cursor-pointer text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              Khách chưa bấm duyệt? Gửi bản cuối và hoàn thành
            </summary>
            {handover}
          </details>
        </>
      ) : (
        handover
      )}

      <details className="mt-6 border-t border-border pt-4" data-testid="close-task">
        <summary className="cursor-pointer text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          Khách không phản hồi? Đóng task
        </summary>
        <label htmlFor="close-reason" className="mt-3 block text-sm font-medium">
          Lý do đóng
        </label>
        <p className="text-sm text-muted-foreground">Khách và quản lí sẽ thấy lý do này.</p>
        <Textarea
          id="close-reason"
          rows={2}
          maxLength={1000}
          value={closeReason}
          onChange={(event) => setCloseReason(event.target.value)}
          className="mt-2 max-w-lg"
        />
        <Button
          variant="outline"
          className="mt-3"
          disabled={!closeReason.trim()}
          onClick={() => setClosing(true)}
        >
          Đóng task
        </Button>

        {closing && (
          <ConfirmDialog
            title="Đóng task?"
            confirmLabel="Xác nhận đóng task"
            busy={busy}
            destructive
            onCancel={() => setClosing(false)}
            onConfirm={close}
          >
            Khách và quản lý sẽ thấy lý do bạn đã nhập.
            <span className="mt-3 block max-h-40 overflow-y-auto whitespace-pre-wrap break-words">
              {closeReason}
            </span>
          </ConfirmDialog>
        )}
      </details>
    </section>
  );
}
