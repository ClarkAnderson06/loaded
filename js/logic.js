// Pure calculations. No DOM, no storage, so everything here is unit-tested.

export const KCAL_PER_LB = 3500;
const DAY = 86400000;

// ---------- dates (local calendar days as YYYY-MM-DD) ----------
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const dayNum = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
};
export const addDays = (key, n) => new Date((dayNum(key) + n) * DAY).toISOString().slice(0, 10);

// ---------- starting targets ----------
export const ACTIVITY = {
  low: { label: 'Mostly sitting', factor: 1.4 },
  mid: { label: 'On my feet some', factor: 1.55 },
  high: { label: 'On my feet a lot', factor: 1.7 },
};

export function bmr({ sex, age, heightIn, weightLb }) {
  // Mifflin-St Jeor; without a stated sex, use the midpoint of the two constants.
  const k = sex === 'male' ? 5 : sex === 'female' ? -161 : -78;
  return 10 * weightLb * 0.45359237 + 6.25 * heightIn * 2.54 - 5 * age + k;
}
export const formulaMaintenance = (p) => bmr(p) * (ACTIVITY[p.activity] || ACTIVITY.low).factor;

const round = (n, to) => Math.round(n / to) * to;

export function buildTargets({ maintenance, rate, weightLb, proteinPerLb = 0.9, floor = 0 }) {
  const kcal = round(Math.max(floor, maintenance + (rate * KCAL_PER_LB) / 7), 25);
  const p = round(weightLb * proteinPerLb, 5);
  const f = round((kcal * 0.28) / 9, 5);
  const c = Math.max(0, round((kcal - p * 4 - f * 9) / 4, 5));
  return { kcal, p, c, f };
}

// ---------- weight trend ----------
export function weightTrend(weights) {
  // Exponential smoothing that accounts for skipped days (10% per day).
  const out = [];
  let t = null, prev = null;
  for (const w of [...weights].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const n = dayNum(w.date);
    t = t === null ? w.lb : t + (1 - Math.pow(0.9, n - prev)) * (w.lb - t);
    prev = n;
    out.push({ date: w.date, lb: w.lb, trend: t });
  }
  return out;
}

export function weightSlope(weights) {
  // Least-squares line. Returns lb/day and its standard error.
  const n = weights.length;
  if (n < 2) return null;
  const xs = weights.map((w) => dayNum(w.date)), ys = weights.map((w) => w.lb);
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (!sxx) return null;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx;
  const sse = ys.reduce((s, y, i) => s + (y - my - slope * (xs[i] - mx)) ** 2, 0);
  // Daily weight swings by about a pound; never pretend to be more certain than that.
  const sd = Math.max(1, n > 2 ? Math.sqrt(sse / (n - 2)) : 1);
  return { perDay: slope, se: sd / Math.sqrt(sxx) };
}

