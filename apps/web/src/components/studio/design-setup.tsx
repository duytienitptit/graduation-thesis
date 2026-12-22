'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ColouredShirtPreview } from '@/components/shirt-preview';
import { Button, buttonVariants } from '@/components/ui/button';
import { FieldLabel, Textarea } from '@/components/ui/input';
import {
  listProducts,
  listTemplates,
  templateImageUrl,
  type DesignSession,
  type DesignTemplate,
  type Product,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { services } from '@/lib/studio-catalog';
import {
  applyTemplate,
  clearLocalDraft,
  emptyValues,
  loadLocalDraft,
  saveLocalDraft,
  valuesFromAnswers,
  type StudioValues,
} from '@/lib/studio-answers';
import { cn } from '@/lib/utils';
import { PRINTED_COLOURS } from '@shirt-design/shared';
import { useBottomBar } from '@/lib/use-bottom-bar';
import { StepBar } from './step-bar';
import { useSendDesign, type SetupGoal } from './use-send-design';
import { Section, FilePick, ColourGrid, useObjectUrl } from './design-setup-parts';

const SERVICE = 'PRINTED';

/**
 * Step 1 of a printed shirt before the first image, in one of two ways: a print from the gallery
 * on a shirt of the colour they pick, or, without a template, the customer's own print on a shirt of the colour they
 * pick. The gallery's cards decide which. The panels are on the left, the shirt on the right. A team kit starts on its own page instead (`KitPage`).
 * Without `session` it starts a new design (the /studio page); with one it edits that saved draft.
 */
export function DesignSetup({
  templateId: initialTemplate,
  session,
  notice,
  onReady,
}: {
  templateId?: string;
  session?: DesignSession;
  /** Shown under the title, e.g. that answering again makes a new design. */
  notice?: ReactNode;
  /** Called with the session id once the draft is saved or its answers are sent. */
  onReady: (sessionId: string, goal: SetupGoal) => void;
}) {
  const { user, ready } = useApp();
  const [values, setValues] = useState<StudioValues>(() =>
    session
      ? valuesFromAnswers(SERVICE, session.answers, session.specSnapshot.colour.id)
      : emptyValues(SERVICE, initialTemplate),
  );
  const [restored, setRestored] = useState(false);
  const [products, setProducts] = useState<Product[]>();
  const [templates, setTemplates] = useState<DesignTemplate[]>();
  const [catalogError, setCatalogError] = useState('');
  // Only a draft the customer changed is worth keeping in the browser.
  const touched = useRef(false);
  const bottomBar = useBottomBar<HTMLDivElement>();
  const edit = (next: StudioValues | ((current: StudioValues) => StudioValues)) => {
    touched.current = true;
    setValues(next);
  };

  const product = products?.find((p) => p.shirtType === SERVICE);
  const ofService = useMemo(
    () => templates?.filter((t) => t.shirtType === SERVICE && t.image) ?? [],
    [templates],
  );
  const own = values.way === 'own';
  const template = own ? undefined : ofService.find((t) => t.id === values.templateId);
  const { send, busy, error, missing, triedSend, loginDialog } = useSendDesign({
    values,
    setValues,
    templates: ofService,
    session,
    loadProduct: () => Promise.resolve(product),
    onReady,
  });

  useEffect(() => {
    let active = true;
    Promise.all([listProducts(), listTemplates()]).then(
      ([p, t]) => {
        if (active) {
          setProducts(p);
          setTemplates(t);
        }
      },
      (e: Error) => {
        if (active) setCatalogError(e.message);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  // A template from the gallery fills its parts of the panels once the templates are known.
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current || !templates || session || !initialTemplate) return;
    applied.current = true;
    const chosen = templates.find((t) => t.id === initialTemplate);
    setValues((current) => (chosen ? applyTemplate(current, chosen) : current));
  }, [templates, session, initialTemplate]);

  // A guest's earlier draft for the same start point comes back from this browser.
  useEffect(() => {
    if (session) return;
    const draft = loadLocalDraft();
    if (draft?.service !== SERVICE) return;
    // A draft of the other way is another design: its card opens it, not this one.
    if (draft.way !== (initialTemplate ? 'template' : 'own')) return;
    if (initialTemplate && draft.templateId !== initialTemplate) return;
    applied.current = true;
    setValues(draft);
    setRestored(true);
  }, [session, initialTemplate]);

  useEffect(() => {
    if (!session && touched.current) saveLocalDraft(values);
  }, [session, values]);

  const artUrl = useObjectUrl(values.art?.file);

  const set = (patch: Partial<StudioValues>) => edit((current) => ({ ...current, ...patch }));
  const colourId = values.colourId || template?.colour || '';
  const colour = product?.colours.find((c) => c.id === colourId);
  /** The AI makes the template's picture again, on a shirt of another colour. */
  const recoloured = !!template && colourId !== template.colour;
  const previewSrc = template && templateImageUrl(template);

  const cannotSend =
    !!busy || !product || !ready || (!!user && (user.role !== 'CUSTOMER' || missing.length > 0));
  const primaryLabel =
    busy === 'generate' ? 'Đang tạo…' : user ? 'Tạo mẫu đầu tiên' : 'Đăng nhập để tạo mẫu';

  return (
    <div className="mx-auto max-w-6xl pb-32">
      <StepBar current={0} />
      <h1 className="font-display text-2xl sm:text-3xl">
        {own ? 'Tự thiết kế mẫu của bạn' : `Thiết kế ${services[SERVICE].toLowerCase()}`}
      </h1>
      {restored && (
        <p
          role="status"
          className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-surface-subtle px-3 py-2 text-sm"
        >
          Đã mở lại bản nháp bạn đang làm dở.
          <Button
            type="button"
            variant="link"
            size="xs"
            onClick={() => {
              clearLocalDraft();
              touched.current = false;
              setRestored(false);
              setValues(
                applyTemplate(
                  emptyValues(SERVICE, initialTemplate),
                  ofService.find((t) => t.id === initialTemplate),
                ),
              );
            }}
          >
            Bắt đầu lại
          </Button>
        </p>
      )}
      {notice}
      {catalogError && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {catalogError}
        </p>
      )}
      {products && !product && (
        <p className="mt-4 text-sm text-muted-foreground">Dòng áo này hiện chưa mở bán.</p>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          {!own && templates && !template && (
            <Section title="Mẫu này không còn trong thư viện">
              <Link href="/gallery?loai=PRINTED" className={buttonVariants({ variant: 'outline' })}>
                Chọn mẫu khác
              </Link>
            </Section>
          )}
          {template && (
            <Section
              title="Màu áo"
              hint="Hình in giữ nguyên, bạn chỉ chọn màu áo. Màu của mẫu đang được chọn sẵn."
            >
              {product && (
                <ColourGrid
                  product={product}
                  value={colourId}
                  onChange={(id) => set({ colourId: id })}
                />
              )}
              <Link
                href="/gallery?loai=PRINTED"
                className="inline-block text-sm font-medium underline underline-offset-4"
              >
                Chọn mẫu khác
              </Link>
            </Section>
          )}

          {own && (
            <>
              <Section title="Màu áo">
                {product && (
                  <ColourGrid
                    product={product}
                    value={values.colourId}
                    onChange={(id) => set({ colourId: id })}
                  />
                )}
              </Section>
              <Section
                title="Hình in của bạn"
                hint="Tải hình lên, mô tả hình, hoặc làm cả hai. Chữ muốn in thì để trong ngoặc kép."
              >
                <FilePick
                  label="Tải hình in của bạn"
                  file={values.art}
                  onPick={(file) => set({ art: { name: file.name, file } })}
                  onClear={() => set({ art: undefined })}
                />
                <FieldLabel>
                  <span>
                    {values.art ? 'Muốn chỉnh gì ở hình? (không bắt buộc)' : 'Mô tả hình bạn muốn'}
                  </span>
                  <Textarea
                    rows={4}
                    maxLength={2000}
                    value={values.description}
                    onChange={(e) => set({ description: e.target.value })}
                    placeholder="Ví dụ: con mèo đội mũ ngồi trong cốc cà phê, bên dưới có chữ “12A1”"
                  />
                </FieldLabel>
              </Section>
            </>
          )}
        </div>

        <aside aria-label="Áo của bạn" className="space-y-4 lg:sticky lg:top-20">
          <div className="overflow-hidden rounded-md border border-border bg-card">
            <div className="aspect-square bg-surface-stone">
              {previewSrc ? (
                <div className="relative size-full">
                  <img src={previewSrc} alt={template!.name} className="size-full object-contain" />
                  {recoloured && colour && (
                    <div className="absolute right-3 bottom-3 w-1/3 overflow-hidden rounded-md border border-border-strong bg-surface-stone">
                      <ColouredShirtPreview shirtType={SERVICE} colourHex={colour.hex} />
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <ColouredShirtPreview
                    shirtType={SERVICE}
                    colourHex={colour?.hex ?? PRINTED_COLOURS[1].hex}
                  />
                  {own && artUrl && (
                    <img
                      src={artUrl}
                      alt="Hình bạn vừa chọn"
                      className="absolute top-[30%] left-1/2 max-h-[36%] max-w-[32%] -translate-x-1/2 object-contain"
                    />
                  )}
                </div>
              )}
            </div>
            <div className="space-y-1 p-4 text-sm">
              <p className="font-semibold">{services[SERVICE]}</p>
              {template && <p>Mẫu: {template.name}</p>}
              <p className="text-muted-foreground">
                {colour ? `Màu áo: ${colour.name}` : 'Chưa chọn màu'}
              </p>
              {recoloured && (
                <p className="text-muted-foreground">
                  Ảnh trên là màu gốc. AI sẽ đưa hình in này sang áo bạn chọn.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      <div
        ref={bottomBar}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1 text-xs">
            {error ? (
              <p role="alert" className="font-medium text-destructive">
                {error}
              </p>
            ) : missing.length ? (
              <p
                className={cn(
                  'truncate',
                  triedSend ? 'font-medium text-destructive' : 'text-muted-foreground',
                )}
                title={missing.join(', ')}
              >
                Còn thiếu: {missing.join(', ')}
              </p>
            ) : (
              <p className="text-muted-foreground">
                {template && !recoloured
                  ? 'Giữ màu của mẫu, AI chỉ làm thêm ảnh cận hình in.'
                  : 'Đã đủ thông tin để tạo mẫu.'}
              </p>
            )}
            {user && user.role !== 'CUSTOMER' && (
              <p className="text-destructive">Bạn cần tài khoản khách hàng để tạo mẫu.</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!!busy || !product}
              onClick={() => void send('save')}
            >
              {busy === 'save' ? 'Đang lưu…' : 'Lưu nháp'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={cannotSend}
              onClick={() => void send('designer')}
            >
              {busy === 'designer' ? 'Đang gửi…' : 'Nhờ designer'}
            </Button>
            <Button type="button" disabled={cannotSend} onClick={() => void send('generate')}>
              {primaryLabel}
            </Button>
          </div>
        </div>
      </div>

      {loginDialog}
    </div>
  );
}
