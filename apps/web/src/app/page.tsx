import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { PrintGallery, TeamKitGallery } from '@/components/print-gallery';
import { prints, services, teamKits } from '@/lib/studio-catalog';

export default function Home() {
  const footballCount = teamKits.filter(k => k.shirtType === 'FOOTBALL').length;
  const volleyballCount = teamKits.filter(k => k.shirtType === 'VOLLEYBALL').length;
  return (
    <div>
      <section className="grid overflow-hidden rounded-2xl bg-[#182e2b] text-white md:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col items-start justify-center px-7 py-12 sm:px-12 lg:px-16 lg:py-20">
          <h1 className="font-display text-[clamp(3.4rem,6.5vw,6.3rem)] leading-[1.06] tracking-tight">Thiết kế áo<br /><span className="text-[#c5ee98]">của bạn.</span></h1>
          <p className="mt-5 max-w-sm text-base leading-7 text-white/85">Chọn áo, gửi hình in hoặc logo đội. Xem mẫu trên áo và chỉnh từng chi tiết cùng AI.</p>
          <Link href="/studio" className="mt-7 inline-flex items-center gap-4 rounded-full bg-[#d8ffa9] px-6 py-3 font-semibold text-[#192d29] hover:bg-white">Bắt đầu thiết kế với AI <ArrowRight size={18} /></Link>
        </div>
        <Link href={`/studio?mau=${prints[0].id}`} className="group relative block min-h-0 overflow-hidden bg-surface-stone">
          <img src={prints[0].image} alt={`Mẫu áo in hình ${prints[0].name}`} className="aspect-[5/4] h-full max-h-[510px] w-full object-cover transition-transform duration-500 group-hover:scale-[1.025]" />
          <span className="absolute right-4 bottom-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-medium text-foreground">Thiết kế từ mẫu này <ArrowUpRight size={16} /></span>
        </Link>
      </section>
      <section aria-label="Chọn loại áo" className="my-6 grid gap-2 sm:grid-cols-3 sm:gap-4">
        {Object.entries(services).map(([type, label]) => <Link key={type} href={`/studio?loai=${type}`} className="flex items-center justify-between rounded-xl border border-border px-5 py-4 font-medium hover:bg-surface-subtle">{label}<ArrowRight size={17} /></Link>)}
      </section>
      <section className="mt-14">
        <div className="mb-5 flex items-end justify-between gap-3"><h2 className="text-2xl font-semibold sm:text-3xl">Mẫu áo in hình</h2><Link href="/gallery#gallery-printed" className="text-sm underline underline-offset-4">Xem đủ {prints.length} mẫu</Link></div>
        <PrintGallery limit={3} />
      </section>
      <section className="mt-14">
        <div className="mb-5 flex items-end justify-between gap-3"><h2 className="text-2xl font-semibold sm:text-3xl">Mẫu bộ bóng đá</h2><Link href="/gallery#gallery-football" className="text-sm underline underline-offset-4">Xem đủ {footballCount} mẫu</Link></div>
        <TeamKitGallery shirtType="FOOTBALL" limit={3} />
      </section>
      <section className="mt-14">
        <div className="mb-5 flex items-end justify-between gap-3"><h2 className="text-2xl font-semibold sm:text-3xl">Mẫu bộ bóng chuyền</h2><Link href="/gallery#gallery-volleyball" className="text-sm underline underline-offset-4">Xem đủ {volleyballCount} mẫu</Link></div>
        <TeamKitGallery shirtType="VOLLEYBALL" limit={3} />
      </section>
    </div>
  );
}
