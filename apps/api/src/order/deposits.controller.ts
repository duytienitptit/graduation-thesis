import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { StartDepositDto, CheckoutDetailsDto } from './checkout-details.dto.js';
import { SepayWebhookDto } from './sepay-webhook.dto.js';
import { IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min } from 'class-validator';
import { CurrentUser, Public, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { Page } from '../common/paging.js';
import { Role } from '../generated/prisma/enums.js';
import { ApplyDiscountDto } from './discount.dto.js';
import { DepositsService } from './deposits.service.js';

export class MomoIpnDto {
  @IsString() @MaxLength(100) partnerCode!: string;
  @IsUUID() orderId!: string;
  @IsUUID() requestId!: string;
  @IsInt() @Min(1000) @Max(50000000) amount!: number;
  @IsInt() resultCode!: number;
  @IsInt() @Min(0) transId!: number;
  @IsString() @MaxLength(1000) message!: string;
  @IsString() @MaxLength(1000) extraData!: string;
  @IsString() @MaxLength(500) orderInfo!: string;
  @IsString() @MaxLength(100) orderType!: string;
  @IsString() @MaxLength(100) payType!: string;
  @IsInt() @Min(0) responseTime!: number;
  @IsString() @Length(64, 64) signature!: string;
  @IsOptional() @IsString() @MaxLength(100) paymentOption?: string;
}

export class CancelQrDto {
  @IsUUID() paymentId!: string;
}

@Controller('deposits')
export class DepositsController {
  constructor(private readonly deposits: DepositsService) {}

  @Roles(Role.ADMIN)
  @Get('admin/list')
  list(@Page() page: number) {
    return this.deposits.adminList(page);
  }

  @Roles(Role.CUSTOMER)
  @Get(':lockedId')
  status(@CurrentUser() user: AuthUser, @Param('lockedId', ParseUUIDPipe) id: string) {
    return this.deposits.status(user, id);
  }

  @Roles(Role.CUSTOMER)
  @Post(':lockedId/coupon')
  coupon(
    @CurrentUser() user: AuthUser,
    @Param('lockedId', ParseUUIDPipe) id: string,
    @Body() body: ApplyDiscountDto,
  ) {
    return this.deposits.selectCoupon(user, id, body.code);
  }

  @Roles(Role.CUSTOMER)
  @Delete(':lockedId/coupon')
  removeCoupon(@CurrentUser() user: AuthUser, @Param('lockedId', ParseUUIDPipe) id: string) {
    return this.deposits.selectCoupon(user, id, null);
  }

  @Roles(Role.CUSTOMER)
  @Post(':lockedId/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('lockedId', ParseUUIDPipe) id: string,
    @Body() body: CancelQrDto,
  ) {
    return this.deposits.cancelQr(user, id, body.paymentId);
  }

  @Roles(Role.CUSTOMER)
  @Post(':lockedId/start')
  start(
    @CurrentUser() user: AuthUser,
    @Param('lockedId', ParseUUIDPipe) id: string,
    @Body() body: StartDepositDto,
  ) {
    return this.deposits.begin(user, id, body);
  }

  @Roles(Role.CUSTOMER)
  @Post(':lockedId/checkout')
  checkout(
    @CurrentUser() user: AuthUser,
    @Param('lockedId', ParseUUIDPipe) id: string,
    @Body() body: CheckoutDetailsDto,
  ) {
    return this.deposits.completeCheckout(user, id, body);
  }

  @Public()
  @Post('sepay/webhook')
  @HttpCode(201)
  async bankWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: SepayWebhookDto,
    @Headers('x-sepay-signature') signature?: string,
    @Headers('x-sepay-timestamp') timestamp?: string,
  ) {
    await this.deposits.bankWebhook(body, req.rawBody, signature, timestamp);
    return { success: true };
  }

  @Public()
  @Post('momo/ipn')
  @HttpCode(204)
  async ipn(@Body() body: MomoIpnDto) {
    await this.deposits.ipn(body);
  }
}
