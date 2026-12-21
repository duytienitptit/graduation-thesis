'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { MessageComposer } from '@/components/message-composer';
import { Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useObjectUrl } from '@/components/studio/design-setup-parts';
import { BackFields } from '@/components/studio/back-fields';
import { StepBar } from '@/components/studio/step-bar';
import { useSendDesign } from '@/components/studio/use-send-design';
import { listProducts, type DesignTemplate } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { backFromAnswers } from '@/lib/back-answers';
import {
  applyTemplate,
  emptyValues,
  handedOffKit,
  loadLocalDraft,
  rememberKit,
  type StudioValues,
} from '@/lib/studio-answers';
import type { Service } from '@/lib/studio-catalog';
import { KIT_MAKES, SHOP_SECTIONS, shopSection } from '@/lib/template-labels';
import { useBottomBar } from '@/lib/use-bottom-bar';
import { cn } from '@/lib/utils';
import { HoverZoom } from './hover-zoom';
import { LogoChoices, TeamNameChoices } from './kit-choices';
import { KitPair, KitSide, type KitPrint } from './kit-preview';

/**
 * One kit: a picture of the front and one of the back, and what each side prints. Looking costs no AI
 * turn: code draws the preview on a blank kit, and a kit with a sample name and number shows its
 * picture as it is. "Thiết kế với AI" sends the choices and starts the images from here; "Nhờ
 * designer" opens the conversation directly with the selected kit.
 */
export function KitPage({ template }: { template: DesignTemplate }) {
  const router = useRouter();
  const { user, ready } = useApp();
  const [values, setValues] = useState<StudioValues>(
    () =>
      handedOffKit(template.id) ?? {
        ...applyTemplate(emptyValues(template.shirtType as Service), template),
        back: backFromAnswers({}),
      },
  );
  const [chatting, setChatting] = useState(false);
  const [message, setMessage] = useState('');
  const [enlarged, setEnlarged] = useState<'front' | 'back' | null>(null);
  const touched = useRef(false);
  const bottomBar = useBottomBar<HTMLDivElement>();
  const uploaded = useObjectUrl(values.logoFile?.file);

  // After a reload the choices come back from this browser; a picked logo file has to be picked again.
  useEffect(() => {
    if (touched.current || handedOffKit(template.id)) return;
    const draft = loadLocalDraft();
    if (draft?.templateId === template.id && draft.pattern === 'template')
      setValues({ ...draft, back: { ...backFromAnswers({}), ...draft.back } });
  }, [template.id]);

  const set = (patch: Partial<StudioValues>) => {
    touched.current = true;
    setValues((current) => ({ ...current, ...patch }));
  };

  const { send, busy, error, missing, triedSend, loginDialog } = useSendDesign({
    values,
    setValues,
    templates: [template],
    loadProduct: async () => (await listProducts()).find((p) => p.shirtType === template.shirtType),
    resumeAfterLogin: true,
    designerMessage: message,
    onReady: (id) => {
      rememberKit(values);
      router.push(`/design/${id}?buoc=1`);
    },
  });
  const staff = !!user && user.role !== 'CUSTOMER';

  const print: KitPrint = { ...values, logoUrl: uploaded || undefined };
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
      {problem && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {problem}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          className="max-sm:px-3"
          disabled={!!busy || !ready || staff}
          onClick={() => void send('generate')}
        >
          {busy === 'generate' ? 'Đang gửi…' : 'Thiết kế với AI'}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="max-sm:px-3"
          disabled={!!busy || !ready || staff}
          onClick={() => {
            setChatting(true);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
        >
          Nhờ designer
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
        className="mx-auto mt-4 max-w-2xl rounded-xl border border-border bg-card p-4 sm:p-6"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h1 className="text-lg font-semibold">Chat với designer</h1>
            <p className="text-xs text-muted-foreground">Hỗ trợ miễn phí</p>
          </div>
          <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => setChatting(false)}>
            Quay lại
          </Button>
        </header>
        <div className="space-y-5 py-5">
          <p className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-surface-subtle px-4 py-3 text-sm leading-relaxed">
            Bạn muốn chỉnh gì trên mẫu áo này?
          </p>
          <div className="ml-auto w-fit max-w-[95%] space-y-2 rounded-2xl rounded-br-sm bg-[#e5f1ec] p-3 text-sm">
            <p className="text-xs font-medium text-[#24584b]">Gửi kèm tin nhắn đầu tiên</p>
            <div className="flex gap-2">
              <KitSide
                template={template}
                side="front"
                print={print}
                eager
                className="w-28 rounded-lg bg-white sm:w-36"
              />
              {template.backImage && (
                <KitSide
                  template={template}
                  side="back"
                  print={print}
                  eager
                  className="w-28 rounded-lg bg-white sm:w-36"
                />
              )}
            </div>
            <p className="font-semibold">{template.name}</p>
            {!!details.length && <p className="max-w-xs break-words">{details.join(' · ')}</p>}
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (message.trim()) void send('designer');
          }}
        >
          {error && (
            <p role="alert" className="mb-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <MessageComposer
            label="Bạn cần designer giúp gì?"
            placeholder="Nhắn cho designer…"
            sendLabel="Gửi cho designer"
            value={message}
            onChange={setMessage}
            disabled={!!busy || staff || !ready}
          />
        </form>
        {loginDialog}
      </section>
    );
  }

  return (
    <div className="pt-4 pb-24 lg:pb-0">
      <StepBar current={0} />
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
            {template.kitGroup && `${KIT_MAKES[template.kitGroup]} `}Chưa phải đặt cọc.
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
