import Link from 'next/link';
import { ArrowRight, Plus } from 'lucide-react';
import { DEPOSIT_PERCENT } from '@shirt-design/shared';
import { KitPair, KitSide } from '@/components/kit/kit-preview';
import { buttonVariants } from '@/components/ui/button';
import { money, templateImageUrl } from '@/lib/api';
import { startingPrices } from '@/lib/starting-prices';
import { SHOP_SECTIONS, shopSection } from '@/lib/template-labels';
import { loadProducts, loadTemplates } from '@/lib/templates-server';
import { cn } from '@/lib/utils';

const STEPS = [
  { name: 'Thiết kế', text: 'Chọn mẫu hoặc tả ý tưởng. AI hoặc designer làm mẫu cho bạn.' },
  { name: 'Số lượng và size', text: 'Nhập size, tên và số của từng người. Giá tính lại ngay.' },
  { name: 'Duyệt và chốt', text: 'Xem lại từng ảnh mẫu, danh sách và tổng tiền.' },
  {
    name: 'Đặt cọc',
    text: `Cọc ${DEPOSIT_PERCENT}%. Bạn xác nhận đơn lần cuối rồi xưởng mới in.`,
  },
];

const QUESTIONS = [
  {
    ask: 'Tôi không biết thiết kế thì có đặt được không?',
    answer:
      'Được. Bạn chọn một mẫu có sẵn rồi thay tên và số, tả ý tưởng để AI vẽ, hoặc nhờ designer của cửa hàng làm miễn phí.',
  },
  {
    ask: 'Khi nào tôi phải trả tiền?',
    answer: `Sau khi bạn đã duyệt mẫu và chốt danh sách. Bạn đặt cọc ${DEPOSIT_PERCENT}% tổng đơn. Xem mẫu và thiết kế thử không mất tiền.`,
  },
  {
    ask: 'AI vẽ sai chữ thì sao?',
    answer:
      'AI có thể vẽ sai chữ hoặc dấu, nên bạn xem kỹ ảnh trước khi duyệt. Nếu chưa đúng, bạn tạo lại hoặc nhờ designer sửa.',
  },
  {
    ask: 'Đặt cọc rồi mới thấy cần sửa thì làm thế nào?',
    answer:
      'Sau khi cọc, bạn nhận được yêu cầu xác nhận đơn. Chọn “Cần sửa”, cửa hàng sẽ gọi lại cho bạn trước khi in.',
  },
];

const HERO = 'national-01-japan-blue';

/** Every n-th item, so a short list still shows the whole range. */
function spread<T>(items: T[], count: number) {
  const step = Math.max(1, Math.floor(items.length / count));
  return items.filter((_, index) => index % step === 0).slice(0, count);
}

const FULL_BLEED = 'mx-[calc(50%-50vw)] w-screen';
const FRAME = 'mx-auto w-full max-w-[1440px] px-4 sm:px-10';
const SECTION = 'mt-20 sm:mt-28';
const HEADING = 'text-[1.75rem] leading-tight font-medium tracking-tight sm:text-4xl';
const RING = 'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

