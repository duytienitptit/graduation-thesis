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
  let task: { id: string; side: string; status: string; requirement: string } | null = null;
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
  await page.route(
    /\/(auth|messages\/inbox|tasks\/t1|design\/(kits|sessions|usage))(\/|$|\?)/,
    async (route) => {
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
      if (path === '/design/usage')
        return send({
          used: 20 - fake.remaining,
          limit: 20,
          remaining: fake.remaining,
          resetsAt: new Date().toISOString(),
        });
      if (path === '/messages/inbox') {
        return send(
          task
            ? [
                {
                  ...task,
                  sessionId: 's1',
                  templateId: fake.answers.template,
                  title: 'Argentina tia xanh trắng',
                  preview: task.requirement,
                  own: true,
                  unread: 0,
                  updatedAt: new Date().toISOString(),
                },
              ]
            : [],
        );
      }
      if (path.endsWith('/tasks') && request.method() === 'POST') {
        fake.workspace.status = 'DESIGNER';
        task = {
          id: 't1',
          side: 'CUSTOMER',
          status: 'WAITING',
          requirement: request.postDataJSON().requirement,
        };
        return send(task, 201);
      }
      if (path === '/tasks/t1') return send(task);
      if (path === '/tasks/t1/messages')
        return send([
          {
            id: 'm1',
            taskId: 't1',
            kind: 'TEXT',
            senderRole: 'CUSTOMER',
            senderName: CUSTOMER.name,
            text: task?.requirement,
            createdAt: new Date().toISOString(),
          },
        ]);
      if (path.endsWith('/answers/submit')) fake.workspace.status = 'ANSWERED';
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
          task,
          printedTexts: { front: ['FC HOÀNG MAI'], back: ['BẢO', '7'] },
          usage: {
            used: 20 - fake.remaining,
            limit: 20,
            remaining: fake.remaining,
            resetsAt: new Date().toISOString(),
          },
        });
      return send(session());
    },
  );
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
  versions: [],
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

  // A front changed later says so under the close-up, which shows it, and not under the back.
  fake.workspace.views = [
    view('FRONT'),
    view('BACK', { status: 'APPROVED' }),
    view('CLOSE_UP', { outdated: true }),
  ];
  await page.reload();
  const closeUp = page.getByTestId('view-CLOSE_UP');
  await expect(page.getByTestId('view-outdated-CLOSE_UP')).toContainText('Mặt trước đã đổi');
  await expect(page.getByTestId('view-outdated-BACK')).toHaveCount(0);
  await closeUp.getByRole('button', { name: 'Vẽ lại theo mặt trước mới' }).click();
  await expect
    .poll(() => fake.calls.at(-1))
    .toBe('POST /design/sessions/s1/views/CLOSE_UP/regenerate');
});

