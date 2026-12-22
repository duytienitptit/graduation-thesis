import { deflateSync } from 'node:zlib';
import { APIRequestContext, expect, Page, test } from '@playwright/test';
import { API, auth, open, orderAndLock, sessionWithImage, tokenFor } from './helpers';
import { CUSTOMER, DESIGNER } from './test-data';

/** A real PNG of one colour, so the browser shows it. */
function png(red: number, green: number, blue: number) {
  const size = 240;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (data: Buffer) => {
    let c = 0xffffffff;
    for (const byte of data) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.alloc(size * 3).map((_, index) => [red, green, blue][index % 3]),
  ]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: size }, () => row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const image = (name: string, red: number, green: number, blue: number) => ({
  name,
  mimeType: 'image/png',
  buffer: png(red, green, blue),
});

const pdf = {
  name: 'brief.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
};

const say = async (page: Page, text: string) => {
  await page.getByLabel('Tin nhắn', { exact: true }).last().fill(text);
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
};

/** The request or the hand-over, beside the designer's chat. */
const openPanel = (page: Page, name: 'Yêu cầu' | 'Bàn giao') =>
  page.getByRole('button', { name, exact: true }).click();

test('a task goes from the customer through a designer to a locked product', async ({
  browser,
  request,
}) => {
  const customerToken = await tokenFor(request, CUSTOMER.email);
  const sessionId = await sessionWithImage(request, customerToken);

  const customer = await open(browser, CUSTOMER);
  const designer = await open(browser, DESIGNER);
  await expect(designer.getByText('Bạn chưa có task nào.')).toBeVisible();

  await test.step('the customer asks for a designer', async () => {
    await customer.goto(`/design/${sessionId}`);
    await customer.getByRole('button', { name: 'Cần designer hỗ trợ' }).click();
    await customer.getByLabel('Bạn cần designer giúp gì?').fill('Làm con mèo dễ thương hơn');
    await customer.getByRole('button', { name: 'Gửi cho designer' }).click();
    // The request opens as a chat on the messages page, not inside the design page.
    await expect(customer).toHaveURL(/\/messages\?chat=[0-9a-f-]+$/);
    await expect(customer.getByTestId('task-waiting')).toBeVisible();
  });

  await test.step('the designer takes the task, and both pages update live', async () => {
    const workspace = await request.get(`${API}/design/sessions/${sessionId}/workspace`, {
      headers: auth(customerToken),
    });
    const { task } = await workspace.json();
    // The task appears in the waiting list without a reload; taking it opens it.
    const waiting = designer.getByTestId('waiting-tasks').getByRole('listitem').filter({
      hasText: 'Làm con mèo dễ thương hơn',
    });
    await waiting.getByRole('link').click();
    await expect(designer.getByAltText('Ảnh phiên bản đính kèm')).toBeVisible();
    await designer.getByLabel('Trả lời khách').fill('Chào bạn, mình xem mẫu rồi.');
    await designer.getByRole('button', { name: 'Gửi trả lời' }).click();
    await expect(
      customer.getByTestId('task-chat').getByText('Chào bạn, mình xem mẫu rồi.'),
    ).toBeVisible();
    await expect(designer).toHaveURL(new RegExp(`/designer/tasks/${task.id}$`));

    await expect(customer.getByTestId('task-waiting')).toHaveCount(0);
    await expect(customer.getByAltText('Ảnh phiên bản đính kèm')).toBeVisible();
    await openPanel(designer, 'Yêu cầu');
    await expect(designer.getByTestId('task-requirement')).toHaveText('Làm con mèo dễ thương hơn');
    await expect(designer.getByText('Một con mèo đội mũ')).toBeVisible();
    await expect(designer.getByAltText('Ảnh AI khách gửi')).toBeVisible();
  });

  await test.step('they chat and send files', async () => {
    await say(customer, 'Chào bạn, mèo to hơn nhé');
    await expect(
      designer.getByTestId('task-chat').getByText('Chào bạn, mèo to hơn nhé'),
    ).toBeVisible();

    await say(designer, 'Mình làm ngay');
    await expect(customer.getByTestId('task-chat').getByText('Mình làm ngay')).toBeVisible();

    await customer.getByTestId('chat-file').setInputFiles(pdf);
    await expect(designer.getByRole('link', { name: 'Mở tệp PDF' })).toBeVisible();

    await designer.reload();
    await expect(
      designer.getByTestId('task-chat').getByText('Chào bạn, mèo to hơn nhé'),
    ).toBeVisible();
  });

  await test.step('Enter sends one message, also from a Vietnamese keyboard', async () => {
    const box = customer.getByLabel('Tin nhắn', { exact: true }).last();
    const sent = customer.getByTestId('message-TEXT');
    const before = await sent.count();

    // The keyboard's Enter arrives twice: once to finish the word, then as a real Enter.
    await box.fill('Bạn ơi');
    await box.evaluate((element) => {
      for (const isComposing of [true, false]) {
        element.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            isComposing,
            bubbles: true,
            cancelable: true,
          }),
        );
      }
    });
    await expect(box).toHaveValue('');

    // A second Enter before the first message is sent.
    await box.fill('Mèo đội mũ đỏ nhé');
    await box.evaluate((element) => {
      for (let press = 0; press < 2; press++) {
        element.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
      }
    });
    await expect(box).toHaveValue('');

    await customer.reload();
    await expect(sent.filter({ hasText: 'Mèo đội mũ đỏ nhé' }).first()).toBeVisible();
    await expect(sent).toHaveCount(before + 2);
  });

  await test.step('the last message says sent, received or seen', async () => {
    const status = customer.getByTestId('message-status');
    const chat = designer.url();
    await expect(status).toHaveText('Đã xem');

    // Away from the website, then on another page of it, then back in the chat.
    await designer.goto('about:blank');
    await say(customer, 'Bạn còn đó không?');
    await expect(customer.getByTestId('task-chat').getByText('Bạn còn đó không?')).toBeVisible();
    await expect(status).toHaveText('Đã gửi');
    await designer.goto('/designer');
    await expect(status).toHaveText('Đã nhận');
    await say(customer, 'Nhắn mình nhé');
    await expect(customer.getByTestId('task-chat').getByText('Nhắn mình nhé')).toBeVisible();
    await expect(status).toHaveText('Đã nhận');
    await designer.goto(chat);
    await expect(status).toHaveText('Đã xem');

    await customer.reload();
    await expect(status).toHaveText('Đã xem');
    await customer.screenshot({ path: 'test-results/customer-receipts.png', fullPage: true });
  });

  await test.step('nothing can finish before the customer agrees', async () => {
    await openPanel(designer, 'Bàn giao');
    await expect(designer.getByTestId('final-hint')).toBeVisible();
    await expect(designer.getByRole('button', { name: 'Hoàn thành', exact: true })).toBeDisabled();
  });

  await test.step('the designer sends a sample and the customer agrees', async () => {
    // On a wide screen the chat stays open beside the panel.
    await designer.getByTestId('chat-sample').setInputFiles(image('mau.png', 214, 36, 110));
    const sample = customer.getByTestId('message-SAMPLE');
    await expect(sample.getByAltText('Ảnh mẫu')).toBeVisible();
    await sample.getByRole('button', { name: 'Đồng ý mẫu này' }).click();
    await expect(designer.getByText('Khách đã đồng ý mẫu này')).toBeVisible();
    await expect(customer.getByText('Bạn đã đồng ý một mẫu.')).toBeVisible();
  });

  await test.step('the task page fits a phone', async () => {
    await designer.setViewportSize({ width: 375, height: 812 });
    const overflow = await designer.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    await designer.screenshot({ path: 'test-results/designer-phone.png', fullPage: true });
    await designer.setViewportSize({ width: 1280, height: 900 });
  });

  await test.step('a printed shirt needs only the final image, then "Done" opens', async () => {
    await designer.getByTestId('final-image').setInputFiles(image('cuoi.png', 31, 63, 209));
    const send = designer.getByRole('button', { name: 'Gửi bản cuối' });
    await expect(designer.getByLabel('Mô tả mặt sau')).toHaveCount(0);
    await send.click();

    await expect(customer.getByTestId('message-FINAL').getByAltText('Bản cuối')).toBeVisible();
    // The newest message is in view, even though images grew the list after it rendered.
    await expect(customer.getByTestId('message-FINAL').getByAltText('Bản cuối')).toBeInViewport();

    await designer.getByRole('button', { name: 'Hoàn thành', exact: true }).click();
    await designer.screenshot({ path: 'test-results/designer-before-done.png', fullPage: true });
    await customer.screenshot({ path: 'test-results/customer-chat.png', fullPage: true });
    await designer.getByRole('button', { name: 'Xác nhận hoàn thành' }).click();
    await expect(
      designer.getByRole('status').filter({ hasText: 'Task đã hoàn thành.' }),
    ).toBeVisible();
  });

  await test.step('the customer goes from the chat to the views', async () => {
    await customer.getByRole('link', { name: 'Xem thiết kế' }).click();
    const front = customer.getByTestId('view-FRONT');
    await expect(front.getByText('Đã duyệt')).toBeVisible();
    await expect(front.getByAltText('Mặt trước')).toBeVisible();

    await expect(customer.getByTestId('view-BACK')).toHaveCount(0);
    const closeUp = customer.getByTestId('view-CLOSE_UP');
    await closeUp.getByRole('button', { name: 'Duyệt' }).click();
    await expect(closeUp.getByText('Đã duyệt')).toBeVisible();

    await orderAndLock(customer);
    await customer.screenshot({ path: 'test-results/customer-locked.png', fullPage: true });
  });

  await test.step('the locked product and the designer are as they should be', async () => {
    const workspace = await request.get(`${API}/design/sessions/${sessionId}/workspace`, {
      headers: auth(customerToken),
    });
    const { lockedProductId } = await workspace.json();
    const locked = await (
      await request.get(`${API}/design/locked-products/${lockedProductId}`, {
        headers: auth(customerToken),
      })
    ).json();
    expect(locked.source).toBe('DESIGNER');
    expect(locked.views.map((view: { type: string }) => view.type).sort()).toEqual([
      'CLOSE_UP',
      'FRONT',
    ]);

    await designer.goto('/designer');
    await expect(designer.getByText('Rảnh')).toBeVisible();
    await expect(designer.getByTestId('past-tasks').getByRole('link')).toHaveCount(1);
    await designer.screenshot({ path: 'test-results/designer-area.png', fullPage: true });
  });
});

