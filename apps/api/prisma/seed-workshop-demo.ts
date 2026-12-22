import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from 'dotenv';
import { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { orderSnapshot } from '../src/order/order-snapshot.js';
import type { SpecSnapshot } from '../src/design/design-session.service.js';
import type { Product } from '../src/integrations/catalog/catalog.port.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

// Fixed session IDs make re-running this demo safe: existing orders and progress are kept.
const BATCH = 'faxtech-workshop-demo-10-v1';
const cases = [
  ['printed-shirt', 'navy', 'cotton', 'M', 20, 'graphic-08-class-of-2026', 'Lớp 12A1'],
  ['printed-shirt', 'black', 'cvc', 'L', 35, 'graphic-02-no-rush', 'Câu lạc bộ nhiếp ảnh'],
  ['printed-shirt', 'white', 'cotton', 'S', 12, 'trend-24-tra-sua-truoc-da', 'Nhóm bạn'],
  ['printed-shirt', 'navy', 'cool-knit', 'XL', 50, 'trend-19-ky-luat-thep', 'Sự kiện chạy bộ'],
  ['football-shirt', 'blue', 'cool-knit', 'M', 18, 'none', 'Đội bóng A'],
  ['football-shirt', 'white', 'mesh', 'L', 22, 'none', 'Đội bóng B'],
  ['football-shirt', 'red', 'cool-knit', 'XL', 30, 'none', 'Giải bóng đá'],
  ['football-shirt', 'white', 'mesh', 'M', 15, 'none', 'Đội bóng C'],
  ['football-shirt', 'blue', 'cool-knit', 'L', 25, 'none', 'Đội bóng D'],
  ['football-shirt', 'black', 'mesh', '2XL', 40, 'none', 'Câu lạc bộ thể thao'],
] as const;

function sessionId(index: number) {
  const h = createHash('sha256').update(`${BATCH}:${index}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const origin = 'http://localhost:4000';
const sessions: string[] = [];
const storage = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY!,
    secretAccessKey: process.env.S3_SECRET_KEY!,
  },
});

async function request<T>(path: string, cookie?: string, body?: unknown): Promise<T> {
  const res = await fetch(`${origin}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

async function login(email: string) {
  const res = await fetch(`${origin}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: process.env.SEED_PASSWORD ?? 'Demo@123456' }),
  });
  if (!res.ok) throw new Error(`Cannot sign in to sample account ${email}: HTTP ${res.status}`);
  const cookie = res.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) throw new Error('Missing sample login session');
  sessions.push(cookie);
  return { cookie, user: (await res.json()) as { id: string; role: string } };
}

/** Read from the database: the API lists products but has no route for one. */
const findProduct = async (id: string) =>
  (await db.product.findUniqueOrThrow({ where: { id } })) as unknown as Product;

type DemoOrder = { id: string; status: string; revision: number };

async function report() {
  const rows = [];
  for (let i = 0; i < cases.length; i++) {
    const design = await db.designSession.findUnique({
      where: { id: sessionId(i) },
      include: { views: true, locked: { include: { order: { include: { events: true } } } } },
    });
    const order = design?.locked?.order;
    if (!design || !order) throw new Error(`Demo ${i + 1} is incomplete`);
    // A printed shirt has no back view; a batch seeded before 2026-12-22 still has one.
    const needed = cases[i][0] === 'printed-shirt' ? 2 : 3;
    if (design.views.filter((v) => v.status === 'APPROVED').length < needed)
      throw new Error(`Demo ${i + 1}: missing approved views`);
    if (!['CONFIRM', 'HANDOFF'].every((action) => order.events.some((e) => e.action === action)))
      throw new Error(`Demo ${i + 1}: missing confirmation or handoff`);
    rows.push({
      sample: String(i + 1).padStart(2, '0'),
      id: order.id,
      code: order.code,
      status: order.status,
      quantity: cases[i][4],
      size: cases[i][3],
    });
  }
  console.table(rows);
  console.log(
    `Verified ${rows.length} demo orders, all views approved, ${cases.reduce((total, row) => total + row[4], 0)} shirts.`,
  );
}

try {
  if (process.argv.includes('--check')) {
    await report();
  } else {
    if (process.env.NODE_ENV === 'production')
      throw new Error('This seed is only for local demonstration.');
    await request('/health');
    const customer = await login('minhkhang.nguyen@gmail.com');
    const admin = await login('quanly.anh@faxtech.vn');
    if (customer.user.role !== 'CUSTOMER' || admin.user.role !== 'ADMIN')
      throw new Error('Unexpected sample-account roles');

    for (let i = 0; i < cases.length; i++) {
      const [productId, colourId, materialId, size, quantity, template, group] = cases[i];
      const number = String(i + 1).padStart(2, '0');
      const id = sessionId(i);
      let design = await db.designSession.findUnique({
        where: { id },
        include: { locked: { include: { order: true } } },
      });
      if (
        design &&
        (design.customerId !== customer.user.id ||
          (design.answers as Record<string, unknown>).demoBatch !== BATCH)
      ) {
        throw new Error(`Demo ${number}: session ID belongs to other data`);
      }
      if (!design) {
        const product = await findProduct(productId);
        const colour = product.colours.find((option) => option.id === colourId);
        const material = product.materials.find((option) => option.id === materialId);
        if (!colour || !material || !product.sizes.some((option) => option.id === size))
          throw new Error(`Demo ${number}: catalog option unavailable`);
        const imagePath =
          template === 'none'
            ? `../../web/public/demo/model-${product.shirtType.toLowerCase()}.webp`
            : `../assets/templates/${template}.webp`;
        const image = await readFile(resolve(import.meta.dirname, imagePath));
        const key = `demo-workshop/${BATCH}/${number}.webp`;
        await storage.send(
          new PutObjectCommand({
            Bucket: process.env.S3_BUCKET,
            Key: key,
            Body: image,
            ContentType: 'image/webp',
          }),
        );
        const snapshot = {
          product: {
            id: product.id,
            name: `[MẪU ${number}] ${product.name}`,
            shirtType: product.shirtType,
          },
          colour,
          material,
          size,
          quantity,
        };
        // Fixture preparation uses existing local images; it never queues image generation or designer work.
        design = await db.$transaction(async (tx) => {
          await tx.designSession.create({
            data: {
              id,
              customerId: customer.user.id,
              status: 'LOCKED',
              specSnapshot: snapshot as unknown as Prisma.InputJsonObject,
              answers: {
                demoBatch: BATCH,
                demoNumber: number,
                template,
                main_image: `DỮ LIỆU MẪU — ${group}. Ảnh minh họa kiểm thử.`,
              },
            },
          });
          const file = await tx.fileObject.create({
            data: {
              ownerId: customer.user.id,
              storageKey: key,
              mimeType: 'image/webp',
              size: image.length,
              purpose: 'AI_IMAGE',
              status: 'READY',
            },
          });
          const types =
            product.shirtType === 'PRINTED'
              ? (['FRONT', 'CLOSE_UP'] as const)
              : (['FRONT', 'BACK', 'CLOSE_UP'] as const);
          for (const type of types) {
            const version = await tx.designVersion.create({
              data: {
                sessionId: id,
                fileId: file.id,
                source: 'AI',
                prompt: 'Local demo illustration; no AI generation was run.',
              },
            });
            await tx.productView.create({
              data: {
                sessionId: id,
                type,
                versionId: version.id,
                status: 'APPROVED',
                description: 'Ảnh mẫu minh họa kiểm thử, không dùng sản xuất thật.',
              },
            });
          }
          await tx.lockedProduct.create({ data: { sessionId: id } });
          return tx.designSession.findUniqueOrThrow({
            where: { id },
            include: { locked: { include: { order: true } } },
          });
        });
      }
      if (!design.locked) throw new Error(`Demo ${number}: missing locked product`);
      const deliveryAddress = `Địa chỉ mẫu ${number}: Số ${number}, đường Kiểm Thử, phường Mẫu, TP. Hồ Chí Minh (dữ liệu giả)`;
      // Local demo fixtures represent legacy orders, never fictitious MoMo receipts.
      let order: DemoOrder;
      if (design.locked.order) order = design.locked.order;
      else {
        const snapshot = orderSnapshot(
          design.specSnapshot as unknown as SpecSnapshot,
          await findProduct(productId),
        );
        order = await db.order.create({
          data: {
            lockedProductId: design.locked.id,
            customerId: customer.user.id,
            deliveryAddress,
            phone: '0000000000',
            contactName: `Khách mẫu ${number} — ${group}`,
            note: `DỮ LIỆU MẪU ${number}/10 — đơn cũ mô phỏng, không có thanh toán MoMo.`,
            snapshot: snapshot as unknown as Prisma.InputJsonObject,
            originalSnapshot: snapshot as unknown as Prisma.InputJsonObject,
            events: {
              create: {
                actorId: customer.user.id,
                action: 'CREATED',
                note: 'Đơn mẫu trước quy định cọc MoMo',
                data: snapshot as unknown as Prisma.InputJsonObject,
              },
            },
          },
        });
      }
      await db.order.updateMany({
        where: { id: order.id, customerId: customer.user.id, deliveryAddress: '' },
        data: { deliveryAddress, revision: { increment: 1 } },
      });
      order = await request<DemoOrder>(`/orders/${order.id}`, admin.cookie);
      if (order.status === 'WAITING_CONTACT')
        order = await request<DemoOrder>(`/orders/${order.id}/actions`, admin.cookie, {
          action: 'CONFIRM',
          revision: order.revision,
          note: `MẪU ${number}/10: mô phỏng chăm sóc khách hàng xác nhận đơn ${quantity} áo size ${size}; không có cuộc gọi thật.`,
        });
      if (order.status === 'CONFIRMED')
        order = await request<DemoOrder>(`/orders/${order.id}/actions`, admin.cookie, {
          action: 'HANDOFF',
          revision: order.revision,
          note: `DỮ LIỆU MẪU ${number}/10 — ${group}. ${quantity} áo, size ${size}, ${colourId}, ${materialId}. Hồ sơ đã xác nhận và bàn giao để thử tiếp nhận. Ba góc dùng cùng ảnh minh họa; không dùng sản xuất thật.`,
        });
      console.log(`Sample ${number}: ${order.id} (${order.status})`);
    }
    await report();
  }
} finally {
  for (const cookie of sessions) {
    await request('/auth/logout', cookie, {}).catch(() => {});
  }
  await db.$disconnect();
  storage.destroy();
}
