'use client';

import { FormEvent, useState } from 'react';
import { Badge, Loading, PageTitle, useAction, useLoad } from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { RoleGate } from '@/components/role-gate';
import { Button } from '@/components/ui/button';
import {
  AdminProduct,
  createProduct,
  listAdminProducts,
  PricedOption,
  ProductInput,
  ShirtType,
  updateProduct,
} from '@/lib/admin-api';
import { money } from '@/lib/api';

const SHIRT_TYPES: Record<ShirtType, string> = {
  PRINTED: 'Áo in hình',
  FOOTBALL: 'Áo đá bóng',
  VOLLEYBALL: 'Áo bóng chuyền',
};

const EMPTY: ProductInput = {
  name: '',
  shirtType: 'PRINTED',
  description: '',
  basePrice: 0,
  colours: [{ id: 'white', name: 'Trắng', price: 0, hex: '#ffffff' }],
  materials: [{ id: 'cotton', name: 'Cotton', price: 0 }],
  sizes: [{ id: 'M', name: 'M', price: 0 }],
  discounts: [],
  active: true,
};

function Products() {
  const { data, error, reload } = useLoad(listAdminProducts, []);
  const [editing, setEditing] = useState<AdminProduct | null | undefined>(undefined);

  return (
    <div className="mx-auto max-w-6xl">
      <PageTitle
        title="Sản phẩm & giá"
        text="Giá mới áp dụng cho các báo giá và đơn sau; đơn đã đặt giữ giá cũ."
      >
        <Button onClick={() => setEditing(null)}>Thêm sản phẩm</Button>
      </PageTitle>
      <Loading error={error} data={data} />
      {!!data?.length && (
        <div className="table-wrap table-stack">
          <table>
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th>Loại câu hỏi</th>
                <th>Giá gốc</th>
                <th>Lựa chọn</th>
                <th>Giảm theo số lượng</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id}>
                  <td data-label="Sản phẩm">
                    <strong>{p.name}</strong>
                    <small className="block text-muted-foreground">{p.id}</small>
                  </td>
                  <td data-label="Loại">{SHIRT_TYPES[p.shirtType]}</td>
                  <td data-label="Giá gốc">{money(p.basePrice)}</td>
                  <td data-label="Lựa chọn">
                    {p.shirtType === 'PRINTED' ? `${p.colours.length} màu · ` : ''}
                    {p.materials.length} chất liệu · {p.sizes.length} size
                  </td>
                  <td data-label="Giảm theo số lượng">
                    {p.discounts.map((d) => `từ ${d.minQuantity}: -${d.percent}%`).join(', ') ||
                      '—'}
                  </td>
                  <td data-label="Trạng thái">
                    {p.active ? <Badge tone="green">Đang bán</Badge> : <Badge>Tạm ẩn</Badge>}
                  </td>
                  <td>
                    <Button size="sm" variant="outline" onClick={() => setEditing(p)}>
                      Sửa
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing !== undefined && (
        <ProductForm
          product={editing}
          close={() => setEditing(undefined)}
          done={() => {
            setEditing(undefined);
            reload();
          }}
        />
      )}
    </div>
  );
}

