import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAdminUrl, buildAdminSearch, withAdminState } from './adminUrl';

test('parseAdminUrl defaults when empty', () => {
  assert.deepEqual(parseAdminUrl(''), {
    tab: 'profiles',
    q: '',
    filter: '',
    page: 1,
  });
});

test('parseAdminUrl reads valid tab and list state', () => {
  assert.deepEqual(
    parseAdminUrl('?tab=applications&q=maya&filter=shortlisted&page=3'),
    {
      tab: 'applications',
      q: 'maya',
      filter: 'shortlisted',
      page: 3,
    }
  );
  assert.deepEqual(parseAdminUrl('?tab=audit'), {
    tab: 'audit',
    q: '',
    filter: '',
    page: 1,
  });
});

test('parseAdminUrl falls back on invalid tab and page', () => {
  assert.deepEqual(parseAdminUrl('?tab=nope&page=0'), {
    tab: 'profiles',
    q: '',
    filter: '',
    page: 1,
  });
  assert.equal(parseAdminUrl('?page=abc').page, 1);
});

test('withAdminState resets page when query or filter changes', () => {
  const start = { tab: 'audit' as const, q: 'a', filter: 'x', page: 3 };
  assert.equal(withAdminState(start, { q: 'b' }).page, 1);
  assert.equal(withAdminState(start, { filter: 'y' }).page, 1);
  assert.equal(withAdminState(start, { page: 2 }).page, 2);
  assert.equal(withAdminState(start, { q: 'b' }).tab, 'audit');
});

test('buildAdminSearch round-trips and omits defaults', () => {
  assert.equal(buildAdminSearch({ tab: 'profiles', q: '', filter: '', page: 1 }), '');
  const search = buildAdminSearch({ tab: 'applications', q: 'maya', filter: 'shortlisted', page: 2 });
  assert.deepEqual(parseAdminUrl(search), {
    tab: 'applications',
    q: 'maya',
    filter: 'shortlisted',
    page: 2,
  });
});
