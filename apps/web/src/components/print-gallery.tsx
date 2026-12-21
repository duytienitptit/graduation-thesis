'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRight, Search } from 'lucide-react';
import { KitPair } from '@/components/kit/kit-preview';
import type { KitGroup } from '@shirt-design/shared';
import { money, templateImageUrl, type DesignTemplate, type Occasion } from '@/lib/api';
import {
  KIT_COLOUR_LABEL,
  KIT_COLOUR_TAGS,
  KIT_CUT_LABEL,
  KIT_SLEEVE_LABEL,
  matchesWords,
  OCCASION_LABEL,
  OCCASIONS,
  SHOP_SECTIONS,
  shopSection,
  type ShopSection,
} from '@/lib/template-labels';

/** The starting price of each shirt type; a type is missing while its price is unknown. */
export type StartingPrices = Partial<Record<string, number>>;

const GRID = 'grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4';

/** A template without a picture yet keeps the plain stone plate. */
function Picture({ template, className }: { template: DesignTemplate; className: string }) {
  const src = templateImageUrl(template);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? (
    <img src={src} alt={template.name} loading="lazy" className={className} />
  ) : (
    <span role="img" aria-label={template.name} className="block aspect-square w-full" />
  );
}

/**
 * It shows on hover or keyboard focus, and always
 * on touch screens, which have no hover, but not on a phone's narrow cards, where it covers the shirt.
 */
function CardAction({ children }: { children: string }) {
  return (
    <span className="pointer-events-none absolute right-3 bottom-3 hidden sm:inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-foreground opacity-0 transition-[opacity,translate] duration-200 ease-[var(--ease-out-expo)] translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100">
      {children}
      <ArrowUpRight aria-hidden="true" className="size-4" />
    </span>
  );
}

export function PrintGallery({
  templates,
  limit,
}: {
  templates: DesignTemplate[];
  limit?: number;
}) {
  const prints = templates.filter((t) => t.shirtType === 'PRINTED');
  const visible = limit ? prints.slice(0, limit) : prints;
  return (
    <div className={GRID}>
      {visible.map((print) => (
        <Link key={print.id} href={`/studio?mau=${print.id}`} className="group block">
          <div className="relative overflow-hidden bg-surface-stone">
            <Picture
              template={print}
              className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <CardAction>Thiết kế từ mẫu này</CardAction>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold">{print.name}</h3>
              <p className="text-sm text-muted-foreground">{print.detail}</p>
            </div>
            <ArrowUpRight aria-hidden="true" className="size-5" />
          </div>
        </Link>
      ))}
    </div>
  );
}

/**
 * Team kits: front and back on one plate, then the name, the cut and the price. A card opens the
 * kit's page. A kit without a back picture shows its front alone.
 */
export function TeamKitGallery({
  templates,
  group,
  prices,
  limit,
}: {
  templates: DesignTemplate[];
  group: KitGroup;
  prices?: StartingPrices;
  limit?: number;
}) {
  const items = templates.filter((kit) => shopSection(kit) === group);
  const visible = limit ? items.slice(0, limit) : items;
  const price = prices?.FOOTBALL;

  return (
    <div className={GRID}>
      {visible.map((kit) => (
        <Link
          key={kit.id}
          href={`/gallery/${kit.id}`}
          className="group block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
        >
          <span className="relative block overflow-hidden bg-surface-stone">
            <KitPair
              template={kit}
              sample
              className="aspect-square w-full transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:scale-[1.04] motion-reduce:transform-none motion-reduce:transition-none"
            />
            <CardAction>Chọn mẫu này</CardAction>
          </span>
          <h3 className="mt-3 text-[0.9375rem] leading-snug font-medium underline-offset-4 group-hover:underline sm:text-base">
            {kit.name}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {kit.cut && kit.sleeve
              ? `${KIT_CUT_LABEL[kit.cut]}, ${KIT_SLEEVE_LABEL[kit.sleeve].toLowerCase()}`
              : kit.detail}
          </p>
          {price !== undefined && (
            <p className="mt-0.5 text-sm font-medium tabular-nums sm:text-base">
              Từ {money(price)}
            </p>
          )}
        </Link>
      ))}
    </div>
  );
}

type GalleryTab = 'ALL' | ShopSection;

/** "Tất cả" shows this many of each type; the type's own tab shows all of them. */
const PREVIEW = 8;

