'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ShirtArt } from '@/components/common';
import { Configure } from '@/components/configure-dialog';
import { ErrorNote } from '@/components/error-note';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, listProducts, money, Product } from '@/lib/api';
import { useApp } from '@/lib/app-context';

const HERO_PANELS = [
  { key: 'team', src: '/design-options/occasion/team.webp', shirtType: 'FOOTBALL' },
  { key: 'group', src: '/design-options/occasion/group.webp', shirtType: 'PRINTED' },
  { key: 'event', src: '/design-options/occasion/event.webp', shirtType: 'VOLLEYBALL' },
  { key: 'company', src: '/design-options/occasion/company.webp', shirtType: 'PRINTED' },
] as const;

const SUBTITLE_BY_TYPE: Record<string, string> = {
  PRINTED: 'Áo thun đồng phục lớp, CLB & sự kiện',
  FOOTBALL: 'Áo đấu sân cỏ · In tên, số & huy hiệu',
  VOLLEYBALL: 'Áo thi đấu tay ngắn & sát nách',
};

const OCCASION_CARDS = [
  {
    title: 'Lớp học & Câu lạc bộ',
    src: '/design-options/occasion/group.webp',
    hoverTemplateId: 'printed-typography',
    variant: 0,
  },
  {
    title: 'Đội bóng đá & Bóng chuyền',
    src: '/design-options/occasion/team.webp',
    hoverTemplateId: 'football-hoops',
    variant: 1,
  },
  {
    title: 'Công ty, Giải chạy & Sự kiện',
    src: '/design-options/occasion/event.webp',
    hoverTemplateId: 'printed-fun-run',
    variant: 0,
  },
] as const;

type Discount = Product['discounts'][number];

/** The quantity discounts, when every product shares the same ones; null otherwise. */
function sharedDiscounts(products: Product[] | null): Discount[] | null {
  if (!products?.length) return null;
  const sorted = (product: Product) =>
    [...product.discounts].sort((a, b) => a.minQuantity - b.minQuantity);
  const first = sorted(products[0]);
  const same = products.every((product) => JSON.stringify(sorted(product)) === JSON.stringify(first));
  return same && first.length > 0 ? first : null;
}

/** "Giảm 5% từ 20 áo · 10% từ 50 áo", from the catalog so it follows the admin's prices. */
const discountLine = (discounts: Discount[]) =>
  discounts
    .map((d, i) => `${i === 0 ? 'Giảm ' : ''}${d.percent}% từ ${d.minQuantity} áo`)
    .join(' · ');

const COMMITMENTS = [
  {
    title: '1. Báo giá tức thì',
    body: 'Chọn màu vải, chất liệu, size và số lượng để xem ngay giá dự kiến, đã trừ giảm giá theo số lượng nếu có.',
  },
  {
    title: '2. Duyệt đủ 3 góc',
    body: 'Kiểm tra mặt trước, mặt sau và cận logo rõ ràng trước khi chốt mẫu.',
  },
  {
    title: '3. Gọi điện xác nhận',
    body: 'Không thanh toán online. Quản lí gọi chốt đơn rồi mới bàn giao xưởng.',
  },
  {
    title: '4. Không phải chờ mãi',
    body: 'Nếu sau 48 giờ chưa có designer nào nhận việc, bạn có thể hủy yêu cầu thiết kế đó.',
  },
] as const;

