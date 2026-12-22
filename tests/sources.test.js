import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from '../js/sources.js';

const fake = (codes) => { let n = 0; globalThis.fetch = async () => { const c = codes[Math.min(n++, codes.length - 1)]; return new Response('{"ok":1}', { status: c }); }; return () => n; };

test('a random server error is retried', async () => {
  const calls = fake([400, 200]);
  assert.deepEqual(await get('https://x.test', 3, 1), { ok: 1 });
  assert.equal(calls(), 2);
});
test('it gives up after three tries, and does not hammer a rate limit', async () => {
  let calls = fake([500]);
  await assert.rejects(get('https://x.test', 3, 1));
  assert.equal(calls(), 3);
  calls = fake([429]);
  await assert.rejects(get('https://x.test', 3, 1));
  assert.equal(calls(), 1);
});
