import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { emailCase, trimmed } from '../common/transforms.js';
import type { Role } from '../generated/prisma/enums.js';

const ROLES: Role[] = ['CUSTOMER', 'DESIGNER', 'ADMIN', 'PRODUCTION'];

export class CreateUserDto {
  @Transform(trimmed)
  @IsString()
  @Length(2, 100)
  name!: string;

  @Transform(emailCase)
  @IsEmail()
  email!: string;

  @IsString()
  @Length(10, 128)
  password!: string;

  @IsIn(ROLES)
  role!: Role;
}

/** The whole editable state, as the admin's form shows it. */
export class UpdateUserDto {
  @Transform(trimmed)
  @IsString()
  @Length(2, 100)
  name!: string;

  @IsIn(ROLES)
  role!: Role;

  @IsBoolean()
  active!: boolean;

  @IsOptional()
  @IsBoolean()
  unlinkTelegram?: boolean;
}
