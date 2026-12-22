import { afterAll, describe, expect, it } from '@jest/globals';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from 'dotenv';
import { PrismaClient } from '../generated/prisma/client.js';

config({ path: resolve(process.cwd(), '../../.env'), quiet: true });

describe('seeded users', () => {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  afterAll(() => prisma.$disconnect());

  it('has one customer, two designers with profiles, one admin and one workshop account', async () => {
    const users = await prisma.user.findMany({
      where: { email: { endsWith: '@example.test' } },
      orderBy: { role: 'asc' },
    });
    expect(users.map((user) => user.role)).toEqual([
      'CUSTOMER',
      'DESIGNER',
      'DESIGNER',
      'ADMIN',
      'PRODUCTION',
    ]);
    // Each can log in: the seed gave every account a real password hash.
    expect(users.every((user) => user.passwordHash.includes(':'))).toBe(true);
    const profiles = await prisma.designerProfile.count({
      where: { user: { email: { endsWith: '@example.test' } } },
    });
    expect(profiles).toBe(2);
  });

  it('has a product with prices for each shirt type', async () => {
    const products = await prisma.product.findMany({
      where: { id: { in: ['printed-shirt', 'football-shirt', 'volleyball-shirt'] } },
    });
    expect(products.map((product) => product.shirtType).sort()).toEqual([
      'FOOTBALL',
      'PRINTED',
      'VOLLEYBALL',
    ]);
    expect(products.every((product) => product.basePrice > 0)).toBe(true);
    // Volleyball is not offered; its product stays for old designs and orders.
    expect(products.filter((product) => !product.active).map(({ id }) => id)).toEqual([
      'volleyball-shirt',
    ]);
  });
});
