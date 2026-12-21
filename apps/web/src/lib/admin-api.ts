import {
  actionsFor,
  type CustomerCheck,
  type KitColour,
  type KitCut,
  type KitSleeve,
  type KitZones,
  type OrderAction,
} from '@shirt-design/shared';
import { api, Order, OrderEventAction, OrderStatus, Quote, Role, TaskStatus } from '@/lib/api';

const send = <T>(path: string, method: string, body: unknown) =>
  api<T>(path, { method, body: JSON.stringify(body) });

const page = (n: number) => (n > 1 ? `page=${n}` : '');

/* Orders, for admins and the workshop. */

export type OrderActionName = OrderAction;

export const ACTION_LABELS: Record<OrderActionName, string> = {
  CALLBACK: 'Hẹn gọi lại',
  ADJUST: 'Điều chỉnh đơn',
  CONFIRM: 'Xác nhận đơn',
  CANCEL: 'Hủy đơn',
  HANDOFF: 'Bàn giao xưởng',
  RECEIVE: 'Tiếp nhận đơn',
  START_PRODUCTION: 'Bắt đầu sản xuất',
  COMPLETE_PRODUCTION: 'Hoàn tất sản xuất',
  SHIP: 'Xác nhận đã gửi hàng',
};

export { actionsFor };

/** An admin sees everything; the workshop sees printing and recipient details, without price or account information. */
export interface DeskOrder {
  id: string;
  code: string;
  status: OrderStatus;
  revision?: number;
  confirmedRevision?: number | null;
  phone?: string;
  contactName?: string;
  deliveryAddress?: string;
  depositAmount?: number;
  depositPaidAt?: string | null;
  depositTransId?: string | null;
  balanceDue?: number;
  note?: string;
  nextContactAt?: string | null;
  customerRepliedAt?: string | null;
  confirmDueAt?: string | null;
  customerCheck?: CustomerCheck | null;
  handoffNote: string | null;
  snapshot: Omit<Order['snapshot'], 'quote' | 'priceSource'> & {
    quote?: Quote | null;
    priceSource?: Order['snapshot']['priceSource'];
  };
  originalSnapshot?: Order['snapshot'];
  customer?: { id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
}

export interface DeskOrderDetail extends DeskOrder {
  events?: {
    id: string;
    action: OrderEventAction;
    note?: string;
    actor?: { name: string; role: Role };
    createdAt: string;
  }[];
  design: {
    lockedAt: string;
    source?: 'AI' | 'DESIGNER';
    answers: Record<string, string | string[]>;
    views: {
      type: string;
      description: string | null;
      /** For the "Tải ảnh" route, `GET /orders/:id/views/:fileId/file`. */
      fileId: string;
      imageUrl: string;
    }[];
  };
}

export const listDeskOrders = (n: number) => api<DeskOrder[]>(`/orders?${page(n)}`);

export interface WorkshopOverview {
  items: (DeskOrder & {
    handedOffAt: string | null;
    lastWorkshopUpdate: NonNullable<DeskOrderDetail['events']>[number] | null;
  })[];
  total: number;
  page: number;
  pageSize: number;
  counts: Partial<Record<OrderStatus, number>>;
}

export function listWorkshopOrders(
  filters: { page: number; status: OrderStatus | ''; search: string; sort: string },
  production = false,
) {
  const query = new URLSearchParams({ page: String(filters.page), sort: filters.sort });
  if (filters.status) query.set('status', filters.status);
  if (filters.search) query.set('search', filters.search);
  return api<WorkshopOverview>(`/orders/${production ? 'production' : 'workshop'}?${query}`);
}

export const getDeskOrder = (id: string) => api<DeskOrderDetail>(`/orders/${id}`);
export const actOnOrder = (id: string, body: Record<string, unknown>) =>
  send<DeskOrder>(`/orders/${id}/actions`, 'POST', body);

/* Figures. */

export interface Stats {
  users: number;
  designers: number;
  freeDesigners: number;
  designSessions: number;
  aiJobs: number;
  failedAiJobs: number;
  waitingTasks: number;
  activeTasks: number;
  slowTasks: number;
  orders: number;
  confirmedOrders: number;
  revenue: number;
}

export interface DayFigures {
  day: string;
  tasksCreated: number;
  tasksDone: number;
  tasksClosed: number;
  tasksCancelled: number;
  aiImages: number;
  aiFailed: number;
  aiCostUsd: number;
  ordersCreated: number;
  ordersConfirmed: number;
}

export interface DesignerFigures {
  userId: string;
  name: string;
  state: DesignerState;
  taken: number;
  done: number;
  closed: number;
  returned: number;
  avgTakeMinutes: number | null;
  avgWorkHours: number | null;
}

const range = (from?: string, to?: string) =>
  new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();

export const getStats = () => api<Stats>('/admin/stats');
export const getDaily = (from?: string, to?: string) =>
  api<{ from: string; to: string; days: DayFigures[] }>(`/admin/stats/daily?${range(from, to)}`);
export const getDesignerFigures = (from?: string, to?: string) =>
  api<{ from: string; to: string; designers: DesignerFigures[] }>(
    `/admin/stats/designers?${range(from, to)}`,
  );

/* Designers and tasks. */

export type DesignerState = 'FREE' | 'BUSY' | 'PAUSED';

export const DESIGNER_STATE_LABELS: Record<DesignerState, string> = {
  FREE: 'Rảnh',
  BUSY: 'Bận',
  PAUSED: 'Tạm dừng',
};

export interface AdminDesigner {
  userId: string;
  name: string;
  email: string;
  active: boolean;
  state: DesignerState;
  currentTasks: { id: string; requirement: string }[];
  doneCount: number;
  closedCount: number;
}

export const listDesigners = () => api<AdminDesigner[]>('/admin/designers');
export const setDesignerState = (userId: string, state: 'FREE' | 'PAUSED') =>
  send<AdminDesigner>(`/admin/designers/${userId}/state`, 'PATCH', { state });

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  WAITING: 'Đang chờ',
  ASSIGNED: 'Đang làm',
  DONE: 'Xong',
  CLOSED: 'Designer đã đóng',
  CANCELLED: 'Đã hủy',
};