async function workspaceOf(request: APIRequestContext, token: string, sessionId: string) {
  const res = await request.get(`${API}/design/sessions/${sessionId}/workspace`, {
    headers: auth(token),
  });
  return res.json();
}

test('a customer asks a designer from the questions, before any AI image', async ({
  browser,
  request,
}) => {
  const customer = await open(browser, CUSTOMER);
  await customer.goto('/studio?mau=trend-24-tra-sua-truoc-da');
  await expect(customer.getByText('Màu áo: Trắng')).toBeVisible();
  await customer.setViewportSize({ width: 375, height: 812 });
  const overflow = await customer.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await customer.screenshot({ path: 'test-results/ask-designer-phone.png' });
  await customer.setViewportSize({ width: 1280, height: 900 });
  await customer.screenshot({ path: 'test-results/ask-designer.png' });
  await customer.getByRole('button', { name: 'Nhờ designer', exact: true }).click();

  // The studio opens on the request form, and nothing went to the AI.
  await expect(customer).toHaveURL(/\/design\/[0-9a-f-]+\?buoc=1$/);
  await customer.getByLabel('Bạn cần designer giúp gì?').fill('Vẽ capybara từ đầu');
  await customer.screenshot({ path: 'test-results/ask-designer-form.png' });
  const sessionId = new URL(customer.url()).pathname.split('/').pop()!;
  await customer.getByRole('button', { name: 'Gửi cho designer' }).click();
  await expect(customer.getByTestId('task-waiting')).toBeVisible();
  // The customer writes before anyone has taken the task.
  await say(customer, 'Mình cần trước thứ Sáu');
  await expect(customer.getByTestId('message-status')).toHaveText('Đã gửi');
  await customer.screenshot({ path: 'test-results/waiting-chat.png', fullPage: true });
  await customer.setViewportSize({ width: 375, height: 812 });
  await customer.screenshot({ path: 'test-results/waiting-chat-phone.png', fullPage: true });
  await customer.setViewportSize({ width: 1280, height: 900 });
  const token = await tokenFor(request, CUSTOMER.email);
  const { task, latestJob } = await workspaceOf(request, token, sessionId);
  expect(latestJob).toBeNull();

  // The designer sees the template's picture, and the two can chat.
  const designer = await open(browser, DESIGNER);
  await designer
    .getByTestId('waiting-tasks')
    .getByRole('listitem')
    .filter({ hasText: 'Vẽ capybara từ đầu' })
    .getByRole('link')
    .click();
  await designer.getByLabel('Trả lời khách').fill('Mình có thể thiết kế mẫu này.');
  await designer.getByLabel('Trả lời khách').press('Enter');
  await openPanel(designer, 'Yêu cầu');
  await expect(designer.getByAltText('Mẫu khách chọn')).toBeVisible();
  await expect(designer.getByTestId('task-chat').getByText('Mình cần trước thứ Sáu')).toBeVisible();
  await expect(customer.getByTestId('message-status')).toHaveText('Đã xem');
  await say(customer, 'Chào bạn, mình muốn áo trắng');
  await expect(
    designer.getByTestId('task-chat').getByText('Chào bạn, mình muốn áo trắng'),
  ).toBeVisible();

  // Leave the designer Free for other tests.
  const closed = await request.post(`${API}/tasks/${task.id}/close`, {
    headers: auth(await tokenFor(request, DESIGNER.email)),
    data: { reason: 'Kết thúc bài kiểm tra' },
  });
  expect(closed.ok()).toBe(true);
});

