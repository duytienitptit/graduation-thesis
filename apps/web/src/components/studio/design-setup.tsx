'use client';

import { KIT_GROUPS, type KitGroup } from '@shirt-design/shared';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LogoChoices, TeamNameChoices } from '@/components/kit/kit-choices';
import { KitPair } from '@/components/kit/kit-preview';
import { ColouredShirtPreview } from '@/components/shirt-preview';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import {
  getImageUrl,
  listProducts,
  listTemplates,
  templateImageUrl,
  type DesignSession,
  type DesignTemplate,
  type Product,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { backFromAnswers } from '@/lib/back-answers';
import { OPEN_SERVICES, services, type Service } from '@/lib/studio-catalog';
import {
  applyTemplate,
  clearLocalDraft,
  emptyValues,
  handedOffKit,
  IMAGE_STYLES,
  isTeam,
  loadLocalDraft,
  PLACEMENTS,
  saveLocalDraft,
  valuesFromAnswers,
  type StudioValues,
} from '@/lib/studio-answers';
import { KIT_GROUP_LABEL, SHOP_SECTIONS, shopSection } from '@/lib/template-labels';
import { cn } from '@/lib/utils';
import { useBottomBar } from '@/lib/use-bottom-bar';
import { BackFields } from './back-fields';
import { StepBar } from './step-bar';
import { useSendDesign, type SetupGoal } from './use-send-design';
import {
  Section,
  Chips,
  FilePick,
  TemplateGrid,
  ColourGrid,
  useObjectUrl,
} from './design-setup-parts';

/**
 * Step 1 before the first image: tool panels on the left, the shirt on the right.
 * Without `session` it starts a new design (the /studio page); with one it edits that saved draft.
 */
export function DesignSetup({
  service: initialService,
  templateId: initialTemplate,
  session,
  withDesigner = false,
  notice,
  onReady,
}: {
  service?: Service;
  templateId?: string;
  session?: DesignSession;
  /** Makes "Nhờ designer" the main button. */
  withDesigner?: boolean;
  /** Shown under the title, e.g. that answering again makes a new design. */
  notice?: ReactNode;
  /** Called with the session id once the draft is saved or its answers are sent. */
  onReady: (sessionId: string, goal: SetupGoal) => void;
}) {
  const { user, ready } = useApp();
  const [values, setValues] = useState<StudioValues | null>(() => {
    if (session) {
      const spec = session.specSnapshot;
      return valuesFromAnswers(
        spec.product.shirtType as Service,
        session.answers,
        spec.colourFromDesign ? '' : spec.colour.id,
      );
    }
    return (
      handedOffKit(initialTemplate) ??
      (initialService ? emptyValues(initialService, initialTemplate) : null)
    );
  });
  const [restored, setRestored] = useState(false);
  const [products, setProducts] = useState<Product[]>();
  const [templates, setTemplates] = useState<DesignTemplate[]>();
  const [catalogError, setCatalogError] = useState('');
  // The kits the picker lists; until the customer chooses, those like the chosen kit.
  const [pickedGroup, setPickedGroup] = useState<KitGroup>();
  // Only a draft the customer changed is worth keeping in the browser.
  const touched = useRef(!session && !!handedOffKit(initialTemplate));
  const bottomBar = useBottomBar<HTMLDivElement>();
  const edit = (next: StudioValues | ((current: StudioValues | null) => StudioValues | null)) => {
    touched.current = true;
    setValues(next);
  };

  const service = values?.service;
  const product = products?.find((p) => p.shirtType === service);
  const ofService = useMemo(
    () => templates?.filter((t) => t.shirtType === service && t.image) ?? [],
    [templates, service],
  );
  const template = ofService.find((t) => t.id === values?.templateId);
  const team = service ? isTeam(service) : false;
  const { send, busy, error, missing, triedSend, setTriedSend, loginDialog } = useSendDesign({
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
  const applied = useRef(!session && !!handedOffKit(initialTemplate));
  useEffect(() => {
    if (applied.current || !templates || session || !initialTemplate) return;
    applied.current = true;
    const chosen = templates.find((t) => t.id === initialTemplate);
    setValues((current) => (current && chosen ? applyTemplate(current, chosen) : current));
  }, [templates, session, initialTemplate]);

  // A guest's earlier draft for the same start point comes back from this browser.
  useEffect(() => {
    if (session || handedOffKit(initialTemplate)) return;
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

  const artUrl = useObjectUrl(values?.art?.file);
  const referenceUrl = useObjectUrl(values?.reference?.file);
  const pickedLogo = useObjectUrl(values?.logoFile?.file);
  // A saved draft only has the logo's file id, so its picture comes from the API.
  const savedLogoId = values?.logoFile?.file ? undefined : values?.logoFile?.id;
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

  if (!values || !service) {
    return (
      <div className="mx-auto max-w-3xl py-6">
        <StepBar current={0} />
        <h1 className="font-display text-2xl sm:text-3xl">Bạn muốn thiết kế loại áo nào?</h1>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {OPEN_SERVICES.map((type) => (
            <Button
              key={type}
              type="button"
              variant="outline"
              size="lg"
              className="h-16"
              onClick={() => edit(emptyValues(type))}
            >
              {services[type]}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  const set = (patch: Partial<StudioValues>) =>
    edit((current) => (current ? { ...current, ...patch } : current));
  // Team kits take their colours from the design: the template, the description or the reference image.
  const designColour = team
    ? ({
        template: 'Màu theo mẫu đã chọn',
        'custom-description': 'Màu theo mô tả của bạn',
        'custom-image': 'Màu theo ảnh áo mẫu',
      }[values.pattern] ?? 'Màu theo thiết kế')
    : '';
  const colour = product?.colours.find((c) => c.id === values.colourId);
  const previewSrc =
    artUrl ||
    referenceUrl ||
    (template && (team ? values.pattern === 'template' : true) ? templateImageUrl(template) : null);
  // A kit from the gallery shows both sides, with the logo and team name placed on it.
  const kit = team && values.pattern === 'template' && template?.backImage ? template : null;
  const ownStyle = !!kit?.kitGroup;
  const national = kit?.kitGroup === 'national';
  const kitGroup = pickedGroup ?? kit?.kitGroup ?? 'national';
  function changeService(next: Service) {
    if (next === service) return;
    edit(emptyValues(next));
    setTriedSend(false);
  }

  const cannotSend =
    !!busy || !product || !ready || (!!user && (user.role !== 'CUSTOMER' || missing.length > 0));
  const primaryLabel =
    busy === 'generate'
      ? 'Đang tạo…'
      : user
        ? kit?.kitGroup
          ? 'Thiết kế với AI'
          : 'Tạo mẫu đầu tiên'
        : 'Đăng nhập để tạo mẫu';

  return (
    <div className="mx-auto max-w-6xl pb-32">
      <StepBar current={0} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl">
            Thiết kế {services[service].toLowerCase()}
          </h1>
        </div>
        {!session && (
          <Chips
            label="Loại áo"
            value={service}
            onChange={changeService}
            options={OPEN_SERVICES.map((type) => ({
              value: type,
              label: services[type],
            }))}
          />
        )}
      </div>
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
                  emptyValues(service),
                  templates?.find((t) => t.id === initialTemplate && t.shirtType === service),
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
          {!team ? (
            <>
              <Section title="Hình in">
                {ofService.length > 0 && (
                  <TemplateGrid
                    title="Mẫu áo in hình"
                    templates={ofService}
                    selected={values.templateId}
                    onSelect={(t) =>
                      edit(applyTemplate(values, values.templateId === t.id ? undefined : t))
                    }
                  />
                )}
                <FilePick
                  label="Tải hình in của bạn"
                  file={values.art}
                  onPick={(file) => set({ art: { name: file.name, file } })}
                  onClear={() => set({ art: undefined })}
                />
                {values.art && values.templateId && (
                  <p className="text-xs text-muted-foreground">
                    Hình bạn tải lên sẽ thay hình của mẫu.
                  </p>
                )}
                <FieldLabel>
                  <span>
                    {values.art || values.templateId
                      ? 'Muốn chỉnh gì ở hình? (không bắt buộc)'
                      : 'Mô tả hình bạn muốn'}
                  </span>
                  <Textarea
                    rows={2}
                    maxLength={2000}
                    value={values.description}
                    onChange={(e) => set({ description: e.target.value })}
                    placeholder="Ví dụ: con mèo đội mũ ngồi trong cốc cà phê, màu pastel"
                  />
                </FieldLabel>
                {!values.art && (
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold">Kiểu hình</p>
                    <Chips
                      label="Kiểu hình"
                      options={IMAGE_STYLES}
                      value={values.imageStyle}
                      onChange={(v) => set({ imageStyle: v })}
                    />
                  </div>
                )}
              </Section>
              <Section title="Vị trí in">
                <Chips
                  label="Vị trí in"
                  options={PLACEMENTS}
                  value={values.placement}
                  onChange={(v) => set({ placement: v })}
                />
              </Section>
              <Section title="Màu áo">
                {product && (
                  <ColourGrid
                    product={product}
                    value={values.colourId}
                    onChange={(id) => set({ colourId: id })}
                  />
                )}
              </Section>
              <Section title="Chữ">
                <FieldLabel>
                  <span>Chữ in kèm hình (không bắt buộc)</span>
                  <Input
                    maxLength={300}
                    value={values.text}
                    onChange={(e) => set({ text: e.target.value })}
                    placeholder="Ví dụ: 12A1 - Mãi bên nhau"
                  />
                </FieldLabel>
              </Section>
            </>
          ) : (
            <>
              <Section title="Mẫu áo">
                <Chips
                  label="Cách chọn mẫu"
                  value={values.pattern}
                  onChange={(v) => set({ pattern: v })}
                  options={[
                    { value: 'template', label: 'Chọn mẫu có sẵn' },
                    { value: 'custom-description', label: 'Tự mô tả' },
                    { value: 'custom-image', label: 'Gửi ảnh áo mẫu' },
                  ]}
                />
                {values.pattern === 'template' && ofService.some((t) => t.kitGroup) && (
                  <Chips
                    label="Nhóm mẫu"
                    value={kitGroup}
                    onChange={setPickedGroup}
                    options={KIT_GROUPS.map((group) => ({
                      value: group,
                      label: KIT_GROUP_LABEL[group],
                    }))}
                  />
                )}
                {values.pattern === 'template' && (
                  <TemplateGrid
                    key={kitGroup}
                    title={SHOP_SECTIONS.find((s) => s.type === kitGroup)!.title}
                    templates={ofService.filter((t) => shopSection(t) === kitGroup)}
                    selected={values.templateId}
                    onSelect={(t) => set({ templateId: values.templateId === t.id ? '' : t.id })}
                  />
                )}
                {values.pattern === 'custom-description' && (
                  <FieldLabel>
                    <span>Mô tả mẫu áo</span>
                    <Textarea
                      rows={3}
                      maxLength={2000}
                      value={values.patternText}
                      onChange={(e) => set({ patternText: e.target.value })}
                      placeholder="Ví dụ: thân xanh đậm, hai sọc trắng chéo từ vai, tay áo viền vàng"
                    />
                  </FieldLabel>
                )}
                {values.pattern === 'custom-image' && (
                  <FilePick
                    label="Tải ảnh áo mẫu"
                    file={values.reference}
                    onPick={(file) => set({ reference: { name: file.name, file } })}
                    onClear={() => set({ reference: undefined })}
                  />
                )}
              </Section>
              {!national && (
                <>
                  <Section title="Logo">
                    <LogoChoices values={values} set={set} ownStyle={ownStyle} />
                  </Section>
                  <Section
                    title="Tên đội"
                    hint={
                      kit
                        ? undefined
                        : 'Đây là mặt trước. Tên và số sau lưng bạn chọn ở phần Mặt sau, sau khi chọn mẫu.'
                    }
                  >
                    <TeamNameChoices values={values} set={set} ownStyle={ownStyle} />
                  </Section>
                </>
              )}
              {kit && (
                <Section title={national ? 'Tên và số' : 'Mặt sau'}>
                  <BackFields
                    team
                    ownStyle={ownStyle}
                    values={values.back ?? backFromAnswers({})}
                    onChange={(back) => set({ back })}
                  />
                </Section>
              )}
            </>
          )}
          {!team && (
            <Section
              title="Ghi chú"
              hint="Đây là mặt trước. Mặt sau bạn thiết kế sau khi chọn mẫu."
            >
              <Textarea
                aria-label="Ghi chú cho thiết kế"
                rows={3}
                maxLength={2000}
                value={values.notes}
                onChange={(e) => set({ notes: e.target.value })}
                placeholder="Ví dụ: hình to hơn, tông màu ấm"
              />
            </Section>
          )}
        </div>

        <aside
          aria-label="Áo của bạn"
          className={cn('space-y-4 lg:sticky lg:top-20', kit && 'max-lg:order-first')}
        >
          <div className="overflow-hidden rounded-md border border-border bg-card">
            <div className="aspect-square bg-surface-stone">
              {kit ? (
                <KitPair
                  template={kit}
                  print={{ ...values, logoUrl: pickedLogo || savedLogo || undefined }}
                  sample
                  eager
                  className="size-full"
                />
              ) : previewSrc ? (
                <img
                  src={previewSrc}
                  alt={artUrl ? 'Hình bạn vừa chọn' : (template?.name ?? 'Ảnh áo mẫu')}
                  className="size-full object-contain"
                />
              ) : (
                <ColouredShirtPreview shirtType={service} colourHex={colour?.hex ?? '#f4f4f2'} />
              )}
            </div>
            <div className="space-y-1 p-4 text-sm">
              <p className="font-semibold">{services[service]}</p>
              {template && (!team || values.pattern === 'template') && <p>Mẫu: {template.name}</p>}
              <p className="text-muted-foreground">
                {designColour || (colour ? `Màu ${colour.name}` : 'Chưa chọn màu')}
              </p>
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
              <p className="text-muted-foreground">Đã đủ thông tin để tạo mẫu.</p>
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
              variant={withDesigner ? 'default' : 'outline'}
              className={cn(withDesigner && 'order-last')}
              disabled={cannotSend}
              onClick={() => void send('designer')}
            >
              {busy === 'designer' ? 'Đang gửi…' : 'Nhờ designer'}
            </Button>
            <Button
              type="button"
              variant={withDesigner ? 'outline' : 'default'}
              disabled={cannotSend}
              onClick={() => void send('generate')}
            >
              {primaryLabel}
            </Button>
          </div>
        </div>
      </div>

      {loginDialog}
    </div>
  );
}
