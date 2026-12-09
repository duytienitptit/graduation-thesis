import { expect, test } from '@playwright/test';
import { CUSTOMER, PASSWORD } from './test-data';

test('personalizes a printed gallery sample in the studio and generates the first image', async ({
  page,
}) => {
  await page.goto('/gallery');
  await page.getByRole('link', { name: /Capybara Chill Đi/ }).click();
  await expect(page.getByRole('navigation', { name: 'Các bước đặt áo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Capybara Chill Đi' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('price-from')).toContainText('Giá từ');

  await page.getByRole('button', { name: 'Giữa ngực', exact: true }).click();
  await page.getByRole('button', { name: 'Trắng', exact: true }).click();
  await expect(page.getByText('Đã đủ thông tin để tạo mẫu.')).toBeVisible();

  await page.getByRole('button', { name: 'Đăng nhập để tạo mẫu' }).click();
  const login = page.getByRole('group', { name: 'Đăng nhập để tạo mẫu' });
  await login.getByLabel('Email').fill(CUSTOMER.email);
  await login.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD);
  await login.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

  await page.getByRole('button', { name: 'Tạo mẫu đầu tiên' }).click();
  await expect(page).toHaveURL(/\/design\/[0-9a-f-]+\?buoc=1$/);
  await expect(page.getByAltText('Ảnh áo đang xem')).toBeVisible();

  // The browser's back button returns to the questions, answered, and forward to the studio.
  await page.goBack();
  await expect(page).toHaveURL(/\?buoc=cau-hoi$/);
  await expect(page.getByText('Đây là câu trả lời của thiết kế này.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Capybara Chill Đi' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goForward();
  await expect(page.getByAltText('Ảnh áo đang xem')).toBeVisible();

  // So does the studio's own back button; "Quay lại thiết kế" comes back without a new design.
  await page.getByRole('button', { name: 'Quay lại câu hỏi' }).click();
  await expect(page).toHaveURL(/\?buoc=cau-hoi$/);
  await page.getByRole('button', { name: 'Quay lại thiết kế' }).click();
  await expect(page).toHaveURL(/\?buoc=1$/);
  await expect(page.getByAltText('Ảnh áo đang xem')).toBeVisible();

  // "CHILL ĐI" is drawn by the AI: the note says it can be wrong, and "Vẽ lại chữ" makes
  // a new version that redraws only the text.
  await expect(page.getByTestId('ai-text-note')).toContainText('AI có thể vẽ sai chữ hoặc dấu.');
  await page.getByTestId('redraw-text').click();
  await expect(page.getByRole('button', { name: 'Xem phiên bản 2' })).toBeVisible();
  await expect(page.getByText('Vẽ lại chữ', { exact: true }).last()).toBeVisible();
});