test('a customer picks an earlier image of a view and goes on from it', async ({ page }) => {
  const fake = await fakeApi(page, 'custom');
  const bodies: Json[] = [];
  page.on('request', (request) => {
    if (
      /\/views\/.+\/(regenerate|approve|tasks)$/.test(request.url()) &&
      request.method() === 'POST'
    )
      bodies.push(request.postDataJSON());
  });
  const version = (id: string, colour: string, extra: Json = {}) => ({
    id,
    source: 'AI',
    editRequest: null,
    backAnswers: null,
    outdated: false,
    createdAt: new Date().toISOString(),
    imageUrl: PICTURE.replace('gold', colour),
    ...extra,
  });
  const back = [
    version('b1', 'red', {
      backAnswers: { back_print: 'printed', sample_name: 'BẢO', sample_number: '7' },
    }),
    version('b2', 'green', {
      backAnswers: { back_print: 'printed', sample_name: 'LAN', sample_number: '9' },
    }),
    version('b3', 'blue', { editRequest: 'Số to hơn' }),
  ];
  fake.answers = {
    template: 'custom-01-sun-group',
    back_print: 'printed',
    sample_name: 'LAN',
    sample_number: '9',
  };
  fake.workspace.status = 'VIEWS';
  fake.workspace.views = [
    view('FRONT', { versionId: 'f1', versions: [version('f1', 'gold')] }),
    view('BACK', { versionId: 'b3', versions: back, imageUrl: back[2].imageUrl }),
    view('CLOSE_UP', {
      status: 'APPROVED',
      versionId: 'c1',
      versions: [version('c1', 'gold'), version('c2', 'pink')],
    }),
  ];
  await page.goto('/design/s1?buoc=1');

  // One image needs no list; the newest shows first.
  await expect(page.getByTestId('view-FRONT').getByTestId('view-versions')).toHaveCount(0);
  const card = page.getByTestId('view-BACK');
  const picture = card.getByRole('img', { name: 'Mặt sau', exact: true });
  await expect(picture).toHaveAttribute('src', /blue/);
  await expect(card).toContainText('Đang xem bản 3: Số to hơn.');

  // Looking sends nothing, and the name form follows the picture.
  await card.getByRole('button', { name: /^Xem bản 1/ }).click();
  await expect(picture).toHaveAttribute('src', /red/);
  await card.getByRole('button', { name: 'Đổi tên, số' }).click();
  await expect(card.getByLabel('Tên mẫu')).toHaveValue('BẢO');
  await card.getByRole('button', { name: 'Thôi' }).click();
  expect(bodies).toEqual([]);

  await card.getByRole('button', { name: 'Tạo lại' }).click();
  const redo = page.getByTestId('view-redo-BACK');
  await expect(redo).toContainText('AI sửa ngay trên bản 1');
  await redo.getByLabel('Viết bạn muốn sửa gì').fill('Chữ đậm hơn');
  await redo.getByRole('button', { name: 'Sửa góc này' }).click();
  await expect.poll(() => bodies).toEqual([{ note: 'Chữ đậm hơn', versionId: 'b1' }]);

  await card.getByRole('button', { name: /^Xem bản 2/ }).click();
  await card.getByRole('button', { name: 'Duyệt' }).click();
  await expect.poll(() => bodies.at(-1)).toEqual({ versionId: 'b2' });

  // A new image takes over from the one picked.
  fake.workspace.views[1] = view('BACK', {
    versionId: 'b4',
    versions: [...back, version('b4', 'black')],
  });
  await card.getByRole('button', { name: 'Duyệt' }).click();
  await expect(picture).toHaveAttribute('src', /black/);

  // Many images scroll in their own row and never widen a phone's page.
  fake.workspace.views[1] = view('BACK', {
    versionId: 'b0',
    versions: Array.from({ length: 9 }, (_, i) => version(`b${i}`, 'gray')),
  });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.reload();
  await expect(card.getByRole('button', { name: /^Xem bản/ })).toHaveCount(9);
  expect((await card.boundingBox())!.width).toBeLessThan(375);

  // An approved view can be looked through, not changed.
  const closeUp = page.getByTestId('view-CLOSE_UP');
  await closeUp.getByRole('button', { name: /^Xem bản 2/ }).click();
  await expect(closeUp).toContainText('Bản đã duyệt là bản 1.');
  await expect(closeUp.getByRole('button', { name: /Duyệt|Tạo lại|Nhờ designer/ })).toHaveCount(0);
});