export default async function Home() {
  // Without the API the page still shows the promise, the two ways to design, the steps and answers.
  const [loaded, products] = await Promise.all([loadTemplates(), loadProducts()]);
  const templates = loaded ?? [];
  const prices = startingPrices(products);
  const ofType = (type: string) => templates.filter((t) => shopSection(t) === type && t.image);

  const kits = ofType('custom').filter((t) => t.backImage);
  const national = ofType('national').filter((t) => t.backImage);
  // The Japan kit opens the page; the next one stands in if a manager has hidden it.
  const hero = national.find((t) => t.id === HERO) ?? national[0] ?? kits[0];
  const nationals = spread(national, 6);
  // The two kinds of kit in turn, so the wall never shows a block of one kind.
  const wall = spread(kits, 6).flatMap((kit, i) => [kit, nationals[i]].filter((t) => !!t));
  const prints = spread(ofType('PRINTED'), 6);
  const total = SHOP_SECTIONS.reduce((sum, { type }) => sum + ofType(type).length, 0);

  // One column for each shirt type on sale: its cheapest product, so a second one adds no column.
  const priced = ['FOOTBALL', 'PRINTED'].flatMap((type) => {
    const product = products?.find(
      (p) => p.shirtType === type && startingPrices([p])[type] === prices[type],
    );
    return product ? [product] : [];
  });
  const tiers = [...new Set(priced.flatMap((p) => p.discounts.map((d) => d.minQuantity)))].sort(
    (a, b) => a - b,
  );

  return (
    <div>
      <section className={cn(FULL_BLEED, '-mt-2 overflow-hidden bg-surface-stone sm:-mt-3')}>
        <div
          className={cn(
            FRAME,
            'grid grid-cols-1 items-center gap-y-8 pt-10 pb-6 sm:pt-14 lg:min-h-[min(calc(100svh-6rem),50rem)] lg:grid-cols-[minmax(0,6fr)_minmax(0,7fr)] lg:py-10',
          )}
        >
          <div className="min-w-0">
            <h1 className="font-serif text-[clamp(2.75rem,11vw,4.75rem)] leading-[1.16] font-medium tracking-[-0.025em] lg:text-[clamp(3.75rem,5.7vw,5.5rem)]">
              <span className="block">Cả đội</span>
              <span className="block">chung màu áo,</span>
              <em className="block">chung khí thế.</em>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground sm:mt-8">
              Cho <strong className="font-medium text-foreground">đội bóng</strong>,{' '}
              <strong className="font-medium text-foreground">lớp học</strong> và{' '}
              <strong className="font-medium text-foreground">công ty</strong> muốn có áo mang tên
              mình. Chọn mẫu có sẵn hoặc tả ý tưởng, AI hay designer sẽ vẽ áo để bạn xem trước. Ưng
              rồi mới đặt cọc.
            </p>
            <div className="mt-8 flex flex-wrap gap-2 sm:gap-3">
              <Link
                href="/gallery"
                className={cn(
                  buttonVariants(),
                  'group h-14 gap-2 border-foreground bg-background px-5 text-base text-foreground hover:bg-foreground hover:text-background sm:gap-3 sm:px-8',
                )}
              >
                Chọn mẫu áo
                <ArrowRight
                  aria-hidden="true"
                  className="size-5 transition-transform duration-200 ease-[var(--ease-out-expo)] motion-safe:group-hover:translate-x-1"
                />
              </Link>
              <Link
                href="/messages"
                className={cn(
                  buttonVariants({ variant: 'outline' }),
                  'h-14 bg-transparent px-5 text-base sm:px-8',
                )}
              >
                Chat với designer
              </Link>
            </div>
          </div>
          {hero && (
            <Link
              href={`/gallery/${hero.id}`}
              aria-label={`Xem mẫu ${hero.name}`}
              className={cn(
                'block min-w-0 motion-safe:animate-in motion-safe:duration-700 motion-safe:ease-[var(--ease-out-expo)] motion-safe:slide-in-from-bottom-12 lg:-mr-6',
                RING,
              )}
            >
              <KitPair template={hero} sample eager className="w-full" />
            </Link>
          )}
        </div>
      </section>

      <section aria-labelledby="home-types" className={SECTION}>
        <h2 id="home-types" className={cn(HEADING, 'mb-8')}>
          Bạn đặt áo gì?
        </h2>
        <ul className="grid gap-x-3 gap-y-6 sm:grid-cols-3">
          {SHOP_SECTIONS.map(({ type, title, text }) => {
            const items = ofType(type);
            const sample = items.find((t) => t.backImage) ?? items[0];
            const image = sample && templateImageUrl(sample);
            const price = prices[type === 'PRINTED' ? 'PRINTED' : 'FOOTBALL'];
            return (
              <li key={type}>
                <Link
                  href={`/gallery?loai=${type}`}
                  className="group block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 max-sm:grid max-sm:grid-cols-[9rem_minmax(0,1fr)] max-sm:items-center max-sm:gap-4"
                >
                  {sample?.backImage ? (
                    <KitPair template={sample} className="aspect-square w-full" />
                  ) : (
                    <span className="block aspect-square overflow-hidden bg-surface-stone">
                      {image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt="" loading="lazy" className="size-full object-cover" />
                      )}
                    </span>
                  )}
                  <span className="block sm:mt-3.5">
                    <h3 className="font-medium underline-offset-4 group-hover:underline">
                      {title}
                    </h3>
                    <p className="text-muted-foreground max-sm:text-sm">{text}</p>
                    {price !== undefined && (
                      <p className="mt-0.5 font-medium tabular-nums">Từ {money(price)}</p>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="home-ways" className={SECTION}>
        <h2 id="home-ways" className={cn(HEADING, 'mb-8 max-w-2xl')}>
          Tự làm với AI, hoặc giao cho designer
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Way
            title="Tự thiết kế với AI"
            text="Bạn chọn mẫu, AI vẽ áo của đội ngay trên trang. Chưa ưng thì sửa bằng lời, mỗi ngày có số lượt nhất định."
            href="/gallery"
            action="Chọn mẫu áo"
            className="bg-surface-stone"
          />
          <Way
            title="Làm cùng designer"
            text="Designer của cửa hàng nhận yêu cầu, nhắn tin với bạn và gửi ảnh mẫu để duyệt. Phần thiết kế miễn phí."
            href="/messages"
            action="Chat với designer"
            className="bg-surface-inverse text-surface-inverse-foreground"
            dark
          />
        </div>
      </section>

      {wall.length > 0 && (
        <section
          aria-labelledby="home-wall"
          className={cn(FULL_BLEED, SECTION, 'overflow-hidden bg-surface-stone pt-14 sm:pt-20')}
        >
          <div className={FRAME}>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <h2 id="home-wall" className={HEADING}>
                {total} mẫu để bắt đầu
              </h2>
              <Link href="/gallery" className={buttonVariants({ size: 'lg' })}>
                Xem tất cả mẫu
              </Link>
            </div>
            <ul className="grid grid-cols-3 gap-x-2 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
              {wall.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/gallery/${item.id}`}
                    aria-label={`Xem mẫu ${item.name}`}
                    className={cn('group block', RING)}
                  >
                    <KitSide
                      template={item}
                      side="back"
                      className="transition-transform duration-300 ease-[var(--ease-out-expo)] motion-safe:group-hover:scale-[1.04]"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {/* Printed shirts have a cooler backdrop, so they stand edge to edge in a band of their own. */}
          <ul className="mt-12 grid grid-cols-3 sm:mt-16 lg:grid-cols-6">
            {prints.map((print) => (
              <li key={print.id} className="overflow-hidden">
                <Link
                  href={`/studio?mau=${print.id}`}
                  aria-label={`Xem mẫu ${print.name}`}
                  className={cn('group block', RING)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={templateImageUrl(print) ?? undefined}
                    alt=""
                    loading="lazy"
                    className="aspect-square w-full object-cover transition-transform duration-300 ease-[var(--ease-out-expo)] motion-safe:group-hover:scale-[1.04]"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {priced.length > 0 && (
        <section
          aria-labelledby="home-prices"
          className={cn(
            SECTION,
            'grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]',
          )}
        >
          <div>
            <h2 id="home-prices" className={HEADING}>
              Càng đông, giá mỗi áo càng giảm
            </h2>
            <p className="mt-4 max-w-md leading-relaxed text-muted-foreground">
              Đây là giá thấp nhất của mỗi loại. Màu, chất vải và size có thể làm giá thay đổi, và
              bạn luôn thấy tổng tiền trước khi đặt cọc.
            </p>
          </div>
          <table className="w-full text-left sm:text-lg">
            <thead>
              <tr className="border-b border-foreground align-bottom">
                <th scope="col" className="pb-3 font-medium">
                  Số lượng
                </th>
                {priced.map((product) => (
                  <th key={product.id} scope="col" className="pb-3 pl-3 text-right font-medium">
                    {product.shirtType === 'PRINTED' ? 'Áo in hình' : 'Áo bóng đá'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[1, ...tiers].map((from) => (
                <tr key={from} className="border-b border-border">
                  <th scope="row" className="py-4 font-normal">
                    Từ {from} áo
                  </th>
                  {priced.map((product) => {
                    const percent = Math.max(
                      0,
                      ...product.discounts
                        .filter((d) => from >= d.minQuantity)
                        .map((d) => d.percent),
                    );
                    const price = prices[product.shirtType] ?? 0;
                    return (
                      <td key={product.id} className="py-4 pl-3 text-right font-medium">
                        {money(Math.round((price * (100 - percent)) / 100))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section aria-labelledby="home-steps" className={SECTION}>
        <h2 id="home-steps" className={cn(HEADING, 'mb-8')}>
          Đặt áo trong bốn bước
        </h2>
        <ol className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.name} className="border-t border-foreground pt-4">
              <h3 className="text-xl font-medium">
                <span className="tabular-nums">{index + 1}.</span> {step.name}
              </h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="home-questions"
        className={cn(SECTION, 'grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]')}
      >
        <h2 id="home-questions" className={HEADING}>
          Hỏi trước khi đặt
        </h2>
        <div className="border-t border-border">
          {QUESTIONS.map(({ ask, answer }) => (
            <details key={ask} className="group border-b border-border">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {ask}
                <Plus
                  aria-hidden="true"
                  className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-45"
                />
              </summary>
              <p className="max-w-prose pb-6 leading-relaxed text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="home-start"
        className={cn(
          FULL_BLEED,
          SECTION,
          '-mb-16 bg-surface-inverse text-surface-inverse-foreground sm:-mb-20',
        )}
      >
        <div className={cn(FRAME, 'flex flex-col items-start gap-6 py-16 sm:py-24')}>
          <h2
            id="home-start"
            className="font-serif text-[clamp(2.25rem,6vw,4.75rem)] leading-[1.16] font-medium tracking-[-0.025em]"
          >
            Giờ tới lượt <em>đội bạn.</em>
          </h2>
          <div className="flex flex-wrap gap-2">
            <Link href="/gallery" className={buttonVariants({ size: 'lg', variant: 'secondary' })}>
              Chọn mẫu áo
            </Link>
            <Link
              href="/messages"
              className={cn(
                buttonVariants({ size: 'lg', variant: 'outline' }),
                'border-surface-inverse-foreground/50 bg-transparent text-sm text-surface-inverse-foreground hover:border-surface-inverse-foreground hover:bg-transparent',
              )}
            >
              Chat với designer
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function Way({
  title,
  text,
  href,
  action,
  className,
  dark = false,
}: {
  title: string;
  text: string;
  href: string;
  action: string;
  className: string;
  dark?: boolean;
}) {
  return (
    <div
      className={cn('flex flex-col items-start p-6 sm:min-h-72 sm:justify-end sm:p-10', className)}
    >
      <h3 className="text-2xl font-medium">{title}</h3>
      <p className="mt-2 mb-6 max-w-md leading-relaxed">{text}</p>
      <Link
        href={href}
        className={buttonVariants({ size: 'lg', variant: dark ? 'secondary' : 'default' })}
      >
        {action}
      </Link>
    </div>
  );
}
