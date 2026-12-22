'use client';

import { Eye, EyeOff, ImageOff, Pencil, Search } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Empty, Loading, PageTitle, useAction, useLoad } from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  KIT_CUTS,
  KIT_SLEEVES,
  type KitColour,
  type PrintedColour,
  PRINTED_COLOURS,
  type KitCut,
  type KitGroup,
  type KitSleeve,
} from '@shirt-design/shared';
import {
  AdminTemplate,
  createTemplate,
  listAdminTemplates,
  replaceTemplateBack,
  replaceTemplateImage,
  TemplateFields,
  updateTemplate,
} from '@/lib/admin-api';
import { apiUrl } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import {
  KIT_COLOUR_LABEL,
  KIT_COLOUR_TAGS,
  KIT_CUT_LABEL,
  KIT_GROUP_LABEL,
  KIT_SLEEVE_LABEL,
  matchesWords,
  OCCASION_LABEL,
  OCCASIONS,
  STYLE_LABEL,
  STYLES,
} from '@/lib/template-labels';

type ShirtType = AdminTemplate['shirtType'];

const SHIRT_TYPES: [ShirtType, string][] = [
  ['PRINTED', 'Áo in hình'],
  ['FOOTBALL', 'Áo đá bóng'],
];
const SHIRT_LABEL = Object.fromEntries(SHIRT_TYPES) as Record<ShirtType, string>;

const MAX_IMAGE = 10 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** What choosing a group does for the customer. */
const GROUP_HELP: Record<KitGroup | 'none', string> = {
  national: 'Khách chỉ đổi tên và số. Ảnh mặt sau cần có tên và số mẫu.',
  custom: 'Khách đổi logo, tên đội, tên và số. Ảnh cần có sẵn chữ mẫu ở hai mặt.',
  none: 'Khách tự chọn kiểu chữ. Mẫu nằm trong mục Tự thiết kế.',
};

type Shown = 'all' | 'active' | 'hidden';
type PreviewInk = 'light' | 'dark' | 'none';

const isKit = (type: ShirtType) => type !== 'PRINTED';

/** The live preview's setting, read back from a kit's saved zones. */
const inkOf = (template: AdminTemplate | null): PreviewInk =>
  !template?.zones ? 'none' : template.zones.ink === '#ffffff' ? 'light' : 'dark';

