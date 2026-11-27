import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import { Public } from '../auth/auth.decorators.js';
import { CatalogPort } from './catalog.port.js';
import { ChosenSpecsDto } from './chosen-specs.dto.js';
import { chooseOptions, quote } from './pricing.js';

/** Open to visitors, so the home page can show shirts and prices before login. */
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogPort) {}

  @Public()
  @Get('products')
  list() {
    return this.catalog.listProducts();
  }

  @Public()
  @Get('products/:id')
  async get(@Param('id') id: string) {
    const product = await this.catalog.getProduct(id);
    if (!product?.active) throw new NotFoundException();
    return product;
  }

  @Public()
  @Post('quote')
  @HttpCode(200)
  async quote(@Body() specs: ChosenSpecsDto) {
    const chosen = chooseOptions(await this.catalog.getProduct(specs.productId), specs);
    return quote(chosen.product, chosen, specs.quantity);
  }
}