// ---------- adaptive maintenance ----------
export const sumEntries = (entries) =>
  entries.reduce((t, e) => ({ kcal: t.kcal + e.kcal, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { kcal: 0, p: 0, c: 0, f: 0 });

export function dayCounts(kcal, target, override) {
  // Half-logged days would make maintenance look too low. The user can overrule this.
  if (override === true || override === false) return override;
  return kcal >= target * 0.5;
}

export const MIN_WEIGHTS = 4, MIN_DAYS = 6, MIN_SPAN = 7, WINDOW = 28;

/**
 * Estimate maintenance from what was eaten and what the scale did, blended with
 * the formula in proportion to how certain each one is.
 * intake: [{date, kcal}] for days that count.
 */
export function estimateMaintenance({ weights, intake, prior, today }) {
  const from = addDays(today, -WINDOW);
  const w = weights.filter((x) => x.date > from && x.date <= today);
  let days = [];
  let span = 0;
  if (w.length) {
    const dates = w.map((x) => x.date).sort();
    span = dayNum(dates.at(-1)) - dayNum(dates[0]);
    days = intake.filter((d) => d.date >= dates[0] && d.date <= dates.at(-1) && d.date < today);
  }
  const need = {
    weights: Math.max(0, MIN_WEIGHTS - w.length),
    span: Math.max(0, MIN_SPAN - span),
    days: Math.max(0, MIN_DAYS - days.length),
  };
  const s = weightSlope(w);
  if (need.weights || need.span || need.days || !s) return { ready: false, need, maintenance: prior };

  const avg = days.reduce((a, d) => a + d.kcal, 0) / days.length;
  const observed = avg - s.perDay * KCAL_PER_LB;
  const obsVar = (s.se * KCAL_PER_LB) ** 2 + 100 ** 2;
  const priorVar = 300 ** 2;
  const trust = priorVar / (priorVar + obsVar);
  return {
    ready: true,
    maintenance: prior + trust * (observed - prior),
    observed, avgIntake: avg, perWeek: s.perDay * 7, trust,
    days: days.length, weighIns: w.length,
  };
}

/** Next calorie target: capped so one odd week cannot swing it far. */
export function nextTarget({ maintenance, rate, current, floor }) {
  const want = maintenance + (rate * KCAL_PER_LB) / 7;
  const capped = Math.min(current + 250, Math.max(current - 250, want));
  return round(Math.max(floor, capped), 25);
}

// ---------- portions, recipes ----------
export const scale = (m, k) => ({ kcal: m.kcal * k, p: m.p * k, c: m.c * k, f: m.f * k });

export const GRAMS_PER_OZ = 28.349523;
/** Convert an amount in servings, grams or ounces to a number of servings. */
export const toServings = (qty, unit, grams) =>
  (unit === 'g' ? qty / grams : unit === 'oz' ? (qty * GRAMS_PER_OZ) / grams : qty);
export const fromServings = (k, unit, grams) =>
  (unit === 'g' ? k * grams : unit === 'oz' ? (k * grams) / GRAMS_PER_OZ : k);

/** "Rib-Eye" and "rib eye" both find "ribeye". */
export function textMatches(query, text) {
  const clean = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
  const q = clean(query), t = clean(text), tight = t.replace(/ /g, '');
  return !!q && (q.split(' ').every((w) => t.includes(w)) || tight.includes(q.replace(/ /g, '')));
}

export function recipePerServing(items, servings) {
  return scale(sumEntries(items), 1 / Math.max(0.25, servings));
}

// ---------- spot estimates ----------
/** parts: [{kcal,p,c,f,unsure}] with portion already applied; unsure is a fraction. */
export function estimateMeal(parts) {
  const t = sumEntries(parts);
  // Part errors are independent; 15% covers "this place just serves more/less".
  const sd = Math.sqrt(parts.reduce((s, x) => s + (x.kcal * x.unsure) ** 2, 0) + (t.kcal * 0.15) ** 2);
  return { ...t, low: round(Math.max(0, t.kcal - sd), 10), high: round(t.kcal + sd, 10) };
}

// ---------- suggestions ----------
export function suggest(foods, left, limit = 3) {
  if (left.kcal < 100) return [];
  const wantProtein = left.p > 10 ? left.p / left.kcal : 0;
  return foods
    .filter((f) => f.kcal >= 80 && f.kcal <= left.kcal * 1.15)
    .map((f) => ({
      f,
      score: Math.min(1, f.kcal / Math.min(left.kcal, 700))
        + (wantProtein ? Math.min(1, f.p / f.kcal / wantProtein) : 0)
        + Math.min(1, (f.uses || 0) / 8) + (f.fav ? 0.5 : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.f);
}

// ---------- barcodes ----------
// Codes starting with 2 are printed by the store (meat, deli, bakery). They hold an
// item number plus the price, so only the item number identifies the food.
export const isStoreCode = (code) => /^(2\d{11}|02\d{11}|2\d{12})$/.test(code || '');
const barcodeKey = (code) => {
  if (!isStoreCode(code)) return code.replace(/^0+/, '');
  return code.length === 12 ? `store:${code.slice(1, 6)}` : code[0] === '0' ? `store:${code.slice(2, 7)}` : `store13:${code.slice(0, 7)}`;
};
export const sameBarcode = (a, b) => !!a && !!b && barcodeKey(a) === barcodeKey(b);

export function validBarcode(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const d = [...code].map(Number), check = d.pop();
  const sum = d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// ---------- parsing ----------
export function num(v, fallback = 0) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}
