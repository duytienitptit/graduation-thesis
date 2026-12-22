import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Role } from '../generated/prisma/enums.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { ImageProvider } from '../ai/image-provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StubImageProvider } from '../testing/image-stub.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';
import { standardZones } from '@shirt-design/shared';
import { cleanAnswers } from './answers.js';
import { QUESTION_SETS } from './question-sets.js';
import { USUAL_DEFAULTS } from './template-defaults.js';

interface AdminCard {
  id: string;
  name: string;
  detail: string;
  shirtType: string;
  active: boolean;
  sortOrder: number;
  promptHint: string;
  image: string | null;
  uploadedImage: boolean;
  defaults: Record<string, unknown>;
  backImage: string | null;
  colour: string | null;
  cut: string | null;
  sleeve: string | null;
  zones: unknown;
}

const picture = (width: number, height: number, format: 'png' | 'jpeg' = 'png') =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } } })
    .toFormat(format)
    .toBuffer();

describe('admin templates', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let files: FilesPort;
  const users: Record<'admin' | 'customer', { id: string; token: string }> = {} as never;
  const created: string[] = [];

  const server = () => app.getHttpServer();
  const as = (who: 'admin' | 'customer') =>
    ['Authorization', `Bearer ${users[who].token}`] as const;
  const form = (fields: Record<string, string>, image?: Buffer, filename = 'mau.png') => {
    const req = request(server())
      .post('/admin/templates')
      .set(...as('admin'));
    for (const [key, value] of Object.entries(fields)) req.field(key, value);
    if (image) req.attach('image', image, filename);
    return req;
  };
  const fields = {
    shirtType: 'PRINTED',
    name: 'Mẫu thử của quản lí',
    detail: 'Mèo máy · Minh họa giữa ngực',
    occasions: 'friends,class',
    style: 'cute',
    colour: 'black',
    promptHint: 'A test robot cat holding a paper lantern.',
  };
  const add = async (extra: Record<string, string> = {}) => {
    const card = (await form({ ...fields, ...extra }, await picture(2000, 1500)).expect(201))
      .body as AdminCard;
    created.push(card.id);
    return card;
  };
  const gallery = async () =>
    (
      (await request(server()).get('/design/templates?shirtType=PRINTED').expect(200)).body as {
        id: string;
      }[]
    ).map((t) => t.id);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ImageProvider)
      .useValue(new StubImageProvider())
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    files = app.get(FilesPort);
    for (const [who, role] of [
      ['admin', Role.ADMIN],
      ['customer', Role.CUSTOMER],
    ] as const) {
      const email = `${crypto.randomUUID()}@templates-admin.test`;
      const user = await prisma.user.create({
        data: { email, name: `Thử ${who}`, role, passwordHash: NO_PASSWORD },
      });
      users[who] = { id: user.id, token: (await loginAs(app, email)).token };
    }
  });

  afterAll(async () => {
    const ids = Object.values(users).map((user) => user.id);
    await prisma.designTemplate.deleteMany({ where: { id: { in: created } } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
    await prisma.aiJob.deleteMany({ where: { customerId: { in: ids } } });
    await prisma.productView.deleteMany({ where: { session: { customerId: { in: ids } } } });
    await prisma.designVersion.deleteMany({ where: { session: { customerId: { in: ids } } } });
    await prisma.designSession.deleteMany({ where: { customerId: { in: ids } } });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: ids } } });
    await prisma.session.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('fills in usual answers that each shirt type accepts', () => {
    for (const [shirtType, defaults] of Object.entries(USUAL_DEFAULTS)) {
      const { answers, errors } = cleanAnswers(
        QUESTION_SETS[shirtType as keyof typeof USUAL_DEFAULTS],
        defaults,
      );
      expect(errors).toEqual([]);
      expect(answers).toEqual(defaults);
    }
  });

  it('is for managers only', async () => {
    await request(server()).get('/admin/templates').expect(401);
    await request(server())
      .get('/admin/templates')
      .set(...as('customer'))
      .expect(403);
    await request(server())
      .post('/admin/templates')
      .set(...as('customer'))
      .field('name', 'x')
      .expect(403);
    await request(server())
      .patch('/admin/templates/trend-01-mai-tinh')
      .set(...as('customer'))
      .send({ active: false })
      .expect(403);
  });

  it('adds a template from a picture, stored as a WebP of at most 1024 px, last in its shirt type', async () => {
    const card = await add();
    expect(card).toMatchObject({
      shirtType: 'PRINTED',
      name: 'Mẫu thử của quản lí',
      detail: 'Mèo máy · Minh họa giữa ngực',
      active: true,
      uploadedImage: true,
      promptHint: 'A test robot cat holding a paper lantern.',
      defaults: USUAL_DEFAULTS.PRINTED,
    });
    const row = await prisma.designTemplate.findUniqueOrThrow({ where: { id: card.id } });
    expect(row.occasions).toEqual(['friends', 'class']);
    const others = await prisma.designTemplate.aggregate({
      where: { shirtType: 'PRINTED', id: { not: card.id } },
      _max: { sortOrder: true },
    });
    expect(row.sortOrder).toBeGreaterThan(others._max.sortOrder!);

    const stored = await files.readImage(row.imageFileId!);
    expect(stored.mimeType).toBe('image/webp');
    const size = await sharp(stored.data).metadata();
    expect([size.format, size.width, size.height]).toEqual(['webp', 1024, 768]);

    expect(card.image).toBe(`/design/templates/${card.id}/image?v=${row.imageFileId!.slice(0, 8)}`);
    const served = await request(server()).get(card.image!).expect(200);
    expect(served.headers['content-type']).toBe('image/webp');
    expect(await gallery()).toContain(card.id);

    const log = await prisma.auditLog.findFirstOrThrow({
      where: { actorId: users.admin.id, entityId: card.id },
    });
    expect(log.action).toBe('TEMPLATE_CREATED');
  });

  it('takes answers of its own when they fit the shirt type, as JSON in the form', async () => {
    const card = await add({
      defaults: JSON.stringify({ image_style: 'photo', has_text: 'yes', text_content: 'XIN CHÀO' }),
    });
    expect(card.defaults).toEqual({
      image_style: 'photo',
      has_text: 'yes',
      text_content: 'XIN CHÀO',
    });

    const bad = await form(
      { ...fields, defaults: JSON.stringify({ image_style: 'oil-painting' }) },
      await picture(10, 10),
    ).expect(400);
    expect(bad.body.code).toBe('invalid-defaults');
    // An answer of another shirt type's questions does not fit.
    const team = await form(
      {
        ...fields,
        shirtType: 'FOOTBALL',
        colour: 'red',
        defaults: JSON.stringify({ image_style: 'photo' }),
      },
      await picture(10, 10),
    );
    expect([team.status, team.body.code]).toEqual([400, 'invalid-defaults']);
  });

  it('refuses a template without a picture, with a file that is not one, or with bad fields', async () => {
    expect((await form(fields).expect(400)).body.code).toBe('image-required');
    expect(
      (await form(fields, Buffer.from('not an image at all'), 'mau.png').expect(400)).body.code,
    ).toBe('invalid-image');
    await form({ ...fields, style: 'baroque' }, await picture(10, 10)).expect(400);
    await form({ ...fields, occasions: 'weddings' }, await picture(10, 10)).expect(400);
    await form({ ...fields, shirtType: 'HAT' }, await picture(10, 10)).expect(400);
    await form({ ...fields, promptHint: 'short' }, await picture(10, 10)).expect(400);
    await form(fields, Buffer.alloc(10 * 1024 * 1024 + 1), 'big.png').expect(413);
    await expect(
      prisma.designTemplate.count({ where: { name: fields.name, id: { notIn: created } } }),
    ).resolves.toBe(0);
  });

  it('lists hidden templates too, with the prompt wording, and edits a template but never its shirt type', async () => {
    const card = await add();
    await request(server())
      .patch(`/admin/templates/${card.id}`)
      .set(...as('admin'))
      .send({ active: false })
      .expect(200);

    const listed = (
      await request(server())
        .get('/admin/templates?shirtType=PRINTED')
        .set(...as('admin'))
        .expect(200)
    ).body as AdminCard[];
    expect(listed.find((t) => t.id === card.id)).toMatchObject({
      active: false,
      promptHint: fields.promptHint,
    });
    expect(listed.every((t) => t.shirtType === 'PRINTED')).toBe(true);
    const all = (
      await request(server())
        .get('/admin/templates')
        .set(...as('admin'))
        .expect(200)
    ).body as AdminCard[];
    expect(all.length).toBe(await prisma.designTemplate.count());

    const edited = (
      await request(server())
        .patch(`/admin/templates/${card.id}`)
        .set(...as('admin'))
        .send({
          name: 'Mẫu đã sửa',
          detail: '',
          occasions: ['family'],
          style: 'bold',
          sortOrder: -5,
          active: true,
        })
        .expect(200)
    ).body as AdminCard;
    expect(edited).toMatchObject({
      name: 'Mẫu đã sửa',
      detail: '',
      style: 'bold',
      sortOrder: -5,
      active: true,
    });

    const nothing = await request(server())
      .patch(`/admin/templates/${card.id}`)
      .set(...as('admin'))
      .send({ shirtType: 'FOOTBALL' });
    expect([nothing.status, nothing.body.code]).toEqual([400, 'nothing-to-change']);
    await request(server())
      .patch('/admin/templates/no-such-template')
      .set(...as('admin'))
      .send({ active: false })
      .expect(404);
    const wrongType = await request(server())
      .patch(`/admin/templates/${card.id}`)
      .set(...as('admin'))
      .send({ defaults: { collar: 'v-neck' } });
    expect([wrongType.status, wrongType.body.code]).toEqual([400, 'invalid-defaults']);
    await request(server())
      .patch(`/admin/templates/${card.id}`)
      .set(...as('admin'))
      .send({ defaults: { has_text: 'no' } })
      .expect(200);
    expect(
      (await prisma.designTemplate.findUniqueOrThrow({ where: { id: card.id } })).defaults,
    ).toEqual({ has_text: 'no' });
  });

  it('replaces the picture under a new address, keeping the old file', async () => {
    const card = await add();
    const before = await prisma.designTemplate.findUniqueOrThrow({ where: { id: card.id } });
    const res = await request(server())
      .put(`/admin/templates/${card.id}/image`)
      .set(...as('admin'))
      .attach('image', await picture(300, 300, 'jpeg'), 'moi.jpg')
      .expect(200);
    const after = await prisma.designTemplate.findUniqueOrThrow({ where: { id: card.id } });
    expect(after.imageFileId).not.toBe(before.imageFileId);
    expect(res.body.image).not.toBe(card.image);
    expect(
      await prisma.fileObject.findUnique({ where: { id: before.imageFileId! } }),
    ).not.toBeNull();
    await request(server())
      .put(`/admin/templates/${card.id}/image`)
      .set(...as('admin'))
      .expect(400);
    await request(server())
      .put('/admin/templates/no-such-template/image')
      .set(...as('admin'))
      .attach('image', await picture(10, 10), 'x.png')
      .expect(404);
  });

  it('hides a template from the gallery while a draft made from it still makes its image from the upload', async () => {
    const card = await add({ promptHint: 'A hidden test pagoda drawn in blue ink.' });
    const customer = as('customer');
    const printed = {
      productId: 'printed-shirt',
      colourId: 'white',
      materialId: 'cotton',
      size: 'M',
      quantity: 1,
    };
    const draft = (
      await request(server())
        .post('/design/sessions')
        .set(...customer)
        .send({ ...printed, templateId: card.id })
        .expect(201)
    ).body;
    // On its own black shirt the picture itself is the front and nothing is drawn from it.
    await request(server())
      .put(`/design/sessions/${draft.id}/answers`)
      .set(...customer)
      .send({ answers: { template: card.id } })
      .expect(200);

    await request(server())
      .patch(`/admin/templates/${card.id}`)
      .set(...as('admin'))
      .send({ active: false })
      .expect(200);
    expect(await gallery()).not.toContain(card.id);
    const refused = await request(server())
      .post('/design/sessions')
      .set(...customer)
      .send({ ...printed, templateId: card.id });
    expect([refused.status, refused.body.code]).toEqual([400, 'unknown-template']);
    // Its picture still shows, since the draft shows it.
    await request(server()).get(card.image!).expect(200);

    await request(server())
      .post(`/design/sessions/${draft.id}/answers/submit`)
      .set(...customer)
      .expect(200);
    const job = (
      await request(server())
        .post(`/design/sessions/${draft.id}/images`)
        .set(...customer)
        .expect(201)
    ).body;
    let done = null;
    for (let i = 0; i < 300 && !done; i++) {
      const found = await prisma.aiJob.findUniqueOrThrow({ where: { id: job.id } });
      if (found.status === 'DONE' || found.status === 'FAILED') done = found;
      else await new Promise((resolve) => setTimeout(resolve, 20));
    }
    expect(done).toMatchObject({
      status: 'DONE',
      referenceFileIds: [`template:${card.id}`, 'blank:white'],
    });
    expect(done!.prompt).toContain('A hidden test pagoda drawn in blue ink.');

    await request(server())
      .patch(`/admin/templates/${card.id}`)
      .set(...as('admin'))
      .send({ active: true })
      .expect(200);
    expect(await gallery()).toContain(card.id);
  });

  describe('team kits', () => {
    const kitFields = {
      ...fields,
      shirtType: 'VOLLEYBALL',
      occasions: 'team',
      colour: 'teal',
      cut: 'women',
      sleeve: 'sleeveless',
      previewInk: 'light',
    };
    const addKit = async (extra: Record<string, string> = {}, withBack = true) => {
      const req = form({ ...kitFields, ...extra }, await picture(900, 1200));
      if (withBack) req.attach('backImage', await picture(900, 1200), 'sau.png');
      const card = (await req.expect(201)).body as AdminCard;
      created.push(card.id);
      return card;
    };

    it('adds a kit with both pictures, tags and a live preview, and serves them', async () => {
      const card = await addKit();
      expect(card).toMatchObject({
        shirtType: 'VOLLEYBALL',
        colour: 'teal',
        cut: 'women',
        sleeve: 'sleeveless',
        zones: standardZones('light'),
      });
      expect(card.backImage).toMatch(new RegExp(`^/design/templates/${card.id}/back-image\\?v=`));
      const served = await request(server()).get(card.backImage!).expect(200);
      expect(served.headers['content-type']).toBe('image/webp');
    });

    it('puts a football kit in a group, which has no live preview, and takes it out again', async () => {
      const football = { shirtType: 'FOOTBALL', kitGroup: 'national' };
      const card = await addKit(football);
      expect(card).toMatchObject({ kitGroup: 'national', zones: null });
      const change = async (body: object) =>
        (
          await request(server())
            .patch(`/admin/templates/${card.id}`)
            .set(...as('admin'))
            .send(body)
            .expect(200)
        ).body;
      expect(await change({ kitGroup: 'custom' })).toMatchObject({ kitGroup: 'custom' });
      // Other changes keep the group.
      expect(await change({ name: 'Mẫu đổi tên' })).toMatchObject({ kitGroup: 'custom' });
      expect(await change({ kitGroup: 'none', previewInk: 'dark' })).toMatchObject({
        kitGroup: null,
        zones: standardZones('dark'),
      });
      await request(server())
        .patch(`/admin/templates/${card.id}`)
        .set(...as('admin'))
        .send({ kitGroup: 'other' })
        .expect(400);
    });

    it('never leaves a grouped kit without a back', async () => {
      const refused = (res: { status: number; body: { code?: string } }) =>
        expect([res.status, res.body.code]).toEqual([400, 'back-required']);
      const football = { ...kitFields, shirtType: 'FOOTBALL' };
      refused(await form({ ...football, kitGroup: 'custom' }, await picture(900, 1200)));

      const card = await addKit({ shirtType: 'FOOTBALL' }, false);
      const patch = (body: object) =>
        request(server())
          .patch(`/admin/templates/${card.id}`)
          .set(...as('admin'))
          .send(body);
      const put = async (side: 'image' | 'back-image') =>
        request(server())
          .put(`/admin/templates/${card.id}/${side}`)
          .set(...as('admin'))
          .attach('image', await picture(300, 400), 'moi.png');
      refused(await patch({ kitGroup: 'national' }));

      // As with a kit whose back ships with the API: a new front alone would hide that back.
      await prisma.designTemplate.update({
        where: { id: card.id },
        data: { kitGroup: 'national', imageFileId: null },
      });
      refused(await put('image'));
      const kept = await prisma.designTemplate.findUniqueOrThrow({ where: { id: card.id } });
      expect(kept.imageFileId).toBeNull();

      // Hiding it still works, and the back first makes room for the new front.
      await patch({ active: false }).expect(200);
      expect((await put('back-image')).status).toBe(200);
      const done = await put('image');
      expect(done.status).toBe(200);
      expect(done.body.backImage).toContain('?v=');
    });

    it('refuses a group on any other shirt', async () => {
      for (const shirt of [{ ...fields }, { ...kitFields }]) {
        const res = await form({ ...shirt, kitGroup: 'custom' }, await picture(900, 1200));
        expect([res.status, res.body.code]).toEqual([400, 'football-only']);
      }
    });

    it('turns the live preview off, and replaces the back picture', async () => {
      const card = await addKit({}, false);
      expect(card.backImage).toBeNull();
      const off = (
        await request(server())
          .patch(`/admin/templates/${card.id}`)
          .set(...as('admin'))
          .send({ previewInk: 'none' })
          .expect(200)
      ).body as AdminCard;
      expect(off.zones).toBeNull();

      const put = await request(server())
        .put(`/admin/templates/${card.id}/back-image`)
        .set(...as('admin'))
        .attach('image', await picture(300, 400, 'jpeg'), 'sau.jpg')
        .expect(200);
      expect(put.body.backImage).toContain('?v=');
      await request(server()).get(put.body.backImage).expect(200);
      await request(server())
        .put(`/admin/templates/${card.id}/back-image`)
        .set(...as('admin'))
        .expect(400);
    });

    it('refuses kit fields on a printed template, and an unknown colour', async () => {
      const printed = await add();
      expect(printed.backImage).toBeNull();
      expect(printed.colour).toBe('black');
      const kitColour = await form({ ...fields, colour: 'teal' }, await picture(10, 10));
      expect([kitColour.status, kitColour.body.code]).toEqual([400, 'unknown-colour']);
      const { colour: _, ...without } = fields;
      const noColour = await form(without, await picture(10, 10));
      expect([noColour.status, noColour.body.code]).toEqual([400, 'colour-required']);
      const withBack = await form({ ...fields }, await picture(10, 10)).attach(
        'backImage',
        await picture(10, 10),
        'sau.png',
      );
      expect([withBack.status, withBack.body.code]).toEqual([400, 'kit-fields-only']);
      const patch = await request(server())
        .patch(`/admin/templates/${printed.id}`)
        .set(...as('admin'))
        .send({ sleeve: 'short' });
      expect([patch.status, patch.body.code]).toEqual([400, 'kit-fields-only']);
      const put = await request(server())
        .put(`/admin/templates/${printed.id}/back-image`)
        .set(...as('admin'))
        .attach('image', await picture(10, 10), 'sau.png');
      expect([put.status, put.body.code]).toEqual([400, 'kit-fields-only']);

      await form({ ...kitFields, colour: 'rainbow' }, await picture(10, 10)).expect(400);
    });
  });
});
