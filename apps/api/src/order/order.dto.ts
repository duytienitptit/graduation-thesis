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
import { trimmed } from '../common/transforms.js';

export const WORKSHOP_STATUSES = ['HANDED_OFF', 'RECEIVED', 'IN_PRODUCTION', 'PRODUCED', 'SHIPPED'] as const;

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

export const ORDER_ACTIONS = [
  'CALLBACK',
  'ADJUST',
  'CANCEL',
  'CONFIRM',
  'HANDOFF',
  'RECEIVE',
  'START_PRODUCTION',
  'COMPLETE_PRODUCTION',
  'SHIP',
] as const;
export type OrderAction = (typeof ORDER_ACTIONS)[number];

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