/** The customer chose the AI image, and the AI made the close-up. */
async function sessionAtViews(request: APIRequestContext, token: string) {
  const sessionId = await sessionWithImage(request, token);
  await expect
    .poll(async () => (await workspaceOf(request, token, sessionId)).versions.length)
    .toBe(1);
  const { versions } = await workspaceOf(request, token, sessionId);
  const chosen = await request.post(`${API}/design/sessions/${sessionId}/main-image`, {
    headers: auth(token),
    data: { versionId: versions[0].id },
  });
  expect(chosen.ok()).toBe(true);
  await expect
    .poll(async () =>
      (await workspaceOf(request, token, sessionId)).views
        .map((view: { status: string }) => view.status)
        .sort()
        .join(),
    )
    .toBe('APPROVED,READY');
  return sessionId;
}

async function claimLatest(
  request: APIRequestContext,
  tokens: { customer: string; designer: string },
  taskId: string,
) {
  const claimed = await request.post(`${API}/tasks/${taskId}/take`, {
    data: { text: 'Mình sẽ hỗ trợ bạn.' },
    headers: auth(tokens.designer),
  });
  expect(claimed.ok()).toBe(true);
}

test('a designer redoes one view, and the customer approves it and locks', async ({
  browser,
  request,
}) => {
  const tokens = {
    customer: await tokenFor(request, CUSTOMER.email),
    designer: await tokenFor(request, DESIGNER.email),
  };
  const sessionId = await sessionAtViews(request, tokens.customer);
  const customer = await open(browser, CUSTOMER);
  const designer = await open(browser, DESIGNER);
  await customer.goto(`/design/${sessionId}`);

  const closeUp = customer.getByTestId('view-CLOSE_UP');
  // "Tạo lại" asks what to change; with a note the AI edits this view's image.
  const before = await closeUp.getByRole('img').getAttribute('src');
  await closeUp.getByRole('button', { name: 'Tạo lại' }).click();
  const redo = customer.getByTestId('view-redo-CLOSE_UP');
  await redo.getByLabel('Viết bạn muốn sửa gì').fill('Chụp gần hơn một chút');
  await redo.getByRole('button', { name: 'Sửa góc này' }).click();
  await expect(closeUp.getByRole('img')).not.toHaveAttribute('src', before!);

  await expect(
    customer.getByTestId('view-FRONT').getByRole('button', { name: 'Nhờ designer' }),
  ).toHaveCount(0);
  await closeUp.getByRole('button', { name: 'Nhờ designer' }).click();
  await closeUp.getByLabel('Góc này cần sửa gì?').fill('Hình in bị mờ');
  await closeUp.getByRole('button', { name: 'Gửi cho designer' }).click();
  await expect(customer).toHaveURL(/\/messages\?chat=[0-9a-f-]+$/);
  await customer.getByRole('link', { name: 'Xem thiết kế' }).click();
  await expect(closeUp.getByText('Đang tìm designer')).toBeVisible();
  await expect(customer.getByRole('button', { name: 'Tiếp tục: Số lượng và size' })).toBeDisabled();

  const { views } = await workspaceOf(request, tokens.customer, sessionId);
  const viewTask = views.find((view: { type: string }) => view.type === 'CLOSE_UP').task;
  await claimLatest(request, tokens, viewTask.id);
  await expect(closeUp.getByText('Designer đang làm góc này')).toBeVisible();

  await designer.goto(`/designer/tasks/${viewTask.id}`);
  await expect(designer.getByText('Chỉ làm một góc: ảnh cận logo hoặc hình in.')).toBeVisible();
  await say(designer, 'Mình làm nét lại nhé');
  await closeUp.getByRole('link', { name: 'Mở tin nhắn' }).click();
  await expect(customer.getByTestId('task-chat').getByText('Mình làm nét lại nhé')).toBeVisible();
  await customer.screenshot({ path: 'test-results/view-task-open.png', fullPage: true });

  // An attached image asks what it is for; a sample can be approved in the chat.
  await designer.getByTestId('chat-file').setInputFiles(image('can-canh.png', 15, 27, 61));
  await designer.getByRole('button', { name: 'Ảnh mẫu để khách duyệt' }).click();
  await customer.getByRole('button', { name: 'Duyệt ảnh này' }).click();
  await customer.getByRole('button', { name: 'Duyệt ảnh', exact: true }).click();
  await expect(
    designer.getByRole('status').filter({ hasText: 'Task đã hoàn thành.' }),
  ).toBeVisible();

  await customer.getByRole('link', { name: 'Tiếp tục thiết kế' }).click();
  await expect(closeUp.getByText('Designer đang làm góc này')).toHaveCount(0);
  await expect(closeUp.getByText('Đã duyệt')).toBeVisible();
  await orderAndLock(customer);

  const { lockedProductId } = await workspaceOf(request, tokens.customer, sessionId);
  const locked = await (
    await request.get(`${API}/design/locked-products/${lockedProductId}`, {
      headers: auth(tokens.customer),
    })
  ).json();
  const lockedCloseUp = locked.views.find((view: { type: string }) => view.type === 'CLOSE_UP');
  expect(lockedCloseUp.source).toBe('DESIGNER');
  await customer.screenshot({ path: 'test-results/view-task-locked.png', fullPage: true });

  // Step 2 of a locked design only shows its list: nothing tries to save it again.
  const rosterSaves: string[] = [];
  customer.on('request', (req) => {
    if (req.method() === 'PUT' && req.url().endsWith(`/design/sessions/${sessionId}/roster`))
      rosterSaves.push(req.url());
  });
  await customer.goto(`/design/${sessionId}?buoc=2`);
  const lockedList = customer.getByTestId('locked-order-list');
  await expect(lockedList.getByText('Size M: 2')).toBeVisible();
  await expect(lockedList.getByRole('spinbutton')).toHaveCount(0);
  await customer.waitForTimeout(1000);
  expect(rosterSaves).toEqual([]);
  await lockedList.getByRole('button', { name: 'Tiếp tục: Duyệt và chốt' }).click();
  await expect(customer).toHaveURL(/\?buoc=3$/);

  // Pages of another role say so instead of staying empty.
  await designer.goto('/designs');
  await expect(designer.getByText('Tài khoản của bạn không có quyền xem trang này.')).toBeVisible();
  await customer.goto('/designer');
  await expect(customer.getByText('Tài khoản của bạn không có quyền xem trang này.')).toBeVisible();
});

