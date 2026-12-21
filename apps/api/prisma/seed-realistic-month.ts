import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from 'dotenv';
import sharp from 'sharp';
import {
  AiJobKind,
  AiJobStatus,
  DepositStatus,
  DesignSessionStatus,
  DesignerState,
  DesignVersionSource,
  DiscountKind,
  FilePurpose,
  OrderStatus,
  Prisma,
  PrismaClient,
  ProductViewStatus,
  ProductViewType,
  Role,
  ShirtType,
  TaskMessageKind,
  TaskStatus,
  TicketStatus,
} from '../src/generated/prisma/client.js';
import type { SpecSnapshot } from '../src/design/design-session.service.js';
import { DESIGN_COLOUR } from '../src/design/design-session.service.js';
import { sizeSummary, type Member } from '../src/design/roster.js';
import { standardZones } from '@shirt-design/shared';
import { TEMPLATES } from '../src/design/templates.data.js';
import { hashPassword } from '../src/integrations/auth/password.js';
import type { Product } from '../src/integrations/catalog/catalog.port.js';
import { chooseOptions, quote, rosterQuote } from '../src/integrations/catalog/pricing.js';
import { depositBreakdown } from '@shirt-design/shared';
import { orderSnapshot, type OrderSnapshot } from '../src/order/order-snapshot.js';
import { PRODUCTS } from './catalog.data.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to wipe and seed in production.');
}

const PASSWORD = process.env.SEED_PASSWORD ?? 'Demo@123456';
if (PASSWORD.length < 10) {
  throw new Error('SEED_PASSWORD must be at least 10 characters.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const bucket = process.env.S3_BUCKET ?? 'shirt-files';
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY!,
    secretAccessKey: process.env.S3_SECRET_KEY!,
  },
});

const NOW = new Date();
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Deterministic timestamp: `daysAgo` Vietnam days before today at local HH:MM (clamped <= NOW - 5m). */
function vnTime(daysAgo: number, hour: number, minute = 0): Date {
  const vnNow = new Date(NOW.getTime() + 7 * HOUR_MS);
  const y = vnNow.getUTCFullYear();
  const m = vnNow.getUTCMonth();
  const d = vnNow.getUTCDate() - daysAgo;
  const utcMs = Date.UTC(y, m, d, hour - 7, minute, 0, 0);
  const maxMs = NOW.getTime() - 5 * MINUTE_MS;
  return new Date(Math.min(utcMs, maxMs));
}

function addMins(date: Date, minutes: number): Date {
  return new Date(Math.min(date.getTime() + minutes * MINUTE_MS, NOW.getTime() - 2 * MINUTE_MS));
}

function addHours(date: Date, hours: number): Date {
  return new Date(Math.min(date.getTime() + hours * HOUR_MS, NOW.getTime() - 2 * MINUTE_MS));
}

// ---------------------------------------------------------------------------
// Image helpers: read local WebP/JPG assets and generate realistic variants
// ---------------------------------------------------------------------------
const ROOT_DIR = resolve(import.meta.dirname, '../../..');
const TEMPLATE_DIR = resolve(import.meta.dirname, '../assets/templates');
const VIEW_DIR = resolve(ROOT_DIR, 'trial/output/views');
const LOCKED_DIR = resolve(ROOT_DIR, 'trial/output/locked');

const assetCache = new Map<string, Buffer>();

async function loadAsset(filePath: string): Promise<Buffer> {
  const cached = assetCache.get(filePath);
  if (cached) return cached;
  const buf = await readFile(filePath);
  assetCache.set(filePath, buf);
  return buf;
}

async function templateImage(templateId: string): Promise<Buffer> {
  return loadAsset(resolve(TEMPLATE_DIR, `${templateId}.webp`));
}

/** Creates a realistic zoomed close-up crop of the chest print from a template image. */
async function closeupFromTemplate(templateId: string): Promise<Buffer> {
  const key = `closeup:${templateId}`;
  const cached = assetCache.get(key);
  if (cached) return cached;
  const src = await templateImage(templateId);
  const meta = await sharp(src).metadata();
  const w = meta.width ?? 768;
  const h = meta.height ?? 768;
  const cropW = Math.round(w * 0.56);
  const cropH = Math.round(h * 0.56);
  const left = Math.round((w - cropW) / 2);
  const top = Math.round(h * 0.16);
  const buf = await sharp(src)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(768, 768, { fit: 'cover' })
    .sharpen()
    .webp({ quality: 86 })
    .toBuffer();
  assetCache.set(key, buf);
  return buf;
}

/** Creates a slightly adjusted edit/designer revision variant from a template image. */
async function editedVariant(templateId: string, variantIndex: number): Promise<Buffer> {
  const key = `edit:${templateId}:${variantIndex}`;
  const cached = assetCache.get(key);
  if (cached) return cached;
  const src = await templateImage(templateId);
  const hue = variantIndex === 1 ? 12 : variantIndex === 2 ? -10 : 6;
  const sat = variantIndex === 1 ? 1.12 : variantIndex === 2 ? 0.94 : 1.06;
  const bright = variantIndex === 1 ? 1.03 : 0.98;
  const buf = await sharp(src)
    .modulate({ hue, saturation: sat, brightness: bright })
    .webp({ quality: 86 })
    .toBuffer();
  assetCache.set(key, buf);
  return buf;
}

async function backImage(
  shirtType: ShirtType,
  alt = false,
): Promise<{ buf: Buffer; mime: string }> {
  if (shirtType === 'PRINTED') {
    const file = alt ? resolve(LOCKED_DIR, 'P-BACK.jpg') : resolve(VIEW_DIR, 'printed-back.jpg');
    return { buf: await loadAsset(file), mime: 'image/jpeg' };
  }
  const file = alt ? resolve(LOCKED_DIR, 'F-BACK.jpg') : resolve(VIEW_DIR, 'football-back.jpg');
  return { buf: await loadAsset(file), mime: 'image/jpeg' };
}

/** Uploads a file to MinIO and inserts a READY FileObject row. */
async function uploadFile(
  ownerId: string,
  buf: Buffer,
  mimeType: string,
  purpose: FilePurpose,
  createdAt: Date,
): Promise<string> {
  const id = randomUUID();
  const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp';
  const storageKey = `${purpose.toLowerCase()}/${ownerId}/${id}.${ext}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: buf,
      ContentType: mimeType,
    }),
  );
  await prisma.fileObject.create({
    data: {
      id,
      ownerId,
      storageKey,
      mimeType,
      size: buf.length,
      purpose,
      status: 'READY',
      createdAt,
    },
  });
  return id;
}

// ---------------------------------------------------------------------------
// Roster builders for realistic Vietnamese classes, teams & companies
// ---------------------------------------------------------------------------
const MALE_PLAYERS = [
  'MINH KHANG',
  'TUẤN ANH',
  'HOÀNG LONG',
  'QUANG HẢI',
  'VĂN ĐỨC',
  'TIẾN LINH',
  'ĐỨC CHINH',
  'GIA HUY',
  'THÀNH ĐẠT',
  'QUỐC BẢO',
  'HẢI NAM',
  'TRUNG KIÊN',
  'NHẬT MINH',
  'ĐĂNG KHOA',
  'PHÚC HƯNG',
  'BẢO KHÁNH',
  'DUY MẠNH',
  'XUÂN TRƯỜNG',
  'CÔNG PHƯỢNG',
  'NGỌC HẢI',
  'VĂN TOÀN',
  'THANH BÌNH',
  'HỒNG DUY',
  'TẤN TÀI',
  'HOÀNG ĐỨC',
  'VIỆT ANH',
  'TUẤN HẢI',
  'THÁI SƠN',
  'VĂN KHANG',
  'ĐÌNH BẮC',
];

const FEMALE_PLAYERS = [
  'PHƯƠNG THẢO',
  'THU HIỀN',
  'NGỌC ÁNH',
  'QUỲNH NHƯ',
  'MỸ LINH',
  'KHÁNH VY',
  'THẢO NHI',
  'LAN ANH',
  'MINH THƯ',
  'HỒNG NHUNG',
  'THANH TRÚC',
  'BẢO NGỌC',
  'KIM NGÂN',
  'NHẬT LỆ',
  'HẢI YẾN',
  'DIỄM MY',
  'TƯỜNG VI',
  'PHƯƠNG UYÊN',
  'MAI PHƯƠNG',
  'GIA HÂN',
  'THÙY DƯƠNG',
  'NGỌC HÂN',
  'AN NHIÊN',
  'KHÁNH LINH',
];

const SIZES_LIST = ['S', 'M', 'L', 'XL', '2XL', '3XL'];

function makeTeamRoster(
  count: number,
  gender: 'male' | 'female' | 'mixed',
  seedOffset: number,
): Member[] {
  const pool =
    gender === 'female'
      ? FEMALE_PLAYERS
      : gender === 'male'
        ? MALE_PLAYERS
        : [...MALE_PLAYERS.slice(0, 15), ...FEMALE_PLAYERS.slice(0, 15)];
  const sizeCycle =
    gender === 'female'
      ? ['S', 'M', 'M', 'L', 'S', 'M', 'L', 'XL']
      : ['M', 'L', 'L', 'XL', 'M', 'L', '2XL', 'XL'];
  const numbers = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 27, 29, 30,
    33, 68, 77, 88, 99,
  ];
  const members: Member[] = [];
  for (let i = 0; i < count; i++) {
    const name = pool[(i + seedOffset) % pool.length];
    const size = sizeCycle[(i + seedOffset) % sizeCycle.length];
    const number = String(numbers[i % numbers.length]);
    members.push({ name, size, number, lines: '' });
  }
  return members;
}

function makePrintedRoster(sizeCounts: Record<string, number>): Member[] {
  const members: Member[] = [];
  for (const size of SIZES_LIST) {
    const count = sizeCounts[size] ?? 0;
    for (let i = 0; i < count; i++) {
      members.push({ name: '', size, number: '', lines: '' });
    }
  }
  return members;
}

// ---------------------------------------------------------------------------
// Catalog helpers
// ---------------------------------------------------------------------------
const PRODUCT_MAP = new Map<string, Product>(PRODUCTS.map((p) => [p.id, { ...p, active: true }]));
const TEMPLATE_MAP = new Map(TEMPLATES.map((t) => [t.id, t]));

function buildSpecSnapshot(opts: {
  productId: string;
  colourId?: string;
  materialId: string;
  members?: Member[];
  singleSize?: string;
  singleQuantity?: number;
}): SpecSnapshot {
  const product = PRODUCT_MAP.get(opts.productId)!;
  const fromDesign = !opts.colourId && product.shirtType !== 'PRINTED';
  const rawColour = opts.colourId
    ? product.colours.find((c) => c.id === opts.colourId)!
    : product.colours[0];
  const rawMaterial = product.materials.find((m) => m.id === opts.materialId)!;
  const base: SpecSnapshot = {
    product: { id: product.id, name: product.name, shirtType: product.shirtType },
    colour: {
      id: rawColour.id,
      name: fromDesign ? DESIGN_COLOUR : rawColour.name,
      hex: rawColour.hex,
    },
    material: { id: rawMaterial.id, name: rawMaterial.name },
    size: opts.singleSize ?? '',
    quantity: opts.singleQuantity ?? 0,
    ...(fromDesign ? { colourFromDesign: true } : {}),
  };
  if (opts.members && opts.members.length > 0) {
    base.quantity = opts.members.length;
    base.size = sizeSummary(opts.members, SIZES_LIST);
    base.kitOrder = { members: opts.members, ready: true, revision: 1 };
    base.quote = rosterQuote(product, base, opts.members);
  } else if (opts.singleSize && opts.singleQuantity) {
    const chosen = chooseOptions(product, {
      productId: product.id,
      colourId: rawColour.id,
      materialId: rawMaterial.id,
      size: opts.singleSize,
      quantity: opts.singleQuantity,
    });
    base.quote = quote(product, chosen, opts.singleQuantity);
  } else {
    base.kitOrder = { members: [], ready: false, revision: 0 };
  }
  return base;
}

// ---------------------------------------------------------------------------
// Wipe database & MinIO bucket cleanly
// ---------------------------------------------------------------------------
async function wipeAll() {
  console.log('1/5 Clearing existing PostgreSQL tables...');
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "BankWebhookReceipt",
      "DiscountReservation",
      "OrderEvent",
      "Order",
      "OrderCodeCounter",
      "DepositPayment",
      "LockedProduct",
      "DiscountCode",
      "TaskMessage",
      "Task",
      "AiJob",
      "ProductView",
      "DesignVersion",
      "DesignSession",
      "DesignTemplate",
      "FileObject",
      "AuditLog",
      "Ticket",
      "DesignerProfile",
      "Session",
      "Product",
      "User"
    CASCADE;
  `);

  console.log('2/5 Cleaning MinIO bucket...');
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  }
  let token: string | undefined;
  let removed = 0;
  do {
    const listed = await s3.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }),
    );
    const keys = (listed.Contents ?? []).map((obj) => ({ Key: obj.Key! }));
    if (keys.length > 0) {
      await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys } }));
      removed += keys.length;
    }
    token = listed.IsTruncated ? listed.NextContinuationToken : undefined;
  } while (token);
  console.log(`   Cleared PostgreSQL and removed ${removed} old objects from MinIO.`);
}

// ---------------------------------------------------------------------------
// Seed Users, Products, Templates, Discount Codes
// ---------------------------------------------------------------------------
interface SeededUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  designerProfileId?: string;
}

const BANK_ACCOUNT = {
  bankCode: 'MB',
  bankGateway: 'MBBank',
  accountNumber: '0909888666',
  accountName: 'CONG TY TNHH FAXTECH',
};

const HIDDEN_TEMPLATE_IDS = new Set(['printed-34-broken-prayer', 'football-46-tan-black']);

