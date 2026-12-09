'use client';

import { ErrorNote } from '@/components/error-note';
import { Role, User } from '@/lib/api';
import { useUser } from '@/lib/use-user';

/** Shows the page only to the given roles; the API checks again on every call. */
export function RoleGate({
  roles,
  children,
}: {
  roles: Role[];
  children: (user: User) => React.ReactNode;
}) {
  const { user, error } = useUser();
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!user) return null;
  if (!roles.includes(user.role))
    return <ErrorNote>Tài khoản của bạn không có quyền xem trang này.</ErrorNote>;
  return <>{children(user)}</>;
}
