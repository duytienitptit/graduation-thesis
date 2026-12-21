import { expect, test } from '@playwright/test';

test('the gallery finds templates by name without marks and by occasion, and keeps the filters', async ({
  page,
}) => {
  await page.goto('/gallery');
  const search = page.getByRole('searchbox', { name: 'Tìm mẫu theo tên' });
  const ramen = page.getByRole('link', { name: /Mèo đen ăn mì Ramen/ });
  const capybara = page.getByRole('link', { name: /Capybara Chill Đi/ });
  await expect(capybara).toBeVisible();

  // Typed without Vietnamese marks.
  await search.fill('meo den ramen');
  await expect(ramen).toBeVisible();
  await expect(capybara).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Đội tuyển & CLB (0)' })).toBeVisible();
  await expect(page).toHaveURL(/\/gallery\?tim=meo\+den\+ramen$/);

  // That template is not for companies.
  const occasions = page.getByRole('group', { name: 'Lọc theo dịp' });
  await occasions.getByRole('button', { name: 'Công ty' }).click();
  await expect(page.getByText('Không có mẫu nào khớp.')).toBeVisible();
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click();
  await expect(capybara).toBeVisible();
  await expect(search).toHaveValue('');
  await expect(page).toHaveURL(/\/gallery$/);

  // Back from the studio, the filters are still there.
  await occasions.getByRole('button', { name: 'Bạn bè' }).click();
  await page.getByRole('tab', { name: /^Áo in hình/ }).click();
  await search.fill('ramen');
  await ramen.click();
  await expect(page).toHaveURL(/\/studio\?mau=printed-02-neko-ramen/);
  await page.goBack();
  await expect(page).toHaveURL(/\/gallery\?loai=PRINTED&tim=ramen&dip=friends$/);
  await expect(page.getByRole('searchbox', { name: 'Tìm mẫu theo tên' })).toHaveValue('ramen');
  await expect(occasions.getByRole('button', { name: 'Bạn bè' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('tab', { name: /^Áo in hình/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('link', { name: /Mèo đen ăn mì Ramen/ })).toBeVisible();
});
