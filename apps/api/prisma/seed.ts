import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from 'dotenv';
import { PrismaClient, Role } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/integrations/auth/password.js';
import { PRODUCTS } from './catalog.data.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

const users = [
  { email: 'khach@example.test', name: 'Khách Mẫu', role: Role.CUSTOMER },
  { email: 'designer@example.test', name: 'Designer Mẫu', role: Role.DESIGNER },
  { email: 'designer2@example.test', name: 'Designer Thứ Hai', role: Role.DESIGNER },
  { email: 'quanli@example.test', name: 'Quản Lí Mẫu', role: Role.ADMIN },
  { email: 'xuong@example.test', name: 'Xưởng Mẫu', role: Role.PRODUCTION },
];

// Development accounts share one password; production must set its own.
const password =
  process.env.SEED_PASSWORD ??
  (process.env.NODE_ENV === 'production' ? undefined : 'Demo@123456');
if (!password || password.length < 10) {
  throw new Error('Set SEED_PASSWORD in .env, at least 10 characters.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

try {
  for (const user of users) {
    const existing = await prisma.user.findUnique({ where: { email: user.email } });
    // A password someone set is kept; only an account without one gets the seed password.
    const passwordHash = existing?.passwordHash.includes(':')
      ? existing.passwordHash
      : await hashPassword(password);
    const saved = await prisma.user.upsert({
      where: { email: user.email },
      update: { ...user, passwordHash },
      create: { ...user, passwordHash },
    });
    if (saved.role === Role.DESIGNER) {
      // Empty update: seeding again must not reset a designer's state.
      await prisma.designerProfile.upsert({
        where: { userId: saved.id },
        update: {},
        create: { userId: saved.id },
      });
    }
  }
  for (const product of PRODUCTS) {
    // Empty update: prices the admin changed are kept.
    await prisma.product.upsert({ where: { id: product.id }, update: {}, create: product });
  }
  console.log(`Seeded ${users.length} users and ${PRODUCTS.length} products`);
} finally {
  await prisma.$disconnect();
}
