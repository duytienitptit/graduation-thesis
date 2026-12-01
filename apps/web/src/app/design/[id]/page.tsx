'use client';

import { ChevronDown } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ColouredShirtPreview } from '@/components/common';
import { DesignStudio } from '@/components/design-studio';
import { ErrorNote } from '@/components/error-note';
import { QuestionField } from '@/components/question-field';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Stepper } from '@/components/ui/stepper';
import {
  AnswerError,
  Answers,
  ApiError,
  createImage,
  DesignSession,
  getQuestions,
  getSession,
  money,
  Question,
  QuestionSet,
  saveAnswers,
  submitAnswers,
} from '@/lib/api';
import { useUser } from '@/lib/use-user';

const AUTOSAVE_MS = 800;

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'failed';

const SAVE_LABELS: Record<SaveState, string> = {
  idle: '',
  dirty: 'Có thay đổi chưa lưu',
  saving: 'Đang lưu…',
  saved: 'Đã lưu nháp',
  failed: 'Chưa lưu được. Hãy kiểm tra các câu được đánh dấu.',
};

const isVisible = (question: Question, answers: Answers) =>
  !question.visibleWhen || answers[question.visibleWhen.questionId] === question.visibleWhen.equals;

const isQuestionActive = (question: Question) =>
  question.type !== 'template' && question.id !== 'accent_colours';

const isRequiredNow = (question: Question, answers: Answers) =>
  question.required ||
  (Boolean(question.requiredWhen) &&
    answers[question.requiredWhen!.questionId] === question.requiredWhen!.equals);

const hasAnswerValue = (value: string | string[] | undefined) => {
  if (Array.isArray(value)) return value.length > 0;
  return typeof value === 'string' && value.trim().length > 0;
};

