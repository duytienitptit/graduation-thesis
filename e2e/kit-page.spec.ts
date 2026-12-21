import { expect, test, type Page } from '@playwright/test';

// No image is generated here, so these tests cost nothing. Where a press would start the AI, the
// API's answers come from `fakeApi` and nothing reaches the real one.

const CUSTOMER = { id: 'u1', email: 'lan@kit.test', name: 'Lan', role: 'CUSTOMER' };
const PICTURE =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="gold"/></svg>';

type Json = Record<string, unknown>;

/** Stands in for login and every design call. Tests change `workspace` and read `calls`. */
async function fakeApi(page: Page, kitGroup: 'national' | 'custom', loggedIn = true) {
  const fake = {
    loggedIn,
    calls: [] as string[],
    answers: {} as Json,
    remaining: 20,
    workspace: {
      status: 'ANSWERED',
      latestJob: null as Json | null,
      views: [] as Json[],
      versions: [] as Json[],
    },
  };
  const session = () => ({
    id: 's1',
    status: fake.workspace.status,
    answers: fake.answers,
    createdAt: new Date().toISOString(),
    specSnapshot: {
      product: { id: 'football-shirt', name: 'Áo bóng đá', shirtType: 'FOOTBALL' },
      colour: { id: 'white', name: 'Theo thiết kế', hex: '#ffffff' },
      material: { id: 'mesh', name: 'Vải lưới' },
      size: '',
      quantity: 0,
      colourFromDesign: true,
    },
  });
  await page.route(/\/(auth|design\/(kits|sessions))(\/|$|\?)/, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    // The page's own address starts with /design too.
    if (request.resourceType() !== 'fetch' || new URL(request.url()).port === '3000')
      return route.fallback();
    const send = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: {
          'access-control-allow-origin': new URL(page.url()).origin,
          'access-control-allow-credentials': 'true',
        },
        body: JSON.stringify(body),
      });
    if (request.method() !== 'GET') fake.calls.push(`${request.method()} ${path}`);
    if (path === '/auth/me') return fake.loggedIn ? send(CUSTOMER) : send({}, 401);
    if (path === '/auth/login') {
      fake.loggedIn = true;
      return send(CUSTOMER);
    }
    if (path.endsWith('/answers')) fake.answers = request.postDataJSON().answers;
    if (path.endsWith('/images')) {
      const needed = kitGroup === 'custom' ? 3 : 2;
      if (fake.remaining < needed)
        return send({ code: 'daily-limit', needed, remaining: fake.remaining }, 429);
      fake.workspace.latestJob = { id: 'j1', kind: 'CREATE', status: 'RUNNING' };
      return send({ id: 'j1' }, 201);
    }
    if (path.endsWith('/workspace'))
      return send({
        ...fake.workspace,
        kitGroup,
        kitSpecs: null,
        lockedProductId: null,
        designerBack: false,
        task: null,
        printedTexts: { front: ['FC HOÀNG MAI'], back: ['BẢO', '7'] },
        usage: {
          used: 20 - fake.remaining,
          limit: 20,
          remaining: fake.remaining,
          resetsAt: new Date().toISOString(),
        },
      });
    return send(session());
  });
  return fake;
}

const view = (type: string, extra: Json = {}) => ({
  id: type,
  type,
  position: 0,
  status: 'READY',
  description: null,
  jobStatus: 'DONE',
  imageUrl: PICTURE,
  source: 'AI',
  outdated: false,
  task: null,
  ...extra,
});

const design = (page: Page) =>
  page.getByRole('button', { name: 'Thiết kế với AI' }).filter({ visible: true });
const outcome = (page: Page) => page.getByRole('alert').filter({ visible: true, hasText: /\S/ });

