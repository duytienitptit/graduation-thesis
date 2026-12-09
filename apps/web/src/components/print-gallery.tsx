'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRight, Search } from 'lucide-react';
import { templateImageUrl, type DesignTemplate, type Occasion } from '@/lib/api';
import { matchesWords, OCCASION_LABEL, OCCASIONS } from '@/lib/template-labels';

type KitType = 'FOOTBALL' | 'VOLLEYBALL';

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
 * The same pill as the home hero's sample. It shows on hover or keyboard focus, and always
 * on touch screens, which have no hover.
 */
function DesignFromThis() {
  return (
    <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-foreground opacity-0 transition-[opacity,translate] duration-200 ease-[var(--ease-out-expo)] translate-y-1 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100">
      Thiết kế từ mẫu này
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
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-3">
      {visible.map((print) => (
        <Link key={print.id} href={`/studio?mau=${print.id}`} className="group block">
          <div className="relative overflow-hidden rounded-xl bg-surface-stone">
            <Picture
              template={print}
              className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <DesignFromThis />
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

export function TeamKitGallery({
  templates,
  shirtType,
  limit,
}: {
  templates: DesignTemplate[];
  shirtType: KitType;
  limit?: number;
}) {
  const items = templates.filter((kit) => kit.shirtType === shirtType);
  const visible = limit ? items.slice(0, limit) : items;

  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-3">
      {visible.map((kit) => (
        <Link
          key={kit.id}
          href={`/studio?loai=${kit.shirtType}&mau=${kit.id}`}
          className="group block focus-visible:outline-none"
        >
          <div className="relative aspect-square overflow-hidden rounded-xl bg-surface-stone">
            <Picture
              template={kit}
              className="size-full object-cover origin-[50%_52%] scale-[1.72] transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:scale-100 group-focus-visible:scale-100 motion-reduce:transition-none [@media(hover:none)]:scale-100"
            />
            <DesignFromThis />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold">{kit.name}</h3>
              <p className="text-sm text-muted-foreground">{kit.detail}</p>
            </div>
            <ArrowUpRight aria-hidden="true" className="size-5 shrink-0" />
          </div>
        </Link>
      ))}
    </div>
  );
}

type GalleryTab = 'ALL' | 'PRINTED' | 'FOOTBALL' | 'VOLLEYBALL';

const SECTIONS: { type: Exclude<GalleryTab, 'ALL'>; title: string; tab: string }[] = [
  { type: 'PRINTED', title: 'Áo in hình', tab: 'Áo in hình' },
  { type: 'FOOTBALL', title: 'Bộ bóng đá', tab: 'Bộ bóng đá' },
  { type: 'VOLLEYBALL', title: 'Bộ bóng chuyền', tab: 'Bộ bóng chuyền' },
];

const chip = (active: boolean, small = false) =>
  `rounded-full text-sm font-medium ${small ? 'px-3.5 py-1.5' : 'px-4 py-2'} ${
    active ? 'bg-foreground text-background' : 'bg-surface-subtle text-foreground hover:bg-border'
  }`;

/**
 * The gallery with its filters: shirt type, a search by name that ignores Vietnamese marks, and
 * one occasion. The filters live in the address, so going back from the studio keeps them.
 */
export function GalleryBrowser({ templates }: { templates: DesignTemplate[] }) {
  // Read from the address the browser shows, which "Back" restores, not from the server's render.
  const params = useSearchParams();
  const [tab, setTab] = useState<GalleryTab>(() => {
    const loai = params.get('loai');
    return SECTIONS.some((s) => s.type === loai) ? (loai as GalleryTab) : 'ALL';
  });
  const [search, setSearch] = useState(() => (params.get('tim') ?? '').slice(0, 80));
  const [occasion, setOccasion] = useState(() => {
    const dip = params.get('dip') ?? '';
    return Object.hasOwn(OCCASION_LABEL, dip) ? dip : '';
  });

  useEffect(() => {
    const next = new URLSearchParams();
    if (tab !== 'ALL') next.set('loai', tab);
    if (search.trim()) next.set('tim', search.trim());
    if (occasion) next.set('dip', occasion);
    const query = next.toString();
    if (query === window.location.search.slice(1)) return;
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
    );
  }, [tab, search, occasion]);

  const matches = useMemo(() => {
    return templates.filter(
      (t) =>
        (!occasion || t.occasions.includes(occasion as Occasion)) &&
        matchesWords(`${t.name} ${t.detail}`, search),
    );
  }, [templates, search, occasion]);
  const count = (type: string) => matches.filter((t) => t.shirtType === type).length;
  const filtered = !!search.trim() || !!occasion;
  const shown = SECTIONS.filter((s) => (tab === 'ALL' || tab === s.type) && count(s.type) > 0);
  const clear = () => {
    setSearch('');
    setOccasion('');
  };

  return (
    <div className="space-y-12">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo loại trang phục">
          {[{ type: 'ALL' as GalleryTab, tab: 'Tất cả' }, ...SECTIONS].map((item) => {
            const active = tab === item.type;
            const n = item.type === 'ALL' ? matches.length : count(item.type);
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
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-xl bg-surface-subtle px-6 py-12 text-center">
          <p className="font-medium">Không có mẫu nào khớp.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Thử từ khóa khác, chọn dịp khác, hoặc bắt đầu thiết kế không cần mẫu.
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
              <h2
                id={`gallery-${section.type.toLowerCase()}`}
                className="text-2xl font-semibold sm:text-3xl"
              >
                {section.title}
              </h2>
              <span className="text-sm tabular-nums text-muted-foreground">
                {count(section.type)} mẫu
              </span>
            </div>
            {section.type === 'PRINTED' ? (
              <PrintGallery templates={matches} />
            ) : (
              <TeamKitGallery templates={matches} shirtType={section.type} />
            )}
          </section>
        ))
      )}
    </div>
  );
}