async function main() {
  await wipeAll();

  console.log('3/5 Seeding users, catalog products, templates, and discount codes...');
  const passwordHash = await hashPassword(PASSWORD);

  const userDefs: {
    key: string;
    email: string;
    name: string;
    role: Role;
    active?: boolean;
    designerState?: DesignerState;
    daysAgo: number;
  }[] = [
    // Core demo accounts (keep exact emails for easy login with Demo@123456)
    {
      key: 'admin1',
      email: 'quanly.anh@faxtech.vn',
      name: 'Phạm Hoàng Anh',
      role: Role.ADMIN,
      daysAgo: 30,
    },
    {
      key: 'admin2',
      email: 'cskh.linh@faxtech.vn',
      name: 'Đỗ Mỹ Linh',
      role: Role.ADMIN,
      daysAgo: 28,
    },
    {
      key: 'prod1',
      email: 'xuong.cong@faxtech.vn',
      name: 'Võ Thành Công',
      role: Role.PRODUCTION,
      daysAgo: 30,
    },
    {
      key: 'prod2',
      email: 'xuong.huy@faxtech.vn',
      name: 'Bùi Gia Huy',
      role: Role.PRODUCTION,
      daysAgo: 25,
    },
    {
      key: 'des1',
      email: 'designer.nhi@faxtech.vn',
      name: 'Trần Thảo Nhi',
      role: Role.DESIGNER,
      designerState: DesignerState.BUSY,
      daysAgo: 30,
    },
    {
      key: 'des2',
      email: 'designer.bao@faxtech.vn',
      name: 'Lê Quốc Bảo',
      role: Role.DESIGNER,
      designerState: DesignerState.FREE,
      daysAgo: 29,
    },
    {
      key: 'des3',
      email: 'designer.vy@faxtech.vn',
      name: 'Ngô Khánh Vy',
      role: Role.DESIGNER,
      designerState: DesignerState.BUSY,
      daysAgo: 26,
    },
    {
      key: 'des4',
      email: 'designer.nam@faxtech.vn',
      name: 'Hoàng Hải Nam',
      role: Role.DESIGNER,
      designerState: DesignerState.PAUSED,
      daysAgo: 24,
    },
    // Customers
    {
      key: 'cust1',
      email: 'minhkhang.nguyen@gmail.com',
      name: 'Nguyễn Minh Khang',
      role: Role.CUSTOMER,
      daysAgo: 29,
    },
    {
      key: 'cust2',
      email: 'thuhien.12a1@gmail.com',
      name: 'Lê Thu Hiền',
      role: Role.CUSTOMER,
      daysAgo: 28,
    },
    {
      key: 'cust3',
      email: 'tuananh.fc@gmail.com',
      name: 'Trần Tuấn Anh',
      role: Role.CUSTOMER,
      daysAgo: 27,
    },
    {
      key: 'cust4',
      email: 'phuongthao.vb@gmail.com',
      name: 'Nguyễn Phương Thảo',
      role: Role.CUSTOMER,
      daysAgo: 25,
    },
    {
      key: 'cust5',
      email: 'ducmanh.hr@techvina.vn',
      name: 'Phạm Đức Mạnh',
      role: Role.CUSTOMER,
      daysAgo: 23,
    },
    {
      key: 'cust6',
      email: 'quynhnhu.design@gmail.com',
      name: 'Vũ Quỳnh Như',
      role: Role.CUSTOMER,
      daysAgo: 21,
    },
    {
      key: 'cust7',
      email: 'hoanglong.bkhcm@gmail.com',
      name: 'Đặng Hoàng Long',
      role: Role.CUSTOMER,
      daysAgo: 19,
    },
    {
      key: 'cust8',
      email: 'ngocanh.event@gmail.com',
      name: 'Trịnh Ngọc Ánh',
      role: Role.CUSTOMER,
      daysAgo: 15,
    },
    {
      key: 'cust9',
      email: 'thanhdat.studio@gmail.com',
      name: 'Huỳnh Thành Đạt',
      role: Role.CUSTOMER,
      daysAgo: 11,
    },
    {
      key: 'cust10',
      email: 'baotram.99@gmail.com',
      name: 'Phan Bảo Trâm',
      role: Role.CUSTOMER,
      active: false,
      daysAgo: 18,
    },
  ];

  const U: Record<string, SeededUser> = {};
  for (const def of userDefs) {
    const createdAt = vnTime(def.daysAgo, 9, 0);
    const saved = await prisma.user.create({
      data: {
        email: def.email,
        name: def.name,
        role: def.role,
        passwordHash,
        active: def.active ?? true,
        createdAt,
      },
    });
    let designerProfileId: string | undefined;
    if (def.role === Role.DESIGNER) {
      const profile = await prisma.designerProfile.create({
        data: {
          userId: saved.id,
          state: def.designerState ?? DesignerState.FREE,
          createdAt,
          updatedAt:
            def.designerState === DesignerState.PAUSED ? vnTime(2, 17, 0) : vnTime(0, 10, 0),
        },
      });
      designerProfileId = profile.id;
    }
    U[def.key] = {
      id: saved.id,
      email: saved.email,
      name: saved.name,
      role: saved.role,
      designerProfileId,
    };
  }

  // Products
  const launchDate = vnTime(30, 8, 30);
  for (const product of PRODUCTS) {
    await prisma.product.create({
      data: {
        ...(product as unknown as Prisma.ProductCreateInput),
        createdAt: launchDate,
        updatedAt: vnTime(14, 10, 15),
      },
    });
  }

  // Templates
  for (const [index, t] of TEMPLATES.entries()) {
    const active = t.active !== false && !HIDDEN_TEMPLATE_IDS.has(t.id);
    await prisma.designTemplate.create({
      data: {
        id: t.id,
        shirtType: t.shirtType,
        name: t.name,
        detail: t.detail,
        occasions: t.occasions,
        style: t.style,
        defaults: t.defaults as Prisma.InputJsonObject,
        promptHint: t.promptHint,
        colour: t.colour,
        cut: t.cut,
        sleeve: t.sleeve,
        kitGroup: t.kitGroup,
        ...(t.ink && { zones: standardZones(t.ink) as unknown as Prisma.InputJsonObject }),
        active,
        sortOrder: t.sortOrder ?? index * 10,
        createdAt: launchDate,
        updatedAt: active ? launchDate : vnTime(9, 15, 20),
      },
    });
  }

  // Discount codes
  const discountDefs = [
    {
      key: 'KHAITRUONG10',
      code: 'KHAITRUONG10',
      kind: DiscountKind.PERCENT,
      value: 10,
      minimumTotal: 1_500_000,
      maxUses: 20,
      expiresAt: new Date(NOW.getTime() + 15 * DAY_MS),
      active: true,
      note: 'Ưu đãi tháng khai trương FaxTech — giảm 10% cho đơn từ 1.500.000đ',
      createdById: U.admin1.id,
      createdAt: vnTime(29, 9, 0),
    },
    {
      key: 'AOLOP100K',
      code: 'AOLOP100K',
      kind: DiscountKind.FIXED,
      value: 100_000,
      minimumTotal: 2_000_000,
      maxUses: 15,
      expiresAt: new Date(NOW.getTime() + 30 * DAY_MS),
      active: true,
      note: 'Hỗ trợ học sinh sinh viên đặt áo lớp từ 2 triệu',
      createdById: U.admin1.id,
      createdAt: vnTime(26, 10, 0),
    },
    {
      key: 'DOIBONG5',
      code: 'DOIBONG5',
      kind: DiscountKind.PERCENT,
      value: 5,
      minimumTotal: 1_000_000,
      maxUses: 10,
      expiresAt: new Date(NOW.getTime() + 20 * DAY_MS),
      active: true,
      note: 'Ưu đãi cho các đội bóng đá & bóng chuyền phong trào',
      createdById: U.admin2.id,
      createdAt: vnTime(22, 11, 30),
    },
    {
      key: 'BLACKFRIDAY15',
      code: 'BLACKFRIDAY15',
      kind: DiscountKind.PERCENT,
      value: 15,
      minimumTotal: 3_000_000,
      maxUses: 5,
      expiresAt: vnTime(7, 23, 59),
      active: true,
      note: 'Chiến dịch cuối tháng 11 (đã kết thúc)',
      createdById: U.admin1.id,
      createdAt: vnTime(14, 8, 0),
    },
    {
      key: 'VIPKHACHQUEN',
      code: 'VIPKHACHQUEN',
      kind: DiscountKind.FIXED,
      value: 150_000,
      minimumTotal: 2_500_000,
      maxUses: 3,
      expiresAt: null,
      active: false,
      note: 'Tạm ngưng để cập nhật điều kiện đơn tối thiểu',
      createdById: U.admin1.id,
      createdAt: vnTime(18, 14, 0),
    },
  ];

  const DISCOUNTS: Record<string, { id: string; code: string; kind: DiscountKind; value: number }> =
    {};
  for (const d of discountDefs) {
    const row = await prisma.discountCode.create({
      data: {
        code: d.code,
        kind: d.kind,
        value: d.value,
        minimumTotal: d.minimumTotal,
        maxUses: d.maxUses,
        expiresAt: d.expiresAt,
        active: d.active,
        note: d.note,
        createdById: d.createdById,
        createdAt: d.createdAt,
      },
    });
    DISCOUNTS[d.key] = { id: row.id, code: row.code, kind: row.kind, value: row.value };
  }

  // ---------------------------------------------------------------------------
  // 4/5 Seed 30-day Operational Lifecycle (Orders, Sessions, AI Jobs, Tasks, Deposits)
  // ---------------------------------------------------------------------------
  console.log('4/5 Seeding 30 days of designs, AI jobs, designer tasks, deposits & orders...');

  let sepaySeq = 482010;
  let momoSeq = 4192837100;

  interface OrderScenario {
    daysAgo: number;
    hour: number;
    customerKey: string;
    productId: 'printed-shirt' | 'football-shirt' | 'volleyball-shirt';
    colourId?: string;
    materialId: string;
    templateId: string;
    answersExtra: Record<string, unknown>;
    members: Member[];
    aiEdits: string[];
    failedAiAttempt?: boolean;
    designerFlow?: {
      designerKey: string;
      requirement: string;
      customerMsgs: string[];
      designerMsgs: string[];
      backDescription: string;
      takeMins: number;
      workHours: number;
      requeuedByKey?: string;
      requeueReason?: string;
    };
    viewTaskDesignerKey?: string;
    extraViewDesc?: string;
    couponKey?: string;
    provider: 'SEPAY' | 'MOMO';
    contactName: string;
    phone: string;
    deliveryAddress: string;
    orderNote: string;
    targetStatus: OrderStatus;
    confirmAdminKey?: string;
    confirmNote?: string;
    adjustAction?: { note: string; newAddress?: string; newNote?: string };
    callbackNote?: string;
    cancelNote?: string;
    handoffNote?: string;
    prodKey?: string;
    shipNote?: string;
  }

  // 26 realistic orders in CHRONOLOGICAL order (oldest -> newest) so Order.code trigger
  // generates FAX-YYYYMMDD-0001..NNNN seamlessly!
  const orderScenarios: OrderScenario[] = [
    // --- WEEK 1 (Days -29 to -23): Soft launch, all SHIPPED ---
    {
      daysAgo: 29,
      hour: 10,
      customerKey: 'cust2',
      productId: 'printed-shirt',
      colourId: 'white',
      materialId: 'cotton',
      templateId: 'printed-01-capybara-chill',
      answersExtra: {
        has_text: 'yes',
        text_content: '12A1 CHILL ĐI',
        back_print: 'printed',
        back_description: 'Danh sách 38 bạn lớp 12A1 xếp hình trái tim nhỏ sau gáy',
      },
      members: makePrintedRoster({ S: 8, M: 14, L: 10, XL: 4, '2XL': 2 }),
      aiEdits: ['Đổi dòng chữ bên dưới thành 12A1 CHILL ĐI rõ nét hơn'],
      couponKey: 'KHAITRUONG10',
      provider: 'SEPAY',
      contactName: 'Lê Thu Hiền',
      phone: '0912348701',
      deliveryAddress: '235 Nguyễn Văn Cừ, Phường 4, Quận 5, TP. Hồ Chí Minh',
      orderNote: 'Giao giờ hành chính trước 16h để lớp phát trước lễ 20/11',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin1',
      confirmNote: 'Đã gọi xác nhận đủ 38 áo cotton trắng, thống nhất in chữ 12A1 sắc nét.',
      handoffNote:
        'Đơn lớp 12A1 — 38 áo cotton 100% trắng. Kiểm tra kỹ lỗi chính tả chữ CHILL ĐI mặt trước và danh sách nhỏ mặt sau.',
      prodKey: 'prod1',
      shipNote: 'Đã giao tận cổng trường THPT Lê Hồng Phong, lớp trưởng đã kiểm đủ 38 áo.',
    },
    {
      daysAgo: 28,
      hour: 14,
      customerKey: 'cust1',
      productId: 'football-shirt',
      materialId: 'cool-knit',
      templateId: 'football-04-red-navy',
      answersExtra: {
        team_name: 'FC PHỐ NÚI',
        sample_name: 'MINH KHANG',
        sample_number: '10',
        has_logo: 'yes',
        logo_position: 'left-chest',
        logo_brief: 'Huy hiệu khiên đỏ vàng có hình quả bóng và năm 2024',
      },
      members: makeTeamRoster(16, 'male', 0),
      aiEdits: [
        'Làm logo ngực trái nổi bật hơn trên nền đỏ',
        'Đổi font số lưng sang kiểu thể thao nét dày',
      ],
      failedAiAttempt: true,
      couponKey: 'KHAITRUONG10',
      provider: 'SEPAY',
      contactName: 'Nguyễn Minh Khang',
      phone: '0908456123',
      deliveryAddress: '48 Hoàng Hoa Thám, Phường 7, Quận Bình Thạnh, TP. Hồ Chí Minh',
      orderNote: 'Gọi trước khi giao 30 phút, giao tại sân bóng Mini Bình Thạnh',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin1',
      confirmNote: 'Anh Khang chốt đủ 16 bộ thun lạnh, kiểm tra đúng tên số từng cầu thủ.',
      handoffNote:
        '16 bộ đá bóng FC Phố Núi, in tên + số sau lưng theo danh sách đính kèm. Logo khiên ngực trái.',
      prodKey: 'prod1',
      shipNote: 'Đã gửi giao hàng nhanh GHTK mã vận đơn GHTK89210412 — khách đã nhận.',
    },
    {
      daysAgo: 27,
      hour: 11,
      customerKey: 'cust3',
      productId: 'football-shirt',
      materialId: 'mesh',
      templateId: 'football-01-yellow-blue',
      answersExtra: {
        team_name: 'FC SÔNG HÀN',
        sample_name: 'TUẤN ANH',
        sample_number: '7',
        has_logo: 'yes',
        logo_position: 'left-chest',
        sponsor: 'CÀ PHÊ PHỐ',
      },
      members: makeTeamRoster(20, 'male', 3),
      aiEdits: ['Thêm chữ nhà tài trợ CÀ PHÊ PHỐ màu xanh đậm giữa ngực'],
      designerFlow: {
        designerKey: 'des1',
        requirement:
          'Chỉnh giúp logo FC Sông Hàn sắc nét hơn và cân đối lại dòng chữ nhà tài trợ giữa ngực cho hài hòa với cổ áo.',
        customerMsgs: [
          'Chào bạn, nhờ bạn cân lại chữ CÀ PHÊ PHỐ nhỏ lại 1 chút và đẩy logo đội lên cao hơn khoảng 2cm nhé.',
          'Mẫu mới nhìn rất ưng rồi bạn ơi! Mình chốt mẫu này nhé.',
        ],
        designerMsgs: [
          'Chào anh Tuấn Anh, em đã nhận yêu cầu. Em gửi trước bản chỉnh bố cục logo và chữ giữa ngực để anh xem nhé.',
          'Dạ em xuất file in hoàn chỉnh kèm mô tả mặt sau chuẩn rồi ạ, em bấm hoàn tất để anh duyệt góc nhé!',
        ],
        backDescription:
          'Lưng áo vàng trơn, in tên cầu thủ phía trên và số áo lớn màu xanh dương đậm viền trắng theo danh sách 20 người.',
        takeMins: 22,
        workHours: 3.2,
      },
      couponKey: 'DOIBONG5',
      provider: 'MOMO',
      contactName: 'Trần Tuấn Anh',
      phone: '0935771290',
      deliveryAddress: '112 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng',
      orderNote: 'Đóng gói từng bộ theo size giúp đội',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin2',
      confirmNote: 'Đã gọi xác nhận anh Tuấn Anh, ship Viettel Post ra Đà Nẵng 2 ngày.',
      handoffNote:
        '20 bộ FC Sông Hàn vải thun mè. File thiết kế từ designer Trần Thảo Nhi, kiểm tra đúng chữ CÀ PHÊ PHỐ.',
      prodKey: 'prod2',
      shipNote: 'Đã giao qua Viettel Post mã VTP7741209 — xác nhận đã phát thành công.',
    },
    {
      daysAgo: 25,
      hour: 15,
      customerKey: 'cust4',
      productId: 'volleyball-shirt',
      materialId: 'mesh',
      templateId: 'volleyball-04-white-cyan',
      answersExtra: {
        team_name: 'UEH VOLLEY',
        sample_name: 'PHƯƠNG THẢO',
        sample_number: '9',
        has_logo: 'yes',
        logo_position: 'left-chest',
        number_position: 'both',
        libero: 'yes',
        libero_note: 'Áo libero màu xanh navy đậm (số 1)',
      },
      members: makeTeamRoster(14, 'female', 0),
      aiEdits: ['Đổi số áo mặt trước nhỏ gọn ở giữa ngực dưới logo'],
      provider: 'SEPAY',
      contactName: 'Nguyễn Phương Thảo',
      phone: '0978234510',
      deliveryAddress: '59C Nguyễn Đình Chiểu, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
      orderNote: 'Nhớ làm riêng 1 áo Libero số 1 màu xanh navy nhé shop',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin2',
      confirmNote: 'Chị Thảo xác nhận 13 áo trắng sóng xanh + 1 áo Libero số 1 xanh navy.',
      handoffNote:
        '14 bộ bóng chuyền nữ UEH Volley (13 trắng + 1 Libero số 1 màu navy). In số cả hai mặt.',
      prodKey: 'prod1',
      shipNote: 'Đã giao tận cổng cơ sở A UEH, chị Thảo đã ký nhận.',
    },
    {
      daysAgo: 23,
      hour: 10,
      customerKey: 'cust5',
      productId: 'printed-shirt',
      colourId: 'navy',
      materialId: 'cool-knit',
      templateId: 'printed-15-chay-deadline',
      answersExtra: {
        has_text: 'yes',
        text_content: 'TECHVINA TEAM',
        back_print: 'printed',
        back_description: 'Logo TechVina nhỏ sau cổ áo màu trắng',
      },
      members: makePrintedRoster({ S: 6, M: 18, L: 16, XL: 8, '2XL': 4 }),
      aiEdits: ['Thay chữ DEADLINE thành TECHVINA TEAM giữ nguyên chú vịt dễ thương'],
      couponKey: 'AOLOP100K',
      provider: 'SEPAY',
      contactName: 'Phạm Đức Mạnh',
      phone: '0903812445',
      deliveryAddress: 'Tầng 8, Tòa nhà E-Town 2, 364 Cộng Hòa, Quận Tân Bình, TP. Hồ Chí Minh',
      orderNote: 'Cần xuất biên lai thanh toán cho phòng kế toán công ty',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin1',
      confirmNote:
        'Anh Mạnh HR TechVina chốt 52 áo thun lạnh xanh navy, giảm 10% sỉ + mã AOLOP100K.',
      handoffNote:
        '52 áo thun lạnh xanh navy cho công ty TechVina. In lụa chuyển nhiệt chống bong tróc.',
      prodKey: 'prod2',
      shipNote: 'Đã giao lên lễ tân tòa nhà E-Town 2, anh Mạnh xác nhận đủ hàng.',
    },

    // --- WEEK 2 (Days -21 to -15): Growing traction + 1 CANCELLED ---
    {
      daysAgo: 21,
      hour: 16,
      customerKey: 'cust6',
      productId: 'printed-shirt',
      colourId: 'black',
      materialId: 'cvc',
      templateId: 'printed-02-neko-ramen',
      answersExtra: { has_text: 'yes', text_content: 'SAIGON SNAP CLUB', back_print: 'plain' },
      members: makePrintedRoster({ S: 4, M: 10, L: 8, XL: 3 }),
      aiEdits: ['Thêm dòng chữ SAIGON SNAP CLUB kiểu retro dưới bát mì'],
      designerFlow: {
        designerKey: 'des2',
        requirement:
          'Chỉnh giúp viền hình in hòa vào nền áo đen tự nhiên, không bị viền vuông thô.',
        customerMsgs: [
          'Nhờ designer tách nền sạch để in DTG lên áo đen đẹp hơn nha.',
          'Đẹp quá! Mình đồng ý mẫu này luôn.',
        ],
        designerMsgs: [
          'Chào chị Quỳnh Như, em đã xử lý tách nền halftone mượt vào vải đen, gửi chị duyệt thử ạ.',
          'Cảm ơn chị, em đã gửi bản hoàn thiện nét cao sẵn sàng in ạ!',
        ],
        backDescription: 'Mặt sau để trơn hoàn toàn trên nền vải cotton CVC màu đen.',
        takeMins: 15,
        workHours: 2.1,
      },
      provider: 'MOMO',
      contactName: 'Vũ Quỳnh Như',
      phone: '0984129300',
      deliveryAddress: '84 Pasteur, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      orderNote: 'Gói kèm túi zip từng áo giúp CLB nha shop',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin2',
      confirmNote: 'Đã xác nhận 25 áo CVC đen cho CLB Nhiếp ảnh, kiểm tra file tách nền của Bảo.',
      handoffNote: '25 áo CVC đen in DTG không nền. Đóng túi zip riêng từng chiếc.',
      prodKey: 'prod1',
      shipNote: 'Giao nội thành Q1 bằng Ahamove — đã nhận hàng.',
    },
    {
      daysAgo: 19,
      hour: 13,
      customerKey: 'cust7',
      productId: 'football-shirt',
      materialId: 'cool-knit',
      templateId: 'football-15-royal-blue-white',
      answersExtra: {
        team_name: 'BK IT UNITED',
        sample_name: 'HOÀNG LONG',
        sample_number: '8',
        has_logo: 'yes',
        logo_position: 'left-chest',
      },
      members: makeTeamRoster(15, 'male', 7),
      aiEdits: [],
      provider: 'SEPAY',
      contactName: 'Đặng Hoàng Long',
      phone: '0918654321',
      deliveryAddress: '268 Lý Thường Kiệt, Phường 14, Quận 10, TP. Hồ Chí Minh',
      orderNote: 'Đặt cho giải khoa tháng sau',
      targetStatus: OrderStatus.CANCELLED,
      confirmAdminKey: 'admin2',
      cancelNote:
        'Khách báo giải khoa dời sang học kỳ sau nên xin hủy đơn và hoàn cọc qua chuyển khoản.',
    },
    {
      daysAgo: 17,
      hour: 11,
      customerKey: 'cust8',
      productId: 'volleyball-shirt',
      materialId: 'cool-knit',
      templateId: 'volleyball-06-yellow-blue',
      answersExtra: {
        team_name: 'CLB BÌNH THẠNH',
        sample_name: 'NGỌC ÁNH',
        sample_number: '12',
        has_logo: 'no',
        number_position: 'both',
        libero: 'no',
      },
      members: makeTeamRoster(22, 'mixed', 4),
      aiEdits: ['Tăng độ tương phản tia chớp xanh vàng ở ngực áo'],
      couponKey: 'KHAITRUONG10',
      provider: 'SEPAY',
      contactName: 'Trịnh Ngọc Ánh',
      phone: '0909334118',
      deliveryAddress: '192 Điện Biên Phủ, Phường 17, Quận Bình Thạnh, TP. Hồ Chí Minh',
      orderNote: 'Cần giao trước chủ nhật để kịp khai mạc giải',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin1',
      confirmNote:
        'Chị Ngọc Ánh xác nhận 22 bộ bóng chuyền hỗn hợp nam nữ, giao gấp trước cuối tuần.',
      handoffNote: '22 bộ bóng chuyền CLB Bình Thạnh (ưu tiên tiến độ). Số in 2 mặt rõ nét.',
      prodKey: 'prod2',
      shipNote: 'Đã giao tận nhà thi đấu Bình Thạnh đúng hẹn.',
    },
    {
      daysAgo: 15,
      hour: 16,
      customerKey: 'cust2',
      productId: 'printed-shirt',
      colourId: 'yellow',
      materialId: 'cotton',
      templateId: 'printed-26-cheems-bonk',
      answersExtra: { has_text: 'yes', text_content: 'NHÓM ĐỒ ÁN K22', back_print: 'plain' },
      members: makePrintedRoster({ S: 3, M: 6, L: 4, XL: 2 }),
      aiEdits: ['Đổi chữ BONK! thành NHÓM ĐỒ ÁN K22'],
      provider: 'MOMO',
      contactName: 'Lê Thu Hiền',
      phone: '0912348701',
      deliveryAddress: '235 Nguyễn Văn Cừ, Phường 4, Quận 5, TP. Hồ Chí Minh',
      orderNote: 'Khách cũ đặt thêm cho nhóm bạn thân',
      targetStatus: OrderStatus.SHIPPED,
      confirmAdminKey: 'admin2',
      confirmNote: 'Bạn Hiền đặt lần 2, xác nhận nhanh 15 áo cotton vàng.',
      handoffNote: '15 áo cotton 100% vàng hình Cheems — khách quen ưu tiên kiểm tra màu in tươi.',
      prodKey: 'prod1',
      shipNote: 'Giao nội thành Q5 thành công.',
    },

    // --- WEEK 3 (Days -14 to -8): Black Friday peak + rich designer & workshop activity ---
    {
      daysAgo: 13,
      hour: 10,
      customerKey: 'cust5',
      productId: 'printed-shirt',
      colourId: 'white',
      materialId: 'cool-knit',
      templateId: 'printed-03-fly-high',
      answersExtra: {
        has_text: 'yes',
        text_content: 'TECHVINA RUN 2026',
        back_print: 'printed',
        back_description: 'Danh sách nhà tài trợ và cự ly 5KM / 10KM ở lưng áo',
      },
      members: makePrintedRoster({ S: 10, M: 22, L: 20, XL: 10, '2XL': 4 }),
      aiEdits: ['Sửa tiêu đề thành TECHVINA RUN 2026 phong cách thể thao năng động'],
      designerFlow: {
        designerKey: 'des4',
        requirement:
          'Chỉnh bố cục mặt trước và vẽ dàn trang mặt sau gồm mốc cự ly 5KM / 10KM cùng logo công ty.',
        customerMsgs: [
          'Anh gửi bố cục mặt sau nhé, để chữ 5KM - 10KM nhỏ gọn bên dưới logo TechVina.',
          'Quá chuẩn em ơi, anh chốt mẫu này để kịp đặt đợt Black Friday!',
        ],
        designerMsgs: [
          'Chào anh Mạnh, em đã lên mẫu chỉnh mặt trước và dựng layout lưng áo rất thoáng ạ.',
          'Dạ em đã hoàn tất file chuẩn in cho anh, chúc giải chạy công ty thành công ạ!',
        ],
        backDescription:
          'Lưng áo trắng in cụm logo TechVina Run 2026 màu xanh dương kèm dải chữ 5KM · 10KM căn giữa ngang vai.',
        takeMins: 18,
        workHours: 4.5,
      },
      extraViewDesc: 'Cận cảnh chất liệu vải thun lạnh và đường viền cổ áo',
      couponKey: 'BLACKFRIDAY15',
      provider: 'SEPAY',
      contactName: 'Phạm Đức Mạnh',
      phone: '0903812445',
      deliveryAddress: 'Tầng 8, Tòa nhà E-Town 2, 364 Cộng Hòa, Quận Tân Bình, TP. Hồ Chí Minh',
      orderNote: 'Áo giải chạy nội bộ 66 người, chia thùng theo từng size',
      targetStatus: OrderStatus.PRODUCED,
      confirmAdminKey: 'admin1',
      confirmNote:
        'Xác nhận 66 áo giải chạy TechVina Run, áp dụng BLACKFRIDAY15 + chiết khấu 10% số lượng.',
      handoffNote:
        '66 áo thun lạnh trắng TechVina Run 2026. Phân loại thùng riêng theo size S/M/L/XL/2XL.',
      prodKey: 'prod1',
    },
    {
      daysAgo: 12,
      hour: 15,
      customerKey: 'cust3',
      productId: 'football-shirt',
      materialId: 'cool-knit',
      templateId: 'football-06-blue-black',
      answersExtra: {
        team_name: 'FC HÀN GIANG',
        sample_name: 'QUANG HẢI',
        sample_number: '19',
        has_logo: 'yes',
        logo_position: 'left-chest',
      },
      members: makeTeamRoster(28, 'male', 5),
      aiEdits: ['Chỉnh viền cam bên sườn đậm và sắc hơn'],
      failedAiAttempt: true,
      couponKey: 'BLACKFRIDAY15',
      provider: 'SEPAY',
      contactName: 'Trần Tuấn Anh',
      phone: '0935771290',
      deliveryAddress: '112 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng',
      orderNote: 'Đặt cho 2 đội liên quân đá giải mở rộng',
      targetStatus: OrderStatus.PRODUCED,
      confirmAdminKey: 'admin2',
      confirmNote: 'Anh Tuấn Anh đặt tiếp 28 bộ giải mở rộng, đã đối chiếu danh sách 28 cầu thủ.',
      handoffNote: '28 bộ đá bóng xanh đen viền cam FC Hàn Giang. Kiểm tra kỹ 3 áo size 2XL.',
      prodKey: 'prod2',
    },
    {
      daysAgo: 11,
      hour: 11,
      customerKey: 'cust9',
      productId: 'printed-shirt',
      colourId: 'black',
      materialId: 'cotton',
      templateId: 'printed-47-kyoto-night',
      answersExtra: {
        has_text: 'yes',
        text_content: 'KAIRO COFFEE',
        back_print: 'printed',
        back_description: 'Dòng chữ EST. 2024 · SPECIALTY COFFEE nhỏ giữa lưng',
      },
      members: makePrintedRoster({ S: 6, M: 12, L: 10, XL: 4 }),
      aiEdits: ['Thay chữ KYOTO thành KAIRO COFFEE theo font tối giản Nhật Bản'],
      designerFlow: {
        designerKey: 'des1',
        requirement:
          'Chuyển hình in sang 2 màu trắng kem và đỏ đô để in lụa lên áo đồng phục quán cà phê màu đen thật bền màu.',
        customerMsgs: [
          'Quán mình giặt áo mỗi ngày nên nhờ bạn tinh giản màu để in lụa bền nhất nhé.',
          'Nhìn sang xịn lắm bạn! Mình chốt nha.',
        ],
        designerMsgs: [
          'Chào anh Đạt, em đã rút gọn bảng màu còn trắng kem + đỏ đô chuẩn in lụa, giữ nguyên tinh thần tối giản ạ.',
          'Em đã xuất file tách màu sẵn cho xưởng in rồi ạ!',
        ],
        backDescription: 'In dòng chữ nhỏ KAIRO COFFEE · EST. 2024 màu trắng kem cách cổ sau 7cm.',
        takeMins: 28,
        workHours: 2.8,
      },
      couponKey: 'BLACKFRIDAY15',
      provider: 'SEPAY',
      contactName: 'Huỳnh Thành Đạt',
      phone: '0907661923',
      deliveryAddress: '28 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      orderNote: 'Đồng phục nhân viên quán cà phê, chọn vải cotton dày dặn',
      targetStatus: OrderStatus.IN_PRODUCTION,
      confirmAdminKey: 'admin1',
      confirmNote: 'Anh Đạt chủ quán Kairo Coffee xác nhận 32 áo cotton 100% đen, in lụa 2 màu.',
      handoffNote:
        '32 áo đồng phục Kairo Coffee. In lụa mực plastisol màu trắng kem + đỏ đô theo file của Nhi.',
      prodKey: 'prod1',
    },
    {
      daysAgo: 10,
      hour: 14,
      customerKey: 'cust7',
      productId: 'football-shirt',
      materialId: 'mesh',
      templateId: 'football-19-navy-white',
      answersExtra: {
        team_name: 'BÁCH KHOA FC',
        sample_name: 'HOÀNG LONG',
        sample_number: '11',
        has_logo: 'yes',
        logo_position: 'left-chest',
        sponsor: 'K23 CSE',
      },
      members: makeTeamRoster(32, 'male', 10),
      aiEdits: ['In chữ K23 CSE nhỏ gọn trước ngực'],
      couponKey: 'BLACKFRIDAY15',
      provider: 'SEPAY',
      contactName: 'Đặng Hoàng Long',
      phone: '0918654321',
      deliveryAddress: '268 Lý Thường Kiệt, Phường 14, Quận 10, TP. Hồ Chí Minh',
      orderNote: 'Đặt cho liên quân khoa CNTT đá giải sinh viên toàn thành',
      targetStatus: OrderStatus.IN_PRODUCTION,
      confirmAdminKey: 'admin1',
      confirmNote: 'Bạn Long chốt 32 bộ thun mè xanh dương phối trắng, áp dụng BLACKFRIDAY15.',
      handoffNote:
        '32 bộ đá bóng Bách Khoa FC, vải thun mè. Kiểm tra đủ số từ 1 đến 32 không trùng.',
      prodKey: 'prod2',
    },
    {
      daysAgo: 9,
      hour: 16,
      customerKey: 'cust1',
      productId: 'printed-shirt',
      colourId: 'black',
      materialId: 'cotton',
      templateId: 'printed-12-cr7-bicycle',
      answersExtra: { has_text: 'yes', text_content: 'LEGEND 7', back_print: 'plain' },
      members: makePrintedRoster({ S: 2, M: 8, L: 8, XL: 4, '2XL': 2 }),
      aiEdits: ['Chỉnh chữ LEGEND 7 màu vàng ánh kim nổi bật hơn trên áo đen'],
      viewTaskDesignerKey: 'des2',
      couponKey: 'VIPKHACHQUEN',
      provider: 'MOMO',
      contactName: 'Nguyễn Minh Khang',
      phone: '0908456123',
      deliveryAddress: '48 Hoàng Hoa Thám, Phường 7, Quận Bình Thạnh, TP. Hồ Chí Minh',
      orderNote: 'Đặt cho hội cổ động viên xem bóng đá cuối tuần',
      targetStatus: OrderStatus.IN_PRODUCTION,
      confirmAdminKey: 'admin2',
      confirmNote: 'Anh Khang khách quen đặt 24 áo cotton đen, xưởng đang lên chuyền in.',
      handoffNote:
        '24 áo cotton đen in hình xe đạp chổng ngược LEGEND 7. Dùng mực nhũ vàng theo góc cận cảnh đã duyệt.',
      prodKey: 'prod1',
    },
    {
      daysAgo: 8,
      hour: 11,
      customerKey: 'cust6',
      productId: 'printed-shirt',
      colourId: 'white',
      materialId: 'cvc',
      templateId: 'printed-35-ukiyoe-wave',
      answersExtra: { has_text: 'no', back_print: 'plain' },
      members: makePrintedRoster({ S: 5, M: 8, L: 5 }),
      aiEdits: [],
      provider: 'MOMO',
      contactName: 'Vũ Quỳnh Như',
      phone: '0984129300',
      deliveryAddress: '84 Pasteur, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      orderNote: 'Đặt cho chuyến du lịch Đà Lạt của nhóm',
      targetStatus: OrderStatus.CANCELLED,
      confirmAdminKey: 'admin2',
      cancelNote: 'Nhóm hủy chuyến đi do thời tiết mưa bão nên báo hủy đơn trước khi xác nhận in.',
    },

    // --- WEEK 4 (Days -7 to 0): Live pipeline across IN_PRODUCTION -> RECEIVED -> HANDED_OFF -> CONFIRMED -> NEGOTIATING -> CALLBACK -> WAITING_CONTACT ---
    {
      daysAgo: 7,
      hour: 10,
      customerKey: 'cust4',
      productId: 'volleyball-shirt',
      materialId: 'mesh',
      templateId: 'volleyball-08-mint-black',
      answersExtra: {
        team_name: 'UEH VOLLEY B',
        sample_name: 'LAN ANH',
        sample_number: '6',
        has_logo: 'yes',
        logo_position: 'left-chest',
        number_position: 'both',
        libero: 'yes',
        libero_note: 'Áo libero số 2 màu hồng phấn',
      },
      members: makeTeamRoster(16, 'female', 6),
      aiEdits: ['Chỉnh họa tiết vệt chéo xanh ngọc sáng hơn một chút'],
      designerFlow: {
        designerKey: 'des3',
        requirement:
          'Chỉnh giúp viền cổ màu hồng phấn dịu hơn và đồng bộ phông số áo cho đội hình 2.',
        customerMsgs: [
          'Nhờ bạn làm màu hồng viền cổ nhẹ tay hơn để hợp với màu xanh ngọc nha.',
          'Mẫu này đẹp dịu dàng đúng ý cả đội rồi, cảm ơn bạn!',
        ],
        designerMsgs: [
          'Chào Thảo, mình gửi bản chỉnh tone hồng pastel dịu mắt hơn kèm số áo mảnh thể thao nhé.',
          'Mình đã xuất file in sắc nét kèm ghi chú áo Libero riêng rồi nhé!',
        ],
        backDescription:
          'Lưng xanh ngọc trơn, in tên và số màu đen viền trắng. Riêng áo Libero số 2 in nền hồng phấn.',
        takeMins: 35,
        workHours: 3.6,
        requeuedByKey: 'des4',
        requeueReason: 'Hoàng Hải Nam bận xử lý đơn gấp, chuyển hàng chờ để Khánh Vy nhận tiếp.',
      },
      couponKey: 'DOIBONG5',
      provider: 'SEPAY',
      contactName: 'Nguyễn Phương Thảo',
      phone: '0978234510',
      deliveryAddress: '59C Nguyễn Đình Chiểu, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
      orderNote: 'Gom giao chung giờ tập thứ 5 chiều',
      targetStatus: OrderStatus.IN_PRODUCTION,
      confirmAdminKey: 'admin2',
      confirmNote: 'Chị Thảo chốt 16 bộ đội hình B, đã xác nhận size nữ form vừa.',
      handoffNote:
        '16 bộ bóng chuyền nữ xanh ngọc UEH Volley B (15 chính + 1 Libero số 2 hồng phấn).',
      prodKey: 'prod2',
    },
    {
      daysAgo: 6,
      hour: 15,
      customerKey: 'cust8',
      productId: 'volleyball-shirt',
      materialId: 'cool-knit',
      templateId: 'volleyball-09-white-red-blue',
      answersExtra: {
        team_name: 'THỦ ĐỨC SPIKERS',
        sample_name: 'NGỌC ÁNH',
        sample_number: '5',
        has_logo: 'yes',
        logo_position: 'centre-chest',
        number_position: 'both',
        libero: 'no',
      },
      members: makeTeamRoster(20, 'mixed', 9),
      aiEdits: ['Thêm logo giữa ngực trên số áo'],
      couponKey: 'DOIBONG5',
      provider: 'SEPAY',
      contactName: 'Trịnh Ngọc Ánh',
      phone: '0909334118',
      deliveryAddress: '18 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh',
      orderNote: 'Đóng gói riêng áo nam và áo nữ giúp mình',
      targetStatus: OrderStatus.RECEIVED,
      confirmAdminKey: 'admin1',
      confirmNote: 'Đã gọi xác nhận 20 bộ bóng chuyền Thủ Đức Spikers, vải thun lạnh.',
      handoffNote: '20 bộ bóng chuyền Thủ Đức Spikers, đóng riêng 2 túi nam/nữ.',
      prodKey: 'prod1',
    },
    {
      daysAgo: 5,
      hour: 11,
      customerKey: 'cust2',
      productId: 'printed-shirt',
      colourId: 'white',
      materialId: 'cotton',
      templateId: 'printed-44-full-topping',
      answersExtra: { has_text: 'yes', text_content: '11A3 FULL TOPPING', back_print: 'plain' },
      members: makePrintedRoster({ S: 9, M: 16, L: 10, XL: 5 }),
      aiEdits: ['Đổi chữ thành 11A3 FULL TOPPING giữ hình gấu trà sữa'],
      couponKey: 'AOLOP100K',
      provider: 'SEPAY',
      contactName: 'Lê Thu Hiền',
      phone: '0912348701',
      deliveryAddress: '235 Nguyễn Văn Cừ, Phường 4, Quận 5, TP. Hồ Chí Minh',
      orderNote: 'Giới thiệu giúp lớp em khóa dưới 11A3 đặt áo hội trại',
      targetStatus: OrderStatus.RECEIVED,
      confirmAdminKey: 'admin2',
      confirmNote: 'Lớp 11A3 chốt đủ 40 áo cotton trắng, áp dụng mã AOLOP100K.',
      handoffNote:
        '40 áo lớp 11A3 hình gấu trà sữa Full Topping. In nhiệt sắc nét không lem màu nâu.',
      prodKey: 'prod2',
    },
    {
      daysAgo: 4,
      hour: 14,
      customerKey: 'cust3',
      productId: 'football-shirt',
      materialId: 'cool-knit',
      templateId: 'football-14-yellow-green',
      answersExtra: {
        team_name: 'FC ĐẠI LỘC',
        sample_name: 'VĂN ĐỨC',
        sample_number: '20',
        has_logo: 'yes',
        logo_position: 'left-chest',
      },
      members: makeTeamRoster(18, 'male', 11),
      aiEdits: ['Làm nổi bật họa tiết chấm bi vai màu xanh lá đậm'],
      provider: 'SEPAY',
      contactName: 'Trần Tuấn Anh',
      phone: '0935771290',
      deliveryAddress: '45 Hùng Vương, Thị trấn Ái Nghĩa, Đại Lộc, Quảng Nam',
      orderNote: 'Nhờ gửi chành xe hoặc Viettel Post về Quảng Nam',
      targetStatus: OrderStatus.HANDED_OFF,
      confirmAdminKey: 'admin1',
      confirmNote: 'Đã gọi xác nhận địa chỉ nhận hàng tại Đại Lộc, Quảng Nam, 18 bộ.',
      handoffNote:
        '18 bộ đá bóng vàng phối xanh lá FC Đại Lộc. Đóng thùng carton chắc chắn gửi liên tỉnh.',
    },
    {
      daysAgo: 3,
      hour: 16,
      customerKey: 'cust9',
      productId: 'printed-shirt',
      colourId: 'navy',
      materialId: 'cvc',
      templateId: 'printed-32-stay-creative',
      answersExtra: {
        has_text: 'yes',
        text_content: 'STUDIO SÁNG TẠO',
        back_print: 'printed',
        back_description: 'Website studio nhỏ dưới cổ sau',
      },
      members: makePrintedRoster({ S: 4, M: 9, L: 7, XL: 4 }),
      aiEdits: ['Vẽ lại dòng chữ STAY CREATIVE thành STUDIO SÁNG TẠO có dấu chuẩn'],
      designerFlow: {
        designerKey: 'des2',
        requirement:
          'Chữ tiếng Việt AI vẽ hơi lệch dấu sắc ở chữ SÁNG, nhờ designer vẽ lại đúng dấu tiếng Việt theo phong cách halftone cổ điển.',
        customerMsgs: [
          'Nhờ bạn sửa đúng dấu sắc chữ SÁNG và dấu nặng chữ TẠO giúp mình nhé.',
          'Quá nét luôn, cảm ơn Bảo nhiều!',
        ],
        designerMsgs: [
          'Chào anh Đạt, em đã vẽ lại toàn bộ typography tiếng Việt chuẩn dấu theo đúng texture halftone ạ.',
          'Dạ em đã gửi file hoàn chỉnh kèm layout mặt sau rồi ạ!',
        ],
        backDescription: 'Dòng chữ kairo-creative.vn màu vàng kem nhỏ gọn cách cổ sau 6cm.',
        takeMins: 12,
        workHours: 1.8,
      },
      couponKey: 'KHAITRUONG10',
      provider: 'SEPAY',
      contactName: 'Huỳnh Thành Đạt',
      phone: '0907661923',
      deliveryAddress: '28 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      orderNote: 'Cần giao trước sự kiện workshop cuối tuần sau',
      targetStatus: OrderStatus.HANDED_OFF,
      confirmAdminKey: 'admin1',
      confirmNote:
        'Đã kiểm tra kỹ dấu tiếng Việt file của Bảo, anh Đạt xác nhận in 24 áo CVC navy.',
      handoffNote:
        '24 áo CVC xanh navy STUDIO SÁNG TẠO. File đã chỉnh dấu chuẩn từ designer Quốc Bảo.',
    },
    {
      daysAgo: 3,
      hour: 10,
      customerKey: 'cust5',
      productId: 'printed-shirt',
      colourId: 'grey',
      materialId: 'cotton',
      templateId: 'printed-24-di-lam-vi-tien',
      answersExtra: { has_text: 'yes', text_content: 'ĐI LÀM VÌ ĐAM MÊ', back_print: 'plain' },
      members: makePrintedRoster({ S: 3, M: 8, L: 7, XL: 4 }),
      aiEdits: ['Sửa chữ ĐI LÀM VÌ TIỀN thành ĐI LÀM VÌ ĐAM MÊ cho phòng Marketing'],
      couponKey: 'KHAITRUONG10',
      provider: 'MOMO',
      contactName: 'Phạm Đức Mạnh',
      phone: '0903812445',
      deliveryAddress: 'Tầng 8, Tòa nhà E-Town 2, 364 Cộng Hòa, Quận Tân Bình, TP. Hồ Chí Minh',
      orderNote: 'Áo team Marketing 22 người',
      targetStatus: OrderStatus.CONFIRMED,
      confirmAdminKey: 'admin2',
      confirmNote:
        'Anh Mạnh xác nhận 22 áo xám cotton phòng Marketing, chuẩn bị bàn giao xưởng chiều nay.',
    },
    {
      daysAgo: 2,
      hour: 15,
      customerKey: 'cust7',
      productId: 'football-shirt',
      materialId: 'cool-knit',
      templateId: 'football-21-royal-blue-yellow',
      answersExtra: {
        team_name: 'FC KÝ TÚC XÁ',
        sample_name: 'TIẾN LINH',
        sample_number: '22',
        has_logo: 'yes',
        logo_position: 'left-chest',
      },
      members: makeTeamRoster(15, 'male', 14),
      aiEdits: ['Tăng độ sáng phần vệt cọ vàng ở hai bên tay áo'],
      provider: 'SEPAY',
      contactName: 'Đặng Hoàng Long',
      phone: '0918654321',
      deliveryAddress: 'KTX Khu B ĐHQG, Đông Hòa, Dĩ An, Bình Dương',
      orderNote: 'Giao cổng chính KTX Khu B sau 17h',
      targetStatus: OrderStatus.CONFIRMED,
      confirmAdminKey: 'admin1',
      confirmNote: 'Bạn Long xác nhận đủ 15 bộ, thống nhất giao KTX Khu B sau 17h.',
    },
    {
      daysAgo: 2,
      hour: 11,
      customerKey: 'cust6',
      productId: 'printed-shirt',
      colourId: 'white',
      materialId: 'cotton',
      templateId: 'printed-18-ech-vo-tri',
      answersExtra: { has_text: 'yes', text_content: 'VÔ TRI TEAM', back_print: 'plain' },
      members: makePrintedRoster({ S: 5, M: 8, L: 5, XL: 2 }),
      aiEdits: ['Thêm chữ TEAM cạnh chữ VÔ TRI'],
      provider: 'SEPAY',
      contactName: 'Vũ Quỳnh Như',
      phone: '0984129300',
      deliveryAddress: '84 Pasteur, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      orderNote: 'Nhờ kiểm tra địa chỉ giao mới nếu chuyển văn phòng',
      targetStatus: OrderStatus.NEGOTIATING,
      confirmAdminKey: 'admin2',
      adjustAction: {
        note: 'Khách xin đổi địa chỉ nhận sang văn phòng mới ở Quận 3 và đang hỏi lại bạn trong nhóm chốt giờ nhận hàng.',
        newAddress: '142 Nam Kỳ Khởi Nghĩa, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      },
    },
    {
      daysAgo: 1,
      hour: 14,
      customerKey: 'cust4',
      productId: 'volleyball-shirt',
      materialId: 'cool-knit',
      templateId: 'volleyball-10-royal-red-white',
      answersExtra: {
        team_name: 'SAIGON QUEENS',
        sample_name: 'KHÁNH LINH',
        sample_number: '14',
        has_logo: 'yes',
        logo_position: 'left-chest',
        number_position: 'both',
        libero: 'yes',
        libero_note: 'Libero số 3 màu trắng đỏ',
      },
      members: makeTeamRoster(15, 'female', 8),
      aiEdits: ['Chỉnh dải sọc dọc giữa ngực thoáng hơn để dễ nhìn số áo'],
      provider: 'SEPAY',
      contactName: 'Nguyễn Phương Thảo',
      phone: '0978234510',
      deliveryAddress: '59C Nguyễn Đình Chiểu, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
      orderNote: 'Gọi giờ trưa hoặc sau 18h giúp mình nhé',
      targetStatus: OrderStatus.CALLBACK,
      confirmAdminKey: 'admin2',
      callbackNote:
        'Gọi 2 lần chị Thảo đang có tiết học, hẹn gọi lại lúc 18h30 ngày mai để chốt bảng size.',
    },
    {
      daysAgo: 1,
      hour: 16,
      customerKey: 'cust8',
      productId: 'printed-shirt',
      colourId: 'green',
      materialId: 'cotton',
      templateId: 'printed-50-an-gi-day',
      answersExtra: { has_text: 'yes', text_content: 'HÔM NAY ĂN GÌ?', back_print: 'plain' },
      members: makePrintedRoster({ S: 4, M: 10, L: 6, XL: 2 }),
      aiEdits: ['Đổi tiêu đề thành HÔM NAY ĂN GÌ? màu trắng kem rõ nét'],
      couponKey: 'AOLOP100K',
      provider: 'SEPAY',
      contactName: 'Trịnh Ngọc Ánh',
      phone: '0909334118',
      deliveryAddress: '18 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh',
      orderNote: 'Đặt cho hội bạn thân đi cắm trại cuối tuần sau',
      targetStatus: OrderStatus.WAITING_CONTACT,
    },
    {
      daysAgo: 0,
      hour: 10,
      customerKey: 'cust1',
      productId: 'football-shirt',
      materialId: 'mesh',
      templateId: 'football-27-lime-navy',
      answersExtra: {
        team_name: 'FC BÌNH THẠNH',
        sample_name: 'MINH KHANG',
        sample_number: '10',
        has_logo: 'yes',
        logo_position: 'left-chest',
        sponsor: 'FAXTECH CUP',
      },
      members: makeTeamRoster(18, 'male', 2),
      aiEdits: ['Chỉnh màu xanh chuối dịu mắt hơn một chút và thêm chữ FAXTECH CUP nhỏ giữa ngực'],
      provider: 'SEPAY',
      contactName: 'Nguyễn Minh Khang',
      phone: '0908456123',
      deliveryAddress: '48 Hoàng Hoa Thám, Phường 7, Quận Bình Thạnh, TP. Hồ Chí Minh',
      orderNote:
        'Đặt cho đội đá giải giao hữu cuối tháng 12, gọi xác nhận trong chiều nay nhé shop!',
      targetStatus: OrderStatus.WAITING_CONTACT,
    },
  ];

  // Track audit logs to insert
  const auditLogs: {
    actorId: string;
    action: string;
    entityId: string | null;
    data: Record<string, unknown>;
    createdAt: Date;
  }[] = [
    {
      actorId: U.admin1.id,
      action: 'USER_CREATED',
      entityId: U.admin2.id,
      data: { name: U.admin2.name, email: U.admin2.email, role: Role.ADMIN },
      createdAt: vnTime(28, 9, 5),
    },
    {
      actorId: U.admin1.id,
      action: 'USER_CREATED',
      entityId: U.des2.id,
      data: { name: U.des2.name, email: U.des2.email, role: Role.DESIGNER },
      createdAt: vnTime(29, 9, 10),
    },
    {
      actorId: U.admin1.id,
      action: 'USER_CREATED',
      entityId: U.des3.id,
      data: { name: U.des3.name, email: U.des3.email, role: Role.DESIGNER },
      createdAt: vnTime(26, 9, 15),
    },
    {
      actorId: U.admin1.id,
      action: 'USER_CREATED',
      entityId: U.prod2.id,
      data: { name: U.prod2.name, email: U.prod2.email, role: Role.PRODUCTION },
      createdAt: vnTime(25, 9, 20),
    },
    {
      actorId: U.admin1.id,
      action: 'USER_CREATED',
      entityId: U.des4.id,
      data: { name: U.des4.name, email: U.des4.email, role: Role.DESIGNER },
      createdAt: vnTime(24, 9, 25),
    },
    {
      actorId: U.admin1.id,
      action: 'PRODUCT_UPDATED',
      entityId: 'printed-shirt',
      data: { name: 'Áo in hình', basePrice: 95_000, active: true },
      createdAt: vnTime(14, 10, 15),
    },
    {
      actorId: U.admin1.id,
      action: 'USER_UPDATED',
      entityId: U.cust10.id,
      data: { name: U.cust10.name, role: Role.CUSTOMER, active: false },
      createdAt: vnTime(12, 16, 40),
    },
    {
      actorId: U.admin1.id,
      action: 'TEMPLATE_UPDATED',
      entityId: 'printed-34-broken-prayer',
      data: { name: 'Tượng Cổ Broken Prayer', active: false },
      createdAt: vnTime(9, 15, 20),
    },
    {
      actorId: U.admin1.id,
      action: 'TEMPLATE_UPDATED',
      entityId: 'football-46-tan-black',
      data: { name: 'Cà rốt phối đen xanh', active: false },
      createdAt: vnTime(9, 15, 25),
    },
    {
      actorId: U.admin1.id,
      action: 'DESIGNER_STATE',
      entityId: U.des4.id,
      data: { from: 'FREE', to: 'PAUSED' },
      createdAt: vnTime(2, 17, 0),
    },
  ];

  let totalSessions = 0;
  let totalAiJobs = 0;
  let totalOrders = 0;
  let totalTasks = 0;
  let totalMessages = 0;

  // Helper to apply coupon math exactly like DiscountsService
  function applyCoupon(base: OrderSnapshot, couponKey?: string): OrderSnapshot {
    if (!couponKey || !base.quote) return base;
    const c = DISCOUNTS[couponKey];
    const subtotal = base.quote.total;
    const discountAmount =
      c.kind === DiscountKind.PERCENT ? Math.floor((subtotal * c.value) / 100) : c.value;
    const total = subtotal - discountAmount;
    return {
      ...base,
      quote: { ...base.quote, total },
      coupon: {
        id: c.id,
        code: c.code,
        kind: c.kind,
        value: c.value,
        subtotal,
        discountAmount,
      },
    };
  }

  for (let idx = 0; idx < orderScenarios.length; idx++) {
    const s = orderScenarios[idx];
    const cust = U[s.customerKey];
    const template = TEMPLATE_MAP.get(s.templateId)!;
    const product = PRODUCT_MAP.get(s.productId)!;
    const tStart = vnTime(s.daysAgo, Math.max(8, s.hour - 2), (idx * 13) % 50);

    const spec = buildSpecSnapshot({
      productId: s.productId,
      colourId: s.colourId,
      materialId: s.materialId,
      members: s.members,
    });

    const answers: Record<string, unknown> = {
      template: template.id,
      ...(template.defaults as Record<string, unknown>),
      ...s.answersExtra,
    };

    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: answers as unknown as Prisma.InputJsonObject,
        status: DesignSessionStatus.LOCKED,
        createdAt: tStart,
        updatedAt: addHours(tStart, s.designerFlow ? s.designerFlow.workHours + 2 : 1.5),
      },
    });
    totalSessions++;

    // Optional failed AI attempt before succeeding
    if (s.failedAiAttempt) {
      const failTime = addMins(tStart, 3);
      await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          kind: AiJobKind.CREATE,
          status: AiJobStatus.FAILED,
          prompt: `Create shirt design from template ${template.id}: ${template.promptHint}`,
          model: 'gemini-3.1-flash-lite-image',
          error: 'Provider timeout after 45000ms',
          costUsd: new Prisma.Decimal('0.0000'),
          durationMs: 45120,
          attempts: 2,
          createdAt: failTime,
          finishedAt: addMins(failTime, 1),
        },
      });
      totalAiJobs++;
    }

    // Initial CREATE AI version
    const tCreate = addMins(tStart, 5);
    const frontBuf = await templateImage(template.id);
    const createFileId = await uploadFile(
      cust.id,
      frontBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      tCreate,
    );
    let latestVersion = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId: createFileId,
        source: DesignVersionSource.AI,
        prompt: `Studio product photo of ${product.shirtType.toLowerCase()} shirt: ${template.promptHint}`,
        createdAt: tCreate,
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: latestVersion.prompt!,
        versionId: latestVersion.id,
        model: idx % 3 === 0 ? 'gemini-3.1-flash-image' : 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal(idx % 3 === 0 ? '0.0450' : '0.0390'),
        durationMs: 8400 + ((idx * 731) % 7200),
        attempts: 1,
        createdAt: tCreate,
        finishedAt: new Date(tCreate.getTime() + 11_000),
      },
    });
    totalAiJobs++;

    // Optional AI EDIT versions
    let cursor = addMins(tCreate, 6);
    for (let eIdx = 0; eIdx < s.aiEdits.length; eIdx++) {
      const editReq = s.aiEdits[eIdx];
      const editBuf = await editedVariant(template.id, eIdx + 1);
      const editFileId = await uploadFile(
        cust.id,
        editBuf,
        'image/webp',
        FilePurpose.AI_IMAGE,
        cursor,
      );
      const parentId = latestVersion.id;
      latestVersion = await prisma.designVersion.create({
        data: {
          sessionId: session.id,
          parentVersionId: parentId,
          fileId: editFileId,
          source: DesignVersionSource.AI,
          prompt: `Edit shirt design: ${editReq}`,
          createdAt: cursor,
        },
      });
      await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          kind: AiJobKind.EDIT,
          status: AiJobStatus.DONE,
          prompt: latestVersion.prompt!,
          editRequest: editReq,
          parentVersionId: parentId,
          versionId: latestVersion.id,
          model: 'gemini-3.1-flash-lite-image',
          costUsd: new Prisma.Decimal('0.0390'),
          durationMs: 9200 + ((eIdx * 1120 + idx * 419) % 6800),
          attempts: 1,
          createdAt: cursor,
          finishedAt: new Date(cursor.getTime() + 12_000),
        },
      });
      totalAiJobs++;
      cursor = addMins(cursor, 7);
    }

    // Optional DESIGNER branch (whole-shirt task DONE before views)
    let frontVersionId = latestVersion.id;
    if (s.designerFlow) {
      const df = s.designerFlow;
      const des = U[df.designerKey];
      const tQueued = addMins(cursor, 10);
      const tAssigned = addMins(tQueued, df.takeMins);
      const tSample = addMins(tAssigned, Math.round(df.workHours * 35));
      const tAgreed = addMins(tSample, 20);
      const tFinal = addMins(tAgreed, Math.round(df.workHours * 20));
      const tDone = addMins(tFinal, 5);

      const sampleBuf = await editedVariant(template.id, 2);
      const sampleFileId = await uploadFile(
        des.id,
        sampleBuf,
        'image/webp',
        FilePurpose.CHAT,
        tSample,
      );
      const sampleVersion = await prisma.designVersion.create({
        data: {
          sessionId: session.id,
          parentVersionId: latestVersion.id,
          fileId: sampleFileId,
          source: DesignVersionSource.DESIGNER,
          createdAt: tSample,
        },
      });

      const finalBuf = await templateImage(template.id);
      const finalFileId = await uploadFile(
        des.id,
        finalBuf,
        'image/webp',
        FilePurpose.FINAL_DESIGN,
        tFinal,
      );
      const finalVersion = await prisma.designVersion.create({
        data: {
          sessionId: session.id,
          parentVersionId: sampleVersion.id,
          fileId: finalFileId,
          source: DesignVersionSource.DESIGNER,
          createdAt: tFinal,
        },
      });

      const task = await prisma.task.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          requirement: df.requirement,
          referenceVersionId: latestVersion.id,
          status: TaskStatus.DONE,
          designerId: des.designerProfileId!,
          createdAt: tQueued,
          queuedAt: tQueued,
          assignedAt: tAssigned,
          agreedVersionId: sampleVersion.id,
          agreedAt: tAgreed,
          finalVersionId: finalVersion.id,
          backDescription: df.backDescription,
          doneAt: tDone,
        },
      });
      totalTasks++;

      if (df.requeuedByKey && df.requeueReason) {
        const oldDes = U[df.requeuedByKey];
        auditLogs.push({
          actorId: U.admin1.id,
          action: 'TASK_REQUEUED',
          entityId: task.id,
          data: { reason: df.requeueReason, designerId: oldDes.designerProfileId },
          createdAt: addMins(tQueued, 5),
        });
      }

      const msgs: {
        senderId: string;
        kind: TaskMessageKind;
        text?: string;
        versionId?: string;
        createdAt: Date;
      }[] = [
        {
          senderId: cust.id,
          kind: TaskMessageKind.TEXT,
          text: df.customerMsgs[0],
          createdAt: addMins(tAssigned, 4),
        },
        {
          senderId: des.id,
          kind: TaskMessageKind.TEXT,
          text: df.designerMsgs[0],
          createdAt: addMins(tAssigned, 12),
        },
        {
          senderId: des.id,
          kind: TaskMessageKind.SAMPLE,
          text: 'Em gửi mẫu dựng lần 1 để anh/chị xem bố cục nhé.',
          versionId: sampleVersion.id,
          createdAt: tSample,
        },
        {
          senderId: cust.id,
          kind: TaskMessageKind.TEXT,
          text: df.customerMsgs[1],
          createdAt: addMins(tAgreed, -2),
        },
        {
          senderId: des.id,
          kind: TaskMessageKind.FINAL,
          text: df.backDescription,
          versionId: finalVersion.id,
          createdAt: tFinal,
        },
        {
          senderId: des.id,
          kind: TaskMessageKind.TEXT,
          text: df.designerMsgs[1],
          createdAt: addMins(tFinal, 2),
        },
      ];
      for (const m of msgs) {
        await prisma.taskMessage.create({ data: { taskId: task.id, ...m } });
        totalMessages++;
      }
      frontVersionId = finalVersion.id;
      cursor = addMins(tDone, 5);
    }

    // Create 3 approved required ProductViews (FRONT, BACK, CLOSE_UP) + optional EXTRA
    await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.FRONT,
        position: 0,
        versionId: frontVersionId,
        status: ProductViewStatus.APPROVED,
        createdAt: cursor,
        updatedAt: cursor,
      },
    });

    const tBack = addMins(cursor, 2);
    const backAsset = await backImage(product.shirtType, idx % 2 === 1);
    const backFileId = await uploadFile(
      cust.id,
      backAsset.buf,
      backAsset.mime,
      FilePurpose.AI_IMAGE,
      tBack,
    );
    const backVersion = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        parentVersionId: frontVersionId,
        fileId: backFileId,
        source: DesignVersionSource.AI,
        prompt: `Back view matching front of ${product.shirtType.toLowerCase()} shirt`,
        createdAt: tBack,
      },
    });
    const backView = await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.BACK,
        position: 0,
        versionId: backVersion.id,
        status: ProductViewStatus.APPROVED,
        createdAt: tBack,
        updatedAt: addMins(tBack, 12),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.VIEW,
        status: AiJobStatus.DONE,
        prompt: backVersion.prompt!,
        parentVersionId: frontVersionId,
        viewId: backView.id,
        versionId: backVersion.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 9100 + ((idx * 503) % 5200),
        attempts: 1,
        createdAt: tBack,
        finishedAt: new Date(tBack.getTime() + 10_000),
      },
    });
    totalAiJobs++;

    // Optional view-level designer task on CLOSE_UP or BACK
    if (s.viewTaskDesignerKey) {
      const vDes = U[s.viewTaskDesignerKey];
      const vtQueued = addMins(tBack, 5);
      const vtAssigned = addMins(vtQueued, 18);
      const vtFinal = addMins(vtAssigned, 45);
      const vtDone = addMins(vtFinal, 4);
      const fixedBackFileId = await uploadFile(
        vDes.id,
        backAsset.buf,
        backAsset.mime,
        FilePurpose.FINAL_DESIGN,
        vtFinal,
      );
      const fixedBackVer = await prisma.designVersion.create({
        data: {
          sessionId: session.id,
          parentVersionId: backVersion.id,
          fileId: fixedBackFileId,
          source: DesignVersionSource.DESIGNER,
          createdAt: vtFinal,
        },
      });
      const vTask = await prisma.task.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          requirement:
            'Nhờ chỉnh lại mặt sau cho sạch hẳn, không bị bóng mờ từ họa tiết mặt trước.',
          referenceVersionId: frontVersionId,
          targetViewId: backView.id,
          status: TaskStatus.DONE,
          designerId: vDes.designerProfileId!,
          createdAt: vtQueued,
          queuedAt: vtQueued,
          assignedAt: vtAssigned,
          finalVersionId: fixedBackVer.id,
          doneAt: vtDone,
        },
      });
      totalTasks++;
      await prisma.taskMessage.createMany({
        data: [
          {
            taskId: vTask.id,
            senderId: vDes.id,
            kind: TaskMessageKind.TEXT,
            text: 'Em đã làm sạch mặt sau cho đồng màu vải đen ạ.',
            createdAt: addMins(vtAssigned, 20),
          },
          {
            taskId: vTask.id,
            senderId: vDes.id,
            kind: TaskMessageKind.FINAL,
            text: 'Mặt sau hoàn thiện',
            versionId: fixedBackVer.id,
            createdAt: vtFinal,
          },
        ],
      });
      totalMessages += 2;
      await prisma.productView.update({
        where: { id: backView.id },
        data: { versionId: fixedBackVer.id, updatedAt: addMins(vtDone, 5) },
      });
      cursor = addMins(vtDone, 5);
    }

    const tClose = addMins(tBack, 3);
    const closeBuf = await closeupFromTemplate(template.id);
    const closeFileId = await uploadFile(
      cust.id,
      closeBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      tClose,
    );
    const closeVersion = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        parentVersionId: frontVersionId,
        fileId: closeFileId,
        source: DesignVersionSource.AI,
        prompt: `Close-up fabric and print detail of ${template.name}`,
        createdAt: tClose,
      },
    });
    const closeView = await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.CLOSE_UP,
        position: 0,
        versionId: closeVersion.id,
        status: ProductViewStatus.APPROVED,
        createdAt: tClose,
        updatedAt: addMins(tClose, 10),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.VIEW,
        status: AiJobStatus.DONE,
        prompt: closeVersion.prompt!,
        parentVersionId: frontVersionId,
        viewId: closeView.id,
        versionId: closeVersion.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 7900 + ((idx * 613) % 4800),
        attempts: 1,
        createdAt: tClose,
        finishedAt: new Date(tClose.getTime() + 9_000),
      },
    });
    totalAiJobs++;

    if (s.extraViewDesc) {
      const tExtra = addMins(tClose, 6);
      const extraBuf = await editedVariant(template.id, 3);
      const extraFileId = await uploadFile(
        cust.id,
        extraBuf,
        'image/webp',
        FilePurpose.AI_IMAGE,
        tExtra,
      );
      const extraVersion = await prisma.designVersion.create({
        data: {
          sessionId: session.id,
          parentVersionId: frontVersionId,
          fileId: extraFileId,
          source: DesignVersionSource.AI,
          prompt: `Extra view: ${s.extraViewDesc}`,
          createdAt: tExtra,
        },
      });
      const extraView = await prisma.productView.create({
        data: {
          sessionId: session.id,
          type: ProductViewType.EXTRA,
          position: 1,
          versionId: extraVersion.id,
          status: ProductViewStatus.APPROVED,
          description: s.extraViewDesc,
          createdAt: tExtra,
          updatedAt: addMins(tExtra, 4),
        },
      });
      await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          kind: AiJobKind.VIEW,
          status: AiJobStatus.DONE,
          prompt: extraVersion.prompt!,
          parentVersionId: frontVersionId,
          viewId: extraView.id,
          versionId: extraVersion.id,
          model: 'gemini-3.1-flash-lite-image',
          costUsd: new Prisma.Decimal('0.0390'),
          durationMs: 9800,
          attempts: 1,
          createdAt: tExtra,
          finishedAt: new Date(tExtra.getTime() + 10_000),
        },
      });
      totalAiJobs++;
    }

    // Lock product — strictly after all views/tasks finish
    const tLocked = new Date(
      Math.min(
        Math.max(
          vnTime(s.daysAgo, s.hour, (idx * 7) % 45).getTime(),
          addMins(cursor, 20).getTime(),
        ),
        NOW.getTime() - 25 * MINUTE_MS,
      ),
    );
    await prisma.designSession.update({ where: { id: session.id }, data: { updatedAt: tLocked } });
    const discountId = s.couponKey ? DISCOUNTS[s.couponKey].id : null;
    const locked = await prisma.lockedProduct.create({
      data: {
        sessionId: session.id,
        lockedAt: tLocked,
        discountCodeId: discountId,
      },
    });

    // Compute exact order snapshot & deposit breakdown
    const baseSnap = orderSnapshot(spec, product);
    const pricedSnap = applyCoupon(baseSnap, s.couponKey);
    const amounts = depositBreakdown(pricedSnap.quote!.total);
    const tDepositStart = addMins(tLocked, 4);
    const tPaid = addMins(tDepositStart, 6);

    if (discountId) {
      await prisma.discountReservation.create({
        data: {
          discountCodeId: discountId,
          lockedProductId: locked.id,
          customerId: cust.id,
          createdAt: tDepositStart,
          redeemedAt: tPaid,
        },
      });
    }

    const checkoutDetails = {
      contactName: s.contactName,
      phone: s.phone,
      deliveryAddress: s.deliveryAddress,
      note: s.orderNote,
    };

    const isSepay = s.provider === 'SEPAY';
    const paymentCode = isSepay ? `FAX${randomUUID().replaceAll('-', '').toUpperCase()}` : null;
    const receiptNum = ++sepaySeq;
    const transId = isSepay ? `SEPAY:${receiptNum}` : String(++momoSeq);

    const deposit = await prisma.depositPayment.create({
      data: {
        lockedProductId: locked.id,
        customerId: cust.id,
        status: DepositStatus.PAID,
        amount: amounts.deposit,
        total: amounts.total,
        snapshot: pricedSnap as unknown as Prisma.InputJsonObject,
        provider: s.provider,
        checkoutDetails,
        paymentCode,
        bankDetails: isSepay ? BANK_ACCOUNT : Prisma.JsonNull,
        qrUrl: isSepay
          ? `https://vietqr.app/img?acc=${BANK_ACCOUNT.accountNumber}&bank=${BANK_ACCOUNT.bankCode}&amount=${amounts.deposit}&des=${paymentCode}`
          : null,
        partnerCode: isSepay ? BANK_ACCOUNT.accountNumber : 'MOMOFAXTECH',
        environment: 'production',
        payUrl: isSepay ? null : `https://payment.momo.vn/v2/gateway/pay?t=${transId}`,
        resultCode: 0,
        transId,
        paidAt: tPaid,
        createdAt: tDepositStart,
        updatedAt: tPaid,
      },
    });

    if (isSepay) {
      const payload = {
        id: receiptNum,
        gateway: BANK_ACCOUNT.bankGateway,
        transactionDate: tPaid.toISOString(),
        accountNumber: BANK_ACCOUNT.accountNumber,
        code: paymentCode,
        content: `CHUYEN KHOAN COC ${paymentCode}`,
        transferType: 'in',
        transferAmount: amounts.deposit,
        referenceCode: `FT${receiptNum}`,
      };
      const fingerprint = createHash('sha256')
        .update(
          JSON.stringify([
            payload.id,
            payload.gateway,
            payload.accountNumber,
            '',
            payload.code,
            payload.content,
            payload.transferType,
            payload.transferAmount,
            payload.referenceCode,
          ]),
        )
        .digest('hex');
      await prisma.bankWebhookReceipt.create({
        data: {
          id: transId,
          fingerprint,
          payload,
          outcome: 'MATCHED',
          reason: null,
          paymentId: deposit.id,
          createdAt: tPaid,
        },
      });
    }

    // Build chronological OrderEvent chain & exact revision / confirmedRevision / status
    const admin = U[s.confirmAdminKey ?? 'admin1'];
    const prod = U[s.prodKey ?? 'prod1'];
    let rev = 1;
    let confirmedRev: number | null = null;
    let nextContactAt: Date | null = null;
    let handoffNote: string | null = null;
    let currentAddress = s.deliveryAddress;
    let currentSnap: OrderSnapshot = pricedSnap;
    let lastEventAt = tPaid;

    const events: {
      actorId: string;
      action: string;
      note: string;
      data?: Prisma.InputJsonObject;
      createdAt: Date;
    }[] = [
      {
        actorId: cust.id,
        action: 'CREATED',
        note: 'Hệ thống tự tạo đơn sau khi xác minh đủ cọc 30%.',
        data: { automaticallyCreated: true, paymentId: deposit.id, depositAmount: deposit.amount },
        createdAt: tPaid,
      },
    ];

    const pushEvent = (
      actorId: string,
      action: string,
      note: string,
      createdAt: Date,
      extraData: Record<string, unknown> = {},
    ) => {
      rev++;
      lastEventAt = createdAt;
      events.push({
        actorId,
        action,
        note,
        data: { ...extraData, revision: rev } as Prisma.InputJsonObject,
        createdAt,
      });
    };

    if (s.targetStatus === OrderStatus.CALLBACK) {
      nextContactAt = new Date(NOW.getTime() + 18 * HOUR_MS);
      pushEvent(admin.id, 'CALLBACK', s.callbackNote!, addHours(tPaid, 3), {
        nextContactAt: nextContactAt.toISOString(),
      });
    } else if (s.targetStatus === OrderStatus.NEGOTIATING && s.adjustAction) {
      currentAddress = s.adjustAction.newAddress ?? currentAddress;
      pushEvent(admin.id, 'ADJUST', s.adjustAction.note, addHours(tPaid, 4), {
        deliveryAddress: currentAddress,
        snapshot: currentSnap,
      });
    } else if (s.targetStatus === OrderStatus.CANCELLED) {
      pushEvent(admin.id, 'CANCEL', s.cancelNote!, addHours(tPaid, 5));
    } else if (s.targetStatus !== OrderStatus.WAITING_CONTACT) {
      // CONFIRM
      const tConfirm = addHours(tPaid, 2.5);
      pushEvent(
        admin.id,
        'CONFIRM',
        s.confirmNote ?? 'Đã gọi xác nhận thông số và địa chỉ giao hàng với khách.',
        tConfirm,
      );
      confirmedRev = rev;

      const workshopOrder: OrderStatus[] = [
        OrderStatus.HANDED_OFF,
        OrderStatus.RECEIVED,
        OrderStatus.IN_PRODUCTION,
        OrderStatus.PRODUCED,
        OrderStatus.SHIPPED,
      ];
      const stageIdx = workshopOrder.indexOf(s.targetStatus);
      if (stageIdx >= 0) {
        const tHandoff = addHours(tConfirm, 1.5);
        handoffNote =
          s.handoffNote ?? 'Đã kiểm duyệt file in và danh sách size, bàn giao xưởng sản xuất.';
        pushEvent(admin.id, 'HANDOFF', handoffNote, tHandoff);
      }
      if (stageIdx >= 1) {
        const tReceive = addHours(lastEventAt, 3);
        pushEvent(
          prod.id,
          'RECEIVE',
          'Xưởng đã tiếp nhận hồ sơ in, kiểm tra đủ 3 góc ảnh duyệt và danh sách size.',
          tReceive,
        );
      }
      if (stageIdx >= 2) {
        const tStartProd = addHours(lastEventAt, 18);
        pushEvent(
          prod.id,
          'START_PRODUCTION',
          'Đã cắt vải, xuất phim in và đưa lên chuyền sản xuất.',
          tStartProd,
        );
      }
      if (stageIdx >= 3) {
        const tProduced = addHours(lastEventAt, 48);
        pushEvent(
          prod.id,
          'COMPLETE_PRODUCTION',
          'Đã in ép hoàn thiện, kiểm tra QC từng áo và đóng gói theo size.',
          tProduced,
        );
      }
      if (stageIdx >= 4) {
        const tShip = addHours(lastEventAt, 12);
        pushEvent(
          prod.id,
          'SHIP',
          s.shipNote ?? 'Đã bàn giao đơn vị vận chuyển và gửi mã vận đơn cho khách.',
          tShip,
        );
      }
    }

    await prisma.order.create({
      data: {
        lockedProductId: locked.id,
        customerId: cust.id,
        phone: s.phone,
        contactName: s.contactName,
        deliveryAddress: currentAddress,
        depositId: deposit.id,
        depositAmount: deposit.amount,
        depositPaidAt: tPaid,
        depositTransId: transId,
        note: s.orderNote,
        status: s.targetStatus,
        originalSnapshot: pricedSnap as unknown as Prisma.InputJsonObject,
        snapshot: currentSnap as unknown as Prisma.InputJsonObject,
        revision: rev,
        confirmedRevision: confirmedRev,
        nextContactAt,
        handoffNote,
        createdAt: tPaid,
        updatedAt: lastEventAt,
        events: { create: events },
      },
    });
    totalOrders++;
  }

  // ---------------------------------------------------------------------------
  // 4 LOCKED sessions WITHOUT an order yet (realistic checkout funnel)
  // ---------------------------------------------------------------------------
  async function createLockedWithoutOrder(opts: {
    customerKey: string;
    productId: 'printed-shirt' | 'football-shirt' | 'volleyball-shirt';
    colourId?: string;
    materialId: string;
    templateId: string;
    members: Member[];
    answersExtra: Record<string, unknown>;
    daysAgo: number;
    hour: number;
    couponKey?: string;
    depositMode: 'NONE' | 'PENDING_SEPAY' | 'PENDING_MOMO' | 'FAILED_MOMO';
    contactName?: string;
    phone?: string;
    address?: string;
  }) {
    const cust = U[opts.customerKey];
    const template = TEMPLATE_MAP.get(opts.templateId)!;
    const product = PRODUCT_MAP.get(opts.productId)!;
    const t0 = vnTime(opts.daysAgo, opts.hour, 10);
    const spec = buildSpecSnapshot({
      productId: opts.productId,
      colourId: opts.colourId,
      materialId: opts.materialId,
      members: opts.members,
    });
    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
          ...opts.answersExtra,
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.LOCKED,
        createdAt: t0,
        updatedAt: addMins(t0, 25),
      },
    });
    totalSessions++;

    const frontBuf = await templateImage(template.id);
    const fFile = await uploadFile(
      cust.id,
      frontBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 3),
    );
    const fVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId: fFile,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 3),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: fVer.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 9400,
        attempts: 1,
        createdAt: addMins(t0, 3),
        finishedAt: addMins(t0, 4),
      },
    });
    totalAiJobs++;

    const backAsset = await backImage(product.shirtType);
    const bFile = await uploadFile(
      cust.id,
      backAsset.buf,
      backAsset.mime,
      FilePurpose.AI_IMAGE,
      addMins(t0, 8),
    );
    const bVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        parentVersionId: fVer.id,
        fileId: bFile,
        source: DesignVersionSource.AI,
        prompt: 'Back view',
        createdAt: addMins(t0, 8),
      },
    });
    const cBuf = await closeupFromTemplate(template.id);
    const cFile = await uploadFile(
      cust.id,
      cBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 10),
    );
    const cVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        parentVersionId: fVer.id,
        fileId: cFile,
        source: DesignVersionSource.AI,
        prompt: 'Close-up view',
        createdAt: addMins(t0, 10),
      },
    });

    await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.FRONT,
        position: 0,
        versionId: fVer.id,
        status: ProductViewStatus.APPROVED,
        createdAt: addMins(t0, 6),
        updatedAt: addMins(t0, 6),
      },
    });
    const bv = await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.BACK,
        position: 0,
        versionId: bVer.id,
        status: ProductViewStatus.APPROVED,
        createdAt: addMins(t0, 8),
        updatedAt: addMins(t0, 16),
      },
    });
    const cv = await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.CLOSE_UP,
        position: 0,
        versionId: cVer.id,
        status: ProductViewStatus.APPROVED,
        createdAt: addMins(t0, 10),
        updatedAt: addMins(t0, 16),
      },
    });

    for (const [view, ver] of [
      [bv, bVer],
      [cv, cVer],
    ] as const) {
      await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          kind: AiJobKind.VIEW,
          status: AiJobStatus.DONE,
          prompt: ver.prompt!,
          parentVersionId: fVer.id,
          viewId: view.id,
          versionId: ver.id,
          model: 'gemini-3.1-flash-lite-image',
          costUsd: new Prisma.Decimal('0.0390'),
          durationMs: 8800,
          attempts: 1,
          createdAt: ver.createdAt,
          finishedAt: addMins(ver.createdAt, 1),
        },
      });
      totalAiJobs++;
    }

    const tLocked = addMins(t0, 22);
    const discountId = opts.couponKey ? DISCOUNTS[opts.couponKey].id : null;
    const locked = await prisma.lockedProduct.create({
      data: { sessionId: session.id, lockedAt: tLocked, discountCodeId: discountId },
    });

    if (opts.depositMode !== 'NONE') {
      const baseSnap = orderSnapshot(spec, product);
      const snap = applyCoupon(baseSnap, opts.couponKey);
      const amounts = depositBreakdown(snap.quote!.total);
      const tDep = addMins(tLocked, 5);
      if (discountId) {
        await prisma.discountReservation.create({
          data: {
            discountCodeId: discountId,
            lockedProductId: locked.id,
            customerId: cust.id,
            createdAt: tDep,
            redeemedAt: null,
          },
        });
      }
      const isSepay = opts.depositMode === 'PENDING_SEPAY';
      const paymentCode = isSepay ? `FAX${randomUUID().replaceAll('-', '').toUpperCase()}` : null;
      const dep = await prisma.depositPayment.create({
        data: {
          lockedProductId: locked.id,
          customerId: cust.id,
          status: opts.depositMode === 'FAILED_MOMO' ? DepositStatus.FAILED : DepositStatus.PENDING,
          amount: amounts.deposit,
          total: amounts.total,
          snapshot: snap as unknown as Prisma.InputJsonObject,
          provider: isSepay ? 'SEPAY' : 'MOMO',
          checkoutDetails: {
            contactName: opts.contactName ?? cust.name,
            phone: opts.phone ?? '0901234567',
            deliveryAddress: opts.address ?? '123 Lê Văn Sỹ, Quận 3, TP. Hồ Chí Minh',
            note: '',
          },
          paymentCode,
          bankDetails: isSepay ? BANK_ACCOUNT : Prisma.JsonNull,
          qrUrl: isSepay
            ? `https://vietqr.app/img?acc=${BANK_ACCOUNT.accountNumber}&bank=${BANK_ACCOUNT.bankCode}&amount=${amounts.deposit}&des=${paymentCode}`
            : null,
          partnerCode: isSepay ? BANK_ACCOUNT.accountNumber : 'MOMOFAXTECH',
          environment: 'production',
          payUrl: isSepay ? null : `https://payment.momo.vn/v2/gateway/pay?t=PENDING${++momoSeq}`,
          resultCode: opts.depositMode === 'FAILED_MOMO' ? 1006 : null,
          createdAt: tDep,
          updatedAt: tDep,
        },
      });
      return { locked, dep };
    }
    return { locked, dep: null };
  }

  // 1) minhkhang.nguyen@gmail.com: LOCKED & unpaid — ready to test deposit & coupons immediately!
  await createLockedWithoutOrder({
    customerKey: 'cust1',
    productId: 'printed-shirt',
    colourId: 'white',
    materialId: 'cotton',
    templateId: 'printed-49-ua-gi-vay',
    members: makePrintedRoster({ S: 3, M: 7, L: 6, XL: 4 }),
    answersExtra: { has_text: 'yes', text_content: 'ỦA GÌ VẬY?', back_print: 'plain' },
    daysAgo: 0,
    hour: 11,
    depositMode: 'NONE',
  });

  // 2) Pending SEPAY deposit with active coupon reservation (customer hasn't transferred yet)
  const pendingSepay = await createLockedWithoutOrder({
    customerKey: 'cust9',
    productId: 'football-shirt',
    materialId: 'cool-knit',
    templateId: 'football-03-teal-yellow',
    members: makeTeamRoster(14, 'male', 16),
    answersExtra: {
      team_name: 'FC SAIGON BREW',
      sample_name: 'THÀNH ĐẠT',
      sample_number: '9',
      has_logo: 'yes',
      logo_position: 'left-chest',
    },
    daysAgo: 0,
    hour: 12,
    couponKey: 'DOIBONG5',
    depositMode: 'PENDING_SEPAY',
    contactName: 'Huỳnh Thành Đạt',
    phone: '0907661923',
    address: '28 Lê Lợi, Quận 1, TP. Hồ Chí Minh',
  });

  // 3) Pending MOMO deposit from yesterday
  await createLockedWithoutOrder({
    customerKey: 'cust2',
    productId: 'printed-shirt',
    colourId: 'black',
    materialId: 'cvc',
    templateId: 'printed-16-meo-van-on',
    members: makePrintedRoster({ S: 4, M: 6, L: 4 }),
    answersExtra: { has_text: 'yes', text_content: 'VẪN ỔN', back_print: 'plain' },
    daysAgo: 1,
    hour: 17,
    depositMode: 'PENDING_MOMO',
    contactName: 'Lê Thu Hiền',
    phone: '0912348701',
    address: '235 Nguyễn Văn Cừ, Quận 5, TP. Hồ Chí Minh',
  });

  // 4) Failed MOMO deposit attempt from 4 days ago
  await createLockedWithoutOrder({
    customerKey: 'cust6',
    productId: 'printed-shirt',
    colourId: 'yellow',
    materialId: 'cotton',
    templateId: 'printed-43-pin-1-phan-tram',
    members: makePrintedRoster({ S: 2, M: 5, L: 3 }),
    answersExtra: { has_text: 'yes', text_content: 'PIN 1%', back_print: 'plain' },
    daysAgo: 4,
    hour: 15,
    depositMode: 'FAILED_MOMO',
    contactName: 'Vũ Quỳnh Như',
    phone: '0984129300',
    address: '84 Pasteur, Quận 1, TP. Hồ Chí Minh',
  });

  // Add 2 realistic REVIEW BankWebhookReceipts & 1 IGNORED receipt for /admin/deposits
  const review1Id = `SEPAY:${++sepaySeq}`;
  const review1Amount = (pendingSepay.dep?.amount ?? 500_000) - 50_000;
  await prisma.bankWebhookReceipt.create({
    data: {
      id: review1Id,
      fingerprint: createHash('sha256').update(review1Id).digest('hex'),
      payload: {
        id: sepaySeq,
        gateway: BANK_ACCOUNT.bankGateway,
        accountNumber: BANK_ACCOUNT.accountNumber,
        transferType: 'in',
        transferAmount: review1Amount,
        content: `CHUYEN COC ${pendingSepay.dep?.paymentCode ?? 'FAXDEMO'}`,
      },
      outcome: 'REVIEW',
      reason: 'amount-mismatch',
      paymentId: pendingSepay.dep?.id ?? null,
      createdAt: vnTime(0, 12, 45),
    },
  });

  const review2Id = `SEPAY:${++sepaySeq}`;
  await prisma.bankWebhookReceipt.create({
    data: {
      id: review2Id,
      fingerprint: createHash('sha256').update(review2Id).digest('hex'),
      payload: {
        id: sepaySeq,
        gateway: BANK_ACCOUNT.bankGateway,
        accountNumber: BANK_ACCOUNT.accountNumber,
        transferType: 'in',
        transferAmount: 420_000,
        content: 'NGUYEN VAN HUNG CHUYEN TIEN COC AO BONG DA',
      },
      outcome: 'REVIEW',
      reason: 'unknown-payment-code',
      paymentId: null,
      createdAt: vnTime(1, 15, 20),
    },
  });

  const ignoredId = `SEPAY:${++sepaySeq}`;
  await prisma.bankWebhookReceipt.create({
    data: {
      id: ignoredId,
      fingerprint: createHash('sha256').update(ignoredId).digest('hex'),
      payload: {
        id: sepaySeq,
        gateway: BANK_ACCOUNT.bankGateway,
        accountNumber: BANK_ACCOUNT.accountNumber,
        transferType: 'out',
        transferAmount: 1_200_000,
        content: 'THANH TOAN TIEN MUC IN XUONG',
      },
      outcome: 'IGNORED',
      reason: 'outgoing',
      paymentId: null,
      createdAt: vnTime(3, 10, 0),
    },
  });

  // ---------------------------------------------------------------------------
  // 4 ACTIVE DESIGNER SESSIONS (2 ASSIGNED matching 2 BUSY designers + 2 WAITING)
  // ---------------------------------------------------------------------------
  // A) ASSIGNED to designer.nhi@faxtech.vn (Trần Thảo Nhi) for minhkhang.nguyen@gmail.com — healthy active chat!
  {
    const cust = U.cust1;
    const des = U.des1;
    const template = TEMPLATE_MAP.get('printed-04-mu-vao-hang')!;
    const t0 = vnTime(0, 9, 15);
    const spec = buildSpecSnapshot({
      productId: 'printed-shirt',
      colourId: 'red',
      materialId: 'cotton',
    });
    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
          has_text: 'yes',
          text_content: 'HỘI QUỶ NHỎ SÀI GÒN',
          back_print: 'printed',
          back_description: 'Dòng chữ SÀI GÒN 2026 nhỏ dưới gáy',
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.DESIGNER,
        createdAt: t0,
        updatedAt: vnTime(0, 12, 30),
      },
    });
    totalSessions++;

    const refBuf = await templateImage(template.id);
    const refFile = await uploadFile(
      cust.id,
      refBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 5),
    );
    const refVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId: refFile,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 5),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: refVer.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 10200,
        attempts: 1,
        createdAt: addMins(t0, 5),
        finishedAt: addMins(t0, 6),
      },
    });
    totalAiJobs++;

    const tQueued = addMins(t0, 15);
    const tAssigned = addMins(tQueued, 18);
    const tSample = addMins(tAssigned, 45);
    const sampleBuf = await editedVariant(template.id, 1);
    const sampleFile = await uploadFile(des.id, sampleBuf, 'image/webp', FilePurpose.CHAT, tSample);
    const sampleVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        parentVersionId: refVer.id,
        fileId: sampleFile,
        source: DesignVersionSource.DESIGNER,
        createdAt: tSample,
      },
    });

    const task = await prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        requirement:
          'Chữ tiếng Việt HỘI QUỶ NHỎ SÀI GÒN trên bản AI bị sai dấu chữ QUỶ. Nhờ designer sửa đúng dấu và chỉnh chú quỷ nhỏ đội thêm khăn quàng cổ nhé.',
        referenceVersionId: refVer.id,
        status: TaskStatus.ASSIGNED,
        designerId: des.designerProfileId!,
        createdAt: tQueued,
        queuedAt: tQueued,
        assignedAt: tAssigned,
      },
    });
    totalTasks++;

    await prisma.taskMessage.createMany({
      data: [
        {
          taskId: task.id,
          senderId: des.id,
          kind: TaskMessageKind.TEXT,
          text: 'Chào anh Khang, em đã nhận yêu cầu sửa chữ HỘI QUỶ NHỎ SÀI GÒN và vẽ thêm khăn quàng cổ cho chú quỷ nhỏ ạ.',
          createdAt: addMins(tAssigned, 5),
        },
        {
          taskId: task.id,
          senderId: cust.id,
          kind: TaskMessageKind.TEXT,
          text: 'Ok em, làm màu chữ vàng kem cho nổi trên nền áo đỏ nha.',
          createdAt: addMins(tAssigned, 12),
        },
        {
          taskId: task.id,
          senderId: des.id,
          kind: TaskMessageKind.SAMPLE,
          text: 'Em gửi mẫu 1 đã sửa chuẩn dấu tiếng Việt và thêm khăn quàng cổ. Anh xem ổn chưa ạ?',
          versionId: sampleVer.id,
          createdAt: tSample,
        },
        {
          taskId: task.id,
          senderId: cust.id,
          kind: TaskMessageKind.TEXT,
          text: 'Khăn quàng dễ thương lắm em! Chỉnh chữ SÀI GÒN to hơn xíu nữa là anh chốt liền.',
          createdAt: addMins(tSample, 20),
        },
        {
          taskId: task.id,
          senderId: des.id,
          kind: TaskMessageKind.TEXT,
          text: 'Dạ vâng anh, em đang kéo cỡ chữ lớn hơn một nhịp rồi gửi lại bản 2 trong ít phút nữa ạ!',
          createdAt: addMins(tSample, 28),
        },
      ],
    });
    totalMessages += 5;
  }

  // B) ASSIGNED to designer.vy@faxtech.vn (Ngô Khánh Vy) — SILENT > 24h -> silenceAlertAt set!
  {
    const cust = U.cust5;
    const des = U.des3;
    const template = TEMPLATE_MAP.get('football-31-blue-black')!;
    const t0 = vnTime(2, 10, 0);
    const spec = buildSpecSnapshot({ productId: 'football-shirt', materialId: 'cool-knit' });
    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
          team_name: 'TECHVINA FC',
          sample_name: 'ĐỨC MẠNH',
          sample_number: '10',
          has_logo: 'yes',
          logo_position: 'left-chest',
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.DESIGNER,
        createdAt: t0,
        updatedAt: vnTime(1, 11, 30),
      },
    });
    totalSessions++;

    const refBuf = await templateImage(template.id);
    const refFile = await uploadFile(
      cust.id,
      refBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 6),
    );
    const refVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId: refFile,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 6),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: refVer.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 11400,
        attempts: 1,
        createdAt: addMins(t0, 6),
        finishedAt: addMins(t0, 7),
      },
    });
    totalAiJobs++;

    const tQueued = addMins(t0, 15);
    const tAssigned = addMins(tQueued, 25);
    const task = await prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        requirement:
          'Chèn logo TechVina vector vào ngực trái và chỉnh dải viền trắng mảnh lại theo nhận diện công ty.',
        referenceVersionId: refVer.id,
        status: TaskStatus.ASSIGNED,
        designerId: des.designerProfileId!,
        createdAt: tQueued,
        queuedAt: tQueued,
        assignedAt: tAssigned,
        silenceAlertAt: vnTime(0, 11, 40),
      },
    });
    totalTasks++;

    await prisma.taskMessage.createMany({
      data: [
        {
          taskId: task.id,
          senderId: des.id,
          kind: TaskMessageKind.TEXT,
          text: 'Chào anh Mạnh, em đã nhận task ạ. Anh có yêu cầu màu sắc cụ thể nào cho logo không ạ?',
          createdAt: addMins(tAssigned, 10),
        },
        {
          taskId: task.id,
          senderId: cust.id,
          kind: TaskMessageKind.TEXT,
          text: 'Logo màu trắng trơn để nổi trên nền áo xanh bích em nhé. Gửi anh xem mẫu sớm nha vì thứ 6 đội cần chốt.',
          createdAt: vnTime(1, 10, 30),
        },
      ],
    });
    totalMessages += 2;
  }

  // C) WAITING task #1 — fresh (40 mins ago), ready for designer.bao@faxtech.vn to claim!
  {
    const cust = U.cust3;
    const template = TEMPLATE_MAP.get('football-05-white-red')!;
    const t0 = new Date(NOW.getTime() - 55 * MINUTE_MS);
    const spec = buildSpecSnapshot({ productId: 'football-shirt', materialId: 'mesh' });
    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
          team_name: 'FC HÒA XUÂN',
          sample_name: 'TUẤN ANH',
          sample_number: '7',
          has_logo: 'yes',
          logo_position: 'left-chest',
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.DESIGNER,
        createdAt: t0,
        updatedAt: new Date(NOW.getTime() - 40 * MINUTE_MS),
      },
    });
    totalSessions++;

    const refBuf = await templateImage(template.id);
    const refFile = await uploadFile(
      cust.id,
      refBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 5),
    );
    const refVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId: refFile,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 5),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: refVer.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 9600,
        attempts: 1,
        createdAt: addMins(t0, 5),
        finishedAt: addMins(t0, 6),
      },
    });
    totalAiJobs++;

    await prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        requirement:
          'Nhờ designer vẽ giúp huy hiệu hình con rồng đỏ cách điệu đặt ở ngực trái và đổi viền cổ tim sang đỏ đô đậm hơn.',
        referenceVersionId: refVer.id,
        status: TaskStatus.WAITING,
        createdAt: new Date(NOW.getTime() - 40 * MINUTE_MS),
        queuedAt: new Date(NOW.getTime() - 40 * MINUTE_MS),
      },
    });
    totalTasks++;
  }

  // D) WAITING task #2 — slow (> 2 working hours), noTakerNoticeAt set!
  {
    const cust = U.cust8;
    const template = TEMPLATE_MAP.get('volleyball-05-sky-geo')!;
    const t0 = vnTime(0, 8, 15);
    const spec = buildSpecSnapshot({ productId: 'volleyball-shirt', materialId: 'cool-knit' });
    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
          team_name: 'CLB BÓNG CHUYỀN Q9',
          sample_name: 'NGỌC ÁNH',
          sample_number: '8',
          has_logo: 'no',
          number_position: 'both',
          libero: 'yes',
          libero_note: 'Áo libero màu cam đậm',
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.DESIGNER,
        createdAt: t0,
        updatedAt: vnTime(0, 8, 30),
      },
    });
    totalSessions++;

    const refBuf = await templateImage(template.id);
    const refFile = await uploadFile(
      cust.id,
      refBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 5),
    );
    const refVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId: refFile,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 5),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: refVer.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 10900,
        attempts: 1,
        createdAt: addMins(t0, 5),
        finishedAt: addMins(t0, 6),
      },
    });
    totalAiJobs++;

    await prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        requirement:
          'Chỉnh họa tiết hình học ngực áo bớt rối để số áo mặt trước nhìn thật rõ từ xa, đồng thời phối thử 1 bản màu áo Libero cam đậm.',
        referenceVersionId: refVer.id,
        status: TaskStatus.WAITING,
        createdAt: vnTime(0, 8, 30),
        queuedAt: vnTime(0, 8, 30),
        noTakerNoticeAt: vnTime(0, 10, 40),
      },
    });
    totalTasks++;
  }

  // ---------------------------------------------------------------------------
  // 5 VIEWS SESSIONS (in-progress view approval / roster step)
  // ---------------------------------------------------------------------------
  const viewSessionDefs = [
    {
      customerKey: 'cust1',
      productId: 'volleyball-shirt' as const,
      materialId: 'cool-knit',
      templateId: 'volleyball-01-teal-cream',
      daysAgo: 0,
      hour: 12,
      backStatus: ProductViewStatus.READY,
      closeStatus: ProductViewStatus.READY,
      extra: {
        team_name: 'CLB BÌNH THẠNH',
        sample_name: 'MINH KHANG',
        sample_number: '11',
        has_logo: 'no',
        number_position: 'both',
        libero: 'no',
      },
    },
    {
      customerKey: 'cust2',
      productId: 'printed-shirt' as const,
      colourId: 'white',
      materialId: 'cotton',
      templateId: 'printed-20-ngu-5-phut',
      daysAgo: 1,
      hour: 11,
      backStatus: ProductViewStatus.APPROVED,
      closeStatus: ProductViewStatus.READY,
      extra: { has_text: 'yes', text_content: '5 PHÚT NỮA', back_print: 'plain' },
    },
    {
      customerKey: 'cust7',
      productId: 'football-shirt' as const,
      materialId: 'mesh',
      templateId: 'football-10-teal-orange',
      daysAgo: 2,
      hour: 16,
      backStatus: ProductViewStatus.APPROVED,
      closeStatus: ProductViewStatus.APPROVED,
      extra: {
        team_name: 'FC KHOA ĐIỆN',
        sample_name: 'HOÀNG LONG',
        sample_number: '6',
        has_logo: 'yes',
        logo_position: 'left-chest',
      },
    },
    {
      customerKey: 'cust6',
      productId: 'printed-shirt' as const,
      colourId: 'black',
      materialId: 'cvc',
      templateId: 'printed-28-stay-rare',
      daysAgo: 5,
      hour: 14,
      backStatus: ProductViewStatus.READY,
      closeStatus: ProductViewStatus.APPROVED,
      extra: { has_text: 'yes', text_content: 'STAY RARE', back_print: 'plain' },
    },
    {
      customerKey: 'cust9',
      productId: 'printed-shirt' as const,
      colourId: 'white',
      materialId: 'cotton',
      templateId: 'printed-40-tokyo-walk',
      daysAgo: 7,
      hour: 13,
      backStatus: ProductViewStatus.READY,
      closeStatus: ProductViewStatus.READY,
      extra: { has_text: 'yes', text_content: 'SAIGON WALK', back_print: 'plain' },
    },
  ];

  for (const vs of viewSessionDefs) {
    const cust = U[vs.customerKey];
    const template = TEMPLATE_MAP.get(vs.templateId)!;
    const product = PRODUCT_MAP.get(vs.productId)!;
    const t0 = vnTime(vs.daysAgo, vs.hour, 15);
    const spec = buildSpecSnapshot({
      productId: vs.productId,
      colourId: vs.colourId,
      materialId: vs.materialId,
    });
    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
          ...vs.extra,
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.VIEWS,
        createdAt: t0,
        updatedAt: addMins(t0, 20),
      },
    });
    totalSessions++;

    const fBuf = await templateImage(template.id);
    const fFile = await uploadFile(
      cust.id,
      fBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 4),
    );
    const fVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId: fFile,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 4),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: fVer.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 9100,
        attempts: 1,
        createdAt: addMins(t0, 4),
        finishedAt: addMins(t0, 5),
      },
    });
    totalAiJobs++;

    const bAsset = await backImage(product.shirtType);
    const bFile = await uploadFile(
      cust.id,
      bAsset.buf,
      bAsset.mime,
      FilePurpose.AI_IMAGE,
      addMins(t0, 10),
    );
    const bVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        parentVersionId: fVer.id,
        fileId: bFile,
        source: DesignVersionSource.AI,
        prompt: 'Back view',
        createdAt: addMins(t0, 10),
      },
    });

    const cBuf = await closeupFromTemplate(template.id);
    const cFile = await uploadFile(
      cust.id,
      cBuf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 12),
    );
    const cVer = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        parentVersionId: fVer.id,
        fileId: cFile,
        source: DesignVersionSource.AI,
        prompt: 'Close-up view',
        createdAt: addMins(t0, 12),
      },
    });

    await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.FRONT,
        position: 0,
        versionId: fVer.id,
        status: ProductViewStatus.APPROVED,
        createdAt: addMins(t0, 8),
        updatedAt: addMins(t0, 8),
      },
    });
    const bv = await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.BACK,
        position: 0,
        versionId: bVer.id,
        status: vs.backStatus,
        createdAt: addMins(t0, 10),
        updatedAt: addMins(t0, 16),
      },
    });
    const cv = await prisma.productView.create({
      data: {
        sessionId: session.id,
        type: ProductViewType.CLOSE_UP,
        position: 0,
        versionId: cVer.id,
        status: vs.closeStatus,
        createdAt: addMins(t0, 12),
        updatedAt: addMins(t0, 16),
      },
    });

    for (const [view, ver] of [
      [bv, bVer],
      [cv, cVer],
    ] as const) {
      await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          kind: AiJobKind.VIEW,
          status: AiJobStatus.DONE,
          prompt: ver.prompt!,
          parentVersionId: fVer.id,
          viewId: view.id,
          versionId: ver.id,
          model: 'gemini-3.1-flash-lite-image',
          costUsd: new Prisma.Decimal('0.0390'),
          durationMs: 8500,
          attempts: 1,
          createdAt: ver.createdAt,
          finishedAt: addMins(ver.createdAt, 1),
        },
      });
      totalAiJobs++;
    }
  }

  // ---------------------------------------------------------------------------
  // 5 ANSWERED SESSIONS (including 1 CLOSED task, 1 CANCELLED task, 1 admin-cancelled task, + failed AI jobs)
  // ---------------------------------------------------------------------------
  const answeredDefs = [
    {
      customerKey: 'cust4',
      productId: 'printed-shirt' as const,
      colourId: 'white',
      materialId: 'cotton',
      templateId: 'printed-36-neko-toast',
      daysAgo: 20,
      hour: 15,
      taskOutcome: 'CLOSED' as const,
      designerKey: 'des4',
      taskReq: 'Muốn thay ly nước thành ly trà sữa trân châu và thêm tên nhóm 4 đứa bên dưới.',
      closeReason: 'Khách không phản hồi sau 3 ngày gửi mẫu dựng lần 1 và đã nhắn nhắc 2 lần.',
    },
    {
      customerKey: 'cust7',
      productId: 'football-shirt' as const,
      materialId: 'cool-knit',
      templateId: 'football-08-orange-blue',
      daysAgo: 16,
      hour: 18,
      taskOutcome: 'CUSTOMER_CANCELLED' as const,
      taskReq: 'Sửa lại sọc vai màu xanh dương nhạt hơn.',
    },
    {
      customerKey: 'cust6',
      productId: 'printed-shirt' as const,
      colourId: 'black',
      materialId: 'cotton',
      templateId: 'printed-27-silent-cyber',
      daysAgo: 11,
      hour: 14,
      taskOutcome: 'ADMIN_CANCELLED' as const,
      taskReq: 'Vẽ lại nhân vật theo ảnh chụp cá nhân mình gửi ngoài.',
      cancelReason: 'Khách liên hệ hotline xin hủy yêu cầu để đổi sang mẫu áo nhóm khác.',
    },
    {
      customerKey: 'cust3',
      productId: 'printed-shirt' as const,
      colourId: 'navy',
      materialId: 'cvc',
      templateId: 'printed-22-check-var',
      daysAgo: 6,
      hour: 20,
      taskOutcome: 'NONE' as const,
      failedEdit: true,
    },
    {
      customerKey: 'cust8',
      productId: 'volleyball-shirt' as const,
      materialId: 'mesh',
      templateId: 'volleyball-03-cream-orange',
      daysAgo: 3,
      hour: 19,
      taskOutcome: 'NONE' as const,
      failedEdit: true,
    },
  ];

  for (const ad of answeredDefs) {
    const cust = U[ad.customerKey];
    const template = TEMPLATE_MAP.get(ad.templateId)!;
    const t0 = vnTime(ad.daysAgo, ad.hour, 20);
    const spec = buildSpecSnapshot({
      productId: ad.productId,
      colourId: ad.colourId,
      materialId: ad.materialId,
    });
    const session = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.ANSWERED,
        createdAt: t0,
        updatedAt: addHours(t0, 2),
      },
    });
    totalSessions++;

    const buf = await templateImage(template.id);
    const fileId = await uploadFile(
      cust.id,
      buf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 4),
    );
    const ver = await prisma.designVersion.create({
      data: {
        sessionId: session.id,
        fileId,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 4),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: session.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: ver.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 10300,
        attempts: 1,
        createdAt: addMins(t0, 4),
        finishedAt: addMins(t0, 5),
      },
    });
    totalAiJobs++;

    if (ad.failedEdit) {
      await prisma.aiJob.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          kind: AiJobKind.EDIT,
          status: AiJobStatus.FAILED,
          prompt: 'Edit shirt illustration with requested changes',
          editRequest: 'Thêm hiệu ứng ánh sáng neon mạnh hơn',
          parentVersionId: ver.id,
          model: 'gemini-3.1-flash-lite-image',
          error: 'Image provider returned temporary 503 overloaded',
          costUsd: new Prisma.Decimal('0.0000'),
          durationMs: 12400,
          attempts: 2,
          createdAt: addMins(t0, 12),
          finishedAt: addMins(t0, 13),
        },
      });
      totalAiJobs++;
    }

    if (ad.taskOutcome === 'CLOSED' && ad.designerKey) {
      const des = U[ad.designerKey];
      const tQ = addMins(t0, 20);
      const tA = addMins(tQ, 25);
      const tS = addHours(tA, 2);
      const tClose = addHours(tS, 72);
      const sBuf = await editedVariant(template.id, 1);
      const sFile = await uploadFile(des.id, sBuf, 'image/webp', FilePurpose.CHAT, tS);
      const sVer = await prisma.designVersion.create({
        data: {
          sessionId: session.id,
          parentVersionId: ver.id,
          fileId: sFile,
          source: DesignVersionSource.DESIGNER,
          createdAt: tS,
        },
      });
      const task = await prisma.task.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          requirement: ad.taskReq!,
          referenceVersionId: ver.id,
          status: TaskStatus.CLOSED,
          designerId: des.designerProfileId!,
          createdAt: tQ,
          queuedAt: tQ,
          assignedAt: tA,
          closedAt: tClose,
          closeReason: ad.closeReason,
        },
      });
      totalTasks++;
      await prisma.taskMessage.createMany({
        data: [
          {
            taskId: task.id,
            senderId: des.id,
            kind: TaskMessageKind.SAMPLE,
            text: 'Chào Thảo, mình gửi bản đổi sang ly trà sữa để bạn xem thử nhé.',
            versionId: sVer.id,
            createdAt: tS,
          },
          {
            taskId: task.id,
            senderId: des.id,
            kind: TaskMessageKind.TEXT,
            text: 'Bạn ơi mình nhắn nhắc nhẹ, bạn xem mẫu ổn chưa để mình xuất file hoàn thiện nhé.',
            createdAt: addHours(tS, 30),
          },
        ],
      });
      totalMessages += 2;
    } else if (ad.taskOutcome === 'CUSTOMER_CANCELLED') {
      const tQ = addMins(t0, 15);
      await prisma.task.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          requirement: ad.taskReq!,
          referenceVersionId: ver.id,
          status: TaskStatus.CANCELLED,
          createdAt: tQ,
          queuedAt: tQ,
          cancelledAt: addMins(tQ, 35),
        },
      });
      totalTasks++;
    } else if (ad.taskOutcome === 'ADMIN_CANCELLED') {
      const tQ = addMins(t0, 15);
      const tCancel = addHours(tQ, 1.5);
      const task = await prisma.task.create({
        data: {
          sessionId: session.id,
          customerId: cust.id,
          requirement: ad.taskReq!,
          referenceVersionId: ver.id,
          status: TaskStatus.CANCELLED,
          createdAt: tQ,
          queuedAt: tQ,
          cancelledAt: tCancel,
          cancelReason: ad.cancelReason,
        },
      });
      totalTasks++;
      auditLogs.push({
        actorId: U.admin2.id,
        action: 'TASK_CANCELLED',
        entityId: task.id,
        data: { reason: ad.cancelReason, designerId: null },
        createdAt: tCancel,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 4 ANSWERING DRAFTS (including 1 for minhkhang.nguyen@gmail.com + 1 hidden/soft-deleted)
  // ---------------------------------------------------------------------------
  const draftDefs = [
    {
      customerKey: 'cust1',
      productId: 'printed-shirt' as const,
      colourId: 'navy',
      materialId: 'cotton',
      answers: { template: 'printed-45-koi-yujin', has_text: 'yes', text_content: 'KHANG TEAM' },
      daysAgo: 0,
      hour: 13,
      hidden: false,
    },
    {
      customerKey: 'cust2',
      productId: 'printed-shirt' as const,
      colourId: 'white',
      materialId: 'cvc',
      answers: { template: 'printed-19-ngong-ngu-da' },
      daysAgo: 2,
      hour: 21,
      hidden: false,
    },
    {
      customerKey: 'cust5',
      productId: 'football-shirt' as const,
      materialId: 'cool-knit',
      answers: { template: 'football-11-white-navy', team_name: 'TECHVINA B' },
      daysAgo: 5,
      hour: 16,
      hidden: false,
    },
    {
      customerKey: 'cust1',
      productId: 'printed-shirt' as const,
      colourId: 'yellow',
      materialId: 'cotton',
      answers: { template: 'printed-17-het-tien' },
      daysAgo: 18,
      hour: 22,
      hidden: true,
    },
  ];
  for (const dr of draftDefs) {
    const cust = U[dr.customerKey];
    const t0 = vnTime(dr.daysAgo, dr.hour, 10);
    const spec = buildSpecSnapshot({
      productId: dr.productId,
      colourId: dr.colourId,
      materialId: dr.materialId,
    });
    await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: dr.answers as Prisma.InputJsonObject,
        status: DesignSessionStatus.ANSWERING,
        createdAt: t0,
        updatedAt: addMins(t0, 10),
        hiddenAt: dr.hidden ? addHours(t0, 2) : null,
      },
    });
    totalSessions++;
  }

  // Fill realistic light AI usage on quiet calendar days so the 30-day admin chart has zero unnatural holes
  const quietDays = [26, 24, 22, 18, 14, 4];
  for (const dAgo of quietDays) {
    const cust = U.cust6;
    const template = TEMPLATE_MAP.get(
      dAgo % 2 === 0 ? 'printed-37-neko-sushi' : 'printed-42-kitsune-wave',
    )!;
    const t0 = vnTime(dAgo, 19, 30);
    const spec = buildSpecSnapshot({
      productId: 'printed-shirt',
      colourId: 'white',
      materialId: 'cotton',
    });
    const sess = await prisma.designSession.create({
      data: {
        customerId: cust.id,
        specSnapshot: spec as unknown as Prisma.InputJsonObject,
        answers: {
          template: template.id,
          ...(template.defaults as Record<string, unknown>),
        } as Prisma.InputJsonObject,
        status: DesignSessionStatus.ANSWERED,
        createdAt: t0,
        updatedAt: addMins(t0, 12),
        hiddenAt: addHours(t0, 4),
      },
    });
    totalSessions++;
    const buf = await templateImage(template.id);
    const fileId = await uploadFile(
      cust.id,
      buf,
      'image/webp',
      FilePurpose.AI_IMAGE,
      addMins(t0, 3),
    );
    const ver = await prisma.designVersion.create({
      data: {
        sessionId: sess.id,
        fileId,
        source: DesignVersionSource.AI,
        prompt: template.promptHint,
        createdAt: addMins(t0, 3),
      },
    });
    await prisma.aiJob.create({
      data: {
        sessionId: sess.id,
        customerId: cust.id,
        kind: AiJobKind.CREATE,
        status: AiJobStatus.DONE,
        prompt: template.promptHint,
        versionId: ver.id,
        model: 'gemini-3.1-flash-lite-image',
        costUsd: new Prisma.Decimal('0.0390'),
        durationMs: 8900,
        attempts: 1,
        createdAt: addMins(t0, 3),
        finishedAt: addMins(t0, 4),
      },
    });
    totalAiJobs++;
  }

  // ---------------------------------------------------------------------------
  // 5/5 Support Tickets & Audit Logs
  // ---------------------------------------------------------------------------
  console.log('5/5 Seeding support tickets and audit logs...');

  const ticketDefs = [
    {
      userKey: 'cust2',
      subject: 'Hỏi về chất liệu Cotton 100% và Cotton pha CVC cho áo lớp',
      body: 'Chào shop, lớp mình có 38 bạn hay mặc đi dã ngoại ngoài trời, nên chọn Cotton 100% hay CVC để ít nhăn và thấm mồ hôi tốt hơn ạ?',
      status: TicketStatus.RESOLVED,
      response:
        'Chào Hiền, Cotton 100% thấm hút mồ hôi rất tốt và mát khi hoạt động ngoài trời, còn CVC ít nhăn và giữ form tốt hơn khi giặt máy. Với áo lớp đi dã ngoại, shop gợi ý Cotton 100% màu trắng hoặc sáng sẽ cực kỳ thoải mái nhé!',
      adminKey: 'admin2',
      createdAt: vnTime(29, 8, 50),
      updatedAt: vnTime(29, 9, 25),
    },
    {
      userKey: 'cust4',
      subject: 'Đặt thêm 1 áo Libero khác màu có bị tính giá lẻ không?',
      body: 'Đội bóng chuyền nữ tụi mình đặt 14 bộ, trong đó có 1 áo Libero màu xanh navy khác với 13 áo trắng. Shop có gộp chung tổng số lượng để tính giá không ạ?',
      status: TicketStatus.RESOLVED,
      response:
        'Chào Thảo, áo Libero vẫn được gộp chung vào tổng số lượng đơn hàng của đội và không phụ thu thêm phí đổi màu nền đâu ạ. Thảo chỉ cần ghi chú rõ số áo và màu Libero ở bước câu hỏi nhé!',
      adminKey: 'admin1',
      createdAt: vnTime(25, 13, 10),
      updatedAt: vnTime(25, 13, 45),
    },
    {
      userKey: 'cust5',
      subject: 'Yêu cầu xuất hóa đơn / biên lai cho công ty TechVina',
      body: 'Bên mình đặt 52 áo đồng phục team building, shop hỗ trợ gửi bản PDF biên lai xác nhận thanh toán cọc và tất toán để mình làm chứng từ kế toán nhé.',
      status: TicketStatus.RESOLVED,
      response:
        'Chào anh Mạnh, FaxTech đã gửi biên lai xác nhận thanh toán kèm bảng kê chi tiết số lượng qua email ducmanh.hr@techvina.vn rồi ạ. Khi giao hàng xưởng sẽ kẹp thêm bản cứng có dấu mộc nhé!',
      adminKey: 'admin1',
      createdAt: vnTime(22, 10, 0),
      updatedAt: vnTime(22, 11, 15),
    },
    {
      userKey: 'cust1',
      subject: 'Hỏi tiến độ giao đơn áo đá bóng FC Phố Núi',
      body: 'Shop ơi cho mình hỏi đơn 16 bộ FC Phố Núi đã gửi hàng chưa ạ? Chủ nhật tuần này đội mình đá trận khai mạc rồi.',
      status: TicketStatus.RESOLVED,
      response:
        'Chào anh Khang, xưởng đã hoàn thiện và bàn giao GHTK sáng nay (mã vận đơn GHTK89210412), dự kiến chiều mai shipper sẽ giao tận sân bóng Bình Thạnh cho anh ạ!',
      adminKey: 'admin2',
      createdAt: vnTime(24, 15, 0),
      updatedAt: vnTime(24, 15, 30),
    },
    {
      userKey: 'cust3',
      subject: 'Kiểm tra giúp mã giảm giá DOIBONG5 khi đặt 28 bộ',
      body: 'Đội mình từng dùng mã DOIBONG5 ở đơn trước rồi, đợt này đặt thêm 28 bộ thì có dùng được mã BLACKFRIDAY15 không shop?',
      status: TicketStatus.RESOLVED,
      response:
        'Chào anh Tuấn Anh, mỗi tài khoản dùng tối đa 1 lần cho mỗi mã giảm giá, nên anh hoàn toàn áp dụng được mã BLACKFRIDAY15 (giảm 15% cho đơn từ 3 triệu) cho đơn mới này ạ!',
      adminKey: 'admin2',
      createdAt: vnTime(12, 14, 10),
      updatedAt: vnTime(12, 14, 35),
    },
    {
      userKey: 'cust1',
      subject: 'Xin bổ sung thêm 2 áo size L cho đơn LEGEND 7 đang in',
      body: 'Chào shop, hội mình mới có thêm 2 bạn đăng ký tham gia nên muốn hỏi đơn 24 áo LEGEND 7 đang sản xuất có kịp thêm 2 áo size L không ạ?',
      status: TicketStatus.OPEN,
      response: null,
      adminKey: null,
      createdAt: vnTime(0, 11, 30),
      updatedAt: vnTime(0, 11, 30),
    },
    {
      userKey: 'cust9',
      subject: 'Em lỡ chuyển thiếu 50.000đ tiền cọc qua VietQR',
      body: 'Shop ơi lúc nãy mình quét mã QR đặt cọc đơn FC Saigon Brew nhưng bấm nhầm thiếu 50.000đ nên hệ thống chưa thấy tạo đơn. Mình chuyển bổ sung 50k nữa được không ạ?',
      status: TicketStatus.OPEN,
      response: null,
      adminKey: null,
      createdAt: vnTime(0, 12, 55),
      updatedAt: vnTime(0, 12, 55),
    },
    {
      userKey: 'cust7',
      subject: 'Hỏi về bảng quy đổi size áo đá bóng form châu Á',
      body: 'Nhờ shop gửi giúp bảng chiều cao cân nặng cho size XL và 2XL vải thun lạnh, đội mình có 2 bạn cao 1m82 nặng 84kg không biết mặc XL hay 2XL thì vừa ạ?',
      status: TicketStatus.OPEN,
      response: null,
      adminKey: null,
      createdAt: vnTime(1, 16, 40),
      updatedAt: vnTime(1, 16, 40),
    },
  ];

  for (const tk of ticketDefs) {
    const created = await prisma.ticket.create({
      data: {
        userId: U[tk.userKey].id,
        subject: tk.subject,
        body: tk.body,
        status: tk.status,
        response: tk.response,
        createdAt: tk.createdAt,
        updatedAt: tk.updatedAt,
      },
    });
    if (tk.status === TicketStatus.RESOLVED && tk.adminKey) {
      auditLogs.push({
        actorId: U[tk.adminKey].id,
        action: 'TICKET_ANSWERED',
        entityId: created.id,
        data: { status: tk.status, response: tk.response },
        createdAt: tk.updatedAt,
      });
    }
  }

  // As in the receipts migration: a message that got an answer was seen.
  await prisma.$executeRaw`
    UPDATE "TaskMessage" AS m
    SET "receivedAt" = answer."at", "seenAt" = answer."at"
    FROM (
      SELECT q."id", MIN(a."createdAt") AS "at"
      FROM "TaskMessage" q
      JOIN "TaskMessage" a
        ON a."taskId" = q."taskId" AND a."senderId" <> q."senderId" AND a."createdAt" > q."createdAt"
      GROUP BY q."id"
    ) AS answer
    WHERE m."id" = answer."id"`;

  for (const log of auditLogs) {
    await prisma.auditLog.create({
      data: {
        actorId: log.actorId,
        action: log.action,
        entityId: log.entityId,
        data: log.data as Prisma.InputJsonObject,
        createdAt: log.createdAt,
      },
    });
  }

  console.log('\n✅ Realistic 1-month seed completed!');
  console.log({
    users: Object.keys(U).length,
    products: PRODUCTS.length,
    templates: TEMPLATES.length,
    discountCodes: discountDefs.length,
    designSessions: totalSessions,
    aiJobs: totalAiJobs,
    tasks: totalTasks,
    taskMessages: totalMessages,
    orders: totalOrders,
    tickets: ticketDefs.length,
    auditLogs: auditLogs.length,
  });
}

try {
  await main();
} finally {
  await prisma.$disconnect();
  s3.destroy();
}
