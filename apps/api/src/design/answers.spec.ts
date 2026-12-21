import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { cleanAnswers, MAX_TEXT_LENGTH, missingRequired } from './answers.js';
import { QUESTION_SETS } from './question-sets.js';
import { TEMPLATES } from './templates.data.js';
import { loginAs } from '../testing/login.js';

const FOOTBALL = QUESTION_SETS.FOOTBALL;

const COMPLETE_FOOTBALL = {
  template: 'none',
  team_name: 'FC Sài Gòn',
  pattern: 'plain',
  collar: 'polo',
  has_logo: 'no',
  occasion: 'team',
  style: 'bold',
  has_text: 'no',
};

describe('cleanAnswers', () => {
  it('keeps valid answers and trims text', () => {
    const { answers, errors } = cleanAnswers(FOOTBALL, {
      team_name: '  FC Sài Gòn ',
      collar: 'polo',
    });
    expect(errors).toEqual([]);
    expect(answers).toEqual({ team_name: 'FC Sài Gòn', collar: 'polo' });
  });

  it('reports unknown questions, invalid choices and overlong text', () => {
    const { errors } = cleanAnswers(FOOTBALL, {
      shoe_size: '42',
      collar: 'turtleneck',
      team_name: 'x'.repeat(MAX_TEXT_LENGTH + 1),
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        { questionId: 'shoe_size', code: 'unknown' },
        { questionId: 'collar', code: 'invalid' },
        { questionId: 'team_name', code: 'too-long' },
      ]),
    );
  });

  it('reports too many files', () => {
    const { errors } = cleanAnswers(FOOTBALL, { has_logo: 'yes', logo_upload: ['a', 'b'] });
    expect(errors).toEqual([{ questionId: 'logo_upload', code: 'too-many-files' }]);
  });

  it('drops empty answers and answers to hidden questions', () => {
    const { answers, errors } = cleanAnswers(FOOTBALL, {
      notes: '   ',
      has_text: 'no',
      text_content: 'left over from before',
    });
    expect(errors).toEqual([]);
    expect(answers).toEqual({ has_text: 'no' });
  });

  it('keeps the logo size only when the team has a logo, and refuses an unknown size', () => {
    const kept = cleanAnswers(FOOTBALL, { has_logo: 'yes', logo_size: 'large' });
    expect(kept.errors).toEqual([]);
    expect(kept.answers).toEqual({ has_logo: 'yes', logo_size: 'large' });

    const dropped = cleanAnswers(FOOTBALL, { has_logo: 'no', logo_size: 'large' });
    expect(dropped.errors).toEqual([]);
    expect(dropped.answers).toEqual({ has_logo: 'no' });

    expect(cleanAnswers(FOOTBALL, { has_logo: 'yes', logo_size: 'huge' }).errors).not.toEqual([]);
  });
});

