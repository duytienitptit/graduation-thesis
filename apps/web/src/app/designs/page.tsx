'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ColouredShirtPreview, Heading } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, DesignSession, listSessions, money } from '@/lib/api';
import { useUser } from '@/lib/use-user';

const STATUS_LABELS: Record<DesignSession['status'], string> = {
  ANSWERING: 'Đang trả lời câu hỏi',
  ANSWERED: 'Đang thiết kế',
  VIEWS: 'Đang duyệt các góc',
  LOCKED: 'Đã chốt sản phẩm',
  DESIGNER: 'Đang làm với designer',
};

const STATUS_TONES: Record<
  DesignSession['status'],
  'neutral' | 'active' | 'pending' | 'success'
> = {
  ANSWERING: 'neutral',
  ANSWERED: 'active',
  DESIGNER: 'pending',
  VIEWS: 'active',
  LOCKED: 'success',
};

/** The customer's design sessions; the shell header links here. */
export default function DesignsPage() {
  const { user, error: userError } = useUser();
  const [sessions, setSessions] = useState<DesignSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role !== 'CUSTOMER') return;
    listSessions()
      .then(setSessions)
      .catch((e: ApiError) => setError(e.message));
  }, [user]);

  return (
    <div className="mx-auto max-w-5xl pb-16">
      {userError && <ErrorNote>{userError}</ErrorNote>}

      {user?.role === 'CUSTOMER' && (
        <>
          <Heading
            title="Áo của bạn"
            text="Tiếp tục các bản nháp đang thiết kế hoặc xem lại sản phẩm bạn đã chốt."
          >
            <Link href="/" className={buttonVariants({ size: 'lg' })}>
              Thiết kế áo mới
            </Link>
          </Heading>

          {error && <ErrorNote className="mb-6">{error}</ErrorNote>}

          {sessions === null && !error && (
            <div className="space-y-3">
              {[0, 1, 2].map((slot) => (
                <Skeleton key={slot} className="h-20 w-full rounded-md" />
              ))}
            </div>
          )}

          {sessions?.length === 0 && (
            <EmptyState
              title="Bạn chưa có thiết kế nào"
              description="Hãy chọn một loại áo hoặc mẫu có sẵn trong thư viện để bắt đầu."
              action={
                <div className="flex flex-wrap gap-2">
                  <Link href="/" className={buttonVariants()}>
                    Chọn dòng áo
                  </Link>
                  <Link href="/gallery" className={buttonVariants({ variant: 'outline' })}>
                    Xem thư viện mẫu
                  </Link>
                </div>
              }
            />
          )}

          {!!sessions?.length && (
            <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
              {sessions.map(({ id, status, specSnapshot: spec }) => (
                <li key={id}>
                  <Link
                    href={`/design/${id}`}
                    className="group flex items-center justify-between gap-4 p-4 transition-colors outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                      <div className="size-14 shrink-0 overflow-hidden rounded-xs bg-surface-stone">
                        <ColouredShirtPreview
                          shirtType={spec.product.shirtType}
                          colourHex={spec.colour.hex}
                          compact
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-base font-medium text-foreground">
                          {spec.product.name}, {spec.colour.name.toLowerCase()}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums sm:text-sm">
                          {spec.material.name} · Size {spec.size} · SL {spec.quantity}
                          {spec.quote ? ` · ${money(spec.quote.total)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>
                      <ChevronRight
                        aria-hidden="true"
                        className="hidden size-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 sm:block"
                      />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
