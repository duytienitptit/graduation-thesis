
const CONFIGURED_API = new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000');

// On this machine, call the API on the same loopback name as the page (localhost or 127.0.0.1),
// so each name keeps its own login cookie: a customer in one tab, an admin in another.
const LOOPBACK = ['localhost', '127.0.0.1'];
if (
  typeof window !== 'undefined' &&
  LOOPBACK.includes(window.location.hostname) &&
  LOOPBACK.includes(CONFIGURED_API.hostname)
) {
  CONFIGURED_API.hostname = window.location.hostname;
}
const API_URL = CONFIGURED_API.origin;

export type Role = 'CUSTOMER' | 'DESIGNER' | 'ADMIN' | 'PRODUCTION';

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

export interface AnswerError {
  questionId: string;
  code: 'unknown' | 'invalid' | 'too-long' | 'too-many-files' | 'too-many-picks' | 'required';
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly answerErrors: AnswerError[] = [],
    readonly code?: string,
  ) {
    super(message);
  }
}

export const apiUrl = API_URL;

/** The login lives in an httpOnly cookie that the API sets; the page never sees the token. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    // A form (FormData) sets its own multipart type with the boundary.
    headers: typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {},
  }).catch(() => {
    throw new ApiError('Không kết nối được máy chủ. Hãy kiểm tra API đã chạy chưa rồi thử lại.');
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(`Máy chủ từ chối yêu cầu (mã ${res.status}).`, res.status, body?.errors, body?.code);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const getMe = () => api<User>('/auth/me');

export const login = (email: string, password: string) =>
  api<User>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });

export const register = (name: string, email: string, password: string) =>
  api<User>('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) });

export const logout = () => api<void>('/auth/logout', { method: 'POST' });

export interface Option {
  id: string;
  name: string;
}

/** A choice with the price it adds to each shirt, in VND. */
export type PricedOption = Option & { price: number };

export interface Product extends Option {
  shirtType: string;
  description: string;
  basePrice: number;
  colours: (PricedOption & { hex: string })[];
  materials: PricedOption[];
  /** The id is the size label, such as "M". */
  sizes: PricedOption[];
  discounts: { minQuantity: number; percent: number }[];
}

export interface ChosenSpecs {
  productId: string;
  colourId: string;
  materialId: string;
  size: string;
  quantity: number;
}

export interface Quote {
  listUnitPrice: number;
  discountPercent: number;
  unitPrice: number;
  quantity: number;
  total: number;
  currency: 'VND';
}

const VND = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

export const money = (value: number) => VND.format(value);

/**
 * True when a team kit takes its colours from the design, so the catalog colour is only for
 * pricing. Orders from before the flag carry the draft's colour name "Theo thiết kế".
 */
export const colourFromDesign = (spec: { colourFromDesign?: boolean; colour: { name: string } }) =>
  !!spec.colourFromDesign || spec.colour.name === 'Theo thiết kế';

export type Answers = Record<string, string | string[]>;

export type SessionStatus = 'ANSWERING' | 'ANSWERED' | 'VIEWS' | 'LOCKED' | 'DESIGNER';

export interface DesignSession {
  id: string;
  status: SessionStatus;
  answers: Answers;
  createdAt: string;
  /** Only in the list: the front view, else the newest image, else null. */
  imageUrl?: string | null;
  /** Only in the list: the later of the session's own change and its newest image. */
  changedAt?: string;
  specSnapshot: {
    product: Option & { shirtType: string };
    colour: Option & { hex: string };
    material: Option;
    size: string;
    quantity: number;
    /** The price shown when the session began; older sessions have none. */
    quote?: Quote;
    /** A team template with no colour chosen takes its palette from the design. */
    colourFromDesign?: boolean;
    /** The order list from step 2. Sessions from before it have none. */
    kitOrder?: { members: Member[]; ready: boolean; revision: number };
  };
}

interface BaseQuestion {
  id: string;
  label: string;
  required: boolean;
  hint?: string;
  visibleWhen?: { questionId: string; equals: string };
  /** Required only when another question has this answer. */
  requiredWhen?: { questionId: string; equals: string };
}

export type Question = BaseQuestion &
  (
    /** `image` is a path under this app's public folder; the file may not exist yet. */
    | { type: 'choice'; options: { value: string; label: string; image?: string }[] }
    | { type: 'text' | 'longText'; placeholder?: string }
    | { type: 'upload'; maxFiles: number }
    | { type: 'colours'; options: { value: string; label: string; hex: string }[]; maxPicks: number }
    /** The gallery template, or `none` for "Tự thiết kế từ đầu". */
    | { type: 'template' }
  );

