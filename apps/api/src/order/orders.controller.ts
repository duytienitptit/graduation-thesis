import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { Page } from '../common/paging.js';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { CreateOrderDto, OrderActionDto, OrderReplyDto, WorkshopOrdersQuery } from './order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Roles(Role.CUSTOMER)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateOrderDto) {
    return this.orders.create(user, body);
  }

  /** Newest first: 20 per production page, 50 for other roles. */
  @Roles(Role.CUSTOMER, Role.ADMIN, Role.PRODUCTION)
  @Get()
  list(@CurrentUser() user: AuthUser, @Page() page: number) {
    return this.orders.list(user, page);
  }

  /** Workshop queue: 20 per page, with global filters and counts. */
  @Roles(Role.PRODUCTION)
  @Get('production')
  production(
    @CurrentUser() user: AuthUser,
    @Page() page: number,
    @Query() query: WorkshopOrdersQuery,
  ) {
    return this.orders.workshopList(user, page, query);
  }

  /** Staff overview: filter and count handed-off orders across all pages. */
  @Roles(Role.ADMIN)
  @Get('workshop')
  workshop(
    @CurrentUser() user: AuthUser,
    @Page() page: number,
    @Query() query: WorkshopOrdersQuery,
  ) {
    return this.orders.workshopList(user, page, query);
  }

  @Roles(Role.CUSTOMER, Role.ADMIN, Role.PRODUCTION)
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(user, id);
  }

  /** "Tải ảnh": an approved view image as an attachment named after the order and the view. */
  @Roles(Role.ADMIN, Role.PRODUCTION)
  @Get(':id/views/:fileId/file')
  async viewFile(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.orders.viewFile(user, id, fileId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    return new StreamableFile(file.data);
  }

  @Roles(Role.ADMIN, Role.PRODUCTION)
  @Post(':id/actions')
  @HttpCode(200)
  act(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: OrderActionDto,
  ) {
    return this.orders.act(user, id, body);
  }

  /** The customer's own check: "Đơn đúng, xác nhận" or "Cần sửa". */
  @Roles(Role.CUSTOMER)
  @Post(':id/reply')
  @HttpCode(200)
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: OrderReplyDto,
  ) {
    return this.orders.reply(user, id, body);
  }
}
