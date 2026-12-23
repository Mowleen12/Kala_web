import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAdminUrl, buildAdminSearch, withAdminState } from './adminUrl';

test('parseAdminUrl defaults when empty', () => {
  assert.deepEqual(parseAdminUrl(''), {
    tab: 'profiles',
    q: '',
    filter: '',
    page: 1,
    from: '',
    to: '',
  });
});

test('parseAdminUrl reads valid tab, list state, and date range', () => {
  assert.deepEqual(
    parseAdminUrl('?tab=applications&q=maya&filter=shortlisted&page=3&from=2026-12-01&to=2026-12-15'),
    {
      tab: 'applications',
      q: 'maya',
      filter: 'shortlisted',
      page: 3,
      from: '2026-12-01',
      to: '2026-12-15',
    }
  );
  assert.deepEqual(parseAdminUrl('?tab=audit'), {
    tab: 'audit',
    q: '',
    filter: '',
    page: 1,
    from: '',
    to: '',
  });
});

test('parseAdminUrl falls back on invalid tab, page, and dates', () => {
  assert.deepEqual(
    parseAdminUrl('?tab=nope&page=0&from=bad&to=2026-12-01'),
    { tab: 'profiles', q: '', filter: '', page: 1, from: '', to: '' }
  );
  assert.equal(parseAdminUrl('?page=abc').page, 1);
});

test('withAdminState resets page when query or filter changes', () => {
  const start = { tab: 'audit' as const, q: 'a', filter: 'x', page: 3, from: '', to: '' };
  assert.equal(withAdminState(start, { q: 'b' }).page, 1);
  assert.equal(withAdminState(start, { filter: 'y' }).page, 1);
  assert.equal(withAdminState(start, { page: 2 }).page, 2);
  assert.equal(withAdminState(start, { q: 'b' }).tab, 'audit');
  assert.equal(withAdminState(start, { from: '2026-12-01', to: '2026-12-15' }).page, 3);
});

test('buildAdminSearch round-trips and omits defaults', () => {
  assert.equal(
    buildAdminSearch({ tab: 'profiles', q: '', filter: '', page: 1, from: '', to: '' }),
    ''
  );
  const search = buildAdminSearch({
    tab: 'applications',
    q: 'maya',
    filter: 'shortlisted',
    page: 2,
    from: '2026-12-01',
    to: '2026-12-15',
  });
  assert.deepEqual(parseAdminUrl(search), {
    tab: 'applications',
    q: 'maya',
    filter: 'shortlisted',
    page: 2,
    from: '2026-12-01',
    to: '2026-12-15',
  });
});
