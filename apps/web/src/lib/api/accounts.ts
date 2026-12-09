import { type Role } from '@shirt-design/shared';
import { api } from './client';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export const ROLE_LABELS: Record<Role, string> = {
  CUSTOMER: 'Khách hàng',
  DESIGNER: 'Designer',
  ADMIN: 'Quản trị',
  PRODUCTION: 'Sản xuất',
};

export const getMe = () => api<User>('/auth/me');

export const login = (email: string, password: string) =>
  api<User>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });

export const register = (name: string, email: string, password: string) =>
  api<User>('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) });

export const logout = () => api<void>('/auth/logout', { method: 'POST' });

/** Ends every login of the account, this one too: the user logs in again with the new password. */
export const changePassword = (currentPassword: string, password: string) =>
  api<{ ok: true }>('/auth/password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, password }),
  });
