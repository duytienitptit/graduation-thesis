import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from '../../common/audit.js';
import type { Prisma, Product as ProductRow } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuthUser } from '../auth/auth.port.js';
import { CatalogPort, Product } from './catalog.port.js';
import { ProductInputDto } from './product-input.dto.js';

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

  /** For the admin: switched-off products too. */
  async listAll() {
    const rows = await this.prisma.product.findMany({ orderBy: { createdAt: 'asc' } });
    return rows.map(toProduct);
  }

  async create(admin: AuthUser, input: ProductInputDto) {
    const data = productData(input);
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({ data });
      await audit(tx, admin.id, 'PRODUCT_CREATED', created.id, data);
      return created;
    });
    return toProduct(row);
  }

  /** Replaces the whole product. Sessions and orders keep their own copies of it. */
  async update(admin: AuthUser, id: string, input: ProductInputDto) {
    const data = productData(input);
    const row = await this.prisma.$transaction(async (tx) => {
      if (!(await tx.product.findUnique({ where: { id } }))) throw new NotFoundException();
      const updated = await tx.product.update({ where: { id }, data });
      await audit(tx, admin.id, 'PRODUCT_UPDATED', id, data);
      return updated;
    });
    return toProduct(row);
  }
}

/** Plain JSON from the checked form; a choice id must be unique in its group. */
function productData(input: ProductInputDto) {
  for (const group of ['colours', 'materials', 'sizes'] as const) {
    const ids = input[group].map((option) => option.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException({ code: 'duplicate-option', group });
    }
  }
  const option = ({ id, name, price }: { id: string; name: string; price: number }) => ({
    id,
    name,
    price,
  });
  return {
    name: input.name,
    shirtType: input.shirtType,
    description: input.description,
    basePrice: input.basePrice,
    colours: input.colours.map((colour) => ({
      ...option(colour),
      hex: colour.hex.toLowerCase(),
    })),
    materials: input.materials.map(option),
    sizes: input.sizes.map(option),
    discounts: input.discounts.map(({ minQuantity, percent }) => ({ minQuantity, percent })),
    active: input.active,
  } satisfies Prisma.ProductUncheckedCreateInput;
}
