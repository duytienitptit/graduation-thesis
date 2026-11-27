import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { CreateOrderDto, OrderActionDto } from './order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Roles(Role.CUSTOMER)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateOrderDto) {
    return this.orders.create(user, body);
  }

  /** 50 a page, newest first. */
  @Roles(Role.CUSTOMER, Role.ADMIN, Role.PRODUCTION)
  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    return this.orders.list(user, Math.max(1, page));
  }

  @Roles(Role.CUSTOMER, Role.ADMIN, Role.PRODUCTION)
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(user, id);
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
}
