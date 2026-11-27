import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { Product } from './catalog.port.js';
import { quote } from './pricing.js';

const SPECS = {
  productId: 'printed-shirt',
  colourId: 'white',
  materialId: 'cotton',
  size: 'M',
  quantity: 1,
};

describe('pricing', () => {
  const product = {
    basePrice: 95_000,
    discounts: [
      { minQuantity: 20, percent: 5 },
      { minQuantity: 50, percent: 10 },
    ],
  } as Product;
  const chosen = (colour: number, material: number, size: number) => ({
    colour: { price: colour },
    material: { price: material },
    size: { price: size },
  });

  it('adds every chosen option to the base price', () => {
    expect(quote(product, chosen(5_000, 10_000, 0), 3)).toEqual({
      listUnitPrice: 110_000,
      discountPercent: 0,
      unitPrice: 110_000,
      quantity: 3,
      total: 330_000,
      currency: 'VND',
    });
  });

  it('takes the largest discount the quantity reaches, from its first shirt', () => {
    expect(quote(product, chosen(0, 0, 0), 19).discountPercent).toBe(0);
    expect(quote(product, chosen(0, 0, 0), 20).discountPercent).toBe(5);
    expect(quote(product, chosen(0, 0, 0), 50).discountPercent).toBe(10);
    expect(quote(product, chosen(0, 0, 0), 500).discountPercent).toBe(10);
  });

  it('rounds the unit price to the dong and multiplies the rounded price', () => {
    const result = quote({ ...product, basePrice: 99_999 } as Product, chosen(0, 0, 0), 20);
    expect(result.unitPrice).toBe(94_999);
    expect(result.total).toBe(94_999 * 20);
  });
});

describe('catalog', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const hiddenId = `hidden-${crypto.randomUUID()}`;

  const server = () => app.getHttpServer();
  const quoteFor = (change: object) =>
    request(server())
      .post('/catalog/quote')
      .send({ ...SPECS, ...change });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.product.create({
      data: {
        id: hiddenId,
        name: 'Áo đã ngừng bán',
        shirtType: 'PRINTED',
        basePrice: 1,
        colours: [{ id: 'white', name: 'Trắng', hex: '#ffffff', price: 0 }],
        materials: [{ id: 'cotton', name: 'Cotton', price: 0 }],
        sizes: [{ id: 'M', name: 'M', price: 0 }],
        active: false,
      },
    });
  });

  afterAll(async () => {
    await prisma.product.delete({ where: { id: hiddenId } });
    await app.close();
  });

  it('lists the 3 seeded shirt types with prices, to visitors too', async () => {
    const res = await request(server()).get('/catalog/products').expect(200);
    const products: Product[] = res.body;
    expect(products.map((product) => product.shirtType).sort()).toEqual(
      expect.arrayContaining(['FOOTBALL', 'PRINTED', 'VOLLEYBALL']),
    );
    for (const product of products) {
      expect(product.basePrice).toBeGreaterThan(0);
      expect(product.colours[0]).toEqual(expect.objectContaining({ hex: expect.any(String) }));
      for (const options of [product.colours, product.materials, product.sizes]) {
        expect(options.length).toBeGreaterThan(0);
        for (const option of options) expect(typeof option.price).toBe('number');
      }
    }
  });

  it('hides a switched-off product from the list and from its page', async () => {
    const res = await request(server()).get('/catalog/products').expect(200);
    expect(res.body.map((product: Product) => product.id)).not.toContain(hiddenId);
    await request(server()).get(`/catalog/products/${hiddenId}`).expect(404);
  });

  it('returns one product, and 404 for an unknown one', async () => {
    const res = await request(server()).get('/catalog/products/football-shirt').expect(200);
    expect(res.body.name).toBe('Áo đá bóng');
    await request(server()).get('/catalog/products/hat').expect(404);
  });

  it('quotes chosen specs from the seeded prices, to visitors too', async () => {
    const product = (await request(server()).get('/catalog/products/printed-shirt')).body as Product;
    const coolKnit = product.materials.find((material) => material.id === 'cool-knit')!;
    const big = product.sizes.find((size) => size.id === '3XL')!;
    const res = await quoteFor({ materialId: 'cool-knit', size: '3XL', quantity: 20 }).expect(200);
    const list = product.basePrice + coolKnit.price + big.price;
    expect(res.body).toEqual({
      listUnitPrice: list,
      discountPercent: 5,
      unitPrice: Math.round(list * 0.95),
      quantity: 20,
      total: Math.round(list * 0.95) * 20,
      currency: 'VND',
    });
  });

  it.each([
    ['an unknown product', { productId: 'hat' }],
    ['a switched-off product', { productId: hiddenId }],
    ['a colour the product lacks', { colourId: 'pink' }],
    ['a material the product lacks', { materialId: 'silk' }],
    ['a size the product lacks', { size: '9XL' }],
    ['no shirts', { quantity: 0 }],
    ['a part of a shirt', { quantity: 1.5 }],
    ['more than 100,000 shirts', { quantity: 100_001 }],
  ])('refuses to quote %s', async (_, change) => {
    await quoteFor(change).expect(400);
  });
});
