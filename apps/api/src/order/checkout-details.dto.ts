import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';
import { trimmed } from '../common/transforms.js';
import { isPhone } from './order.dto.js';

export class CheckoutDetailsDto {
  @Transform(trimmed) @IsString() @Length(2, 120) contactName!: string;
  @Transform(trimmed)
  @ValidateBy({ name: 'checkoutPhone', validator: { validate: isPhone } })
  phone!: string;
  @Transform(trimmed) @IsString() @Length(5, 500) deliveryAddress!: string;
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(3000) note?: string;
}

export class StartDepositDto extends CheckoutDetailsDto {
  @IsInt() @Min(1) @Max(166666666) expectedTotal!: number;
}
