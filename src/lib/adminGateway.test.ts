import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGatewayRequest,
  isActionAllowed,
  ENTITY_COLUMNS,
} from '../../supabase/functions/portal-gateway/core';

test('parse accepts a valid list request', () => {
  const r = parseGatewayRequest({ entity: 'profiles', action: 'list', search: 'ada', page: 2 });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.request.entity, 'profiles');
    assert.equal(r.request.page, 2);
  }
});

test('parse rejects unknown entity and unknown action', () => {
  assert.equal(parseGatewayRequest({ entity: 'secrets', action: 'list' }).ok, false);
  assert.equal(parseGatewayRequest({ entity: 'profiles', action: 'drop' }).ok, false);
});

test('audit_log is list-only', () => {
  assert.equal(isActionAllowed('audit_log', 'list'), true);
  assert.equal(isActionAllowed('audit_log', 'delete'), false);
});

test('writable columns exclude ids, counts and timestamps', () => {
  assert.ok(!ENTITY_COLUMNS.opportunities.writable.includes('applicant_count'));
  assert.ok(!ENTITY_COLUMNS.opportunities.writable.includes('id'));
  assert.ok(!ENTITY_COLUMNS.applications.writable.includes('created_at'));
  assert.ok(ENTITY_COLUMNS.profiles.writable.includes('display_name'));
});

test('parse clamps pagination and drops unfilterable filters', () => {
  const r = parseGatewayRequest({
    entity: 'opportunities',
    action: 'list',
    page: -5,
    pageSize: 99999,
    filters: { status: 'active', hacker: '1' },
  });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.request.page, 1);
    assert.equal(r.request.pageSize, 100);
    assert.deepEqual(r.request.filters, { status: 'active' });
  }
});

test('parse keeps only writable payload fields plus create pass-throughs', () => {
  const r = parseGatewayRequest({
    entity: 'profiles',
    action: 'create',
    payload: { email: 'a@b.c', password: 'secret1', full_name: 'A', role: 'artist', id: 'nope' },
  });
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.request.payload?.email, 'a@b.c');
    assert.equal(r.request.payload?.password, 'secret1');
    assert.equal(r.request.payload?.role, 'artist');
    assert.ok(!('id' in (r.request.payload ?? {})));
  }
});
