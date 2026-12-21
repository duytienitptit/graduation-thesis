import { APIRequestContext, expect, test } from '@playwright/test';
import { API, auth, firstImage, open, tokenFor } from './helpers';
import { createCustomer, CUSTOMER } from './test-data';

const workspace = async (request: APIRequestContext, token: string, id: string) =>
  (await request.get(`${API}/design/sessions/${id}/workspace`, { headers: auth(token) })).json();

/** A football kit with its first AI image, before the front is chosen. */
async function footballWithImage(request: APIRequestContext, token: string) {
  const headers = auth(token);
  const session = await (
    await request.post(`${API}/design/sessions`, {
      headers,
      data: {
        productId: 'football-shirt',
        colourId: 'red',
        materialId: 'mesh',
        size: 'M',
        quantity: 1,
      },
    })
  ).json();
  const id = session.id as string;
  const answers = {
    team_name: 'FC Sài Gòn',
    pattern: 'plain',
    collar: 'polo',
    has_logo: 'no',
    template: 'none',
    occasion: 'team',
    style: 'bold',
    has_text: 'no',
  };
  expect(
    (
      await request.put(`${API}/design/sessions/${id}/answers`, { headers, data: { answers } })
    ).ok(),
  ).toBe(true);
  expect(
    (await request.post(`${API}/design/sessions/${id}/answers/submit`, { headers })).ok(),
  ).toBe(true);
  await firstImage(request, token, id);
  return id;
}

/** The kit printing "Tuấn" and 10 on the back, with its 3 views approved: the start of step 2. */
async function footballAtStep2(request: APIRequestContext, token: string) {
  const headers = auth(token);
  const id = await footballWithImage(request, token);
  const { versions } = await workspace(request, token, id);
  const chosen = await request.post(`${API}/design/sessions/${id}/main-image`, {
    headers,
    data: { versionId: versions[0].id },
  });
  expect(chosen.ok()).toBe(true);
  const back = (await chosen.json()).find((v: { type: string }) => v.type === 'BACK');
  const made = await request.post(`${API}/design/sessions/${id}/views/${back.id}/generate`, {
    headers,
    data: { back: { back_print: 'printed', sample_name: 'Tuấn', sample_number: '10' } },
  });
  expect(made.ok()).toBe(true);
  await expect
    .poll(
      async () =>
        (await workspace(request, token, id)).views.filter(
          (v: { status: string }) => v.status === 'READY',
        ).length,
    )
    .toBe(2);
  for (const view of (await workspace(request, token, id)).views.filter(
    (v: { status: string }) => v.status === 'READY',
  )) {
    expect(
      (
        await request.post(`${API}/design/sessions/${id}/views/${view.id}/approve`, { headers })
      ).ok(),
    ).toBe(true);
  }
  return id;
}

