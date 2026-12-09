import type { Member } from '@/lib/api';

/** Counts per size, in the order the sizes first appear. */
export function sizeCounts(members: Member[]) {
  const counts = new Map<string, number>();
  for (const member of members) counts.set(member.size, (counts.get(member.size) ?? 0) + 1);
  return [...counts];
}

/** The order list. Without names or numbers it is only the count per size. */
export function MemberList({ members }: { members: Member[] }) {
  if (!members.length) return null;
  const names = members.some((m) => m.name);
  const numbers = members.some((m) => m.number);
  const lines = members.some((m) => m.lines);
  if (!names && !numbers) {
    return (
      <ul className="mt-2 flex flex-wrap gap-1.5 text-xs tabular-nums">
        {sizeCounts(members).map(([size, count]) => (
          <li key={size} className="rounded-sm bg-surface-subtle px-2 py-1">
            Size {size}: <strong className="font-medium">{count}</strong>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="mt-2 max-h-80 overflow-auto rounded-md border border-border">
      <table className="w-full text-left text-xs tabular-nums">
        <thead className="sticky top-0 bg-surface-subtle text-muted-foreground">
          <tr>
            <th scope="col" className="px-2.5 py-1.5 font-medium">
              #
            </th>
            {names && (
              <th scope="col" className="px-2.5 py-1.5 font-medium">
                Tên in
              </th>
            )}
            {numbers && (
              <th scope="col" className="px-2.5 py-1.5 font-medium">
                Số áo
              </th>
            )}
            <th scope="col" className="px-2.5 py-1.5 font-medium">
              Size
            </th>
            {lines && (
              <th scope="col" className="px-2.5 py-1.5 font-medium">
                Dòng tên
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {members.map((m, i) => (
            <tr key={i} className="border-t border-border">
              <td className="px-2.5 py-1.5 text-muted-foreground">{i + 1}</td>
              {names && <td className="px-2.5 py-1.5">{m.name || '—'}</td>}
              {numbers && <td className="px-2.5 py-1.5">{m.number || '—'}</td>}
              <td className="px-2.5 py-1.5">{m.size}</td>
              {lines && <td className="px-2.5 py-1.5">{m.lines ? `${m.lines} dòng` : '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The order list as CSV, with a BOM so Excel reads Vietnamese names. */
export function rosterCsv(members: Member[]) {
  const lines = members.some((m) => m.lines);
  const cell = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const rows = [
    ['STT', 'Tên in', 'Số áo', 'Size', ...(lines ? ['Dòng tên'] : [])],
    ...members.map((m, i) => [
      String(i + 1),
      m.name,
      m.number,
      m.size,
      ...(lines ? [m.lines] : []),
    ]),
  ];
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Saves the order list as a CSV file for the workshop. */
export function downloadRosterCsv(members: Member[], fileName: string) {
  const url = URL.createObjectURL(
    new Blob([rosterCsv(members)], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
