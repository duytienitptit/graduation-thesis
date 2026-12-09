import { APIRequestContext, Browser, expect, Page } from '@playwright/test';
import { API_PORT } from '../playwright.config';
import { PASSWORD } from './test-data';

export const API = `http://localhost:${API_PORT}`;

/** Steps 2 and 3 of the studio: keep the session's 2 shirts in size M, then lock the product. */
export async function orderAndLock(customer: Page) {
  await customer.getByRole('button', { name: 'Tiếp tục: Số lượng và size' }).click();
  await expect(customer.getByLabel('Số áo size M')).toHaveValue('2');
  await customer.getByRole('button', { name: 'Tiếp tục: Duyệt và chốt' }).click();
  // Each step is a history entry: the browser's back and forward move between them.
  await expect(customer).toHaveURL(/\?buoc=3$/);
  await customer.goBack();
  await expect(customer.getByLabel('Số áo size M')).toBeVisible();
  await customer.goForward();
  await customer.getByRole('button', { name: 'Chốt sản phẩm' }).click();
  await customer.getByRole('button', { name: 'Chốt sản phẩm' }).click();
  // Locking opens the deposit page.
  await expect(customer).toHaveURL(/\/design\/[^/]+\/dat-coc$/);
  await expect(customer.getByTestId('order-form')).toBeVisible();
}

/** Logs in through the API and keeps the session token from its cookie, to send as Bearer. */
export async function tokenFor(request: APIRequestContext, email: string) {
  const res = await request.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  expect(res.ok()).toBe(true);
  const cookie = res
    .headersArray()
    .find(
      (header) => header.name.toLowerCase() === 'set-cookie' && header.value.startsWith('session='),
    );
  return cookie!.value.split(';')[0].slice('session='.length);
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Questions and the first AI image come before this flow, so they are set up directly. */
export async function sessionWithImage(request: APIRequestContext, token: string) {
  const headers = auth(token);
  const session = await (
    await request.post(`${API}/design/sessions`, {
      headers,
      data: {
        productId: 'printed-shirt',
        colourId: 'white',
        materialId: 'cotton',
        size: 'M',
        quantity: 2,
      },
    })
  ).json();

  const answers = {
    main_image: 'Một con mèo đội mũ',
    image_style: 'cartoon',
    print_placement: 'large-centre-chest',
    back_print: 'plain',
    template: 'none',
    theme: 'animals',
    occasion: 'personal',
    style: 'minimal',
    has_text: 'no',
  };
  const saved = await request.put(`${API}/design/sessions/${session.id}/answers`, {
    headers,
    data: { answers },
  });
  expect(saved.ok()).toBe(true);
  const submitted = await request.post(`${API}/design/sessions/${session.id}/answers/submit`, {
    headers,
  });
  expect(submitted.ok()).toBe(true);
  const created = await request.post(`${API}/design/sessions/${session.id}/images`, { headers });
  expect(created.ok()).toBe(true);
  return session.id as string;
}

/** Logs in through the real login screen, in a browser of its own. */
export async function open(browser: Browser, person: { email: string }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/login');
  return page;
}
