// All data lives in this browser's IndexedDB as one document.
const DB = 'macro-tracker', STORE = 'kv', KEY = 'state';

export const blank = () => ({
  v: 1, profile: null, target: null, lastCheckin: null, targetLog: [],
  entries: [], foods: [], weights: [], dayFlags: {}, usdaKey: '', lastBackup: null,
});

function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
let dbp;
async function tx(mode, fn) {
  const db = await (dbp ||= open().catch((e) => { dbp = null; throw e; }));
  return new Promise((ok, no) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const load = async () => ({ ...blank(), ...(await tx('readonly', (s) => s.get(KEY))) });

let queue = Promise.resolve();
export function save(state) {
  const copy = JSON.parse(JSON.stringify(state));
  const run = queue.then(() => tx('readwrite', (s) => s.put(copy, KEY)));
  queue = run.catch(() => {});
  return run;
}
export const settled = () => queue;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const n = (v) => (Number.isFinite(+v) && +v >= 0 ? +v : 0);
const unit = (u) => (['g', 'oz'].includes(u) ? u : 'serving');
const str = (v, max = 200) => (v == null ? '' : String(v).slice(0, max));

/** Check a backup file and rebuild it field by field. Throws if it isn't one of ours. */
export function parseBackup(text) {
  const d = JSON.parse(text);
  if (d?.app !== 'macro-tracker' || !d.state || !Array.isArray(d.state.entries)) throw new Error('not a backup');
  const s = d.state, list = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : []);
  const macros = (x) => ({ kcal: n(x.kcal), p: n(x.p), c: n(x.c), f: n(x.f) });
  const p = s.profile;
  return {
    ...blank(),
    profile: p && {
      sex: str(p.sex, 10), age: n(p.age), heightIn: n(p.heightIn), activity: str(p.activity, 10),
      rate: Number.isFinite(+p.rate) ? +p.rate : 0.5, goalLb: n(p.goalLb) || null, proteinPerLb: n(p.proteinPerLb) || 0.9,
    },
    target: s.target && { ...macros(s.target) },
    lastCheckin: DATE.test(s.lastCheckin) ? s.lastCheckin : null,
    targetLog: list(s.targetLog).filter((x) => DATE.test(x.date)).map((x) => ({ date: x.date, kcal: n(x.kcal) })),
    entries: list(s.entries).filter((x) => DATE.test(x.date)).map((x) => ({
      id: str(x.id, 60), date: x.date, name: str(x.name), detail: str(x.detail), ...macros(x),
      qty: n(x.qty) || 1, unit: unit(x.unit), foodId: str(x.foodId, 60) || null, t: n(x.t),
    })),
    foods: list(s.foods).map((x) => ({
      id: str(x.id, 60), kind: ['spot', 'recipe'].includes(x.kind) ? x.kind : 'food', name: str(x.name), place: str(x.place),
      brand: str(x.brand), serving: str(x.serving), grams: n(x.grams) || null, ...macros(x), low: n(x.low), high: n(x.high),
      barcode: str(x.barcode, 20), src: str(x.src, 60), source: str(x.source, 60), fav: !!x.fav, uses: n(x.uses), lastUsed: n(x.lastUsed),
      lastQty: n(x.lastQty) || 1, lastUnit: unit(x.lastUnit), storeCode: str(x.storeCode, 20),
      parts: list(x.parts).map((q) => ({ name: str(q.name), size: str(q.size, 4) })),
      servings: n(x.servings) || 1,
      items: list(x.items).map((q) => ({ name: str(q.name), detail: str(q.detail), ...macros(q) })),
    })),
    weights: list(s.weights).filter((x) => DATE.test(x.date) && n(x.lb) > 0).map((x) => ({ date: x.date, lb: n(x.lb) })),
    dayFlags: Object.fromEntries(Object.entries(s.dayFlags || {}).filter(([k, v]) => DATE.test(k) && typeof v === 'boolean')),
    usdaKey: '',
    lastBackup: DATE.test(s.lastBackup) ? s.lastBackup : null,
  };
}
export const makeBackup = (state) =>
  JSON.stringify({ app: 'macro-tracker', exported: new Date().toISOString(), state: { ...state, usdaKey: undefined } });