export interface AdminTask {
  id: string;
  status: TaskStatus;
  requirement: string;
  productName: string | null;
  targetView: string | null;
  customer: { id: string; name: string };
  designer: { userId: string; name: string } | null;
  createdAt: string;
  queuedAt: string;
  assignedAt: string | null;
  slow: boolean;
  closeReason: string | null;
  cancelReason: string | null;
}

export const listAdminTasks = (filter: { status?: string; slow?: boolean }, n: number) =>
  api<AdminTask[]>(
    `/admin/tasks?${new URLSearchParams({
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.slow ? { slow: 'true' } : {}),
      ...(n > 1 ? { page: String(n) } : {}),
    })}`,
  );
export const requeueTask = (id: string, reason: string) =>
  send<AdminTask>(`/admin/tasks/${id}/requeue`, 'POST', { reason });
export const cancelAdminTask = (id: string, reason: string) =>
  send<AdminTask>(`/admin/tasks/${id}/cancel`, 'POST', { reason });

/* Accounts. */

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
  designer: { state: DesignerState } | null;
}

/** `search` is part of a name or email. */
export const listUsers = (n: number, search = '') =>
  api<AdminUser[]>(`/admin/users?${page(n)}&q=${encodeURIComponent(search)}`);
export const createUser = (body: { name: string; email: string; password: string; role: Role }) =>
  send<AdminUser>('/admin/users', 'POST', body);
export const updateUser = (id: string, body: { name: string; role: Role; active: boolean }) =>
  send<AdminUser>(`/admin/users/${id}`, 'PATCH', body);
/** A temporary password; it ends every login of the account. */
export const resetUserPassword = (id: string, password: string) =>
  send<AdminUser>(`/admin/users/${id}/password`, 'POST', { password });

/* Products. */

export type ShirtType = 'PRINTED' | 'FOOTBALL' | 'VOLLEYBALL';

export interface PricedOption {
  id: string;
  name: string;
  price: number;
  hex?: string;
}

export interface AdminProduct {
  id: string;
  name: string;
  shirtType: ShirtType;
  description: string;
  basePrice: number;
  colours: (PricedOption & { hex: string })[];
  materials: PricedOption[];
  sizes: PricedOption[];
  discounts: { minQuantity: number; percent: number }[];
  active: boolean;
}

export type ProductInput = Omit<AdminProduct, 'id'>;