describe('the shopping-style questions', () => {
  it('takes up to 3 known accent colours, each once', () => {
    expect(cleanAnswers(FOOTBALL, { accent_colours: ['red', 'navy'] }).errors).toEqual([]);
    const errorFor = (picks: unknown) =>
      cleanAnswers(FOOTBALL, { accent_colours: picks }).errors[0]?.code;
    expect(errorFor(['red', 'gold'])).toBe('invalid');
    expect(errorFor(['red', 'red'])).toBe('invalid');
    expect(errorFor('red')).toBe('invalid');
    expect(errorFor(['red', 'navy', 'white', 'black'])).toBe('too-many-picks');
  });

  // Whether the template exists and fits the shirt is checked against the database (templates.spec).
  it('takes a template id in the right form, or none', () => {
    expect(
      cleanAnswers(QUESTION_SETS.PRINTED, { template: 'printed-01-capybara-chill' }).errors,
    ).toEqual([]);
    expect(cleanAnswers(FOOTBALL, { template: 'none' }).errors).toEqual([]);
    expect(cleanAnswers(FOOTBALL, { template: '../secret' }).errors[0]?.code).toBe('invalid');
    expect(cleanAnswers(FOOTBALL, { template: 7 }).errors[0]?.code).toBe('invalid');
  });

  it('drops the retired colour questions of old drafts without an error', () => {
    const { answers, errors } = cleanAnswers(FOOTBALL, {
      colours_include: 'đỏ',
      team_name: 'FC A',
    });
    expect(errors).toEqual([]);
    expect(answers).toEqual({ team_name: 'FC A' });
  });

  it('asks occasion, style and theme only when starting from scratch', () => {
    const printed = QUESTION_SETS.PRINTED;
    const fromTemplate = missingRequired(printed, { template: 'printed-01-capybara-chill' }).map(
      (e) => e.questionId,
    );
    expect(fromTemplate).not.toEqual(expect.arrayContaining(['occasion']));
    expect(fromTemplate).not.toContain('theme');
    const fromScratch = missingRequired(printed, { template: 'none' }).map((e) => e.questionId);
    expect(fromScratch).toEqual(expect.arrayContaining(['occasion', 'style', 'theme']));
  });

  it('asks about the back only when the back is made', () => {
    const printed = QUESTION_SETS.PRINTED;
    const ids = (step?: 'back') =>
      missingRequired(printed, { template: 'none', back_print: 'printed' }, step).map(
        (e) => e.questionId,
      );
    expect(ids()).not.toContain('back_description');
    expect(ids('back')).toEqual(['back_description']);
    expect(missingRequired(FOOTBALL, {}, 'back').map((e) => e.questionId)).toEqual(['back_print']);
  });

  it('needs a description only for the theme "other"', () => {
    const printed = QUESTION_SETS.PRINTED;
    const base = { template: 'none', theme: 'animals' };
    expect(missingRequired(printed, base).map((e) => e.questionId)).not.toContain('main_image');
    expect(
      missingRequired(printed, { ...base, theme: 'other' }).map((e) => e.questionId),
    ).toContain('main_image');
  });

  it.each(TEMPLATES.map((t) => [t.id, t] as const))(
    'accepts the defaults of template %s as valid answers',
    (_, template) => {
      const set = QUESTION_SETS[template.shirtType];
      const { answers, errors } = cleanAnswers(set, {
        template: template.id,
        ...template.defaults,
      });
      expect(errors).toEqual([]);
      // Defaults survive the visibility rules, so the page shows what the template chose.
      expect(Object.keys(answers).sort()).toEqual(
        Object.keys({ template: 1, ...template.defaults }).sort(),
      );
    },
  );
});

describe('missingRequired', () => {
  it('passes a complete set', () => {
    expect(missingRequired(FOOTBALL, COMPLETE_FOOTBALL)).toEqual([]);
  });

  it.each([
    ['custom-description', 'pattern_description', 'Sóng xanh hai bên sườn'],
    ['custom-image', 'reference_upload', ['jersey-image']],
  ])('requires the matching input when the customer chooses %s', (pattern, questionId, value) => {
    const answers = { ...COMPLETE_FOOTBALL, pattern };
    expect(missingRequired(FOOTBALL, answers)).toEqual([{ questionId, code: 'required' }]);
    expect(missingRequired(FOOTBALL, { ...answers, [questionId]: value })).toEqual([]);
  });

  it('requires a follow-up only once it is visible', () => {
    const answers = { ...COMPLETE_FOOTBALL, has_text: 'yes' };
    expect(missingRequired(FOOTBALL, answers)).toEqual([
      { questionId: 'text_content', code: 'required' },
    ]);
  });

  it('does not require optional questions', () => {
    const missing = missingRequired(FOOTBALL, {}).map((error) => error.questionId);
    expect(missing).toContain('pattern');
    expect(missing).not.toContain('team_name');
    expect(missing).not.toContain('sponsor');
    expect(missing).not.toContain('logo_upload');
  });
});