export interface QuestionSet {
  sections: { title: string; questions: Question[] }[];
}

export const listProducts = () => api<Product[]>('/catalog/products');

export const listSessions = () => api<DesignSession[]>('/design/sessions');

export const getSession = (id: string) => api<DesignSession>(`/design/sessions/${id}`);

/** "Xóa bản nháp": hides a draft that is not locked and has no task waiting or in progress. */
export const hideSession = (id: string) => api<void>(`/design/sessions/${id}`, { method: 'DELETE' });

export const getQuestions = (productId: string) =>
  api<QuestionSet>(`/design/products/${productId}/questions`);

export const getQuote = (specs: ChosenSpecs) =>
  api<Quote>('/catalog/quote', { method: 'POST', body: JSON.stringify(specs) });

/** Starts a session; with a gallery template, its answers fill the draft. */
export const createSession = (specs: ChosenSpecs & { templateId?: string }) =>
  api<DesignSession>('/design/sessions', { method: 'POST', body: JSON.stringify(specs) });

/** A studio draft: size and quantity come later, in the order list. */
export const startDraft = (body: { productId: string; colourId?: string; templateId?: string }) =>
  api<DesignSession>('/design/kits', { method: 'POST', body: JSON.stringify(body) });

/** Step 2: one row per shirt. Returns the new specs with their price. */
export const saveRoster = (id: string, members: Member[]) =>
  api<DesignSession['specSnapshot']>(`/design/sessions/${id}/roster`, {
    method: 'PUT',
    body: JSON.stringify({ members }),
  });


export type Occasion = 'class' | 'team' | 'company' | 'event' | 'friends' | 'family';

export interface DesignTemplate {
  id: string;
  shirtType: string;
  name: string;
  /** The card's second line, such as "Meme hài · Minh họa giữa ngực"; may be empty. */
  detail: string;
  occasions: Occasion[];
  style: string;
  defaults: Answers;
  /** The API path of the preview image, or null while it does not exist. */
  image: string | null;
}

export const listTemplates = () => api<DesignTemplate[]>('/design/templates');

/** Template images are served by the API, so their path needs the API's address. */
export const templateImageUrl = (template: DesignTemplate) =>
  template.image ? `${API_URL}${template.image}` : null;

export const saveAnswers = (id: string, answers: Answers) =>
  api<DesignSession>(`/design/sessions/${id}/answers`, {
    method: 'PUT',
    body: JSON.stringify({ answers }),
  });

export const submitAnswers = (id: string) =>
  api<DesignSession>(`/design/sessions/${id}/answers/submit`, { method: 'POST' });

export const getImageUrl = async (fileId: string) =>
  (await api<{ url: string }>(`/files/${fileId}/download-url`)).url;

export interface DesignVersion {
  id: string;
  parentVersionId: string | null;
  source: 'AI' | 'DESIGNER';
  editRequest: string | null;
  createdAt: string;
  imageUrl: string;
}

export interface ProductView {
  id: string;
  type: 'FRONT' | 'BACK' | 'CLOSE_UP' | 'EXTRA';
  position: number;
  status: 'PENDING' | 'READY' | 'APPROVED';
  description: string | null;
  jobStatus: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | null;
  imageUrl: string | null;
  /** Who made the view's image: the AI or a designer. */
  source: 'AI' | 'DESIGNER' | null;
  /** The latest designer task for this view, if any. */
  task: DesignTask | null;
}

export type TaskStatus = 'WAITING' | 'ASSIGNED' | 'DONE' | 'CANCELLED' | 'CLOSED';

export interface DesignTask {
  id: string;
  status: TaskStatus;
  requirement: string;
  designerName: string | null;
  waitReason: 'out-of-hours' | 'no-free-designer' | null;
  noTakerNotice: boolean;
  closeReason: string | null;
}

export const isOpenTask = (task: DesignTask | null | undefined) =>
  task?.status === 'WAITING' || task?.status === 'ASSIGNED';

export interface Member { name: string; size: string; number: string; lines: string }
export interface KitSpecs {
  product: Option;
  quantity: number;
  kitOrder: { members: Member[]; ready: boolean; revision: number };
  quote?: Quote;
}

export interface Workspace {
  kitSpecs?: KitSpecs | null;
  status: SessionStatus;
  lockedProductId: string | null;
  task: DesignTask | null;
  views: ProductView[];
  versions: DesignVersion[];
  latestJob: {
    connectionFailed?: boolean;
    id: string;
    kind: 'CREATE' | 'EDIT';
    status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';
  } | null;
  usage: { used: number; limit: number; remaining: number; resetsAt: string };
  /** The texts the AI prints from the answers, on the front and on the back. */
  printedTexts: { front: string[]; back: string[] };
}