test('a customer draws a box on a view, and only that part is sent to change', async ({ page }) => {
  const fake = await fakeApi(page, 'custom');
  const bodies: Json[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/regenerate') && request.method() === 'POST')
      bodies.push(request.postDataJSON());
  });
  fake.answers = { template: 'custom-01-sun-group', back_print: 'none' };
  fake.workspace.status = 'VIEWS';
  fake.workspace.views = [
    view('FRONT', {
      versionId: 'f1',
      versions: [
        {
          id: 'f1',
          source: 'AI',
          editRequest: null,
          backAnswers: null,
          outdated: false,
          createdAt: new Date().toISOString(),
          imageUrl: '/demo/shirt-white.webp',
        },
      ],
    }),
  ];
  await page.goto('/design/s1?buoc=1');
  await page.getByTestId('view-FRONT').getByRole('button', { name: 'Tạo lại' }).click();

  const redo = page.getByTestId('view-redo-FRONT');
  const picker = redo.getByTestId('region-picker');
  const send = redo.getByRole('button', { name: 'Sửa góc này' });
  await expect(picker).toBeVisible();
  // The popup grows into place, so measure it only once it stands still.
  await page.waitForTimeout(500);
  const area = (await picker.boundingBox())!;
  const drag = async (from: [number, number], to: [number, number]) => {
    await page.mouse.move(area.x + from[0] * area.width, area.y + from[1] * area.height);
    await page.mouse.down();
    await page.mouse.move(area.x + to[0] * area.width, area.y + to[1] * area.height, { steps: 8 });
    await page.mouse.up();
  };

  await drag([0.6, 0.6], [0.3, 0.4]); // Drawn from any corner.
  await expect(redo).toContainText('AI chỉ sửa trong khung');
  await expect(send).toBeDisabled(); // A box needs words.
  await redo.getByLabel('Viết bạn muốn sửa gì').fill('Bỏ số này');
  await drag([0.45, 0.5], [0.55, 0.6]); // Moved from inside.
  await drag([0.7, 0.7], [0.8, 0.9]); // Resized by a corner.
  await page.mouse.click(area.x + 0.1 * area.width, area.y + 0.1 * area.height); // Changes nothing.
  expect(await picker.boundingBox()).toEqual(area);
  await send.click();

  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toMatchObject({ note: 'Bỏ số này', versionId: 'f1' });
  const near = (value: number) => expect.closeTo(value, 1.8);
  const { x, y, width, height } = bodies[0].region as Record<string, number>;
  expect([x, y, width, height].map((share) => share * 100)).toEqual([40, 50, 40, 40].map(near));
  await expect(redo).toHaveCount(0);
});

test('a design leads back to its own kit page, with its choices, and not to the old form', async ({
  page,
}) => {
  const fake = await fakeApi(page, 'custom');
  fake.answers = {
    template: 'custom-01-sun-group',
    has_logo: 'no',
    team_name: 'FC HOÀNG MAI',
    back_print: 'printed',
    sample_name: 'BẢO',
    sample_number: '7',
  };
  fake.workspace.status = 'VIEWS';
  fake.workspace.views = [view('FRONT'), view('BACK'), view('CLOSE_UP')];
  await page.goto('/design/s1?buoc=1');
  await page.getByRole('button', { name: 'Quay lại mẫu áo' }).click();
  await expect(page).toHaveURL(/\/gallery\/custom-01-sun-group\?thiet-ke=s1$/);
  await expect(page.getByLabel(/^Tên đội in giữa ngực/)).toHaveValue('FC HOÀNG MAI');
  await expect(page.getByLabel('Tên mẫu')).toHaveValue('BẢO');
  await expect(page.getByLabel('Số áo mẫu')).toHaveValue('7');

  // The choices survive a reload, and the design is one press away.
  await page.reload();
  await expect(page.getByLabel('Tên mẫu')).toHaveValue('BẢO');
  await page.getByRole('link', { name: 'Quay lại thiết kế' }).click();
  await expect(page).toHaveURL(/\/design\/s1\?buoc=1$/);

  // An old link to the questions, and a draft that was never sent, open the kit page too.
  await page.goto('/design/s1?buoc=cau-hoi');
  await expect(page).toHaveURL(/\/gallery\/custom-01-sun-group\?thiet-ke=s1$/);
  fake.workspace.status = 'ANSWERING';
  await page.goto('/design/s1');
  await expect(page).toHaveURL(/\/gallery\/custom-01-sun-group\?thiet-ke=s1$/);
  await design(page).click();
  await expect(page).toHaveURL(/\/design\/s1\?buoc=1$/);
  // The draft is continued, so no second design is made.
  expect(fake.calls).not.toContain('POST /design/kits');
  expect(fake.calls).toContain('PUT /design/sessions/s1/answers');
});

