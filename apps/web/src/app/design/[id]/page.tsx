'use client';

import { ArrowLeft, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DesignStudio } from '@/components/design-studio';
import { ErrorNote } from '@/components/error-note';
import { DesignSetup } from '@/components/studio/design-setup';
import { LockedOrderList, OrderListStep } from '@/components/studio/order-list-step';
import { ReviewStep } from '@/components/studio/review-step';
import { StepBar } from '@/components/studio/step-bar';
import type { SetupGoal } from '@/components/studio/use-send-design';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ApiError,
  getSession,
  getWorkspace,
  isOpenTask,
  listProducts,
  listTemplates,
  money,
  type DesignSession,
  type Product,
  type Workspace,
} from '@/lib/api';
import { LOGO_POSITIONS } from '@/lib/studio-answers';
import { useUser } from '@/lib/use-user';
import { cn } from '@/lib/utils';

/** A design's pictures are made together, so the ones it has are the ones it needs. */
const allApproved = (workspace: Workspace) => {
  const required = workspace.views.filter((v) => v.type !== 'EXTRA');
  return (
    workspace.status === 'VIEWS' &&
    required.length > 0 &&
    required.every((v) => v.status === 'APPROVED')
  );
};

/** Which steps the customer may open, from what the session holds now. */
function reachableSteps(session: DesignSession, workspace: Workspace | null) {
  if (!workspace) return [0];
  if (workspace.status === 'LOCKED') return [0, 1, 2, 3];
  const approved = allApproved(workspace);
  const busy = workspace.views.some(
    (v) => v.jobStatus === 'QUEUED' || v.jobStatus === 'RUNNING' || isOpenTask(v.task),
  );
  if (!approved || busy) return [0];
  return session.specSnapshot.kitOrder?.ready ? [0, 1, 2] : [0, 1];
}

function firstStep(workspace: Workspace) {
  if (workspace.status === 'LOCKED') return 2;
  const approved = allApproved(workspace);
  return approved && !workspace.views.some((v) => isOpenTask(v.task)) ? 1 : 0;
}

/** A printed shirt's questions, on a design past them: answering again makes a new design. */
const QUESTIONS = 'cau-hoi';

/**
 * One design from start to lock: 1 Thiết kế, 2 Số lượng và size, 3 Duyệt và chốt.
 * Step 4, Đặt cọc, is its own page.
 *
 * Each step is in the URL (`?buoc=1` to `?buoc=3`, or `?buoc=cau-hoi` for the questions), so
 * the browser's back and forward buttons move between steps. Moving on pushes a history entry.
 * A team kit's questions are on its kit page, so there the questions lead to that page.
 */
