import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../integrations/auth/auth.decorators.js';
import { AuthUser } from '../integrations/auth/auth.port.js';
import { Role } from '../generated/prisma/enums.js';
import { Page } from '../common/paging.js';
import { CreateDiscountDto, SetDiscountActiveDto } from './discount.dto.js';
import { DiscountsService } from './discounts.service.js';

@Roles(Role.ADMIN)
@Controller('discount-codes')
export class DiscountsController {
  constructor(private readonly discounts: DiscountsService) {}
  @Get() list(@Page() page: number) {
    return this.discounts.list(page);
  }
  @Post() create(@CurrentUser() user: AuthUser, @Body() body: CreateDiscountDto) {
    return this.discounts.create(user, body);
  }
  @Patch(':id') active(@Param('id', ParseUUIDPipe) id: string, @Body() body: SetDiscountActiveDto) {
    return this.discounts.setActive(id, body.active);
  }
}
