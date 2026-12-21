'use client';

import { Search } from 'lucide-react';
import { FormEvent, useState } from 'react';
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import {
  AdminUser,
  createUser,
  DESIGNER_STATE_LABELS,
  listUsers,
  resetUserPassword,
  updateUser,
} from '@/lib/admin-api';
import { Role, ROLE_LABELS, type User } from '@/lib/api';

const ROLES = Object.keys(ROLE_LABELS) as Role[];

function Users({ me }: { me: User }) {
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const { data, error, reload } = useLoad(() => listUsers(page, search), [page, search]);
  const [resetting, setResetting] = useState<AdminUser | null>(null);
  const [editing, setEditing] = useState<AdminUser | null | undefined>(undefined);

  function find(text: string) {
    setSearch(text.trim());
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Tài khoản"
        text="Khách, designer, quản trị và xưởng. Lưu thay đổi sẽ đăng xuất tài khoản đó."
      >
        <Button onClick={() => setEditing(null)}>Thêm tài khoản</Button>
      </PageTitle>
      <form
        role="search"
        className="mb-4 flex max-w-xl gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          find(typed);
        }}
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Tìm tài khoản theo tên hoặc email</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            className="pl-10"
            value={typed}
            maxLength={100}
            onChange={(e) => {
              setTyped(e.target.value);
              // Emptying the box shows every account again without another press.
              if (!e.target.value) find('');
            }}
            placeholder="Tên hoặc email…"
          />
        </label>
        <Button type="submit" variant="outline" className="h-11">
          Tìm
        </Button>
      </form>
      <Loading error={error} data={data} />
      {data?.length === 0 && <Empty>Không có tài khoản nào khớp.</Empty>}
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
                      </small>
                    )}
                  </td>
                  <td>
                    {u.active ? (
                      <Badge tone="green">Hoạt động</Badge>
                    ) : (
                      <Badge tone="red">Đã khóa</Badge>
                    )}
                  </td>
                  <td>{time(u.createdAt)}</td>
                  <td>
                    <div className="flex justify-end gap-2">
                      {u.id !== me.id && (
                        <Button size="sm" variant="outline" onClick={() => setResetting(u)}>
                          Đặt lại mật khẩu
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setEditing(u)}>
                        Sửa
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
      {resetting && <ResetPassword user={resetting} close={() => setResetting(null)} />}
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

/** A temporary password that the manager reads out; the person changes it after logging in. */
function ResetPassword({ user, close }: { user: AdminUser; close: () => void }) {
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => resetUserPassword(user.id, password))) setDone(true);
  }

  return (
    <Modal title={`Đặt lại mật khẩu ${user.email}`} close={close}>
      {done ? (
        <div className="grid gap-4">
          <p role="status" className="text-sm leading-relaxed">
            Đã đặt mật khẩu tạm và đăng xuất tài khoản này ở mọi nơi. Hãy đọc mật khẩu cho{' '}
            {user.name} và nhắc họ đổi lại: đăng nhập, rồi bấm vào tên mình.
          </p>
          <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 font-mono break-all">
            {password}
          </p>
          <div>
            <Button onClick={close}>Xong</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Trước khi đặt lại, hãy chắc chắn người gọi là chủ tài khoản. Với khách, gọi lại số điện
            thoại trên đơn hàng, hoặc hỏi mã đơn gần nhất.
          </p>
          <div className="grid gap-1.5">
            <label htmlFor="temporary-password" className="font-semibold">
              Mật khẩu tạm (ít nhất 10 kí tự)
            </label>
            <PasswordInput
              id="temporary-password"
              required
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Đặt mật khẩu tạm'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function UserForm({
  user,
  close,
  done,
}: {
  user: AdminUser | null;
  close: () => void;
  done: () => void;
}) {
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>(user?.role ?? 'CUSTOMER');
  const [active, setActive] = useState(user?.active ?? true);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() =>
      user
        ? updateUser(user.id, { name, role, active })
        : createUser({ name, email, password, role }),
    );
    if (ok) done();
  }

  return (
    <Modal title={user ? `Sửa ${user.email}` : 'Thêm tài khoản'} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-1.5">
          <span className="font-semibold">Họ tên</span>
          <input
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {!user && (
          <>
            <label className="grid gap-1.5">
              <span className="font-semibold">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <div className="grid gap-1.5">
              <label htmlFor="new-user-password" className="font-semibold">
                Mật khẩu ban đầu (ít nhất 10 kí tự)
              </label>
              <PasswordInput
                id="new-user-password"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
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
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="!w-auto"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            Cho phép hoạt động
          </label>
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
  return <RoleGate roles={['ADMIN']}>{(user) => <Users me={user} />}</RoleGate>;
}
