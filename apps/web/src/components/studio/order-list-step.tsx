'use client';

import { ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { MemberList } from '@/components/kit-roster';
import { PriceLine } from '@/components/order-panel';
import { SizePicker, sizeKey } from '@/components/design-spec-picker';
import { Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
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
 * Reads rows pasted from Excel or Google Sheets: tab, comma or semicolon between cells. `columns` is
 * how many a row should have (name, number if printed, size). A leading row number (STT) is dropped;
 * `extra` counts the rows that still have more cells, whose extra cells end up in the name.
 */
export function parseRoster(
  text: string,
  sizes: string[],
  columns = 3,
): { rows: Member[]; extra: number } {
  let extra = 0;
  const rows = text
    .split(/\r?\n/)
    .map((line) =>
      line
        .split(/\t|;|,/)
        .map((cell) => cell.trim())
        .filter(Boolean),
    )
    .filter((cells) => cells.length)
    .map((line) => {
      let cells = line;
      const shirtNumber = (cell: string) => /^\d{1,3}$/.test(cell);
      if (
        cells.length > columns &&
        /^\d+$/.test(cells[0]) &&
        (columns < 3 || cells.slice(1).some(shirtNumber))
      )
        cells = cells.slice(1);
      if (cells.length > columns) extra++;
      const row = blank();
      const name: string[] = [];
      for (const cell of cells) {
        const size = sizeKey(cell);
        if (!row.size && sizes.includes(size)) row.size = size;
        else if (!row.number && shirtNumber(cell)) row.number = cell;
        else name.push(cell);
      }
      row.name = name.join(' ').slice(0, 40);
      return row;
    })
    .slice(0, MAX_ROWS);
  return { rows, extra };
}

/**
 * Grid columns and areas of the team table, as CSS variables: one line per person on wide screens;
 * on phones the name takes the first line, and number, size and long-name choice share the second.
 */
function tableLayout(numbers: boolean, names: boolean): CSSProperties {
  const wide = [
    ['num', '2rem'],
    ['name', 'minmax(0,1fr)'],
    numbers && ['no', '6rem'],
    ['size', '8rem'],
    names && ['lines', '8rem'],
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

/**
 * Step 2: how many shirts in which sizes. A team kit asks how many shirts first: one shirt only
 * picks its size, with the design's name and number; two or more list every player.
 */
export function OrderListStep({
  session,
  product,
  onBack,
  onSaved,
}: {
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
  const [rows, setRows] = useState<Member[]>(() => (team ? saved.map((m) => ({ ...m })) : []));
  const [want, setWant] = useState(team && saved.length ? String(saved.length) : '');
  // The shirt count the customer confirmed: 1 picks only a size, 2 or more fill the table.
  const [asked, setAsked] = useState<number | null>(team && saved.length ? saved.length : null);
  const answers = session.answers;
  const designName =
    printNames && typeof answers.sample_name === 'string' ? answers.sample_name.trim() : '';
  const designNumber =
    printNumbers && typeof answers.sample_number === 'string' ? answers.sample_number.trim() : '';
  const designLines =
    nameLength(designName) > LONG_NAME && typeof answers.name_lines === 'string'
      ? answers.name_lines
      : '';
  const single = team && asked === 1;
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState('');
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
    if (single)
      return [
        { name: designName, number: designNumber, size: rows[0]?.size ?? '', lines: designLines },
      ];
    if (team)
      return asked ? rows.map((r) => ({ ...r, name: r.name.trim(), number: r.number.trim() })) : [];
    return sizes.flatMap((size) =>
      Array.from({ length: Math.min(Number(counts[size]) || 0, 5000) }, () => ({
        ...blank(),
        size,
      })),
    );
  }, [single, team, asked, rows, counts, sizes, designName, designNumber, designLines]);

  const rowError = (m: Member) => {
    if (single) return m.size ? '' : 'Chọn size';
    // A name or a number may stay empty: continue asks once about those rows.
    if (printNumbers && m.number && !/^\d{1,3}$/.test(m.number)) return 'Số áo từ 0 đến 999';
    if (!m.size) return 'Chọn size';
    if (printNames && nameLength(m.name) > LONG_NAME && !m.lines) return 'Chọn số dòng';
    return '';
  };
  const errors = team ? members.map(rowError) : [];
  const valid = members.length > 0 && errors.every((e) => !e);
  const nameLabel = printNames ? 'Tên in sau lưng' : 'Tên thành viên';
  const columns = printNumbers ? 3 : 2;
  const pasted = useMemo(
    () => (pasteText.trim() ? parseRoster(pasteText, sizes, columns) : null),
    [pasteText, sizes, columns],
  );
  const layout = useMemo(() => tableLayout(printNumbers, printNames), [printNumbers, printNames]);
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

  function makeTable() {
    const n = Math.min(Math.max(Number(want) || 0, 0), MAX_ROWS);
    if (!n) return;
    setAsked(n);
    setRows((current) =>
      n <= current.length
        ? current.slice(0, n)
        : [...current, ...Array.from({ length: n - current.length }, blank)],
    );
  }

  function removeRow(index: number) {
    const left = rows.filter((_, j) => j !== index);
    setRows(left);
    setWant(String(left.length));
    setAsked(left.length || null);
  }

  function editRow(index: number, patch: Partial<Member>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function applyPaste() {
    const parsed = parseRoster(pasteText, sizes, columns).rows;
    if (!parsed.length) return;
    setRows(parsed);
    setWant(String(parsed.length));
    setAsked(parsed.length);
    setPasting(false);
    setPasteText('');
  }

  function next() {
    if (!valid) {
      setShowErrors(true);
      return;
    }
    const missing =
      !team || single
        ? []
        : members.flatMap((m, i) => (!m.name || (printNumbers && !m.number) ? [i + 1] : []));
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
    <section aria-label="Số lượng và size" className="space-y-6">
      <div>
        <h2 className="text-xl font-medium tracking-tight sm:text-2xl">
          {team ? 'Danh sách áo của đội' : 'Bạn cần bao nhiêu áo mỗi size?'}
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {team
            ? `Nhập số áo cần đặt, hoặc dán danh sách từ Excel. ${printNames ? 'Tên sẽ được in sau lưng.' : 'Tên chỉ để cửa hàng đóng gói, không in lên áo.'}`
            : 'Một mẫu có thể đặt nhiều size. Giá tính theo tổng số áo.'}
        </p>
      </div>

      {!team ? (
        <div className="grid max-w-xl grid-cols-3 gap-3 sm:grid-cols-6">
          {product.sizes.map((size) => (
            <label key={size.id} className="flex flex-col gap-1 text-sm font-semibold">
              <span>Size {size.name}</span>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={5000}
                value={counts[size.id] ?? ''}
                placeholder="0"
                aria-label={`Số áo size ${size.name}`}
                onChange={(e) =>
                  setCounts({ ...counts, [size.id]: e.target.value.replace(/\D/g, '').slice(0, 4) })
                }
              />
            </label>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              <span>Bạn đặt bao nhiêu áo?</span>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_ROWS}
                value={want}
                className="w-32"
                onChange={(e) => setWant(e.target.value.replace(/\D/g, '').slice(0, 4))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    makeTable();
                  }
                }}
              />
            </label>
            <Button
              type="button"
              onClick={makeTable}
              disabled={!Number(want) || Number(want) === asked}
            >
              {asked ? 'Đổi số áo' : 'Tiếp tục'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setPasting(true)}>
              <ClipboardPaste aria-hidden="true" />
              Dán từ Excel
            </Button>
          </div>
          {single && (
            <div
              className="max-w-md space-y-3 rounded-md border border-border p-4"
              data-testid="single-shirt"
            >
              <label className="flex flex-col gap-1 text-sm font-semibold">
                <span>Size áo</span>
                <div className="w-40">
                  <Select
                    aria-label="Size áo"
                    value={rows[0]?.size ?? ''}
                    aria-invalid={showErrors && !rows[0]?.size}
                    onChange={(e) => editRow(0, { size: e.target.value })}
                  >
                    <option value="">Chọn</option>
                    {product.sizes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </label>
              {(designName || designNumber) && (
                <p className="text-sm text-muted-foreground">
                  In theo thiết kế:{' '}
                  {[designName && `tên ${designName}`, designNumber && `số ${designNumber}`]
                    .filter(Boolean)
                    .join(', ')}
                  .
                </p>
              )}
            </div>
          )}
          {!single && asked !== null && rows.length > 0 && (
            // One layout for both sizes: a row per person on wide screens, a two-line card on phones.
            <div
              role="table"
              aria-label="Danh sách áo"
              className="rounded-md border border-border text-sm"
              style={layout}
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
                {printNames && (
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
                      'grid grid-cols-[var(--cols-phone)] items-start gap-x-2 gap-y-2 border-t border-border px-2 py-2 [grid-template-areas:var(--areas-phone)] [&:nth-child(2)]:border-t-0 sm:grid-cols-[var(--cols-wide)] sm:gap-y-0 sm:py-1.5 sm:[grid-template-areas:var(--areas-wide)]',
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
                        className="h-9"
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
                          className="h-9 tabular-nums"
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
                        className="h-9"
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
                    {printNames && (
                      <div
                        role="cell"
                        className={cn('min-w-0', !long && 'max-sm:hidden')}
                        style={{ gridArea: 'lines' }}
                      >
                        {long ? (
                          <Select
                            aria-label={`Số dòng tên dòng ${i + 1}`}
                            value={row.lines}
                            className="h-9"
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
                    setRows([...rows, blank()]);
                    setWant(String(rows.length + 1));
                    setAsked(rows.length + 1);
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

      <details className="max-w-md text-sm">
        <summary className="cursor-pointer font-medium">Bảng size tham khảo</summary>
        <div className="mt-2">
          <SizePicker sizes={product.sizes} />
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <div className="text-sm">
          <p className="text-muted-foreground">
            Tổng{' '}
            <strong className="font-medium text-foreground tabular-nums">{members.length}</strong>{' '}
            áo
          </p>
          <p data-testid="order-list-quote" aria-live="polite" aria-busy={pricing}>
            {!members.length ? (
              <span className="text-muted-foreground">Nhập số lượng để xem giá tạm tính</span>
            ) : !valid ? (
              <span className="text-muted-foreground">
                {single
                  ? 'Chọn size để xem giá tạm tính'
                  : 'Chọn đủ size các dòng để tính tổng tiền'}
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
          {showErrors && !valid && !error && (
            <p className="mt-1 text-xs font-medium text-destructive">
              {!members.length
                ? 'Hãy nhập số lượng áo.'
                : single
                  ? 'Hãy chọn size áo.'
                  : 'Còn dòng chưa điền đủ.'}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onBack}>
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

      {pasting && (
        <Modal title="Dán danh sách từ Excel" close={() => setPasting(false)} className="max-w-lg">
          <p className="text-sm text-muted-foreground">
            Mỗi dòng một người, các cột cách nhau bằng tab hoặc dấu phẩy:{' '}
            {printNumbers ? 'tên, số áo, size' : 'tên, size'}. Ví dụ:{' '}
            <span className="font-mono text-xs">
              {printNumbers ? 'Minh Anh, 10, M' : 'Minh Anh, M'}
            </span>
          </p>
          <Textarea
            aria-label="Danh sách dán vào"
            rows={8}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            className="mt-3 font-mono text-xs"
          />
          {pasted && (
            <p role="status" className="mt-2 text-xs text-muted-foreground tabular-nums">
              Đọc được {pasted.rows.length} người.
            </p>
          )}
          {pasted && pasted.extra > 0 && (
            <p
              className="mt-2 rounded-md border border-status-pending-border bg-status-pending-bg px-3 py-2 text-xs leading-relaxed text-status-pending-fg"
              data-testid="paste-extra-columns"
            >
              Có {pasted.extra} dòng nhiều hơn {columns} cột. Cột thừa như ghi chú sẽ bị nối vào
              tên. Bạn nên xóa cột đó trong Excel rồi dán lại.
            </p>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPasting(false)}>
              Hủy
            </Button>
            <Button type="button" disabled={!pasteText.trim()} onClick={applyPaste}>
              Dùng danh sách này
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
          Thiết kế đã chốt nên danh sách không sửa được nữa. Cần đổi số lượng hoặc size, bạn báo cửa
          hàng khi được gọi xác nhận đơn.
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
          <p className="text-muted-foreground">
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
