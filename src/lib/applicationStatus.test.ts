import test from 'node:test';
import assert from 'node:assert/strict';
import { canWithdrawApplication, isActiveApplication } from './applicationStatus';

test('only active applications can be withdrawn', () => {
  assert.equal(canWithdrawApplication('under_review'), true);
  assert.equal(canWithdrawApplication('interview'), true);
  assert.equal(canWithdrawApplication('shortlisted'), true);
  assert.equal(canWithdrawApplication('selected'), false);
  assert.equal(canWithdrawApplication('rejected'), false);
  assert.equal(canWithdrawApplication('withdrawn'), false);
});

test('withdrawn applications are not active', () => {
  assert.equal(isActiveApplication('withdrawn'), false);
  assert.equal(isActiveApplication('under_review'), true);
  assert.equal(isActiveApplication('selected'), true);
});
