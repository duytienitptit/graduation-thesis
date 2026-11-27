import { Injectable } from '@nestjs/common';
import type { Product as ProductRow } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogPort, Product } from './catalog.port.js';

/** The JSON lists are written only by the seed and the admin's checked form. */
function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    shirtType: row.shirtType,
    description: row.description,
    basePrice: row.basePrice,
    colours: row.colours as unknown as Product['colours'],
    materials: row.materials as unknown as Product['materials'],
    sizes: row.sizes as unknown as Product['sizes'],
    discounts: row.discounts as unknown as Product['discounts'],
    active: row.active,
  };
}

/** Person 1's catalog, in the Product table. */
@Injectable()
export class PrismaCatalogService extends CatalogPort {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async listProducts() {
    const rows = await this.prisma.product.findMany({
      where: { active: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toProduct);
  }

  async getProduct(id: string) {
    const row = await this.prisma.product.findUnique({ where: { id } });
    return row ? toProduct(row) : null;
  }
}