export const listAdminProducts = () => api<AdminProduct[]>('/admin/products');
export const createProduct = (body: ProductInput) =>
  send<AdminProduct>('/admin/products', 'POST', body);
export const updateProduct = (id: string, body: ProductInput) =>
  send<AdminProduct>(`/admin/products/${id}`, 'PATCH', body);

/* Logs and AI jobs. */

export interface AuditRow {
  id: string;
  action: string;
  entityId: string;
  data: unknown;
  actor: { id: string; name: string; email: string };
  createdAt: string;
}

export interface AiJobRow {
  id: string;
  sessionId: string;
  customer: { id: string; name: string; email: string };
  kind: 'CREATE' | 'EDIT' | 'VIEW';
  status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';
  model: string | null;
  error: string | null;
  costUsd: number | null;
  durationMs: number | null;
  attempts: number;
  createdAt: string;
}

export const listLogs = (n: number) => api<AuditRow[]>(`/admin/logs?${page(n)}`);
export const listAiJobs = (n: number) => api<AiJobRow[]>(`/admin/ai-jobs?${page(n)}`);

/* Support. */

export interface Ticket {
  id: string;
  subject: string;
  body: string;
  status: 'OPEN' | 'RESOLVED';
  response: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { id: string; name: string; email: string; role: Role };
}

export const listTickets = (n: number) => api<Ticket[]>(`/tickets?${page(n)}`);
export const createTicket = (subject: string, body: string) =>
  send<Ticket>('/tickets', 'POST', { subject, body });
export const answerTicket = (id: string, status: 'OPEN' | 'RESOLVED', response: string) =>
  send<Ticket>(`/tickets/${id}`, 'PATCH', { status, response });

/** A gallery template as a manager sees it (`/admin/templates`), hidden ones included. */
export interface AdminTemplate {
  id: string;
  shirtType: 'PRINTED' | 'FOOTBALL' | 'VOLLEYBALL';
  name: string;
  detail: string;
  occasions: string[];
  style: string;
  defaults: Record<string, unknown>;
  promptHint: string;
  image: string | null;
  /** Team kits only: the back, when there is one. */
  backImage: string | null;
  colour: KitColour | null;
  cut: KitCut | null;
  sleeve: KitSleeve | null;
  /** Team kits only: where the live preview puts the logo and team name; null when it is off. */
  zones: KitZones | null;
  active: boolean;
  sortOrder: number;
  uploadedImage: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateFields {
  name: string;
  detail: string;
  occasions: string[];
  style: string;
  promptHint: string;
  /** Team kits only: the API refuses these for a printed shirt. */
  colour?: KitColour;
  cut?: KitCut;
  sleeve?: KitSleeve;
  previewInk?: 'light' | 'dark' | 'none';
}

export const listAdminTemplates = () => api<AdminTemplate[]>('/admin/templates');

/** The API converts the picture to WebP; the other answers come from the shirt type's usual values. */
export function createTemplate(
  shirtType: AdminTemplate['shirtType'],
  fields: TemplateFields,
  image: File,
  backImage?: File | null,
) {
  const form = new FormData();
  form.set('shirtType', shirtType);
  form.set('name', fields.name);
  form.set('detail', fields.detail);
  form.set('occasions', JSON.stringify(fields.occasions));
  form.set('style', fields.style);
  form.set('promptHint', fields.promptHint);
  for (const key of ['colour', 'cut', 'sleeve', 'previewInk'] as const) {
    if (fields[key]) form.set(key, fields[key]);
  }
  form.set('image', image);
  if (backImage) form.set('backImage', backImage);
  return api<AdminTemplate>('/admin/templates', { method: 'POST', body: form });
}

/** Any fields, or `{ active }` alone to hide or show the template. */
export const updateTemplate = (
  id: string,
  changes: Partial<TemplateFields> & { active?: boolean },
) => send<AdminTemplate>(`/admin/templates/${id}`, 'PATCH', changes);

export function replaceTemplateImage(id: string, image: File) {
  const form = new FormData();
  form.set('image', image);
  return api<AdminTemplate>(`/admin/templates/${id}/image`, { method: 'PUT', body: form });
}

export function replaceTemplateBack(id: string, image: File) {
  const form = new FormData();
  form.set('image', image);
  return api<AdminTemplate>(`/admin/templates/${id}/back-image`, { method: 'PUT', body: form });
}
