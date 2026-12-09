'use client';

import { ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PriceLine } from '@/components/order-panel';
import { SizePicker, sizeKey } from '@/components/design-spec-picker';
import { Modal } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ApiError, saveRoster, type DesignSession, type Member, type Product, type Quote } from '@/lib/api';
import { LONG_NAME } from '@/lib/studio-answers';
import { cn } from '@/lib/utils';

const MAX_ROWS = 1000;
const blank = (): Member => ({ name: '', size: '', number: '', lines: '' });
const nameLength = (name: string) => [...name.trim()].length;

/** Reads rows pasted from Excel or Google Sheets: tab, comma or semicolon between cells. */
export function parseRoster(text: string, sizes: string[]): Member[] {
  return text
    .split(/\r?\n/)
    .map(line => line.split(/\t|;|,/).map(cell => cell.trim()).filter(Boolean))
    .filter(cells => cells.length)
    .map(cells => {
      const row = blank();
      const name: string[] = [];
      for (const cell of cells) {
        const size = sizeKey(cell);
        if (!row.size && sizes.includes(size)) row.size = size;
        else if (!row.number && /^\d{1,3}$/.test(cell)) row.number = cell;
        else name.push(cell);
      }
      row.name = name.join(' ').slice(0, 40);
      return row;
    })
    .slice(0, MAX_ROWS);
}

/**
 * Step 2: how many shirts in which sizes. A team kit asks how many shirts first: one shirt only
 * picks its size, with the design's name and number; two or more list every player.
 */
