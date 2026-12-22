import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { BUILTIN, PARTS } from '../js/foods.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('dates cross months, leap days and daylight saving', () => {
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(L.dayNum('2026-11-02') - L.dayNum('2026-11-01'), 1);
});

test('starting targets add up', () => {
  const p = { sex: 'male', age: 30, heightIn: 70, weightLb: 160, activity: 'mid' };
  near(L.bmr(p), 1692, 3);
  const t = L.buildTargets({ maintenance: L.formulaMaintenance(p), rate: 0.5, weightLb: 160 });
  near(t.kcal, L.formulaMaintenance(p) + 250, 13);
  near(t.p * 4 + t.c * 4 + t.f * 9, t.kcal, 25);
  assert.equal(t.p, 145);
});

// Simulate someone with a known maintenance and noisy scale.
function simulate({ trueTdee, eat, days, bias = 1, seed = 1 }) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  const weights = [], intake = [];
  let lb = 150;
  for (let i = 0; i < days; i++) {
    const date = L.addDays('2026-01-01', i);
    weights.push({ date, lb: lb + rnd() * 2.4 });
    intake.push({ date, kcal: eat * bias });
    lb += (eat - trueTdee) / L.KCAL_PER_LB;
  }
  return { weights, intake, today: L.addDays('2026-01-01', days - 1) };
}

test('learns true maintenance when the formula is wrong', () => {
  let err = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = L.estimateMaintenance({ ...simulate({ trueTdee: 2900, eat: 2800, days: 28, seed }), prior: 2400 });
    assert.ok(r.ready);
    err += r.maintenance - 2900;
  }
  near(err / 40, 0, 120);
});

test('consistent under-logging still gives a target that produces the intended gain', () => {
  // Logs only 85% of real food. In "logged calories", maintenance should land near 85% of true.
  let sum = 0;
  for (let seed = 1; seed <= 40; seed++) sum += L.estimateMaintenance({ ...simulate({ trueTdee: 2800, eat: 2800, days: 28, bias: 0.85, seed }), prior: 2400 }).maintenance;
  near(sum / 40, 2380, 80);
});

test('stays with the formula and leans on it when data is thin', () => {
  const few = L.estimateMaintenance({ ...simulate({ trueTdee: 3000, eat: 2500, days: 4 }), prior: 2400 });
  assert.equal(few.ready, false);
  assert.equal(few.maintenance, 2400);
  const week = L.estimateMaintenance({ ...simulate({ trueTdee: 3000, eat: 2500, days: 9 }), prior: 2400 });
  const month = L.estimateMaintenance({ ...simulate({ trueTdee: 3000, eat: 2500, days: 28 }), prior: 2400 });
  assert.ok(week.ready && week.trust < 0.4, `week trust ${week.trust}`);
  assert.ok(month.trust > 0.8, `month trust ${month.trust}`);
});

test('today and uncounted days are ignored', () => {
  const sim = simulate({ trueTdee: 2600, eat: 2600, days: 20 });
  const a = L.estimateMaintenance({ ...sim, prior: 2600 });
  sim.intake.at(-1).kcal = 100;
  assert.equal(L.estimateMaintenance({ ...sim, prior: 2600 }).maintenance, a.maintenance);
  assert.equal(L.dayCounts(900, 2700), false);
  assert.equal(L.dayCounts(900, 2700, true), true);
  assert.equal(L.dayCounts(2700, 2700, false), false);
});

test('target moves toward the goal but at most 250 at a time', () => {
  assert.equal(L.nextTarget({ maintenance: 3200, rate: 0.5, current: 2700, floor: 1700 }), 2950);
  assert.equal(L.nextTarget({ maintenance: 1500, rate: 0.5, current: 2700, floor: 1700 }), 2450);
  assert.equal(L.nextTarget({ maintenance: 2500, rate: 0.5, current: 2700, floor: 1700 }), 2750);
  assert.equal(L.nextTarget({ maintenance: 1000, rate: 0, current: 1700, floor: 1692 }), 1700);
});