function OptionList({
  title,
  items,
  withHex,
  onChange,
}: {
  title: string;
  items: PricedOption[];
  withHex?: boolean;
  onChange: (items: PricedOption[]) => void;
}) {
  const set = (i: number, patch: Partial<PricedOption>) =>
    onChange(items.map((item, j) => (j === i ? { ...item, ...patch } : item)));
  return (
    <fieldset className="grid gap-2 rounded-lg border p-3">
      <legend className="px-1 font-semibold">{title}</legend>
      {items.map((item, i) => (
        <div key={i} className="grid grid-cols-[1fr_1.4fr_1fr_auto] items-end gap-2 text-sm">
          <label className="grid gap-1">
            Mã
            <input
              required
              pattern="[A-Za-z0-9\-]{1,40}"
              value={item.id}
              onChange={(e) => set(i, { id: e.target.value })}
            />
          </label>
          <label className="grid gap-1">
            Tên
            <span className="flex gap-1">
              {withHex && (
                <input
                  type="color"
                  className="!w-10 !p-1"
                  value={item.hex ?? '#ffffff'}
                  onChange={(e) => set(i, { hex: e.target.value })}
                  aria-label="Màu"
                />
              )}
              <input
                required
                maxLength={80}
                value={item.name}
                onChange={(e) => set(i, { name: e.target.value })}
              />
            </span>
          </label>
          <label className="grid gap-1">
            Phụ phí (đ)
            <input
              type="number"
              min={0}
              required
              value={item.price}
              onChange={(e) => set(i, { price: Number(e.target.value) })}
            />
          </label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={items.length === 1}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            Xóa
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() =>
          onChange([
            ...items,
            { id: '', name: '', price: 0, ...(withHex ? { hex: '#000000' } : {}) },
          ])
        }
      >
        Thêm
      </Button>
    </fieldset>
  );
}

function ProductForm({
  product,
  close,
  done,
}: {
  product: AdminProduct | null;
  close: () => void;
  done: () => void;
}) {
  const [form, setForm] = useState<ProductInput>(() => {
    if (!product) return EMPTY;
    const { id: _, ...rest } = product;
    return rest;
  });
  const { busy, error, run } = useAction();
  const set = (patch: Partial<ProductInput>) => setForm((f) => ({ ...f, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const ok = await run(() => (product ? updateProduct(product.id, form) : createProduct(form)));
    if (ok) done();
  }

  return (
    <Modal title={product ? `Sửa ${product.name}` : 'Thêm sản phẩm'} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className="font-semibold">Tên</span>
            <input
              required
              minLength={2}
              maxLength={160}
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </label>
          <label className="grid gap-1.5">
            <span className="font-semibold">Loại áo (bộ câu hỏi)</span>
            <select
              value={form.shirtType}
              onChange={(e) => set({ shirtType: e.target.value as ShirtType })}
            >
              {(Object.keys(SHIRT_TYPES) as ShirtType[]).map((t) => (
                <option key={t} value={t}>
                  {SHIRT_TYPES[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5">
            <span className="font-semibold">Giá gốc mỗi áo (đ)</span>
            <input
              type="number"
              min={0}
              required
              value={form.basePrice}
              onChange={(e) => set({ basePrice: Number(e.target.value) })}
            />
          </label>
        </div>
        <label className="grid gap-1.5">
          <span className="font-semibold">Mô tả</span>
          <textarea
            rows={2}
            maxLength={2000}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </label>
        {form.shirtType === 'PRINTED' ? (
          <OptionList
            title="Màu"
            withHex
            items={form.colours}
            onChange={(colours) => set({ colours: colours as ProductInput['colours'] })}
          />
        ) : (
          // Team kits take their colours from the design; the first colour only prices the draft.
          <p className="rounded-lg border p-3 text-sm text-muted-foreground">
            Áo đội lấy màu theo thiết kế của khách, nên không cần cấu hình màu.
          </p>
        )}
        <OptionList
          title="Chất liệu"
          items={form.materials}
          onChange={(materials) => set({ materials })}
        />
        <OptionList
          title="Kích cỡ (mã là nhãn size, ví dụ M)"
          items={form.sizes}
          onChange={(sizes) => set({ sizes })}
        />
        <fieldset className="grid gap-2 rounded-lg border p-3">
          <legend className="px-1 font-semibold">Giảm theo số lượng</legend>
          {form.discounts.map((d, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 text-sm">
              <label className="grid gap-1">
                Từ số lượng
                <input
                  type="number"
                  min={1}
                  required
                  value={d.minQuantity}
                  onChange={(e) =>
                    set({
                      discounts: form.discounts.map((x, j) =>
                        j === i ? { ...x, minQuantity: Number(e.target.value) } : x,
                      ),
                    })
                  }
                />
              </label>
              <label className="grid gap-1">
                Giảm (%)
                <input
                  type="number"
                  min={0}
                  max={90}
                  required
                  value={d.percent}
                  onChange={(e) =>
                    set({
                      discounts: form.discounts.map((x, j) =>
                        j === i ? { ...x, percent: Number(e.target.value) } : x,
                      ),
                    })
                  }
                />
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => set({ discounts: form.discounts.filter((_, j) => j !== i) })}
              >
                Xóa
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => set({ discounts: [...form.discounts, { minQuantity: 10, percent: 5 }] })}
          >
            Thêm mức giảm
          </Button>
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="!w-auto"
            checked={form.active}
            onChange={(e) => set({ active: e.target.checked })}
          />
          Hiện trong danh mục và nhận thiết kế mới
        </label>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu sản phẩm'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminProductsPage() {
  return <RoleGate roles={['ADMIN']}>{() => <Products />}</RoleGate>;
}
