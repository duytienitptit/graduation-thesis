'use client';

import { ArrowLeft, ImageIcon, Palette, Paperclip, PenTool, Type } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useInbox } from '@/components/message-receipts';
import { MessageComposer } from '@/components/message-composer';
import { Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useObjectUrl } from '@/components/studio/design-setup-parts';
import { BackFields } from '@/components/studio/back-fields';
import { StepBar } from '@/components/studio/step-bar';
import { turnsNeeded, useSendDesign } from '@/components/studio/use-send-design';
import { Skeleton } from '@/components/ui/skeleton';
import {
  dailyLimitMessage,
  getAiUsage,
  getImageUrl,
  getSession,
  listProducts,
  type AiUsage,
  type DesignSession,
  type DesignTemplate,
  chatPath,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { backFromAnswers } from '@/lib/back-answers';
import {
  applyTemplate,
  emptyValues,
  handedOffKit,
  loadLocalDraft,
  rememberKit,
  valuesFromAnswers,
  type StudioValues,
} from '@/lib/studio-answers';
import type { Service } from '@/lib/studio-catalog';
import { KIT_MAKES, SHOP_SECTIONS, shopSection } from '@/lib/template-labels';
import { useBottomBar } from '@/lib/use-bottom-bar';
import { cn } from '@/lib/utils';
import { HoverZoom } from './hover-zoom';
import { LogoChoices, TeamNameChoices } from './kit-choices';
import { KitPair, KitSide, type KitPrint } from './kit-preview';

const chatSuggestions = [
  { icon: Palette, label: 'Đổi màu áo', draft: 'Mình muốn đổi màu áo sang ' },
  { icon: ImageIcon, label: 'Chỉnh logo', draft: 'Mình muốn chỉnh logo ' },
  { icon: Type, label: 'Tên và số áo', draft: 'Mình muốn in tên và số áo là ' },
];

/** The kit page of a design already made from this kit, opened with that design's choices. */
export function KitFromDesign({
  designId,
  template,
}: {
  designId: string;
  template: DesignTemplate;
}) {
  const { user, ready } = useApp();
  // Null: not this customer's design, or not made from this kit. The kit then opens as new.
  const [session, setSession] = useState<DesignSession | null>();
  useEffect(() => {
    if (!ready) return;
    if (!user) return setSession(null);
    let active = true;
    getSession(designId).then(
      (found) => active && setSession(found.answers.template === template.id ? found : null),
      () => active && setSession(null),
    );
    return () => {
      active = false;
    };
  }, [designId, template.id, user, ready]);

  if (session === undefined) {
    return (
      <div className="space-y-6 pt-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="aspect-[3/2] w-full max-w-3xl bg-surface-stone" />
      </div>
    );
  }
  return <KitPage key={session?.id ?? 'new'} template={template} session={session ?? undefined} />;
}

/**
 * One kit: a picture of the front and one of the back, and what each side prints. Looking costs no AI
 * turn: code draws the preview on a blank kit, and a kit with a sample name and number shows its
 * picture as it is. "Thiết kế với AI" sends the choices and starts the images from here; "Nhờ
 * designer" opens the conversation directly with the selected kit.
 */
export function KitPage({
  template,
  session,
}: {
  template: DesignTemplate;
  /** The design whose choices are shown. One not sent yet is continued; else a new one is made. */
  session?: DesignSession;
}) {
  const router = useRouter();
  const { user, ready } = useApp();
  const [values, setValues] = useState<StudioValues>(
    () =>
      (session && valuesFromAnswers(template.shirtType as Service, session.answers, '')) ??
      handedOffKit(template.id) ?? {
        ...applyTemplate(emptyValues(template.shirtType as Service), template),
        back: backFromAnswers({}),
      },
  );
  const { threads, refresh, error: inboxError } = useInbox();
  const conversation = threads?.find(
    (row) =>
      row.templateId === template.id &&
      !row.view &&
      (!session || row.sessionId === session.id) &&
      (row.status === 'WAITING' || row.status === 'ASSIGNED'),
  );
  const activeId = conversation?.sessionId ?? (session?.status === 'DESIGNER' ? session.id : null);
  // Without an inbox row (the customer removed the chat) the design page leads to it.
  const chatHref = conversation ? chatPath(conversation.id) : `/design/${activeId}?buoc=1`;
  const unavailable = user?.role === 'CUSTOMER' && !activeId && inboxError;
  const loadingInbox = user?.role === 'CUSTOMER' && !threads && !inboxError;
  const [chatting, setChatting] = useState(false);
  const [message, setMessage] = useState('');
  const [enlarged, setEnlarged] = useState<'front' | 'back' | null>(null);
  const touched = useRef(false);
  const bottomBar = useBottomBar<HTMLDivElement>();
  const uploaded = useObjectUrl(values.logoFile?.file);
  // A saved design only has the logo's file id, so its picture comes from the API.
  const savedLogoId = values.logoFile?.file ? undefined : values.logoFile?.id;
  const [savedLogo, setSavedLogo] = useState('');
  useEffect(() => {
    if (!savedLogoId || !user) return setSavedLogo('');
    let active = true;
    getImageUrl(savedLogoId).then(
      (url) => active && setSavedLogo(url),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [savedLogoId, user]);

  // After a reload the choices come back from this browser; a picked logo file has to be picked again.
  useEffect(() => {
    if (session || touched.current || handedOffKit(template.id)) return;
    const draft = loadLocalDraft();
    if (draft?.templateId === template.id)
      setValues({ ...draft, back: { ...backFromAnswers({}), ...draft.back } });
  }, [template.id, session]);

  const set = (patch: Partial<StudioValues>) => {
    touched.current = true;
    setValues((current) => ({ ...current, ...patch }));
  };

  const { send, busy, error, missing, triedSend, loginDialog } = useSendDesign({
    values,
    setValues,
    templates: [template],
    session,
    loadProduct: async () => (await listProducts()).find((p) => p.shirtType === template.shirtType),
    resumeAfterLogin: true,
    designerMessage: message,
    onReady: (id, goal, taskId) => {
      if (goal === 'designer' && taskId) {
        setMessage('');
        setChatting(false);
        refresh();
        // Associate the previous history entry with this exact design, even after a reload.
        const kit = new URL(window.location.href);
        kit.searchParams.set('thiet-ke', id);
        window.history.replaceState(null, '', kit);
        window.location.assign(chatPath(taskId));
        return;
      }
      rememberKit(values);
      router.push(`/design/${id}?buoc=1`);
    },
  });
  const staff = !!user && user.role !== 'CUSTOMER';
  const customerId = user?.role === 'CUSTOMER' ? user.id : null;
  // Unknown until loaded, and for visitors; `useSendDesign` asks again on the press.
  const [usage, setUsage] = useState<AiUsage | null>(null);
  useEffect(() => {
    setUsage(null);
    if (!customerId) return;
    let active = true;
    getAiUsage().then(
      (now) => active && setUsage(now),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [customerId]);
  const needed = turnsNeeded(template);
  const tooFew = !!usage && usage.remaining < needed;

  const print: KitPrint = { ...values, logoUrl: uploaded || savedLogo || undefined };
  const live = !!template.zones;
  const ownStyle = !!template.kitGroup;
  const section = SHOP_SECTIONS.find((s) => s.type === shopSection(template));
  const national = template.kitGroup === 'national';
  const problem =
    error ||
    (staff
      ? 'Bạn cần tài khoản khách hàng để tạo mẫu.'
      : triedSend && missing.length
        ? `Còn thiếu: ${missing.join(', ')}.`
        : '');
  const actions = (
    <div className="space-y-2">
      {unavailable && (
        <p role="alert" className="text-sm text-destructive">
          Chưa kiểm tra được cuộc trò chuyện trước. Hãy tải lại tin nhắn.
        </p>
      )}
      {problem && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
      {tooFew && !problem && (
        <p role="status" className="text-sm font-medium" data-testid="too-few-turns">
          {dailyLimitMessage(needed, usage.remaining)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          className="max-sm:px-3"
          disabled={!!busy || !ready || staff || tooFew}
          onClick={() => void send('generate')}
        >
          {busy === 'generate' ? 'Đang gửi…' : 'Thiết kế với AI'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="max-sm:px-3"
          disabled={!!busy || !ready || staff || loadingInbox}
          onClick={() => {
            if (unavailable) {
              refresh();
              return;
            }
            if (activeId) {
              router.push(chatHref);
              return;
            }
            setChatting(true);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
        >
          {activeId ? 'Tiếp tục nhắn tin' : unavailable ? 'Tải lại tin nhắn' : 'Nhờ designer'}
        </Button>
      </div>
    </div>
  );

  if (chatting) {
    const back = values.back;
    const details = [
      !national && values.teamName.trim(),
      !national && values.logo === 'generate' && values.logoBrief.trim(),
      !national && values.logo === 'upload' && values.logoFile?.name,
      back && (back.choice === 'name' || back.choice === 'both') && back.name.trim(),
      back &&
        (back.choice === 'number' || back.choice === 'both') &&
        back.number &&
        'Số ' + back.number,
      back?.choice === 'none' && 'Mặt sau để trống',
    ].filter(Boolean);
    return (
      <section
        aria-label="Chat với designer"
        className="mx-auto mt-4 max-w-4xl overflow-hidden rounded-md border border-border bg-card"
      >
        <header className="flex items-center gap-3 border-b border-border px-4 py-4 sm:px-6">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-white">
            <PenTool aria-hidden="true" className="size-5" />
          </span>
          <div className="flex-1">
            <h1 className="text-base font-semibold sm:text-lg">Chat với designer</h1>
            <p className="text-xs text-foreground">Hỗ trợ miễn phí</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="px-2 text-muted-foreground max-[360px]:px-0"
            disabled={!!busy}
            onClick={() => setChatting(false)}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span className="max-[360px]:sr-only">Quay lại</span>
          </Button>
        </header>
        <div className="grid md:grid-cols-[38%_1fr]">
          <div className="flex items-center gap-3 bg-surface-stone p-4 md:flex-col md:justify-center md:gap-5 md:p-6 md:text-center">
            <div className="flex w-2/5 max-w-44 shrink-0 justify-center md:w-full md:max-w-none">
              <KitSide template={template} side="front" print={print} eager className="w-1/2" />
              {template.backImage && (
                <KitSide template={template} side="back" print={print} eager className="w-1/2" />
              )}
            </div>
            <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
              <p className="text-sm font-semibold sm:text-base">{template.name}</p>
              {!!details.length && (
                <p className="text-sm text-muted-foreground">{details.join(' · ')}</p>
              )}
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground md:justify-center">
                <Paperclip aria-hidden="true" className="size-3.5 shrink-0" />
                Gửi kèm tin nhắn đầu tiên
              </p>
            </div>
          </div>
          <form
            className="@container flex min-w-0 flex-col justify-between gap-8 p-4 sm:p-7"
            onSubmit={(e) => {
              e.preventDefault();
              if (message.trim()) void send('designer');
            }}
          >
            <div>
              <p className="w-fit rounded-lg rounded-tl-sm bg-surface-subtle px-4 py-3 text-[15px] leading-relaxed text-foreground">
                Chào bạn! Mình có thể giúp bạn chỉnh gì trên mẫu áo này?
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 @[24rem]:flex">
                {chatSuggestions.map(({ icon: Icon, label, draft }) => (
                  <button
                    key={label}
                    type="button"
                    disabled={!!busy || !ready || staff || message.length + draft.length + 1 > 2000}
                    className="inline-flex min-h-10 flex-col items-center justify-center gap-1.5 rounded-xl border border-border-strong px-1 py-2 text-xs @[24rem]:flex-row @[24rem]:rounded-full @[24rem]:px-3 @[24rem]:text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
                    onClick={(event) => {
                      setMessage((current) =>
                        current.trim() ? current.trimEnd() + '\n' + draft : draft,
                      );
                      event.currentTarget.form?.querySelector('textarea')?.focus();
                    }}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              {error && (
                <p role="alert" className="mb-2 text-sm text-destructive">
                  {error}
                </p>
              )}
              <MessageComposer
                integrated
                label="Bạn cần designer giúp gì?"
                placeholder="Nhắn cho designer…"
                sendLabel="Gửi cho designer"
                value={message}
                onChange={setMessage}
                disabled={!!busy || staff || !ready}
              />
            </div>
          </form>
        </div>
        {loginDialog}
      </section>
    );
  }

  return (
    <div className="pt-4 pb-24 lg:pb-0">
      <StepBar current={0} />
      {activeId ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-subtle px-4 py-3 text-sm text-foreground">
          <Link className="font-semibold underline underline-offset-4" href={chatHref}>
            Tiếp tục chat với designer
          </Link>
          <button
            type="button"
            className="py-2 text-xs font-medium"
            onClick={() => {
              setChatting(true);
              window.scrollTo(0, 0);
            }}
          >
            Tạo yêu cầu mới
          </button>
        </div>
      ) : (
        session &&
        session.status !== 'ANSWERING' && (
          <p
            role="status"
            className="mb-4 rounded-md bg-surface-subtle px-3 py-2 text-sm leading-relaxed"
          >
            Đây là lựa chọn của thiết kế bạn đang xem. Sửa rồi bấm &quot;Thiết kế với AI&quot; sẽ
            tạo một thiết kế mới; thiết kế cũ vẫn giữ trong &quot;Thiết kế của tôi&quot;.{' '}
            <Link
              href={`/design/${session.id}?buoc=1`}
              className="font-medium underline underline-offset-2"
            >
              Quay lại thiết kế
            </Link>
          </p>
        )
      )}
      <nav aria-label="Đường dẫn" className="pb-3 text-sm text-muted-foreground">
        <Link
          href={section ? `/gallery?loai=${section.type}` : '/gallery'}
          className="underline-offset-4 hover:text-foreground hover:underline max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
        >
          {section?.title ?? 'Thư viện mẫu'}
        </Link>
      </nav>
      <div className="grid items-start gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Stays in view while the customer presses the buttons, on phones too when there is room. */}
        <div className="z-20 max-lg:-mx-4 max-lg:bg-background max-lg:[@media(min-height:640px)]:sticky max-lg:[@media(min-height:640px)]:top-15 sm:max-lg:-mx-10 lg:sticky lg:top-20">
          {template.backImage ? (
            <div
              data-testid="kit-preview"
              className="grid grid-cols-2 gap-2 max-lg:px-4 sm:max-lg:px-10 lg:gap-3"
            >
              {(['front', 'back'] as const).map((side) => (
                <figure key={side}>
                  <button
                    type="button"
                    aria-label={`Phóng to ${side === 'front' ? 'mặt trước' : 'mặt sau'}`}
                    onClick={() => setEnlarged(side)}
                    className="flex w-full cursor-zoom-in bg-surface-stone outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <HoverZoom>
                      <KitSide
                        template={template}
                        side={side}
                        print={print}
                        sample
                        eager
                        className="w-full max-w-[27dvh] lg:max-w-none"
                      />
                    </HoverZoom>
                  </button>
                  <figcaption className="py-1.5 text-center text-sm font-medium">
                    {side === 'front' ? 'Mặt trước' : 'Mặt sau'}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <HoverZoom className="bg-surface-stone">
              <KitPair
                template={template}
                eager
                className="aspect-square w-full max-lg:max-h-[42dvh]"
              />
            </HoverZoom>
          )}
          {!template.backImage && (
            <p className="mt-2 text-xs text-muted-foreground max-lg:hidden">
              Mẫu này mới có ảnh mặt trước.
            </p>
          )}
        </div>

        <div className="space-y-8">
          <div>
            <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">{template.name}</h1>
            {template.detail && <p className="mt-1.5 text-muted-foreground">{template.detail}</p>}
          </div>

          {live && (
            <p className="rounded-md bg-surface-subtle px-4 py-3 text-sm leading-relaxed">
              Chữ và số ở đây chỉ là demo, để bạn thấy tương quan cỡ chữ và kiểu chữ trên áo. Sau
              khi thiết kế với AI, mẫu sẽ đẹp hơn.
            </p>
          )}
          {ownStyle && (
            <p className="rounded-md bg-surface-subtle px-4 py-3 text-sm leading-relaxed">
              {national
                ? 'Tên và số trên ảnh là chữ mẫu. Bạn nhập tên và số của mình, AI sẽ thay vào đúng kiểu chữ của áo.'
                : 'Logo, tên và số trên ảnh là mẫu. AI sẽ thay bằng thông tin của bạn, giữ đúng kiểu chữ của áo.'}
            </p>
          )}
          {!live && !ownStyle && (
            <p className="rounded-md bg-surface-subtle px-4 py-3 text-sm leading-relaxed">
              Mẫu này chưa xem thử logo và tên đội ngay trên ảnh được. Lựa chọn của bạn vẫn được
              chuyển cho AI hoặc designer.
            </p>
          )}

          {!national && (
            <section aria-labelledby="kit-front-heading" className="space-y-6">
              <h2 id="kit-front-heading" className="text-xl font-medium">
                Mặt trước
              </h2>
              <div className="space-y-4">
                <h3 className="font-medium">Logo</h3>
                <LogoChoices values={values} set={set} ownStyle={ownStyle} />
              </div>
              <div className="space-y-4">
                <h3 className="font-medium">Tên đội</h3>
                <TeamNameChoices values={values} set={set} ownStyle={ownStyle} />
              </div>
            </section>
          )}
          <section
            aria-labelledby="kit-back-heading"
            className={cn('space-y-4', !national && 'border-t border-border pt-8')}
          >
            <h2 id="kit-back-heading" className="text-xl font-medium">
              {national ? 'Tên và số sau lưng' : 'Mặt sau'}
            </h2>
            <BackFields
              team
              ownStyle={ownStyle}
              values={values.back ?? backFromAnswers({})}
              onChange={(back) => set({ back })}
            />
          </section>

          <div className="space-y-3 max-lg:hidden">{actions}</div>
          <p className="text-sm leading-relaxed text-muted-foreground lg:!mt-3">
            {template.kitGroup && `${KIT_MAKES[template.kitGroup]} `}
            {usage && `Hôm nay bạn còn ${usage.remaining}/${usage.limit} lượt. `}Chưa phải đặt cọc.
          </p>
        </div>
      </div>

      <div
        ref={bottomBar}
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden',
        )}
      >
        {actions}
      </div>

      {loginDialog}

      {enlarged && (
        <Modal
          title={enlarged === 'front' ? 'Mặt trước' : 'Mặt sau'}
          close={() => setEnlarged(null)}
          className="max-w-2xl"
        >
          <div className="mx-auto max-w-[60dvh] bg-surface-stone">
            <KitSide template={template} side={enlarged} print={print} sample eager />
          </div>
        </Modal>
      )}
    </div>
  );
}