export function OrderListStep({ session, product, onBack, onSaved }: {
  session: DesignSession;
  product: Product;
  onBack: () => void;
  onSaved: (spec: DesignSession['specSnapshot']) => void;
}) {
  const spec = session.specSnapshot;
  const team = spec.product.shirtType !== 'PRINTED';
  const printNames = team && !!session.answers.sample_name;
  const printNumbers = team && !!session.answers.sample_number;
  const sizes = useMemo(() => product.sizes.map(s => s.id), [product]);
  const saved = spec.kitOrder?.members ?? [];

  const [counts, setCounts] = useState<Record<string, string>>(() => {
    const start: Record<string, string> = {};
    if (saved.length) for (const m of saved) start[m.size] = String(Number(start[m.size] ?? 0) + 1);
    // Sessions from before the order list kept one size and a quantity.
    else if (spec.size && spec.quantity && sizes.includes(spec.size)) start[spec.size] = String(spec.quantity);
    return start;
  });
  const [rows, setRows] = useState<Member[]>(() => (team ? saved.map(m => ({ ...m })) : []));
  const [want, setWant] = useState(team && saved.length ? String(saved.length) : '');
  // The shirt count the customer confirmed: 1 picks only a size, 2 or more fill the table.
  const [asked, setAsked] = useState<number | null>(team && saved.length ? saved.length : null);
  const answers = session.answers;
  const designName = printNames && typeof answers.sample_name === 'string' ? answers.sample_name.trim() : '';
  const designNumber = printNumbers && typeof answers.sample_number === 'string' ? answers.sample_number.trim() : '';
  const designLines = nameLength(designName) > LONG_NAME && typeof answers.name_lines === 'string' ? answers.name_lines : '';
  const single = team && asked === 1;
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [quote, setQuote] = useState<Quote | null>(spec.kitOrder?.ready ? spec.quote ?? null : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  // Rows without a name or a number, asked about once on continue.
  const [unfilled, setUnfilled] = useState<number[] | null>(null);

  const members: Member[] = useMemo(() => {
    if (single) return [{ name: designName, number: designNumber, size: rows[0]?.size ?? '', lines: designLines }];
    if (team) return asked ? rows.map(r => ({ ...r, name: r.name.trim(), number: r.number.trim() })) : [];
    return sizes.flatMap(size => Array.from({ length: Math.min(Number(counts[size]) || 0, 5000) }, () => ({ ...blank(), size })));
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
  const valid = members.length > 0 && errors.every(e => !e);
  const duplicates = printNumbers
    ? [...new Set(members.map(m => m.number).filter((n, i, all) => n && all.indexOf(n) !== i))]
    : [];

  // The price comes from the API for the list as it is now; a newer list wins over an older answer.
  const sequence = useRef(0);
  useEffect(() => {
    if (!valid) { setQuote(null); return; }
    const mine = ++sequence.current;
    const timer = setTimeout(() => {
      saveRoster(session.id, members).then(
        next => { if (mine === sequence.current) setQuote(next.quote ?? null); },
        () => undefined,
      );
    }, 600);
    return () => clearTimeout(timer);
  }, [valid, members, session.id]);

  function makeTable() {
    const n = Math.min(Math.max(Number(want) || 0, 0), MAX_ROWS);
    if (!n) return;
    setAsked(n);
    setRows(current => (n <= current.length ? current.slice(0, n) : [...current, ...Array.from({ length: n - current.length }, blank)]));
  }

  function removeRow(index: number) {
    const left = rows.filter((_, j) => j !== index);
    setRows(left);
    setWant(String(left.length));
    setAsked(left.length || null);
  }

  function editRow(index: number, patch: Partial<Member>) {
    setRows(current => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function applyPaste() {
    const parsed = parseRoster(pasteText, sizes);
    if (!parsed.length) return;
    setRows(parsed);
    setWant(String(parsed.length));
    setAsked(parsed.length);
    setPasting(false);
    setPasteText('');
  }

  function next() {
    if (!valid) { setShowErrors(true); return; }
    const missing = !team || single ? [] : members.flatMap((m, i) => (!m.name || (printNumbers && !m.number) ? [i + 1] : []));
    if (missing.length) { setUnfilled(missing); return; }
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
      setError((e as ApiError).code === 'invalid-roster'
        ? 'Danh sách còn dòng chưa đúng. Bạn kiểm tra tên, số và size nhé.'
        : (e as ApiError).message);
    } finally {
      setBusy(false);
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
            ? `Cho biết số áo trước. Đặt 1 áo thì chỉ cần chọn size; từ 2 áo trở lên, bạn điền từng người: ${['tên', printNumbers && 'số áo', 'size'].filter(Boolean).join(', ')}. ${printNames ? 'Tên sẽ được in sau lưng.' : 'Tên chỉ để cửa hàng đóng gói, không in lên áo.'}`
            : 'Một mẫu có thể đặt nhiều size. Giá tính theo tổng số áo.'}
        </p>
      </div>

      {!team ? (
        <div className="grid max-w-xl grid-cols-3 gap-3 sm:grid-cols-6">
          {product.sizes.map(size => (
            <label key={size.id} className="flex flex-col gap-1 text-sm font-semibold">
              <span>Size {size.name}</span>
              <Input type="number" inputMode="numeric" min={0} max={5000} value={counts[size.id] ?? ''} placeholder="0"
                aria-label={`Số áo size ${size.name}`}
                onChange={e => setCounts({ ...counts, [size.id]: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
            </label>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              <span>Bạn đặt bao nhiêu áo?</span>
              <Input type="number" inputMode="numeric" min={1} max={MAX_ROWS} value={want} className="w-32"
                onChange={e => setWant(e.target.value.replace(/\D/g, '').slice(0, 4))}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); makeTable(); } }} />
            </label>
            <Button type="button" onClick={makeTable} disabled={!Number(want) || Number(want) === asked}>
              {asked ? 'Đổi số áo' : 'Tiếp tục'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setPasting(true)}>
              <ClipboardPaste aria-hidden="true" />Dán từ Excel
            </Button>
          </div>
          {single && (
            <div className="max-w-md space-y-3 rounded-md border border-border p-4" data-testid="single-shirt">
              <label className="flex flex-col gap-1 text-sm font-semibold">
                <span>Size áo</span>
                <div className="w-40">
                  <Select aria-label="Size áo" value={rows[0]?.size ?? ''}
                    aria-invalid={showErrors && !rows[0]?.size} onChange={e => editRow(0, { size: e.target.value })}>
                    <option value="">Chọn</option>
                    {product.sizes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                </div>
              </label>
              {(designName || designNumber) && (
                <p className="text-sm text-muted-foreground">
                  In theo thiết kế: {[designName && `tên ${designName}`, designNumber && `số ${designNumber}`].filter(Boolean).join(', ')}.
                </p>
              )}
            </div>
          )}
          {!single && asked !== null && rows.length > 0 && (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="bg-surface-subtle text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="w-10 px-3 py-2 font-medium">#</th>
                    <th scope="col" className="px-2 py-2 font-medium">{printNames ? 'Tên in sau lưng' : 'Tên thành viên'}</th>
                    {printNumbers && <th scope="col" className="w-24 px-2 py-2 font-medium">Số áo</th>}
                    <th scope="col" className="w-28 px-2 py-2 font-medium">Size</th>
                    {printNames && <th scope="col" className="w-32 px-2 py-2 font-medium">Tên dài</th>}
                    <th scope="col" className="w-10 px-2 py-2"><span className="sr-only">Xóa</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const problem = showErrors ? errors[i] : '';
                    return (
                      <tr key={i} className={cn('border-t border-border align-top', problem && 'bg-status-danger-bg/40')}>
                        <td className="px-3 py-2.5 text-xs text-muted-foreground tabular-nums">{i + 1}</td>
                        <td className="px-2 py-1.5">
                          <Input aria-label={`Tên dòng ${i + 1}`} maxLength={40} value={row.name} className="h-9"
                            onChange={e => editRow(i, { name: e.target.value })} />
                          {problem && <p className="mt-1 text-xs font-medium text-destructive">{problem}</p>}
                        </td>
                        {printNumbers && (
                          <td className="px-2 py-1.5">
                            <Input aria-label={`Số áo dòng ${i + 1}`} inputMode="numeric" maxLength={3} value={row.number} className="h-9 tabular-nums"
                              aria-invalid={showErrors && !!row.number && !/^\d{1,3}$/.test(row.number)}
                              onChange={e => editRow(i, { number: e.target.value.replace(/\D/g, '') })} />
                          </td>
                        )}
                        <td className="px-2 py-1.5">
                          <Select aria-label={`Size dòng ${i + 1}`} value={row.size} className="h-9"
                            aria-invalid={showErrors && !row.size} onChange={e => editRow(i, { size: e.target.value })}>
                            <option value="">Chọn</option>
                            {product.sizes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </Select>
                        </td>
                        {printNames && (
                          <td className="px-2 py-1.5">
                            {nameLength(row.name) > LONG_NAME ? (
                              <Select aria-label={`Số dòng tên dòng ${i + 1}`} value={row.lines} className="h-9"
                                onChange={e => editRow(i, { lines: e.target.value })}>
                                <option value="">Chọn</option>
                                <option value="1">1 dòng</option>
                                <option value="2">2 dòng</option>
                              </Select>
                            ) : <span className="inline-block py-2 text-xs text-muted-foreground">—</span>}
                          </td>
                        )}
                        <td className="px-2 py-1.5">
                          <Button type="button" variant="ghost" size="icon-xs" aria-label={`Xóa dòng ${i + 1}`}
                            onClick={() => removeRow(i)}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="border-t border-border p-2">
                <Button type="button" variant="ghost" size="xs" disabled={rows.length >= MAX_ROWS}
                  onClick={() => { setRows([...rows, blank()]); setWant(String(rows.length + 1)); setAsked(rows.length + 1); }}>
                  <Plus aria-hidden="true" />Thêm dòng
                </Button>
              </div>
            </div>
          )}
          {duplicates.length > 0 && (
            <p className="text-xs font-medium text-status-pending-fg">Số áo bị trùng: {duplicates.join(', ')}. Bạn kiểm tra lại nếu không cố ý.</p>
          )}
        </>
      )}

      <details className="max-w-md text-sm">
        <summary className="cursor-pointer font-medium">Bảng size tham khảo</summary>
        <div className="mt-2"><SizePicker sizes={product.sizes} /></div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <div className="text-sm">
          <p className="text-muted-foreground">
            Tổng <strong className="font-medium text-foreground tabular-nums">{members.length}</strong> áo
          </p>
          <p data-testid="order-list-quote"><PriceLine quote={valid ? quote : null} /></p>
          {error && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{error}</p>}
          {showErrors && !valid && !error && (
            <p className="mt-1 text-xs font-medium text-destructive">
              {!members.length ? 'Hãy nhập số lượng áo.' : single ? 'Hãy chọn size áo.' : 'Còn dòng chưa điền đủ.'}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onBack}>Quay lại: Thiết kế</Button>
          <Button type="button" disabled={busy} onClick={next}>
            {busy ? 'Đang lưu…' : 'Tiếp tục: Duyệt và chốt'}
          </Button>
        </div>
      </div>

      {unfilled && (
        <Modal title={`Có ${unfilled.length} áo chưa có tên hoặc số. Bạn chắc chắn chưa?`} close={() => setUnfilled(null)} className="max-w-md">
          <p className="text-sm text-muted-foreground">
            {unfilled.length === members.length
              ? 'Tất cả các dòng'
              : `Dòng ${unfilled.slice(0, 12).join(', ')}${unfilled.length > 12 ? '…' : ''}`}{' '}
            còn trống {printNumbers ? 'tên hoặc số áo' : 'tên'}.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUnfilled(null)}>Quay lại điền</Button>
            <Button type="button" onClick={() => void save()}>Đúng, tiếp tục</Button>
          </div>
        </Modal>
      )}

      {pasting && (
        <Modal title="Dán danh sách từ Excel" close={() => setPasting(false)} className="max-w-lg">
          <p className="text-sm text-muted-foreground">
            Mỗi dòng một người, các cột cách nhau bằng tab hoặc dấu phẩy. Ví dụ: <span className="font-mono text-xs">Minh Anh, 10, M</span>
          </p>
          <Textarea aria-label="Danh sách dán vào" rows={8} value={pasteText} onChange={e => setPasteText(e.target.value)} className="mt-3 font-mono text-xs" />
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPasting(false)}>Hủy</Button>
            <Button type="button" disabled={!pasteText.trim()} onClick={applyPaste}>Dùng danh sách này</Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
