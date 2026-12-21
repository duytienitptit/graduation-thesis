import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';
import {
  CUSTOMER_REPLIES,
  type CustomerReply,
  ORDER_ACTIONS,
  type OrderAction,
  WORKSHOP_STATUSES,
} from '@shirt-design/shared';
import { trimmed } from '../common/transforms.js';

export { ORDER_ACTIONS, WORKSHOP_STATUSES, type OrderAction };

export class WorkshopOrdersQuery {
  @IsOptional()
  @IsIn(WORKSHOP_STATUSES)
  status?: (typeof WORKSHOP_STATUSES)[number];

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsIn(['oldest', 'newest'])
  sort?: 'oldest' | 'newest';
}

/** Person 1's rule: digits with spaces, dots, dashes or brackets, an optional +, 9 to 15 digits. */
export function isPhone(value: unknown) {
  if (typeof value !== 'string' || !/^\+?[0-9][0-9 .()-]{7,18}[0-9]$/.test(value)) return false;
  const digits = value.replace(/\D/g, '').length;
  return digits >= 9 && digits <= 15;
}

const IsPhone = () =>
  ValidateBy({
    name: 'isPhone',
    validator: { validate: isPhone, defaultMessage: () => 'phone must be a phone number' },
  });

export class CreateOrderDto {
  @IsUUID()
  lockedProductId!: string;

  @Transform(trimmed)
  @IsPhone()
  phone!: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @Length(5, 500)
  deliveryAddress?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(3000)
  note?: string;
}

/** One call result, production step or shipment, with a required history note. */
export class OrderActionDto {
  @IsIn(ORDER_ACTIONS)
  action!: OrderAction;

  @Transform(trimmed)
  @IsString()
  @Length(3, 3000)
  note!: string;

  /** The revision the admin saw; a newer one means someone else changed the order first. */
  @IsInt()
  @Min(1)
  revision!: number;

  /** CALLBACK: when to call again. */
  @IsOptional()
  @IsISO8601({ strict: true })
  nextContactAt?: string;

  // ADJUST only. Colour, material and shirt type cannot change: the images show them.
  @IsOptional()
  @Transform(trimmed)
  @IsPhone()
  phone?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @Length(5, 500)
  deliveryAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  size?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  quantity?: number;

  /** VND per shirt, as agreed by phone. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  unitPrice?: number;
}

/** The customer's answer on the order page: "Đơn đúng, xác nhận" or "Cần sửa". */
export class OrderReplyDto {
  @IsIn(CUSTOMER_REPLIES)
  reply!: CustomerReply;

  /** The revision the customer saw; a newer one means the shop changed the order meanwhile. */
  @IsInt()
  @Min(1)
  revision!: number;

  /** "Cần sửa": what to change, so the manager knows before calling. */
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(1000)
  note?: string;
}