/** Home storefront open to visitors and customers. */
export default function CatalogPage() {
  const { user, askLogin } = useApp();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Product | null>(null);

  useEffect(() => {
    listProducts()
      .then(setProducts)
      .catch((e: ApiError) => setError(e.message));
  }, []);

  const discounts = sharedDiscounts(products);

  const openForType = (shirtType?: string) => {
    if (!user) {
      askLogin();
      return;
    }
    const target =
      (shirtType ? products?.find((item) => item.shirtType === shirtType) : undefined) ??
      products?.[0];
    if (target) setChosen(target);
  };

  return (
    <div>
      <div className="-mx-4 mb-4 bg-surface-subtle px-4 py-2.5 text-center text-xs text-foreground sm:-mx-10 sm:px-10">
        {discounts && <span>Ưu đãi theo nhóm: {discountLine(discounts)}. </span>}
        <Link href="/gallery" className="font-medium underline underline-offset-4">
          Chưa biết chọn mẫu nào?
        </Link>
      </div>

      <section>
        <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-4">
          {HERO_PANELS.map((panel, idx) => (
            <button
              key={panel.key}
              type="button"
              aria-label={`Tùy chỉnh ${SUBTITLE_BY_TYPE[panel.shirtType]}`}
              onClick={() => openForType(panel.shirtType)}
              className="group relative block overflow-hidden bg-surface-stone outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <ShirtArt
                variant={idx}
                shirtType={panel.shirtType}
                src={panel.src}
                className="aspect-[1/1.04]"
              />
            </button>
          ))}
        </div>

        <div className="mx-auto mt-7 max-w-5xl text-center sm:mt-9">
          <h1 className="font-display text-[clamp(2.5rem,5vw,4.5rem)] leading-[1.15] tracking-[0.01em] uppercase text-foreground sm:leading-[1.02]">
            MỘT ĐỘI.
            <br className="sm:hidden" /> MỘT BẢN SẮC.
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-foreground">
            Áo lớp, áo đá bóng và áo bóng chuyền đặt theo nhóm — thiết kế nhanh cùng AI hoặc làm
            việc 1-kèm-1 với Designer thật.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              size="lg"
              data-home-cta="true"
              disabled={Boolean(user && !products?.length)}
              onClick={() => openForType()}
            >
              Chọn áo & báo giá
            </Button>

            <Link
              href="/gallery"
              className={buttonVariants({ variant: 'secondary', size: 'lg' })}
            >
              Xem thư viện mẫu
            </Link>
          </div>
        </div>
      </section>

      <section id="danh-muc" className="mt-20 sm:mt-24">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-2xl font-medium tracking-tight text-foreground">Chọn dòng áo</h2>
          <span className="text-sm text-muted-foreground">
            Duyệt đủ 3 góc trước khi chốt sản phẩm
          </span>
        </div>

        {error && (
          <ErrorNote className="mt-6">
            <span>
              {error} Bạn có thể tải lại trang hoặc xem trước{' '}
              <Link href="/gallery" className="font-medium underline underline-offset-4">
                thư viện mẫu có sẵn
              </Link>
              .
            </span>
          </ErrorNote>
        )}

        {!products && !error && (
          <>
            <p role="status" className="sr-only">
              Đang tải danh mục…
            </p>
            <div className="mt-6 grid grid-cols-1 gap-x-3 gap-y-10 sm:grid-cols-3">
              {[0, 1, 2].map((slot) => (
                <div key={slot} className="space-y-3">
                  <Skeleton className="aspect-square w-full bg-surface-stone" />
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-5 w-1/3" />
                </div>
              ))}
            </div>
          </>
        )}

        {products && (
          <div className="mt-6 grid grid-cols-1 gap-x-3 gap-y-10 sm:grid-cols-3">
            {products.map((product, index) => {
              const firstSize = product.sizes[0]?.id;
              const lastSize = product.sizes[product.sizes.length - 1]?.id;
              const sizeSpan =
                firstSize && lastSize && firstSize !== lastSize
                  ? `${firstSize}–${lastSize}`
                  : firstSize ?? null;

              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => (user ? setChosen(product) : askLogin())}
                  className="group flex flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
                >
                  <ShirtArt variant={index} shirtType={product.shirtType} />

                  <div className="pt-3.5 text-base leading-6">
                    <h3 className="font-medium text-foreground">{product.name}</h3>
                    <p className="text-muted-foreground">
                      {SUBTITLE_BY_TYPE[product.shirtType] ?? product.description}
                    </p>
                    <p className="text-muted-foreground tabular-nums">
                      {product.colours.length} màu vải{sizeSpan ? ` · Size ${sizeSpan}` : ''}
                    </p>
                    <p className="mt-2 font-medium text-foreground tabular-nums">
                      Từ {money(product.basePrice)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-20 sm:mt-24">
        <h2 className="text-2xl font-medium tracking-tight text-foreground">Hai cách thiết kế</h2>

        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="flex flex-col justify-between bg-surface-stone p-6 sm:p-8">
            <div className="grid grid-cols-3 gap-2">
              <ShirtArt src="/design-options/theme/landscape.webp" variant={0} />
              <ShirtArt src="/design-options/style/bold.webp" variant={0} />
              <ShirtArt src="/design-options/back_print/printed.webp" variant={0} />
            </div>

            <div className="mt-8">
              <h3 className="text-xl font-medium tracking-tight text-foreground sm:text-2xl">
                Tự thiết kế cùng AI
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
                Trả lời gợi ý bằng hình ảnh, tạo mẫu tức thì và chỉnh sửa chi tiết ngay trên web.
              </p>
              <div className="mt-5">
                <Button
                  disabled={Boolean(user && !products?.length)}
                  onClick={() => openForType()}
                >
                  Thử với AI
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between bg-[#141414] p-6 text-white sm:p-8">
            <div className="grid grid-cols-3 gap-2">
              <ShirtArt templateId="football-class-kit" variant={1} />
              <ShirtArt templateId="volleyball-side-stripes" variant={2} />
              <ShirtArt templateId="volleyball-sunset-gradient" variant={2} />
            </div>

            <div className="mt-8">
              <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
                Làm cùng Designer thật
              </h3>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-white/80 sm:text-base">
                Kết nối nhanh qua Telegram, trò chuyện trực tiếp trên web và duyệt mẫu tới khi ưng
                ý.
              </p>
              <div className="mt-5">
                <button
                  type="button"
                  disabled={Boolean(user && !products?.length)}
                  onClick={() => openForType()}
                  className="inline-flex h-10 max-sm:min-h-11 items-center justify-center rounded-full bg-white px-5 text-sm font-medium text-[#111111] transition-colors hover:bg-[#e5e5e5] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#141414] focus-visible:outline-none disabled:opacity-45"
                >
                  Nhờ Designer hỗ trợ
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-20 sm:mt-24">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-2xl font-medium tracking-tight text-foreground">
            Mẫu có sẵn theo dịp
          </h2>
          <Link
            href="/gallery"
            className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground"
          >
            Xem tất cả 18 mẫu
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-x-3 gap-y-8 sm:grid-cols-3">
          {OCCASION_CARDS.map((card) => (
            <Link
              key={card.title}
              href="/gallery"
              className="group block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
            >
              <ShirtArt
                src={card.src}
                hoverTemplateId={card.hoverTemplateId}
                variant={card.variant}
              />
              <h3 className="mt-4 text-xl font-medium tracking-tight text-foreground">
                {card.title}
              </h3>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-20 border-t border-border pt-12 sm:mt-24">
        <h2 className="sr-only">Quy trình và cam kết cửa hàng</h2>
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {COMMITMENTS.map((item) => (
            <div key={item.title}>
              <h3 className="text-base font-medium text-foreground">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {chosen && <Configure product={chosen} close={() => setChosen(null)} />}
    </div>
  );
}