test('a team kit takes a logo, a team name, a name and a number, and keeps its own lettering', async ({
  page,
}) => {
  await page.goto('/gallery');
  await page.getByRole('tab', { name: /^Tự thiết kế/ }).click();
  await expect(page).toHaveURL(/loai=custom/);
  await expect(page.getByRole('link', { name: /Nhật Bản/ })).toHaveCount(0);
  const card = page.getByRole('link', { name: /Vàng đen Sun Group/ });
  const choose = card.getByText('Chọn mẫu này');
  await expect(choose).toHaveCSS('opacity', '0');
  await card.hover();
  await expect(choose).toHaveCSS('opacity', '1');
  await card.click();
  await expect(page).toHaveURL(/\/gallery\/custom-01-sun-group$/);

  await page.getByRole('button', { name: 'Nhờ AI tạo logo' }).click();
  await page.getByLabel(/^Logo có hình gì/).fill('đầu sói xám');
  await page.getByLabel(/^Tên đội in giữa ngực/).fill('FC HOÀNG MAI');
  await page.getByLabel('Tên mẫu').fill('BẢO');
  await page.getByLabel('Số áo mẫu').fill('7');
  // The design has its own lettering and logo place, so there is nothing to pick for them.
  await expect(page.getByRole('group', { name: /^Kiểu (chữ|số)/ })).toHaveCount(0);
  await expect(page.getByRole('group', { name: /^(Vị trí|Cỡ) logo/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Nhờ designer' }).filter({ visible: true }).click();
  const chat = page.getByRole('region', { name: 'Chat với designer' });
  await expect(chat).toContainText('FC HOÀNG MAI');
  await expect(chat).toContainText('BẢO · Số 7');
  await chat.getByRole('button', { name: 'Quay lại' }).click();
  await expect(page.getByLabel(/^Tên đội in giữa ngực/)).toHaveValue('FC HOÀNG MAI');
  await expect(page.getByLabel(/^Logo có hình gì/)).toHaveValue('đầu sói xám');
  await expect(page.getByLabel('Tên mẫu')).toHaveValue('BẢO');
  await expect(page.getByLabel('Số áo mẫu')).toHaveValue('7');
  await expect(page.getByRole('group', { name: /^(Vị trí|Cỡ) logo/ })).toHaveCount(0);
  await expect(page.getByLabel('Ghi chú cho thiết kế')).toHaveCount(0);
});

test('a visitor designs with AI straight from the kit page, and sees 3 pictures fill in', async ({
  page,
}) => {
  const fake = await fakeApi(page, 'custom', false);
  await page.goto('/gallery/custom-01-sun-group');
  await page.getByLabel(/^Tên đội in giữa ngực/).fill('FC HOÀNG MAI');

  // What is missing shows here, before anyone is asked to log in.
  await design(page).click();
  await expect(outcome(page)).toHaveText(/Còn thiếu: tên mẫu, số áo mẫu/);
  await page.getByLabel('Tên mẫu').fill('BẢO');
  await page.getByLabel('Số áo mẫu').fill('7');
  await design(page).click();

  const login = page.getByRole('group', { name: 'Đăng nhập để tạo mẫu' });
  await login.getByLabel('Email').fill(CUSTOMER.email);
  await login.getByLabel('Mật khẩu', { exact: true }).fill('not-a-real-one');
  expect(fake.calls).toEqual([]);
  await login.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

  // One press, one design, no second form.
  await expect(page).toHaveURL(/\/design\/s1\?buoc=1$/);
  expect(fake.calls).toEqual([
    'POST /auth/login',
    'POST /design/kits',
    'PUT /design/sessions/s1/answers',
    'POST /design/sessions/s1/answers/submit',
    'POST /design/sessions/s1/images',
  ]);
  expect(fake.answers).toMatchObject({
    template: 'custom-01-sun-group',
    has_logo: 'no',
    team_name: 'FC HOÀNG MAI',
    back_print: 'printed',
    sample_name: 'BẢO',
    sample_number: '7',
  });
  for (const gone of ['logo_position', 'logo_size', 'notes'])
    expect(fake.answers).not.toHaveProperty(gone);

  const filling = page.getByTestId('kit-filling');
  await expect(filling.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Tôi chọn mẫu này' })).toHaveCount(0);

  // The front is done: the other two are already running.
  fake.workspace = {
    status: 'VIEWS',
    latestJob: { id: 'j1', kind: 'CREATE', status: 'DONE' },
    versions: [],
    views: [
      view('FRONT'),
      view('BACK', { status: 'PENDING', jobStatus: 'RUNNING', imageUrl: null }),
      view('CLOSE_UP', { status: 'PENDING', jobStatus: 'QUEUED', imageUrl: null }),
    ],
  };
  await page.reload();
  await expect(page.getByText('Đang tạo ảnh…')).toHaveCount(2);
  const front = page.getByTestId('view-FRONT');
  for (const name of ['Duyệt', 'Tạo lại', 'Nhờ designer'])
    await expect(front.getByRole('button', { name })).toBeVisible();

  // A front changed later says so under the pictures made before it.
  fake.workspace.views = [
    view('FRONT'),
    view('BACK', { outdated: true }),
    view('CLOSE_UP', { outdated: true }),
  ];
  await page.reload();
  const back = page.getByTestId('view-BACK');
  await expect(page.getByTestId('view-outdated-BACK')).toContainText('Mặt trước đã đổi');
  await expect(page.getByTestId('view-outdated-FRONT')).toHaveCount(0);
  await back.getByRole('button', { name: 'Vẽ lại theo mặt trước mới' }).click();
  await expect.poll(() => fake.calls.at(-1)).toBe('POST /design/sessions/s1/views/BACK/regenerate');
});

test('too few turns are said before anything is made', async ({ page }) => {
  const fake = await fakeApi(page, 'custom');
  fake.remaining = 2;
  await page.goto('/gallery/custom-01-sun-group');
  await page.getByLabel('Tên mẫu').fill('BẢO');
  await page.getByLabel('Số áo mẫu').fill('7');
  await design(page).click();
  await expect(page).toHaveURL(/\/design\/s1\?buoc=1$/);
  await expect(page.getByTestId('too-few-turns')).toContainText(
    'Mẫu này cần 3 lượt AI, hôm nay bạn còn 2.',
  );
  await expect(design(page)).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Cần designer hỗ trợ' })).toBeEnabled();
});

test('the kit opens chat immediately, without a sample name, number or AI job', async ({
  page,
}) => {
  const fake = await fakeApi(page, 'national');
  await page.goto('/gallery/national-02-argentina-rays');
  await page.getByRole('button', { name: 'Nhờ designer' }).filter({ visible: true }).click();
  await expect(page.getByLabel('Bạn cần designer giúp gì?')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Chat với designer' })).toContainText(
    'Argentina tia xanh trắng',
  );
  expect(fake.calls).toEqual([]);
  await page.getByLabel('Bạn cần designer giúp gì?').fill('Chỉnh áo giúp mình');
  await page.getByLabel('Bạn cần designer giúp gì?').press('Enter');
  await expect(page).toHaveURL(/\/design\/s1\?buoc=1$/);
  expect(fake.calls.filter((call) => call.endsWith('/tasks'))).toHaveLength(1);
  expect(fake.calls.some((call) => call.endsWith('/images'))).toBe(false);
});

test('a national team kit only changes the name and the number', async ({ page }) => {
  const fake = await fakeApi(page, 'national');
  await page.goto('/gallery/national-01-japan-blue');
  await expect(page.getByLabel('Tên mẫu')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Logo' })).toHaveCount(0);
  await expect(page.getByLabel(/^Tên đội/)).toHaveCount(0);
  await design(page).click();
  await expect(outcome(page)).toHaveText(/Còn thiếu: tên mẫu, số áo mẫu/);
  await expect(page).toHaveURL(/\/gallery\/national-01-japan-blue$/);
  await page.getByLabel('Tên mẫu').fill('BẢO');
  await page.getByLabel('Số áo mẫu').fill('7');
  await expect(outcome(page)).toHaveCount(0);
  await design(page).dblclick();
  await expect(page).toHaveURL(/\/design\/s1\?buoc=1$/);
  expect(fake.calls.filter((call) => call.endsWith('/images'))).toHaveLength(1);

  // Coming back to the kit finds the choices as they were.
  await page.goBack();
  await expect(page.getByLabel('Tên mẫu')).toHaveValue('BẢO');
});

test('the mouse zooms a kit picture inside its frame and moves it', async ({ page }) => {
  await page.goto('/gallery/national-01-japan-blue');
  const frame = page.getByTestId('hover-zoom').first();
  const picture = frame.locator('> span');
  const before = (await frame.boundingBox())!;
  await frame.hover({ position: { x: before.width * 0.25, y: before.height * 0.25 } });
  await expect(picture).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
  const origin = await picture.evaluate((el) => el.style.transformOrigin);
  await frame.hover({ position: { x: before.width * 0.75, y: before.height * 0.75 } });
  expect(await picture.evaluate((el) => el.style.transformOrigin)).not.toBe(origin);
  expect(await frame.boundingBox()).toEqual(before);
  // The back is a picture of its own.
  await expect(page.getByTestId('hover-zoom').nth(1).locator('> span')).toHaveCSS(
    'transform',
    'none',
  );
  await page.mouse.move(0, 0);
  await expect(picture).toHaveCSS('transform', 'none');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await frame.hover();
  await expect(picture).toHaveCSS('transform', 'none');
});
