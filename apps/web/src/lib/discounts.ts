import { ApiError } from '@/lib/api';
export const COUPON_ERRORS: Record<string, string> = {
  'coupon-invalid': 'Mã không tồn tại, đã hết hạn hoặc đã bị ngừng.',
  'coupon-used': 'Bạn đã dùng mã này cho một đơn khác.',
  'coupon-exhausted': 'Mã đã hết lượt sử dụng.',
  'coupon-minimum': 'Giá trị đơn chưa đạt mức tối thiểu của mã.',
  'coupon-too-large': 'Mức giảm quá lớn cho đơn này; khoản cọc còn lại phải từ 1.000đ.',
  'coupon-checkout-locked': 'Đơn đã tạo yêu cầu thanh toán nên không thể đổi mã giảm giá.',
  'coupon-code-taken': 'Mã này đã tồn tại. Hãy đặt mã khác.',
  'coupon-percent-range': 'Mức giảm theo phần trăm phải từ 1% đến 99%.',
  'coupon-expiry': 'Hạn sử dụng phải ở tương lai.',
  'deposit-price-changed': 'Giá vừa thay đổi. Hãy tải lại và kiểm tra tổng tiền trước khi tạo QR.',
};
export const discountError = (error: unknown) =>
  COUPON_ERRORS[(error as ApiError).code ?? ''] ??
  (error as Error).message ??
  'Chưa xử lí được mã giảm giá. Hãy thử lại.';
