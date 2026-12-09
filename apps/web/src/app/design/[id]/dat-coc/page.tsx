'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { OrderPanel, PriceLine } from '@/components/order-panel';
import { StepBar } from '@/components/studio/step-bar';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, getSession, getWorkspace, type DesignSession, type Workspace } from '@/lib/api';
import { hasLogo, viewLabel } from '@/lib/views';
import { useUser } from '@/lib/use-user';
import { DEPOSIT_PERCENT } from '@shirt-design/shared';

/** Step 4: the deposit for a locked design, on its own page. */
export default function DepositPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useUser();
  const [session, setSession] = useState<DesignSession | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([getSession(id), getWorkspace(id)])
      .then(([loaded, work]) => {
        // Only a locked design has a deposit; anything earlier goes back to its step.
        if (work.status !== 'LOCKED' || !work.lockedProductId) {
          router.replace(`/design/${id}`);
          return;
        }
        setSession(loaded);
        setWorkspace(work);
      })
      .catch((e: ApiError) =>
        setError(e.status === 404 || e.status === 403 ? 'Không tìm thấy thiết kế này.' : e.message),
      );
  }, [id, user, router]);

  if (error)
    return (
      <div className="mx-auto max-w-5xl">
        <ErrorNote>{error}</ErrorNote>
      </div>
    );

  if (!session || !workspace?.lockedProductId) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-10 w-full" />
        <div className="grid gap-6 md:grid-cols-12">
          <Skeleton className="h-96 md:col-span-7" />
          <Skeleton className="h-64 md:col-span-5" />
        </div>
      </div>
    );
  }

  const spec = session.specSnapshot;
  const views = workspace.views.filter((view) => view.status === 'APPROVED' && view.imageUrl);
  const openStep = (step: number) => router.push(`/design/${id}?buoc=${step + 1}`);

  return (
    <div className="mx-auto max-w-5xl pb-20">
      <StepBar current={3} reachable={[0, 1, 2, 3]} onSelect={openStep} />
      <header className="border-b border-border pb-5">
        <Link
          href={`/design/${id}?buoc=3`}
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Quay lại: Duyệt và chốt
        </Link>
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">Đặt cọc</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {spec.product.name} đã được chốt. Đặt cọc {DEPOSIT_PERCENT}% để gửi đơn cho cửa hàng.
        </p>
      </header>

      <div className="mt-6 grid gap-6 md:grid-cols-12 md:items-start lg:gap-8">
        {/* OrderPanel spaces itself for a page section; here the grid does it. */}
        <div className="md:col-span-7 [&>section]:mt-0">
          <OrderPanel
            key={workspace.lockedProductId}
            lockedProductId={workspace.lockedProductId}
            designId={id}
          />
        </div>

        <aside
          aria-label="Thiết kế đã chốt"
          className="rounded-md border border-border bg-card p-5 md:sticky md:top-20 md:col-span-5"
        >
          <h2 className="text-base font-medium text-foreground">Thiết kế đã chốt</h2>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {views.map((view) => (
              <li key={view.id}>
                {/* eslint-disable-next-line @next/next/no-img-element -- expiring storage link */}
                <img
                  src={view.imageUrl!}
                  alt={viewLabel(view, hasLogo(session.answers))}
                  className="aspect-square w-full rounded-sm bg-surface-stone object-contain"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {viewLabel(view, hasLogo(session.answers))}
                </p>
              </li>
            ))}
          </ul>
          <dl className="mt-4 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Loại áo</dt>
            <dd>{spec.product.name}</dd>
            <dt className="text-muted-foreground">Màu áo</dt>
            <dd>{spec.colourFromDesign ? 'Theo thiết kế' : spec.colour.name}</dd>
            <dt className="text-muted-foreground">Chất liệu</dt>
            <dd>{spec.material.name}</dd>
            <dt className="text-muted-foreground">Size, số lượng</dt>
            <dd className="tabular-nums">
              {spec.size || '—'} · {spec.quantity} áo
            </dd>
            <dt className="text-muted-foreground">Tạm tính</dt>
            <dd>
              <PriceLine quote={spec.quote ?? null} />
            </dd>
          </dl>
        </aside>
      </div>
    </div>
  );
}
