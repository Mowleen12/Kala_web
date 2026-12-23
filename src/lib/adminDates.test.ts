import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBuckets,
  countInBuckets,
  formatPeriodLabel,
  isValidRange,
  monthOfRange,
  monthRange,
  parseIsoDate,
  presetRange,
  rangeToTimestamps,
  resolveDateRange,
  toLocalDateKey,
} from './adminDates';

const NOW = new Date(2026, 11, 23, 14, 30);

function localIso(year: number, month: number, day: number): string {
  return new Date(year, month - 1, day, 12, 0, 0).toISOString();
}

test('parseIsoDate validates real calendar dates', () => {
  assert.ok(parseIsoDate('2026-12-23'));
  assert.equal(parseIsoDate('2026-02-30'), null);
  assert.equal(parseIsoDate('2026-13-01'), null);
  assert.equal(parseIsoDate('23-12-2026'), null);
});

test('preset ranges are inclusive and stable for a fixed date', () => {
  assert.deepEqual(presetRange('7d', NOW), { from: '2026-12-17', to: '2026-12-23' });
  assert.deepEqual(presetRange('30d', NOW), { from: '2026-11-24', to: '2026-12-23' });
  assert.deepEqual(presetRange('90d', NOW), { from: '2026-09-25', to: '2026-12-23' });
  assert.deepEqual(presetRange('6m', NOW), { from: '2026-06-23', to: '2026-12-23' });
});

test('monthRange returns full month bounds and rejects bad months', () => {
  assert.deepEqual(monthRange('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(monthRange('2024-02'), { from: '2024-02-01', to: '2024-02-29' });
  assert.equal(monthRange('2026-13'), null);
  assert.deepEqual(monthOfRange({ from: '2026-12-01', to: '2026-12-31' }), '2026-12');
  assert.equal(monthOfRange({ from: '2026-12-02', to: '2026-12-31' }), '');
  assert.equal(monthOfRange({ from: '2026-11-01', to: '2026-12-31' }), '');
});

test('resolveDateRange falls back to last 30 days on bad URL values', () => {
  assert.deepEqual(resolveDateRange('2026-12-01', '2026-12-10', NOW), {
    from: '2026-12-01',
    to: '2026-12-10',
  });
  assert.deepEqual(resolveDateRange('2026-12-10', '2026-12-01', NOW), {
    from: '2026-11-24',
    to: '2026-12-23',
  });
  assert.deepEqual(resolveDateRange('', '', NOW), { from: '2026-11-24', to: '2026-12-23' });
  assert.equal(isValidRange('2026-12-01', '2026-12-10'), true);
});

test('formatPeriodLabel is human readable across day, year and range', () => {
  assert.equal(formatPeriodLabel({ from: '2026-12-23', to: '2026-12-23' }), 'Dec 23, 2026');
  assert.equal(formatPeriodLabel({ from: '2026-12-01', to: '2026-12-31' }), 'Dec 1 – Dec 31, 2026');
  assert.equal(
    formatPeriodLabel({ from: '2025-12-20', to: '2026-01-05' }),
    'Dec 20, 2025 – Jan 5, 2026'
  );
});

test('buildBuckets adapts daily, weekly and monthly granularity', () => {
  const daily = buildBuckets({ from: '2026-12-01', to: '2026-12-07' });
  assert.equal(daily.length, 7);
  assert.equal(daily[0].label, '1');
  assert.equal(daily[6].to, '2026-12-07');

  const weekly = buildBuckets({ from: '2026-10-01', to: '2026-12-31' });
  assert.ok(weekly.length >= 13 && weekly.length <= 14);
  assert.equal(weekly[0].from, '2026-10-01');
  assert.equal(weekly[weekly.length - 1].to, '2026-12-31');

  const monthly = buildBuckets({ from: '2025-11-15', to: '2026-06-10' });
  assert.equal(monthly.length, 8);
  assert.equal(monthly[0].from, '2025-11-15');
  assert.equal(monthly[0].to, '2025-11-30');
  assert.equal(monthly[monthly.length - 1].from, '2026-06-01');
  assert.equal(monthly[monthly.length - 1].to, '2026-06-10');
});

test('countInBuckets assigns values and ignores invalid dates', () => {
  const buckets = buildBuckets({ from: '2026-12-01', to: '2026-12-03' });
  const counts = countInBuckets(
    [localIso(2026, 12, 1), localIso(2026, 12, 1), localIso(2026, 12, 3), 'bad', null, localIso(2026, 11, 30)],
    buckets
  );
  assert.deepEqual(counts, [2, 0, 1]);
  assert.equal(toLocalDateKey('bad'), null);
});

test('rangeToTimestamps covers full local days', () => {
  const { dateFrom, dateTo } = rangeToTimestamps({ from: '2026-12-01', to: '2026-12-03' });
  assert.equal(dateFrom, new Date(2026, 11, 1, 0, 0, 0, 0).toISOString());
  assert.equal(dateTo, new Date(2026, 11, 3, 23, 59, 59, 999).toISOString());
});
