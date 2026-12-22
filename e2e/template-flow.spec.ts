import { expect, test } from '@playwright/test';
import { CUSTOMER, PASSWORD } from './test-data';

test('personalizes a printed gallery sample in the studio and generates the first image', async ({
  page,
}) => {
  await page.goto('/gallery');
  await page.getByRole('link', { name: /Mai tính/ }).click();
  await expect(page.getByRole('navigation', { name: 'Các bước đặt áo' })).toBeVisible();

  // A template asks only for the shirt colour, and starts on the one in its picture.
  await expect(page.getByText('Mẫu: Mai tính')).toBeVisible();
  await expect(page.getByText('Màu áo: Đen')).toBeVisible();
  await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0);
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
  await expect(page.getByText('Mẫu: Mai tính')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Trắng', exact: true })).toHaveAttribute(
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

  // The AI draws the words of a print, so the note says they can be wrong. "Vẽ lại chữ" needs
  // the spelling, which is known only for words in quotes on the customer's own print.
  await expect(page.getByTestId('ai-text-note')).toContainText('AI có thể vẽ sai chữ hoặc dấu.');
  await expect(page.getByTestId('redraw-text')).toHaveCount(0);
  // The print itself is not edited: the picture is made again, or a designer helps.
  await expect(page.getByTestId('remake-image')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sửa bằng AI' })).toHaveCount(0);
});