export const getWorkspace = (id: string) => api<Workspace>(`/design/sessions/${id}/workspace`);

export const createImage = (id: string) =>
  api<{ id: string }>(`/design/sessions/${id}/images`, { method: 'POST' });

export const editImage = (id: string, versionId: string, request: string) =>
  api<{ id: string }>(`/design/sessions/${id}/edits`, {
    method: 'POST',
    body: JSON.stringify({ versionId, request }),
  });

/** "Vẽ lại chữ": the AI redraws the answers' front texts on this image. 1 credit. */
export const redrawText = (id: string, versionId: string) =>
  api<{ id: string }>(`/design/sessions/${id}/text-redraws`, {
    method: 'POST',
    body: JSON.stringify({ versionId }),
  });

export const createViewTask = (id: string, viewId: string, requirement: string) =>
  api<unknown>(`/design/sessions/${id}/views/${viewId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ requirement }),
  });

export const cancelTask = (id: string) => api<void>(`/tasks/${id}/cancel`, { method: 'POST' });

export const closeTask = (id: string, reason: string) =>
  api<void>(`/tasks/${id}/close`, { method: 'POST', body: JSON.stringify({ reason }) });

export const createTask = (id: string, versionId: string, requirement: string) =>
  api<unknown>(`/design/sessions/${id}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ versionId, requirement }),
  });

export interface DesignerSummary {
  state: 'FREE' | 'BUSY' | 'PAUSED';
}

export const getDesignerMe = () => api<DesignerSummary>('/designers/me');

export interface DesignerTaskRow {
  id: string;
  status: DesignTask['status'];
  requirement: string;
  productName: string;
  customerName: string;
  assignedAt: string | null;
  doneAt: string | null;
  closedAt: string | null;
  viewLabel: string | null;
}

export interface WaitingTaskRow {
  id: string;
  requirement: string;
  productName: string;
  colourName: string;
  customerName: string;
  viewLabel: string | null;
  queuedAt: string;
  imageUrl: string;
}

export const getDesignerTasks = () =>
  api<{ current: DesignerTaskRow | null; waiting: WaitingTaskRow[]; past: DesignerTaskRow[] }>(
    '/designers/me/tasks',
  );

/** The task is still waiting and the designer is Free; the first press wins. */
export const takeTask = (id: string) =>
  api<{ ok: true; taskId: string }>(`/tasks/${id}/take`, { method: 'POST' });

export interface TaskDetail {
  id: string;
  side: 'CUSTOMER' | 'DESIGNER' | 'ADMIN';
  status: DesignTask['status'];
  sessionId: string;
  requirement: string;
  customerName: string;
  designerName: string | null;
  closeReason: string | null;
  targetView: { type: string; label: string } | null;
  product: { name: string; colour: string; material: string; size: string; quantity: number };
  referenceImageUrl: string;
  answers: { id: string; label: string; text: string }[];
  uploads: string[];
  agreedVersionId: string | null;
  finalVersionId: string | null;
  finalImageUrl: string | null;
  backDescription: string | null;
  backImageUrl: string | null;
}

export interface TaskMessage {
  id: string;
  taskId: string;
  senderName: string;
  senderRole: Role;
  kind: 'TEXT' | 'FILE' | 'SAMPLE' | 'FINAL';
  text: string | null;
  versionId: string | null;
  createdAt: string;
  imageUrl: string | null;
  attachment: { url: string; mimeType: string } | null;
}

export const getTask = (id: string) => api<TaskDetail>(`/tasks/${id}`);

export const getTaskMessages = (id: string) => api<TaskMessage[]>(`/tasks/${id}/messages`);

export const sendTaskMessage = (id: string, message: { text?: string; fileId?: string }) =>
  api<TaskMessage>(`/tasks/${id}/messages`, { method: 'POST', body: JSON.stringify(message) });

export const sendSample = (id: string, fileId: string, text?: string) =>
  api<TaskMessage>(`/tasks/${id}/samples`, {
    method: 'POST',
    body: JSON.stringify({ fileId, text }),
  });

export const agreeToSample = (id: string, versionId: string) =>
  api<void>(`/tasks/${id}/agree`, { method: 'POST', body: JSON.stringify({ versionId }) });

export const sendFinal = (
  id: string,
  final: { fileId: string; backDescription?: string; backFileId?: string },
) => api<TaskMessage>(`/tasks/${id}/final`, { method: 'POST', body: JSON.stringify(final) });

