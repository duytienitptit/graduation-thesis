'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import {
  Badge,
  Empty,
  Loading,
  PageTitle,
  Pager,
  time,
  useAction,
  useLoad,
} from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  AdminTask,
  cancelAdminTask,
  listAdminTasks,
  requeueTask,
  TASK_STATUS_LABELS,
} from '@/lib/admin-api';
import { TaskStatus } from '@/lib/api';

type Pending = { task: AdminTask; kind: 'requeue' | 'cancel' };

function Tasks() {
  const params = useSearchParams();
  const [status, setStatus] = useState<TaskStatus | ''>((params.get('status') as TaskStatus) ?? '');
  const [slow, setSlow] = useState(false);
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<Pending | null>(null);
  const { data, error, reload } = useLoad(
    () => listAdminTasks({ status: status || undefined, slow }, page),
    [status, slow, page],
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Task designer"
        text="Trả task về hàng chờ khi designer im lặng, hủy khi khách đổi ý."
      />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <select
          className="max-w-[14rem]"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as TaskStatus | '');
            setPage(1);
          }}
          aria-label="Lọc theo trạng thái"
        >
          <option value="">Mọi trạng thái</option>
          {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((key) => (
            <option key={key} value={key}>
              {TASK_STATUS_LABELS[key]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="!w-auto"
            checked={slow}
            onChange={(e) => {
              setSlow(e.target.checked);
              setPage(1);
            }}
          />
          <span title="Không ai nhận sau 2 giờ làm việc, hoặc designer im lặng 24 giờ">
            Chỉ task cần chú ý
          </span>
        </label>
      </div>
      <Loading error={error} data={data} />
      {data?.length === 0 && <Empty>Không có task nào phù hợp.</Empty>}
      {!!data?.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Yêu cầu</th>
                <th>Khách</th>
                <th>Designer</th>
                <th>Trạng thái</th>
                <th>Vào hàng chờ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((t) => (
                <tr key={t.id}>
                  <td className="max-w-sm">
                    <strong>
                      {t.productName}
                      {t.targetView &&
                        `, chỉ ${({ FRONT: 'mặt trước', BACK: 'mặt sau', CLOSE_UP: 'góc cận', EXTRA: 'góc thêm' } as Record<string, string>)[t.targetView] ?? t.targetView}`}
                    </strong>
                    <small className="block">{t.requirement}</small>
                  </td>
                  <td>{t.customer.name}</td>
                  <td>{t.designer?.name ?? '—'}</td>
                  <td>
                    <Badge
                      tone={
                        t.status === 'DONE'
                          ? 'green'
                          : t.status === 'CANCELLED' || t.status === 'CLOSED'
                            ? 'red'
                            : 'amber'
                      }
                    >
                      {TASK_STATUS_LABELS[t.status]}
                    </Badge>
                    {t.slow && (
                      <small className="block font-semibold text-destructive">
                        {t.status === 'WAITING' ? 'Chưa ai nhận' : 'Designer im lặng'}
                      </small>
                    )}
                    {(t.cancelReason || t.closeReason) && (
                      <small className="block text-muted-foreground">
                        {t.cancelReason || t.closeReason}
                      </small>
                    )}
                  </td>
                  <td className="whitespace-nowrap">{time(t.queuedAt)}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/admin/tasks/${t.id}`}
                        className={buttonVariants({ size: 'sm', variant: 'outline' })}
                      >
                        Xem trao đổi
                      </Link>
                      {t.status === 'ASSIGNED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPending({ task: t, kind: 'requeue' })}
                        >
                          Trả về hàng chờ
                        </Button>
                      )}
                      {(t.status === 'ASSIGNED' || t.status === 'WAITING') && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => setPending({ task: t, kind: 'cancel' })}
                        >
                          Hủy
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
      {pending && (
        <ReasonDialog
          pending={pending}
          close={() => setPending(null)}
          done={() => {
            setPending(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

function ReasonDialog({
  pending,
  close,
  done,
}: {
  pending: Pending;
  close: () => void;
  done: () => void;
}) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const requeue = pending.kind === 'requeue';

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() =>
      requeue
        ? requeueTask(pending.task.id, reason.trim())
        : cancelAdminTask(pending.task.id, reason.trim()),
    );
    if (ok) done();
  }

  return (
    <Modal title={requeue ? 'Trả task về hàng chờ' : 'Hủy task'} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          {requeue
            ? `${pending.task.designer?.name} sẽ về Rảnh và không xem được task nữa. Chat được giữ cho designer sau; lý do hiện trong chat.`
            : 'Khách sẽ thấy lý do hủy, và thiết kế quay về bước chỉnh bằng AI.'}
        </p>
        <label className="grid gap-1.5">
          <span className="font-semibold">Lý do</span>
          <textarea
            rows={3}
            required
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div>
          <Button
            type="submit"
            disabled={busy || !reason.trim()}
            variant={requeue ? 'default' : 'destructive'}
          >
            {requeue ? 'Trả về hàng chờ' : 'Hủy task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminTasksPage() {
  return (
    <RoleGate roles={['ADMIN']}>
      {() => (
        <Suspense>
          <Tasks />
        </Suspense>
      )}
    </RoleGate>
  );
}
