'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AuthForm } from '@/components/auth-form';
import { Modal } from '@/components/common';
import {
  type ApiError,
  createImage,
  createTask,
  dailyLimitMessage,
  getAiUsage,
  saveAnswers,
  startDraft,
  submitAnswers,
  uploadImage,
  type DesignSession,
  type DesignTemplate,
  type Product,
  type User,
} from '@/lib/api';
import { KIT_TURNS } from '@shirt-design/shared';
import { homeFor, useApp } from '@/lib/app-context';
import { savedBackAnswers } from '@/lib/back-answers';
import {
  buildAnswers,
  clearLocalDraft,
  effectiveTemplate,
  isTeam,
  missingItems,
  saveLocalDraft,
  type StudioFile,
  type StudioValues,
} from '@/lib/studio-answers';

/** What the customer pressed: save the draft, let the AI make the images, or ask a designer. */
export type SetupGoal = 'save' | 'generate' | 'designer';

/**
 * AI turns the first press uses, as the API counts them. A gallery print in its own colour has its
 * front already, but its close-up still takes a turn.
 */
export function turnsNeeded(template: DesignTemplate | undefined) {
  return template?.kitGroup ? KIT_TURNS[template.kitGroup] : 1;
}

/**
 * Turns the choices of the kit page or of step 1 into a design: uploads, the draft, its answers,
 * then the first images. A visitor logs in first, in a dialog, and keeps what they chose.
 */
export function useSendDesign({
  values,
  setValues,
  templates,
  session,
  loadProduct,
  resumeAfterLogin = false,
  designerMessage,
  onReady,
}: {
  values: StudioValues | null;
  setValues: (values: StudioValues) => void;
  templates: DesignTemplate[];
  /** The saved draft being edited, if any. */
  session?: DesignSession;
  loadProduct: () => Promise<Product | undefined>;
  /** Goes on with the press after logging in; otherwise the customer presses again. */
  resumeAfterLogin?: boolean;
  /** A conversation opened directly from the kit page. */
  designerMessage?: string;
  /** Called with the session id once the draft is saved or its answers are sent. */
  /** `taskId` when the designer request went out with the design. */
  onReady: (sessionId: string, goal: SetupGoal, taskId?: string) => void;
}) {
  const router = useRouter();
  const { user, setUser, notify } = useApp();
  const [busy, setBusy] = useState<'' | SetupGoal>('');
  const [error, setError] = useState('');
  const [askLogin, setAskLogin] = useState<SetupGoal | null>(null);
  const [triedSend, setTriedSend] = useState(false);

  const missing = values
    ? missingItems(
        values,
        templates.find((t) => t.id === values.templateId),
      )
    : [];

  /** Uploads picked files once, then keeps their ids in the values. */
  async function uploads(current: StudioValues) {
    const up = async (file?: StudioFile) =>
      file?.file && !file.id ? { ...file, id: (await uploadImage(file.file)).fileId } : file;
    const team = isTeam(current.service);
    const next = {
      ...current,
      art: !team && current.way === 'own' ? await up(current.art) : current.art,
      logoFile: team && current.logo === 'upload' ? await up(current.logoFile) : current.logoFile,
    };
    setValues(next);
    return next;
  }

  /** The saved session for these values: the open draft when its shirt and colour still fit, else a new one. */
  async function draftFor(current: StudioValues, product: Product) {
    const templateId = effectiveTemplate(current);
    const fromDesign = isTeam(current.service);
    const colourId =
      current.colourId ||
      templates.find((t) => t.id === templateId)?.colour ||
      product.colours[0].id;
    const spec = session?.specSnapshot;
    const fits =
      spec &&
      session.status === 'ANSWERING' &&
      spec.product.shirtType === current.service &&
      (fromDesign
        ? !!spec.colourFromDesign
        : !spec.colourFromDesign && spec.colour.id === colourId);
    if (session && fits) return session;
    return startDraft({
      productId: product.id,
      colourId: fromDesign ? undefined : colourId,
      templateId: templateId || undefined,
    });
  }

  async function send(goal: SetupGoal, account: User | null = user) {
    const sending = goal !== 'save';
    if (!values || busy) return;
    const directChat = goal === 'designer' && designerMessage !== undefined;
    if (directChat && !designerMessage.trim()) return;
    if (
      directChat &&
      values.logo === 'upload' &&
      !values.logoFile &&
      templates[0]?.kitGroup !== 'national'
    ) {
      setError('Bạn đã chọn tải logo. Quay lại để thêm tệp hoặc bỏ chọn logo.');
      return;
    }
    if (sending && !directChat && missing.length) {
      setTriedSend(true);
      return;
    }
    if (!account) {
      saveLocalDraft(values);
      if (sending) setAskLogin(goal);
      else notify('Đã lưu nháp trên trình duyệt này. Đăng nhập để lưu vào tài khoản.');
      return;
    }
    if (account.role !== 'CUSTOMER') return;
    setBusy(goal);
    setError('');
    try {
      const product = await loadProduct();
      if (!product) {
        setError('Dòng áo này hiện chưa mở bán.');
        return;
      }
      const picked = templates.find((t) => t.id === effectiveTemplate(values));
      const needed = goal === 'generate' ? turnsNeeded(picked) : 0;
      if (needed) {
        // Asked first, so too few turns never leave an empty design behind.
        const { remaining } = await getAiUsage();
        if (remaining < needed) {
          setError(dailyLimitMessage(needed, remaining));
          return;
        }
      }
      const current = await uploads(values);
      const draft = await draftFor(current, product);
      const chosen = templates.find((t) => t.id === effectiveTemplate(current));
      const fromKit = isTeam(current.service);
      await saveAnswers(draft.id, {
        ...buildAnswers(current, chosen, {
          art: current.art?.id,
          logo: current.logoFile?.id,
        }),
        ...(fromKit && !current.back && session?.specSnapshot.product.shirtType === current.service
          ? savedBackAnswers(session.answers)
          : {}),
      });
      if (!sending) {
        clearLocalDraft();
        notify('Đã lưu nháp vào tài khoản.');
        onReady(draft.id, goal);
        return;
      }
      await submitAnswers(draft.id);
      let taskId: string | undefined;
      if (directChat) {
        // The draft already carries all available choices. Unspecified printing can be discussed.
        taskId = (await createTask(draft.id, null, designerMessage.trim())).id;
      }
      // The studio offers a retry button if this does not go through.
      if (goal === 'generate') {
        await createImage(draft.id).catch((e: Error) => notify(e.message, true));
      }
      clearLocalDraft();
      onReady(draft.id, goal, taskId);
    } catch (e) {
      const failure = e as ApiError;
      setError(
        failure.answerErrors?.length
          ? 'Một vài lựa chọn chưa hợp lệ. Bạn kiểm tra lại các mục rồi thử lại nhé.'
          : failure.message,
      );
    } finally {
      setBusy('');
    }
  }

  const loginDialog = askLogin && !user && (
    <Modal title="Đăng nhập để tạo mẫu" close={() => setAskLogin(null)} className="max-w-md">
      <div role="group" aria-label="Đăng nhập để tạo mẫu">
        <p className="mb-3 text-sm text-muted-foreground">
          Bản nháp của bạn vẫn được giữ trên trình duyệt này.
        </p>
        <AuthForm
          onDone={(account) => {
            setUser(account);
            setAskLogin(null);
            if (account.role !== 'CUSTOMER') router.push(homeFor(account.role));
            else if (resumeAfterLogin) void send(askLogin, account);
          }}
        />
      </div>
    </Modal>
  );

  return { send, busy, error, missing, triedSend, setTriedSend, loginDialog };
}