test('a designer closes a task with a reason, and the customer can go on with AI', async ({
  browser,
  request,
}) => {
  const tokens = {
    customer: await tokenFor(request, CUSTOMER.email),
    designer: await tokenFor(request, DESIGNER.email),
  };
  const sessionId = await sessionWithImage(request, tokens.customer);
  const customer = await open(browser, CUSTOMER);
  const designer = await open(browser, DESIGNER);

  await customer.goto(`/design/${sessionId}`);
  await customer.getByRole('button', { name: 'Cần designer hỗ trợ' }).click();
  await customer.getByLabel('Bạn cần designer giúp gì?').fill('Đổi màu nền');
  await customer.getByRole('button', { name: 'Gửi cho designer' }).click();
  await expect(customer.getByTestId('task-waiting')).toBeVisible();
  // The customer may cancel at once, until a designer takes it.
  await expect(
    customer.getByTestId('task-waiting').getByRole('button', { name: 'Hủy yêu cầu' }),
  ).toBeVisible();

  const { task } = await workspaceOf(request, tokens.customer, sessionId);
  await claimLatest(request, tokens, task.id);
  await designer.goto(`/designer/tasks/${task.id}`);

  await openPanel(designer, 'Bàn giao');
  await designer.getByText('Khách không phản hồi? Đóng task').click();
  await designer.getByLabel('Lý do đóng').fill('Khách không trả lời sau 3 ngày');
  await designer.getByRole('button', { name: 'Đóng task' }).click();
  await designer.getByRole('button', { name: 'Xác nhận đóng task' }).click();
  await expect(
    designer.getByText('Task đã đóng. Lý do: Khách không trả lời sau 3 ngày'),
  ).toBeVisible();

  await customer.getByRole('link', { name: 'Xem thiết kế' }).click();
  await expect(
    customer.getByText('Designer đã đóng yêu cầu với lý do: "Khách không trả lời sau 3 ngày".'),
  ).toBeVisible();
  await expect(customer.getByRole('button', { name: 'Sửa bằng AI' })).toBeVisible();
  await expect(customer.getByRole('button', { name: 'Cần designer hỗ trợ' })).toBeVisible();
  await customer.screenshot({ path: 'test-results/customer-after-close.png', fullPage: true });

  await designer.goto('/designer');
  await expect(designer.getByText('Rảnh')).toBeVisible();
});