test('a design whose kit left the gallery offers another kit', async ({ page }) => {
  const fake = await fakeApi(page, 'custom');
  fake.answers = { template: 'football-01-yellow-blue' };
  fake.workspace.status = 'VIEWS';
  fake.workspace.views = [view('FRONT'), view('BACK'), view('CLOSE_UP')];
  await page.goto('/design/s1?buoc=1');
  await expect(page.getByRole('link', { name: 'Chọn mẫu khác' })).toBeVisible();
  fake.workspace.status = 'ANSWERING';
  await page.goto('/design/s1');
  await expect(page.getByText('không còn trong thư viện')).toBeVisible();
});

test('the studio sends a team kit to the gallery and keeps its form for printed shirts', async ({
  page,
}) => {
  await page.goto('/studio');
  await expect(page).toHaveURL(/\/gallery$/);
  await page.goto('/studio?mau=custom-01-sun-group');
  await expect(page).toHaveURL(/\/gallery\/custom-01-sun-group$/);
  await page.goto('/studio?loai=PRINTED');
  await expect(page.getByRole('region', { name: 'Hình in' })).toBeVisible();
  await expect(page.getByText('Tự mô tả')).toHaveCount(0);
});

test('too few turns are said before anything is made', async ({ page }) => {
  const fake = await fakeApi(page, 'custom');
  fake.remaining = 2;
  await page.goto('/gallery/custom-01-sun-group');
  await expect(page.getByTestId('too-few-turns').filter({ visible: true })).toContainText(
    'Mẫu này cần 3 lượt AI nhưng hôm nay bạn chỉ còn 2.',
  );
  await expect(design(page)).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Nhờ designer' }).filter({ visible: true }),
  ).toBeEnabled();
  expect(fake.calls).toEqual([]);
});

test('a visitor with too few turns hears it after logging in, and no design is made', async ({
  page,
}) => {
  const fake = await fakeApi(page, 'custom', false);
  fake.remaining = 2;
  await page.goto('/gallery/custom-01-sun-group');
  await page.getByLabel('Tên mẫu').fill('BẢO');
  await page.getByLabel('Số áo mẫu').fill('7');
  await design(page).click();
  const login = page.getByRole('group', { name: 'Đăng nhập để tạo mẫu' });
  await login.getByLabel('Email').fill(CUSTOMER.email);
  await login.getByLabel('Mật khẩu', { exact: true }).fill('not-a-real-one');
  await login.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(outcome(page)).toContainText('hôm nay bạn chỉ còn 2');
  expect(fake.calls).toEqual(['POST /auth/login']);
});

test('a print in its own colour still needs a turn, for its close-up', async ({ page }) => {
  const fake = await fakeApi(page, 'custom');
  fake.remaining = 0;
  await page.goto('/studio?mau=trend-01-mai-tinh');
  await expect(page.getByText('Màu áo: Đen')).toBeVisible();
  await page.getByRole('button', { name: 'Tạo mẫu đầu tiên' }).click();
  await expect(outcome(page)).toContainText('lượt AI');
  expect(fake.calls).toEqual([]);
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
  await expect(page).toHaveURL(/\/messages\?chat=t1$/);
  await expect(page.getByTestId('task-waiting')).toBeVisible();
  expect(fake.calls.filter((call) => call.endsWith('/tasks'))).toHaveLength(1);
  expect(fake.calls.some((call) => call.endsWith('/images'))).toBe(false);
});

