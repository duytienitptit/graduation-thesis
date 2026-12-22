import { type CustomerCheck, type CustomerReply, type OrderStatus } from '@shirt-design/shared';
import { type Option, type Quote } from './catalog';
import { api } from './client';
import { type Member } from './design';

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

export type OrderEventAction =
  | 'CREATED'
  | 'CALLBACK'
  | 'ADJUST'
  | 'CANCEL'
  | 'CONFIRM'
  | 'HANDOFF'
  | 'RECEIVE'
  | 'START_PRODUCTION'
  | 'COMPLETE_PRODUCTION'
  | 'SHIP'
  | 'CUSTOMER_CONFIRMED'
  | 'CUSTOMER_CHANGES';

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
  CUSTOMER_CONFIRMED: 'Bạn đã xác nhận đơn đúng',
  CUSTOMER_CHANGES: 'Bạn đã báo cần sửa đơn',
};

export interface AppliedDiscount {
  id: string;
  code: string;
  kind: 'PERCENT' | 'FIXED';
  value: number;
  subtotal: number;
  discountAmount: number;
}

export interface Order {
  id: string;
  code: string;
  lockedProductId: string;
  /** The approved front view; only the customer's own list carries it. */
  imageUrl?: string | null;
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
  revision: number;
  /** The customer's own check after the deposit; see `customerCheck` in the shared package. */
  customerReply: CustomerReply | null;
  customerRepliedAt: string | null;
  confirmDueAt: string | null;
  customerCheck: CustomerCheck | null;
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
export const orderCode = (order: { id: string; code?: string | null }) =>
  order.code || order.id.slice(0, 8);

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

/** "Đơn đúng, xác nhận" or "Cần sửa", answered on the order the customer saw. */
export const replyToOrder = (
  id: string,
  body: { reply: CustomerReply; revision: number; note?: string },
) => api<Order>(`/orders/${id}/reply`, { method: 'POST', body: JSON.stringify(body) });

export interface CheckoutDetails {
  contactName: string;
  phone: string;
  deliveryAddress: string;
  note?: string;
}

export interface DepositState {
  coupon: AppliedDiscount | null;
  couponCode: string | null;
  couponIssue: string | null;
  canChangeCoupon: boolean;
  canCancelQr: boolean;
  total?: number;
  percent: number;
  deposit?: number;
  remaining?: number;
  provider: 'MOMO' | 'SEPAY';
  available: boolean;
  automaticConfirmation: boolean;
  environment: string;
  status: 'UNPAID' | 'CREATING' | 'PENDING' | 'PAID' | 'FAILED';
  payUrl: string | null;
  qrUrl: string | null;
  paymentCode: string | null;
  bankDetails: {
    bankCode: string;
    bankGateway: string;
    accountNumber: string;
    accountName: string;
  } | null;
  checkoutDetails: CheckoutDetails | null;
  paymentId: string | null;
  paidAt: string | null;
  received: number;
  orderId: string | null;
  canPay: boolean;
  needsDetails: boolean;
}

export const getDeposit = (id: string) => api<DepositState>(`/deposits/${id}`);

export const beginDeposit = (id: string, expectedTotal: number, details: CheckoutDetails) =>
  api<DepositState>(`/deposits/${id}/start`, {
    method: 'POST',
    body: JSON.stringify({ expectedTotal, ...details }),
  });

export const completeDepositCheckout = (id: string, details: CheckoutDetails) =>
  api<DepositState>(`/deposits/${id}/checkout`, { method: 'POST', body: JSON.stringify(details) });

/** Drops the unpaid bank QR, so the discount code can change and a new QR be made. */
export const cancelDepositQr = (id: string, paymentId: string) =>
  api<DepositState>(`/deposits/${id}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ paymentId }),
  });

export const applyDiscount = (id: string, code: string) =>
  api<DepositState>(`/deposits/${id}/coupon`, { method: 'POST', body: JSON.stringify({ code }) });

export const removeDiscount = (id: string) =>
  api<DepositState>(`/deposits/${id}/coupon`, { method: 'DELETE' });
