import { expect, test } from '@playwright/test';

test('the gallery filters kits, clears the filters, and keeps them after going back', async ({
  page,
}) => {
  await page.goto('/gallery');
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Lọc theo dịp' })).toHaveCount(0);

  await page.getByRole('tab', { name: /^Đội tuyển & CLB/ }).click();
  const colours = page.getByRole('group', { name: 'Lọc theo màu' });
  const white = colours.getByRole('button', { name: 'Trắng' });
  await white.click();
  await expect(page).toHaveURL(/\/gallery\?loai=national&mausac=white$/);

  // Back from a kit's page, the filters are still there.
  await page.locator('a[href^="/gallery/"]').first().click();
  await expect(page).toHaveURL(/\/gallery\/[^?]+$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/gallery\?loai=national&mausac=white$/);
  await expect(white).toHaveAttribute('aria-pressed', 'true');

  await colours.getByRole('button', { name: 'Mọi màu' }).click();
  await expect(page).toHaveURL(/\/gallery\?loai=national$/);
});
