import Link from 'next/link';
import { DEPOSIT_PERCENT } from '@shirt-design/shared';
import { KitPair } from '@/components/kit/kit-preview';
import { PrintGallery, TeamKitGallery } from '@/components/print-gallery';
import { buttonVariants } from '@/components/ui/button';
import { money, templateImageUrl, type DesignTemplate } from '@/lib/api';
import { startingPrices } from '@/lib/starting-prices';
import { SHOP_SECTIONS, shopSection } from '@/lib/template-labels';
import { loadProducts, loadTemplates } from '@/lib/templates-server';
import { cn } from '@/lib/utils';

const STEPS = [
  { name: 'Thiết kế', text: 'Chọn mẫu, thêm logo và tên đội. AI hoặc designer làm mẫu cho bạn.' },
  { name: 'Số lượng và size', text: 'Nhập size, tên và số của từng người. Giá tính lại ngay.' },
  { name: 'Duyệt và chốt', text: 'Xem lại từng ảnh mẫu, danh sách và tổng tiền.' },
  {
    name: 'Đặt cọc',
    text: `Cọc ${DEPOSIT_PERCENT}%. Bạn xác nhận đơn lần cuối rồi xưởng mới in.`,
  },
];

export default async function Home() {
  // Without the API the page still shows its first section, the two ways to design and the steps.
  const [loaded, products] = await Promise.all([loadTemplates(), loadProducts()]);
  const templates = loaded ?? [];
  const prices = startingPrices(products);
  const ofType = (type: string) => templates.filter((t) => shopSection(t) === type && t.image);
  // The first sample that shows both sides; the others stand for their type below.
  const pick = (type: string, skip?: DesignTemplate) => {
    const items = ofType(type).filter((t) => t.id !== skip?.id);
    return items.find((t) => t.backImage) ?? items[0];
  };
  const hero = pick('national');

  return (
    <div>
      <section className="grid items-center bg-surface-stone max-sm:-mx-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col items-start px-5 pt-9 pb-2 sm:px-12 lg:py-16 lg:pr-4 lg:pl-14">
          <h1 className="font-display text-[clamp(2.75rem,6vw,5.25rem)] leading-[1.14] uppercase">
            Áo đội
            <br />
            của bạn
          </h1>
          <p className="mt-4 max-w-sm leading-relaxed">
            Chọn một bộ có sẵn, thêm logo và tên đội. Bạn duyệt mẫu rồi mới đặt cọc.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/gallery" className={buttonVariants({ size: 'lg' })}>
              Chọn mẫu
            </Link>
            <Link href="/studio" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
              Thiết kế với AI
            </Link>
          </div>
        </div>
        {hero && (
          <Link
            href={`/gallery/${hero.id}`}
            aria-label={`Xem mẫu ${hero.name}`}
            className="block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <KitPair template={hero} sample eager className="aspect-[3/2] w-full lg:px-6" />
          </Link>
        )}
      </section>

      <section aria-labelledby="home-types" className="mt-16 sm:mt-20">
        <h2 id="home-types" className="mb-6 text-2xl font-medium">
          Bạn đặt áo gì?
        </h2>
        <ul className="grid gap-x-3 gap-y-6 sm:grid-cols-3">
          {SHOP_SECTIONS.map(({ type, title, text }) => {
            const sample = pick(type, hero);
            const image = sample && templateImageUrl(sample);
            const price = prices[type === 'PRINTED' ? 'PRINTED' : 'FOOTBALL'];
            return (
              <li key={type}>
                <Link
                  href={`/gallery?loai=${type}`}
                  className="group block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 max-sm:grid max-sm:grid-cols-[9rem_minmax(0,1fr)] max-sm:items-center max-sm:gap-4"
                >
                  {sample && sample.backImage ? (
                    <KitPair template={sample} sample className="aspect-square w-full" />
                  ) : (
                    <span className="block aspect-square overflow-hidden bg-surface-stone">
                      {image && (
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

      {SHOP_SECTIONS.map(({ type, title }) => {
        const count = ofType(type).length;
        if (!count) return null;
        return (
          <section
            key={type}
            aria-label={`Mẫu ${title.replace(/^Áo/, 'áo')}`}
            className="mt-16 sm:mt-20"
          >
            <div className="mb-6 flex items-end justify-between gap-3">
              <h2 className="text-2xl font-medium">Mẫu {title.replace(/^Áo/, 'áo')}</h2>
              <Link
                href={`/gallery?loai=${type}`}
                className="shrink-0 text-sm underline underline-offset-4 max-sm:py-3"
              >
                Xem đủ {count} mẫu
              </Link>
            </div>
            {type === 'PRINTED' ? (
              <PrintGallery templates={templates} limit={4} />
            ) : (
              <TeamKitGallery templates={templates} group={type} prices={prices} limit={4} />
            )}
          </section>
        );
      })}

      <section aria-labelledby="home-ways" className="mt-16 sm:mt-20">
        <h2 id="home-ways" className="mb-6 text-2xl font-medium">
          Hai cách làm mẫu
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Way
            title="Tự thiết kế với AI"
            text="Bạn chọn mẫu hoặc mô tả ý tưởng, AI vẽ mẫu ngay trên trang. Chưa ưng thì sửa bằng lời, mỗi ngày có số lượt nhất định."
            href="/studio"
            action="Thiết kế với AI"
            className="bg-surface-stone"
          />
          <Way
            title="Làm cùng designer"
            text="Designer của cửa hàng nhận yêu cầu, nhắn tin với bạn và gửi ảnh mẫu để duyệt. Phần thiết kế miễn phí."
            href="/studio?nho=designer"
            action="Nhờ designer"
            className="bg-surface-inverse text-surface-inverse-foreground"
            dark
          />
        </div>
      </section>

      <section aria-labelledby="home-steps" className="mt-16 sm:mt-20">
        <h2 id="home-steps" className="mb-6 text-2xl font-medium">
          Đặt áo trong bốn bước
        </h2>
        <ol className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.name} className="border-t border-foreground pt-4">
              <h3 className="font-medium">
                <span className="tabular-nums">{index + 1}.</span> {step.name}
              </h3>
              <p className="mt-1.5 leading-relaxed text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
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