test('a team kit asks for the name and number once the front is chosen', async ({
  browser,
  request,
}) => {
  // A customer of its own: the shared one has few of its 20 daily images to spare.
  const person = { email: 'mat-sau@e2e.test' };
  await createCustomer(person.email, 'Khách Mặt Sau');
  const token = await tokenFor(request, person.email);
  const id = await footballWithImage(request, token);
  const customer = await open(browser, person);
  await customer.goto(`/design/${id}`);

  // A designer asked from the front makes the back too, so that form asks the same.
  await customer.getByRole('button', { name: 'Cần designer hỗ trợ' }).click();
  await expect(customer.getByTestId('task-back').getByLabel('Tên mẫu')).toBeHidden();
  await customer.getByLabel('Bạn cần designer giúp gì?').fill('Làm logo to hơn');
  await customer.getByRole('button', { name: 'Gửi cho designer' }).click();
  await expect(customer.getByTestId('task-back').getByLabel('Tên mẫu')).toBeVisible();
  await expect(customer.getByText('Còn thiếu: tên mẫu, số áo mẫu (0 đến 999).')).toBeVisible();
  await customer.screenshot({ path: 'test-results/back-designer-form.png', fullPage: true });
  await customer.getByRole('button', { name: 'Quay lại', exact: true }).click();

  await customer.getByRole('button', { name: 'Tôi chọn mẫu này' }).click();
  await customer.getByRole('button', { name: 'Chọn mẫu này', exact: true }).click();

  // The close-up comes by itself; the back waits for its form.
  await expect(
    customer.getByTestId('view-CLOSE_UP').getByRole('button', { name: 'Duyệt' }),
  ).toBeVisible();
  const back = customer.getByTestId('view-BACK');
  const form = customer.getByTestId('back-form');
  await form.getByRole('button', { name: 'Tạo mặt sau' }).click();
  await expect(form.getByText('Còn thiếu: tên mẫu, số áo mẫu (0 đến 999).')).toBeVisible();
  await form.getByLabel('Tên mẫu').fill('TIẾN');
  await form.getByLabel('Số áo mẫu').fill('7');
  await customer.screenshot({ path: 'test-results/back-form.png', fullPage: true });
  await form.getByRole('button', { name: 'Tạo mặt sau' }).click();
  await expect(back.getByAltText('Mặt sau')).toBeVisible();

  // Only the number after all: the back is drawn again, with what was typed still there.
  const before = await back.getByRole('img').getAttribute('src');
  await back.getByRole('button', { name: 'Đổi tên, số' }).click();
  await expect(form.getByLabel('Tên mẫu')).toHaveValue('TIẾN');
  await form.getByRole('button', { name: 'Chỉ in số' }).click();
  await form.getByRole('button', { name: 'Vẽ lại mặt sau' }).click();
  await expect(back.getByRole('img')).not.toHaveAttribute('src', before!);
  await expect(form).toHaveCount(0);
  await customer.screenshot({ path: 'test-results/back-made.png', fullPage: true });
  await customer.setViewportSize({ width: 375, height: 812 });
  await back.getByRole('button', { name: 'Đổi tên, số' }).click();
  const overflow = await customer.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await customer.screenshot({ path: 'test-results/back-phone.png', fullPage: true });
  await form.getByRole('button', { name: 'Thôi' }).click();
  await customer.setViewportSize({ width: 1280, height: 900 });

  for (const view of [back, customer.getByTestId('view-CLOSE_UP')]) {
    await view.getByRole('button', { name: 'Duyệt' }).click();
    await expect(view.getByText('Đã duyệt')).toBeVisible();
  }

  // The team list knows without a reload that the shirts print a number and no name.
  await customer.getByRole('button', { name: 'Tiếp tục: Số lượng và size' }).click();
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('2');
  await expect(customer.getByLabel('Size dòng 1')).toBeVisible();
  await expect(customer.getByRole('columnheader', { name: 'Số áo', exact: true })).toBeVisible();
  await expect(customer.getByRole('columnheader', { name: 'Tên dài', exact: true })).toHaveCount(0);
});

