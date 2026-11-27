import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Role } from '../../generated/prisma/enums.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthUser } from '../auth/auth.port.js';
import { PrismaCatalogService } from './prisma-catalog.service.js';
import { ProductInputDto } from './product-input.dto.js';

/** Person 1's product and price management. There is no delete: switch a product off instead. */
@Roles(Role.ADMIN)
@Controller('admin/products')
export class CatalogAdminController {
  constructor(private readonly catalog: PrismaCatalogService) {}

  @Get()
  list() {
    return this.catalog.listAll();
  }

  @Post()
  create(@CurrentUser() admin: AuthUser, @Body() body: ProductInputDto) {
    return this.catalog.create(admin, body);
  }

  @Patch(':id')
  update(@CurrentUser() admin: AuthUser, @Param('id') id: string, @Body() body: ProductInputDto) {
    return this.catalog.update(admin, id, body);
  }
}
