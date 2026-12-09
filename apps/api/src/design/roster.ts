/** One shirt in the order list. A printed shirt only uses `size`; a team kit may print the rest. */
export interface Member {
  name: string;
  size: string;
  number: string;
  /** "1" or "2" lines for a long printed name, or "". */
  lines: string;
}

export const MAX_ROSTER = 5000;
/** A printed name longer than this asks whether it goes on one or two lines. */
export const LONG_NAME = 14;

export interface RosterRules {
  sizes: string[];
  team: boolean;
  printNames: boolean;
  printNumbers: boolean;
}

const sizeId = (value: string) => {
  const size = value.trim().toUpperCase();
  return size === 'XXL' ? '2XL' : size === 'XXXL' ? '3XL' : size;
};

/** Checks each row and keeps only the fields that will be printed. Returns null when a row is wrong. */
export function cleanRoster(raw: unknown, rules: RosterRules): Member[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_ROSTER) return null;
  const members: Member[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') return null;
    const { name = '', size = '', number = '', lines = '' } = row as Record<string, unknown>;
    if (![name, size, number, lines].every((value) => typeof value === 'string')) return null;
    const member: Member = {
      name: rules.team ? (name as string).trim().slice(0, 40) : '',
      size: sizeId(size as string),
      number: rules.team && rules.printNumbers ? (number as string).trim() : '',
      lines: '',
    };
    if (!rules.sizes.includes(member.size)) return null;
    // A name and a number may be left empty: the customer confirmed it on the web.
    if (member.number && !/^\d{1,3}$/.test(member.number)) return null;
    if (rules.printNames && [...member.name].length > LONG_NAME) {
      if (lines !== '1' && lines !== '2') return null;
      member.lines = lines;
    }
    members.push(member);
  }
  return members;
}

/** "S 2 · M 5", in the catalog's size order. */
export function sizeSummary(members: Member[], sizes: string[]) {
  return sizes
    .map((size) => [size, members.filter((member) => member.size === size).length] as const)
    .filter(([, count]) => count > 0)
    .map(([size, count]) => `${size} ${count}`)
    .join(' · ');
}