describe('answer routes', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let customer: string;
  let manager: string;
  let customerId: string;
  let designerId: string;
  const sessions: string[] = [];
  const files: string[] = [];

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ['Authorization', `Bearer ${token}`] as const;
  const login = (email: string) => loginAs(app, email);

  async function newSession() {
    const res = await request(server())
      .post('/design/sessions')
      .set(...bearer(customer))
      .send({
        productId: 'football-shirt',
        colourId: 'red',
        materialId: 'mesh',
        size: 'L',
        quantity: 12,
      })
      .expect(201);
    sessions.push(res.body.id);
    return res.body.id as string;
  }

  const save = (id: string, answers: object, token = customer) =>
    request(server())
      .put(`/design/sessions/${id}/answers`)
      .set(...bearer(token))
      .send({ answers });

  const submit = (id: string) =>
    request(server())
      .post(`/design/sessions/${id}/answers/submit`)
      .set(...bearer(customer));

  async function file(ownerId: string, status: 'READY' | 'PENDING') {
    const id = crypto.randomUUID();
    await prisma.fileObject.create({
      data: {
        id,
        ownerId,
        status,
        storageKey: `test/${id}.png`,
        mimeType: 'image/png',
        size: 1,
        purpose: 'REFERENCE',
      },
    });
    files.push(id);
    return id;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const session = await login('minhkhang.nguyen@gmail.com');
    customer = session.token;
    customerId = session.user.id;
    manager = (await login('quanly.anh@faxtech.vn')).token;
    designerId = (await login('designer.nhi@faxtech.vn')).user.id;
  });

  afterAll(async () => {
    await prisma.designSession.deleteMany({ where: { id: { in: sessions } } });
    await prisma.fileObject.deleteMany({ where: { id: { in: files } } });
    await app.close();
  });

  it('saves a partial draft, then replaces it', async () => {
    const id = await newSession();
    await save(id, { team_name: 'FC A' }).expect(200);
    const res = await save(id, { team_name: 'FC B', collar: 'polo' }).expect(200);
    expect(res.body.answers).toEqual({ team_name: 'FC B', collar: 'polo' });
    expect(res.body.status).toBe('ANSWERING');
  });

  it('names the failing questions', async () => {
    const id = await newSession();
    const res = await save(id, { collar: 'turtleneck' }).expect(400);
    expect(res.body.errors).toEqual([{ questionId: 'collar', code: 'invalid' }]);
  });

  it('refuses to submit until required answers are there', async () => {
    const id = await newSession();
    await save(id, { team_name: 'FC A' }).expect(200);
    const res = await submit(id).expect(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([{ questionId: 'collar', code: 'required' }]),
    );
  });

  it('submits complete answers, and they cannot change afterwards', async () => {
    const id = await newSession();
    await save(id, COMPLETE_FOOTBALL).expect(200);
    const res = await submit(id).expect(200);
    expect(res.body.status).toBe('ANSWERED');
    await save(id, COMPLETE_FOOTBALL).expect(409);
    await submit(id).expect(409);
  });

  it('attaches an image the customer uploaded', async () => {
    const id = await newSession();
    const logo = await file(customerId, 'READY');
    const res = await save(id, { has_logo: 'yes', logo_upload: [logo] }).expect(200);
    expect(res.body.answers.logo_upload).toEqual([logo]);
  });

  it("refuses another person's image and an unfinished upload", async () => {
    const id = await newSession();
    const theirs = await file(designerId, 'READY');
    const unfinished = await file(customerId, 'PENDING');
    await save(id, { has_logo: 'yes', logo_upload: [theirs] }).expect(400);
    await save(id, { has_logo: 'yes', logo_upload: [unfinished] }).expect(400);
  });

  it('lets only the owning customer save', async () => {
    const id = await newSession();
    await save(id, {}, manager).expect(403);
    await request(server()).put(`/design/sessions/${id}/answers`).send({ answers: {} }).expect(401);
  });

  it('refuses a body with no answers object', async () => {
    const id = await newSession();
    await request(server())
      .put(`/design/sessions/${id}/answers`)
      .set(...bearer(customer))
      .send({ answers: 'nope' })
      .expect(400);
  });
});

describe('lettering picked before the back is complete', () => {
  it('is kept in the draft, and the back is still asked', () => {
    const set = QUESTION_SETS.FOOTBALL;
    const picked = { team_name_font: 'script', back_font: 'Viết tay', number_font: 'stencil' };
    const { answers, errors } = cleanAnswers(set, picked);
    expect(errors).toEqual([]);
    expect(answers).toEqual(picked);
    expect(missingRequired(set, answers, 'back').map((e) => e.questionId)).toEqual(['back_print']);
  });
});