test('back, forward, the kit and the inbox reopen the same designer conversation', async ({
  page,
}) => {
  const fake = await fakeApi(page, 'national');
  await page.goto('/gallery/national-02-argentina-rays');
  await page.getByRole('button', { name: 'Nhờ designer' }).filter({ visible: true }).click();
  const first = page.getByLabel('Bạn cần designer giúp gì?');
  await first.fill('In số 10 trên áo');
  await first.press('Enter');
  const chat = page.getByTestId('task-chat');
  const draft = chat.getByRole('textbox');
  await expect(chat).toContainText('In số 10 trên áo');
  await draft.fill('Giữ màu xanh');
  await page.goBack();
  await expect(page.getByRole('link', { name: 'Tiếp tục chat với designer' })).toBeVisible();
  await page.goForward();
  await expect(chat).toContainText('In số 10 trên áo');
  await expect(draft).toHaveValue('Giữ màu xanh');
  // The design page has no chat of its own, only the way to it.
  await page.getByRole('link', { name: 'Xem thiết kế' }).click();
  await expect(
    page.getByTestId('task-panel').getByRole('link', { name: 'Mở tin nhắn' }),
  ).toBeVisible();
  await expect(chat).toHaveCount(0);
  await page.getByRole('button', { name: 'Quay lại mẫu áo' }).click();
  await page.getByRole('button', { name: 'Tiếp tục nhắn tin' }).filter({ visible: true }).click();
  await expect(chat).toContainText('In số 10 trên áo');
  await page
    .locator('header')
    .getByRole('link', { name: 'Tin nhắn' })
    .filter({ visible: true })
    .click();
  await page.getByRole('link', { name: /Argentina tia xanh trắng/ }).click();
  await expect(draft).toHaveValue('Giữ màu xanh');
  await expect(chat).toContainText('In số 10 trên áo');
  expect(fake.calls.filter((call) => call.endsWith('/tasks'))).toHaveLength(1);
});

test('the chat marks a final the task no longer counts', async ({ page }) => {
  await fakeApi(page, 'national');
  await page.goto('/gallery/national-02-argentina-rays');
  await page.getByRole('button', { name: 'Nhờ designer' }).filter({ visible: true }).click();
  // After the final came a new sample, which clears `finalVersionId`.
  let finalVersionId: string | null = 'v1';
  const sent = (id: string, kind: string) => ({
    id,
    taskId: 't1',
    kind,
    senderRole: 'DESIGNER',
    senderName: 'Bảo',
    text: null,
    versionId: id.replace('m', 'v'),
    imageUrl: PICTURE,
    createdAt: new Date().toISOString(),
  });
  const reply = (body: unknown) => ({
    json: body,
    headers: {
      'access-control-allow-origin': new URL(page.url()).origin,
      'access-control-allow-credentials': 'true',
    },
  });
  await page.route(/\/tasks\/t1$/, (route) =>
    route.request().resourceType() === 'fetch'
      ? route.fulfill(
          reply({
            id: 't1',
            side: 'CUSTOMER',
            status: 'ASSIGNED',
            requirement: 'In số 10',
            finalVersionId,
          }),
        )
      : route.fallback(),
  );
  await page.route(/\/tasks\/t1\/messages$/, (route) =>
    route.fulfill(reply([sent('m1', 'FINAL'), sent('m2', 'SAMPLE')])),
  );
  const first = page.getByLabel('Bạn cần designer giúp gì?');
  await first.fill('In số 10');
  await first.press('Enter');
  const final = page.getByTestId('message-FINAL');
  await expect(final).toContainText('Bản cuối');
  await expect(final).not.toContainText('không còn dùng');
  finalVersionId = null;
  await page.reload();
  await expect(final).toContainText('Bản cuối (không còn dùng)');
});

test('the Zalo button opens the QR directly on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeApi(page, 'national');
  await page.goto('/gallery/national-02-argentina-rays');
  await page.getByRole('button', { name: 'Liên hệ Zalo' }).click();
  const modal = page.getByRole('dialog');
  await expect
    .poll(() =>
      modal
        .getByRole('img', { name: 'Mã QR Zalo 0976897134' })
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(modal.getByRole('link', { name: 'Nhắn tin trên Zalo' })).toHaveAttribute(
    'href',
    'https://zalo.me/0976897134',
  );
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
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
