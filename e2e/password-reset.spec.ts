import { expect, test } from '@playwright/test';
import { API, open } from './helpers';
import { ADMIN, createCustomer, createResetToken, PASSWORD } from './test-data';

const newPerson = (name: string) => ({
  email: `quenmk-${Date.now().toString(36)}@e2e.test`,
  name,
});

test('a customer who forgot the password asks for a link and sets a new one', async ({ page }) => {
  const person = newPerson('Khách Quên Mật Khẩu');
  await createCustomer(person.email, person.name);

  await page.goto('/login');
  await page.getByLabel('Email').fill(person.email);
  await page.getByRole('button', { name: 'Quên mật khẩu?' }).click();
  await expect(page.getByLabel('Email')).toHaveValue(person.email);
  await page.getByRole('button', { name: 'Gửi link đặt lại' }).click();
  await expect(page.getByRole('status')).toContainText(person.email);

  const link = `/login/reset#${await createResetToken(person.email)}`;
  const newPassword = 'mat-khau-dat-lai-789';
  await page.goto(link);
  const form = page.getByTestId('reset-form');
  await form.getByLabel('Mật khẩu mới', { exact: true }).fill(newPassword);
  await form.getByLabel('Nhập lại mật khẩu mới').fill(newPassword);
  await form.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await page.waitForURL(/\/login\?doi-mat-khau=1/);

  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/login');

  // The link worked once; now it offers a new one.
  await page.goto(link);
  await form.getByLabel('Mật khẩu mới', { exact: true }).fill(PASSWORD);
  await form.getByLabel('Nhập lại mật khẩu mới').fill(PASSWORD);
  await form.getByRole('button', { name: 'Lưu mật khẩu mới' }).click();
  await expect(page.getByRole('link', { name: 'Gửi link mới' })).toBeVisible();
});

test('a manager finds an account and sets a temporary password', async ({ browser, request }) => {
  const person = newPerson('Khách Gọi Cửa Hàng');
  await createCustomer(person.email, person.name);
  const page = await open(browser, ADMIN);
  await page.goto('/admin/users');

  const search = page.getByRole('searchbox', { name: 'Tìm tài khoản theo tên hoặc email' });
  await search.fill(ADMIN.email);
  await search.press('Enter');
  const row = (email: string) => page.getByRole('row').filter({ hasText: email });
  // Their own password is changed on the account page instead.
  await expect(page.getByRole('row')).toHaveCount(2);
  await expect(row(ADMIN.email).getByRole('button')).toHaveText(['Sửa']);

  await search.fill(person.email);
  await search.press('Enter');
  await row(person.email).getByRole('button', { name: 'Đặt lại mật khẩu' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Mật khẩu tạm').fill('mat-khau-tam-e2e');
  await dialog.getByRole('button', { name: 'Đặt mật khẩu tạm' }).click();
  await expect(dialog.getByRole('status')).toContainText(person.name);

  const login = (password: string) =>
    request.post(`${API}/auth/login`, { data: { email: person.email, password } });
  expect((await login(PASSWORD)).status()).toBe(401);
  expect((await login('mat-khau-tam-e2e')).status()).toBe(200);
});
