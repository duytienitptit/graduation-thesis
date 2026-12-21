import { APIRequestContext, expect, test } from '@playwright/test';
import { API, auth, open, sessionWithImage, tokenFor } from './helpers';
import { CUSTOMER, DESIGNER } from './test-data';

const workspace = async (request: APIRequestContext, token: string, id: string) =>
  (await request.get(`${API}/design/sessions/${id}/workspace`, { headers: auth(token) })).json();

/** A waiting task on a printed shirt, made through the API as the customer. */
async function waitingTask(request: APIRequestContext, token: string) {
  const sessionId = await sessionWithImage(request, token);
  await expect
    .poll(async () => (await workspace(request, token, sessionId)).versions.length)
    .toBe(1);
  const { versions } = await workspace(request, token, sessionId);
  const res = await request.post(`${API}/design/sessions/${sessionId}/tasks`, {
    headers: auth(token),
    data: { versionId: versions[0].id, requirement: 'Mèo to hơn một chút' },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()).id as string;
}

test('a designer on another tab hears about a new task and a customer message', async ({
  browser,
  request,
}) => {
  const customerToken = await tokenFor(request, CUSTOMER.email);
  const designerToken = await tokenFor(request, DESIGNER.email);
  const designer = await open(browser, DESIGNER);

  // The browser's notices are recorded, and the test decides when the tab counts as hidden.
  await designer.addInitScript(() => {
    const shown: { title: string; body?: string }[] = [];
    const page = window as unknown as { __notices: typeof shown; __hidden: boolean };
    page.__notices = shown;
    page.__hidden = false;
    class RecordedNotification {
      static permission = 'default';
      static async requestPermission() {
        RecordedNotification.permission = 'granted';
        return 'granted';
      }
      onclick: (() => void) | null = null;
      constructor(title: string, options?: { body?: string }) {
        shown.push({ title, body: options?.body });
      }
      close() {}
    }
    Object.defineProperty(window, 'Notification', {
      value: RecordedNotification,
      configurable: true,
    });
    Object.defineProperty(document, 'visibilityState', {
      get: () => (page.__hidden ? 'hidden' : 'visible'),
      configurable: true,
    });
  });
  await designer.goto('/designer');
  await expect(designer.getByRole('heading', { name: 'Thông báo' })).toBeVisible();
  await designer.getByRole('button', { name: 'Bật thông báo' }).click();
  await expect(designer.getByTestId('notice-state')).toContainText('Đã bật.');
  await designer.screenshot({ path: 'test-results/designer-notices.png', fullPage: true });

  // Hidden tab: a new waiting task makes a notice and shows in the tab title.
  await designer.evaluate(() => {
    (window as unknown as { __hidden: boolean }).__hidden = true;
  });
  const taskId = await waitingTask(request, customerToken);
  const notices = () =>
    designer.evaluate(() => (window as unknown as { __notices: unknown[] }).__notices);
  await expect
    .poll(notices)
    .toContainEqual({ title: 'Task mới: Áo in hình', body: 'Mèo to hơn một chút' });
  await expect(designer).toHaveTitle(/^\(\d+\) /);

  // Once taken, a customer message makes a notice too; the designer's own message does not.
  expect(
    (
      await request.post(`${API}/tasks/${taskId}/take`, {
        data: { text: 'Mình sẽ hỗ trợ bạn.' },
        headers: auth(designerToken),
      })
    ).ok(),
  ).toBe(true);
  const say = (token: string, text: string) =>
    request.post(`${API}/tasks/${taskId}/messages`, { headers: auth(token), data: { text } });
  expect((await say(designerToken, 'Mình nhận nhé')).ok()).toBe(true);
  expect((await say(customerToken, 'Cảm ơn bạn')).ok()).toBe(true);
  await expect
    .poll(notices)
    .toContainEqual({ title: `${CUSTOMER.name} vừa nhắn tin`, body: 'Cảm ơn bạn' });
  expect(await notices()).not.toContainEqual(expect.objectContaining({ body: 'Mình nhận nhé' }));

  // Leave the designer Free for other tests.
  const closed = await request.post(`${API}/tasks/${taskId}/close`, {
    headers: auth(designerToken),
    data: { reason: 'Kết thúc bài kiểm tra' },
  });
  expect(closed.ok()).toBe(true);
});
