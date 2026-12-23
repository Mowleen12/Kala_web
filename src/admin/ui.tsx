import React from 'react';
import { ChevronDown, Search, type LucideIcon } from 'lucide-react';

export type Tone = 'orange' | 'green' | 'neutral' | 'dark' | 'red';

export const TONE_CLASSES: Record<Tone, string> = {
  orange: 'bg-[#FBEDE6] text-[#C64716]',
  green: 'bg-[#EAF4EE] text-[#2F7A50]',
  neutral: 'bg-[#F3EFEA] text-[#78716C]',
  dark: 'bg-[#2B2724] text-white',
  red: 'bg-[#FBEAEA] text-[#B91C1C]',
};

export const CHART_COLORS = {
  orange: '#D9521E',
  orangeSoft: '#F8E2D4',
  ink: '#2B2724',
  grid: '#EEE9E2',
  track: '#F2EEE9',
};

export const BRAND = '#E45826';

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US');
}

export function formatMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatWhole(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function initials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Pill({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold uppercase leading-none tracking-[0.08em] ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const AVATAR_STYLES = [
  { bg: '#2B2724', fg: '#FFFFFF' },
  { bg: '#D9521E', fg: '#FFFFFF' },
  { bg: '#F1ECE5', fg: '#57534E' },
  { bg: '#FBEDE6', fg: '#C64716' },
];

export function Avatar({
  name,
  src,
  size = 36,
  className = '',
}: {
  name?: string | null;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const seed = [...(name ?? '')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const style = AVATAR_STYLES[seed % AVATAR_STYLES.length];
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold leading-none ${className}`}
      style={{
        width: size,
        height: size,
        background: style.bg,
        color: style.fg,
        fontSize: Math.max(10, Math.round(size * 0.3)),
      }}
    >
      {initials(name)}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-[30px] font-extrabold leading-[1.08] tracking-[-0.035em] text-[#1F1B18] sm:text-[36px] xl:text-[40px]">
          {title}
        </h1>
        {subtitle && <p className="mt-2 text-[13px] text-[#7A746D] sm:text-sm">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  );
}

export function HeaderChip({
  icon: Icon,
  children,
}: {
  icon?: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-[#EDE7DF] bg-white px-3.5 text-[12.5px] font-medium text-[#4A443E] shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
      {Icon && <Icon className="h-4 w-4 text-[#D9521E]" />}
      {children}
    </span>
  );
}

export function PrimaryButton({
  icon: Icon,
  children,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex h-10 items-center justify-center gap-2 rounded-[12px] bg-[#D9521E] px-4 text-[12.5px] font-semibold text-white shadow-[0_1px_2px_rgba(217,82,30,0.25)] transition-colors hover:bg-[#C44616] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-[24px] border border-[#EDE7DF] bg-white shadow-[0_1px_2px_rgba(28,25,23,0.03)] ${className}`}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  subtitle,
  right,
  className = '',
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-6 pb-5 pt-6 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[20px] font-extrabold leading-tight tracking-[-0.02em] text-[#1F1B18] sm:text-[22px]">
          {title}
        </h2>
        {subtitle && <p className="mt-1.5 text-[12px] leading-relaxed text-[#8A847D]">{subtitle}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2.5">{right}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  badge,
  tone = 'neutral',
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  badge?: React.ReactNode;
  tone?: Tone;
  icon?: LucideIcon;
}) {
  return (
    <div className="rounded-[22px] border border-[#EDE7DF] bg-white px-5 py-5 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <span className="text-[12.5px] font-medium leading-snug text-[#6B655F]">{label}</span>
        {Icon && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] bg-[#FDF1EA] text-[#D9521E]">
            <Icon className="h-[17px] w-[17px]" strokeWidth={2} />
          </span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <span className="text-[32px] font-extrabold leading-none tracking-[-0.03em] text-[#1F1B18] sm:text-[34px]">
          {value}
        </span>
        {badge && <Pill tone={tone}>{badge}</Pill>}
      </div>
      {hint && <div className="mt-2.5 text-[11.5px] leading-snug text-[#8A847D]">{hint}</div>}
    </div>
  );
}

export function IconBadge({
  icon: Icon,
  className = '',
}: {
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <span
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FDF1EA] text-[#D9521E] ${className}`}
    >
      <Icon className="h-4 w-4" strokeWidth={2} />
    </span>
  );
}

export function Meter({
  value,
  color = CHART_COLORS.orange,
  track = CHART_COLORS.track,
  className = '',
}: {
  value: number;
  color?: string;
  track?: string;
  className?: string;
}) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`h-2.5 w-full overflow-hidden rounded-full ${className}`}
      style={{ background: track }}
    >
      <div
        className="h-full rounded-full transition-[width]"
        style={{ width: `${width}%`, background: color }}
      />
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  className = '',
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A847D]" />
      <input
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className="h-10 w-full rounded-[12px] border border-[#EAE4DC] bg-[#FCFAF7] pl-10 pr-3 text-[12.5px] text-[#1F1B18] placeholder:text-[#A39C94] outline-none transition focus:border-[#E45826] focus:bg-white"
      />
    </div>
  );
}

export function SelectField({
  value,
  onChange,
  children,
  className = '',
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        value={value}
        onChange={onChange}
        className="h-10 w-full appearance-none rounded-[12px] border border-[#EAE4DC] bg-[#FCFAF7] pl-3.5 pr-9 text-[12.5px] font-medium text-[#3A3531] outline-none transition focus:border-[#E45826] focus:bg-white"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A847D]" />
    </div>
  );
}

export function RowAction({
  icon: Icon,
  children,
  onClick,
  tone = 'orange',
  className = '',
  title,
}: {
  icon?: LucideIcon;
  children?: React.ReactNode;
  onClick?: () => void;
  tone?: 'orange' | 'red';
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold transition-colors ${
        tone === 'red'
          ? 'text-[#B93A2B] hover:text-[#8F2A1F]'
          : 'text-[#D9521E] hover:text-[#A93B12]'
      } ${className}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5" strokeWidth={2} />}
      {children}
    </button>
  );
}

export function Table({
  minWidth = 720,
  children,
}: {
  minWidth?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px] text-[#2A2622]" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export function Th({
  children,
  className = '',
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`whitespace-nowrap px-5 py-3.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#8A847D] first:pl-6 last:pr-6 ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className = '',
  colSpan,
}: {
  children?: React.ReactNode;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td colSpan={colSpan} className={`px-5 py-4 align-middle first:pl-6 last:pr-6 ${className}`}>
      {children}
    </td>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: React.ReactNode }) {
  return (
    <tr className="border-t border-[#F0ECE7]">
      <td colSpan={colSpan} className="px-6 py-14 text-center text-[13px] text-[#A39C94]">
        {children}
      </td>
    </tr>
  );
}

export function Pagination({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-end gap-3 px-6 py-4 text-[11.5px] text-[#8A847D]">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        className="rounded-lg border border-[#EAE4DC] bg-white px-3 py-1.5 font-medium text-[#57534E] transition hover:border-[#D9521E] hover:text-[#D9521E] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#EAE4DC] disabled:hover:text-[#57534E]"
      >
        Prev
      </button>
      <span>
        Page {page} of {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        className="rounded-lg border border-[#EAE4DC] bg-white px-3 py-1.5 font-medium text-[#57534E] transition hover:border-[#D9521E] hover:text-[#D9521E] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#EAE4DC] disabled:hover:text-[#57534E]"
      >
        Next
      </button>
    </div>
  );
}

function niceScale(maxValue: number) {
  const safe = Math.max(1, maxValue);
  const rawStep = safe / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / mag;
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  const step = Math.max(1, Math.ceil(nice * mag));
  return { max: step * 4, step };
}

export interface ChartPoint {
  label: string;
  value: number;
  hint?: string;
}

export function BarChart({
  data,
  line,
  highlightLast = false,
  height = 210,
  showValues = true,
  unit = '',
}: {
  data: ChartPoint[];
  line?: number[];
  highlightLast?: boolean;
  height?: number;
  showValues?: boolean;
  unit?: string;
}) {
  const [active, setActive] = React.useState<number | null>(null);
  const activeIndex = active !== null && active < data.length ? active : null;
  const activePoint = activeIndex !== null ? data[activeIndex] : null;
  const W = 600;
  const H = height;
  const pad = { l: 34, r: 10, t: 22, b: 28 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const maxVal = Math.max(
    1,
    ...data.map((d) => d.value),
    ...(line ?? [0])
  );
  const { max, step } = niceScale(maxVal);
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const y = (v: number) => pad.t + plotH * (1 - v / max);
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.min(38, slot * 0.5);
  const labelStep = data.length > 16 ? Math.ceil(data.length / 8) : 1;
  const linePoints = line?.map((v, i) => ({
    x: pad.l + slot * (i + 0.5),
    y: y(v),
  }));

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible">
        {activeIndex !== null && (
          <rect
            x={pad.l + slot * activeIndex + 1}
            y={pad.t - 6}
            width={Math.max(2, slot - 2)}
            height={plotH + 12}
            rx={10}
            fill="#FBF8F3"
          />
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke={CHART_COLORS.grid}
              strokeWidth={1}
              strokeDasharray={t === 0 ? undefined : '3 4'}
            />
            <text x={pad.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="#A39C94">
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.l + slot * (i + 0.5);
          const isActive = i === activeIndex;
          const highlighted = (highlightLast && i === data.length - 1) || isActive;
          const h = Math.max(0, (plotH * d.value) / max);
          const barY = pad.t + plotH - h;
          const dimmed = activeIndex !== null && !isActive;
          return (
            <g
              key={`${d.label}-${i}`}
              role="button"
              tabIndex={0}
              aria-label={`${d.label}: ${d.value}${unit ? ` ${unit}` : ''}${d.hint ? `. ${d.hint}` : ''}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActive(i);
                }
              }}
              className="cursor-pointer outline-none"
            >
              <rect
                x={pad.l + slot * i}
                y={pad.t}
                width={slot}
                height={plotH}
                fill="transparent"
              />
              <rect
                x={cx - barW / 2}
                y={barY}
                width={barW}
                height={d.value > 0 ? Math.max(h, 4) : 0}
                rx={7}
                fill={highlighted ? CHART_COLORS.orange : CHART_COLORS.orangeSoft}
                opacity={dimmed ? 0.55 : 1}
              />
              {showValues && (data.length <= 16 || isActive) && (
                <text
                  x={cx}
                  y={barY - 7}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={600}
                  fill={highlighted ? '#1F1B18' : '#8A847D'}
                >
                  {d.value}
                </text>
              )}
              {(isActive || i === 0 || i === data.length - 1 || i % labelStep === 0) && (
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={highlighted ? 700 : 500}
                  fill={highlighted ? '#1F1B18' : '#8A847D'}
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
        {linePoints && linePoints.length > 1 && (
          <>
            <polyline
              points={linePoints.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={CHART_COLORS.ink}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {linePoints.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={3}
                fill="#FFFFFF"
                stroke={CHART_COLORS.ink}
                strokeWidth={1.8}
              />
            ))}
          </>
        )}
      </svg>
      <div
        aria-live="polite"
        className="mt-3 min-h-[38px] rounded-[12px] bg-[#FBF8F3] px-3.5 py-2.5 text-[11.5px] leading-snug text-[#57534E]"
      >
        {activePoint ? (
          <>
            <span className="font-bold text-[#2A2622]">{activePoint.label}</span>
            {' · '}
            {activePoint.hint ?? `${formatWhole(activePoint.value)}${unit ? ` ${unit}` : ''}`}
          </>
        ) : (
          <span className="text-[#A39C94]">Hover, focus, or tap a bar to inspect the period.</span>
        )}
      </div>
    </div>
  );
}

