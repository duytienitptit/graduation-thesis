import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trimmed } from '../common/transforms.js';

export class ApplyDiscountDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{2,39}$/)
  code!: string;
}
export class CreateDiscountDto extends ApplyDiscountDto {
  @IsIn(['PERCENT', 'FIXED']) kind!: 'PERCENT' | 'FIXED';
  @IsInt() @Min(1) @Max(100000000) value!: number;
  @IsInt() @Min(1) @Max(1000000) maxUses!: number;
  @IsOptional() @IsInt() @Min(0) @Max(1000000000) minimumTotal?: number;
  @IsOptional() @IsISO8601({ strict: true }) expiresAt?: string;
  @IsOptional() @Transform(trimmed) @IsString() @MaxLength(120) note?: string;
}
export class SetDiscountActiveDto {
  @IsBoolean() active!: boolean;
}