test('a team kit asks how many shirts first, and one shirt only picks its size', async ({
  browser,
  request,
}) => {
  const token = await tokenFor(request, CUSTOMER.email);
  const id = await footballAtStep2(request, token);
  const customer = await open(browser, CUSTOMER);
  // With the 3 views approved, the design opens on step 2.
  await customer.goto(`/design/${id}`);
  await expect(customer).toHaveURL(/\?buoc=2$/);

  // The guide is visible before entering a count.
  await expect(customer.getByLabel('Bạn đặt bao nhiêu áo?')).toBeVisible();
  await expect(customer.getByRole('table', { name: 'Bảng size áo tham khảo' })).toBeVisible();
  const roster = customer.getByRole('table', { name: 'Danh sách áo' });
  await expect(roster).toHaveCount(0);

  // One shirt: its size, with the design's name and number.
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('1');
  const single = customer.getByTestId('single-shirt');
  await expect(single.getByLabel('Tên in sau lưng')).toHaveValue('Tuấn');
  await expect(single.getByLabel('Số áo')).toHaveValue('10');
  await single.getByLabel('Tên in sau lưng').fill('Duy Tiến');
  await single.getByLabel('Số áo').fill('7');
  await customer.getByRole('button', { name: 'Tiếp tục: Duyệt và chốt' }).click();
  await expect(single.getByLabel('Size áo')).toBeFocused();
  await single.getByLabel('Size áo').selectOption('L');
  await customer.screenshot({ path: 'test-results/team-list-single.png', fullPage: true });

  // Two or more: the table of names, numbers and sizes.
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('10');
  await expect(roster.getByRole('row')).toHaveCount(11);
  await expect(customer.getByLabel('Tên dòng 1', { exact: true })).toHaveValue('Duy Tiến');
  await expect(customer.getByLabel('Số áo dòng 1', { exact: true })).toHaveValue('7');
  await expect(customer.getByLabel('Size dòng 1', { exact: true })).toHaveValue('L');
  await expect(customer.getByLabel('Tên dòng 2')).toHaveValue('');
  await expect(single).toHaveCount(0);

  // Back to one shirt, and on to the review with it.
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('1');
  await expect(single.getByLabel('Size áo')).toHaveValue('L');
  await customer.getByRole('button', { name: 'Tiếp tục: Duyệt và chốt' }).click();
  await expect(customer).toHaveURL(/\?buoc=3$/);

  const saved = await (
    await request.get(`${API}/design/sessions/${id}`, { headers: auth(token) })
  ).json();
  expect(saved.specSnapshot.kitOrder.members).toEqual([
    { name: 'Duy Tiến', number: '7', size: 'L', lines: '' },
  ]);
});

test('a team list with empty names and numbers asks once before going on', async ({
  browser,
  request,
}) => {
  const token = await tokenFor(request, CUSTOMER.email);
  const id = await footballAtStep2(request, token);
  const customer = await open(browser, CUSTOMER);
  await customer.goto(`/design/${id}`);
  await expect(customer).toHaveURL(/\?buoc=2$/);

  // Three shirts with only their sizes: no red "Thiếu tên" any more.
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('3');
  await expect(customer.getByLabel('Tên dòng 1')).toHaveValue('Tuấn');
  await expect(customer.getByLabel('Số áo dòng 1')).toHaveValue('10');
  await customer.getByLabel('Tên dòng 1').clear();
  await customer.getByLabel('Số áo dòng 1').clear();
  for (const [row, size] of [
    [1, 'S'],
    [2, 'M'],
    [3, 'L'],
  ] as const) {
    await customer.getByLabel(`Size dòng ${row}`).selectOption(size);
  }
  await customer.getByRole('button', { name: 'Tiếp tục: Duyệt và chốt' }).click();
  await expect(customer.getByText('Thiếu tên')).toHaveCount(0);

  // One question for the 3 rows; going back keeps the customer on step 2.
  const dialog = customer.getByRole('dialog');
  await expect(dialog).toContainText('Có 3 áo chưa có tên hoặc số. Bạn chắc chắn chưa?');
  await customer.screenshot({ path: 'test-results/team-list-unfilled.png', fullPage: true });
  await dialog.getByRole('button', { name: 'Quay lại điền' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(customer).toHaveURL(/\?buoc=2$/);

  // A name on one row leaves 2 to ask about; going on saves the list as it is.
  await customer.getByLabel('Tên dòng 1').fill('Minh');
  await customer.getByLabel('Số áo dòng 1').fill('7');
  await customer.getByRole('button', { name: 'Tiếp tục: Duyệt và chốt' }).click();
  await expect(dialog).toContainText('Có 2 áo chưa có tên hoặc số.');
  await dialog.getByRole('button', { name: 'Đúng, tiếp tục' }).click();
  await expect(customer).toHaveURL(/\?buoc=3$/);

  const saved = await (
    await request.get(`${API}/design/sessions/${id}`, { headers: auth(token) })
  ).json();
  expect(saved.specSnapshot.kitOrder.members).toEqual([
    { name: 'Minh', number: '7', size: 'S', lines: '' },
    { name: '', number: '', size: 'M', lines: '' },
    { name: '', number: '', size: 'L', lines: '' },
  ]);
});
