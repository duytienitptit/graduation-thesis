'use client';

import Link from 'next/link';
import { Badge, Empty, Loading, PageTitle, useAction, useLoad } from '@/components/admin-ui';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { DESIGNER_STATE_LABELS, listDesigners, setDesignerState } from '@/lib/admin-api';

function Designers() {
  const { data, error, reload } = useLoad(listDesigners, []);
  const action = useAction();

  async function change(userId: string, state: 'FREE' | 'PAUSED') {
    if (await action.run(() => setDesignerState(userId, state))) reload();
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Designer"
        text="Designer đang giữ task thì trả task về hàng chờ ở trang Task trước khi đổi trạng thái."
      />
      {action.error && <ErrorNote>{action.error}</ErrorNote>}
      <Loading error={error} data={data} />
      {data?.length === 0 && (
        <Empty>Chưa có designer nào. Tạo tài khoản vai trò Designer ở trang Tài khoản.</Empty>
      )}
      {!!data?.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Designer</th>
                <th>Trạng thái</th>
                <th>Đang giữ</th>
                <th>Xong / Đã đóng</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.userId}>
                  <td>
                    <strong>{d.name}</strong>
                    <small className="block text-muted-foreground">{d.email}</small>
                    {!d.active && <Badge tone="red">Đã khóa</Badge>}
                  </td>
                  <td>
                    <Badge
                      tone={d.state === 'FREE' ? 'green' : d.state === 'BUSY' ? 'amber' : 'red'}
                    >
                      {DESIGNER_STATE_LABELS[d.state]}
                    </Badge>
                  </td>
                  <td>
                    {d.currentTasks.length
                      ? d.currentTasks.map((t) => (
                          <Link
                            key={t.id}
                            href={`/admin/tasks/${t.id}`}
                            title={t.requirement}
                            className="block max-w-xs truncate underline"
                          >
                            {t.requirement}
                          </Link>
                        ))
                      : '—'}
                  </td>
                  <td>
                    {d.doneCount} / {d.closedCount}
                  </td>
                  <td>
                    {d.state === 'PAUSED' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={action.busy}
                        onClick={() => void change(d.userId, 'FREE')}
                      >
                        Cho làm lại
                      </Button>
                    ) : d.state === 'FREE' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={action.busy}
                        onClick={() => void change(d.userId, 'PAUSED')}
                      >
                        Tạm dừng
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdminDesignersPage() {
  return <RoleGate roles={['ADMIN']}>{() => <Designers />}</RoleGate>;
}
