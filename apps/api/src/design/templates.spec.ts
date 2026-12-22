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
import { KIT_COLOURS, KIT_GROUPS, PRINTED_COLOURS } from '@shirt-design/shared';
import { blankImagePath, bundledBackPath, bundledImagePath } from './templates.js';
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
const WITH_IMAGE = 'trend-01-mai-tinh';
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
    await prisma.lockedProduct.deleteMany({ where: { session: mine } });
    await prisma.productView.deleteMany({ where: { session: mine } });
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
    expect(all.find((t) => t.id === 'trend-01-mai-tinh')).toMatchObject({
      detail: 'Hài hước · Mèo lười',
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

  it('gives every seeded team kit a colour and a group from the shared lists', () => {
    const kits = TEMPLATES.filter((t) => t.shirtType !== 'PRINTED');
    expect(kits.length).toBeGreaterThan(0);
    for (const kit of kits) {
      expect(KIT_COLOURS).toContain(kit.colour);
      expect(KIT_GROUPS).toContain(kit.kitGroup);
    }
  });

  it('ships both pictures of every seeded kit', () => {
    for (const kit of TEMPLATES.filter((t) => t.shirtType !== 'PRINTED')) {
      expect(existsSync(bundledImagePath(kit.id)!)).toBe(true);
      expect(existsSync(bundledBackPath(kit.id)!)).toBe(true);
    }
  });

  it('ships 42 prints, each with its picture and on a shirt that has a blank picture', () => {
    const prints = TEMPLATES.filter((t) => t.shirtType === 'PRINTED');
    expect(prints).toHaveLength(42);
    for (const print of prints) {
      expect(existsSync(bundledImagePath(print.id)!)).toBe(true);
      expect(PRINTED_COLOURS.map((colour) => colour.id)).toContain(print.colour);
    }
    for (const { id } of PRINTED_COLOURS) expect(existsSync(blankImagePath(id)!)).toBe(true);
    expect(blankImagePath('../secret')).toBeNull();
  });

  it('has no back picture for a printed shirt', async () => {
    await request(server()).get(`/design/templates/${WITH_IMAGE}/back-image`).expect(404);
  });

  it('starts a session with the template answers filled in', async () => {
    const res = await startSession({ ...printed, templateId: 'trend-02-deadline-di' }).expect(201);
    const template = await prisma.designTemplate.findUniqueOrThrow({
      where: { id: 'trend-02-deadline-di' },
    });
    expect(res.body.answers).toEqual({
      template: 'trend-02-deadline-di',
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

  /** A printed shirt as the studio starts it: a draft, its answers, sent. */
  async function studioPrint(start: object, answers: object) {
    const auth = ['Authorization', `Bearer ${token}`] as const;
    const draft = (
      await request(server())
        .post('/design/kits')
        .set(...auth)
        .send({ productId: 'printed-shirt', ...start })
        .expect(201)
    ).body;
    const base = `/design/sessions/${draft.id}`;
    await request(server())
      .put(`${base}/answers`)
      .set(...auth)
      .send({ answers })
      .expect(200);
    await request(server())
      .post(`${base}/answers/submit`)
      .set(...auth)
      .expect(200);
    await request(server())
      .post(`${base}/images`)
      .set(...auth)
      .expect(201);
    for (let i = 0; i < 300; i++) {
      const active = await prisma.aiJob.count({
        where: { sessionId: draft.id, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      if (!active) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const jobs = await prisma.aiJob.findMany({ where: { sessionId: draft.id } });
    const views = await prisma.productView.findMany({ where: { sessionId: draft.id } });
    return { draft, base, auth, jobs, views };
  }

  it('makes a template again on a shirt of the chosen colour, once more on request, and never edits it', async () => {
    const { draft, base, auth, jobs, views } = await studioPrint(
      { colourId: 'white', templateId: WITH_IMAGE },
      { template: WITH_IMAGE },
    );
    const referenceFileIds = [`template:${WITH_IMAGE}`, 'blank:white'];
    expect(draft.specSnapshot.colour).toMatchObject({ id: 'white', name: 'Trắng' });
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ kind: 'CREATE', status: 'DONE', referenceFileIds });
    expect(views).toHaveLength(0);
    const sent = provider.requests.find((r) => r.prompt === jobs[0].prompt)!;
    expect(sent.images).toHaveLength(2);

    const workspace = await request(server())
      .get(`${base}/workspace`)
      .set(...auth)
      .expect(200);
    expect(workspace.body.galleryPrint).toBe(true);
    const refused = await request(server())
      .post(`${base}/edits`)
      .set(...auth)
      .send({ versionId: jobs[0].versionId, request: 'Đổi con mèo thành con chó' })
      .expect(409);
    expect(refused.body.code).toBe('gallery-print');

    const again = await request(server())
      .post(`${base}/images`)
      .set(...auth)
      .expect(201);
    expect(again.body).toMatchObject({
      kind: 'EDIT',
      editRequest: 'Tạo lại ảnh',
      referenceFileIds,
    });
    for (let i = 0; i < 300; i++) {
      const job = await prisma.aiJob.findUniqueOrThrow({ where: { id: again.body.id } });
      if (job.status === 'DONE') break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(await prisma.designVersion.count({ where: { sessionId: draft.id } })).toBe(2);
  });

  it('starts a template on the shirt of its picture when no colour is picked', async () => {
    const draft = await request(server())
      .post('/design/kits')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: 'printed-shirt', templateId: WITH_IMAGE })
      .expect(201);
    expect(draft.body.specSnapshot.colour).toMatchObject({ id: 'black', name: 'Đen' });
  });

  it('keeps a print in its own colour as the front, makes only the close-up, and locks with those two', async () => {
    const { base, auth, jobs, views } = await studioPrint(
      { colourId: 'black', templateId: WITH_IMAGE },
      { template: WITH_IMAGE },
    );
    expect(jobs.map((job) => [job.kind, job.status])).toEqual([['VIEW', 'DONE']]);
    expect(views.map((view) => [view.type, view.status]).sort()).toEqual([
      ['CLOSE_UP', 'READY'],
      ['FRONT', 'APPROVED'],
    ]);
    const lock = () =>
      request(server())
        .post(`${base}/lock`)
        .set(...auth);
    const closeUp = views.find((view) => view.type === 'CLOSE_UP')!;
    await prisma.designSession.updateMany({
      where: { views: { some: { id: closeUp.id } } },
      data: { status: 'VIEWS' },
    });
    await request(server())
      .post(`${base}/views/${closeUp.id}/approve`)
      .set(...auth)
      .expect(200);
    // The size list still comes first; saving it needs the two approved pictures only.
    await request(server())
      .put(`${base}/roster`)
      .set(...auth)
      .send({ members: [{ size: 'M' }] })
      .expect(200);
    const locked = (await lock().expect(201)).body;
    await prisma.lockedProduct.delete({ where: { id: locked.id } });
  });

  it('prints the customer’s own design on the blank shirt of the chosen colour', async () => {
    const { draft, jobs } = await studioPrint(
      { colourId: 'washed-grey' },
      { template: 'none', main_image: 'Con thuyền giấy' },
    );
    expect(draft.specSnapshot.colour.id).toBe('washed-grey');
    expect(jobs[0]).toMatchObject({ status: 'DONE', referenceFileIds: ['blank:washed-grey'] });
    const sent = provider.requests.find((r) => r.prompt.includes('Con thuyền giấy'))!;
    expect(sent.images[0].data.length).toBeGreaterThan(1000);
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
        defaults: TEMPLATES.find((t) => t.id === 'trend-02-deadline-di')!.defaults,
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
    await save({ template: 'custom-01-sun-group' }).expect(400);
    await save({ template: 'no-such-template' }).expect(400);
    await save({ template: 'trend-02-deadline-di' }).expect(200);
  });
});