export default function DesignSessionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useUser();
  const [session, setSession] = useState<DesignSession | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [product, setProduct] = useState<Product>();
  // Undefined while loading; null when the design's kit is not in the gallery any more.
  const [kitId, setKitId] = useState<string | null>();
  const [pageError, setPageError] = useState<string | null>(null);

  const asked = searchParams.get('buoc');
  const onQuestions = asked === QUESTIONS;
  // Just past the questions: they stay one step back in the history, and the studio opens.
  const justAnswered = onQuestions && searchParams.get('moi') === '1';
  const withDesigner = searchParams.get('designer') === '1';
  const askedStep = asked && /^[1-3]$/.test(asked) ? Number(asked) - 1 : null;

  const loadSession = useCallback(() => {
    getSession(id)
      .then(setSession)
      .catch((e: ApiError) =>
        setPageError(
          e.status === 404 || e.status === 403 ? 'Không tìm thấy thiết kế này.' : e.message,
        ),
      );
  }, [id]);

  // A new design or a new step starts at the top of the page.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id, asked]);

  useEffect(() => {
    if (user) loadSession();
  }, [user, loadSession]);

  const answering = session?.status === 'ANSWERING';
  const team = !!session && session.specSnapshot.product.shirtType !== 'PRINTED';
  const template = session?.answers.template;
  useEffect(() => {
    if (!team) return;
    listTemplates()
      .then((items) => setKitId(items.find((t) => t.id === template)?.id ?? null))
      .catch((e: ApiError) => setPageError(e.message));
  }, [team, template]);

  const kitPage = kitId ? `/gallery/${kitId}?thiet-ke=${id}` : null;
  useEffect(() => {
    if (!team || !(answering || onQuestions) || kitId === undefined) return;
    if (kitPage) router.replace(kitPage);
    else if (!answering) router.replace(`/design/${id}`);
  }, [team, answering, onQuestions, kitId, kitPage, id, router]);

  const productId = session?.specSnapshot.product.id;
  useEffect(() => {
    if (!productId || answering) return;
    getWorkspace(id)
      .then(setWorkspace)
      .catch((e: ApiError) => setPageError(e.message));
    listProducts()
      .then((items) => setProduct(items.find((p) => p.id === productId)))
      .catch(() => undefined);
  }, [id, productId, answering]);

  const reachable = session && workspace ? reachableSteps(session, workspace) : null;
  const stepOk = askedStep !== null && !!reachable?.includes(askedStep);

  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (justAnswered) {
      if (opened.current === id) return;
      opened.current = id;
      // Drops the marker from this entry, then opens the studio on top of it.
      window.history.replaceState(null, '', `/design/${id}?buoc=${QUESTIONS}`);
      router.push(`/design/${id}?buoc=1${withDesigner ? '&designer=1' : ''}`);
      return;
    }
    // No step, or one not reached: the furthest step the design has reached.
    if (!session || !workspace || answering || onQuestions || stepOk) return;
    router.replace(`/design/${id}?buoc=${firstStep(workspace) + 1}`, { scroll: false });
  }, [justAnswered, session, workspace, answering, onQuestions, stepOk, withDesigner, id, router]);

  // The studio has opened its designer form by now; a reload should not open it again.
  useEffect(() => {
    if (withDesigner && !onQuestions && stepOk) {
      window.history.replaceState(null, '', `/design/${id}?buoc=1`);
    }
  }, [withDesigner, onQuestions, stepOk, id]);

  const current = stepOk ? askedStep : 0;

  function go(next: number) {
    router.push(next === 3 ? `/design/${id}/dat-coc` : `/design/${id}?buoc=${next + 1}`);
  }

  /** Back to the questions, filled with this design's answers. Nothing is made until they create. */
  const toQuestions = () => router.push(kitPage ?? `/design/${id}?buoc=${QUESTIONS}`);

  /**
   * After the questions: a saved draft stays on its own page; a first image, or asking for a
   * designer, opens the studio.
   */
  function answered(next: string, goal: SetupGoal) {
    if (goal === 'save') {
      if (next === id) loadSession();
      else router.push(`/design/${next}`);
      return;
    }
    const target = `/design/${next}?buoc=${QUESTIONS}&moi=1${goal === 'designer' ? '&designer=1' : ''}`;
    if (next === id) {
      router.replace(target);
      loadSession();
    } else {
      router.push(target);
    }
  }

  if (pageError)
    return (
      <div className="mx-auto max-w-5xl">
        <ErrorNote>{pageError}</ErrorNote>
      </div>
    );

  if (!session || session.id !== id) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((slot) => (
            <Skeleton key={slot} className="aspect-square w-full bg-surface-stone" />
          ))}
        </div>
      </div>
    );
  }

  if (justAnswered) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="aspect-square w-full max-w-xl bg-surface-stone" />
      </div>
    );
  }

  if (team && answering && kitId === null) {
    return (
      <div className="mx-auto max-w-5xl">
        <StepBar current={0} />
        <p className="leading-relaxed">
          Mẫu áo của bản nháp này không còn trong thư viện. Bạn chọn một mẫu khác để thiết kế nhé.
        </p>
        <Link href="/gallery" className={cn(buttonVariants(), 'mt-4')}>
          Chọn mẫu khác
        </Link>
      </div>
    );
  }

  if (!team && (answering || onQuestions)) {
    return (
      <DesignSetup
        key={session.id}
        session={session}
        onReady={answered}
        notice={
          !answering && (
            <p
              role="status"
              className="mt-4 rounded-md bg-surface-subtle px-3 py-2 text-sm leading-relaxed"
            >
              Đây là câu trả lời của thiết kế này. Sửa rồi bấm tạo mẫu sẽ thành một thiết kế mới;
              thiết kế cũ và ảnh của nó vẫn giữ trong &quot;Thiết kế của tôi&quot;.{' '}
              <button
                type="button"
                className="font-medium underline underline-offset-2"
                onClick={() => go(0)}
              >
                Quay lại thiết kế
              </button>
            </p>
          )
        }
      />
    );
  }

  if (!workspace || !reachable || !stepOk) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-8 w-64" />
      </div>
    );
  }

  const spec = session.specSnapshot;
  const answers = session.answers;
  const locked = workspace.status === 'LOCKED';
  // Only shirts from before the side was dropped have one. A kit's logo sits where its sample did.
  const logoPosition = workspace.kitGroup
    ? undefined
    : LOGO_POSITIONS.find((p) => p.value === answers.logo_position)?.label;

  return (
    <div className="mx-auto max-w-5xl pb-20">
      <StepBar current={current} reachable={reachable} onSelect={go} />
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            {spec.product.name}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              {!spec.colourFromDesign && (
                <span
                  aria-hidden="true"
                  className="size-3.5 rounded-full border border-black/15"
                  style={{ background: spec.colour.hex }}
                />
              )}
              {spec.colourFromDesign ? 'Màu theo thiết kế' : spec.colour.name}
            </span>
            <span aria-hidden="true">·</span>
            <span>{spec.material.name}</span>
            {(current !== 1 || locked) && spec.quantity > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{spec.quantity} áo</span>
              </>
            )}
            {(current !== 1 || locked) && spec.quote && spec.quantity > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Dự kiến{' '}
                  <strong className="font-medium text-foreground">{money(spec.quote.total)}</strong>
                </span>
              </>
            )}
          </p>
        </div>
        {team && !kitPage ? (
          kitId === null && (
            <Link href="/gallery" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Chọn mẫu khác
            </Link>
          )
        ) : current === 0 && !locked ? (
          <Button variant="outline" size="sm" onClick={toQuestions}>
            <ArrowLeft aria-hidden="true" />
            {team ? 'Quay lại mẫu áo' : 'Quay lại câu hỏi'}
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={toQuestions}>
            <RotateCcw aria-hidden="true" />
            Làm lại từ mẫu này
          </Button>
        )}
      </header>

      <div className="mt-6">
        {current === 0 && (
          <DesignStudio
            sessionId={id}
            printed={spec.product.shirtType === 'PRINTED'}
            answers={answers}
            hasLogo={answers.has_logo === 'yes'}
            logoPosition={logoPosition}
            startWithDesigner={withDesigner}
            onWorkspace={setWorkspace}
            onAnswers={loadSession}
            onContinue={() => go(1)}
          />
        )}
        {current === 1 && locked && (
          <LockedOrderList session={session} onBack={() => go(0)} onNext={() => go(2)} />
        )}
        {current === 1 &&
          !locked &&
          (product ? (
            <OrderListStep
              frontImage={
                workspace.views.find((view) => view.type === 'FRONT' && view.status === 'APPROVED')
                  ?.imageUrl
              }
              session={session}
              product={product}
              onBack={() => go(0)}
              onSaved={(next) => {
                setSession({ ...session, specSnapshot: next });
                go(2);
              }}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Đang tải…</p>
          ))}
        {current === 2 && workspace && (
          <ReviewStep
            session={session}
            workspace={workspace}
            onBack={() => go(1)}
            onLocked={() => router.push(`/design/${id}/dat-coc`)}
          />
        )}
      </div>
    </div>
  );
}
