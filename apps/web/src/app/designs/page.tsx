'use client';

import { ChevronRight, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Heading, Modal } from '@/components/common';
import { ColouredShirtPreview } from '@/components/shirt-preview';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ApiError, DesignSession, hideSession, listSessions, money } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { useUser } from '@/lib/use-user';

const STATUS_LABELS: Record<DesignSession['status'], string> = {
  ANSWERING: 'Đang trả lời câu hỏi',
  ANSWERED: 'Đang thiết kế',
  VIEWS: 'Đang duyệt các góc',
  LOCKED: 'Đã chốt sản phẩm',
  DESIGNER: 'Đang làm với designer',
};

const STATUS_TONES: Record<DesignSession['status'], 'neutral' | 'active' | 'pending' | 'success'> =
  {
    ANSWERING: 'neutral',
    ANSWERED: 'active',
    DESIGNER: 'pending',
    VIEWS: 'active',
    LOCKED: 'success',
  };

type Filter = 'all' | 'open' | 'locked';

const changed = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso));

/** Material, size and count as far as the customer has chosen them, then the total. */
function details(spec: DesignSession['specSnapshot']) {
  const kit = spec.kitOrder;
  const count = kit ? kit.members.length : spec.quantity;
  return [
    spec.material.name,
    !kit && spec.size ? `Size ${spec.size}` : null,
    count > 0 ? `${count} áo` : null,
    spec.quote ? money(spec.quote.total) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

const titleOf = (spec: DesignSession['specSnapshot']) =>
  spec.colourFromDesign
    ? spec.product.name
    : `${spec.product.name}, ${spec.colour.name.toLowerCase()}`;

/** A locked shirt or one with the designer stays; the API also refuses a draft with a view task open. */
const removable = (status: DesignSession['status']) => status !== 'LOCKED' && status !== 'DESIGNER';

function SessionRow({
  session: { id, status, specSnapshot: spec, imageUrl, changedAt },
  onRemove,
}: {
  session: DesignSession;
  onRemove: () => void;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="flex items-center transition-colors hover:bg-surface-subtle">
      <Link
        href={`/design/${id}`}
        className="group flex min-w-0 flex-1 items-center justify-between gap-4 p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <div className="size-16 shrink-0 overflow-hidden rounded-xs bg-surface-stone">
            {imageUrl && !broken ? (
              // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
              <img
                src={imageUrl}
                alt=""
                onError={() => setBroken(true)}
                className="size-full object-contain"
              />
            ) : (
              <ColouredShirtPreview
                shirtType={spec.product.shirtType}
                colourHex={spec.colourFromDesign ? '#e7e5e4' : spec.colour.hex}
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-medium text-foreground">{titleOf(spec)}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums sm:text-sm">
              {details(spec)}
            </p>
            {changedAt && (
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                Sửa lần cuối {changed(changedAt)}
              </p>
            )}
            <Badge tone={STATUS_TONES[status]} className="mt-2 sm:hidden">
              {STATUS_LABELS[status]}
            </Badge>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <Badge tone={STATUS_TONES[status]} className="max-sm:hidden">
            {STATUS_LABELS[status]}
          </Badge>
          <ChevronRight
            aria-hidden="true"
            className="hidden size-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 sm:block"
          />
        </div>
      </Link>
      {removable(status) ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Xóa bản nháp ${titleOf(spec)}`}
          title="Xóa bản nháp"
          onClick={onRemove}
          className="mr-3 shrink-0 text-muted-foreground hover:text-destructive sm:mr-4"
        >
          <Trash2 className="size-4" />
        </Button>
      ) : (
        // Keeps the badges and arrows of every row in one column.
        <span aria-hidden="true" className="mr-3 size-9 shrink-0 max-sm:size-11 sm:mr-4" />
      )}
    </div>
  );
}

const REMOVE_ERRORS: Record<string, string> = {
  'not-removable': 'Bản nháp này đang có task với designer hoặc đã chốt nên không xóa được.',
};

function RemoveDraft({
  session,
  close,
  removed,
}: {
  session: DesignSession;
  close: () => void;
  removed: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await hideSession(session.id);
      removed();
    } catch (e) {
      const err = e as ApiError;
      setError((err.code && REMOVE_ERRORS[err.code]) || err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Xóa bản nháp?" close={close}>
      <p className="text-sm text-muted-foreground">
        “{titleOf(session.specSnapshot)}” sẽ biến mất khỏi danh sách và không mở lại được. Lượt AI
        đã dùng không được hoàn lại.
      </p>
      {error && <ErrorNote className="mt-3">{error}</ErrorNote>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={close}>
          Giữ lại
        </Button>
        <Button variant="destructive" disabled={busy} onClick={() => void remove()}>
          Xóa bản nháp
        </Button>
      </div>
    </Modal>
  );
}

/** The customer's design sessions; the shell header links here. */
function CustomerDesigns() {
  const { user } = useUser();
  const [sessions, setSessions] = useState<DesignSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [removing, setRemoving] = useState<DesignSession | null>(null);
  const { notify } = useApp();

  // Newest change first, so the draft the customer just left is on top.
  const sorted = useMemo(
    () =>
      sessions &&
      [...sessions].sort((a, b) =>
        (b.changedAt ?? b.createdAt).localeCompare(a.changedAt ?? a.createdAt),
      ),
    [sessions],
  );
  const counts = {
    all: sorted?.length ?? 0,
    open: sorted?.filter((s) => s.status !== 'LOCKED').length ?? 0,
    locked: sorted?.filter((s) => s.status === 'LOCKED').length ?? 0,
  };
  const shown = sorted?.filter(
    (s) => filter === 'all' || (filter === 'locked') === (s.status === 'LOCKED'),
  );

  useEffect(() => {
    if (user?.role !== 'CUSTOMER') return;
    listSessions()
      .then(setSessions)
      .catch((e: ApiError) => setError(e.message));
  }, [user]);

  return (
    <div className="mx-auto max-w-5xl pb-16">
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

          {!!sorted?.length && (
            <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
              <TabsList aria-label="Lọc thiết kế">
                <TabsTrigger value="all">Tất cả ({counts.all})</TabsTrigger>
                <TabsTrigger value="open">Đang làm ({counts.open})</TabsTrigger>
                <TabsTrigger value="locked">Đã chốt ({counts.locked})</TabsTrigger>
              </TabsList>
              <TabsContent value={filter}>
                {shown?.length ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                    {shown.map((session) => (
                      <li key={session.id}>
                        <SessionRow session={session} onRemove={() => setRemoving(session)} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-6 text-sm text-muted-foreground">
                    {filter === 'locked'
                      ? 'Chưa có áo nào đã chốt.'
                      : 'Không có bản nháp nào đang làm.'}
                  </p>
                )}
              </TabsContent>
            </Tabs>
          )}

          {removing && (
            <RemoveDraft
              session={removing}
              close={() => setRemoving(null)}
              removed={() => {
                setSessions((all) => all && all.filter((s) => s.id !== removing.id));
                setRemoving(null);
                notify('Đã xóa bản nháp.');
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

export default function DesignsPage() {
  return <RoleGate roles={['CUSTOMER']}>{() => <CustomerDesigns />}</RoleGate>;
}
