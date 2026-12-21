import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ImageProvider, ImageRequest } from '../ai/image-provider.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StubImageProvider } from '../testing/image-stub.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { KIT_COLOURS, KIT_CUTS, KIT_GROUPS, KIT_SLEEVES } from '@shirt-design/shared';
import { bundledBackPath, bundledImagePath } from './templates.js';
import { TEMPLATES } from './templates.data.js';

/** Remembers what the worker sent, then answers with a test picture. */
class RecordingProvider extends ImageProvider {
  readonly requests: ImageRequest[] = [];
  private readonly stub = new StubImageProvider();

  generate(request: ImageRequest) {
    this.requests.push(request);
    return this.stub.generate(request);
  }
}

// A tiny real PNG, written only when the owner has not added this template's image yet.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const WITH_IMAGE = 'printed-01-capybara-chill';
/** Templates this test adds; it removes them at the end. */
const TEST_PREFIX = 'test-template-';

describe('design templates', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;
  let customerId: string;
  let wroteImage = false;
  const provider = new RecordingProvider();

  const server = () => app.getHttpServer();
  const startSession = (body: object) =>
    request(server()).post('/design/sessions').set('Authorization', `Bearer ${token}`).send(body);
  const printed = {
    productId: 'printed-shirt',
    colourId: 'white',
    materialId: 'cotton',
    size: 'M',
    quantity: 2,
  };

  beforeAll(async () => {
    const path = bundledImagePath(WITH_IMAGE)!;
    if (!existsSync(path)) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, PNG);
      wroteImage = true;
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ImageProvider)
      .useValue(provider)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const email = `${crypto.randomUUID()}@templates.test`;
    const user = await prisma.user.create({
      data: { email, name: 'Khách Bộ Sưu Tập', role: Role.CUSTOMER, passwordHash: NO_PASSWORD },
    });
    customerId = user.id;
    token = (await loginAs(app, email)).token;
  });

  afterAll(async () => {
    await prisma.designTemplate.deleteMany({ where: { id: { startsWith: TEST_PREFIX } } });
    const mine = { customerId };
    await prisma.aiJob.deleteMany({ where: mine });
    await prisma.designVersion.deleteMany({ where: { session: mine } });
    await prisma.designSession.deleteMany({ where: mine });
    await prisma.fileObject.deleteMany({ where: { ownerId: customerId } });
    await prisma.session.deleteMany({ where: { userId: customerId } });
    await prisma.user.delete({ where: { id: customerId } });
    if (wroteImage) await rm(bundledImagePath(WITH_IMAGE)!);
    await app.close();
  });

  it('lists the gallery to visitors from the table, filtered, without the prompt wording', async () => {
    const all = (await request(server()).get('/design/templates').expect(200)).body as {
      id: string;
    }[];
    // Exactly the shown rows: a manager (or the demo seed) may have hidden some seeded templates.
    const shown = await prisma.designTemplate.findMany({
      where: { active: true },
      select: { id: true },
    });
    expect(all.map((t) => t.id).sort()).toEqual(shown.map((t) => t.id).sort());
    expect(all[0]).not.toHaveProperty('promptHint');
    // The seeded card lines came over from the web's old list.
    expect(all.find((t) => t.id === 'printed-01-capybara-chill')).toMatchObject({
      detail: 'Meme hài · Minh họa giữa ngực',
    });

    const teams = (
      await request(server()).get('/design/templates?shirtType=FOOTBALL&occasion=team').expect(200)
    ).body as { id: string; shirtType: string; image: string | null }[];
    const expectedFootballIds = (
      await prisma.designTemplate.findMany({
        where: { active: true, shirtType: 'FOOTBALL', occasions: { has: 'team' } },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      })
    ).map((t) => t.id);
    expect(teams.map((t) => t.id)).toEqual(expectedFootballIds);
    expect(
      teams.every(
        (t) => t.shirtType === 'FOOTBALL' && t.image === `/design/templates/${t.id}/image`,
      ),
    ).toBe(true);

    await request(server()).get('/design/templates?shirtType=HAT').expect(400);
  });

  it('serves a template image when it exists, to another origin, and 404 otherwise', async () => {
    const card = (
      await request(server()).get('/design/templates?shirtType=PRINTED').expect(200)
    ).body.find((t: { id: string }) => t.id === WITH_IMAGE);
    expect(card.image).toBe(`/design/templates/${WITH_IMAGE}/image`);
    const res = await request(server()).get(card.image).expect(200);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');

    await request(server()).get('/design/templates/no-such-template/image').expect(404);
    await request(server()).get('/design/templates/..%2F..%2Fpackage.json/image').expect(404);
  });

  it('tags every seeded team kit with a colour, a cut and a sleeve from the shared lists', () => {
    const kits = TEMPLATES.filter((t) => t.shirtType !== 'PRINTED');
    expect(kits.length).toBeGreaterThan(0);
    for (const kit of kits) {
      expect(KIT_COLOURS).toContain(kit.colour);
      // Kits with a sample name and number are filtered by group instead.
      if (kit.kitGroup) expect(KIT_GROUPS).toContain(kit.kitGroup);
      else {
        expect(KIT_CUTS).toContain(kit.cut);
        expect(KIT_SLEEVES).toContain(kit.sleeve);
      }
    }
  });

  it('ships both pictures of every seeded kit that has a live preview or a group', () => {
    for (const kit of TEMPLATES.filter((t) => t.ink || t.kitGroup)) {
      expect(existsSync(bundledImagePath(kit.id)!)).toBe(true);
      expect(existsSync(bundledBackPath(kit.id)!)).toBe(true);
    }
  });

  it('has no back picture for a kit without one', async () => {
    const card = (
      await request(server()).get('/design/templates?shirtType=FOOTBALL').expect(200)
    ).body.find((t: { id: string }) => t.id === 'football-01-yellow-blue');
    if (card) expect(card.backImage).toBeNull();
    await request(server()).get('/design/templates/football-01-yellow-blue/back-image').expect(404);
  });

  it('starts a session with the template answers filled in', async () => {
    const res = await startSession({ ...printed, templateId: 'printed-26-cheems-bonk' }).expect(
      201,
    );
    const template = await prisma.designTemplate.findUniqueOrThrow({
      where: { id: 'printed-26-cheems-bonk' },
    });
    expect(res.body.answers).toEqual({
      template: 'printed-26-cheems-bonk',
      ...(template.defaults as object),
    });

    const plain = await startSession(printed).expect(201);
    expect(plain.body.answers).toEqual({});
  });

  it('refuses an unknown template or one for another shirt type', async () => {
    expect((await startSession({ ...printed, templateId: 'nope' }).expect(400)).body.code).toBe(
      'unknown-template',
    );
    expect(
      (
        await startSession({
          ...printed,
          productId: 'football-shirt',
          colourId: 'red',
          materialId: 'mesh',
          templateId: WITH_IMAGE,
        }).expect(400)
      ).body.code,
    ).toBe('template-mismatch');
  });

  it('sends the template picture first when making the first image', async () => {
    const session = (await startSession({ ...printed, templateId: WITH_IMAGE }).expect(201)).body;
    const auth = ['Authorization', `Bearer ${token}`] as const;
    await request(server())
      .post(`/design/sessions/${session.id}/answers/submit`)
      .set(...auth)
      .expect(200);
    const job = (
      await request(server())
        .post(`/design/sessions/${session.id}/images`)
        .set(...auth)
        .expect(201)
    ).body;

    let done = null;
    for (let i = 0; i < 300 && !done; i++) {
      const found = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
      if (found.status === 'DONE' || found.status === 'FAILED') done = found;
      else await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(done).toMatchObject({ status: 'DONE', referenceFileIds: [`template:${WITH_IMAGE}`] });

    const sent = provider.requests.find((r) => r.prompt.includes('capybara'))!;
    expect(sent.prompt).toContain('Start from the design in the first attached image');
    expect(sent.images[0]).toEqual({ mimeType: 'image/webp', data: expect.any(Buffer) });
  });

  it('hides a template from the gallery and new drafts, while a draft made from it keeps working', async () => {
    const id = `${TEST_PREFIX}${crypto.randomUUID()}`;
    await prisma.designTemplate.create({
      data: {
        id,
        shirtType: 'PRINTED',
        name: 'Mẫu thử ẩn',
        occasions: ['friends'],
        style: 'bold',
        // A real template's answers, so the draft is complete.
        defaults: TEMPLATES.find((t) => t.id === 'printed-26-cheems-bonk')!.defaults,
        promptHint: 'A test lighthouse made of folded paper.',
        sortOrder: -1,
      },
    });
    const gallery = async () =>
      (
        (await request(server()).get('/design/templates?shirtType=PRINTED').expect(200)).body as {
          id: string;
        }[]
      ).map((t) => t.id);
    expect((await gallery())[0]).toBe(id);
    const draft = (await startSession({ ...printed, templateId: id }).expect(201)).body;

    await prisma.designTemplate.update({ where: { id }, data: { active: false } });
    expect(await gallery()).not.toContain(id);
    expect((await startSession({ ...printed, templateId: id }).expect(400)).body.code).toBe(
      'unknown-template',
    );

    const auth = ['Authorization', `Bearer ${token}`] as const;
    const save = (sessionId: string, answers: object) =>
      request(server())
        .put(`/design/sessions/${sessionId}/answers`)
        .set(...auth)
        .send({ answers });
    // The draft's own template still saves; another draft cannot switch to it.
    await save(draft.id, { ...draft.answers, has_text: 'yes', text_content: 'GIỮ' }).expect(200);
    const other = (await startSession(printed).expect(201)).body;
    await save(other.id, { template: id }).expect(400);

    await request(server())
      .post(`/design/sessions/${draft.id}/answers/submit`)
      .set(...auth)
      .expect(200);
    const job = (
      await request(server())
        .post(`/design/sessions/${draft.id}/images`)
        .set(...auth)
        .expect(201)
    ).body;
    const saved = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
    expect(saved.prompt).toContain('A test lighthouse made of folded paper.');
  });

  it('refuses a template of another shirt type or one that does not exist in the answers', async () => {
    const draft = (await startSession(printed).expect(201)).body;
    const save = (answers: object) =>
      request(server())
        .put(`/design/sessions/${draft.id}/answers`)
        .set('Authorization', `Bearer ${token}`)
        .send({ answers });
    await save({ template: 'football-01-yellow-blue' }).expect(400);
    await save({ template: 'no-such-template' }).expect(400);
    await save({ template: 'printed-02-neko-ramen' }).expect(200);
  });
});
