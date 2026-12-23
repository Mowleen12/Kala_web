export interface DateRange {
  from: string;
  to: string;
}

export type DatePresetId = '7d' | '30d' | '90d' | '6m';

export const DATE_PRESETS: Array<{ id: DatePresetId; label: string }> = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '6m', label: '6M' },
];

export interface RangeBucket {
  from: string;
  to: string;
  label: string;
  rangeLabel: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function isValidRange(from: string, to: string): boolean {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  return Boolean(start && end && start.getTime() <= end.getTime());
}

export function presetRange(id: DatePresetId, now = new Date()): DateRange {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(end);
  if (id === '6m') {
    start.setMonth(start.getMonth() - 6);
  } else {
    const days = id === '7d' ? 6 : id === '30d' ? 29 : 89;
    start.setDate(start.getDate() - days);
  }
  return { from: formatIsoDate(start), to: formatIsoDate(end) };
}

export function monthRange(month: string): DateRange | null {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return null;
  return {
    from: formatIsoDate(new Date(year, monthIndex, 1)),
    to: formatIsoDate(new Date(year, monthIndex + 1, 0)),
  };
}

export function resolveDateRange(from?: string, to?: string, now = new Date()): DateRange {
  if (from && to && isValidRange(from, to)) return { from, to };
  return presetRange('30d', now);
}

export function monthOfRange(range: DateRange): string {
  const start = parseIsoDate(range.from);
  const end = parseIsoDate(range.to);
  if (!start || !end) return '';
  if (start.getFullYear() !== end.getFullYear() || start.getMonth() !== end.getMonth()) return '';
  const month = start.getMonth();
  const lastDay = new Date(start.getFullYear(), month + 1, 0).getDate();
  if (start.getDate() !== 1 || end.getDate() !== lastDay) return '';
  return `${start.getFullYear()}-${pad2(month + 1)}`;
}

function formatShortDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function formatPeriodLabel(range: DateRange): string {
  const start = parseIsoDate(range.from);
  const end = parseIsoDate(range.to);
  if (!start || !end) return '';
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();
  if (range.from === range.to) return `${formatShortDate(range.from)}, ${startYear}`;
  if (startYear === endYear) {
    return `${formatShortDate(range.from)} – ${formatShortDate(range.to)}, ${startYear}`;
  }
  return `${formatShortDate(range.from)}, ${startYear} – ${formatShortDate(range.to)}, ${endYear}`;
}

function isoFromDayNumber(dayNumber: number): string {
  const date = new Date(dayNumber * DAY_MS);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function dayNumberOf(iso: string): number {
  const date = parseIsoDate(iso);
  if (!date) return NaN;
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

function makeBucket(from: string, to: string, label: string): RangeBucket {
  return { from, to, label, rangeLabel: formatPeriodLabel({ from, to }) };
}

export function buildBuckets(range: DateRange): RangeBucket[] {
  if (!isValidRange(range.from, range.to)) return [];
  const first = dayNumberOf(range.from);
  const last = dayNumberOf(range.to);
  const span = last - first + 1;
  const sameMonth = range.from.slice(0, 7) === range.to.slice(0, 7);

  if (span <= 35) {
    const buckets: RangeBucket[] = [];
    for (let n = first; n <= last; n += 1) {
      const iso = isoFromDayNumber(n);
      const date = parseIsoDate(iso)!;
      const label = sameMonth ? String(date.getDate()) : `${MONTHS[date.getMonth()]} ${date.getDate()}`;
      buckets.push(makeBucket(iso, iso, label));
    }
    return buckets;
  }

  if (span <= 180) {
    const buckets: RangeBucket[] = [];
    for (let n = first; n <= last; n += 7) {
      const chunkEnd = Math.min(n + 6, last);
      const from = isoFromDayNumber(n);
      const to = isoFromDayNumber(chunkEnd);
      const date = parseIsoDate(from)!;
      buckets.push(makeBucket(from, to, `${MONTHS[date.getMonth()]} ${date.getDate()}`));
    }
    return buckets;
  }

  const buckets: RangeBucket[] = [];
  const rangeStart = parseIsoDate(range.from)!;
  const rangeEnd = parseIsoDate(range.to)!;
  let cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
  while (cursor.getTime() <= rangeEnd.getTime()) {
    const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const from = formatIsoDate(monthStart < rangeStart ? rangeStart : monthStart);
    const to = formatIsoDate(monthEnd > rangeEnd ? rangeEnd : monthEnd);
    const crossYear = rangeStart.getFullYear() !== rangeEnd.getFullYear();
    const label = crossYear
      ? `${MONTHS[cursor.getMonth()]} '${String(cursor.getFullYear()).slice(2)}`
      : MONTHS[cursor.getMonth()];
    buckets.push(makeBucket(from, to, label));
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return buckets;
}

export function toLocalDateKey(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return formatIsoDate(date);
}

export function countInBuckets(
  values: Array<string | Date | null | undefined>,
  buckets: RangeBucket[]
): number[] {
  const counts = buckets.map(() => 0);
  if (!buckets.length) return counts;
  for (const value of values) {
    const key = toLocalDateKey(value);
    if (!key) continue;
    for (let i = 0; i < buckets.length; i += 1) {
      if (key >= buckets[i].from && key <= buckets[i].to) {
        counts[i] += 1;
        break;
      }
    }
  }
  return counts;
}

export function rangeToTimestamps(range: DateRange): { dateFrom: string; dateTo: string } {
  const start = parseIsoDate(range.from);
  const end = parseIsoDate(range.to);
  const from = start
    ? new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0)
    : new Date(0);
  const to = end
    ? new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999)
    : new Date();
  return { dateFrom: from.toISOString(), dateTo: to.toISOString() };
}
