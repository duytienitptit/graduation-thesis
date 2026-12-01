'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ColouredShirtPreview, Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { FieldLabel, Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Swatch } from '@/components/ui/swatch';
import {
  ApiError,
  createSession,
  DesignTemplate,
  getQuote,
  money,
  PricedOption,
  Product,
  Quote,
  templateImageUrl,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { cn } from '@/lib/utils';

export const SHIRT_TYPES: Record<string, string> = {
  PRINTED: 'Áo in hình',
  FOOTBALL: 'Đá bóng',
  VOLLEYBALL: 'Bóng chuyền',
};

const withPrice = (option: PricedOption) =>
  option.price > 0 ? `${option.name} (+${money(option.price)})` : option.name;

/** Choose specs with a live price, then start a design session, from a gallery template if given. */
export function Configure({
  product,
  template,
  close,
}: {
  product: Product;
  template?: DesignTemplate;
  close: () => void;
}) {
  const router = useRouter();
  const { user } = useApp();
  const [colourId, setColourId] = useState(product.colours[0].id);
  const [materialId, setMaterialId] = useState(product.materials[0].id);
  const [size, setSize] = useState(product.sizes[0].id);
  const [quantity, setQuantity] = useState('1');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const validQuantity = /^[1-9]\d*$/.test(quantity) && Number(quantity) <= 100_000;
  const customer = user?.role === 'CUSTOMER';
  const colour = product.colours.find((option) => option.id === colourId);

  // A short wait keeps typing a quantity from sending a request per digit.
  useEffect(() => {
    setQuote(null);
    if (!validQuantity) return;
    let live = true;
    const timer = setTimeout(() => {
      getQuote({ productId: product.id, colourId, materialId, size, quantity: Number(quantity) })
        .then((next) => {
          if (!live) return;
          setQuote(next);
          setError(null);
        })
        .catch((e: ApiError) => live && setError(e.message));
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [product.id, colourId, materialId, size, quantity, validQuantity]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const session = await createSession({
        productId: product.id,
        colourId,
        materialId,
        size,
        quantity: Number(quantity),
        templateId: template?.id,
      });
      router.push(`/design/${session.id}`);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  const previewSrc = template ? (templateImageUrl(template) ?? undefined) : undefined;
  const helperCopy = template
    ? 'Mẫu này đã điền sẵn các lựa chọn. Bạn có thể giữ nguyên hoặc đổi ở bước sau.'
    : product.description;

  return (
    <Modal
      title={template ? `${template.name} · ${product.name}` : `Tùy chỉnh ${product.name}`}
      close={close}
      className="sm:max-w-2xl"
    >
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12 sm:items-start sm:gap-6">
        {/* Compact mobile preview row (< 640px) */}
        <div className="flex items-center gap-3 rounded-md bg-surface-subtle p-2.5 sm:hidden">
          <div className="size-14 shrink-0 overflow-hidden rounded-xs bg-surface-stone">
            <ColouredShirtPreview
              shirtType={product.shirtType}
              colourHex={colour?.hex}
              templateSrc={previewSrc}
              compact
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-xs leading-snug text-muted-foreground">{helperCopy}</p>
            <p className="mt-0.5 text-xs font-medium text-foreground">
              {colour?.name} · Size {size}
            </p>
          </div>
        </div>

        {/* Full studio preview plate (>= 640px) */}
        <div className="hidden sm:col-span-5 sm:block">
          <ColouredShirtPreview
            shirtType={product.shirtType}
            colourHex={colour?.hex}
            templateSrc={previewSrc}
          />
          {helperCopy && (
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{helperCopy}</p>
          )}
        </div>

        <form className="flex flex-col gap-3.5 sm:col-span-7 sm:gap-4" onSubmit={submit}>
          <div>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-foreground">Màu áo</span>
              {colour && <span className="text-muted-foreground">{withPrice(colour)}</span>}
            </div>
            <div role="group" aria-label="Màu áo" className="mt-1.5 flex flex-wrap gap-1.5 sm:mt-2 sm:gap-2">
              {product.colours.map((option) => (
                <Swatch
                  key={option.id}
                  label={withPrice(option)}
                  hex={option.hex}
                  selected={colourId === option.id}
                  showLabel={false}
                  onClick={() => setColourId(option.id)}
                  className="size-9 max-sm:size-11"
                />
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-foreground">Size</span>
              <span className="text-xs text-muted-foreground">Size đại diện báo giá</span>
            </div>
            <div
              role="group"
              aria-label="Size"
              className="mt-1.5 grid grid-cols-6 gap-1.5 sm:mt-2"
            >
              {product.sizes.map((option) => {
                const selected = size === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={withPrice(option)}
                    onClick={() => setSize(option.id)}
                    className={cn(
                      'inline-flex min-h-11 flex-col items-center justify-center rounded-sm border px-1 text-sm font-medium tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                      selected
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border-strong bg-background text-foreground hover:border-foreground',
                    )}
                  >
                    <span>{option.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_6.75rem] gap-2.5 sm:grid-cols-2 sm:gap-3">
            <FieldLabel className="font-medium">
              <span>Chất liệu</span>
              <Select
                value={materialId}
                onChange={(event) => setMaterialId(event.target.value)}
              >
                {product.materials.map((option) => (
                  <option key={option.id} value={option.id}>
                    {withPrice(option)}
                  </option>
                ))}
              </Select>
            </FieldLabel>

            <FieldLabel className="font-medium">
              <span>Số lượng</span>
              <Input
                type="number"
                min={1}
                max={100_000}
                step={1}
                required
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className="tabular-nums"
              />
            </FieldLabel>
          </div>

          <div
            aria-live="polite"
            className="rounded-md bg-surface-subtle p-3.5 text-sm tabular-nums sm:p-4"
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-muted-foreground">Đơn giá dự kiến</span>
              <span className="font-medium text-foreground">
                {quote ? money(quote.unitPrice) : validQuantity ? 'Đang tính…' : '—'}
              </span>
            </div>

            {!!quote?.discountPercent && (
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <span className="text-muted-foreground">Ưu đãi số lượng</span>
                <span className="font-medium text-status-success-fg">
                  -{quote.discountPercent}% (gốc {money(quote.listUnitPrice)})
                </span>
              </div>
            )}

            <div className="mt-2.5 flex items-baseline justify-between gap-3 border-t border-border pt-2.5 text-base">
              <span className="font-medium text-foreground">Tổng dự kiến</span>
              <strong className="font-semibold text-foreground">
                {quote ? money(quote.total) : '—'}
              </strong>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Giá chốt khi cửa hàng gọi điện xác nhận đơn với bạn.
            </p>
          </div>

          {!validQuantity && (
            <p className="text-xs font-medium text-destructive">Số lượng từ 1 đến 100.000 áo.</p>
          )}
          {error && <ErrorNote className="mt-0">{error}</ErrorNote>}
          {!customer && (
            <p className="text-xs font-medium text-destructive">
              Đăng nhập tài khoản khách hàng để thiết kế và đặt hàng.
            </p>
          )}

          <Button
            type="submit"
            className="h-11 w-full text-sm"
            disabled={busy || !quote || !customer}
          >
            {busy ? 'Đang tạo…' : 'Tiếp tục thiết kế'}
          </Button>
        </form>
      </div>
    </Modal>
  );
}
