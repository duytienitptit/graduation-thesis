import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class SepayWebhookDto {
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) id!: number;
  @IsString() @MaxLength(100) gateway!: string;
  @IsString() @MaxLength(100) accountNumber!: string;
  @IsOptional() @IsString() @MaxLength(100) subAccount?: string | null;
  @IsOptional() @IsString() @MaxLength(100) code?: string | null;
  @IsString() @MaxLength(2000) content!: string;
  @IsIn(['in', 'out']) transferType!: 'in' | 'out';
  @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER) transferAmount!: number;
  @IsOptional() @IsString() @MaxLength(200) referenceCode?: string;
}