export default function DesignSessionPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useUser();
  const [session, setSession] = useState<DesignSession | null>(null);
  const [questions, setQuestions] = useState<QuestionSet | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<AnswerError[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);

  // Saves run one after another, so an older save can never land last.
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestAnswers = useRef<Answers>({});
  const stepperTopRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [id]);

  useEffect(() => {
    if (!user) return;
    getSession(id)
      .then(async (loaded) => {
        const set = await getQuestions(loaded.specSnapshot.product.id);
        // A session started outside the gallery is "Tự thiết kế từ đầu"; the next save stores it.
        const start =
          loaded.status === 'ANSWERING' && !loaded.answers.template
            ? { ...loaded.answers, template: 'none' }
            : loaded.answers;
        latestAnswers.current = start;
        setAnswers(start);
        setQuestions(set);
        setSession(loaded);
      })
      .catch((e: ApiError) =>
        setPageError(
          e.status === 404 || e.status === 403 ? 'Không tìm thấy thiết kế này.' : e.message,
        ),
      );
  }, [id, user]);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    setSaveState('saving');
    const run = saveChain.current.then(async () => {
      await saveAnswers(id, latestAnswers.current);
      setSaveState('saved');
      setErrors([]);
    });
    saveChain.current = run.catch(() => undefined);
    return run;
  }, [id]);

  const autosave = useCallback(() => {
    save().catch((e: ApiError) => {
      setSaveState('failed');
      setErrors(e.answerErrors);
    });
  }, [save]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function change(questionId: string, value: string | string[] | undefined) {
    const next = { ...latestAnswers.current };
    if (value === undefined) delete next[questionId];
    else next[questionId] = value;
    latestAnswers.current = next;
    setAnswers(next);
    setErrors((current) => current.filter((error) => error.questionId !== questionId));
    setSaveState('dirty');
    clearTimeout(timer.current);
    timer.current = setTimeout(autosave, AUTOSAVE_MS);
  }

  const activeSections =
    questions?.sections
      .map((section) => ({
        title: section.title,
        questions: section.questions.filter(
          (question) => isQuestionActive(question) && isVisible(question, answers),
        ),
      }))
      .filter((section) => section.questions.length > 0) ?? [];

  const safeStep = Math.min(currentStep, Math.max(0, activeSections.length - 1));

  function scrollToQuestion(questionId: string) {
    setTimeout(() => {
      document.getElementById(`question-${questionId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
  }

  function nextStep() {
    const currentSection = activeSections[safeStep];
    if (!currentSection) return;
    const missing = currentSection.questions
      .filter((q) => isRequiredNow(q, answers) && !hasAnswerValue(answers[q.id]))
      .map((q) => ({ questionId: q.id, code: 'required' as const }));

    if (missing.length > 0) {
      setErrors((prev) => {
        const keep = prev.filter((item) => !missing.some((m) => m.questionId === item.questionId));
        return [...keep, ...missing];
      });
      scrollToQuestion(missing[0].questionId);
      return;
    }

    const nextIdx = Math.min(safeStep + 1, activeSections.length - 1);
    setCurrentStep(nextIdx);
    stepperTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function prevStep() {
    const prevIdx = Math.max(0, safeStep - 1);
    setCurrentStep(prevIdx);
    stepperTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function submit() {
    setSubmitting(true);
    setPageError(null);
    try {
      await save();
      const submitted = await submitAnswers(id);
      // The studio offers a button if this does not go through.
      await createImage(id).catch(() => undefined);
      setSession(submitted);
      setSaveState('idle');
      window.scrollTo({ top: 0 });
    } catch (e) {
      const error = e as ApiError;
      setSaveState('idle');
      setErrors(error.answerErrors);
      if (error.answerErrors.length) {
        const first = error.answerErrors[0].questionId;
        const targetStep = activeSections.findIndex((section) =>
          section.questions.some((question) => question.id === first),
        );
        if (targetStep >= 0 && targetStep !== safeStep) {
          setCurrentStep(targetStep);
        }
        scrollToQuestion(first);
      } else {
        setPageError(error.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const spec = session?.specSnapshot;
  const answered = !!session && session.status !== 'ANSWERING';
  const logoQuestion = questions?.sections
    .flatMap((section) => section.questions)
    .find((question) => question.id === 'logo_position');
  const logoPosition =
    logoQuestion?.type === 'choice'
      ? logoQuestion.options.find((option) => option.value === answers.logo_position)?.label
      : undefined;

  const currentSection = activeSections[safeStep];
  const isLastStep = safeStep >= activeSections.length - 1;

  return (
    <div className="mx-auto max-w-5xl pb-20">
      {pageError && <ErrorNote>{pageError}</ErrorNote>}

      {!spec && !pageError && (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 rounded-sm bg-surface-stone" />
            <div className="space-y-2">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-72" />
            </div>
          </div>
          <Skeleton className="h-12 w-full" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((slot) => (
              <Skeleton key={slot} className="aspect-square w-full bg-surface-stone" />
            ))}
          </div>
        </div>
      )}

      {spec && questions && (
        <>
          <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              {!answered && (
                <div className="size-16 shrink-0 overflow-hidden rounded-sm bg-surface-stone sm:size-20">
                  <ColouredShirtPreview
                    shirtType={spec.product.shirtType}
                    colourHex={spec.colour.hex}
                    compact
                  />
                </div>
              )}
              <div>
                <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
                  {spec.product.name}
                </h1>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <span
                      aria-hidden="true"
                      className="size-3.5 rounded-full border border-black/15"
                      style={{ background: spec.colour.hex }}
                    />
                    {spec.colour.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{spec.material.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>Size {spec.size}</span>
                  <span aria-hidden="true">·</span>
                  <span>Số lượng {spec.quantity}</span>
                  {spec.quote && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        Dự kiến{' '}
                        <strong className="font-medium text-foreground">
                          {money(spec.quote.total)}
                        </strong>{' '}
                        ({money(spec.quote.unitPrice)}/áo)
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {!answered && (
              <p
                aria-live="polite"
                data-testid="save-state"
                className="text-xs font-medium text-muted-foreground sm:text-right"
              >
                {SAVE_LABELS[saveState]}
              </p>
            )}
          </header>

          {answered ? (
            <>
              <DesignStudio
                sessionId={id}
                hasLogo={answers.has_logo === 'yes'}
                logoPosition={logoPosition}
              />

              <details className="group mt-12 rounded-md border border-border bg-surface-subtle p-4 sm:p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <span>Xem câu trả lời của bạn</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                  />
                </summary>
                <div className="mt-6 space-y-10 border-t border-border pt-6">
                  {activeSections.map((section) => (
                    <section key={section.title}>
                      <h2 className="mb-4 text-lg font-medium tracking-tight text-foreground">
                        {section.title}
                      </h2>
                      <div>
                        {section.questions.map((question) => (
                          <QuestionField
                            key={question.id}
                            question={question}
                            value={answers[question.id]}
                            error={errors.find((error) => error.questionId === question.id)?.code}
                            disabled
                            onChange={(value) => change(question.id, value)}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </details>
            </>
          ) : (
            <div ref={stepperTopRef} className="mt-8 scroll-mt-24">
              {activeSections.length > 1 && (
                <Stepper
                  steps={activeSections.map((section, idx) => ({
                    id: section.title,
                    label: section.title,
                    complete: idx < safeStep,
                  }))}
                  currentIndex={safeStep}
                  onSelectStep={(idx) => {
                    setCurrentStep(idx);
                    stepperTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                />
              )}

              {currentSection && (
                <section key={currentSection.title} className="mt-8">
                  <h2 className="mb-6 text-xl font-medium tracking-tight text-foreground sm:text-2xl">
                    {currentSection.title}
                  </h2>
                  <div>
                    {currentSection.questions.map((question) => (
                      <QuestionField
                        key={question.id}
                        question={question}
                        value={answers[question.id]}
                        error={errors.find((error) => error.questionId === question.id)?.code}
                        disabled={false}
                        onChange={(value) => change(question.id, value)}
                      />
                    ))}
                  </div>
                </section>
              )}

              <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
                <div>
                  {safeStep > 0 && (
                    <Button type="button" variant="outline" size="lg" onClick={prevStep}>
                      Quay lại
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {!isLastStep ? (
                    <Button type="button" size="lg" onClick={nextStep}>
                      Tiếp theo
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="lg"
                      onClick={() => void submit()}
                      disabled={submitting}
                    >
                      {submitting ? 'Đang gửi…' : 'Gửi và tạo ảnh'}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
