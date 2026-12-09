'use client';

import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { Loading, PageTitle, useLoad } from '@/components/admin-ui';
import { RoleGate } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { DESIGNER_STATE_LABELS, getDaily, getDesignerFigures, getStats } from '@/lib/admin-api';
import { money } from '@/lib/api';

function Stat({
  label,
  value,
  sub,
  href,
}: {
  label: string;
  value: string | number;
  sub?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span>{label}</span>
        {href && (
          <ArrowUpRight
            aria-hidden="true"
            className="size-4 text-muted-foreground transition-colors group-hover:text-foreground"
          />
        )}
      </div>
      <strong>{value}</strong>
      {sub && <small>{sub}</small>}
    </>
  );
  // Linked cards are bordered and show an arrow; figures without a page sit flat on a tint.
  return href ? (
    <Link
      href={href}
      className="stat-card group block hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {body}
    </Link>
  ) : (
    <div className="stat-card !border-transparent bg-surface-subtle">{body}</div>
  );
}

function Overview() {
  const { data: s, error } = useLoad(getStats, []);
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rangeError, setRangeError] = useState('');
  const daily = useLoad(() => getDaily(range.from, range.to), [range]);
  const designers = useLoad(() => getDesignerFigures(range.from, range.to), [range]);

  function apply(event: FormEvent) {
    event.preventDefault();
    // The API refuses these too; checking here gives one clear note instead of an error per table.
    if (from && to && from > to)
      return setRangeError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
    if (from && to && (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 > 366)
      return setRangeError('Khoảng ngày tối đa một năm.');
    setRangeError('');
    setRange({ from: from || undefined, to: to || undefined });
  }

  const days = daily.data ? [...daily.data.days].reverse() : null;

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle title="Tổng quan" text="Thẻ có mũi tên mở trang xử lí." />
      <Loading error={error} data={s} />
      {s && (
        <div className="stats-grid">
          <Stat
            label="Đơn hàng"
            value={s.orders}
            sub={`${s.confirmedOrders} đơn đã xác nhận trở đi`}
            href="/admin/orders"
          />
          <Stat
            label="Doanh thu đã chốt"
            value={money(s.revenue)}
            sub="Đơn đã xác nhận, bàn giao, xưởng nhận"
          />
          <Stat
            label="Task designer"
            value={`${s.activeTasks} đang làm`}
            sub={`${s.waitingTasks} đang chờ · ${s.slowTasks} cần chú ý`}
            href="/admin/tasks"
          />
          <Stat
            label="Designer"
            value={s.designers}
            sub={`${s.freeDesigners} đang rảnh`}
            href="/admin/designers"
          />
          <Stat label="Người dùng" value={s.users} href="/admin/users" />
          <Stat label="Phiên thiết kế" value={s.designSessions} />
          <Stat label="Ảnh AI" value={s.aiJobs} sub={`${s.failedAiJobs} lỗi`} href="/admin/logs" />
        </div>
      )}

      <form onSubmit={apply} className="mt-8 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Từ ngày
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Đến ngày
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <Button type="submit" variant="outline">
          Xem
        </Button>
        <span className="text-sm text-muted-foreground">
          {daily.data && `${daily.data.from} → ${daily.data.to} (mặc định 30 ngày gần nhất)`}
        </span>
        {rangeError && (
          <p role="alert" className="w-full text-sm font-medium text-destructive">
            {rangeError}
          </p>
        )}
      </form>

      <h2 className="mt-6 text-xl font-bold">Theo designer</h2>
      <Loading error={designers.error} data={designers.data} />
      {designers.data && (
        <div className="table-wrap mt-3">
          <table>
            <thead>
              <tr>
                <th>Designer</th>
                <th>Trạng thái</th>
                <th>Đã nhận</th>
                <th>Xong</th>
                <th>Đã đóng</th>
                <th>Bị trả lại</th>
                <th>Nhận sau (phút)</th>
                <th>Làm trong (giờ)</th>
              </tr>
            </thead>
            <tbody>
              {designers.data.designers.map((d) => (
                <tr key={d.userId}>
                  <td>{d.name}</td>
                  <td>{DESIGNER_STATE_LABELS[d.state]}</td>
                  <td>{d.taken}</td>
                  <td>{d.done}</td>
                  <td>{d.closed}</td>
                  <td>{d.returned}</td>
                  <td>{d.avgTakeMinutes ?? '—'}</td>
                  <td>{d.avgWorkHours ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-8 text-xl font-bold">Theo ngày</h2>
      <Loading error={daily.error} data={days} />
      {days && (
        <div className="table-wrap mt-3">
          <table>
            <thead>
              <tr>
                <th>Ngày</th>
                <th>Task mới</th>
                <th>Task xong</th>
                <th>Task đóng</th>
                <th>Task hủy</th>
                <th>Ảnh AI</th>
                <th>AI lỗi</th>
                <th>Chi phí AI (USD)</th>
                <th>Đơn mới</th>
                <th>Đơn xác nhận</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day}>
                  <td className="whitespace-nowrap">{d.day}</td>
                  <td>{d.tasksCreated}</td>
                  <td>{d.tasksDone}</td>
                  <td>{d.tasksClosed}</td>
                  <td>{d.tasksCancelled}</td>
                  <td>{d.aiImages}</td>
                  <td>{d.aiFailed}</td>
                  <td>{d.aiCostUsd.toFixed(3)}</td>
                  <td>{d.ordersCreated}</td>
                  <td>{d.ordersConfirmed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdminPage() {
  return <RoleGate roles={['ADMIN']}>{() => <Overview />}</RoleGate>;
}
