'use client';

import { useEffect, useState } from 'react';
import { ShirtArt } from '@/components/common';
import { Configure, SHIRT_TYPES } from '@/components/configure-dialog';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ApiError,
  DesignTemplate,
  listProducts,
  listTemplates,
  money,
  Occasion,
  Product,
  templateImageUrl,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { cn } from '@/lib/utils';

const OCCASIONS: Record<Occasion, string> = {
  class: 'Lớp học',
  team: 'Đội bóng',
  company: 'Công ty',
  event: 'Sự kiện',
  friends: 'Nhóm bạn',
  family: 'Gia đình',
};

const mobilePill = (on: boolean) =>
  cn(
    'inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
    on
      ? 'bg-foreground text-background'
      : 'bg-surface-subtle text-foreground hover:bg-[#e5e5e5]',
  );

const railItem = (on: boolean) =>
  cn(
    'flex min-h-9 w-full items-center justify-between gap-2 rounded-xs py-1.5 text-left text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
    on ? 'font-medium text-foreground' : 'font-normal text-muted-foreground hover:text-foreground',
  );

/** Ready-made designs for customers who do not know what to order yet; open to visitors. */
export default function GalleryPage() {
  const { user, askLogin } = useApp();
  const [templates, setTemplates] = useState<DesignTemplate[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [shirtType, setShirtType] = useState<string | null>(null);
  const [occasion, setOccasion] = useState<Occasion | null>(null);
  const [chosen, setChosen] = useState<{ template: DesignTemplate; product: Product } | null>(null);

  useEffect(() => {
    Promise.all([listTemplates(), listProducts()])
      .then(([loadedTemplates, loadedProducts]) => {
        setTemplates(loadedTemplates);
        setProducts(loadedProducts);
      })
      .catch((e: ApiError) => setError(e.message));
  }, []);

  const shown = templates?.filter(
    (t) => (!shirtType || t.shirtType === shirtType) && (!occasion || t.occasions.includes(occasion)),
  );

  function pick(template: DesignTemplate) {
    if (!user) return askLogin();
    const product = products.find((p) => p.shirtType === template.shirtType);
    if (!product) return setError('Loại áo của mẫu này hiện chưa bán.');
    setChosen({ template, product });
  }

  const countForType = (type: string | null) =>
    templates
      ? templates.filter(
          (t) => (!type || t.shirtType === type) && (!occasion || t.occasions.includes(occasion)),
        ).length
      : null;

  const countForOccasion = (occ: Occasion | null) =>
    templates
      ? templates.filter(
          (t) => (!shirtType || t.shirtType === shirtType) && (!occ || t.occasions.includes(occ)),
        ).length
      : null;

  const hasActiveFilter = Boolean(shirtType || occasion);

  return (
    <div>
      <div className="-mx-4 mb-4 bg-surface-subtle px-4 py-2.5 text-center text-xs text-foreground sm:-mx-10 sm:px-10">
        Chọn một mẫu có sẵn — hệ thống tự điền gợi ý, bạn thoải mái đổi màu vải, chữ và logo ở bước
        tiếp theo.
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-3 py-2 sm:py-4">
        <h1 className="text-xl font-medium tracking-tight text-foreground sm:text-2xl">
          Thư viện mẫu{shown ? ` (${shown.length})` : ''}
        </h1>

        {hasActiveFilter ? (
          <button
            type="button"
            onClick={() => {
              setShirtType(null);
              setOccasion(null);
            }}
            className="inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Xóa bộ lọc
          </button>
        ) : (
          <span className="hidden text-sm text-muted-foreground sm:inline">
            Bấm vào mẫu bất kì để chọn màu vải &amp; xem giá
          </span>
        )}
      </div>

      {/* Mobile & Tablet Horizontal Filter Rails (< 1024px) */}
      <div className="space-y-2.5 pb-5 lg:hidden">
        <div
          role="group"
          aria-label="Loại áo"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-10 sm:px-10 [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            className={mobilePill(!shirtType)}
            aria-pressed={!shirtType}
            onClick={() => setShirtType(null)}
          >
            Tất cả loại áo
          </button>
          {Object.entries(SHIRT_TYPES).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={mobilePill(shirtType === value)}
              aria-pressed={shirtType === value}
              onClick={() => setShirtType(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Dịp"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-10 sm:px-10 [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            className={mobilePill(!occasion)}
            aria-pressed={!occasion}
            onClick={() => setOccasion(null)}
          >
            Mọi dịp
          </button>
          {(Object.entries(OCCASIONS) as [Occasion, string][]).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={mobilePill(occasion === value)}
              aria-pressed={occasion === value}
              onClick={() => setOccasion(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Left Filter Rail + 3-Column Product Wall */}
      <div className="lg:grid lg:grid-cols-[216px_minmax(0,1fr)] lg:items-start lg:gap-9 lg:pt-2">
        <aside className="hidden lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-6">
          <div
            role="group"
            aria-label="Loại áo trên máy tính"
            className="border-b border-border pb-5"
          >
            <h2 className="mb-2.5 text-base font-medium text-foreground">Loại áo</h2>
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                className={railItem(!shirtType)}
                aria-pressed={!shirtType}
                onClick={() => setShirtType(null)}
              >
                <span>Tất cả loại áo</span>
                {templates && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {countForType(null)}
                  </span>
                )}
              </button>
              {Object.entries(SHIRT_TYPES).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={railItem(shirtType === value)}
                  aria-pressed={shirtType === value}
                  onClick={() => setShirtType(value)}
                >
                  <span>{label}</span>
                  {templates && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {countForType(value)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div
            role="group"
            aria-label="Dịp trên máy tính"
            className="border-b border-border pb-5"
          >
            <h2 className="mb-2.5 text-base font-medium text-foreground">Dịp sử dụng</h2>
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                className={railItem(!occasion)}
                aria-pressed={!occasion}
                onClick={() => setOccasion(null)}
              >
                <span>Mọi dịp</span>
                {templates && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {countForOccasion(null)}
                  </span>
                )}
              </button>
              {(Object.entries(OCCASIONS) as [Occasion, string][]).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={railItem(occasion === value)}
                  aria-pressed={occasion === value}
                  onClick={() => setOccasion(value)}
                >
                  <span>{label}</span>
                  {templates && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {countForOccasion(value)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          {error && <ErrorNote className="mt-0 mb-6">{error}</ErrorNote>}

          {!templates && !error && (
            <>
              <p role="status" className="sr-only">
                Đang tải thư viện mẫu…
              </p>
              <div className="grid grid-cols-2 gap-x-2.5 gap-y-8 sm:gap-x-3 sm:gap-y-10 md:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((slot) => (
                  <div key={slot} className="space-y-3">
                    <Skeleton className="aspect-square w-full bg-surface-stone" />
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-4 w-1/3" />
                  </div>
                ))}
              </div>
            </>
          )}

          {shown?.length === 0 && (
            <EmptyState
              title="Chưa có mẫu nào hợp với bộ lọc này."
              description={`Thử chọn lại tất cả loại áo hoặc mọi dịp để xem đầy đủ ${templates?.length ?? 0} mẫu thiết kế có sẵn.`}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setShirtType(null);
                    setOccasion(null);
                  }}
                >
                  Xem tất cả mẫu
                </Button>
              }
            />
          )}

          {shown && shown.length > 0 && (
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-8 sm:gap-x-3 sm:gap-y-10 md:grid-cols-3">
              {shown.map((template, index) => {
                const image = templateImageUrl(template);
                const matchedProduct = products.find((p) => p.shirtType === template.shirtType);

                return (
                  <button
                    key={template.id}
                    type="button"
                    data-first-template={index === 0 ? 'true' : undefined}
                    onClick={() => pick(template)}
                    className="group flex flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
                  >
                    <ShirtArt
                      src={image ?? undefined}
                      shirtType={template.shirtType}
                      variant={index}
                    />

                    <div className="pt-3 text-left">
                      <h3 className="text-sm leading-snug font-medium text-foreground sm:text-base">
                        {template.name}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                        {SHIRT_TYPES[template.shirtType]} ·{' '}
                        {template.occasions.map((o) => OCCASIONS[o]).join(', ')}
                      </p>
                      {matchedProduct && (
                        <p className="mt-1.5 text-sm font-medium text-foreground tabular-nums sm:text-base">
                          Từ {money(matchedProduct.basePrice)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {chosen && (
        <Configure
          product={chosen.product}
          template={chosen.template}
          close={() => setChosen(null)}
        />
      )}
    </div>
  );
}
