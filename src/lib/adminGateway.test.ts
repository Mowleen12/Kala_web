import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGatewayRequest,
  isActionAllowed,
  ENTITY_COLUMNS,
  can,
  permissionsFor,
  restrictPayloadForRole,
} from '../../supabase/functions/portal-gateway/core';
import {
  buildInvokeBody,
  gatewayErrorFrom,
  extractHttpError,
  canSession,
  type AdminSession,
} from './adminGateway';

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

test('buildInvokeBody maps list options to the gateway contract', () => {
  const body = buildInvokeBody('opportunities', 'list', {
    search: 'stage',
    filters: { status: 'active' },
    page: 2,
    pageSize: 50,
  });
  assert.deepEqual(body, {
    entity: 'opportunities',
    action: 'list',
    search: 'stage',
    filters: { status: 'active' },
    page: 2,
    pageSize: 50,
  });
});

test('parse accepts valid date filters and rejects invalid timestamps', () => {
  const ok = parseGatewayRequest({
    entity: 'applications',
    action: 'list',
    dateFrom: '2026-12-01T00:00:00.000Z',
    dateTo: '2026-12-31T23:59:59.999Z',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.request.dateFrom, '2026-12-01T00:00:00.000Z');
    assert.equal(ok.request.dateTo, '2026-12-31T23:59:59.999Z');
  }
  assert.equal(
    parseGatewayRequest({ entity: 'applications', action: 'list', dateFrom: 'nope' }).ok,
    false
  );
  const notes = parseGatewayRequest({
    entity: 'review_notes',
    action: 'list',
    dateFrom: '2026-12-01T00:00:00.000Z',
  });
  assert.equal(notes.ok, true);
  if (notes.ok) assert.equal(notes.request.dateFrom, undefined);
});

test('buildInvokeBody maps date filters for list requests', () => {
  const body = buildInvokeBody('applications', 'list', {
    dateFrom: '2026-12-01T00:00:00.000Z',
    dateTo: '2026-12-31T23:59:59.999Z',
  });
  assert.deepEqual(body, {
    entity: 'applications',
    action: 'list',
    dateFrom: '2026-12-01T00:00:00.000Z',
    dateTo: '2026-12-31T23:59:59.999Z',
  });
});

test('buildInvokeBody omits undefined option keys', () => {
  const body = buildInvokeBody('profiles', 'delete', { id: 'p1' });
  assert.deepEqual(body, { entity: 'profiles', action: 'delete', id: 'p1' });
});

test('gatewayErrorFrom prefers the gateway error field', () => {
  assert.equal(gatewayErrorFrom({ error: 'Not found.' }), 'Not found.');
  assert.equal(gatewayErrorFrom(null, 'network down'), 'network down');
  assert.equal(gatewayErrorFrom(null, null), 'Something went wrong.');
});

test('admin entities are action-restricted', () => {
  assert.equal(isActionAllowed('jury_submissions', 'list'), true);
  assert.equal(isActionAllowed('jury_submissions', 'update'), false);
  assert.equal(isActionAllowed('review_notes', 'create'), true);
  assert.equal(isActionAllowed('review_notes', 'update'), false);
  assert.equal(isActionAllowed('session', 'get'), true);
  assert.equal(isActionAllowed('session', 'list'), false);
});

test('role matrix enforces least privilege', () => {
  assert.equal(can('admin', 'profiles', 'delete'), true);
  assert.equal(can('reviewer', 'applications', 'update'), true);
  assert.equal(can('reviewer', 'applications', 'delete'), false);
  assert.equal(can('reviewer', 'opportunities', 'update'), false);
  assert.equal(can('reviewer', 'audit_log', 'list'), false);
  assert.equal(can('auditor', 'applications', 'list'), true);
  assert.equal(can('auditor', 'applications', 'update'), false);
  assert.equal(can('auditor', 'audit_log', 'list'), true);
  assert.equal(permissionsFor('reviewer').audit_log, undefined);
});

test('reviewer payloads are restricted to status and rating', () => {
  assert.deepEqual(
    restrictPayloadForRole('reviewer', 'applications', {
      status: 'shortlisted',
      portfolio_url: 'https://evil.example',
      rating: 4,
    }),
    { status: 'shortlisted', rating: 4 }
  );
  assert.deepEqual(
    restrictPayloadForRole('admin', 'applications', { status: 'selected' }),
    { status: 'selected' }
  );
});

test('session get needs no id; review note create validates body', () => {
  const s = parseGatewayRequest({ entity: 'session', action: 'get' });
  assert.equal(s.ok, true);
  const good = parseGatewayRequest({
    entity: 'review_notes',
    action: 'create',
    payload: { application_id: 'app-1', body: '  Strong stage presence  ' },
  });
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.deepEqual(good.request.payload, {
      application_id: 'app-1',
      body: 'Strong stage presence',
    });
  }
  const bad = parseGatewayRequest({
    entity: 'review_notes',
    action: 'create',
    payload: { application_id: 'app-1', body: '   ' },
  });
  assert.equal(bad.ok, false);
});

test('extractHttpError reads JSON error from a functions error context', async () => {
  const err = {
    message: 'Edge Function returned a non-2xx status code',
    context: { json: async () => ({ error: 'Your account has no admin role.' }) },
  };
  assert.equal(await extractHttpError(err), 'Your account has no admin role.');
});

test('extractHttpError falls back when context has no JSON', async () => {
  assert.equal(await extractHttpError({ message: 'network down' }), 'network down');
});

test('canSession checks the gateway permission map', () => {
  const base = { admin_id: 'a', email: null, role: 'reviewer' as const, permissions: {} };
  const reviewer: AdminSession = {
    ...base,
    permissions: { applications: ['list', 'get', 'update'] },
  };
  assert.equal(canSession(reviewer, 'applications', 'update'), true);
  assert.equal(
    canSession({ ...base, permissions: { applications: ['list'] } }, 'applications', 'update'),
    false
  );
  assert.equal(canSession(null, 'applications', 'list'), false);
});
