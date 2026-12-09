'use client';

import { Check, ImagePlus, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { AuthForm } from '@/components/auth-form';
import { ColouredShirtPreview, Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import {
  ApiError,
  createImage,
  getQuote,
  listProducts,
  listTemplates,
  money,
  saveAnswers,
  startDraft,
  submitAnswers,
  templateImageUrl,
  uploadImage,
  type DesignSession,
  type DesignTemplate,
  type Product,
  type Quote,
} from '@/lib/api';
import { homeFor, useApp } from '@/lib/app-context';
import { services, type Service } from '@/lib/studio-catalog';
import {
  applyTemplate,
  BACK_CHOICES,
  buildAnswers,
  clearLocalDraft,
  effectiveTemplate,
  emptyValues,
  FONTS,
  IMAGE_STYLES,
  isTeam,
  loadLocalDraft,
  LOGO_POSITIONS,
  LONG_NAME,
  missingItems,
  PLACEMENTS,
  printsName,
  printsNumber,
  saveLocalDraft,
  valuesFromAnswers,
  type StudioFile,
  type StudioValues,
} from '@/lib/studio-answers';
import { cn } from '@/lib/utils';
import { StepBar } from './step-bar';

const MAX_FILE = 10 * 1024 * 1024;

function Section({ n, title, hint, done, children }: { n: number; title: string; hint?: string; done?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-md border border-border bg-card p-4 sm:p-5">
      <header className="flex items-center gap-2.5">
        <span
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums',
            done ? 'bg-foreground text-background' : 'bg-surface-subtle text-muted-foreground',
          )}
        >
          {done ? <Check className="size-3.5" aria-hidden="true" /> : n}
        </span>
        <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
      </header>
      {hint && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Chips<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(option => (
        <Button
          key={option.value}
          type="button"
          size="xs"
          variant={value === option.value ? 'default' : 'outline'}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

function FilePick({ label, file, onPick, onClear }: {
  label: string;
  file?: StudioFile;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  function change(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    if (!['image/jpeg', 'image/png'].includes(picked.type) || picked.size > MAX_FILE) {
      setError('Hãy chọn ảnh JPG hoặc PNG tối đa 10 MB.');
      return;
    }
    setError('');
    onPick(picked);
  }
  return (
    <div className="space-y-1.5">
      {file ? (
        <p className="flex w-fit max-w-full items-center gap-2 rounded-sm bg-surface-subtle py-1 pr-1 pl-2.5 text-sm">
          <span className="truncate">{file.name}</span>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={`Bỏ ${file.name}`} onClick={onClear}>
            <X aria-hidden="true" />
          </Button>
        </p>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <ImagePlus aria-hidden="true" />
          {label}
        </Button>
      )}
      <input ref={input} type="file" accept="image/png,image/jpeg" hidden aria-label={label} onChange={change} />
      {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

function TemplateGrid({ title, templates, selected, onSelect, first = 6 }: {
  title: string;
  templates: DesignTemplate[];
  selected: string;
  onSelect: (template: DesignTemplate) => void;
  first?: number;
}) {
  const [all, setAll] = useState(false);
  const chosen = templates.find(t => t.id === selected);
  // The chosen template stays in view even when it is not among the first ones.
  const shown = chosen && !templates.slice(0, first).includes(chosen)
    ? [chosen, ...templates.slice(0, first - 1)]
    : templates.slice(0, first);
  const card = (template: DesignTemplate, close?: () => void) => (
    <button
      key={template.id}
      type="button"
      aria-pressed={template.id === selected}
      onClick={() => { onSelect(template); close?.(); }}
      className={cn(
        'group overflow-hidden rounded-md border bg-background text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
        template.id === selected ? 'border-foreground ring-1 ring-foreground' : 'border-border hover:border-border-strong',
      )}
    >
      <span className="block aspect-square overflow-hidden bg-surface-stone">
        <img src={templateImageUrl(template) ?? undefined} alt={template.name} loading="lazy" className="size-full object-cover" />
      </span>
      <span className="flex items-center gap-1 px-2 py-1.5 text-xs leading-snug font-medium">
        {template.id === selected && <Check className="size-3 shrink-0" aria-hidden="true" />}
        {template.name}
      </span>
    </button>
  );
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-3">{shown.map(t => card(t))}</div>
      {templates.length > first && (
        <Button type="button" variant="link" size="xs" aria-haspopup="dialog" onClick={() => setAll(true)}>
          Xem tất cả {templates.length} mẫu
        </Button>
      )}
      {all && (
        <Modal title={title} close={() => setAll(false)} className="max-w-3xl">
          <div className="grid max-h-[70vh] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-4">
            {templates.map(t => card(t, () => setAll(false)))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function ColourGrid({ product, value, onChange }: { product: Product; value: string; onChange: (id: string) => void }) {
  return (
    <div role="group" aria-label="Màu áo" className="grid grid-cols-4 gap-2 sm:grid-cols-6">
      {product.colours.map(colour => (
        <button
          key={colour.id}
          type="button"
          aria-pressed={value === colour.id}
          onClick={() => onChange(colour.id)}
          className={cn(
            'overflow-hidden rounded-md border bg-background text-center text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === colour.id ? 'border-foreground ring-1 ring-foreground' : 'border-border hover:border-border-strong',
          )}
        >
          <span className="block aspect-square overflow-hidden bg-surface-stone">
            <ColouredShirtPreview shirtType={product.shirtType} colourHex={colour.hex} className="origin-[50%_47%] scale-[1.5]" />
          </span>
          <span className="flex min-h-8 items-center justify-center gap-1 px-1 py-1.5 leading-tight">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full border border-border-strong" style={{ backgroundColor: colour.hex }} />
            {colour.name}
          </span>
        </button>
      ))}
    </div>
  );
}

function useObjectUrl(file?: File) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) { setUrl(''); return; }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

/**
 * Step 1 before the first image: tool panels on the left, the shirt and its price on the right.
 * Without `session` it starts a new design (the /studio page); with one it edits that saved draft.
 */
export function DesignSetup({ service: initialService, templateId: initialTemplate, session, notice, onReady }: {
  service?: Service;
  templateId?: string;
  session?: DesignSession;
  /** Shown under the title, e.g. that answering again makes a new design. */
  notice?: ReactNode;
  /** Called with the session id once the draft is saved or the first image is asked for. */
  onReady: (sessionId: string, generated: boolean) => void;
}) {
  const router = useRouter();
  const { user, ready, setUser, notify } = useApp();
  const [values, setValues] = useState<StudioValues | null>(() => {
    if (session) {
      const spec = session.specSnapshot;
      return valuesFromAnswers(spec.product.shirtType as Service, session.answers, spec.colourFromDesign ? '' : spec.colour.id);
    }
    return initialService ? emptyValues(initialService, initialTemplate) : null;
  });
  const [restored, setRestored] = useState(false);
  const [products, setProducts] = useState<Product[]>();
  const [templates, setTemplates] = useState<DesignTemplate[]>();
  const [catalogError, setCatalogError] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState<'' | 'save' | 'generate'>('');
  const [error, setError] = useState('');
  const [askLogin, setAskLogin] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);
  // Only a draft the customer changed is worth keeping in the browser.
  const touched = useRef(false);
  const edit = (next: StudioValues | ((current: StudioValues | null) => StudioValues | null)) => {
    touched.current = true;
    setValues(next);
  };

  const service = values?.service;
  const product = products?.find(p => p.shirtType === service);
  const ofService = useMemo(
    () => templates?.filter(t => t.shirtType === service && t.image) ?? [],
    [templates, service],
  );
  const template = ofService.find(t => t.id === values?.templateId);
  const team = service ? isTeam(service) : false;

  useEffect(() => {
    let active = true;
    Promise.all([listProducts(), listTemplates()]).then(
      ([p, t]) => { if (active) { setProducts(p); setTemplates(t); } },
      (e: Error) => { if (active) setCatalogError(e.message); },
    );
    return () => { active = false; };
  }, []);

  // A template from the gallery fills its parts of the panels once the templates are known.
  const applied = useRef(false);
  useEffect(() => {
    if (applied.current || !templates || session || !initialTemplate) return;
    applied.current = true;
    const chosen = templates.find(t => t.id === initialTemplate);
    setValues(current => (current && chosen ? applyTemplate(current, chosen) : current));
  }, [templates, session, initialTemplate]);

  // A guest's earlier draft for the same start point comes back from this browser.
  useEffect(() => {
    if (session) return;
    const draft = loadLocalDraft();
    if (!draft) return;
    if (initialService && draft.service !== initialService) return;
    if (initialTemplate && draft.templateId !== initialTemplate) return;
    applied.current = true;
    setValues(draft);
    setRestored(true);
  }, [session, initialService, initialTemplate]);

  useEffect(() => {
    if (!session && values && touched.current) saveLocalDraft(values);
  }, [session, values]);

  // "Giá từ": the price of one shirt in the smallest size, before quantity discounts.
  useEffect(() => {
    if (!product) return;
    let active = true;
    // A team kit is priced like its draft: with the catalog's first colour.
    const colourId = !team && product.colours.some(c => c.id === values?.colourId) ? values!.colourId : product.colours[0].id;
    getQuote({ productId: product.id, colourId, materialId: product.materials[0].id, size: product.sizes[0].id, quantity: 1 })
      .then(q => { if (active) setQuote(q); }, () => { if (active) setQuote(null); });
    return () => { active = false; };
  }, [product, team, values?.colourId]);

  const artUrl = useObjectUrl(values?.art?.file);
  const referenceUrl = useObjectUrl(values?.reference?.file);

  if (!values || !service) {
    return (
      <div className="mx-auto max-w-3xl py-6">
        <StepBar current={0} />
        <h1 className="font-display text-2xl sm:text-3xl">Bạn muốn thiết kế loại áo nào?</h1>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {(Object.keys(services) as Service[]).map(type => (
            <Button key={type} type="button" variant="outline" size="lg" className="h-16" onClick={() => edit(emptyValues(type))}>
              {services[type]}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  const set = (patch: Partial<StudioValues>) => edit(current => (current ? { ...current, ...patch } : current));
  const missing = missingItems(values);
  // Team kits take their colours from the design: the template, the description or the reference image.
  const designColour = team ? { template: 'Màu theo mẫu đã chọn', 'custom-description': 'Màu theo mô tả của bạn', 'custom-image': 'Màu theo ảnh áo mẫu' }[values.pattern] ?? 'Màu theo thiết kế' : '';
  const colour = product?.colours.find(c => c.id === values.colourId);
  const previewSrc = artUrl || referenceUrl || (template && (team ? values.pattern === 'template' : true) ? templateImageUrl(template) : null);
  const discounts = product?.discounts.filter(d => d.percent > 0).sort((a, b) => a.minQuantity - b.minQuantity) ?? [];

  function changeService(next: Service) {
    if (next === service) return;
    edit(emptyValues(next));
    setTriedSubmit(false);
  }

  /** Uploads picked files once, then keeps their ids in the values. */
  async function uploads(current: StudioValues) {
    const up = async (file?: StudioFile) => (file?.file && !file.id ? { ...file, id: (await uploadImage(file.file)).fileId } : file);
    const team = isTeam(current.service);
    const next = {
      ...current,
      art: team ? current.art : await up(current.art),
      reference: team && current.pattern === 'custom-image' ? await up(current.reference) : current.reference,
      logoFile: team && current.logo === 'upload' ? await up(current.logoFile) : current.logoFile,
    };
    setValues(next);
    return next;
  }

  /** The saved session for these values: the open draft when its shirt and colour still fit, else a new one. */
  async function draftFor(current: StudioValues) {
    const templateId = effectiveTemplate(current);
    const fromDesign = isTeam(current.service);
    const spec = session?.specSnapshot;
    const fits = spec && session.status === 'ANSWERING' && spec.product.shirtType === current.service &&
      (fromDesign ? !!spec.colourFromDesign : !spec.colourFromDesign && spec.colour.id === current.colourId);
    if (session && fits) return session;
    return startDraft({
      productId: product!.id,
      colourId: fromDesign ? undefined : current.colourId || product!.colours[0].id,
      templateId: templateId || undefined,
    });
  }

  async function persist(generate: boolean) {
    if (!product || !values) return;
    if (!user) {
      if (!generate) {
        saveLocalDraft(values);
        notify('Đã lưu nháp trên trình duyệt này. Đăng nhập để lưu vào tài khoản.');
        return;
      }
      setAskLogin(true);
      return;
    }
    if (user.role !== 'CUSTOMER') return;
    if (generate && missing.length) { setTriedSubmit(true); return; }
    setBusy(generate ? 'generate' : 'save');
    setError('');
    try {
      const current = await uploads(values);
      const draft = await draftFor(current);
      const chosen = ofService.find(t => t.id === effectiveTemplate(current));
      await saveAnswers(draft.id, buildAnswers(current, chosen, {
        art: current.art?.id, logo: current.logoFile?.id, reference: current.reference?.id,
      }));
      if (!generate) {
        clearLocalDraft();
        notify('Đã lưu nháp vào tài khoản.');
        onReady(draft.id, false);
        return;
      }
      await submitAnswers(draft.id);
      // The studio offers a retry button if this does not go through.
      await createImage(draft.id).catch((e: Error) => notify(e.message, true));
      clearLocalDraft();
      onReady(draft.id, true);
    } catch (e) {
      const failure = e as ApiError;
      setError(failure.answerErrors?.length
        ? 'Một vài lựa chọn chưa hợp lệ. Bạn kiểm tra lại các mục rồi thử lại nhé.'
        : failure.message);
    } finally {
      setBusy('');
    }
  }

  const primaryLabel = busy === 'generate' ? 'Đang tạo…' : user ? 'Tạo mẫu đầu tiên' : 'Đăng nhập để tạo mẫu';
  let n = 0;

  return (
    <div className="mx-auto max-w-6xl pb-32">
      <StepBar current={0} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">Thiết kế {services[service].toLowerCase()}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Chọn từng mục bên dưới. Size và số lượng bạn chọn ở bước sau.</p>
        </div>
        {!session && (
          <Chips label="Loại áo" value={service} onChange={changeService}
            options={(Object.keys(services) as Service[]).map(type => ({ value: type, label: services[type] }))} />
        )}
      </div>
      {restored && (
        <p role="status" className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-surface-subtle px-3 py-2 text-sm">
          Đã mở lại bản nháp bạn đang làm dở.
          <Button type="button" variant="link" size="xs" onClick={() => { clearLocalDraft(); touched.current = false; setRestored(false); setValues(applyTemplate(emptyValues(service), templates?.find(t => t.id === initialTemplate && t.shirtType === service))); }}>
            Bắt đầu lại
          </Button>
        </p>
      )}
      {notice}
      {catalogError && <p role="alert" className="mt-4 text-sm text-destructive">{catalogError}</p>}
      {products && !product && <p className="mt-4 text-sm text-muted-foreground">Dòng áo này hiện chưa mở bán.</p>}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          {!team ? (
            <>
              <Section n={++n} title="Hình in" done={!!(values.templateId || values.art || values.description.trim())}
                hint="Chọn một mẫu có sẵn, tải hình của bạn lên hoặc mô tả hình bạn muốn.">
                {ofService.length > 0 && (
                  <TemplateGrid title="Mẫu áo in hình" templates={ofService} selected={values.templateId}
                    onSelect={t => edit(applyTemplate(values, values.templateId === t.id ? undefined : t))} />
                )}
                <FilePick label="Tải hình in của bạn" file={values.art}
                  onPick={file => set({ art: { name: file.name, file } })} onClear={() => set({ art: undefined })} />
                {values.art && values.templateId && (
                  <p className="text-xs text-muted-foreground">Hình bạn tải lên sẽ thay hình của mẫu.</p>
                )}
                <FieldLabel>
                  <span>{values.art || values.templateId ? 'Muốn chỉnh gì ở hình? (không bắt buộc)' : 'Mô tả hình bạn muốn'}</span>
                  <Textarea rows={2} maxLength={2000} value={values.description} onChange={e => set({ description: e.target.value })}
                    placeholder="Ví dụ: con mèo đội mũ ngồi trong cốc cà phê, màu pastel" />
                </FieldLabel>
                {!values.art && (
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold">Kiểu hình</p>
                    <Chips label="Kiểu hình" options={IMAGE_STYLES} value={values.imageStyle} onChange={v => set({ imageStyle: v })} />
                  </div>
                )}
              </Section>
              <Section n={++n} title="Vị trí in" done>
                <Chips label="Vị trí in" options={PLACEMENTS} value={values.placement} onChange={v => set({ placement: v })} />
              </Section>
              <Section n={++n} title="Màu áo" done={!!values.colourId}>
                {product && <ColourGrid product={product} value={values.colourId} onChange={id => set({ colourId: id })} />}
              </Section>
              <Section n={++n} title="Chữ và mặt sau" done>
                <FieldLabel>
                  <span>Chữ in kèm hình (không bắt buộc)</span>
                  <Input maxLength={300} value={values.text} onChange={e => set({ text: e.target.value })} placeholder="Ví dụ: 12A1 - Mãi bên nhau" />
                </FieldLabel>
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold">Mặt sau</p>
                  <Chips label="Mặt sau" value={values.backPrint} onChange={v => set({ backPrint: v })}
                    options={[{ value: 'plain', label: 'Để trơn' }, { value: 'printed', label: 'Có in' }]} />
                </div>
                {values.backPrint === 'printed' && (
                  <FieldLabel>
                    <span>Mặt sau in gì?</span>
                    <Input maxLength={300} value={values.backText} onChange={e => set({ backText: e.target.value })} placeholder="Ví dụ: chữ CLASS OF 2026 nhỏ giữa lưng" />
                  </FieldLabel>
                )}
              </Section>
            </>
          ) : (
            <>
              <Section n={++n} title="Mẫu áo" done={values.pattern === 'template' ? !!values.templateId : values.pattern === 'custom-description' ? !!values.patternText.trim() : !!values.reference}>
                <Chips label="Cách chọn mẫu" value={values.pattern} onChange={v => set({ pattern: v })}
                  options={[
                    { value: 'template', label: 'Chọn mẫu có sẵn' },
                    { value: 'custom-description', label: 'Tự mô tả' },
                    { value: 'custom-image', label: 'Gửi ảnh áo mẫu' },
                  ]} />
                {values.pattern === 'template' && (
                  <TemplateGrid title={`Tất cả mẫu ${services[service].toLowerCase()}`} templates={ofService} selected={values.templateId}
                    onSelect={t => set({ templateId: values.templateId === t.id ? '' : t.id })} />
                )}
                {values.pattern === 'custom-description' && (
                  <FieldLabel>
                    <span>Mô tả mẫu áo</span>
                    <Textarea rows={3} maxLength={2000} value={values.patternText} onChange={e => set({ patternText: e.target.value })}
                      placeholder="Ví dụ: thân xanh đậm, hai sọc trắng chéo từ vai, tay áo viền vàng" />
                  </FieldLabel>
                )}
                {values.pattern === 'custom-image' && (
                  <FilePick label="Tải ảnh áo mẫu" file={values.reference}
                    onPick={file => set({ reference: { name: file.name, file } })} onClear={() => set({ reference: undefined })} />
                )}
              </Section>
              <Section n={++n} title="Logo" done>
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold">Logo</p>
                  <Chips label="Logo" value={values.logo} onChange={v => set({ logo: v })}
                    options={[
                      { value: 'none', label: 'Không dùng logo' },
                      { value: 'generate', label: 'Nhờ AI tạo logo' },
                      { value: 'upload', label: 'Tải logo có sẵn' },
                    ]} />
                </div>
                {values.logo === 'generate' && (
                  <FieldLabel>
                    <span>Logo có hình gì, màu gì?</span>
                    <Input maxLength={300} value={values.logoBrief} onChange={e => set({ logoBrief: e.target.value })} placeholder="Ví dụ: đầu sói xám, viền vàng" />
                    <span className="text-xs text-muted-foreground">Logo chỉ có hình. Muốn có chữ trong logo, hãy ghi chữ đó trong ngoặc kép, ví dụ: đầu sói, chữ &quot;SÓI XÁM&quot;.</span>
                  </FieldLabel>
                )}
                {values.logo === 'upload' && (
                  <FilePick label="Tải logo lên" file={values.logoFile}
                    onPick={file => set({ logoFile: { name: file.name, file } })} onClear={() => set({ logoFile: undefined })} />
                )}
                {values.logo !== 'none' && (
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold">Vị trí logo</p>
                    <Chips label="Vị trí logo" options={LOGO_POSITIONS} value={values.logoPosition} onChange={v => set({ logoPosition: v })} />
                  </div>
                )}
              </Section>
              <Section n={++n} title="Tên và số sau lưng" done={missingItems(values).every(m => !/Tên mẫu|Số áo|dòng/.test(m))}
                hint="Đây là tên và số để xem thử trên mẫu. Tên và số của từng người bạn nhập ở bước sau.">
                <Chips label="In sau lưng" options={BACK_CHOICES} value={values.back} onChange={v => set({ back: v })} />
                <div className="grid gap-3 sm:grid-cols-2">
                  {printsName(values.back) && (
                    <FieldLabel>
                      <span>Tên mẫu</span>
                      <Input maxLength={40} value={values.sampleName} onChange={e => set({ sampleName: e.target.value })} placeholder="Ví dụ: MINH ANH" />
                    </FieldLabel>
                  )}
                  {printsNumber(values.back) && (
                    <FieldLabel>
                      <span>Số áo mẫu</span>
                      <Input inputMode="numeric" maxLength={3} value={values.sampleNumber}
                        onChange={e => set({ sampleNumber: e.target.value.replace(/\D/g, '') })} placeholder="10" />
                    </FieldLabel>
                  )}
                </div>
                {printsName(values.back) && [...values.sampleName.trim()].length > LONG_NAME && (
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold">Tên dài: in mấy dòng?</p>
                    <Chips label="Số dòng cho tên dài" value={values.nameLines} onChange={v => set({ nameLines: v })}
                      options={[{ value: '1', label: 'Một dòng' }, { value: '2', label: 'Hai dòng' }]} />
                  </div>
                )}
                {(values.back !== 'none' || values.text.trim()) && (
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold">Kiểu chữ</p>
                    <Chips label="Kiểu chữ" value={FONTS.includes(values.font) ? values.font : ''} onChange={v => set({ font: v })}
                      options={FONTS.map(f => ({ value: f, label: f }))} />
                    <Input aria-label="Hoặc nhập tên font" maxLength={60} value={FONTS.includes(values.font) ? '' : values.font}
                      onChange={e => set({ font: e.target.value || FONTS[0] })} placeholder="Hoặc nhập tên font bạn thích" className="max-w-xs" />
                  </div>
                )}
              </Section>
            </>
          )}
          <Section n={++n} title="Ghi chú" done={!!values.notes.trim()}>
            <Textarea aria-label="Ghi chú cho thiết kế" rows={3} maxLength={2000} value={values.notes} onChange={e => set({ notes: e.target.value })}
              placeholder={team ? 'Ví dụ: viền cổ màu trắng, chữ ngực nhỏ hơn' : 'Ví dụ: hình to hơn, tông màu ấm'} />
          </Section>
        </div>

        <aside aria-label="Áo của bạn" className="space-y-4 lg:sticky lg:top-20">
          <div className="overflow-hidden rounded-md border border-border bg-card">
            <div className="aspect-square bg-surface-stone">
              {previewSrc ? (
                <img src={previewSrc} alt={artUrl ? 'Hình bạn vừa chọn' : template?.name ?? 'Ảnh áo mẫu'} className="size-full object-contain" />
              ) : (
                <ColouredShirtPreview shirtType={service} colourHex={colour?.hex ?? '#f4f4f2'} />
              )}
            </div>
            <div className="space-y-1 p-4 text-sm">
              <p className="font-semibold">{services[service]}</p>
              {template && (!team || values.pattern === 'template') && <p>Mẫu: {template.name}</p>}
              <p className="text-muted-foreground">{designColour || (colour ? `Màu ${colour.name}` : 'Chưa chọn màu')}</p>
            </div>
          </div>
          <div className="rounded-md border border-border bg-card p-4 text-sm">
            <p className="text-muted-foreground">Giá dự kiến</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums" data-testid="price-from">
              {quote ? `Giá từ ${money(quote.unitPrice)}/áo` : 'Đang tính giá…'}
            </p>
            {discounts.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {discounts.map(d => `từ ${d.minQuantity} áo giảm ${d.percent}%`).join(' · ')}
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">Giá cuối theo size và số lượng ở bước 2. Đặt cọc 30% khi gửi đơn.</p>
          </div>
          <div className="rounded-md bg-surface-subtle p-4 text-xs leading-relaxed text-muted-foreground">
            Sau khi tạo mẫu, bạn xem và duyệt 3 góc: mặt trước, mặt sau và {team ? 'cận logo' : 'cận hình in'}. Mỗi góc có thể tạo lại hoặc nhờ designer sửa.
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1 text-xs">
            {error ? (
              <p role="alert" className="font-medium text-destructive">{error}</p>
            ) : missing.length ? (
              <p className={cn('truncate', triedSubmit ? 'font-medium text-destructive' : 'text-muted-foreground')} title={missing.join(', ')}>
                Còn thiếu: {missing.join(', ')}
              </p>
            ) : (
              <p className="text-muted-foreground">Đã đủ thông tin để tạo mẫu.</p>
            )}
            {user && user.role !== 'CUSTOMER' && <p className="text-destructive">Bạn cần tài khoản khách hàng để tạo mẫu.</p>}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={!!busy || !product} onClick={() => void persist(false)}>
              {busy === 'save' ? 'Đang lưu…' : 'Lưu nháp'}
            </Button>
            <Button type="button" disabled={!!busy || !product || !ready || (!!user && (user.role !== 'CUSTOMER' || missing.length > 0))}
              onClick={() => void persist(true)}>
              {primaryLabel}
            </Button>
          </div>
        </div>
      </div>

      {askLogin && !user && (
        <Modal title="Đăng nhập để tạo mẫu" close={() => setAskLogin(false)} className="max-w-md">
          <div role="group" aria-label="Đăng nhập để tạo mẫu">
            <p className="mb-3 text-sm text-muted-foreground">Bản nháp của bạn vẫn được giữ trên trình duyệt này.</p>
            <AuthForm onDone={account => {
              setUser(account);
              setAskLogin(false);
              if (account.role !== 'CUSTOMER') router.push(homeFor(account.role));
            }} />
          </div>
        </Modal>
      )}
    </div>
  );
}
