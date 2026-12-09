'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { prints, teamKits, type TeamKit } from '@/lib/studio-catalog';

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

export function PrintGallery({ limit }: { limit?: number } = {}) {
  const visible = limit ? prints.slice(0, limit) : prints;
  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-3">
      {visible.map(print => (
        <Link key={print.id} href={`/studio?mau=${print.id}`} className="group block">
          <div className="relative overflow-hidden rounded-xl bg-surface-stone">
            <img src={print.image} alt={print.name} loading="lazy" className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105" />
            <DesignFromThis />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div><h3 className="font-semibold">{print.name}</h3><p className="text-sm text-muted-foreground">{print.detail}</p></div>
            <ArrowUpRight aria-hidden="true" className="size-5" />
          </div>
        </Link>
      ))}
    </div>
  );
}

export function TeamKitGallery({
  shirtType,
  limit,
}: {
  shirtType: TeamKit['shirtType'];
  limit?: number;
}) {
  const items = teamKits.filter(kit => kit.shirtType === shirtType);
  const visible = limit ? items.slice(0, limit) : items;

  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-3">
      {visible.map(kit => (
        <Link
          key={kit.id}
          href={`/studio?loai=${kit.shirtType}&mau=${kit.id}`}
          className="group block focus-visible:outline-none"
        >
          <div className="relative aspect-square overflow-hidden rounded-xl bg-surface-stone">
            <img
              src={kit.image}
              alt={kit.name}
              loading="lazy"
              className="size-full object-cover origin-[50%_52%] scale-[1.72] transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:scale-100 group-focus-visible:scale-100 motion-reduce:transition-none"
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

export function GalleryBrowser() {
  const [tab, setTab] = useState<GalleryTab>('ALL');
  const footballCount = teamKits.filter(k => k.shirtType === 'FOOTBALL').length;
  const volleyballCount = teamKits.filter(k => k.shirtType === 'VOLLEYBALL').length;
  const totalCount = prints.length + footballCount + volleyballCount;

  const tabs: { value: GalleryTab; label: string }[] = [
    { value: 'ALL', label: `Tất cả (${totalCount})` },
    { value: 'PRINTED', label: `Áo in hình (${prints.length})` },
    { value: 'FOOTBALL', label: `Bộ bóng đá (${footballCount})` },
    { value: 'VOLLEYBALL', label: `Bộ bóng chuyền (${volleyballCount})` },
  ];

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo loại trang phục">
        {tabs.map(item => {
          const active = tab === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.value)}
              className={
                active
                  ? 'rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background'
                  : 'rounded-full bg-surface-subtle px-4 py-2 text-sm font-medium text-foreground hover:bg-border'
              }
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {(tab === 'ALL' || tab === 'PRINTED') && (
        <section aria-labelledby="gallery-printed">
          <div className="mb-5 flex items-end justify-between gap-3">
            <h2 id="gallery-printed" className="text-2xl font-semibold sm:text-3xl">Áo in hình</h2>
            <span className="text-sm tabular-nums text-muted-foreground">{prints.length} mẫu</span>
          </div>
          <PrintGallery />
        </section>
      )}

      {(tab === 'ALL' || tab === 'FOOTBALL') && (
        <section aria-labelledby="gallery-football">
          <div className="mb-5 flex items-end justify-between gap-3">
            <h2 id="gallery-football" className="text-2xl font-semibold sm:text-3xl">Bộ bóng đá</h2>
            <span className="text-sm tabular-nums text-muted-foreground">{footballCount} mẫu</span>
          </div>
          <TeamKitGallery shirtType="FOOTBALL" />
        </section>
      )}

      {(tab === 'ALL' || tab === 'VOLLEYBALL') && (
        <section aria-labelledby="gallery-volleyball">
          <div className="mb-5 flex items-end justify-between gap-3">
            <h2 id="gallery-volleyball" className="text-2xl font-semibold sm:text-3xl">Bộ bóng chuyền</h2>
            <span className="text-sm tabular-nums text-muted-foreground">{volleyballCount} mẫu</span>
          </div>
          <TeamKitGallery shirtType="VOLLEYBALL" />
        </section>
      )}
    </div>
  );
}
