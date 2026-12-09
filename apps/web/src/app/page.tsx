import Link from 'next/link';
import { ArrowRight, ArrowUpRight, UserRound } from 'lucide-react';
import { PrintGallery, TeamKitGallery } from '@/components/print-gallery';
import { StartingPrice } from '@/components/starting-price';
import { templateImageUrl } from '@/lib/api';
import { loadTemplates } from '@/lib/templates-server';

export default async function Home() {
  // Without the API the home page still shows its first section; the samples need the gallery.
  const templates = (await loadTemplates()) ?? [];
  const count = (type: string) => templates.filter((t) => t.shirtType === type).length;
  const hero = templates.find((t) => t.shirtType === 'PRINTED' && t.image);
  const heroImage = hero && templateImageUrl(hero);
  return (
    <div>
      <section className="grid overflow-hidden rounded-2xl bg-[#182e2b] text-white md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col items-start justify-center px-7 py-12 sm:px-12 lg:px-16 lg:py-20">
          <h1 className="font-display text-[clamp(3.4rem,6.5vw,6.3rem)] leading-[1.06] tracking-tight">
            Thiết kế áo
            <br />
            <span className="text-[#c5ee98]">của bạn.</span>
          </h1>
          <p className="mt-5 max-w-sm text-base leading-7 text-white/85">
            Chọn áo, gửi hình in hoặc logo đội. Xem mẫu trên áo và chỉnh từng chi tiết cùng AI.
          </p>
          <Link
            href="/studio"
            className="mt-7 inline-flex items-center gap-4 rounded-full bg-[#d8ffa9] px-6 py-3 font-semibold text-[#192d29] hover:bg-white"
          >
            Bắt đầu thiết kế với AI <ArrowRight size={18} />
          </Link>
          <p className="mt-6 flex max-w-sm items-start gap-2.5 text-sm leading-6 text-white/80">
            <UserRound size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-[#c5ee98]" />
            <span>Muốn người thật vẽ? Designer của cửa hàng nhận thiết kế cùng bạn, miễn phí.</span>
          </p>
          <StartingPrice className="mt-2 pl-[1.75rem] text-sm font-medium text-white" />
        </div>
        {hero && heroImage ? (
          <Link
            href={`/studio?mau=${hero.id}`}
            className="group relative block min-h-0 overflow-hidden bg-surface-stone"
          >
            <img
              src={heroImage}
              alt={`Mẫu áo in hình ${hero.name}`}
              className="aspect-[5/4] h-full max-h-[510px] w-full object-cover transition-transform duration-500 group-hover:scale-[1.025]"
            />
            <span className="absolute right-4 bottom-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-foreground">
              Thiết kế từ mẫu này <ArrowUpRight size={16} />
            </span>
          </Link>
        ) : (
          <div aria-hidden="true" className="aspect-[5/4] max-h-[510px] bg-surface-stone" />
        )}
      </section>
      <section className="mt-14">
        <div className="mb-5 flex items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold sm:text-3xl">Mẫu áo in hình</h2>
          <Link href="/gallery#gallery-printed" className="text-sm underline underline-offset-4">
            Xem đủ {count('PRINTED')} mẫu
          </Link>
        </div>
        <PrintGallery templates={templates} limit={3} />
      </section>
      <section className="mt-14">
        <div className="mb-5 flex items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold sm:text-3xl">Mẫu bộ bóng đá</h2>
          <Link href="/gallery#gallery-football" className="text-sm underline underline-offset-4">
            Xem đủ {count('FOOTBALL')} mẫu
          </Link>
        </div>
        <TeamKitGallery templates={templates} shirtType="FOOTBALL" limit={3} />
      </section>
      <section className="mt-14">
        <div className="mb-5 flex items-end justify-between gap-3">
          <h2 className="text-2xl font-semibold sm:text-3xl">Mẫu bộ bóng chuyền</h2>
          <Link href="/gallery#gallery-volleyball" className="text-sm underline underline-offset-4">
            Xem đủ {count('VOLLEYBALL')} mẫu
          </Link>
        </div>
        <TeamKitGallery templates={templates} shirtType="VOLLEYBALL" limit={3} />
      </section>
    </div>
  );
}
