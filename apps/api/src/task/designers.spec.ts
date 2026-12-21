import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { loginAs } from '../testing/login.js';

describe('designers', () => {
  let app: INestApplication;

  const login = async (email: string) => (await loginAs(app, email)).token;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('shows a designer their own state, and starts them as free', async () => {
    const token = await login('designer.bao@faxtech.vn');
    const res = await request(app.getHttpServer())
      .get('/designers/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toEqual({ state: 'FREE' });
  });

  it('is for designers only', async () => {
    const token = await login('minhkhang.nguyen@gmail.com');
    await request(app.getHttpServer())
      .get('/designers/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await request(app.getHttpServer()).get('/designers/me').expect(401);
  });
});
