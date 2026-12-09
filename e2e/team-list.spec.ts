import { APIRequestContext, expect, test } from '@playwright/test';
import { API, auth, open, tokenFor } from './helpers';
import { CUSTOMER } from './test-data';

const workspace = async (request: APIRequestContext, token: string, id: string) =>
  (await request.get(`${API}/design/sessions/${id}/workspace`, { headers: auth(token) })).json();

/** A football kit printing "Tuấn" and 10 on the back, with its 3 views approved: the start of step 2. */
async function footballAtStep2(request: APIRequestContext, token: string) {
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
    sample_name: 'Tuấn',
    sample_number: '10',
  };
  expect(
    (
      await request.put(`${API}/design/sessions/${id}/answers`, { headers, data: { answers } })
    ).ok(),
  ).toBe(true);
  expect(
    (await request.post(`${API}/design/sessions/${id}/answers/submit`, { headers })).ok(),
  ).toBe(true);
  expect((await request.post(`${API}/design/sessions/${id}/images`, { headers })).ok()).toBe(true);
  await expect.poll(async () => (await workspace(request, token, id)).versions.length).toBe(1);
  const { versions } = await workspace(request, token, id);
  const chosen = await request.post(`${API}/design/sessions/${id}/main-image`, {
    headers,
    data: { versionId: versions[0].id },
  });
  expect(chosen.ok()).toBe(true);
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

  // Nothing but the count at first.
  await expect(customer.getByLabel('Bạn đặt bao nhiêu áo?')).toBeVisible();
  await expect(customer.getByRole('table')).toHaveCount(0);

  // One shirt: its size, with the design's name and number.
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('1');
  await customer.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  const single = customer.getByTestId('single-shirt');
  await expect(single).toContainText('In theo thiết kế: tên Tuấn, số 10.');
  await single.getByLabel('Size áo').selectOption('L');
  await customer.screenshot({ path: 'test-results/team-list-single.png', fullPage: true });

  // Two or more: the table of names, numbers and sizes.
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('3');
  await customer.getByRole('button', { name: 'Đổi số áo' }).click();
  await expect(customer.getByRole('table').getByRole('row')).toHaveCount(4);
  await expect(single).toHaveCount(0);

  // Back to one shirt, and on to the review with it.
  await customer.getByLabel('Bạn đặt bao nhiêu áo?').fill('1');
  await customer.getByRole('button', { name: 'Đổi số áo' }).click();
  await expect(single.getByLabel('Size áo')).toHaveValue('L');
  await customer.getByRole('button', { name: 'Tiếp tục: Duyệt và chốt' }).click();
  await expect(customer).toHaveURL(/\?buoc=3$/);

  const saved = await (
    await request.get(`${API}/design/sessions/${id}`, { headers: auth(token) })
  ).json();
  expect(saved.specSnapshot.kitOrder.members).toEqual([
    { name: 'Tuấn', number: '10', size: 'L', lines: '' },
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
  await customer.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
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
