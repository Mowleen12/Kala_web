import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBulk } from './adminBulk';

test('runBulk succeeds for all ids', async () => {
  const res = await runBulk(['a', 'b', 'c'], async () => ({ error: null }));
  assert.deepEqual(res, { succeeded: ['a', 'b', 'c'], failed: [] });
});

test('runBulk records failures and continues', async () => {
  const res = await runBulk(['a', 'b', 'c'], async (id) =>
    id === 'b' ? { error: 'forbidden' } : { error: null }
  );
  assert.deepEqual(res.succeeded, ['a', 'c']);
  assert.deepEqual(res.failed, [{ id: 'b', error: 'forbidden' }]);
});

test('runBulk respects concurrency cap', async () => {
  let active = 0;
  let peak = 0;
  await runBulk(
    ['1', '2', '3', '4', '5', '6'],
    async () => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      return { error: null };
    },
    2
  );
  assert.ok(peak <= 2);
});
