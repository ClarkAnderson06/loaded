import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, makeBackup, parseBackup } from '../js/store.js';

const full = {
  ...blank(),
  profile: { sex: 'male', age: 30, heightIn: 70, activity: 'mid', rate: 0.5, goalLb: 160, proteinPerLb: 0.9 },
  target: { kcal: 2875, p: 130, c: 385, f: 90 }, lastCheckin: '2026-12-21', targetLog: [{ date: '2026-12-21', kcal: 2875 }],
  entries: [{ id: 'e', date: '2026-12-21', name: 'Lamb over rice', detail: '1 order', kcal: 1010, p: 49, c: 76, f: 57, qty: 1, unit: 'serving', foodId: 'a', t: 5 }],
  foods: [{ id: 'a', kind: 'spot', name: 'Lamb over rice', place: 'Halal cart', brand: '', serving: '1 order', grams: null, kcal: 1010, p: 49, c: 76, f: 57, low: 790, high: 1230,
    barcode: '', src: '', source: 'Your estimate', fav: true, uses: 2, lastUsed: 9, lastQty: 1, lastUnit: 'oz', storeCode: '201234018995', parts: [{ name: 'Rice', size: 'm' }], servings: 1, items: [] }],
  weights: [{ date: '2026-12-21', lb: 150 }], dayFlags: { '2026-12-20': false }, usdaKey: 'secret', lastBackup: '2026-12-21',
};

test('backup round trip keeps everything except the API key', () => {
  const text = makeBackup(full);
  assert.ok(!text.includes('secret'));
  assert.deepEqual(parseBackup(text), { ...full, usdaKey: '' });
});

test('other files are refused and bad values are cleaned', () => {
  assert.throws(() => parseBackup('{"a":1}'));
  assert.throws(() => parseBackup('nope'));
  const d = JSON.parse(makeBackup(full));
  d.state.entries.push({ date: 'soon', kcal: 5 }, null, { id: 'z', date: '2026-12-21', name: 'x', kcal: 'lots' });
  const s = parseBackup(JSON.stringify(d));
  assert.equal(s.entries.length, 2);
  assert.equal(s.entries[1].kcal, 0);
});
