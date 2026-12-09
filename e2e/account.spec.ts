import { expect, test } from '@playwright/test';
import { open } from './helpers';
import { createCustomer, PASSWORD } from './test-data';

test('a customer changes the password from the account page and logs in again with it', async ({
  browser,
}) => {
  const person = { email: `doimk-${Date.now().toString(36)}@e2e.test`, name: 'Khách Đổi Mật Khẩu' };
  await createCustomer(person.email, person.name);
  const page = await open(browser, person);

  await page
    .getByRole('link', { name: /Khách Đổi Mật Khẩu/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByText(person.email)).toBeVisible();

  const form = page.getByTestId('password-form');
  const newPassword = 'mat-khau-moi-e2e-456';
  await form.getByLabel('Mật khẩu hiện tại').fill('khong-dung-dau-123');
  await form.getByLabel('Mật khẩu mới', { exact: true }).fill(newPassword);
  await form.getByLabel('Nhập lại mật khẩu mới').fill(newPassword);
  await form.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await expect(form.getByRole('alert')).toHaveText('Mật khẩu hiện tại không đúng.');

  await form.getByLabel('Mật khẩu hiện tại').fill(PASSWORD);
  await form.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await page.waitForURL(/\/login\?doi-mat-khau=1/);
  await expect(page.getByRole('status')).toContainText('Đã đổi mật khẩu');

  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/login');
});