/** The kit filters and their names in the address. */
const KIT_FILTERS = {
  colour: { param: 'mausac', labels: KIT_COLOUR_LABEL },
  cut: { param: 'dang', labels: KIT_CUT_LABEL as Record<string, string> },
  sleeve: { param: 'tay', labels: KIT_SLEEVE_LABEL as Record<string, string> },
};
type KitFilter = keyof typeof KIT_FILTERS;
const FILTER_KEYS = Object.keys(KIT_FILTERS) as KitFilter[];
const NO_KIT_FILTER: Record<KitFilter, string> = { colour: '', cut: '', sleeve: '' };

const chip = (active: boolean, small = false) =>
  `rounded-full text-sm font-medium ${small ? 'px-3.5 py-1.5 max-sm:min-h-11' : 'px-4 py-2 max-sm:min-h-11'} ${
    active ? 'bg-foreground text-background' : 'bg-surface-subtle text-foreground hover:bg-border'
  }`;

/**
 * The gallery with its filters: shirt type and a search by name that ignores Vietnamese marks, then
 * colour, cut and sleeve for a team kit, or an occasion for the others. The filters live in the
 * address, so going back from a kit or the studio keeps them.
 */
export function GalleryBrowser({
  templates,
  prices,
}: {
  templates: DesignTemplate[];
  prices?: StartingPrices;
}) {
  // Read from the address the browser shows, which "Back" restores, not from the server's render.
  const params = useSearchParams();
  const [tab, setTab] = useState<GalleryTab>(() => {
    const loai = params.get('loai');
    return SHOP_SECTIONS.some((s) => s.type === loai) ? (loai as GalleryTab) : 'ALL';
  });
  const [search, setSearch] = useState(() => (params.get('tim') ?? '').slice(0, 80));
  const [occasion, setOccasion] = useState(() => {
    const dip = params.get('dip') ?? '';
    return Object.hasOwn(OCCASION_LABEL, dip) ? dip : '';
  });
  const [kit, setKit] = useState(() => {
    const start = { ...NO_KIT_FILTER };
    for (const key of FILTER_KEYS) {
      const value = params.get(KIT_FILTERS[key].param) ?? '';
      if (Object.hasOwn(KIT_FILTERS[key].labels, value)) start[key] = value;
    }
    return start;
  });
  // Each tab uses its own filters, so one hidden from view never empties the list.
  const kits = tab === 'national' || tab === 'custom';

  useEffect(() => {
    const next = new URLSearchParams();
    if (tab !== 'ALL') next.set('loai', tab);
    if (search.trim()) next.set('tim', search.trim());
    if (occasion && !kits) next.set('dip', occasion);
    if (kits)
      for (const key of FILTER_KEYS) if (kit[key]) next.set(KIT_FILTERS[key].param, kit[key]);
    const query = next.toString();
    if (query === window.location.search.slice(1)) return;
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
    );
  }, [tab, search, occasion, kit, kits]);

  const found = useMemo(
    () => templates.filter((t) => matchesWords(`${t.name} ${t.detail}`, search)),
    [templates, search],
  );
  const matches = useMemo(
    () =>
      found.filter((t) =>
        kits
          ? shopSection(t) !== tab || FILTER_KEYS.every((key) => !kit[key] || t[key] === kit[key])
          : !occasion || t.occasions.includes(occasion as Occasion),
      ),
    [found, kits, tab, kit, occasion],
  );
  const count = (type: string) => matches.filter((t) => shopSection(t) === type).length;
  const filtered = !!search.trim() || (kits ? FILTER_KEYS.some((key) => kit[key]) : !!occasion);
  const shown = SHOP_SECTIONS.filter((s) => (tab === 'ALL' || tab === s.type) && count(s.type) > 0);
  // A search shows every match; without one, "Tất cả" stays short.
  const limit = tab === 'ALL' && !filtered ? PREVIEW : undefined;
  const clear = () => {
    setSearch('');
    setOccasion('');
    setKit(NO_KIT_FILTER);
  };
  /** The values this section's kits really have; a filter with one value is not worth a row. */
  const options = (key: KitFilter) => {
    const used = new Set(templates.filter((t) => shopSection(t) === tab).map((t) => t[key]));
    return Object.entries(KIT_FILTERS[key].labels).filter(([value]) => used.has(value as never));
  };

  return (
    <div className="space-y-12">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo loại trang phục">
          {[{ type: 'ALL' as GalleryTab, tab: 'Tất cả' }, ...SHOP_SECTIONS].map((item) => {
            const active = tab === item.type;
            const n = item.type === 'ALL' ? matches.filter(shopSection).length : count(item.type);
            return (
              <button
                key={item.type}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.type)}
                className={`${chip(active)} tabular-nums`}
              >
                {`${item.tab} (${n})`}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <label className="relative block w-full sm:max-w-sm xl:max-w-xs">
            <span className="sr-only">Tìm mẫu theo tên</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên mẫu"
              className="h-10 w-full rounded-full border border-border bg-background pr-4 pl-10 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground/15"
            />
          </label>
          {!kits && (
            <div role="group" aria-label="Lọc theo dịp" className="flex flex-wrap gap-2">
              {[['', 'Mọi dịp'], ...OCCASIONS].map(([value, label]) => (
                <button
                  key={value || 'all'}
                  type="button"
                  aria-pressed={occasion === value}
                  onClick={() => setOccasion(value)}
                  className={chip(occasion === value, true)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {kits && (
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            {(
              [
                ['colour', 'Màu', 'Mọi màu'],
                ['cut', 'Dáng', 'Mọi dáng'],
                ['sleeve', 'Tay áo', 'Mọi kiểu tay'],
              ] as [KitFilter, string, string][]
            )
              .filter(([key]) => options(key).length > 1)
              .map(([key, label, all]) => (
                <div
                  key={key}
                  role="group"
                  aria-label={`Lọc theo ${label.toLowerCase()}`}
                  className="flex max-w-full gap-2 max-sm:-mx-4 max-sm:w-screen max-sm:max-w-none max-sm:overflow-x-auto max-sm:px-4 sm:flex-wrap"
                >
                  {[['', all], ...options(key)].map(([value, text]) => (
                    <button
                      key={value || 'all'}
                      type="button"
                      aria-pressed={kit[key] === value}
                      onClick={() => setKit((now) => ({ ...now, [key]: value }))}
                      className={`${chip(kit[key] === value, true)} inline-flex shrink-0 items-center gap-2`}
                    >
                      {key === 'colour' && value && (
                        <span
                          aria-hidden="true"
                          className="size-3 rounded-full border border-black/20"
                          style={{
                            backgroundColor: KIT_COLOUR_TAGS.find((c) => c[0] === value)?.[2],
                          }}
                        />
                      )}
                      {text}
                    </button>
                  ))}
                </div>
              ))}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-md bg-surface-subtle px-6 py-12 text-center">
          <p className="font-medium">Không có mẫu nào khớp.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Thử từ khóa khác, bỏ bớt bộ lọc, hoặc bắt đầu thiết kế không cần mẫu.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {filtered && (
              <button
                type="button"
                onClick={clear}
                className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background"
              >
                Xóa bộ lọc
              </button>
            )}
            <Link
              href="/studio"
              className="rounded-full bg-background px-4 py-2 text-sm font-medium ring-1 ring-border hover:bg-border"
            >
              Thiết kế không cần mẫu
            </Link>
          </div>
        </div>
      ) : (
        shown.map((section) => (
          <section key={section.type} aria-labelledby={`gallery-${section.type.toLowerCase()}`}>
            <div className="mb-5 flex items-end justify-between gap-3">
              <h2 id={`gallery-${section.type.toLowerCase()}`} className="text-2xl font-medium">
                {section.title}
              </h2>
              <span className="text-sm tabular-nums text-muted-foreground">
                {count(section.type)} mẫu
              </span>
            </div>
            {section.type === 'PRINTED' ? (
              <PrintGallery templates={matches} limit={limit} />
            ) : (
              <TeamKitGallery
                templates={matches}
                group={section.type}
                prices={prices}
                limit={limit}
              />
            )}
            {limit !== undefined && count(section.type) > limit && (
              <button
                type="button"
                onClick={() => {
                  setTab(section.type);
                  window.scrollTo({ top: 0 });
                }}
                className="mt-8 rounded-full border border-border-strong px-5 py-2 text-sm font-medium hover:border-foreground max-sm:min-h-11"
              >
                Xem đủ {count(section.type)} mẫu {section.title.toLowerCase()}
              </button>
            )}
          </section>
        ))
      )}
    </div>
  );
}