export const finishTask = (id: string) => api<void>(`/tasks/${id}/done`, { method: 'POST' });

export const chooseMainImage = (id: string, versionId: string) =>
  api<unknown>(`/design/sessions/${id}/main-image`, {
    method: 'POST',
    body: JSON.stringify({ versionId }),
  });

const viewAction = (action: string) => (id: string, viewId: string) =>
  api<unknown>(`/design/sessions/${id}/views/${viewId}/${action}`, { method: 'POST' });

export const generateView = viewAction('generate');
/** "Tạo lại": with a note, the AI edits the view's image as asked; without, it draws the view again. */
export const regenerateView = (id: string, viewId: string, note = '') =>
  api<unknown>(`/design/sessions/${id}/views/${viewId}/regenerate`, {
    method: 'POST',
    body: JSON.stringify(note.trim() ? { note: note.trim() } : {}),
  });
export const approveView = viewAction('approve');

export const addExtraView = (id: string, description: string) =>
  api<unknown>(`/design/sessions/${id}/views`, {
    method: 'POST',
    body: JSON.stringify({ description }),
  });

export const lockProduct = (id: string) =>
  api<unknown>(`/design/sessions/${id}/lock`, { method: 'POST' });

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg'];
const PDF_TYPE = 'application/pdf';

type UploadPurpose = 'REFERENCE' | 'CHAT' | 'FINAL_DESIGN';

/** Uploads straight to storage, then confirms it so the API checks the real file. */
async function upload(file: File, purpose: UploadPurpose) {
  const ticket = await api<{
    fileId: string;
    uploadUrl: string;
    headers: Record<string, string>;
  }>('/files/upload-url', {
    method: 'POST',
    body: JSON.stringify({ mimeType: file.type, size: file.size, purpose }),
  });

  const stored = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    headers: ticket.headers,
    body: file,
  }).catch(() => null);
  if (!stored?.ok) throw new ApiError('Không tải được tệp lên kho lưu trữ. Hãy thử lại.');

  await api<void>(`/files/${ticket.fileId}/complete`, { method: 'POST' }).catch((error) => {
    if (error instanceof ApiError && error.status === 400) {
      throw new ApiError('Nội dung tệp không đúng với loại tệp. Hãy chọn tệp khác.');
    }
    throw error;
  });
  return ticket.fileId;
}

