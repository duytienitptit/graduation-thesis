'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { ApiError, createSession, getQuote, listProducts, money, Product, Quote } from '@/lib/api';
import { useUser } from '@/lib/use-user';

const OPTION =
  'cursor-pointer border border-mist bg-white/60 px-4 py-2 transition-colors hover:border-cobalt has-checked:border-cobalt has-checked:bg-cobalt has-checked:text-white has-focus-visible:ring-3 has-focus-visible:ring-ring/50';

/** The extra cost of a choice, shown only when it adds something. */
function Extra({ price }: { price: number }) {
  return price > 0 ? <span className="opacity-70">+{money(price)}</span> : null;
}

function Group({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="mt-8">
      <legend className="font-semibold">{legend}</legend>
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

export default function NewDesignPage() {
  const router = useRouter();
  const { user } = useUser();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [productId, setProductId] = useState('');
  const [colourId, setColourId] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [size, setSize] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);

  useEffect(() => {
    if (!user) return;
    listProducts()
      .then(setProducts)
      .catch((e: ApiError) => setError(e.message));
  }, [user]);

  const product = products?.find((candidate) => candidate.id === productId);
  const validQuantity = /^[1-9]\d*$/.test(quantity);
  const ready = product && colourId && materialId && size && validQuantity;

  // The price follows every choice; a short wait keeps typing a quantity from sending each digit.
  useEffect(() => {
    setQuote(null);
    if (!ready) return;
    let live = true;
    const timer = setTimeout(() => {
      getQuote({ productId, colourId, materialId, size, quantity: Number(quantity) })
        .then((next) => live && setQuote(next))
        .catch((e: ApiError) => live && setError(e.message));
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ready, productId, colourId, materialId, size, quantity]);

  function chooseProduct(id: string) {
    setProductId(id);
    // Options differ per product, so earlier choices may no longer exist.
    setColourId('');
    setMaterialId('');
    setSize('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const session = await createSession({
        productId,
        colourId,
        materialId,
        size,
        quantity: Number(quantity),
      });
      router.push(`/design/${session.id}`);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8">
      <AppHeader user={user} />

      <main className="mt-10">
        <h1 className="overprint text-6xl font-extrabold sm:text-7xl">Chọn áo</h1>

        <form onSubmit={submit}>
          <fieldset className="mt-8">
            <legend className="font-semibold">Loại áo</legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {products?.map((option) => (
                <label key={option.id} className={`${OPTION} grid gap-1 py-5 text-center`}>
                  <input
                    type="radio"
                    name="product"
                    className="sr-only"
                    checked={productId === option.id}
                    onChange={() => chooseProduct(option.id)}
                  />
                  <span className="text-lg font-medium">{option.name}</span>
                  <span className="text-sm opacity-80">Từ {money(option.basePrice)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {product && (
            <>
              {product.description && (
                <p className="mt-3 text-muted-foreground">{product.description}</p>
              )}

              <Group legend="Màu áo">
                {product.colours.map((colour) => (
                  <label key={colour.id} className={`${OPTION} flex items-center gap-2`}>
                    <input
                      type="radio"
                      name="colour"
                      className="sr-only"
                      checked={colourId === colour.id}
                      onChange={() => setColourId(colour.id)}
                    />
                    <span
                      aria-hidden
                      className="size-4 rounded-full border border-mist"
                      style={{ background: colour.hex }}
                    />
                    {colour.name}
                    <Extra price={colour.price} />
                  </label>
                ))}
              </Group>

              <Group legend="Chất liệu">
                {product.materials.map((material) => (
                  <label key={material.id} className={`${OPTION} flex items-center gap-2`}>
                    <input
                      type="radio"
                      name="material"
                      className="sr-only"
                      checked={materialId === material.id}
                      onChange={() => setMaterialId(material.id)}
                    />
                    {material.name}
                    <Extra price={material.price} />
                  </label>
                ))}
              </Group>

              <Group legend="Size">
                {product.sizes.map((option) => (
                  <label key={option.id} className={`${OPTION} flex items-center gap-2`}>
                    <input
                      type="radio"
                      name="size"
                      className="sr-only"
                      checked={size === option.id}
                      onChange={() => setSize(option.id)}
                    />
                    {option.name}
                    <Extra price={option.price} />
                  </label>
                ))}
              </Group>

              <div className="mt-8">
                <label htmlFor="quantity" className="font-semibold">
                  Số lượng
                </label>
                <input
                  id="quantity"
                  type="number"
                  min={1}
                  step={1}
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="mt-3 block w-32 border border-mist bg-white px-3 py-2 outline-none focus-visible:border-cobalt focus-visible:ring-3 focus-visible:ring-ring/50"
                />
              </div>

              <section aria-live="polite" className="mt-8 border-y border-mist py-4">
                {quote ? (
                  <dl className="grid grid-cols-[1fr_auto] gap-y-1">
                    <dt>Đơn giá</dt>
                    <dd className="text-right">{money(quote.unitPrice)}</dd>
                    {quote.discountPercent > 0 && (
                      <>
                        <dt className="text-muted-foreground">Giảm theo số lượng</dt>
                        <dd className="text-right text-muted-foreground">
                          {quote.discountPercent}% (giá gốc {money(quote.listUnitPrice)})
                        </dd>
                      </>
                    )}
                    <dt className="font-semibold">Tổng dự kiến</dt>
                    <dd className="text-right font-semibold">{money(quote.total)}</dd>
                  </dl>
                ) : (
                  <p className="text-muted-foreground">
                    {ready ? 'Đang tính giá…' : 'Chọn màu, chất liệu và size để xem giá.'}
                  </p>
                )}
                <p className="mt-2 text-sm text-muted-foreground">
                  Giá chốt khi cửa hàng gọi điện xác nhận đơn với bạn.
                </p>
              </section>

              <Button type="submit" size="lg" className="mt-8" disabled={!ready || busy}>
                {busy ? 'Đang tạo…' : 'Tiếp tục'}
              </Button>
            </>
          )}
        </form>

        {error && <ErrorNote>{error}</ErrorNote>}
      </main>
    </div>
  );
}
