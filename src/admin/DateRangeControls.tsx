import React from 'react';
import { CalendarDays } from 'lucide-react';
import {
  DATE_PRESETS,
  formatIsoDate,
  formatPeriodLabel,
  monthOfRange,
  monthRange,
  parseIsoDate,
  presetRange,
  type DateRange,
} from '../lib/adminDates';

const CONTROL_CLASS =
  'h-9 rounded-[10px] border border-[#EAE4DC] bg-[#FCFAF7] px-2.5 text-[12px] font-medium text-[#3A3531] outline-none transition focus:border-[#E45826] focus:bg-white';

export function DateRangeControls({
  range,
  onChange,
}: {
  range: DateRange;
  onChange: (range: DateRange) => void;
}) {
  const activePreset = DATE_PRESETS.find((preset) => {
    const candidate = presetRange(preset.id);
    return candidate.from === range.from && candidate.to === range.to;
  });
  const monthValue = monthOfRange(range);

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-[18px] border border-[#EDE7DF] bg-white p-3 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
      <span className="inline-flex items-center gap-1.5 px-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#8A847D]">
        <CalendarDays className="h-3.5 w-3.5 text-[#D9521E]" />
        Period
      </span>

      <div className="flex items-center gap-1 rounded-[12px] bg-[#F7F3EE] p-1">
        {DATE_PRESETS.map((preset) => {
          const active = activePreset?.id === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(presetRange(preset.id))}
              className={`h-7 rounded-[9px] px-2.5 text-[11px] font-bold transition-colors ${
                active
                  ? 'bg-white text-[#C64716] shadow-[0_1px_2px_rgba(28,25,23,0.08)]'
                  : 'text-[#7A746D] hover:text-[#3A3531]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <label className="inline-flex items-center gap-1.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8A847D]">
          Month
        </span>
        <input
          type="month"
          value={monthValue}
          onChange={(e) => {
            const next = monthRange(e.target.value);
            if (next) onChange(next);
          }}
          className={CONTROL_CLASS}
          aria-label="Select month"
        />
      </label>

      <label className="inline-flex items-center gap-1.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8A847D]">
          From
        </span>
        <input
          type="date"
          value={range.from}
          max={range.to}
          onChange={(e) => {
            const parsed = parseIsoDate(e.target.value);
            if (!parsed) return;
            const from = formatIsoDate(parsed);
            onChange({ from, to: from > range.to ? from : range.to });
          }}
          className={CONTROL_CLASS}
          aria-label="From date"
        />
      </label>

      <label className="inline-flex items-center gap-1.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8A847D]">
          To
        </span>
        <input
          type="date"
          value={range.to}
          min={range.from}
          onChange={(e) => {
            const parsed = parseIsoDate(e.target.value);
            if (!parsed) return;
            const to = formatIsoDate(parsed);
            onChange({ from: to < range.from ? to : range.from, to });
          }}
          className={CONTROL_CLASS}
          aria-label="To date"
        />
      </label>

      <span className="ml-auto inline-flex items-center rounded-full bg-[#F3EFEA] px-3 py-1.5 text-[11px] font-semibold text-[#57534E]">
        {formatPeriodLabel(range)}
      </span>
    </div>
  );
}