function checkImage(file: File) {
  if (!IMAGE_TYPES.includes(file.type)) {
    throw new ApiError('Chỉ nhận ảnh PNG hoặc JPG. Hãy chọn tệp khác.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new ApiError('Ảnh lớn hơn 10 MB. Hãy chọn ảnh nhỏ hơn.');
  }
}

/** Uploads an image, then returns a link to view it. */
export async function uploadImage(file: File) {
  checkImage(file);
  const fileId = await upload(file, 'REFERENCE');
  return { fileId, url: await getImageUrl(fileId) };
}

export async function uploadChatImage(file: File, purpose: 'CHAT' | 'FINAL_DESIGN') {
  checkImage(file);
  return upload(file, purpose);
}

export async function uploadChatFile(file: File) {
  if (![...IMAGE_TYPES, PDF_TYPE].includes(file.type)) {
    throw new ApiError('Chỉ gửi được tệp PNG, JPG hoặc PDF. Hãy chọn tệp khác.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new ApiError('Tệp lớn hơn 10 MB. Hãy chọn tệp nhỏ hơn.');
  }
  return upload(file, 'CHAT');
}

export type OrderStatus =
  | 'WAITING_CONTACT'
  | 'CALLBACK'
  | 'NEGOTIATING'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'HANDED_OFF'
  | 'RECEIVED'
  | 'IN_PRODUCTION'
  | 'PRODUCED'
  | 'SHIPPED';

export const WORKSHOP_STATUSES: OrderStatus[] = ['HANDED_OFF', 'RECEIVED', 'IN_PRODUCTION', 'PRODUCED', 'SHIPPED'];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  WAITING_CONTACT: 'Chờ quản lí xác nhận',
  CALLBACK: 'Hẹn gọi lại',
  NEGOTIATING: 'Đang trao đổi',
  CONFIRMED: 'Đã xác nhận',
  CANCELLED: 'Đã hủy',
  HANDED_OFF: 'Đã chuyển xưởng in',
  RECEIVED: 'Đã tiếp nhận',
  IN_PRODUCTION: 'Đang sản xuất',
  PRODUCED: 'Đã sản xuất xong',
  SHIPPED: 'Đã gửi hàng',
};

export type OrderEventAction = 'CREATED' | 'CALLBACK' | 'ADJUST' | 'CANCEL' | 'CONFIRM' | 'HANDOFF' | 'RECEIVE' | 'START_PRODUCTION' | 'COMPLETE_PRODUCTION' | 'SHIP';

export const ORDER_EVENT_LABELS: Record<OrderEventAction, string> = {
  CREATED: 'Bạn đã gửi đơn',
  CALLBACK: 'Cửa hàng đã gọi và hẹn gọi lại',
  ADJUST: 'Cửa hàng đã cập nhật đơn sau khi trao đổi',
  CANCEL: 'Đơn đã bị hủy',
  CONFIRM: 'Cửa hàng đã xác nhận đơn',
  HANDOFF: 'Đơn đã được chuyển cho xưởng in',
  RECEIVE: 'Xưởng đã tiếp nhận đơn',
  START_PRODUCTION: 'Xưởng đã bắt đầu sản xuất',
  COMPLETE_PRODUCTION: 'Xưởng đã sản xuất xong',
  SHIP: 'Xưởng đã gửi hàng',
};

export interface AppliedDiscount { id:string; code:string; kind:'PERCENT'|'FIXED'; value:number; subtotal:number; discountAmount:number }

export interface Order {
  id: string;
  code: string;
  lockedProductId: string;
  status: OrderStatus;
  phone: string;
  contactName: string;
  deliveryAddress: string;
  depositAmount?: number;
  depositPaidAt?: string | null;
  depositTransId?: string | null;
  balanceDue?: number;
  note: string;
  nextContactAt: string | null;
  snapshot: {
    product: Option & { shirtType: string };
    colour: Option & { hex: string };
    material: Option;
    members?: Member[];
    /** A team kit whose colours come from the design. */
    colourFromDesign?: boolean;
    size: string;
    quantity: number;
    quote: Quote | null;
    priceSource: 'CATALOG' | 'SAVED' | 'NONE' | 'ADMIN';
    coupon?: AppliedDiscount;
  };
  createdAt: string;
  updatedAt: string;
}

/** Internal reference for display; UUIDs remain the route and relationship identifiers. */
export const orderCode = (order: {id:string;code?:string|null}) => order.code || order.id.slice(0,8);

export interface OrderDetail extends Order {
  events: { id: string; action: OrderEventAction; createdAt: string }[];
  design: {
    sessionId: string;
    answers: Record<string, string | string[]>;
    views: { type: string; description: string | null; imageUrl: string }[];
  };
}

export const listOrders = () => api<Order[]>('/orders');

export const getOrder = (id: string) => api<OrderDetail>(`/orders/${id}`);

export const createOrder = (body: {
  lockedProductId: string;
  phone: string;
  contactName?: string;
  deliveryAddress?: string;
  note?: string;
}) => api<Order>('/orders', { method: 'POST', body: JSON.stringify(body) });


export interface CheckoutDetails {
  contactName: string; phone: string; deliveryAddress: string; note?: string;
}
export interface DepositState {
  coupon: AppliedDiscount | null; couponCode:string|null; couponIssue:string|null; canChangeCoupon:boolean;
  total?: number; percent: number; deposit?: number; remaining?: number;
  provider: 'MOMO' | 'SEPAY'; available: boolean; automaticConfirmation: boolean; environment: string;
  status: 'UNPAID' | 'CREATING' | 'PENDING' | 'PAID' | 'FAILED';
  payUrl: string | null; qrUrl: string | null; paymentCode: string | null;
  bankDetails: { bankCode: string; bankGateway: string; accountNumber: string; accountName: string } | null;
  checkoutDetails: CheckoutDetails | null;
  paymentId: string | null; paidAt: string | null; received: number;
  orderId: string | null; canPay: boolean; needsDetails: boolean;
}
export const getDeposit = (id: string) => api<DepositState>(`/deposits/${id}`);
export const beginDeposit = (id: string, expectedTotal: number, details: CheckoutDetails) => api<DepositState>(`/deposits/${id}/start`, { method: 'POST', body: JSON.stringify({ expectedTotal, ...details }) });
export const completeDepositCheckout = (id: string, details: CheckoutDetails) => api<DepositState>(`/deposits/${id}/checkout`, { method: 'POST', body: JSON.stringify(details) });
export const checkDeposit = (id: string) => api<DepositState>(`/deposits/${id}/check`, { method: 'POST', body: '{}' });

export const applyDiscount = (id:string,code:string) => api<DepositState>(`/deposits/${id}/coupon`,{method:'POST',body:JSON.stringify({code})});
export const removeDiscount = (id:string) => api<DepositState>(`/deposits/${id}/coupon`,{method:'DELETE'});
