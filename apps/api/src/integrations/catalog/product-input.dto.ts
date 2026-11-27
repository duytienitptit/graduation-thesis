import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trimmed } from '../../common/transforms.js';
import { ShirtType } from './catalog.port.js';

const MAX_PRICE = 100_000_000;

class OptionDto {
  /** Kept in session and order snapshots, so letters, digits and dashes only. */
  @Matches(/^[A-Za-z0-9-]{1,40}$/)
  id!: string;

  @Transform(trimmed)
  @IsString()
  @Length(1, 80)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  price!: number;
}

class ColourDto extends OptionDto {
  @Matches(/^#[0-9a-fA-F]{6}$/)
  hex!: string;
}

class DiscountDto {
  @IsInt()
  @Min(1)
  @Max(100_000)
  minQuantity!: number;

  @IsInt()
  @Min(0)
  @Max(90)
  percent!: number;
}

/** The whole product, as the admin's form sends it, for a new product or a change. */
export class ProductInputDto {
  @Transform(trimmed)
  @IsString()
  @Length(2, 160)
  name!: string;

  @IsIn(['PRINTED', 'FOOTBALL', 'VOLLEYBALL'])
  shirtType!: ShirtType;

  @Transform(trimmed)
  @IsString()
  @MaxLength(2000)
  description!: string;

  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  basePrice!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ColourDto)
  colours!: ColourDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  materials!: OptionDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  sizes!: OptionDto[];

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DiscountDto)
  discounts!: DiscountDto[];

  @IsBoolean()
  active!: boolean;
}
