'use client';

import { Minus, Plus, Ruler, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { MemberList } from '@/components/kit-roster';
import { PriceLine } from '@/components/order-panel';
import { SizePicker } from '@/components/design-spec-picker';
import { Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  ApiError,
  saveRoster,
  type DesignSession,
  type Member,
  type Product,
  type Quote,
} from '@/lib/api';
import { cn } from '@/lib/utils';
import { LONG_NAME } from '@shirt-design/shared';

const MAX_ROWS = 1000;
const blank = (): Member => ({ name: '', size: '', number: '', lines: '' });
const nameLength = (name: string) => [...name.trim()].length;

/**
 * Grid columns and areas of the team table, as CSS variables: one line per person on wide screens;
 * on phones the name takes the first line, and number, size and long-name choice share the second.
 */
function tableLayout(numbers: boolean, names: boolean): CSSProperties {
  const wide = [
    ['num', '2rem'],
    ['name', 'minmax(0,1fr)'],
    numbers && ['no', '5rem'],
    ['size', '7rem'],
    names && ['lines', '9rem'],
    ['del', '2.25rem'],
  ].filter((cell): cell is string[] => !!cell);
  // The second line spans all 8 phone columns; the number needs the least room.
  const second =
    numbers && names
      ? 'no no size size size lines lines lines'
      : numbers
        ? 'no no no size size size size size'
        : names
          ? 'size size size size lines lines lines lines'
          : 'size size size size size size size size';
  return {
    '--cols-wide': wide.map(([, width]) => width).join(' '),
    '--areas-wide': `"${wide.map(([area]) => area).join(' ')}"`,
    '--cols-phone': '1.75rem repeat(6, minmax(0, 1fr)) 2.25rem',
    '--areas-phone': `"num ${Array(6).fill('name').join(' ')} del" "${second}"`,
  } as CSSProperties;
}

/** The first shirt starts from the approved design. Saved edits take precedence. */
export function OrderListStep({
  frontImage,
  session,
  product,
  onBack,
  onSaved,
}: {
  frontImage?: string | null;
  session: DesignSession;
  product: Product;
  onBack: () => void;
  onSaved: (spec: DesignSession['specSnapshot']) => void;
}) {
  const spec = session.specSnapshot;
  const team = spec.product.shirtType !== 'PRINTED';
  const printNames = team && !!session.answers.sample_name;
  const printNumbers = team && !!session.answers.sample_number;
  const sizes = useMemo(() => product.sizes.map((s) => s.id), [product]);
  const saved = spec.kitOrder?.members ?? [];

  const [counts, setCounts] = useState<Record<string, string>>(() => {
    const start: Record<string, string> = {};
    if (saved.length) for (const m of saved) start[m.size] = String(Number(start[m.size] ?? 0) + 1);
    // Sessions from before the order list kept one size and a quantity.
    else if (spec.size && spec.quantity && sizes.includes(spec.size))
      start[spec.size] = String(spec.quantity);
    return start;
  });
  const [draft, setDraft] = useState<Member[]>(() => {
    if (!team) return [];
    if (saved.length) return saved.map((member) => ({ ...member }));
    const { sample_name, sample_number, name_lines } = session.answers;
    const name = typeof sample_name === 'string' ? sample_name.trim() : '';
    return [
      {
        name,
        number: typeof sample_number === 'string' ? sample_number.trim() : '',
        size: '',
        lines: nameLength(name) > LONG_NAME && typeof name_lines === 'string' ? name_lines : '',
      },
    ];
  });
  const [want, setWant] = useState(team && saved.length ? String(saved.length) : '');
  const count = Number(want);
  const countValid = Number.isInteger(count) && count >= 1 && count <= MAX_ROWS;
  // Keep later rows while the customer retypes a multi-digit count.
  const rows = useMemo(() => (countValid ? draft.slice(0, count) : []), [countValid, count, draft]);
  const form = useRef<HTMLElement>(null);
  const single = team && count === 1;
  const [quote, setQuote] = useState<Quote | null>(
    spec.kitOrder?.ready ? (spec.quote ?? null) : null,
  );
  // True from a change of the list until the API has priced it.
  const [pricing, setPricing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  // Rows without a name or a number, asked about once on continue.
  const [unfilled, setUnfilled] = useState<number[] | null>(null);

  const members: Member[] = useMemo(() => {
    if (team) return rows.map((r) => ({ ...r, name: r.name.trim(), number: r.number.trim() }));
    return sizes.flatMap((size) =>
      Array.from({ length: Math.min(Number(counts[size]) || 0, 5000) }, () => ({
        ...blank(),
        size,
      })),
    );
  }, [team, rows, counts, sizes]);

  const rowError = (m: Member) => {
    // A name or a number may stay empty: continue asks once about those rows.
    if (printNumbers && m.number && !/^\d{1,3}$/.test(m.number)) return 'Số áo từ 0 đến 999';
    if (!m.size) return 'Chọn size';
    if (printNames && nameLength(m.name) > LONG_NAME && !m.lines) return 'Chọn số dòng';
    return '';
  };
  const showLines = printNames && rows.some((row) => nameLength(row.name) > LONG_NAME);
  const sized = rows.filter((row) => row.size).length;
  const errors = team ? members.map(rowError) : [];
  const valid = members.length > 0 && errors.every((e) => !e);
  const nameLabel = printNames ? 'Tên in sau lưng' : 'Tên thành viên';
  const duplicates = printNumbers
    ? [...new Set(members.map((m) => m.number).filter((n, i, all) => n && all.indexOf(n) !== i))]
    : [];

  // The price comes from the API for the list as it is now; a newer list wins over an older answer.
  const sequence = useRef(0);
  useEffect(() => {
    if (!valid) {
      setQuote(null);
      setPricing(false);
      return;
    }
    const mine = ++sequence.current;
    setPricing(true);
    const timer = setTimeout(() => {
      saveRoster(session.id, members).then(
        (next) => {
          if (mine === sequence.current) {
            setQuote(next.quote ?? null);
            setPricing(false);
          }
        },
        () => {
          if (mine === sequence.current) {
            setQuote(null);
            setPricing(false);
          }
        },
      );
    }, 600);
    return () => clearTimeout(timer);
  }, [valid, members, session.id]);

  function changeCount(value: string) {
    setWant(value);
    setShowErrors(false);
    setError('');
    const n = Number(value);
    if (Number.isInteger(n) && n > draft.length && n <= MAX_ROWS) {
      setDraft([...draft, ...Array.from({ length: n - draft.length }, blank)]);
    }
  }

  function removeRow(index: number) {
    const left = rows.filter((_, j) => j !== index);
    setDraft(left);
    setWant(String(left.length));
  }

  function editRow(index: number, patch: Partial<Member>) {
    setDraft((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function next() {
    if (!valid) {
      setShowErrors(true);
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const missing =
      !team || (single && !printNames && !printNumbers)
        ? []
        : members.flatMap((m, i) =>
            (!m.name && (!single || printNames)) || (printNumbers && !m.number) ? [i + 1] : [],
          );
    if (missing.length) {
      setUnfilled(missing);
      return;
    }
    void save();
  }

  async function save() {
    setUnfilled(null);
    setBusy(true);
    setError('');
    sequence.current++;
    try {
      onSaved(await saveRoster(session.id, members));
    } catch (e) {
      setError(
        (e as ApiError).code === 'invalid-roster'
          ? 'Danh sách còn dòng chưa đúng. Bạn kiểm tra tên, số và size nhé.'
          : (e as ApiError).message,
      );
    } finally {
      setBusy(false);
      // Saving drops any price still on its way, so nothing is pricing any more.
      setPricing(false);
    }
  }

  return (
    <section ref={form} aria-label="Số lượng và size" className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-10">
        <div className="min-w-0 space-y-5">
          <div className="flex items-center gap-4 sm:gap-6">
            {frontImage && (
              <img
                src={frontImage}
                alt="Mặt trước áo đã duyệt"
                className="size-24 shrink-0 rounded-lg bg-surface-stone object-contain sm:size-36"
              />
            )}
            <div>
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                {team ? 'Danh sách áo của đội' : 'Số lượng theo size'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {team
                  ? 'Nhập số lượng rồi chọn size cho từng áo.'
                  : 'Nhập số lượng bên dưới từng size. Giá được tính theo tổng số áo.'}
              </p>
            </div>
          </div>
          {!team ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {product.sizes.map((size) => (
                <label
                  key={size.id}
                  className="flex flex-col gap-2 text-center text-sm font-medium"
                >
                  <span>{size.name}</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    className="px-1 text-center tabular-nums"
                    min={0}
                    max={5000}
                    value={counts[size.id] ?? ''}
                    placeholder="0"
                    aria-label={`Số áo size ${size.name}`}
                    onChange={(e) =>
                      setCounts({
                        ...counts,
                        [size.id]: e.target.value.replace(/\D/g, '').slice(0, 4),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ) : (
            <div>
              <label htmlFor="team-count" className="text-sm font-semibold">
                Bạn đặt bao nhiêu áo?
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-3 sm:gap-5">
                <div className="flex items-center rounded-lg border border-border-strong p-0.5 focus-within:border-foreground">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Giảm số lượng"
                    disabled={!countValid || count <= 1}
                    onClick={() => changeCount(String(count - 1))}
                  >
                    <Minus />
                  </Button>
                  <Input
                    id="team-count"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_ROWS}
                    value={want}
                    placeholder="0"
                    className="w-16 appearance-none border-0 px-0 text-center text-xl font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    aria-invalid={!countValid && (showErrors || want !== '')}
                    onChange={(e) => changeCount(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Tăng số lượng"
                    disabled={count >= MAX_ROWS}
                    onClick={() => changeCount(String(countValid ? count + 1 : 1))}
                  >
                    <Plus />
                  </Button>
                </div>
              </div>
            </div>
          )}
          {team && !countValid && (showErrors || want !== '') && (
            <p role="alert" className="text-sm text-destructive">
              Nhập số lượng từ 1 đến {MAX_ROWS} áo.
            </p>
          )}
          {single && (
            <div
              className="flex flex-wrap items-end gap-3 text-sm font-semibold"
              data-testid="single-shirt"
            >
              {printNames && (
                <label className="flex min-w-0 basis-full flex-col gap-1.5 sm:flex-1">
                  Tên in sau lưng
                  <Input
                    maxLength={40}
                    value={rows[0].name}
                    onChange={(e) => editRow(0, { name: e.target.value })}
                  />
                </label>
              )}
              {printNumbers && (
                <label className="flex flex-1 flex-col gap-1.5 sm:max-w-24">
                  Số áo
                  <Input
                    inputMode="numeric"
                    maxLength={3}
                    value={rows[0].number}
                    onChange={(e) => editRow(0, { number: e.target.value.replace(/\D/g, '') })}
                  />
                </label>
              )}
              <label className="flex flex-1 flex-col gap-1.5 sm:max-w-36">
                Size áo
                <Select
                  aria-label="Size áo"
                  value={rows[0].size}
                  aria-invalid={showErrors && !rows[0].size}
                  onChange={(e) => editRow(0, { size: e.target.value })}
                >
                  <option value="">Chọn size</option>
                  {product.sizes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </label>
              {printNames && nameLength(rows[0].name) > LONG_NAME && (
                <label className="flex basis-full flex-col gap-1.5">
                  Số dòng in tên
                  <Select
                    value={rows[0].lines}
                    aria-invalid={showErrors && !rows[0].lines}
                    onChange={(e) => editRow(0, { lines: e.target.value })}
                  >
                    <option value="">Chọn số dòng</option>
                    <option value="1">1 dòng</option>
                    <option value="2">2 dòng</option>
                  </Select>
                </label>
              )}
            </div>
          )}
          {rows.length > 1 && (
            <div className="space-y-2">
              <div className="flex justify-between gap-2 text-sm">
                <span className="font-medium">Đã chọn size</span>
                <span className="tabular-nums">
                  {sized} / {rows.length} áo
                </span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-surface-subtle"
                aria-hidden="true"
              >
                <div
                  className="h-full bg-foreground"
                  style={{ width: `${(sized / rows.length) * 100}%` }}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                {printNames
                  ? 'Tên sẽ được in sau lưng áo.'
                  : 'Tên chỉ dùng để đóng gói, không in lên áo.'}
              </p>
            </div>
          )}
        </div>
        <aside className="self-start space-y-3">
          <h3 className="flex items-center gap-2 font-semibold">
            <Ruler className="size-5" aria-hidden="true" />
            Bảng size tham khảo
          </h3>
          <SizePicker
            sizes={product.sizes}
            selected={single ? rows[0]?.size : undefined}
            choose={single ? (id) => editRow(0, { size: id }) : undefined}
          />
        </aside>
      </div>
      {team && (
        <>
          {rows.length > 1 && (
            // One layout for both sizes: a row per person on wide screens, a two-line card on phones.
            <div
              role="table"
              aria-label="Danh sách áo"
              className="rounded-lg border border-border text-sm"
              style={tableLayout(printNumbers, showLines)}
            >
              <div
                role="row"
                className="sticky top-15 z-10 hidden gap-x-2 rounded-t-md border-b border-border bg-surface-subtle px-2 py-2 text-xs font-medium text-muted-foreground sm:grid sm:grid-cols-[var(--cols-wide)] sm:[grid-template-areas:var(--areas-wide)]"
              >
                <span role="columnheader" className="px-1" style={{ gridArea: 'num' }}>
                  #
                </span>
                <span role="columnheader" style={{ gridArea: 'name' }}>
                  {nameLabel}
                </span>
                {printNumbers && (
                  <span role="columnheader" style={{ gridArea: 'no' }}>
                    Số áo
                  </span>
                )}
                <span role="columnheader" style={{ gridArea: 'size' }}>
                  Size
                </span>
                {showLines && (
                  <span role="columnheader" style={{ gridArea: 'lines' }}>
                    Tên dài
                  </span>
                )}
                <span role="columnheader" style={{ gridArea: 'del' }}>
                  <span className="sr-only">Xóa</span>
                </span>
              </div>
              {rows.map((row, i) => {
                const problem = showErrors ? errors[i] : '';
                const long = printNames && nameLength(row.name) > LONG_NAME;
                return (
                  <div
                    role="row"
                    key={i}
                    className={cn(
                      'grid grid-cols-[var(--cols-phone)] items-start gap-x-2 gap-y-2 border-t border-border px-2 py-3 focus-within:bg-surface-subtle [grid-template-areas:var(--areas-phone)] [&:nth-child(2)]:border-t-0 sm:grid-cols-[var(--cols-wide)] sm:gap-y-0 sm:py-2.5 sm:[grid-template-areas:var(--areas-wide)]',
                      problem && 'bg-status-danger-bg/40',
                    )}
                  >
                    <span
                      role="cell"
                      className="px-1 py-2 text-xs text-muted-foreground tabular-nums"
                      style={{ gridArea: 'num' }}
                    >
                      {i + 1}
                    </span>
                    <div role="cell" className="min-w-0" style={{ gridArea: 'name' }}>
                      <Input
                        aria-label={`Tên dòng ${i + 1}`}
                        maxLength={40}
                        value={row.name}
                        className="sm:h-10"
                        placeholder={nameLabel}
                        onChange={(e) => editRow(i, { name: e.target.value })}
                      />
                      {problem && (
                        <p className="mt-1 text-xs font-medium text-destructive">{problem}</p>
                      )}
                    </div>
                    {printNumbers && (
                      <div role="cell" className="min-w-0" style={{ gridArea: 'no' }}>
                        <Input
                          aria-label={`Số áo dòng ${i + 1}`}
                          inputMode="numeric"
                          maxLength={3}
                          value={row.number}
                          className="sm:h-10 tabular-nums"
                          placeholder="Số áo"
                          aria-invalid={showErrors && !!row.number && !/^\d{1,3}$/.test(row.number)}
                          onChange={(e) =>
                            editRow(i, { number: e.target.value.replace(/\D/g, '') })
                          }
                        />
                      </div>
                    )}
                    <div role="cell" className="min-w-0" style={{ gridArea: 'size' }}>
                      <Select
                        aria-label={`Size dòng ${i + 1}`}
                        value={row.size}
                        className="sm:h-10"
                        aria-invalid={showErrors && !row.size}
                        onChange={(e) => editRow(i, { size: e.target.value })}
                      >
                        <option value="">Chọn size</option>
                        {product.sizes.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {showLines && (
                      <div
                        role="cell"
                        className={cn('min-w-0', !long && 'max-sm:hidden')}
                        style={{ gridArea: 'lines' }}
                      >
                        {long ? (
                          <Select
                            aria-label={`Số dòng tên dòng ${i + 1}`}
                            value={row.lines}
                            aria-invalid={showErrors && !row.lines}
                            className="sm:h-10"
                            onChange={(e) => editRow(i, { lines: e.target.value })}
                          >
                            <option value="">Tên dài: chọn</option>
                            <option value="1">1 dòng</option>
                            <option value="2">2 dòng</option>
                          </Select>
                        ) : (
                          <span className="inline-block py-2 text-xs text-muted-foreground">—</span>
                        )}
                      </div>
                    )}
                    <div role="cell" style={{ gridArea: 'del' }}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Xóa dòng ${i + 1}`}
                        onClick={() => removeRow(i)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
              <div className="border-t border-border p-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={rows.length >= MAX_ROWS}
                  onClick={() => {
                    setDraft([...rows, blank()]);
                    setWant(String(rows.length + 1));
                  }}
                >
                  <Plus aria-hidden="true" />
                  Thêm dòng
                </Button>
              </div>
            </div>
          )}
          {duplicates.length > 0 && (
            <p className="text-xs font-medium text-status-pending-fg">
              Số áo bị trùng: {duplicates.join(', ')}. Bạn kiểm tra lại nếu không cố ý.
            </p>
          )}
        </>
      )}

      <div className="flex flex-col gap-4 rounded-xl bg-surface-subtle p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
        <div className="text-sm">
          <p className="mb-1 text-base font-semibold">
            Tổng <strong className="font-semibold tabular-nums">{members.length}</strong> áo
          </p>
          <p data-testid="order-list-quote" aria-live="polite" aria-busy={pricing}>
            {!members.length ? (
              <span className="text-muted-foreground">Nhập số lượng để xem giá tạm tính</span>
            ) : !valid ? (
              <span className="text-muted-foreground">
                {single
                  ? errors[0] + ' để xem giá tạm tính'
                  : sized < rows.length
                    ? 'Chọn đủ size các dòng để tính tổng tiền'
                    : 'Kiểm tra thông tin in trên áo'}
              </span>
            ) : pricing && !quote ? (
              <span className="text-muted-foreground">Đang tính giá…</span>
            ) : (
              // While a newer list is priced, the last price stays, dimmed.
              <span className={pricing ? 'opacity-60' : undefined}>
                <PriceLine quote={quote} />
              </span>
            )}
          </p>
          {error && (
            <p role="alert" className="mt-1 text-xs font-medium text-destructive">
              {error}
            </p>
          )}
          {showErrors && !valid && !error && (!team || countValid) && (
            <p className="mt-1 text-xs font-medium text-destructive">
              {!members.length
                ? 'Hãy nhập số lượng áo.'
                : single
                  ? errors[0]
                  : `Dòng ${errors.findIndex(Boolean) + 1}: ${errors.find(Boolean)}.`}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="ghost" onClick={onBack}>
            Quay lại: Thiết kế
          </Button>
          <Button type="button" disabled={busy} onClick={next}>
            {busy ? 'Đang lưu…' : 'Tiếp tục: Duyệt và chốt'}
          </Button>
        </div>
      </div>

      {unfilled && (
        <Modal
          title={`Có ${unfilled.length} áo chưa có tên hoặc số. Bạn chắc chắn chưa?`}
          close={() => setUnfilled(null)}
          className="max-w-md"
        >
          <p className="text-sm text-muted-foreground">
            {unfilled.length === members.length
              ? 'Tất cả các dòng'
              : `Dòng ${unfilled.slice(0, 12).join(', ')}${unfilled.length > 12 ? '…' : ''}`}{' '}
            còn trống {printNumbers ? 'tên hoặc số áo' : 'tên'}.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUnfilled(null)}>
              Quay lại điền
            </Button>
            <Button type="button" onClick={() => void save()}>
              Đúng, tiếp tục
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}

/** Step 2 of a locked design: the list it was locked with, to look at only. */
export function LockedOrderList({
  session,
  onBack,
  onNext,
}: {
  session: DesignSession;
  onBack: () => void;
  onNext: () => void;
}) {
  const spec = session.specSnapshot;
  const members = spec.kitOrder?.members ?? [];
  const total = members.length || spec.quantity;
  return (
    <section aria-label="Số lượng và size" className="space-y-6" data-testid="locked-order-list">
      <div>
        <h2 className="text-xl font-medium tracking-tight sm:text-2xl">
          {spec.product.shirtType === 'PRINTED' ? 'Số lượng và size' : 'Danh sách áo của đội'}
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Thiết kế đã chốt nên danh sách không sửa được nữa. Cần đổi số lượng hoặc size, bạn chọn
          “Cần sửa” khi xác nhận đơn, cửa hàng sẽ gọi lại cho bạn.
        </p>
      </div>
      {members.length ? (
        <MemberList members={members} />
      ) : spec.size && spec.quantity ? (
        <p className="text-sm tabular-nums">
          Size {spec.size}: <strong className="font-medium">{spec.quantity}</strong>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <div className="text-sm">
          <p className="mb-1 text-base font-semibold">
            Tổng <strong className="font-medium text-foreground tabular-nums">{total}</strong> áo
          </p>
          <p data-testid="order-list-quote">
            <PriceLine quote={spec.quote ?? null} />
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
            Quay lại: Thiết kế
          </Button>
          <Button type="button" onClick={onNext}>
            Tiếp tục: Duyệt và chốt
          </Button>
        </div>
      </div>
    </section>
  );
}
