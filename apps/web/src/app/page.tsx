'use client';

import { ArrowRight, CheckCircle2, Palette, Sparkles, WandSparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { Modal, ShirtArt } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  ApiError,
  createSession,
  getQuote,
  listProducts,
  money,
  PricedOption,
  Product,
  Quote,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';

const SHIRT_TYPES: Record<string, string> = {
  PRINTED: 'Áo in hình',
  FOOTBALL: 'Đá bóng',
  VOLLEYBALL: 'Bóng chuyền',
};

const withPrice = (option: PricedOption) =>
  option.price > 0 ? `${option.name} (+${money(option.price)})` : option.name;

/** The home page, open to visitors: FaxTech-1's catalog with this project's shirts. */
export default function CatalogPage() {
  const { user, askLogin } = useApp();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Product | null>(null);

  useEffect(() => {
    listProducts()
      .then(setProducts)
      .catch((e: ApiError) => setError(e.message));
  }, []);

  return (
    <>
      <div className="hero">
        <div className="hero-copy">
          <span className="hero-label">
            <span /> KHÔNG GIAN SÁNG TẠO CỦA BẠN
          </span>
          <h1>
            Biến ý tưởng
            <br />
            thành <em>dấu ấn riêng.</em>
          </h1>
          <p>
            Chọn chiếc áo bạn thích. Thiết kế cùng AI hoặc designer.
            <br />
            Phần còn lại, để FaxTech đồng hành cùng bạn.
          </p>
          <div className="hero-pills">
            <span>
              <Sparkles size={14} />
              Thiết kế bằng AI
            </span>
            <span>
              <Palette size={14} />
              Designer đồng hành
            </span>
            <span>
              <CheckCircle2 size={14} />
              Duyệt mẫu trước khi in
            </span>
          </div>
        </div>
        <div className="hero-art">
          <div className="hero-circle" />
          <div className="hero-tag">
            <span>01 — YOUR NEXT CREATION</span>
            <ArrowRight size={18} />
          </div>
          <ShirtArt />
          <div className="floating-label">
            <span className="purple-icon">
              <WandSparkles size={16} />
            </span>
            Ý tưởng nhỏ. Khả năng lớn.
          </div>
        </div>
      </div>

      <div className="section-heading">
        <div>
          <span className="eyebrow">BẮT ĐẦU TỪ MỘT CHIẾC ÁO</span>
          <h2>Bạn muốn tạo chiếc áo nào?</h2>
        </div>
        {products && <span className="muted text-sm">{products.length} loại áo có thể tùy chỉnh</span>}
      </div>

      {error && (
        <p role="alert" className="notice amber-notice">
          {error}
        </p>
      )}
      {!products && !error && <p className="muted">Đang tải danh mục…</p>}

      <div className="product-grid">
        {products?.map((product, index) => (
          <button
            key={product.id}
            className="product-card"
            onClick={() => (user ? setChosen(product) : askLogin())}
          >
            <ShirtArt variant={index} />
            <div className="product-info">
              <span className="product-category">{SHIRT_TYPES[product.shirtType]}</span>
              <h3>{product.name}</h3>
              <p>{product.description}</p>
              <div>
                <span>
                  Từ <strong>{money(product.basePrice)}</strong>
                </span>
                <span className="round-arrow">
                  <ArrowRight size={15} />
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>

      <div className="how-it-works">
        {[
          ['01', 'Chọn & tùy chỉnh', 'Loại áo, màu, chất liệu, size và số lượng.'],
          ['02', 'Sáng tạo thiết kế', 'Cùng AI hoặc designer của bạn.'],
          ['03', 'Chốt & đặt hàng', 'Duyệt các góc áo và gửi yêu cầu.'],
        ].map(([step, title, text]) => (
          <div key={step}>
            <span>{step}</span>
            <div>
              <h4>{title}</h4>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>

      {chosen && <Configure product={chosen} close={() => setChosen(null)} />}
    </>
  );
}

/** Choose specs with a live price, then start a design session. */
function Configure({ product, close }: { product: Product; close: () => void }) {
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
      });
      router.push(`/design/${session.id}`);
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <Modal title={`Tùy chỉnh ${product.name}`} close={close}>
      <form className="form-stack" onSubmit={submit}>
        {product.description && <p className="muted">{product.description}</p>}
        <div className="field-grid">
          <label>
            <span className="flex items-center gap-2">
              Màu áo
              <span
                aria-hidden
                className="inline-block size-3.5 rounded-full border border-border"
                style={{ background: colour?.hex }}
              />
            </span>
            <select value={colourId} onChange={(event) => setColourId(event.target.value)}>
              {product.colours.map((option) => (
                <option key={option.id} value={option.id}>
                  {withPrice(option)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Chất liệu
            <select value={materialId} onChange={(event) => setMaterialId(event.target.value)}>
              {product.materials.map((option) => (
                <option key={option.id} value={option.id}>
                  {withPrice(option)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Size
            <select value={size} onChange={(event) => setSize(event.target.value)}>
              {product.sizes.map((option) => (
                <option key={option.id} value={option.id}>
                  {withPrice(option)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Số lượng
            <input
              type="number"
              min={1}
              max={100_000}
              step={1}
              required
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
        </div>

        <div className="quote-box" aria-live="polite">
          <div>
            <span>Đơn giá dự kiến</span>
            <strong>{quote ? money(quote.unitPrice) : validQuantity ? 'Đang tính…' : '—'}</strong>
          </div>
          {!!quote?.discountPercent && (
            <div>
              <span>Ưu đãi theo số lượng</span>
              <span>
                {quote.discountPercent}% (giá gốc {money(quote.listUnitPrice)})
              </span>
            </div>
          )}
          <div className="quote-total">
            <span>Tổng dự kiến</span>
            <strong>{quote ? money(quote.total) : '—'}</strong>
          </div>
          <small>Giá chốt khi cửa hàng gọi điện xác nhận đơn với bạn.</small>
        </div>

        {!validQuantity && <p className="error-text">Số lượng từ 1 đến 100.000 áo.</p>}
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        {!customer && (
          <p className="error-text">Đăng nhập tài khoản khách hàng để thiết kế và đặt hàng.</p>
        )}
        <Button type="submit" disabled={busy || !quote || !customer}>
          {busy ? 'Đang tạo…' : 'Tiếp tục thiết kế'} <ArrowRight size={16} />
        </Button>
      </form>
    </Modal>
  );
}
