import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { FakeImageProvider } from '../ai/fake-image.provider.js';
import { ImageProvider, ImageRequest } from '../ai/image-provider.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { templateImagePath } from './templates.js';
import { TEMPLATES } from './templates.data.js';

/** Remembers what the worker sent, then answers like the fake provider. */
class RecordingProvider extends ImageProvider {
  readonly requests: ImageRequest[] = [];
  private readonly fake = new FakeImageProvider();

  generate(request: ImageRequest) {
    this.requests.push(request);
    return this.fake.generate(request);
  }
}

// A tiny real PNG, written only when the owner has not added this template's image yet.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const WITH_IMAGE = 'printed-01-capybara-chill';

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
  const printed = { productId: 'printed-shirt', colourId: 'white', materialId: 'cotton', size: 'M', quantity: 2 };

  beforeAll(async () => {
    const path = templateImagePath(WITH_IMAGE);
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
    const mine = { customerId };
    await prisma.aiJob.deleteMany({ where: mine });
    await prisma.designVersion.deleteMany({ where: { session: mine } });
    await prisma.designSession.deleteMany({ where: mine });
    await prisma.fileObject.deleteMany({ where: { ownerId: customerId } });
    await prisma.session.deleteMany({ where: { userId: customerId } });
    await prisma.user.delete({ where: { id: customerId } });
    if (wroteImage) await rm(templateImagePath(WITH_IMAGE));
    await app.close();
  });

  it('lists the gallery to visitors, filtered, without the prompt wording', async () => {
    const all = (await request(server()).get('/design/templates').expect(200)).body;
    expect(all).toHaveLength(TEMPLATES.length);
    expect(all[0]).not.toHaveProperty('promptHint');

    const teams = (await request(server()).get('/design/templates?shirtType=FOOTBALL&occasion=team').expect(200))
      .body as { id: string; shirtType: string; image: string | null }[];
    const expectedFootballIds = TEMPLATES
      .filter(t => t.shirtType === 'FOOTBALL' && t.occasions.includes('team'))
      .map(t => t.id);
    expect(teams).toHaveLength(expectedFootballIds.length);
    expect(teams.map(t => t.id)).toEqual(expectedFootballIds);
    expect(teams.every(t => t.shirtType === 'FOOTBALL' && t.image === `/design/templates/${t.id}/image`)).toBe(true);

    await request(server()).get('/design/templates?shirtType=HAT').expect(400);
  });

  it('serves a template image when it exists, to another origin, and 404 otherwise', async () => {
    const card = (await request(server()).get('/design/templates?shirtType=PRINTED').expect(200)).body.find(
      (t: { id: string }) => t.id === WITH_IMAGE,
    );
    expect(card.image).toBe(`/design/templates/${WITH_IMAGE}/image`);
    const res = await request(server()).get(card.image).expect(200);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');

    await request(server()).get('/design/templates/no-such-template/image').expect(404);
    await request(server()).get('/design/templates/..%2F..%2Fpackage.json/image').expect(404);
  });

  it('starts a session with the template answers filled in', async () => {
    const res = await startSession({ ...printed, templateId: 'printed-26-cheems-bonk' }).expect(201);
    const template = TEMPLATES.find((t) => t.id === 'printed-26-cheems-bonk')!;
    expect(res.body.answers).toEqual({ template: 'printed-26-cheems-bonk', ...template.defaults });

    const plain = await startSession(printed).expect(201);
    expect(plain.body.answers).toEqual({});
  });

  it('refuses an unknown template or one for another shirt type', async () => {
    expect((await startSession({ ...printed, templateId: 'nope' }).expect(400)).body.code).toBe('unknown-template');
    expect((await startSession({ ...printed, productId: 'football-shirt', colourId: 'red', materialId: 'mesh', templateId: WITH_IMAGE }).expect(400)).body.code).toBe(
      'template-mismatch',
    );
  });

  it('sends the template picture first when making the first image', async () => {
    const session = (await startSession({ ...printed, templateId: WITH_IMAGE }).expect(201)).body;
    const auth = ['Authorization', `Bearer ${token}`] as const;
    await request(server()).post(`/design/sessions/${session.id}/answers/submit`).set(...auth).expect(200);
    const job = (await request(server()).post(`/design/sessions/${session.id}/images`).set(...auth).expect(201))
      .body;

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
});
