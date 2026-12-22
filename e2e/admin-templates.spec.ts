import { expect, test } from '@playwright/test';
import { open } from './helpers';
import { ADMIN } from './test-data';

// A 1 × 1 PNG; the API turns it into the WebP the gallery shows.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('a manager adds a template that customers then see in the gallery, and hides it again', async ({
  browser,
}) => {
  const name = `Mẫu E2E ${Date.now().toString(36)}`;
  const admin = await open(browser, ADMIN);
  await admin.goto('/admin/templates');
  await admin.getByRole('button', { name: 'Thêm mẫu' }).click();

  const form = admin.getByRole('dialog');
  await form.getByLabel('Tên mẫu *').fill(name);
  await form.getByLabel('Dòng phụ trên thẻ').fill('Robot · Minh họa giữa ngực');
  await form.getByLabel('Loại áo').selectOption('PRINTED');
  // A printed shirt has one picture; only team kits ask for the back too.
  await form
    .locator('input[type=file]')
    .setInputFiles({ name: 'mau.png', mimeType: 'image/png', buffer: PNG });
  await form.getByLabel('Phong cách').selectOption('cute');
  await form.getByText('Bạn bè', { exact: true }).click();
  await form.getByLabel('Màu áo trong ảnh *').selectOption('black');
  await form
    .getByLabel('Mô tả cho AI *')
    .fill('A small test robot holding a paper lantern, with no text.');
  await form.getByRole('button', { name: 'Thêm mẫu' }).click();
  await expect(form).toBeHidden();

  const card = admin.getByTestId('admin-template').filter({ hasText: name });
  await expect(card).toBeVisible();
  await expect(card.getByText('Dễ thương · Bạn bè')).toBeVisible();

  // A visitor's gallery shows it with its picture.
  const visitor = await browser.newPage();
  await visitor.goto('/gallery?loai=PRINTED');
  const picture = visitor.getByRole('img', { name });
  // New templates go last, and gallery pictures load lazily, so scroll to it first.
  await picture.scrollIntoViewIfNeeded();
  await expect(picture).toBeVisible();
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const galleryCard = visitor.getByRole('link').filter({ has: picture });
  await expect(galleryCard).toContainText('Robot · Minh họa giữa ngực');
  // Its card starts the studio from it.
  await expect(galleryCard).toHaveAttribute('href', /\/studio\?mau=/);

  await card.getByRole('button', { name: `Ẩn mẫu ${name}` }).click();
  await expect(card.getByText('Đã ẩn')).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole('heading', { name: 'Thư viện mẫu' })).toBeVisible();
  await expect(visitor.getByRole('img', { name })).toHaveCount(0);
});

test('a new front for a grouped kit needs a new back, which is sent first', async ({ browser }) => {
  const admin = await open(browser, ADMIN);
  const sent: string[] = [];
  // Nothing is saved: the kits belong to the shared database.
  await admin.route(/\/admin\/templates\/custom-01-sun-group(\/|$)/, (route) => {
    const request = route.request();
    if (!['PUT', 'PATCH'].includes(request.method())) return route.fallback();
    sent.push(
      `${request.method()} ${new URL(request.url()).pathname.split('/').slice(4).join('/')}`,
    );
    return route.fulfill({
      json: {},
      headers: {
        'access-control-allow-origin': new URL(admin.url()).origin,
        'access-control-allow-credentials': 'true',
      },
    });
  });
  await admin.goto('/admin/templates');
  await admin.getByRole('button', { name: 'Áo đá bóng' }).click();
  await admin
    .getByTestId('admin-template')
    .filter({ has: admin.locator('img[src*="/custom-01-sun-group/"]') })
    .getByRole('button', { name: /^Sửa mẫu/ })
    .click();

  const form = admin.getByRole('dialog');
  const picture = { name: 'moi.png', mimeType: 'image/png', buffer: PNG };
  await form.locator('input[type=file]').first().setInputFiles(picture);
  await expect(form.getByTestId('kit-front-note')).toContainText('ảnh mặt sau mới');
  await form.getByRole('button', { name: 'Lưu mẫu' }).click();
  await expect(form.getByRole('alert')).toContainText('chọn cả ảnh mặt sau mới');
  expect(sent).toEqual([]);

  await form.locator('input[type=file]').nth(1).setInputFiles(picture);
  await form.getByRole('button', { name: 'Lưu mẫu' }).click();
  await expect(form).toBeHidden();
  expect(sent).toEqual(['PUT back-image', 'PATCH ', 'PUT image']);
});