export function LineChart({
  data,
  height = 190,
  unit = '',
}: {
  data: ChartPoint[];
  height?: number;
  unit?: string;
}) {
  const [active, setActive] = React.useState<number | null>(null);
  const activeIndex = active !== null && active < data.length ? active : null;
  const activePoint = activeIndex !== null ? data[activeIndex] : null;
  const W = 600;
  const H = height;
  const pad = { l: 34, r: 14, t: 24, b: 28 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const { max, step } = niceScale(maxVal);
  const ticks = [0, 1, 2, 3, 4].map((i) => i * step);
  const y = (v: number) => pad.t + plotH * (1 - v / max);
  const slot = plotW / Math.max(1, data.length);
  const labelStep = data.length > 16 ? Math.ceil(data.length / 8) : 1;
  const points = data.map((d, i) => ({
    x: pad.l + slot * (i + 0.5),
    y: y(d.value),
    value: d.value,
    label: d.label,
  }));

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible">
        {activeIndex !== null && (
          <rect
            x={pad.l + slot * activeIndex + 1}
            y={pad.t - 6}
            width={Math.max(2, slot - 2)}
            height={plotH + 12}
            rx={10}
            fill="#FBF8F3"
          />
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke={CHART_COLORS.grid}
              strokeWidth={1}
              strokeDasharray={t === 0 ? undefined : '3 4'}
            />
            <text x={pad.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize={10} fill="#A39C94">
              {t}
            </text>
          </g>
        ))}
        {points.length > 1 && (
          <polyline
            points={points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={CHART_COLORS.orange}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {points.map((p, i) => {
          const isActive = i === activeIndex;
          const point = data[i];
          return (
            <g
              key={`${p.label}-${i}`}
              role="button"
              tabIndex={0}
              aria-label={`${p.label}: ${p.value}${unit ? ` ${unit}` : ''}${point.hint ? `. ${point.hint}` : ''}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActive(i);
                }
              }}
              className="cursor-pointer outline-none"
            >
              <rect
                x={pad.l + slot * i}
                y={pad.t}
                width={slot}
                height={plotH}
                fill="transparent"
              />
              {isActive && (
                <line
                  x1={p.x}
                  x2={p.x}
                  y1={pad.t}
                  y2={H - pad.b}
                  stroke="#E4DCD2"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={isActive ? 4.6 : 3.2}
                fill="#FFFFFF"
                stroke={CHART_COLORS.orange}
                strokeWidth={isActive ? 2.4 : 1.8}
              />
              {(data.length <= 16 || isActive) && (
                <text
                  x={p.x}
                  y={p.y - 9}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={isActive ? 700 : 600}
                  fill={isActive ? '#1F1B18' : '#57534E'}
                >
                  {p.value}
                </text>
              )}
              {(isActive || i === 0 || i === data.length - 1 || i % labelStep === 0) && (
                <text
                  x={p.x}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={isActive ? 700 : 400}
                  fill={isActive ? '#1F1B18' : '#8A847D'}
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div
        aria-live="polite"
        className="mt-3 min-h-[38px] rounded-[12px] bg-[#FBF8F3] px-3.5 py-2.5 text-[11.5px] leading-snug text-[#57534E]"
      >
        {activePoint ? (
          <>
            <span className="font-bold text-[#2A2622]">{activePoint.label}</span>
            {' · '}
            {activePoint.hint ?? `${formatWhole(activePoint.value)}${unit ? ` ${unit}` : ''}`}
          </>
        ) : (
          <span className="text-[#A39C94]">Hover, focus, or tap a point to inspect the bucket.</span>
        )}
      </div>
    </div>
  );
}

export function Donut({
  segments,
  size = 116,
  thickness = 16,
  center,
  centerSub,
  activeIndex,
  onActiveChange,
}: {
  segments: { value: number; color: string; label?: string }[];
  size?: number;
  thickness?: number;
  center: React.ReactNode;
  centerSub?: string;
  activeIndex?: number | null;
  onActiveChange?: (index: number | null) => void;
}) {
  const [internalActive, setInternalActive] = React.useState<number | null>(null);
  const active = activeIndex !== undefined ? activeIndex : internalActive;
  const setActive = (index: number | null) => {
    if (activeIndex === undefined) setInternalActive(index);
    onActiveChange?.(index);
  };
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = Math.max(1, (size - thickness) / 2);
  const circumference = 2 * Math.PI * radius;
  const centerPoint = size / 2;
  const activeSegment = active !== null ? segments[active] : undefined;
  const shownCenter = activeSegment?.label ? formatWhole(activeSegment.value) : center;
  const shownSub = activeSegment?.label ? activeSegment.label.toUpperCase() : centerSub;

  let cursor = 0;
  const arcs = segments.map((s, i) => {
    const fraction = total > 0 ? s.value / total : 0;
    const startAngle = total > 0 ? (cursor / total) * 360 - 90 : -90;
    cursor += s.value;
    return { ...s, index: i, fraction, startAngle };
  });

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible"
        role="group"
        aria-label={segments
          .filter((s) => s.label)
          .map((s) => `${s.label}: ${s.value}`)
          .join(', ')}
      >
        <circle
          cx={centerPoint}
          cy={centerPoint}
          r={radius}
          fill="none"
          stroke="#EFEBE6"
          strokeWidth={thickness}
        />
        {arcs.map((arc) => {
          if (arc.fraction <= 0) return null;
          const isActive = active === arc.index;
          const length = arc.fraction * circumference;
          return (
            <circle
              key={arc.index}
              cx={centerPoint}
              cy={centerPoint}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={isActive ? thickness + 3 : thickness}
              strokeDasharray={`${length} ${Math.max(0, circumference - length)}`}
              transform={`rotate(${arc.startAngle} ${centerPoint} ${centerPoint})`}
              role="button"
              tabIndex={0}
              aria-label={`${arc.label ?? `Segment ${arc.index + 1}`}: ${arc.value}`}
              onMouseEnter={() => setActive(arc.index)}
              onFocus={() => setActive(arc.index)}
              onClick={() => setActive(arc.index)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActive(arc.index);
                }
              }}
              style={{ cursor: 'pointer', outline: 'none' }}
            />
          );
        })}
      </svg>
      <div
        className="pointer-events-none absolute grid place-items-center rounded-full text-center"
        style={{ inset: thickness }}
      >
        <div>
          <div className="text-[21px] font-extrabold leading-none tracking-tight text-[#1F1B18]">
            {shownCenter}
          </div>
          {shownSub && (
            <div className="mt-1 text-[8.5px] font-bold uppercase tracking-[0.14em] text-[#8A847D]">
              {shownSub}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LegendDot({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#57534E]">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      {children}
    </span>
  );
}