function Templates() {
  const { data, error, reload } = useLoad(listAdminTemplates, []);
  const [type, setType] = useState<ShirtType | 'ALL'>('ALL');
  const [shown, setShown] = useState<Shown>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<AdminTemplate | null | undefined>(undefined);
  const { notify } = useApp();
  const toggle = useAction();

  const matches = useMemo(() => {
    return (data ?? []).filter(
      (t) =>
        (shown === 'all' || (shown === 'active') === t.active) &&
        matchesWords(`${t.name} ${t.detail} ${t.id}`, search),
    );
  }, [data, search, shown]);
  const count = (key: ShirtType) => matches.filter((t) => t.shirtType === key).length;

  async function setActive(template: AdminTemplate, active: boolean) {
    const ok = await toggle.run(() => updateTemplate(template.id, { active }));
    if (ok) {
      notify(active ? `Đã hiện lại mẫu “${template.name}”.` : `Đã ẩn mẫu “${template.name}”.`);
      reload();
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Mẫu áo"
        text="Mẫu khách chọn ở thư viện. Mẫu đã ẩn không còn cho chọn, nhưng bản nháp đã dùng nó vẫn giữ nguyên."
      >
        <Button onClick={() => setEditing(null)}>Thêm mẫu</Button>
      </PageTitle>

      <div className="mb-6 grid gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo loại áo">
          {(['ALL', ...SHIRT_TYPES.map(([key]) => key)] as const).map((key) => (
            <Button
              key={key}
              size="sm"
              variant={type === key ? 'default' : 'outline'}
              aria-pressed={type === key}
              onClick={() => setType(key)}
            >
              {key === 'ALL' ? 'Tất cả' : SHIRT_LABEL[key]}
              <span className="tabular-nums">
                {data ? (key === 'ALL' ? matches.length : count(key)) : '—'}
              </span>
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="relative min-w-0 flex-1 basis-64">
            <span className="sr-only">Tìm mẫu theo tên</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              className="pl-10"
              value={search}
              maxLength={80}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên mẫu…"
            />
          </label>
          <div className="w-full sm:w-52">
            <Select
              aria-label="Lọc theo trạng thái"
              value={shown}
              onChange={(e) => setShown(e.target.value as Shown)}
            >
              <option value="all">Đang hiện và đã ẩn</option>
              <option value="active">Chỉ mẫu đang hiện</option>
              <option value="hidden">Chỉ mẫu đã ẩn</option>
            </Select>
          </div>
        </div>
      </div>

      {toggle.error && <ErrorNote className="mb-4">{toggle.error}</ErrorNote>}
      <Loading error={error} data={data} />
      {data && !matches.length && <Empty>Không có mẫu nào khớp bộ lọc.</Empty>}

      <div className="grid gap-12">
        {SHIRT_TYPES.filter(([key]) => (type === 'ALL' || type === key) && count(key) > 0).map(
          ([key, label]) => (
            <section key={key} aria-labelledby={`templates-${key}`}>
              <div className="mb-4 flex items-end justify-between gap-3">
                <h2 id={`templates-${key}`} className="text-xl font-medium">
                  {label}
                </h2>
                <span className="text-sm tabular-nums text-muted-foreground">{count(key)} mẫu</span>
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                {matches
                  .filter((t) => t.shirtType === key)
                  .map((t) => (
                    <TemplateCard
                      key={t.id}
                      template={t}
                      busy={toggle.busy}
                      edit={() => setEditing(t)}
                      setActive={(active) => setActive(t, active)}
                    />
                  ))}
              </ul>
            </section>
          ),
        )}
      </div>

      {editing !== undefined && (
        <TemplateForm
          template={editing}
          close={() => setEditing(undefined)}
          done={(message) => {
            setEditing(undefined);
            notify(message);
            reload();
          }}
        />
      )}
    </div>
  );
}

function TemplateCard({
  template: t,
  busy,
  edit,
  setActive,
}: {
  template: AdminTemplate;
  busy: boolean;
  edit: () => void;
  setActive: (active: boolean) => void;
}) {
  return (
    <li className="grid content-start gap-3" data-testid="admin-template">
      <div className="relative aspect-square overflow-hidden rounded-md bg-surface-stone">
        {t.image ? (
          <div className={`flex size-full ${t.active ? '' : 'opacity-45 grayscale'}`}>
            {[t.image, t.backImage].map(
              (src, i) =>
                src && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={i}
                    src={`${apiUrl}${src}`}
                    alt={i === 0 ? t.name : `${t.name}, mặt sau`}
                    loading="lazy"
                    className={`h-full min-w-0 flex-1 ${isKit(t.shirtType) ? 'object-contain' : 'object-cover'}`}
                  />
                ),
            )}
          </div>
        ) : (
          <span className="grid size-full place-items-center text-muted-foreground">
            <ImageOff aria-hidden className="size-6" />
            <span className="sr-only">Chưa có ảnh</span>
          </span>
        )}
        {!t.active && (
          <span className="absolute top-2 left-2">
            <Badge>Đã ẩn</Badge>
          </span>
        )}
      </div>
      <div className="min-w-0">
        <h3 className="truncate font-medium" title={t.name}>
          {t.name}
        </h3>
        {t.detail && (
          <p className="mt-0.5 truncate text-sm text-muted-foreground" title={t.detail}>
            {t.detail}
          </p>
        )}
        <p className="mt-0.5 text-xs text-muted-foreground">
          {STYLE_LABEL[t.style] ?? t.style} ·{' '}
          {t.occasions.map((o) => OCCASION_LABEL[o] ?? o).join(', ')}
        </p>
        {(t.kitGroup || t.colour || t.cut || t.sleeve) && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[
              t.kitGroup && KIT_GROUP_LABEL[t.kitGroup],
              t.colour &&
                (PRINTED_COLOURS.find((c) => t.shirtType === 'PRINTED' && c.id === t.colour)
                  ?.name ??
                  KIT_COLOUR_LABEL[t.colour] ??
                  t.colour),
              t.cut && KIT_CUT_LABEL[t.cut],
              t.sleeve && KIT_SLEEVE_LABEL[t.sleeve],
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={edit} aria-label={`Sửa mẫu ${t.name}`}>
          <Pencil aria-hidden />
          Sửa
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => setActive(!t.active)}
          aria-label={`${t.active ? 'Ẩn' : 'Hiện'} mẫu ${t.name}`}
        >
          {t.active ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {t.active ? 'Ẩn' : 'Hiện'}
        </Button>
      </div>
    </li>
  );
}

function TemplateForm({
  template,
  close,
  done,
}: {
  template: AdminTemplate | null;
  close: () => void;
  done: (message: string) => void;
}) {
  const [shirtType, setShirtType] = useState<ShirtType>(template?.shirtType ?? 'PRINTED');
  const [fields, setFields] = useState<TemplateFields>({
    name: template?.name ?? '',
    detail: template?.detail ?? '',
    occasions: template?.occasions ?? [],
    style: template?.style ?? 'bold',
    promptHint: template?.promptHint ?? '',
  });
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<File | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [colour, setColour] = useState<KitColour | PrintedColour | ''>(template?.colour ?? '');
  const [cut, setCut] = useState<KitCut | ''>(template?.cut ?? '');
  const [sleeve, setSleeve] = useState<KitSleeve | ''>(template?.sleeve ?? '');
  const [group, setGroup] = useState<KitGroup | 'none'>(
    template ? (template.kitGroup ?? 'none') : 'custom',
  );
  const [previewInk, setPreviewInk] = useState<PreviewInk>(inkOf(template));
  const kit = isKit(shirtType);
  const football = shirtType === 'FOOTBALL';
  // A kit in a group shows its own sample text, so code draws nothing on it.
  const grouped = football && group !== 'none';
  // Both sides show the same sample name and number, so a new front needs its own back.
  const needsNewBack = grouped && !!template && !!image && !backImage;
  const { busy, error, run, setError } = useAction();

  // The chosen picture shows before it is sent; its address is freed when it changes.
  useEffect(() => {
    if (!image) return setPreview(null);
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  useEffect(() => {
    if (!backImage) return setBackPreview(null);
    const url = URL.createObjectURL(backImage);
    setBackPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [backImage]);

  const set = (patch: Partial<TemplateFields>) =>
    setFields((current) => ({ ...current, ...patch }));
  const toggleOccasion = (value: string) =>
    set({
      occasions: fields.occasions.includes(value)
        ? fields.occasions.filter((o) => o !== value)
        : [...fields.occasions, value],
    });

  function pick(file: File | undefined, setFile: (file: File | null) => void = setImage) {
    setError(null);
    if (!file) return setFile(null);
    if (!IMAGE_TYPES.includes(file.type))
      return setError('Chỉ nhận ảnh PNG, JPG hoặc WebP. Hãy chọn tệp khác.');
    if (file.size > MAX_IMAGE) return setError('Ảnh lớn hơn 10 MB. Hãy chọn ảnh nhỏ hơn.');
    setFile(file);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!fields.occasions.length) return setError('Chọn ít nhất một dịp cho mẫu.');
    if (!template && !image) return setError('Mẫu mới cần một ảnh.');
    if (!colour) return setError(kit ? 'Chọn màu chính của bộ áo.' : 'Chọn màu áo trong ảnh mẫu.');
    if (grouped && !backImage && !template?.backImage)
      return setError('Nhóm áo này cần cả ảnh mặt sau, có tên và số mẫu.');
    if (needsNewBack) return setError('Đổi ảnh mặt trước thì chọn cả ảnh mặt sau mới.');
    const clean: TemplateFields = {
      ...fields,
      name: fields.name.trim(),
      detail: fields.detail.trim(),
      promptHint: fields.promptHint.trim(),
      colour,
    };
    if (kit) {
      if (cut) clean.cut = cut;
      if (sleeve) clean.sleeve = sleeve;
      if (football) clean.kitGroup = group;
      // Only when it changed, so custom zones stay.
      if (!grouped && (!template || previewInk !== inkOf(template))) clean.previewInk = previewInk;
    }
    const ok = await run(async () => {
      if (!template) return createTemplate(shirtType, clean, image!, backImage);
      // The back goes first: the API refuses a group, or a new front, that leaves a kit without one.
      if (backImage) await replaceTemplateBack(template.id, backImage);
      await updateTemplate(template.id, clean);
      if (image) await replaceTemplateImage(template.id, image);
    });
    if (ok)
      done(template ? `Đã lưu mẫu “${clean.name}”.` : `Đã thêm mẫu “${clean.name}” vào thư viện.`);
  }

  const backCurrent =
    backPreview ?? (template?.backImage ? `${apiUrl}${template.backImage}` : null);
  const current = preview ?? (template?.image ? `${apiUrl}${template.image}` : null);

  return (
    <Modal
      title={template ? `Sửa mẫu ${template.name}` : 'Thêm mẫu'}
      close={close}
      className="sm:max-w-2xl"
    >
      <form onSubmit={submit} className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-[11rem_1fr]">
          {/* minmax(0,1fr): the file field's own width must not widen the picture past its column. */}
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2 max-sm:mx-auto max-sm:w-48">
            <div className="aspect-square overflow-hidden rounded-md bg-surface-stone">
              {current ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={current}
                  alt=""
                  className={`size-full ${kit ? 'object-contain' : 'object-cover'}`}
                />
              ) : (
                <span className="grid size-full place-items-center px-4 text-center text-xs text-muted-foreground">
                  Chưa chọn ảnh
                </span>
              )}
            </div>
            <label className="grid gap-1.5 text-sm font-semibold">
              {template ? 'Đổi ảnh' : 'Ảnh mẫu *'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="w-full min-w-0 text-xs font-normal file:mr-2 file:rounded-full file:border file:border-border-strong file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium"
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              PNG, JPG hoặc WebP, tối đa 10 MB.{' '}
              {kit ? 'Ảnh dọc 3:4 đẹp nhất.' : 'Ảnh vuông đẹp nhất.'}
            </p>
            {needsNewBack ? (
              <p className="text-xs text-muted-foreground" data-testid="kit-front-note">
                Đổi ảnh mặt trước thì chọn cả ảnh mặt sau mới ở bên dưới.
              </p>
            ) : (
              kit &&
              template?.zones &&
              image && (
                <p className="text-xs text-muted-foreground" data-testid="kit-front-note">
                  Hãy tắt xem thử logo nếu ảnh mới không cùng khung với ảnh cũ. Ảnh mặt sau đi kèm
                  ảnh cũ sẽ không còn được hiện.
                </p>
              )
            )}
            {kit && (
              <>
                <div className="mt-2 aspect-square overflow-hidden rounded-md bg-surface-stone">
                  {backCurrent ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={backCurrent} alt="" className="size-full object-contain" />
                  ) : (
                    <span className="grid size-full place-items-center px-4 text-center text-xs text-muted-foreground">
                      Chưa có ảnh mặt sau
                    </span>
                  )}
                </div>
                <label className="grid gap-1.5 text-sm font-semibold">
                  Ảnh mặt sau
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="w-full min-w-0 text-xs font-normal file:mr-2 file:rounded-full file:border file:border-border-strong file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium"
                    onChange={(e) => pick(e.target.files?.[0], setBackImage)}
                  />
                </label>
              </>
            )}
          </div>

          <div className="grid min-w-0 content-start gap-4">
            <FieldLabel>
              Tên mẫu *
              <Input
                required
                minLength={2}
                maxLength={80}
                value={fields.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </FieldLabel>
            <FieldLabel>
              Dòng phụ trên thẻ
              <Input
                maxLength={80}
                value={fields.detail}
                onChange={(e) => set({ detail: e.target.value })}
                placeholder="Ví dụ: Hài hước · Mèo lười"
              />
            </FieldLabel>
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldLabel>
                Loại áo
                {template ? (
                  <span className="flex h-11 items-center text-[0.9375rem] font-normal text-muted-foreground">
                    {SHIRT_LABEL[template.shirtType]}
                  </span>
                ) : (
                  <Select
                    value={shirtType}
                    onChange={(e) => {
                      setShirtType(e.target.value as ShirtType);
                      setColour('');
                    }}
                  >
                    {SHIRT_TYPES.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </Select>
                )}
              </FieldLabel>
              <FieldLabel>
                Phong cách
                <Select value={fields.style} onChange={(e) => set({ style: e.target.value })}>
                  {STYLES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </FieldLabel>
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 text-sm font-semibold">Dịp phù hợp *</legend>
              <div className="flex flex-wrap gap-2">
                {OCCASIONS.map(([value, label]) => {
                  const on = fields.occasions.includes(value);
                  return (
                    <label
                      key={value}
                      className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/30 ${
                        on
                          ? 'border-foreground bg-foreground text-background'
                          : 'border-border-strong hover:border-foreground'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={on}
                        onChange={() => toggleOccasion(value)}
                      />
                      {label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {!kit && (
              <FieldLabel>
                Màu áo trong ảnh *
                <Select
                  value={colour}
                  onChange={(e) => setColour(e.target.value as PrintedColour | '')}
                >
                  <option value="">Chọn màu…</option>
                  {PRINTED_COLOURS.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
                <span className="text-xs font-normal text-muted-foreground">
                  Khách chọn mẫu này sẽ đặt áo đúng màu này.
                </span>
              </FieldLabel>
            )}
            {kit && (
              <>
                {football && (
                  <FieldLabel>
                    Nhóm áo
                    <Select
                      value={group}
                      onChange={(e) => setGroup(e.target.value as KitGroup | 'none')}
                      aria-describedby="kit-group-help"
                    >
                      <option value="national">{KIT_GROUP_LABEL.national}</option>
                      <option value="custom">{KIT_GROUP_LABEL.custom}</option>
                      <option value="none">Áo trơn, chưa có chữ mẫu</option>
                    </Select>
                    <span id="kit-group-help" className="text-xs font-normal text-muted-foreground">
                      {GROUP_HELP[group]}
                    </span>
                  </FieldLabel>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                  <FieldLabel>
                    Màu chính *
                    <Select
                      value={colour}
                      onChange={(e) => setColour(e.target.value as KitColour | '')}
                    >
                      <option value="">Chọn màu…</option>
                      {KIT_COLOUR_TAGS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </FieldLabel>
                  <FieldLabel>
                    Dáng áo
                    <Select value={cut} onChange={(e) => setCut(e.target.value as KitCut)}>
                      {!template?.cut && <option value="">Không ghi</option>}
                      {KIT_CUTS.map((value) => (
                        <option key={value} value={value}>
                          {KIT_CUT_LABEL[value]}
                        </option>
                      ))}
                    </Select>
                  </FieldLabel>
                  <FieldLabel>
                    Kiểu tay
                    <Select value={sleeve} onChange={(e) => setSleeve(e.target.value as KitSleeve)}>
                      {!template?.sleeve && <option value="">Không ghi</option>}
                      {KIT_SLEEVES.map((value) => (
                        <option key={value} value={value}>
                          {KIT_SLEEVE_LABEL[value]}
                        </option>
                      ))}
                    </Select>
                  </FieldLabel>
                </div>
                {!grouped && (
                  <FieldLabel>
                    Xem thử logo và tên đội
                    <Select
                      value={previewInk}
                      onChange={(e) => setPreviewInk(e.target.value as PreviewInk)}
                      aria-describedby="preview-ink-help"
                    >
                      <option value="none">Không bật</option>
                      <option value="light">Bật, chữ mẫu màu trắng</option>
                      <option value="dark">Bật, chữ mẫu màu đen</option>
                    </Select>
                    <span
                      id="preview-ink-help"
                      className="text-xs font-normal text-muted-foreground"
                    >
                      Chỉ bật khi ảnh là bộ áo không người mẫu, chụp thẳng, đúng khung chuẩn 3:4;
                      bật nhầm thì logo sẽ nằm sai chỗ.
                    </span>
                  </FieldLabel>
                )}
              </>
            )}
          </div>
        </div>

        <FieldLabel>
          Mô tả cho AI *
          <Textarea
            required
            minLength={10}
            maxLength={1000}
            rows={4}
            value={fields.promptHint}
            onChange={(e) => set({ promptHint: e.target.value })}
            placeholder="A cute cartoon cat holding a paper lantern, with bold text “HELLO” below."
            aria-describedby="prompt-hint-help"
          />
          <span id="prompt-hint-help" className="text-xs font-normal text-muted-foreground">
            Viết bằng tiếng Anh: hình, bố cục, màu và chữ in trên áo. Khách không thấy phần này.
          </span>
        </FieldLabel>

        {!template && (
          <p className="text-xs text-muted-foreground">
            Các câu trả lời khác của mẫu lấy theo giá trị thường dùng của loại áo; khách vẫn đổi
            được trong lúc thiết kế.
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            Hủy
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang lưu…' : template ? 'Lưu mẫu' : 'Thêm mẫu'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Page() {
  return <RoleGate roles={['ADMIN']}>{() => <Templates />}</RoleGate>;
}
