'use client';

import { useState } from 'react';
import {
  Badge,
  Empty,
  Loading,
  PageTitle,
  Pager,
  shortId,
  time,
  useLoad,
} from '@/components/admin-ui';
import { RoleGate } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { listAiJobs, listLogs } from '@/lib/admin-api';

const ACTION_LABELS: Record<string, string> = {
  USER_CREATED: 'Tạo tài khoản',
  USER_UPDATED: 'Sửa tài khoản',
  PASSWORD_RESET: 'Đặt lại mật khẩu',
  PRODUCT_CREATED: 'Tạo sản phẩm',
  PRODUCT_UPDATED: 'Sửa sản phẩm',
  DESIGNER_STATE: 'Đổi trạng thái designer',
  TASK_REQUEUED: 'Trả task về hàng chờ',
  TASK_CANCELLED: 'Hủy task',
  TEMPLATE_CREATED: 'Tạo mẫu áo',
  TEMPLATE_UPDATED: 'Sửa mẫu áo',
  // Support requests are gone, but their old rows stay in the log.
  TICKET_ANSWERED: 'Trả lời yêu cầu hỗ trợ',
};

const STATE_LABELS: Record<string, string> = { FREE: 'Rảnh', BUSY: 'Bận', PAUSED: 'Tạm dừng' };
const ROLE_NAMES: Record<string, string> = {
  CUSTOMER: 'Khách hàng',
  DESIGNER: 'Designer',
  ADMIN: 'Quản trị',
  PRODUCTION: 'Sản xuất',
};

/** What changed, in words; the stored data stays as it is for the API. */
function detail(action: string, raw: unknown): string {
  const d = (raw ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  switch (action) {
    case 'TASK_REQUEUED':
    case 'TASK_CANCELLED':
      return `Lý do: ${text(d.reason)}${d.designerId ? '' : ' (chưa có designer nhận)'}`;
    case 'DESIGNER_STATE':
      return `${STATE_LABELS[text(d.from)] ?? d.from} → ${STATE_LABELS[text(d.to)] ?? d.to}`;
    case 'USER_CREATED':
      return `${text(d.name)} · ${text(d.email)} · ${ROLE_NAMES[text(d.role)] ?? d.role}`;
    case 'PASSWORD_RESET':
      return `${text(d.name)} · ${text(d.email)}`;
    case 'USER_UPDATED':
      return [
        text(d.name),
        ROLE_NAMES[text(d.role)] ?? text(d.role),
        d.active === false ? 'đã khóa' : 'hoạt động',
      ]
        .filter(Boolean)
        .join(' · ');
    case 'PRODUCT_CREATED':
    case 'PRODUCT_UPDATED': {
      const price =
        typeof d.basePrice === 'number' ? `giá gốc ${d.basePrice.toLocaleString('vi-VN')} đ` : '';
      return [text(d.name), price, d.active === false ? 'tạm ẩn' : 'đang bán']
        .filter(Boolean)
        .join(' · ');
    }
    case 'TEMPLATE_CREATED':
      return [text(d.name), d.active === false ? 'đang ẩn' : ''].filter(Boolean).join(' · ');
    case 'TEMPLATE_UPDATED':
      // An edit stores only what changed, so each part shows only when it is there.
      return [
        text(d.name),
        d.imageFileId ? 'ảnh mới' : '',
        d.active === false ? 'đã ẩn' : d.active === true ? 'đang hiện' : '',
        d.promptHint ? 'sửa mô tả cho AI' : '',
      ]
        .filter(Boolean)
        .join(' · ');
    default:
      return '';
  }
}

const JOB_STATUS_LABELS = {
  QUEUED: 'Đang chờ',
  RUNNING: 'Đang chạy',
  DONE: 'Xong',
  FAILED: 'Lỗi',
} as const;
const KIND_LABELS = { CREATE: 'Tạo ảnh', EDIT: 'Sửa ảnh', VIEW: 'Tạo góc' } as const;

function AuditTab() {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(() => listLogs(page), [page]);
  return (
    <>
      <Loading error={error} data={data} />
      {data?.length === 0 && <Empty>Chưa có thao tác nào.</Empty>}
      {!!data?.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Người làm</th>
                <th>Thao tác</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap">{time(row.createdAt)}</td>
                  <td>{row.actor.name}</td>
                  <td>
                    {ACTION_LABELS[row.action] ?? row.action}
                    <small className="block text-muted-foreground">#{shortId(row.entityId)}</small>
                  </td>
                  <td className="max-w-md break-words">{detail(row.action, row.data)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
    </>
  );
}

function AiTab() {
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(() => listAiJobs(page), [page]);
  return (
    <>
      <Loading error={error} data={data} />
      {data?.length === 0 && <Empty>Chưa có yêu cầu AI nào.</Empty>}
      {!!data?.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Khách</th>
                <th>Loại</th>
                <th>Trạng thái</th>
                <th>Model</th>
                <th>Thời gian chạy</th>
                <th>Chi phí (USD)</th>
              </tr>
            </thead>
            <tbody>
              {data.map((job) => (
                <tr key={job.id}>
                  <td className="whitespace-nowrap">{time(job.createdAt)}</td>
                  <td>{job.customer.name}</td>
                  <td>{KIND_LABELS[job.kind]}</td>
                  <td>
                    <Badge
                      tone={
                        job.status === 'DONE' ? 'green' : job.status === 'FAILED' ? 'red' : 'amber'
                      }
                    >
                      {JOB_STATUS_LABELS[job.status]}
                    </Badge>
                    {job.error && (
                      <small className="block max-w-xs break-words text-destructive">
                        {job.error}
                      </small>
                    )}
                  </td>
                  <td>{job.model ?? '—'}</td>
                  <td>
                    {job.durationMs !== null ? `${(job.durationMs / 1000).toFixed(1)} giây` : '—'}
                  </td>
                  <td>{job.costUsd ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
    </>
  );
}

function Logs() {
  const [tab, setTab] = useState<'audit' | 'ai'>('audit');
  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle title="Nhật kí" text="Thao tác của quản trị và các lần gọi AI tạo ảnh." />
      <div className="mb-4 flex gap-2">
        <Button variant={tab === 'audit' ? 'default' : 'outline'} onClick={() => setTab('audit')}>
          Thao tác quản trị
        </Button>
        <Button variant={tab === 'ai' ? 'default' : 'outline'} onClick={() => setTab('ai')}>
          Yêu cầu AI
        </Button>
      </div>
      {tab === 'audit' ? <AuditTab /> : <AiTab />}
    </div>
  );
}

export default function AdminLogsPage() {
  return <RoleGate roles={['ADMIN']}>{() => <Logs />}</RoleGate>;
}
