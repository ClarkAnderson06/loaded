import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('app and offline versions match, and every script is available offline', () => {
  const v = /const VERSION = '(v\d+)'/;
  assert.equal(read('js/app.js').match(v)[1], read('sw.js').match(v)[1]);
  for (const f of readdirSync(new URL('../js/', import.meta.url))) assert.ok(read('sw.js').includes(`'js/${f}'`), f);
});
