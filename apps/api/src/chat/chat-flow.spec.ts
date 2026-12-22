import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { Clock } from '../common/clock.js';
import { FilesPort } from '../integrations/files/files.port.js';
import { ImageProvider } from '../ai/image-provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StubImageProvider } from '../testing/image-stub.js';
import { RealtimeAdapter } from '../realtime/realtime.adapter.js';
import { TASK_EVENT, TasksService } from '../task/tasks.service.js';
import { MESSAGE_EVENT, RECEIPT_EVENT } from './chat.service.js';
import { loginAs, NO_PASSWORD } from '../testing/login.js';

const SPECS = {
  product: { id: 'football-shirt', name: 'Áo đá bóng', shirtType: 'FOOTBALL' },
  colour: { id: 'white', name: 'Trắng', hex: '#ffffff' },
  material: { id: 'cotton', name: 'Cotton 100%' },
  size: 'M',
  quantity: 2,
};
const ANSWERS = { team_name: 'Con mèo', back_print: 'plain' };

const WAIT_MS = 5000;

describe('chat and completion', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tasks: TasksService;
  let files: FilesPort;
  let url: string;
  let now = new Date('2026-11-09T03:00:00Z');
  const userIds: string[] = [];

  const server = () => app.getHttpServer();
  const bearer = (token: string) => ['Authorization', `Bearer ${token}`] as const;
  const login = async (email: string) => (await loginAs(app, email)).token;

  async function newUser(role: 'CUSTOMER' | 'DESIGNER' | 'ADMIN') {
    const email = `${crypto.randomUUID()}@chat.test`;
    const user = await prisma.user.create({
      data: {
        passwordHash: NO_PASSWORD,
        email,
        name: `Người ${role}`,
        role,
        ...(role === 'DESIGNER' ? { designer: { create: {} } } : {}),
      },
      include: { designer: true },
    });
    userIds.push(user.id);
    return { id: user.id, token: await login(email), designerId: user.designer?.id };
  }

  async function storedFile(ownerId: string, mimeType = 'image/png') {
    if (mimeType === 'image/png') {
      return files.saveImage(ownerId, { mimeType, data: Buffer.from('image') });
    }
    const file = await prisma.fileObject.create({
      data: {
        ownerId,
        storageKey: `test/${crypto.randomUUID()}.pdf`,
        mimeType,
        size: 1,
        purpose: 'CHAT',
        status: 'READY',
      },
    });
    return file.id;
  }

  /** A task a designer has taken, built directly so these tests stay on the chat. */
  async function takenTask({ withImage = true } = {}) {
    const customer = await newUser('CUSTOMER');
    const designer = await newUser('DESIGNER');
    const session = await prisma.designSession.create({
      data: {
        customerId: customer.id,
        specSnapshot: SPECS,
        answers: ANSWERS,
        status: 'DESIGNER',
      },
    });
    const version =
      withImage &&
      (await prisma.designVersion.create({
        data: {
          sessionId: session.id,
          fileId: await storedFile(customer.id),
          source: 'AI',
        },
      }));
    const task = await prisma.task.create({
      data: {
        sessionId: session.id,
        customerId: customer.id,
        requirement: 'Làm lại logo',
        referenceVersionId: version ? version.id : null,
      },
    });
    const claimed = await tasks.claim(designer.designerId!, task.id);
    expect(claimed.ok).toBe(true);
    return { customer, designer, sessionId: session.id, taskId: task.id };
  }

  type Person = { token: string };
  const get = (who: Person, path: string) =>
    request(server())
      .get(path)
      .set(...bearer(who.token));
  const post = (who: Person, path: string, body: object = {}) =>
    request(server())
      .post(path)
      .set(...bearer(who.token))
      .send(body);

  async function sample(room: Awaited<ReturnType<typeof takenTask>>) {
    const res = await post(room.designer, `/tasks/${room.taskId}/samples`, {
      fileId: await storedFile(room.designer.id),
    }).expect(201);
    return res.body.versionId as string;
  }

  async function agreedRoom() {
    const room = await takenTask();
    const versionId = await sample(room);
    await post(room.customer, `/tasks/${room.taskId}/agree`, { versionId }).expect(204);
    return { ...room, versionId };
  }

  async function finalRoom(back: object = { backDescription: 'In chữ "ĐỘI A" ở lưng' }) {
    const room = await agreedRoom();
    const res = await post(room.designer, `/tasks/${room.taskId}/final`, {
      fileId: await storedFile(room.designer.id),
      ...back,
    }).expect(201);
    return { ...room, finalVersionId: res.body.versionId as string };
  }

  const waitFor = async <T>(read: () => Promise<T | null | undefined | false>) => {
    const deadline = Date.now() + WAIT_MS;
    for (;;) {
      const value = await read();
      if (value) return value;
      if (Date.now() > deadline) throw new Error('Timed out');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ImageProvider)
      .useValue(new StubImageProvider())
      .overrideProvider(Clock)
      .useValue({ now: () => now })
      .compile();
    app = moduleRef.createNestApplication();
    app.useWebSocketAdapter(new RealtimeAdapter(app));
    await app.listen(0);
    url = `http://localhost:${(server().address() as AddressInfo).port}`;
    prisma = app.get(PrismaService);
    tasks = app.get(TasksService);
    files = app.get(FilesPort);
  });

  afterAll(async () => {
    // The queue worker may still be finishing a view.
    await waitFor(async () => {
      const active = await prisma.aiJob.count({
        where: { customerId: { in: userIds }, status: { in: ['QUEUED', 'RUNNING'] } },
      });
      return active === 0;
    });
    const customer = { customerId: { in: userIds } };
    await prisma.taskMessage.deleteMany({ where: { task: customer } });
    await prisma.task.deleteMany({ where: customer });
    await prisma.lockedProduct.deleteMany({ where: { session: customer } });
    await prisma.aiJob.deleteMany({ where: customer });
    await prisma.productView.deleteMany({ where: { session: customer } });
    await prisma.designVersion.updateMany({
      where: { session: customer },
      data: { parentVersionId: null },
    });
    await prisma.designVersion.deleteMany({ where: { session: customer } });
    await prisma.designSession.deleteMany({ where: customer });
    await prisma.fileObject.deleteMany({ where: { ownerId: { in: userIds } } });
    await prisma.designerProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  describe('who can see a task', () => {
    it('shows the designer everything they need, and the task in their list', async () => {
      const room = await takenTask();
      const res = await get(room.designer, `/tasks/${room.taskId}`).expect(200);
      expect(res.body).toMatchObject({
        side: 'DESIGNER',
        requirement: 'Làm lại logo',
        product: {
          name: 'Áo đá bóng',
          shirtType: 'FOOTBALL',
          colour: 'Trắng',
          size: 'M',
          quantity: 2,
        },
      });
      expect(res.body.answers).toContainEqual(expect.objectContaining({ text: 'Con mèo' }));
      expect((await fetch(res.body.referenceImageUrl)).status).toBe(200);

      const list = await get(room.designer, '/designers/me/tasks').expect(200);
      expect(list.body.current).toMatchObject([
        {
          id: room.taskId,
          productName: 'Áo đá bóng',
          title: 'Áo đá bóng',
          image: null,
          preview: expect.any(String),
          own: expect.any(Boolean),
          updatedAt: expect.any(String),
          unread: expect.any(Number),
        },
      ]);
      expect(list.body.past).toEqual([]);
    });

    it('works without an AI image, from the answers to a sample the customer agrees to', async () => {
      const room = await takenTask({ withImage: false });
      const res = await get(room.designer, `/tasks/${room.taskId}`).expect(200);
      expect(res.body).toMatchObject({ referenceImageUrl: null, templateImage: null });
      expect(res.body.answers).toContainEqual(expect.objectContaining({ text: 'Con mèo' }));

      const versionId = await sample(room);
      await post(room.customer, `/tasks/${room.taskId}/agree`, { versionId }).expect(204);
    });

    it('refuses other customers and designers, and lets a manager read but not write', async () => {
      const room = await takenTask();
      const stranger = await newUser('CUSTOMER');
      const otherDesigner = await newUser('DESIGNER');
      const manager = await newUser('ADMIN');

      await get(stranger, `/tasks/${room.taskId}`).expect(403);
      await get(otherDesigner, `/tasks/${room.taskId}`).expect(403);
      await get(stranger, `/tasks/${room.taskId}/messages`).expect(403);
      await post(otherDesigner, `/tasks/${room.taskId}/messages`, { text: 'x' }).expect(403);

      await get(manager, `/tasks/${room.taskId}/messages`).expect(200);
      await post(manager, `/tasks/${room.taskId}/messages`, { text: 'x' }).expect(403);
    });

    it('answers 404 for an unknown task', async () => {
      const room = await takenTask();
      await get(room.customer, `/tasks/${crypto.randomUUID()}`).expect(404);
    });
  });

  it('lists only the customer’s own conversations, with the last message and unread count', async () => {
    const room = await takenTask({ withImage: false });
    const other = await newUser('CUSTOMER');
    await post(room.designer, `/tasks/${room.taskId}/messages`, { text: 'Mời bạn xem mẫu' }).expect(
      201,
    );
    const inbox = '/messages/inbox';
    expect((await get(other, inbox).expect(200)).body).toEqual([]);
    await get(room.designer, inbox).expect(403);
    expect((await get(room.customer, inbox).expect(200)).body).toMatchObject([
      {
        id: room.taskId,
        sessionId: room.sessionId,
        preview: 'Mời bạn xem mẫu',
        own: false,
        waitReason: null,
        noTakerNotice: false,
        unread: 1,
      },
    ]);
    await post(room.customer, `/tasks/${room.taskId}/seen`).expect(204);
    expect((await get(room.customer, inbox).expect(200)).body[0].unread).toBe(0);
    await get(room.customer, '/tickets').expect(404);
  });

  describe('remove from inbox', () => {
    const remove = (person: Person, id: string, status: string) =>
      request(server())
        .delete(`/messages/inbox/${id}`)
        .query({ status })
        .set(...bearer(person.token));
    const inbox = async (person: Person) => (await get(person, '/messages/inbox').expect(200)).body;

    it('cancels only the selected waiting request and reopens its design', async () => {
      const customer = await newUser('CUSTOMER');
      const other = await newUser('CUSTOMER');
      const create = async () => {
        const session = await prisma.designSession.create({
          data: {
            customerId: customer.id,
            specSnapshot: SPECS,
            answers: ANSWERS,
            status: 'DESIGNER',
          },
        });
        return prisma.task.create({
          data: {
            customerId: customer.id,
            sessionId: session.id,
            requirement: 'hello',
            messages: {
              create: { senderId: customer.id, kind: 'TEXT', text: 'hello', createdAt: now },
            },
          },
        });
      };
      const first = await create();
      const second = await create();
      await remove(other, first.id, 'WAITING').expect(403);
      await remove(customer, first.id, 'ASSIGNED').expect(409);
      expect(await inbox(customer)).toHaveLength(2);
      await remove(customer, first.id, 'WAITING').expect(204);
      expect(await inbox(customer)).toMatchObject([{ id: second.id, status: 'WAITING' }]);
      expect(
        await prisma.task.findUnique({ where: { id: first.id }, include: { session: true } }),
      ).toMatchObject({ status: 'CANCELLED', session: { status: 'ANSWERED' } });
      expect((await get(customer, `/tasks/${first.id}/messages`).expect(200)).body).toHaveLength(1);
    });

    it('requires fresh confirmation after assignment and keeps the designer working', async () => {
      const room = await takenTask({ withImage: false });
      await remove(room.designer, room.taskId, 'ASSIGNED').expect(403);
      await remove(room.customer, room.taskId, 'WAITING').expect(409);
      expect(await inbox(room.customer)).toHaveLength(1);
      await remove(room.customer, room.taskId, 'ASSIGNED').expect(204);
      expect(await inbox(room.customer)).toEqual([]);
      expect((await get(room.designer, `/tasks/${room.taskId}`).expect(200)).body.status).toBe(
        'ASSIGNED',
      );
      now = new Date(now.getTime() + 1000);
      await post(room.designer, `/tasks/${room.taskId}/messages`, { text: 'Mẫu mới' }).expect(201);
      expect(await inbox(room.customer)).toMatchObject([{ id: room.taskId, preview: 'Mẫu mới' }]);
    });
  });

  describe('messages', () => {
    it('stores text and files, in order, for both sides', async () => {
      const room = await takenTask();
      const pdf = await storedFile(room.customer.id, 'application/pdf');

      await post(room.customer, `/tasks/${room.taskId}/messages`, { text: ' Chào bạn ' }).expect(
        201,
      );
      now = new Date(now.getTime() + 1000);
      await post(room.customer, `/tasks/${room.taskId}/messages`, { fileId: pdf }).expect(201);
      now = new Date(now.getTime() + 1000);
      await post(room.designer, `/tasks/${room.taskId}/messages`, { text: 'Chào' }).expect(201);

      const res = await get(room.designer, `/tasks/${room.taskId}/messages`).expect(200);
      expect(res.body.map((m: { kind: string }) => m.kind)).toEqual(['TEXT', 'FILE', 'TEXT']);
      expect(res.body[0]).toMatchObject({ text: 'Chào bạn', senderRole: 'CUSTOMER' });
      expect(res.body[1].attachment.mimeType).toBe('application/pdf');
      expect(res.body[2].senderRole).toBe('DESIGNER');
    });

    it("refuses an empty message and someone else's file", async () => {
      const room = await takenTask();
      const path = `/tasks/${room.taskId}/messages`;
      await post(room.customer, path, { text: '   ' }).expect(400);
      await post(room.customer, path, {
        fileId: await storedFile(room.designer.id),
      }).expect(400);
    });

    it('pushes a message live to both people, and nobody else', async () => {
      const room = await takenTask();
      const stranger = await newUser('CUSTOMER');
      const connect = (who: Person) => {
        const socket = io(url, { auth: { token: who.token }, transports: ['websocket'] });
        const received: { text: string }[] = [];
        socket.on(MESSAGE_EVENT, (message) => received.push(message));
        return { socket, received };
      };
      const people = [connect(room.customer), connect(room.designer), connect(stranger)];
      await Promise.all(
        people.map(
          ({ socket }) => new Promise<void>((resolve) => socket.on('connect', () => resolve())),
        ),
      );

      await post(room.customer, `/tasks/${room.taskId}/messages`, { text: 'Có ai không?' }).expect(
        201,
      );

      await waitFor(async () => people[0].received.length && people[1].received.length);
      expect(people[1].received[0].text).toBe('Có ai không?');
      expect(people[2].received).toEqual([]);
      people.forEach(({ socket }) => socket.disconnect());
    });
  });

  describe('receipts', () => {
    type Room = Awaited<ReturnType<typeof takenTask>>;
    const say = (room: Room, who: Person, text: string) => {
      // The list is in time order, and the test clock stands still.
      now = new Date(now.getTime() + 1000);
      return post(who, `/tasks/${room.taskId}/messages`, { text }).expect(201);
    };
    const states = async (room: Room) =>
      (await get(room.customer, `/tasks/${room.taskId}/messages`).expect(200)).body.map(
        (message: { text: string; receivedAt: string | null; seenAt: string | null }) => [
          message.text,
          message.receivedAt ? 'received' : 'sent',
          message.seenAt ? 'seen' : 'unseen',
        ],
      );

    it('lets the customer write before anyone takes the task, for the designer who does', async () => {
      const customer = await newUser('CUSTOMER');
      const designer = await newUser('DESIGNER');
      const session = await prisma.designSession.create({
        data: {
          customerId: customer.id,
          specSnapshot: SPECS,
          answers: ANSWERS,
          status: 'DESIGNER',
        },
      });
      const task = await prisma.task.create({
        data: { sessionId: session.id, customerId: customer.id, requirement: 'Vẽ từ đầu' },
      });
      const path = `/tasks/${task.id}/messages`;
      await post(customer, path, { text: 'Mình cần gấp' }).expect(201);
      // Not theirs until they take it.
      await post(designer, path, { text: 'x' }).expect(403);
      await get(designer, path).expect(403);

      expect((await tasks.claim(designer.designerId!, task.id)).ok).toBe(true);
      const read = await get(designer, path).expect(200);
      expect(read.body).toMatchObject([{ text: 'Mình cần gấp', receivedAt: null, seenAt: null }]);
      await post(designer, `/tasks/${task.id}/seen`).expect(204);
      const seen = await get(customer, path).expect(200);
      expect(seen.body[0].seenAt).not.toBeNull();
    });

    it("marks only the other person's messages, first received and then seen", async () => {
      const room = await takenTask();
      const other = await takenTask();
      await say(room, room.customer, 'từ khách');
      await say(room, room.designer, 'từ designer');
      await say(other, other.customer, 'task khác');

      await post(room.designer, '/messages/received').expect(204);
      expect(await states(room)).toEqual([
        ['từ khách', 'received', 'unseen'],
        ['từ designer', 'sent', 'unseen'],
      ]);
      expect(await states(other)).toEqual([['task khác', 'sent', 'unseen']]);

      // Opening the chat also counts as received.
      await post(room.designer, `/tasks/${room.taskId}/seen`).expect(204);
      await post(room.customer, `/tasks/${room.taskId}/seen`).expect(204);
      expect(await states(room)).toEqual([
        ['từ khách', 'received', 'seen'],
        ['từ designer', 'received', 'seen'],
      ]);
    });

    it('keeps the first time, and tells the writer live', async () => {
      const room = await takenTask();
      const { body: message } = await say(room, room.customer, 'Xong chưa?');
      const socket = io(url, {
        auth: { token: room.customer.token },
        transports: ['websocket'],
      });
      const events: unknown[] = [];
      socket.on(RECEIPT_EVENT, (event) => events.push(event));
      await new Promise<void>((resolve) => socket.on('connect', () => resolve()));

      const first = now;
      await post(room.designer, '/messages/received').expect(204);
      now = new Date(first.getTime() + 60_000);
      await post(room.designer, `/tasks/${room.taskId}/seen`).expect(204);
      await post(room.designer, `/tasks/${room.taskId}/seen`).expect(204);

      await waitFor(async () => events.length >= 2);
      expect(events).toEqual([
        {
          taskId: room.taskId,
          messages: [{ id: message.id, receivedAt: first.toISOString(), seenAt: null }],
        },
        {
          taskId: room.taskId,
          messages: [
            { id: message.id, receivedAt: first.toISOString(), seenAt: now.toISOString() },
          ],
        },
      ]);
      socket.disconnect();
    });

    it('marks nothing for a manager or a stranger', async () => {
      const room = await takenTask();
      await say(room, room.customer, 'Chào bạn');
      for (const role of ['ADMIN', 'CUSTOMER'] as const) {
        await post(await newUser(role), `/tasks/${room.taskId}/seen`).expect(403);
      }
      await post(await newUser('ADMIN'), '/messages/received').expect(403);
      expect(await states(room)).toEqual([['Chào bạn', 'sent', 'unseen']]);
    });
  });

  describe('samples and Agree', () => {
    it('shows a sample in chat, and only the designer can send one', async () => {
      const room = await takenTask();
      const fileId = await storedFile(room.designer.id);
      await post(room.customer, `/tasks/${room.taskId}/samples`, { fileId }).expect(403);

      const versionId = await sample(room);
      const res = await get(room.customer, `/tasks/${room.taskId}/messages`).expect(200);
      expect(res.body[0]).toMatchObject({ kind: 'SAMPLE', versionId });
      expect((await fetch(res.body[0].imageUrl)).status).toBe(200);
    });

    it('refuses a PDF as a sample', async () => {
      const room = await takenTask();
      await post(room.designer, `/tasks/${room.taskId}/samples`, {
        fileId: await storedFile(room.designer.id, 'application/pdf'),
      }).expect(400);
    });

    it('keeps samples out of the AI version list, and lets the customer see the workspace', async () => {
      const room = await takenTask();
      await sample(room);
      const res = await get(room.customer, `/design/sessions/${room.sessionId}/workspace`).expect(
        200,
      );
      expect(res.body.versions).toHaveLength(1);
      expect(res.body.versions[0].source).toBe('AI');
    });

    it('agrees only as the customer, and only to a sample of this task', async () => {
      const room = await takenTask();
      const other = await takenTask();
      const versionId = await sample(room);
      const foreign = await sample(other);
      const path = `/tasks/${room.taskId}/agree`;

      await post(room.designer, path, { versionId }).expect(403);
      await post(room.customer, path, { versionId: foreign }).expect(404);
      await post(room.customer, path, { versionId }).expect(204);

      const task = await prisma.task.findUniqueOrThrow({ where: { id: room.taskId } });
      expect(task.agreedVersionId).toBe(versionId);
    });

    it('agrees to an older sample too', async () => {
      const room = await takenTask();
      const first = await sample(room);
      await sample(room);
      await post(room.customer, `/tasks/${room.taskId}/agree`, { versionId: first }).expect(204);
    });

    it('cancels Agree and the final when a new sample arrives', async () => {
      const room = await finalRoom();
      await sample(room);
      const task = await prisma.task.findUniqueOrThrow({ where: { id: room.taskId } });
      expect(task).toMatchObject({
        agreedVersionId: null,
        agreedAt: null,
        finalVersionId: null,
        backDescription: null,
      });
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(409);
    });

    it('drops the final when the customer agrees to another sample', async () => {
      const room = await takenTask();
      const first = await sample(room);
      const second = await sample(room);
      await post(room.customer, `/tasks/${room.taskId}/agree`, { versionId: first }).expect(204);
      await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
        backDescription: 'Trơn',
      }).expect(201);

      await post(room.customer, `/tasks/${room.taskId}/agree`, { versionId: second }).expect(204);
      const task = await prisma.task.findUniqueOrThrow({ where: { id: room.taskId } });
      expect(task).toMatchObject({ agreedVersionId: second, finalVersionId: null });
    });
  });

  describe('the final', () => {
    it('needs a standing Agree', async () => {
      const room = await takenTask();
      await sample(room);
      const res = await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
        backDescription: 'Trơn',
      }).expect(409);
      expect(res.body.code).toBe('not-agreed');
      // The refused final leaves no image behind.
      expect(
        await prisma.designVersion.count({
          where: { sessionId: room.sessionId, source: 'DESIGNER' },
        }),
      ).toBe(1);
    });

    it('needs back content', async () => {
      const room = await agreedRoom();
      const res = await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
        backDescription: '   ',
      }).expect(400);
      expect(res.body.code).toBe('back-required');
    });

    it('takes no back content for a printed shirt, which has none', async () => {
      const room = await agreedRoom();
      const session = await prisma.designSession.findUniqueOrThrow({
        where: { id: room.sessionId },
      });
      const specs = session.specSnapshot as unknown as typeof SPECS;
      await prisma.designSession.update({
        where: { id: session.id },
        data: {
          specSnapshot: {
            ...specs,
            product: { id: 'printed-shirt', name: 'Áo in hình', shirtType: 'PRINTED' },
          },
        },
      });
      await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
      }).expect(201);
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);
      const views = await prisma.productView.findMany({ where: { sessionId: session.id } });
      expect(views.map((view) => view.type).sort()).toEqual(['CLOSE_UP', 'FRONT']);
    });

    it('takes a back image instead of a description, and shows it in chat', async () => {
      const room = await agreedRoom();
      const backFileId = await storedFile(room.designer.id);
      await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
        backFileId,
      }).expect(201);

      const res = await get(room.customer, `/tasks/${room.taskId}/messages`).expect(200);
      const final = res.body.at(-1);
      expect(final.kind).toBe('FINAL');
      expect(final.attachment.mimeType).toBe('image/png');

      const detail = await get(room.customer, `/tasks/${room.taskId}`).expect(200);
      expect(detail.body.backImageUrl).toEqual(expect.any(String));
      expect(detail.body.finalImageUrl).toEqual(expect.any(String));
    });

    it('can be sent again, and the newest counts', async () => {
      const room = await finalRoom();
      const res = await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
        backDescription: 'Bản mới',
      }).expect(201);
      const task = await prisma.task.findUniqueOrThrow({ where: { id: room.taskId } });
      expect(task).toMatchObject({
        finalVersionId: res.body.versionId,
        backDescription: 'Bản mới',
      });
    });
  });

  describe('Done', () => {
    it("needs Agree and the final, and only the task's designer can press it", async () => {
      const room = await agreedRoom();
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(409);

      await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
        backDescription: 'Trơn',
      }).expect(201);
      const stranger = await newUser('DESIGNER');
      await post(stranger, `/tasks/${room.taskId}/done`).expect(403);
      await post(room.customer, `/tasks/${room.taskId}/done`).expect(403);

      const designer = await prisma.designerProfile.findUniqueOrThrow({
        where: { id: room.designer.designerId },
      });
      expect(designer.state).toBe('BUSY');
    });

    it('ends the task, frees the designer and starts the views from the final', async () => {
      const room = await finalRoom();
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);

      const task = await prisma.task.findUniqueOrThrow({
        where: { id: room.taskId },
        include: { designer: true, session: true },
      });
      expect(task.status).toBe('DONE');
      expect(task.doneAt).toEqual(now);
      expect(task.designer!.state).toBe('FREE');
      expect(task.session.status).toBe('VIEWS');

      const views = await prisma.productView.findMany({ where: { sessionId: room.sessionId } });
      expect(views.map((view) => view.type).sort()).toEqual(['BACK', 'CLOSE_UP', 'FRONT']);
      expect(views.find((view) => view.type === 'FRONT')).toMatchObject({
        versionId: room.finalVersionId,
        status: 'APPROVED',
      });

      const job = await prisma.aiJob.findFirstOrThrow({
        where: { sessionId: room.sessionId, view: { type: 'BACK' } },
      });
      expect(job.customerId).toBe(room.customer.id);
      expect(job.parentVersionId).toBe(room.finalVersionId);
      expect(job.prompt).toContain('In chữ "ĐỘI A" ở lưng');
    });

    it("sends the designer's back image to the image API as a reference", async () => {
      const backFileId = crypto.randomUUID();
      const room = await agreedRoom();
      await prisma.fileObject.create({
        data: {
          id: backFileId,
          ownerId: room.designer.id,
          storageKey: `test/${backFileId}.png`,
          mimeType: 'image/png',
          size: 1,
          purpose: 'FINAL_DESIGN',
          status: 'READY',
        },
      });
      await post(room.designer, `/tasks/${room.taskId}/final`, {
        fileId: await storedFile(room.designer.id),
        backFileId,
      }).expect(201);
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);

      const job = await prisma.aiJob.findFirstOrThrow({
        where: { sessionId: room.sessionId, view: { type: 'BACK' } },
      });
      expect(job.referenceFileIds).toEqual([backFileId]);
    });

    it('cannot be pressed twice, and the chat closes', async () => {
      const room = await finalRoom();
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(409);
      await post(room.customer, `/tasks/${room.taskId}/messages`, { text: 'x' }).expect(409);
      await post(room.designer, `/tasks/${room.taskId}/samples`, {
        fileId: await storedFile(room.designer.id),
      }).expect(409);

      const list = await get(room.designer, '/designers/me/tasks').expect(200);
      expect(list.body.current).toEqual([]);
      expect(list.body.past[0].id).toBe(room.taskId);
      await get(room.customer, `/tasks/${room.taskId}/messages`).expect(200);
    });

    it('leaves a paused designer paused', async () => {
      const room = await finalRoom();
      await prisma.designerProfile.update({
        where: { id: room.designer.designerId },
        data: { state: 'PAUSED' },
      });
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);
      const designer = await prisma.designerProfile.findUniqueOrThrow({
        where: { id: room.designer.designerId },
      });
      expect(designer.state).toBe('PAUSED');
    });

    it('still finishes when the customer is out of credits, leaving the views to wait', async () => {
      const room = await finalRoom();
      await prisma.aiJob.createMany({
        data: Array.from({ length: 20 }, () => ({
          sessionId: room.sessionId,
          customerId: room.customer.id,
          kind: 'CREATE' as const,
          status: 'DONE' as const,
          prompt: 'x',
          createdAt: now,
        })),
      });
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);

      const views = await prisma.productView.findMany({ where: { sessionId: room.sessionId } });
      expect(views.filter((view) => view.status === 'PENDING')).toHaveLength(2);
      const designer = await prisma.designerProfile.findUniqueOrThrow({
        where: { id: room.designer.designerId },
      });
      expect(designer.state).toBe('FREE');
    });

    it('tells both people, so their pages move on', async () => {
      const room = await finalRoom();
      const socket = io(url, { auth: { token: room.customer.token }, transports: ['websocket'] });
      const events: { taskId: string }[] = [];
      socket.on(TASK_EVENT, (event) => events.push(event));
      await new Promise<void>((resolve) => socket.on('connect', () => resolve()));

      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);
      await waitFor(async () => events.length > 0);
      expect(events[0].taskId).toBe(room.taskId);
      socket.disconnect();
    });

    it('runs from the final to a locked product', async () => {
      const room = await finalRoom();
      await post(room.designer, `/tasks/${room.taskId}/done`).expect(204);

      const ready = (type: 'BACK' | 'CLOSE_UP') =>
        waitFor(() =>
          prisma.productView.findFirst({
            where: { sessionId: room.sessionId, type, status: 'READY' },
          }),
        );
      for (const view of [await ready('BACK'), await ready('CLOSE_UP')]) {
        await post(
          room.customer,
          `/design/sessions/${room.sessionId}/views/${view.id}/approve`,
        ).expect(200);
      }
      const workspace = await get(
        room.customer,
        `/design/sessions/${room.sessionId}/workspace`,
      ).expect(200);
      expect(workspace.body.views.every((view: { imageUrl: string }) => view.imageUrl)).toBe(true);

      const locked = await post(room.customer, `/design/sessions/${room.sessionId}/lock`).expect(
        201,
      );
      const product = await get(room.customer, `/design/locked-products/${locked.body.id}`).expect(
        200,
      );
      expect(product.body.source).toBe('DESIGNER');
      expect(product.body.views).toHaveLength(3);
      expect((await fetch(product.body.views[0].imageUrl)).status).toBe(200);
    });
  });
});
