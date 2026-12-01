import { expect, test } from '@playwright/test';
import { CUSTOMER, PASSWORD } from './test-data';

// Step 11.4: a customer who does not know what to order starts from the gallery.
test('a customer picks a gallery template, answers the steps and gets a first AI image', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(CUSTOMER.email);
  await page.getByLabel('Mật khẩu').fill(PASSWORD);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/login');

  await page.goto('/gallery');
  await page.getByRole('button', { name: /Sọc dọc cổ điển/ }).click();
  await page.getByRole('button', { name: 'Tiếp tục thiết kế' }).click();
  await page.waitForURL(/\/design\/[0-9a-f-]+$/);

  // The gallery already chose the template, so the steps start at the print content.
  await expect(page.getByRole('heading', { name: 'Nội dung in' })).toBeVisible();

  // The team name is required: the step does not move on without it.
  await page.getByRole('button', { name: 'Tiếp theo' }).click();
  await expect(page.getByRole('heading', { name: 'Nội dung in' })).toBeVisible();
  await page.getByLabel('Tên đội là gì?').fill('FC E2E');

  // The template filled the logo and shirt details, so the customer can keep them and go on.
  const next = page.getByRole('button', { name: 'Tiếp theo' });
  const send = page.getByRole('button', { name: 'Gửi và tạo ảnh' });
  while (!(await send.isVisible())) await next.click();
  await expect(page.getByRole('heading', { name: 'Màu' })).toHaveCount(0);
  await send.click();

  await expect(page.getByAltText('Ảnh áo đang xem')).toBeVisible();
});
