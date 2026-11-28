'use client';

import { FormEvent, useState } from 'react';
import { Badge, Loading, PageTitle, Pager, time, useAction, useLoad } from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import { AdminUser, createUser, DESIGNER_STATE_LABELS, listUsers, updateUser } from '@/lib/admin-api';
import { Role, ROLE_LABELS } from '@/lib/api';

const ROLES = Object.keys(ROLE_LABELS) as Role[];

function Users() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => listUsers(page), [page]);
  const [editing, setEditing] = useState<AdminUser | null | undefined>(undefined);

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle title="Tài khoản" text="Khách, designer, quản trị và xưởng. Lưu thay đổi sẽ đăng xuất tài khoản đó.">
        <Button onClick={() => setEditing(null)}>Thêm tài khoản</Button>
      </PageTitle>
      <Loading error={error} data={data} />
      {!!data?.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th>Vai trò</th>
                <th>Trạng thái</th>
                <th>Tạo lúc</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                    <small className="block text-muted-foreground">{u.email}</small>
                  </td>
                  <td>
                    {ROLE_LABELS[u.role]}
                    {u.designer && (
                      <small className="block text-muted-foreground">
                        {DESIGNER_STATE_LABELS[u.designer.state]}
                        {u.designer.telegramLinked ? ` · Telegram @${u.designer.telegramUsername ?? ''}` : ''}
                      </small>
                    )}
                  </td>
                  <td>{u.active ? <Badge tone="green">Hoạt động</Badge> : <Badge tone="red">Đã khóa</Badge>}</td>
                  <td>{time(u.createdAt)}</td>
                  <td>
                    <Button size="sm" variant="outline" onClick={() => setEditing(u)}>
                      Sửa
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
      {editing !== undefined && (
        <UserForm
          user={editing}
          close={() => setEditing(undefined)}
          done={() => {
            setEditing(undefined);
            reload();
          }}
        />
      )}
    </div>
  );
}

function UserForm({ user, close, done }: { user: AdminUser | null; close: () => void; done: () => void }) {
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(user?.role ?? 'CUSTOMER');
  const [active, setActive] = useState(user?.active ?? true);
  const [unlink, setUnlink] = useState(false);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() =>
      user
        ? updateUser(user.id, { name, role, active, ...(unlink ? { unlinkTelegram: true } : {}) })
        : createUser({ name, email, password, role }),
    );
    if (ok) done();
  }

  return (
    <Modal title={user ? `Sửa ${user.email}` : 'Thêm tài khoản'} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-1.5">
          <span className="font-semibold">Họ tên</span>
          <input required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {!user && (
          <>
            <label className="grid gap-1.5">
              <span className="font-semibold">Email</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="grid gap-1.5">
              <span className="font-semibold">Mật khẩu ban đầu (ít nhất 10 kí tự)</span>
              <input
                type="password"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </>
        )}
        <label className="grid gap-1.5">
          <span className="font-semibold">Vai trò</span>
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        {user && (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="!w-auto" checked={active} onChange={(e) => setActive(e.target.checked)} />
              Cho phép hoạt động
            </label>
            {user.designer?.telegramLinked && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="!w-auto" checked={unlink} onChange={(e) => setUnlink(e.target.checked)} />
                Gỡ liên kết Telegram
              </label>
            )}
          </>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu tài khoản'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminUsersPage() {
  return <RoleGate roles={['ADMIN']}>{() => <Users />}</RoleGate>;
}
