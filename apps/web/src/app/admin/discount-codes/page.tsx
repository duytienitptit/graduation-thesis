'use client';

import { FormEvent, useState } from 'react';
import { Loading, PageTitle, Pager, time, useLoad } from '@/components/admin-ui';
import { RoleGate } from '@/components/role-gate';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api, money } from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { discountError } from '@/lib/discounts';

interface Discount {
  id: string;
  code: string;
  kind: 'PERCENT' | 'FIXED';
  value: number;
  maxUses: number;
  reusable: boolean;
  minimumTotal: number;
  expiresAt: string | null;
  active: boolean;
  note: string;
  reservedUses: number;
  redeemedUses: number;
}
const offer = (item: Pick<Discount, 'kind' | 'value'>) =>
  item.kind === 'PERCENT' ? `${item.value}%` : money(item.value);
function DiscountCodes() {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(
    () => api<{ items: Discount[]; total: number }>(`/discount-codes?page=${page}`),
    [page],
  );
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [value, setValue] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [minimumTotal, setMinimumTotal] = useState('0');
  const [expiry, setExpiry] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  // Notices go to the toast, which shows wherever the admin has scrolled.
  const { notify } = useApp();
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailure('');
    try {
      const created = await api<Discount>('/discount-codes', {
        method: 'POST',
        body: JSON.stringify({
          code,
          kind,
          value: Number(value),
          maxUses: Number(maxUses),
          minimumTotal: Number(minimumTotal),
          ...(expiry ? { expiresAt: new Date(expiry).toISOString() } : {}),
          note,
        }),
      });
      setCode('');
      setValue('');
      setNote('');
      notify(`Đã tạo mã ${created.code}.`);
      setPage(1);
      reload();
    } catch (e) {
      setFailure(discountError(e));
    } finally {
      setBusy(false);
    }
  }
  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    setCode(
      'FAX-' +
        Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase(),
    );
  }
  async function copy(item: Discount, message = false) {
    try {
      await navigator.clipboard.writeText(
        message
          ? `FaxTech gửi bạn mã ${item.code}, giảm ${offer(item)}${item.minimumTotal ? ` cho đơn từ ${money(item.minimumTotal)}` : ''}${item.expiresAt ? `, hạn dùng ${time(item.expiresAt)}` : ''}. Nhập mã tại bước đặt cọc, trước khi tạo QR. Mỗi tài khoản dùng ${item.reusable ? 'được nhiều lần' : 'một lần'}; áp dụng khi mã còn lượt.`
          : item.code,
      );
      notify(message ? 'Đã sao chép lời nhắn.' : `Đã sao chép mã ${item.code}.`);
    } catch {
      notify(`Chưa sao chép được. Hãy chọn mã ${item.code} để sao chép thủ công.`, true);
    }
  }
  async function toggle(item: Discount) {
    setBusy(true);
    try {
      await api(`/discount-codes/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !item.active }),
      });
      reload();
    } catch (e) {
      notify(discountError(e), true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Mã giảm giá"
        text="Tạo mã rồi sao chép gửi cho khách. Khách nhập mã trước khi tạo QR đặt cọc."
      />
      <section className="rounded-md border border-border p-5 sm:p-6" aria-label="Tạo mã giảm giá">
        <h2 className="text-xl font-medium">Tạo mã giảm giá</h2>
        <form onSubmit={create} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="discount-code" className="text-sm font-semibold">
              Mã giảm giá *
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <Input
                id="discount-code"
                className="min-w-0 flex-1 basis-56"
                required
                pattern="[A-Z0-9][A-Z0-9_\-]{2,39}"
                minLength={3}
                maxLength={40}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Ví dụ: FAXTECH10"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-describedby="discount-code-hint"
              />
              <Button type="button" variant="outline" onClick={generate}>
                Sinh mã ngẫu nhiên
              </Button>
            </div>
            <p id="discount-code-hint" className="mt-1.5 text-xs text-muted-foreground">
              3–40 kí tự: chữ, số, - hoặc _.
            </p>
          </div>
          <FieldLabel>
            <span>Loại giảm giá *</span>
            <Select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as typeof kind);
                setValue('');
              }}
            >
              <option value="PERCENT">Giảm theo phần trăm (%)</option>
              <option value="FIXED">Giảm số tiền (VNĐ)</option>
            </Select>
          </FieldLabel>
          <FieldLabel>
            <span>Mức giảm {kind === 'PERCENT' ? '(%)' : '(VNĐ)'} *</span>
            <Input
              required
              type="number"
              min={1}
              max={kind === 'PERCENT' ? 99 : 100000000}
              step={1}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={kind === 'PERCENT' ? 'Ví dụ: 10' : 'Ví dụ: 50000'}
            />
          </FieldLabel>
          <FieldLabel>
            <span>Tổng số lượt sử dụng *</span>
            <Input
              required
              type="number"
              min={1}
              max={1000000}
              step={1}
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
            />
          </FieldLabel>
          <FieldLabel>
            <span>Giá trị đơn tối thiểu (VNĐ)</span>
            <Input
              required
              type="number"
              min={0}
              max={1000000000}
              step={1}
              value={minimumTotal}
              onChange={(e) => setMinimumTotal(e.target.value)}
            />
          </FieldLabel>
          <FieldLabel>
            <span>Hạn sử dụng</span>
            <Input
              type="datetime-local"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
            />
            <span className="text-xs font-normal text-muted-foreground">
              Để trống nếu không giới hạn.
            </span>
          </FieldLabel>
          <FieldLabel>
            <span>Ghi chú nội bộ</span>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={120}
              placeholder="Ví dụ: tặng khách đặt lại"
            />
          </FieldLabel>
          {failure && <ErrorNote className="sm:col-span-2">{failure}</ErrorNote>}
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button disabled={busy} type="submit">
              {busy ? 'Đang xử lí…' : 'Tạo mã giảm giá'}
            </Button>
            <span className="text-xs text-muted-foreground">
              Mỗi tài khoản dùng mỗi mã một lần.
            </span>
          </div>
        </form>
      </section>
      <section className="mt-8" aria-label="Danh sách mã giảm giá">
        <h2 className="mb-4 text-xl font-medium">Mã đã tạo</h2>
        <Loading data={data} error={error} />
        {data && !data.items.length && (
          <p className="rounded-md border border-border p-5 text-sm text-muted-foreground">
            Chưa có mã giảm giá.
          </p>
        )}
        {data && !!data.items.length && (
          <ul className="divide-y divide-border rounded-md border border-border">
            {data.items.map((item) => {
              const expired = !!item.expiresAt && new Date(item.expiresAt) <= new Date();
              const full = item.reservedUses >= item.maxUses;
              return (
                <li key={item.id} className="grid gap-4 p-5 lg:grid-cols-[1fr_1fr_auto]">
                  <div className="min-w-0">
                    <p className="break-all font-medium">{item.code}</p>
                    <p className="mt-1 text-sm">
                      Giảm {offer(item)}
                      {item.minimumTotal ? ` · Đơn từ ${money(item.minimumTotal)}` : ''}
                    </p>
                    {item.note && (
                      <p className="mt-2 break-words text-sm text-muted-foreground">{item.note}</p>
                    )}
                  </div>
                  <div className="text-sm">
                    <Badge
                      tone={!item.active || expired ? 'neutral' : full ? 'pending' : 'success'}
                    >
                      {!item.active
                        ? 'Đã ngừng'
                        : expired
                          ? 'Hết hạn'
                          : full
                            ? 'Hết lượt'
                            : 'Đang áp dụng'}
                    </Badge>
                    <p className="mt-2">
                      {item.redeemedUses} đã dùng · {item.reservedUses - item.redeemedUses} đang giữ
                      · {Math.max(0, item.maxUses - item.reservedUses)} còn lại
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      {item.expiresAt
                        ? `Hạn dùng: ${time(item.expiresAt)}`
                        : 'Không giới hạn thời gian'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-start gap-2 lg:max-w-64">
                    <Button
                      variant="outline"
                      disabled={!item.active || expired || full}
                      onClick={() => copy(item)}
                    >
                      Sao chép mã
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!item.active || expired || full}
                      onClick={() => copy(item, true)}
                    >
                      Sao chép lời nhắn
                    </Button>
                    <Button variant="ghost" disabled={busy} onClick={() => toggle(item)}>
                      {item.active ? 'Ngừng mã' : 'Bật mã'}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {data && <Pager page={page} setPage={setPage} count={data.items.length} />}
      </section>
    </div>
  );
}
export default function DiscountCodesPage() {
  return <RoleGate roles={['ADMIN']}>{() => <DiscountCodes />}</RoleGate>;
}
