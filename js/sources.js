// Online food lookups. Only the search words or barcode are ever sent.
import { sameBarcode } from './logic.js';

const once = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (r.status === 404) return null;
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  return r.json();
};
// USDA randomly answers valid searches with an error, so try again before giving up.
export async function get(url, tries = 3, pause = 400) {
  for (let i = 1; ; i++) {
    try { return await once(url); } catch (e) {
      if (i >= tries || e.status === 403 || e.status === 429 || e.name === 'TimeoutError') throw e;
      await new Promise((r) => setTimeout(r, pause * i));
    }
  }
}
const r1 = (x) => Math.round(x * 10) / 10;
const text = (v) => (Array.isArray(v) ? v.map(text).join(', ') : v && typeof v === 'object' ? String(v.en || Object.values(v)[0] || '') : String(v ?? '').replace(/^[a-z]{2}:(.*)$/, (_, x) => x.replace(/-/g, ' ')));

function perServing(per100, grams) {
  const k = grams / 100;
  return { kcal: Math.round(per100.kcal * k), p: r1(per100.p * k), c: r1(per100.c * k), f: r1(per100.f * k) };
}

export function fromOff(p, code) {
  const n = p?.nutriments || {};
  const val = (k) => (Number.isFinite(+n[k]) ? Math.max(0, +n[k]) : null);
  const kj = val('energy-kj_100g');
  const kcal = val('energy-kcal_100g') ?? (kj === null ? null : kj / 4.184);
  const name = text(p?.product_name).trim();
  if (!name || kcal === null || kcal > 950) return null;
  const g = +p.serving_quantity > 0 ? +p.serving_quantity : null;
  return {
    src: `off:${code}`, barcode: String(code), name, brand: text(p.brands), source: 'Open Food Facts',
    serving: g ? text(p.serving_size) || `${g} g` : '100 g', grams: g || 100,
    ...perServing({ kcal, p: val('proteins_100g') ?? 0, c: val('carbohydrates_100g') ?? 0, f: val('fat_100g') ?? 0 }, g || 100),
  };
}

export function fromUsda(f) {
  const v = (id) => (f.foodNutrients || []).find((n) => n.nutrientId === id)?.value;
  const kcal = v(1008) ?? v(2047) ?? v(2048);
  if (kcal == null) return null;
  const m = (f.foodMeasures || []).filter((x) => x.gramWeight > 0 && !/not specified/i.test(x.disseminationText || ''))
    .sort((a, b) => (a.rank || 0) - (b.rank || 0))[0];
  const branded = f.dataType === 'Branded';
  const okUnit = /^(g|grm|ml|mlt)$/i.test(f.servingSizeUnit || '');
  const g = branded ? (okUnit && f.servingSize > 0 ? f.servingSize : null) : m?.gramWeight;
  const label = branded ? (f.householdServingFullText || (g && `${Math.round(g)} g`)) : m?.disseminationText;
  const name = branded ? f.description.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase()) : f.description;
  return {
    src: `usda:${f.fdcId}`, barcode: f.gtinUpc || '', name, brand: branded ? f.brandName || f.brandOwner || '' : '', source: 'USDA',
    serving: g ? label || `${Math.round(g)} g` : '100 g', grams: g || 100,
    ...perServing({ kcal, p: v(1003) ?? 0, c: v(1005) ?? 0, f: v(1004) ?? 0 }, g || 100),
  };
}

const FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments';
async function usda(query, key, types) {
  const u = new URL('https://api.nal.usda.gov/fdc/v1/foods/search');
  u.search = new URLSearchParams({ api_key: key || 'DEMO_KEY', query, dataType: types, pageSize: '15' });
  return ((await get(u))?.foods || []);
}

/** Returns {foods, problems}. One source failing never hides the other's results. */
export async function searchOnline(query, key) {
  const off = new URL('https://search.openfoodfacts.org/search');
  off.search = new URLSearchParams({ q: `${query.replace(/[^\p{L}\p{N}\s'-]/gu, ' ')}`, page_size: '20', fields: FIELDS });
  const [a, b] = await Promise.allSettled([usda(query, key, 'Survey (FNDDS),Branded'), get(off)]);
  const problems = [];
  if (a.status === 'rejected') problems.push(a.reason.status === 429 ? 'USDA search limit reached for this hour. A free key in Settings raises it.' : a.reason.status === 403 ? 'USDA did not accept the key in Settings.' : 'USDA did not respond.');
  if (b.status === 'rejected') problems.push('Open Food Facts did not respond.');
  const list = [
    ...(a.value || []).map(fromUsda),
    ...((b.value?.hits) || []).map((h) => fromOff(h, h.code)),
  ].filter(Boolean);
  const seen = new Set();
  const words = query.toLowerCase().split(/\s+/);
  const score = (f) => { const t = `${f.name} ${f.brand}`.toLowerCase(); return words.filter((w) => t.includes(w)).length + (f.serving === '100 g' ? 0 : 0.5); };
  // Best word match first, so a brand name in the search beats generic entries; real serving sizes break ties.
  const foods = list.map((f) => [score(f), f]).sort((x, y) => y[0] - x[0]).map((x) => x[1]).filter((f) => { const k = `${f.name}|${f.brand}|${f.kcal}`.toLowerCase(); return !seen.has(k) && seen.add(k); });
  return { foods, problems };
}

export async function lookupBarcode(code, key) {
  let failed = 0;
  try {
    const d = await get(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
    const f = d?.product && fromOff(d.product, code);
    if (f) return f;
  } catch { failed++; }
  try {
    const hit = (await usda(code, key, 'Branded')).find((f) => sameBarcode(f.gtinUpc, code));
    const f = hit && fromUsda(hit);
    if (f) return { ...f, barcode: code };
  } catch { failed++; }
  if (failed === 2) throw new Error('offline');
  return null;
}
