import { expect, test, type Page } from '@playwright/test';

async function fakeInbox(page: Page) {
  const rows = ['WAITING', 'WAITING', 'ASSIGNED', 'DONE'].map((status, index) => ({
    status,
    id: 't' + index,
    sessionId: 's' + index,
    templateId: 'national-02-argentina-rays',
    title: 'Argentina tia xanh trắng',
    preview: index < 2 ? 'hello' : 'Bản mẫu',
    own: true,
    unread: 0,
    updatedAt: '2026-12-21T17:10:00Z',
  }));
  const deleted: string[] = [];
  await page.route(/\/(auth\/me|messages\/inbox|tasks\/t\d)/, async (route) => {
    const req = route.request();
    if (req.resourceType() !== 'fetch') return route.fallback();
    const { pathname, searchParams } = new URL(req.url());
    const headers = {
      'access-control-allow-origin': new URL(page.url()).origin,
      'access-control-allow-credentials': 'true',
    };
    if (pathname === '/auth/me')
      return route.fulfill({ headers, json: { id: 'customer', role: 'CUSTOMER', name: 'Lan' } });
    if (pathname === '/messages/inbox') return route.fulfill({ headers, json: rows });
    if (req.method() === 'DELETE') {
      const index = rows.findIndex((row) => pathname === '/messages/inbox/' + row.id);
      if (rows[index]?.status !== searchParams.get('status'))
        return route.fulfill({ headers, status: 409, json: {} });
      deleted.push(rows[index].id);
      rows.splice(index, 1);
      return route.fulfill({ headers, status: 204 });
    }
    if (pathname.endsWith('/messages')) return route.fulfill({ headers, json: [] });
    return route.fulfill({
      headers,
      json: { id: 't1', side: 'CUSTOMER', status: 'WAITING', requirement: 'hello' },
    });
  });
  return { rows, deleted };
}

test('remove only the confirmed waiting conversation, including when titles and previews match', async ({
  page,
}) => {
  const { deleted } = await fakeInbox(page);
  await page.goto('/messages?chat=t1');
  const buttons = page.getByRole('button', { name: /Xóa hội thoại/ });
  const dialog = page.getByRole('dialog');
  await buttons.nth(1).click();
  await dialog.getByRole('button', { name: 'Giữ lại' }).click();
  expect(deleted).toEqual([]);
  await buttons.nth(1).click();
  await dialog.getByRole('button', { name: 'Xóa và hủy yêu cầu' }).click();
  await expect(page).toHaveURL(/\/messages$/);
  await expect(buttons).toHaveCount(3);
  expect(deleted).toEqual(['t1']);
  await page.reload();
  await expect(buttons).toHaveCount(3);
  await expect(page.locator('a[href="/messages?chat=t0"]')).toBeVisible();
});

test('mobile requires another confirmation if a designer takes the request', async ({ page }) => {
  const { rows, deleted } = await fakeInbox(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/messages');
  const buttons = page.getByRole('button', { name: /Xóa hội thoại/ });
  const dialog = page.getByRole('dialog');
  await buttons.first().click();
  rows[0].status = 'ASSIGNED';
  await dialog.getByRole('button', { name: 'Xóa và hủy yêu cầu' }).click();
  await expect(page.getByText(/Trạng thái yêu cầu vừa thay đổi/)).toBeVisible();
  expect(deleted).toEqual([]);
  await expect(page.locator('a[href="/messages?chat=t0"]')).toContainText('Đang trao đổi');
  await buttons.first().click();
  await expect(dialog).toContainText('Designer vẫn tiếp tục');
  await dialog.getByRole('button', { name: 'Xóa khỏi hộp thư' }).click();
  await expect(buttons).toHaveCount(3);
  expect(deleted).toEqual(['t0']);
});