test('trend smooths and handles gaps', () => {
  const t = L.weightTrend([{ date: '2026-01-01', lb: 150 }, { date: '2026-01-02', lb: 154 }]);
  near(t[1].trend, 150.4, 0.001);
  const gap = L.weightTrend([{ date: '2026-01-01', lb: 150 }, { date: '2026-02-20', lb: 154 }]);
  near(gap[1].trend, 154, 0.05);
});

test('barcodes: check digit and leading zeros', () => {
  assert.ok(L.validBarcode('894700010137'));
  assert.ok(!L.validBarcode('894700010138'));
  assert.ok(L.sameBarcode('0894700010137', '894700010137'));
  assert.ok(!L.sameBarcode('', ''));
});

test('store-printed labels match on item number, not price', () => {
  assert.ok(L.isStoreCode('201234018995') && L.isStoreCode('0201234018995'));
  assert.ok(!L.isStoreCode('894700010137') && !L.isStoreCode('0894700010137') && !L.isStoreCode('20123451'));
  assert.ok(L.sameBarcode('201234018995', '201234022503'));
  assert.ok(L.sameBarcode('0201234018995', '201234022503'));
  assert.ok(!L.sameBarcode('201234018995', '209999018995'));
});

test('ounces, grams and servings convert both ways', () => {
  near(L.toServings(8, 'oz', 227), 1, 0.002);
  near(L.toServings(113.5, 'g', 227), 0.5, 0.001);
  for (const u of ['serving', 'g', 'oz']) near(L.fromServings(L.toServings(3, u, 170), u, 170), 3, 1e-9);
});

test('ribeye is found however it is typed', () => {
  for (const q of ['ribeye steak', 'rib eye', 'Rib-Eye', 'steak rib-eye', 'ribeye']) assert.ok(L.textMatches(q, 'Steak, ribeye, cooked') , q);
  assert.ok(!L.textMatches('salmon', 'Steak, ribeye, cooked') && !L.textMatches(' ', 'x'));
});

test('estimate range surrounds the estimate', () => {
  const e = L.estimateMeal([{ kcal: 500, p: 40, c: 10, f: 30, unsure: 0.25 }, { kcal: 300, p: 6, c: 60, f: 2, unsure: 0.2 }]);
  assert.equal(e.kcal, 800);
  assert.ok(e.low < 700 && e.high > 900 && e.low > 550);
});

test('suggestions fit what is left', () => {
  const foods = [{ name: 'big', kcal: 1200, p: 60 }, { name: 'shake', kcal: 450, p: 40, uses: 5 }, { name: 'chips', kcal: 450, p: 5 }];
  const s = L.suggest(foods, { kcal: 500, p: 45 });
  assert.equal(s[0].name, 'shake');
  assert.ok(!s.some((f) => f.name === 'big'));
  assert.deepEqual(L.suggest(foods, { kcal: 20, p: 0 }), []);
});

test('numbers parse with commas and junk', () => {
  assert.equal(L.num('1,5'), 1.5);
  assert.equal(L.num('abc', 7), 7);
});

test('built-in foods are internally consistent (4/4/9)', () => {
  const alcohol = /beer|wine|spirit|liquor/i;
  for (const f of [...BUILTIN, ...Object.values(PARTS).flatMap((g) => g.items)]) {
    for (const k of ['kcal', 'p', 'c', 'f']) assert.ok(Number.isFinite(f[k]) && f[k] >= 0, `${f.name} ${k}`);
    if (alcohol.test(f.name)) continue;
    const calc = f.p * 4 + f.c * 4 + f.f * 9;
    assert.ok(Math.abs(calc - f.kcal) <= Math.max(22, f.kcal * 0.16), `${f.name}: ${f.kcal} listed, ${Math.round(calc)} from macros`);
  }
});
