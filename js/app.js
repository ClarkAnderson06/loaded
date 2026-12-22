import * as L from './logic.js';
import { BUILTIN, PARTS, SIZES } from './foods.js';
import * as Store from './store.js';
import { searchOnline, lookupBarcode } from './sources.js';
import { startScan } from './scanner.js';
const VERSION = 'v3'; // keep in step with sw.js
import { face, stage, countTo, celebrate } from './fun.js';

// ---------- templating: every value is escaped unless it came from html`` ----------
class Raw { constructor(s) { this.s = s; } }
const esc = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(esc).join('')
  : v === null || v === undefined || v === false ? '' : String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));
const html = (s, ...v) => new Raw(s.reduce((a, x, i) => a + esc(v[i - 1]) + x));
const paint = (el, h) => { el.innerHTML = esc(h); };

const $ = (sel, root = document) => root.querySelector(sel);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const n0 = (x) => Math.round(x).toLocaleString('en-US');
const n1 = (x) => String(Math.round(x * 10) / 10);
const n2 = (x) => String(Math.round(x * 100) / 100);
const icon = (d) => new Raw(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
const I = {
  plus: icon('<path d="M12 5v14M5 12h14"/>'), x: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  back: icon('<path d="M15 5l-7 7 7 7"/>'), next: icon('<path d="M9 5l7 7-7 7"/>'),
  gear: icon('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  scan: icon('<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M12 9v6M16 9v6"/>'),
  spot: icon('<path d="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  pot: icon('<path d="M5 10h14v6a3 3 0 01-3 3H8a3 3 0 01-3-3zM2 11h3M19 11h3M9 6V4M15 6V4"/>'),
  log: icon('<path d="M2 12h20M6 7v10M9 5v14M15 5v14M18 7v10"/>'),
  food: icon('<path d="M7 3v7a2 2 0 004 0V3M9 12v9M17 3c-2 1-3 4-3 7h3zM17 10v11"/>'),
  scale: icon('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 10a5 5 0 018 0zM12 10l1.5-2"/>'),
  bolt: icon('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'),
};

// ---------- state ----------
const fresh = new Set(); // entries whose plates haven't been seen sliding on yet
let S, tab = 'today', view = L.dayKey(), todayWas = view;
const persist = () => Store.save(S).catch(() => toast('Could not save. Your iPhone may be out of storage.'));
const commit = () => { persist(); render(); };
const dayEntries = (d) => S.entries.filter((e) => e.date === d);
const trendNow = () => L.weightTrend(S.weights).at(-1)?.trend;
const profileNow = () => ({ ...S.profile, weightLb: trendNow() });
const floorKcal = () => Math.max(1200, L.bmr(profileNow()));
const tier = (k) => (k >= 600 ? ['red', 1] : k >= 400 ? ['blue', 0.88] : k >= 250 ? ['yellow', 0.74] : k >= 120 ? ['green', 0.58] : ['white', 0.42]);
const niceDate = (d) => {
  const diff = L.dayNum(L.dayKey()) - L.dayNum(d);
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : new Date(`${d}T12:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

function toast(msg, undo) {
  const t = $('#toast');
  clearTimeout(toast.timer);
  if (t.matches(':popover-open')) t.hidePopover();
  paint(t, html`<span>${msg}</span>${undo && html`<button data-a="undo">Undo</button>`}`);
  toast.undo = undo;
  t.showPopover?.();
  toast.timer = setTimeout(() => t.matches(':popover-open') && t.hidePopover(), undo ? 6000 : 4000);
}

// ---------- logging ----------
const label = (food, qty, unit) => (unit !== 'serving' ? `${n1(qty)} ${unit}` : qty === 1 ? food.serving : `${n2(qty)} × ${food.serving}`);
const portion = (food, qty, unit) => L.scale(food, L.toServings(qty, unit, food.grams));

function keep(food) {
  // Store a copy of any food the first time it is used, so it shows up in recents.
  let f = S.foods.find((x) => x.id === food.id || (food.src && x.src === food.src));
  if (!f) {
    f = { fav: false, uses: 0, lastUsed: 0, lastQty: 1, lastUnit: 'serving', kind: 'food', ...food, src: food.src || (food.id?.startsWith('b') ? `builtin:${food.name}` : ''), id: uid() };
    S.foods.push(f);
  }
  return f;
}
let linkCode = ''; // store label scanned just now, waiting for a food to belong to
function logFood(food, qty = food.lastQty || 1, unit = food.lastUnit || 'serving') {
  const f = keep(food), before = [f.uses, f.lastUsed, f.lastQty, f.lastUnit];
  if (linkCode) f.storeCode = linkCode;
  linkCode = '';
  f.uses++; f.lastUsed = Date.now(); f.lastQty = qty; f.lastUnit = unit;
  const e = { id: uid(), date: view, name: f.name, detail: label(f, qty, unit) + (f.place ? ` at ${f.place}` : ''), ...portion(f, qty, unit), qty, unit, foodId: f.id, t: Date.now() };
  S.entries.push(e); fresh.add(e.id);
  commit();
  toast(`Added ${f.name}`, () => {
    S.entries = S.entries.filter((x) => x !== e);
    [f.uses, f.lastUsed, f.lastQty, f.lastUnit] = before;
    commit();
  });
}
function removeEntry(e) {
  const at = S.entries.indexOf(e);
  S.entries.splice(at, 1);
  commit();
  toast(`Removed ${e.name}`, () => { S.entries.splice(at, 0, e); commit(); });
}

// ---------- weekly check-in ----------
function estimate() {
  const today = L.dayKey(), totals = {};
  for (const e of S.entries) totals[e.date] = (totals[e.date] || 0) + e.kcal;
  const intake = Object.entries(totals).filter(([d, k]) => L.dayCounts(k, S.target.kcal, S.dayFlags[d])).map(([date, kcal]) => ({ date, kcal }));
  return L.estimateMaintenance({ weights: S.weights, intake, prior: L.formulaMaintenance(profileNow()), today });
}
function checkin() {
  const est = estimate();
  const wait = Math.max(0, 7 - (L.dayNum(L.dayKey()) - L.dayNum(S.lastCheckin)));
  const kcal = L.nextTarget({ maintenance: est.maintenance, rate: S.profile.rate, current: S.target.kcal, floor: floorKcal() });
  return { est, wait, due: est.ready && wait === 0, kcal };
}
function setTarget(kcal) {
  // Protein follows body weight; carbs and fat share what is left.
  S.target = L.buildTargets({ maintenance: kcal, rate: 0, weightLb: trendNow(), proteinPerLb: S.profile.proteinPerLb });
  S.targetLog.push({ date: L.dayKey(), kcal });
  S.lastCheckin = L.dayKey();
}

// ---------- views ----------
function barbell(entries, target) {
  const total = L.sumEntries(entries).kcal, full = Math.max(total, target), W = 340, x0 = 22, len = W - x0 - 4;
  let x = x0;
  const plates = entries.filter((e) => e.kcal > 0).map((e) => {
    const [c, h] = tier(e.kcal), w = (e.kcal / full) * len, r = new Raw(`<g class="${fresh.has(e.id) ? 'slide' : ''}"><rect class="k-${c}" x="${x.toFixed(1)}" y="${(48 - 44 * h).toFixed(1)}" width="${Math.max(2, w - 1.5).toFixed(1)}" height="${(88 * h).toFixed(1)}" rx="4"/>${w > 9 ? `<rect x="${(x + 2.5).toFixed(1)}" y="${(52 - 44 * h).toFixed(1)}" width="2.5" height="${(88 * h - 8).toFixed(1)}" rx="1.25" fill="#fff" opacity=".4"/>` : ''}</g>`);
    x += w;
    return r;
  });
  const mark = x0 + (target / full) * len;
  return html`<svg class="bar" viewBox="0 0 ${W} 96" role="img" aria-label="${n0(total)} of ${n0(target)} calories loaded">
    <rect x="0" y="43" width="${W}" height="10" rx="2" fill="#d3dadb"/><rect x="12" y="30" width="8" height="36" rx="2" fill="#f4f7f6"/>
    ${plates}${total > target && html`<path d="M${mark} 0v96" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/>`}</svg>`;
}
const mark = (k, name, kind) => html`<i class="plate p-${tier(k)[0]}" aria-hidden="true"><span>${face(name, kind)}</span></i>`;

function todayView() {
  const entries = dayEntries(view), t = L.sumEntries(entries), g = S.target, today = L.dayKey(), isToday = view === today;
  const left = { kcal: g.kcal - t.kcal, p: g.p - t.p }, prev = L.addDays(view, -1);
  const over = left.kcal <= 0;
  const had = new Set(entries.map((e) => e.foodId));
  const ideas = isToday ? L.suggest(S.foods.filter((f) => !had.has(f.id)).map((f) => ({ ...f, ...portion(f, f.lastQty, f.lastUnit) })), left) : [];
  const flag = L.dayCounts(t.kcal, g.kcal, S.dayFlags[view]);
  const stale = S.entries.length > 40 && (!S.lastBackup || L.dayNum(today) - L.dayNum(S.lastBackup) > 30);
  const st = stage(t.kcal, g.kcal);
  const macro = (name, k, c) => html`<div><span class="soft">${name}</span><br><b>${n0(t[k])}</b> / ${g[k]} g<div class="meter"><i class="k-${c}" style="width:${Math.min(100, (t[k] / Math.max(1, g[k])) * 100)}%"></i></div></div>`;
  return html`<section class="hero">
  <header class="top"><button class="icon" data-a="day" data-v="-1" aria-label="Previous day">${I.back}</button><h1>${niceDate(view)}</h1>
    ${isToday ? html`<button class="icon" data-a="settings" aria-label="Settings">${I.gear}</button>` : html`<button class="icon" data-a="day" data-v="1" aria-label="Next day">${I.next}</button>`}</header>
    <div class="row between"><div class="num big" id="left">${n0(Math.abs(left.kcal))}</div>${st.done && html`<div class="lights" role="img" aria-label="Three white lights"><i></i><i></i><i></i></div>`}</div>
    <div class="cap">${over ? 'calories past your target' : isToday ? 'calories left to eat' : 'calories short of target'}</div>
    <div class="platform">${barbell(entries, g.kcal)}</div>
    <div class="row between"><b>${isToday || st.done ? st.say : ''}</b><span>${n0(t.kcal)} / ${n0(g.kcal)}</span></div>
  </section>
  <div class="macros">${macro('Protein', 'p', 'red')}${macro('Carbs', 'c', 'yellow')}${macro('Fat', 'f', 'blue')}</div>
  <div class="stack">
    ${isToday && checkin().due && html`<div class="note"><b>Your weekly check-in is ready</b><button class="btn" data-a="tab" data-v="weight">See it</button></div>`}
    ${ideas.length > 0 && html`<section class="stack" style="gap:.5rem"><h2>Fits what’s left</h2><ul class="list">${ideas.map((f) => foodRow(S.foods.find((x) => x.id === f.id)))}</ul></section>`}
    ${entries.length ? html`<section class="stack" style="gap:.5rem"><h2>Eaten</h2><ul class="list">${entries.map((e) => html`<li><button class="item" data-a="entry" data-id="${e.id}">${mark(e.kcal, e.name, S.foods.find((f) => f.id === e.foodId)?.kind)}<span class="t"><span>${e.name}</span><span class="soft">${e.detail}</span></span><span style="text-align:right"><span class="num">${n0(e.kcal)}</span><br><span class="soft">${n0(e.p)} g protein</span></span></button></li>`)}</ul></section>`
      : html`<div class="empty"><p class="huge" aria-hidden="true">🍽️</p><p>Nothing logged ${isToday ? 'yet' : 'this day'}.</p>${dayEntries(prev).length > 0 && html`<button class="btn alt" data-a="copy">Copy ${isToday ? 'yesterday' : 'the day before'}</button>`}</div>`}
    ${!isToday && entries.length > 0 && html`<label class="switch"><input type="checkbox" data-c="flag" ${flag ? new Raw('checked') : ''}><span>I logged everything this day<br><span class="soft">Unchecked days are left out of your calorie adjustments.</span></span></label>`}
    ${isToday && stale && html`<div class="note"><p>Your food log only exists on this phone. Save a backup in case you lose it.</p><button class="btn alt" data-a="backup">Save a backup</button></div>`}
  </div>`;
}

function foodRow(f, { add = 'add', open = 'food' } = {}) {
  const m = f.uses ? portion(f, f.lastQty, f.lastUnit) : f, sub = [f.place || f.brand, f.uses ? label(f, f.lastQty, f.lastUnit) : f.serving].filter(Boolean).join(', ');
  return html`<li><button class="item" data-a="${open}" data-id="${f.id}">${mark(m.kcal, f.name, f.kind)}<span class="t"><span>${f.name}</span><span class="soft">${sub}</span></span><span style="text-align:right"><span class="num">${n0(m.kcal)}</span><br><span class="soft">${n0(m.p)} g protein</span></span></button>
  ${add && html`<button class="one" data-a="${add}" data-id="${f.id}" aria-label="Add ${f.name}">${I.plus}</button>`}</li>`;
}

function foodsView() {
  const by = (k) => S.foods.filter((f) => f.kind === k).sort((a, b) => (b.fav - a.fav) || (b.lastUsed - a.lastUsed));
  const section = (title, list, act, cta, blurb) => html`<section class="stack" style="gap:.5rem"><div class="row between"><h2>${title}</h2><button class="btn alt" style="width:auto" data-a="${act}">${cta}</button></div>
    ${list.length ? html`<ul class="list">${list.map((f) => foodRow(f))}</ul>` : html`<p class="soft">${blurb}</p>`}</section>`;
  return html`<header class="top page"><h1>Foods</h1></header><div class="stack" style="gap:1.75rem">
    ${section('My Spots', by('spot'), 'spot', 'New spot meal', 'For places that don’t post nutrition. Build an estimate once, then log it in one tap.')}
    ${section('Recipes', by('recipe'), 'recipe', 'New recipe', 'Add ingredients once and log a serving whenever you cook it.')}
    ${section('Everything else', by('food'), 'custom', 'New food', 'Foods you log show up here.')}</div>`;
}

function chart(points) {
  const W = 340, H = 180, l = 34, r = 8, tp = 10, b = 22;
  const d0 = L.dayNum(points[0].date), d1 = Math.max(d0 + 7, L.dayNum(points.at(-1).date));
  const vals = points.flatMap((p) => [p.lb, p.trend]);
  let lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
  const X = (d) => l + ((L.dayNum(d) - d0) / (d1 - d0)) * (W - l - r), Y = (v) => tp + ((hi - v) / (hi - lo)) * (H - tp - b);
  const step = Math.max(1, Math.ceil((hi - lo) / 4)), ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const short = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight trend from ${n1(points[0].trend)} to ${n1(points.at(-1).trend)} pounds">
    ${ticks.map((v) => html`<path d="M${l} ${Y(v)}H${W - r}" stroke="var(--line)"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`)}
    ${points.map((p) => html`<circle cx="${X(p.date)}" cy="${Y(p.lb)}" r="2.5" fill="var(--steel)"/>`)}
    <path d="M${points.map((p) => `${X(p.date).toFixed(1)} ${Y(p.trend).toFixed(1)}`).join('L')}" fill="none" stroke="var(--pop)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
    <text x="${l}" y="${H - 4}">${short(points[0].date)}</text>${points.length > 1 && html`<text x="${X(points.at(-1).date)}" y="${H - 4}" text-anchor="end">${short(points.at(-1).date)}</text>`}</svg>`;
}
const rateText = (r) => (Math.abs(r) < 0.05 ? 'Steady' : `${r > 0 ? '+' : '−'}${n2(Math.abs(r))} lb`);
const plural = (k, w) => `${k} more ${w}${k === 1 ? '' : 's'}`;

function checkinCard() {
  const { est, wait, due, kcal } = checkin(), diff = kcal - S.target.kcal;
  if (due) return html`<section class="note"><h2>Weekly check-in</h2>
    <p>You averaged <b>${n0(est.avgIntake)}</b> calories over ${est.days} logged days, and your weight moved <b>${rateText(est.perWeek)}</b> a week. You’re aiming for ${rateText(S.profile.rate)}.</p>
    <p>That puts maintenance near <b>${n0(est.maintenance)}</b>. ${diff ? html`Suggested target: <b>${n0(kcal)}</b> (${diff > 0 ? '+' : '−'}${n0(Math.abs(diff))}).` : 'Your target is already right.'}</p>
    ${est.trust < 0.6 && html`<p class="soft">This is an early read, so it still leans on the standard formula. More weigh-ins will sharpen it.</p>`}
    ${diff ? html`<button class="btn" data-a="accept">Use ${n0(kcal)}</button><button class="btn alt" data-a="decline">Keep ${n0(S.target.kcal)}</button>` : html`<button class="btn" data-a="decline">Done</button>`}</section>`;
  const need = [est.need?.weights && plural(est.need.weights, 'weigh-in'), est.need?.days && plural(est.need.days, 'fully logged day'), !est.need?.weights && est.need?.span && `${plural(est.need.span, 'day')} between weigh-ins`].filter(Boolean);
  return html`<section class="note"><h2>Weekly check-in</h2><p>${need.length ? `Needs ${need.join(' and ')}.` : `Next one in ${wait} day${wait === 1 ? '' : 's'}.`}</p><p class="soft">It compares what you ate with how your weight moved, then adjusts your calories.</p></section>`;
}

function weightView() {
  const pts = L.weightTrend(S.weights), today = L.dayKey(), mine = S.weights.find((w) => w.date === today);
  const recent = S.weights.filter((w) => w.date > L.addDays(today, -L.WINDOW)), s = recent.length >= 4 ? L.weightSlope(recent) : null;
  const goal = S.profile.goalLb;
  return html`<header class="top page"><h1>Weight</h1></header><div class="stack">
    <form class="row" data-f="weigh" style="align-items:end"><label class="f grow">${mine ? 'Today’s weight (saved)' : 'Today’s weight'} in lb<input name="lb" inputmode="decimal" autocomplete="off" value="${mine ? n1(mine.lb) : ''}" placeholder="${n1(pts.at(-1).trend)}"></label><button class="btn" style="width:auto">${mine ? 'Update' : 'Save'}</button></form>
    <section class="note">
      <div class="stats"><div><b>${n1(pts.at(-1).trend)}</b><span class="soft">Trend weight, lb${goal ? ` (goal ${n1(goal)})` : ''}</span></div>
      <div><b>${s ? rateText(s.perDay * 7) : '–'}</b><span class="soft">${s ? `Per week (goal ${rateText(S.profile.rate)})` : 'Weekly change, after 4 weigh-ins'}</span></div></div>
      ${chart(pts.slice(-90))}<p class="soft">Dots are weigh-ins. The line smooths out water and food swings.</p></section>
    ${checkinCard()}
    <details><summary>All weigh-ins</summary><ul class="list">${[...pts].reverse().map((w) => html`<li><span class="item"><span class="t">${niceDate(w.date)}</span><span class="num">${n1(w.lb)}</span></span>${S.weights.length > 1 && html`<button class="one" data-a="delweight" data-id="${w.date}" aria-label="Delete weigh-in from ${niceDate(w.date)}">${I.x}</button>`}</li>`)}</ul></details></div>`;
}

const seg = (name, legend, opts, val) => html`<fieldset><legend>${legend}</legend><div class="seg">${opts.map(([v, l]) => html`<label><input type="radio" name="${name}" value="${v}" ${String(v) === String(val) ? new Raw('checked') : ''}><span>${l}</span></label>`)}</div></fieldset>`;
const RATES = [[0, 'Hold'], [0.25, '¼ lb'], [0.5, '½ lb'], [0.75, '¾ lb'], [1, '1 lb']];
const profileFields = (p, setup) => html`
  ${setup && html`<div class="grid2"><label class="f">Height, feet<input name="ft" inputmode="numeric" required></label><label class="f">Inches<input name="inch" inputmode="numeric" placeholder="0"></label></div>`}
  <div class="grid2">${setup && html`<label class="f">Weight, lb<input name="lb" inputmode="decimal" required></label>`}<label class="f">Age<input name="age" inputmode="numeric" value="${p.age || ''}" required></label>
  <label class="f">Goal weight, lb<input name="goalLb" inputmode="decimal" value="${p.goalLb || ''}" placeholder="Optional"></label></div>
  ${seg('sex', 'Sex, for the calorie formula', [['male', 'Male'], ['female', 'Female'], ['none', 'Skip']], p.sex || 'none')}
  ${seg('activity', 'A normal day, outside the gym', Object.entries(L.ACTIVITY).map(([k, v]) => [k, v.label]), p.activity || 'low')}
  ${seg('rate', 'Weight to gain each week', RATES, p.rate ?? 0.5)}`;

const setupView = () => html`<div class="stack" ><header class="top page"><h1>Let’s load the bar</h1><p>A few numbers set your first target. Your weigh-ins will correct it after a week or so.</p></header>
  <form class="stack" data-f="setup" novalidate>${profileFields({}, true)}<p class="err" role="alert" hidden></p><button class="btn">Get my target</button></form>
  <button class="btn alt" data-a="restore">Restore a backup</button></div>`;

function render() {
  const v = $('#view'), nav = $('#tabs');
  nav.hidden = !S.profile;
  const eaten = S.profile ? L.sumEntries(dayEntries(view)).kcal : 0;
  document.documentElement.dataset.pop = S.profile ? stage(eaten, S.target.kcal).color : 'blue';
  if (!S.profile) return paint(v, setupView());
  paint(v, tab === 'today' ? todayView() : tab === 'foods' ? foodsView() : weightView());
  paint(nav, html`<div>${tab === 'today' && html`<button class="btn" data-a="open-add">Add food</button>`}<div class="links">${[['today', 'Log', I.log], ['foods', 'Foods', I.food], ['weight', 'Weight', I.scale]].map(([k, l, i]) => html`<button data-a="tab" data-v="${k}" ${tab === k ? new Raw('aria-current="page"') : ''}>${i}${l}</button>`)}</div></div>`);
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = getComputedStyle(document.documentElement).getPropertyValue('--pop').trim(); });
  if (tab === 'today' && fresh.size && !sheet.open) {
    const added = L.sumEntries(dayEntries(view).filter((e) => fresh.has(e.id))).kcal, g = S.target.kcal;
    fresh.clear();
    if (added) countTo($('#left'), Math.abs(g - (eaten - added)), Math.abs(g - eaten), n0);
    if (added && view === L.dayKey() && eaten >= g && eaten - added < g) celebrate();
  }
}

// ---------- sheets: a stack shown in one dialog ----------
const sheet = $('#sheet'), stack = [];
const top = () => stack.at(-1);
function drawSheet() {
  paint(sheet, html`<div class="head"><h2 id="sheet-title" tabindex="-1">${top().title}</h2><button class="icon" data-a="close" aria-label="${stack.length > 1 ? 'Back' : 'Close'}">${stack.length > 1 ? I.back : I.x}</button></div><div class="body">${top().draw()}</div>`);
  sheet.scrollTop = 0;
  top().ready?.();
}
function push(s) {
  top()?.leave?.();
  stack.push(s);
  if (!sheet.open) sheet.showModal();
  drawSheet();
  const auto = $('[data-focus]', sheet);
  (auto || $('#sheet-title')).focus();
}
function pop() {
  stack.pop()?.leave?.();
  if (stack.length) { drawSheet(); $('#sheet-title').focus(); } else { linkCode = ''; sheet.close(); }
}
function closeAll() { linkCode = ''; while (stack.length) stack.pop().leave?.(); sheet.close(); }
sheet.addEventListener('close', () => { if (fresh.size) render(); });
sheet.addEventListener('cancel', (e) => { e.preventDefault(); pop(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeAll(); });

const showErr = (root, msg) => { const e = $('.err', root); e.textContent = msg; e.hidden = !msg; if (msg) e.scrollIntoView({ block: 'nearest' }); };

// ---- search and add ----
function matches(q) {
  const hit = (f) => L.textMatches(q, `${f.name} ${f.brand || ''} ${f.place || ''}`), first = q.trim().toLowerCase().split(/\s+/)[0];
  const rank = (f) => (f.name.toLowerCase().startsWith(first) ? 0 : 1);
  const mine = S.foods.filter(hit).sort((a, b) => (b.uses - a.uses) || rank(a) - rank(b));
  const have = new Set(S.foods.map((f) => f.src));
  return [...mine, ...BUILTIN.filter((f) => hit(f) && !have.has(`builtin:${f.name}`)).sort((a, b) => rank(a) - rank(b))].slice(0, 40);
}
let found = []; // online results currently on screen
const findFood = (id) => S.foods.find((f) => f.id === id) || BUILTIN.find((f) => f.id === id) || found.find((f) => f.id === id);

function addSheet(onPick) {
  let q = '', online = null, busy = false, token = 0, store = false;
  const opts = onPick ? { add: 'pick', open: 'pickfood' } : {};
  const results = () => {
    if (!q.trim()) {
      const recent = [...S.foods].filter((f) => f.uses).sort((a, b) => (b.fav - a.fav) || (b.lastUsed - a.lastUsed)).slice(0, 30);
      if (recent.length) return html`<h2>Favorites and recents</h2><ul class="list">${recent.map((f) => foodRow(f, opts))}</ul>`;
      return html`<p class="soft">Search common foods, or look up brands and restaurants online. Foods you log will appear here for one-tap logging.</p>`;
    }
    const local = matches(q);
    return html`${local.length > 0 && html`<ul class="list">${local.map((f) => foodRow(f, opts))}</ul>`}
      ${online ? html`<h2>Online results</h2>${online.problems.map((p) => html`<p class="soft">${p}</p>`)}${online.foods.length ? html`<ul class="list">${online.foods.map((f) => foodRow(f, opts))}</ul><p class="soft">From USDA and Open Food Facts. Check odd numbers against the label.</p>` : html`<p>No online matches. Try fewer words, or add it yourself.</p>`}`
        : html`<button class="btn alt" data-a="online" ${busy ? new Raw('disabled') : ''}>${busy ? 'Searching…' : `Search online for “${q.trim()}”`}</button>`}
      <button class="btn alt" data-a="custom">Enter it myself</button>`;
  };
  const refresh = () => { const r = $('#results', sheet); if (r) paint(r, results()); };
  push({
    title: onPick ? 'Add ingredient' : 'Add food', onPick,
    draw: () => html`${store && html`<div class="note"><p><b>That’s a store-printed label.</b> Its barcode holds the price, not the nutrition. Search for the food, like “ribeye”, and pick a match. Next time, this item’s label will bring it up.</p></div>`}<form data-f="search" role="search"><input type="search" name="q" data-focus data-i="search" aria-label="Search foods" placeholder="Search foods" value="${q}" autocomplete="off" autocorrect="off" enterkeyhint="search"></form>
      <div class="tiles" ${onPick ? new Raw('style="grid-template-columns:1fr 1fr"') : ''}><button class="tile t-blue" data-a="scan">${I.scan}Scan</button>${!onPick && html`<button class="tile t-red" data-a="spot">${I.spot}My Spot</button><button class="tile t-green" data-a="recipe">${I.pot}Recipe</button>`}<button class="tile t-yellow" data-a="quick">${I.bolt}Quick add</button></div>
      <div id="results" class="stack">${results()}</div>`,
    search(v) { q = v; online = null; busy = false; token++; refresh(); },
    storeLabel(code) { linkCode = onPick ? '' : code; store = true; },
    async online() {
      if (!q.trim() || busy) return;
      const mine = ++token;
      busy = true; refresh();
      const r = await searchOnline(q.trim(), S.usdaKey);
      if (mine !== token) return;
      busy = false;
      online = { ...r, foods: r.foods.map((f, i) => ({ ...f, id: `o${mine}-${i}` })) };
      found = online.foods;
      refresh();
    },
  });
}

// ---- amount ----
const sumRow = (m) => html`<div class="sum"><div><b>${n0(m.kcal)}</b><span class="soft">calories</span></div><div><b>${n0(m.p)} g</b><span class="soft">protein</span></div><div><b>${n0(m.c)} g</b><span class="soft">carbs</span></div><div><b>${n0(m.f)} g</b><span class="soft">fat</span></div></div>`;

function foodSheet(food, { entry, onPick } = {}) {
  let qty = entry ? entry.qty : food.lastQty || 1, unit = entry ? entry.unit : food.lastUnit || 'serving';
  const saved = () => S.foods.find((f) => f.id === food.id);
  const m = () => portion(food, qty, unit);
  const update = () => { paint($('#live', sheet), sumRow(m())); };
  push({
    title: food.name,
    draw: () => html`<p class="soft">${[food.place, food.brand, `${food.serving}${food.grams && !/\bg\b/.test(food.serving) ? ` (${Math.round(food.grams)} g)` : ''}`, food.source].filter(Boolean).join(' · ')}</p>
      <div id="live">${sumRow(m())}</div>
      ${food.high > 0 && html`<p class="soft">Estimate. One order is likely ${n0(food.low)} to ${n0(food.high)} calories.</p>`}
      ${food.grams && seg('unit', 'Measure by', [['serving', food.serving.length > 24 ? 'Servings' : food.serving], ['oz', 'Ounces'], ['g', 'Grams']], unit)}
      <div><label class="f" for="qty" style="margin-bottom:.3rem">Amount</label><div class="step"><button data-a="qty" data-v="-1" aria-label="Less">−</button><input id="qty" data-i="qty" inputmode="decimal" autocomplete="off" value="${n2(qty)}"><button data-a="qty" data-v="1" aria-label="More">+</button></div></div>
      <button class="btn" data-a="confirm">${onPick ? 'Add ingredient' : entry ? 'Save changes' : view === L.dayKey() ? 'Add to today' : `Add to ${niceDate(view)}`}</button>
      ${entry && html`<button class="btn danger" data-a="remove">Remove from log</button>`}
      ${!onPick && saved() && html`<div class="grid2"><button class="btn alt" data-a="fav" aria-pressed="${!!saved().fav}">${saved().fav ? 'Unfavorite' : 'Favorite'}</button><button class="btn alt" data-a="edit">Edit food</button></div>`}`,
    qty(v) { qty = Math.max(0, L.num(v)); update(); },
    step(d) { const s = unit === 'g' ? 10 : unit === 'oz' ? 1 : 0.5; qty = Math.max(s, Math.round((qty + d * s) * 100) / 100); $('#qty').value = n2(qty); update(); },
    unit(u) { if (u === unit) return; const k = L.toServings(qty, unit, food.grams), v = L.fromServings(k, u, food.grams); qty = (u === 'g' ? Math.round(v) : u === 'oz' ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100) || 1; unit = u; $('#qty').value = n2(qty); update(); },
    confirm() {
      if (!qty) return toast('Enter an amount above zero');
      if (onPick) { onPick({ name: food.name, detail: label(food, qty, unit), ...m() }); return; }
      if (entry) { Object.assign(entry, m(), { qty, unit, detail: label(food, qty, unit) + (food.place ? ` at ${food.place}` : '') }); closeAll(); commit(); } else { const code = linkCode; closeAll(); linkCode = code; logFood(food, qty, unit); }
    },
    remove() { closeAll(); removeEntry(entry); },
    fav() { const f = saved(); f.fav = !f.fav; food.fav = f.fav; commit(); drawSheet(); },
    edit() { const f = saved(); pop(); (f.kind === 'spot' ? spotSheet : f.kind === 'recipe' ? recipeSheet : customSheet)(f); },
  });
}
function openEntry(e) {
  const f = S.foods.find((x) => x.id === e.foodId);
  // Rebuild per-serving numbers from the log itself, so later food edits don't rewrite history.
  const grams = f?.grams || null, k = grams ? L.toServings(e.qty, e.unit, grams) : e.qty;
  if (f && k > 0) return foodSheet({ ...f, ...L.scale(e, 1 / k) }, { entry: e });
  foodSheet({ id: '', name: e.name, serving: '1 entry', ...L.scale(e, 1 / (e.qty || 1)) }, { entry: Object.assign(e, { unit: 'serving' }) });
}

// ---- type it in ----
const macroInputs = (f = {}) => html`<div class="grid2"><label class="f">Calories<input name="kcal" inputmode="decimal" value="${f.kcal ?? ''}"></label><label class="f">Protein, g<input name="p" inputmode="decimal" value="${f.p ?? ''}"></label><label class="f">Carbs, g<input name="c" inputmode="decimal" value="${f.c ?? ''}"></label><label class="f">Fat, g<input name="f" inputmode="decimal" value="${f.f ?? ''}"></label></div>`;
const readMacros = (v) => {
  const m = { p: Math.max(0, L.num(v.p)), c: Math.max(0, L.num(v.c)), f: Math.max(0, L.num(v.f)) };
  return { kcal: Math.max(0, L.num(v.kcal)) || Math.round(m.p * 4 + m.c * 4 + m.f * 9), ...m };
};
const deleteBtn = html`<button type="button" class="btn danger" data-a="delfood">Delete from my foods</button>`;
function deleter(f) {
  return () => { const at = S.foods.indexOf(f); S.foods.splice(at, 1); closeAll(); commit(); toast(`Deleted ${f.name}`, () => { S.foods.splice(at, 0, f); commit(); }); };
}
/** After saving a new food: log it, or hand it to the recipe being built. */
function finish(food, onPick) {
  if (onPick) return onPick({ name: food.name, detail: food.serving, ...L.scale(food, 1) });
  const code = linkCode;
  closeAll(); linkCode = code; logFood(food, 1, 'serving');
}

function customSheet(f, { barcode = '', name = '', onPick } = {}) {
  push({
    title: f ? 'Edit food' : 'New food', del: f && deleter(f),
    draw: () => html`<form class="stack" data-f="custom" novalidate>${barcode && html`<p>Barcode ${barcode} isn’t in the databases yet. Copy the label once and it’ll scan next time.</p>`}
      <label class="f">Name<input name="name" value="${f?.name ?? name}" autocomplete="off"></label>
      <div class="grid2"><label class="f">Serving<input name="serving" value="${f?.serving ?? ''}" placeholder="1 serving" autocomplete="off"></label><label class="f">Grams per serving<input name="grams" inputmode="decimal" value="${f?.grams ?? ''}" placeholder="Optional"></label></div>
      ${macroInputs(f)}<p class="err" role="alert" hidden></p><button class="btn">${f ? 'Save' : onPick ? 'Save and add' : 'Save and log'}</button>${f && deleteBtn}</form>`,
    submit(v) {
      const m = readMacros(v);
      if (!v.name.trim()) return showErr(sheet, 'Give it a name.');
      if (!m.kcal) return showErr(sheet, 'Enter the calories or the macros.');
      const data = { name: v.name.trim(), serving: v.serving.trim() || '1 serving', grams: L.num(v.grams) > 0 ? L.num(v.grams) : null, ...m };
      if (f) { Object.assign(f, data); if (!f.grams && f.lastUnit !== 'serving') { f.lastUnit = 'serving'; f.lastQty = 1; } closeAll(); commit(); return toast('Saved. Past log entries keep their numbers.'); }
      finish(keep({ ...data, id: 'new', barcode, source: 'Entered by you' }), onPick);
      persist();
    },
  });
}

function quickSheet(onPick) {
  push({
    title: 'Quick add',
    draw: () => html`<form class="stack" data-f="quick" novalidate>${macroInputs()}<label class="f">Name<input name="name" placeholder="Optional" autocomplete="off"></label><p class="err" role="alert" hidden></p><button class="btn">Add</button></form>`,
    ready: () => $('[name=kcal]', sheet).focus(),
    submit(v) {
      const m = readMacros(v), name = v.name.trim() || 'Quick add';
      if (!m.kcal) return showErr(sheet, 'Enter the calories or the macros.');
      if (onPick) return onPick({ name, detail: 'Quick add', ...m });
      const e = { id: uid(), date: view, name, detail: 'Quick add', ...m, qty: 1, unit: 'serving', foodId: null, t: Date.now() };
      S.entries.push(e); fresh.add(e.id); closeAll(); commit();
      toast(`Added ${name}`, () => { S.entries = S.entries.filter((x) => x !== e); commit(); });
    },
  });
}

// ---- My Spots ----
const partByName = (n) => Object.values(PARTS).flatMap((g) => g.items).find((i) => i.name === n);
function spotSheet(f) {
  const d = { place: f?.place || '', name: f?.name || '', parts: (f?.parts || []).filter((p) => partByName(p.name)).map((p) => ({ ...p })) };
  let group = 'protein';
  const total = () => L.estimateMeal(d.parts.map((p) => { const b = partByName(p.name), k = SIZES.find((s) => s.id === p.size)?.k || 1; return { ...L.scale(b, k), unsure: b.unsure }; }));
  const parts = () => html`${d.parts.map((p, i) => html`<div class="part"><div class="row between"><span class="grow"><b>${p.name}</b><br><span class="soft">Regular is ${partByName(p.name).hint}</span></span><button type="button" class="icon" data-a="delpart" data-v="${i}" aria-label="Remove ${p.name}">${I.x}</button></div>
    <div class="seg" role="radiogroup" aria-label="Size of ${p.name}">${SIZES.map((s) => html`<label><input type="radio" name="size${i}" data-c="size" data-v="${i}" value="${s.id}" ${s.id === p.size ? new Raw('checked') : ''}><span>${s.label}</span></label>`)}</div></div>`)}
    ${seg('group', 'Add what’s in it', Object.entries(PARTS).map(([k, g]) => [k, g.label]), group)}
    <div class="pick wrap">${PARTS[group].items.filter((i) => !d.parts.some((p) => p.name === i.name)).map((i) => html`<button type="button" data-a="part" data-v="${i.name}">${i.name}</button>`)}</div>`;
  const sum = () => { const t = total(); return d.parts.length ? html`${sumRow(t)}<p class="soft">Likely ${n0(t.low)} to ${n0(t.high)} calories</p>` : html`<p class="soft">Pick what’s in the meal to get an estimate.</p>`; };
  const refresh = () => { paint($('#parts', sheet), parts()); paint($('#spotsum', sheet), sum()); };
  const places = [...new Set(S.foods.map((x) => x.place).filter(Boolean))];
  push({
    title: f ? 'Edit spot meal' : 'New spot meal', del: f && deleter(f),
    draw: () => html`<form class="stack" data-f="spot" novalidate><div class="grid2"><label class="f">Place<input name="place" list="places" value="${d.place}" autocomplete="off"></label><label class="f">What you get<input name="name" value="${d.name}" autocomplete="off"></label></div><datalist id="places">${places.map((p) => html`<option value="${p}">`)}</datalist>
      <div id="parts" class="stack" style="gap:.75rem">${parts()}</div>${f && deleteBtn}<div class="foot"><div id="spotsum">${sum()}</div><p class="err" role="alert" hidden></p><button class="btn">${f ? 'Save' : 'Save and log'}</button></div></form>`,
    part(name) { d.parts.push({ name, size: 'm' }); if (group === 'protein') group = 'carb'; else if (group === 'carb') group = 'extra'; refresh(); },
    delpart(i) { d.parts.splice(i, 1); refresh(); },
    size(i, v) { d.parts[i].size = v; paint($('#spotsum', sheet), sum()); },
    group(v) { group = v; refresh(); $(`[name=group][value=${v}]`, sheet).focus(); },
    submit(v) {
      if (!v.name.trim()) return showErr(sheet, 'Say what you get, like “lamb plate”.');
      if (!d.parts.length) return showErr(sheet, 'Pick at least one thing that’s in it.');
      const data = { kind: 'spot', place: v.place.trim(), name: v.name.trim(), serving: '1 order', grams: null, ...total(), parts: d.parts, source: 'Your estimate' };
      if (f) { Object.assign(f, data); closeAll(); commit(); return toast('Saved. Past log entries keep their numbers.'); }
      finish(keep({ ...data, id: 'new' }));
    },
  });
}

// ---- recipes ----
function recipeSheet(f) {
  const d = { name: f?.name || '', servings: f?.servings || 1, items: (f?.items || []).map((i) => ({ ...i })) };
  const each = () => L.recipePerServing(d.items, d.servings);
  const sum = () => (d.items.length ? html`${sumRow(each())}<p class="soft">Per serving</p>` : html`<p class="soft">Add ingredients to see the totals.</p>`);
  const grab = () => { const form = $('form[data-f=recipe]', sheet); if (form) { d.name = form.name.value; d.servings = Math.max(0.25, L.num(form.servings.value, 1)); } };
  push({
    title: f ? 'Edit recipe' : 'New recipe', del: f && deleter(f), leave: grab,
    draw: () => html`<form class="stack" data-f="recipe" novalidate><label class="f">Name<input name="name" value="${d.name}" autocomplete="off"></label>
      <label class="f">Servings it makes<input name="servings" data-i="servings" inputmode="decimal" value="${n2(d.servings)}" autocomplete="off"></label>
      ${d.items.length > 0 && html`<ul class="list">${d.items.map((x, i) => html`<li><span class="item">${mark(x.kcal, x.name)}<span class="t"><span>${x.name}</span><span class="soft">${x.detail}</span></span><span class="num">${n0(x.kcal)}</span></span><button type="button" class="one" data-a="delitem" data-v="${i}" aria-label="Remove ${x.name}">${I.x}</button></li>`)}</ul>`}
      <button type="button" class="btn alt" data-a="ingredient">Add ingredient</button>${f && deleteBtn}
      <div class="foot"><div id="recsum">${sum()}</div><p class="err" role="alert" hidden></p><button class="btn">${f ? 'Save' : 'Save and log a serving'}</button></div></form>`,
    servings(v) { d.servings = Math.max(0.25, L.num(v, 1)); paint($('#recsum', sheet), sum()); },
    delitem(i) { grab(); d.items.splice(i, 1); drawSheet(); },
    ingredient() {
      const depth = stack.length;
      addSheet((item) => { d.items.push(item); while (stack.length > depth) stack.pop().leave?.(); drawSheet(); });
    },
    submit(v) {
      grab();
      if (!v.name.trim()) return showErr(sheet, 'Give the recipe a name.');
      if (!d.items.length) return showErr(sheet, 'Add at least one ingredient.');
      const data = { kind: 'recipe', name: v.name.trim(), serving: '1 serving', grams: null, ...each(), items: d.items, servings: d.servings, source: 'Your recipe' };
      if (f) { Object.assign(f, data); closeAll(); commit(); return toast('Saved. Past log entries keep their numbers.'); }
      finish(keep({ ...data, id: 'new' }));
    },
  });
}

// ---- barcode ----
function scanSheet(onPick) {
  let stop = null, gone = false, status = 'Starting camera…', cam = true;
  const say = (m) => { status = m; const el = $('#scanmsg', sheet); if (el) el.textContent = m; };
  const me = {
    title: 'Scan barcode',
    leave() { gone = true; stop?.(); stop = null; },
    draw: () => html`${cam && html`<div class="cam"><video muted playsinline></video></div>`}<p id="scanmsg" role="status">${status}</p>
      <form class="row" data-f="barcode" style="align-items:end" novalidate><label class="f grow">Or type the number<input name="code" inputmode="numeric" autocomplete="off"></label><button class="btn" style="width:auto">Look up</button></form><button class="btn alt" data-a="close">Search by name instead</button>`,
    async ready() {
      gone = false;
      if (!cam) return;
      try {
        const s = await startScan($('video', sheet), (c) => me.lookup(c));
        if (gone) s(); else { stop = s; say('Point the camera at the barcode.'); }
      } catch (e) {
        if (gone) return;
        cam = false;
        status = e.name === 'NotAllowedError' ? 'Camera access is off. Allow it in iPhone Settings, or type the number.' : 'The camera isn’t available here. Type the number under the barcode.';
        drawSheet();
      }
    },
    async lookup(code) {
      const mine = S.foods.find((f) => L.sameBarcode(f.barcode, code) || L.sameBarcode(f.storeCode, code));
      const open = (f) => { stack.pop(); me.leave(); foodSheet(f, { onPick }); };
      if (mine) return open(mine);
      if (L.isStoreCode(code)) { stack.pop(); me.leave(); top().storeLabel(code); drawSheet(); return $('[name=q]', sheet).focus(); }
      say(`Looking up ${code}…`);
      try {
        const f = await lookupBarcode(code, S.usdaKey);
        if (gone) return;
        if (f) { found = [{ ...f, id: `o${uid()}` }]; return open(found[0]); }
        stack.pop(); me.leave();
        customSheet(null, { barcode: code, onPick });
      } catch { if (!gone) { stop?.(); cam = false; status = 'Couldn’t reach the food databases. Check your connection and look it up again.'; drawSheet(); $('[name=code]', sheet).value = code; } }
    },
    submit(v) {
      const code = v.code.replace(/\D/g, '');
      if (!L.validBarcode(code)) return say('That number doesn’t check out. Enter every digit, including the small ones at each end.');
      stop?.(); me.lookup(code);
    },
  };
  push(me);
}

// ---- settings and backups ----
function settingsSheet() {
  const p = S.profile;
  push({
    title: 'Settings',
    draw: () => html`<form class="stack" data-f="settings" novalidate>
      <h2>Daily target</h2><div class="grid2"><label class="f">Calories<input name="kcal" inputmode="numeric" value="${S.target.kcal}"></label><label class="f">Protein, g<input name="p" inputmode="numeric" value="${S.target.p}"></label></div>
      <p class="soft">Carbs and fat fill in the rest. Weekly check-ins suggest changes from here.</p>
      <h2>About you</h2>${profileFields(p, false)}
      <h2>Food search</h2><label class="f">USDA key<input name="usdaKey" value="${S.usdaKey}" placeholder="Optional" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="soft">Without one, USDA allows about 10 searches an hour. Free from <a href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noopener noreferrer">fdc.nal.usda.gov</a>.</p>
      <p class="err" role="alert" hidden></p><button class="btn">Save settings</button></form>
      <h2>Backup</h2><p class="soft">${S.lastBackup ? `Last saved ${niceDate(S.lastBackup)}.` : 'No backup yet.'} Everything is stored on this phone only.</p>
      <div class="grid2"><button class="btn alt" data-a="backup">Save a backup</button><button class="btn alt" data-a="restore">Restore</button></div><p class="soft">Loaded ${VERSION}</p>`,
    submit(v) {
      const age = L.num(v.age), protein = L.num(v.p);
      let kcal = L.num(v.kcal);
      // A new weekly goal moves the target too, unless the calories were typed in by hand.
      if (kcal === S.target.kcal) kcal = Math.max(1000, kcal + Math.round(((L.num(v.rate, p.rate) - p.rate) * L.KCAL_PER_LB) / 7 / 25) * 25);
      const bad = checkProfile({ age }) || (!(kcal >= 1000 && kcal <= 8000) && 'Set calories between 1,000 and 8,000.') || (!(protein >= 20 && protein <= 400) && 'Set protein between 20 and 400 g.');
      if (bad) return showErr(sheet, bad);
      Object.assign(p, readProfile(v), { heightIn: p.heightIn, proteinPerLb: Math.round(protein) === S.target.p ? p.proteinPerLb : protein / trendNow() });
      S.usdaKey = v.usdaKey.trim();
      if (kcal !== S.target.kcal || protein !== S.target.p) {
        if (kcal !== S.target.kcal) S.targetLog.push({ date: L.dayKey(), kcal });
        const f = Math.round((kcal * 0.28) / 9);
        S.target = { kcal, p: protein, f, c: Math.max(0, Math.round((kcal - protein * 4 - f * 9) / 4)) };
      }
      closeAll(); commit(); toast('Settings saved');
    },
  });
}
const readProfile = (v) => ({ age: L.num(v.age), sex: v.sex, activity: v.activity, rate: L.num(v.rate, 0.5), goalLb: L.num(v.goalLb) > 0 ? L.num(v.goalLb) : null });
const checkProfile = ({ age }) => !(age >= 13 && age <= 100) && 'Enter your age in years (13 or older).';

async function backup() {
  const file = new File([Store.makeBackup(S)], `loaded-backup-${L.dayKey()}.json`, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) await navigator.share({ files: [file] });
    else {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
  } catch (e) { return e.name === 'AbortError' ? undefined : toast('The backup didn’t save. Try again.'); }
  S.lastBackup = L.dayKey(); commit(); if (stack.length) drawSheet();
  toast('Backup saved');
}
function restore() {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  i.onchange = async () => {
    try {
      const next = Store.parseBackup(await i.files[0].text());
      if (!next.profile || !next.target?.kcal || !next.weights.length) throw 0;
      next.lastCheckin ||= L.dayKey();
      if (S.profile && !confirm(`Replace everything on this phone with this backup (${next.entries.length} log entries)?`)) return;
      const old = S; S = { ...next, usdaKey: old.usdaKey };
      if (sheet.open) closeAll();
      commit(); toast('Backup restored', old.profile ? () => { S = old; commit(); } : undefined);
    } catch { toast('That file isn’t a Loaded backup'); }
  };
  i.click();
}

// ---------- events ----------
const A = {
  undo: () => { const u = toast.undo; toast.undo = null; $('#toast').hidePopover(); u?.(); if (stack.length) drawSheet(); },
  tab: (d) => { tab = d.v; render(); scrollTo(0, 0); },
  day: (d) => { const v = L.addDays(view, +d.v); if (v <= L.dayKey()) { view = v; render(); } },
  settings: settingsSheet, backup, restore, close: pop,
  'open-add': () => addSheet(),
  add: (d) => { const f = findFood(d.id); if (tab !== 'today') view = L.dayKey(); logFood(f); top()?.search?.($('[name=q]', sheet)?.value || ''); },
  food: (d) => { if (!sheet.open && tab !== 'today') view = L.dayKey(); foodSheet(findFood(d.id)); },
  pick: (d) => { const f = findFood(d.id); top().onPick({ name: f.name, detail: label(f, f.lastQty || 1, f.lastUnit), ...portion(f, f.lastQty || 1, f.lastUnit) }); },
  pickfood: (d) => foodSheet(findFood(d.id), { onPick: top().onPick }),
  entry: (d) => openEntry(S.entries.find((e) => e.id === d.id)),
  copy: () => {
    const made = dayEntries(L.addDays(view, -1)).map((e) => ({ ...e, id: uid(), date: view, t: Date.now() }));
    S.entries.push(...made); made.forEach((e) => fresh.add(e.id)); commit();
    toast(`Copied ${made.length} item${made.length === 1 ? '' : 's'}`, () => { S.entries = S.entries.filter((e) => !made.includes(e)); commit(); });
  },
  scan: () => scanSheet(top()?.onPick), quick: () => quickSheet(top()?.onPick),
  spot: () => { if (!sheet.open) view = L.dayKey(); spotSheet(); }, recipe: () => { if (!sheet.open) view = L.dayKey(); recipeSheet(); },
  custom: () => { if (!sheet.open) view = L.dayKey(); customSheet(null, { name: $('[name=q]', sheet)?.value || '', onPick: top()?.onPick }); },
  online: () => top().online(),
  qty: (d) => top().step(+d.v), confirm: () => top().confirm(), remove: () => top().remove(), fav: () => top().fav(), edit: () => top().edit(),
  part: (d) => top().part(d.v), delpart: (d) => top().delpart(+d.v), delitem: (d) => top().delitem(+d.v), ingredient: () => top().ingredient(),
  delfood: () => top().del(),
  delweight: (d) => { const old = S.weights; S.weights = old.filter((w) => w.date !== d.id); commit(); toast('Weigh-in deleted', () => { S.weights = old; commit(); }); },
  accept: () => { const old = [S.target, S.targetLog.slice(), S.lastCheckin]; setTarget(checkin().kcal); commit(); toast(`Target is now ${n0(S.target.kcal)}`, () => { [S.target, S.targetLog, S.lastCheckin] = old; commit(); }); },
  decline: () => { S.lastCheckin = L.dayKey(); commit(); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset); });
document.addEventListener('input', (e) => {
  const err = e.target.form && $('.err', e.target.form);
  if (err) err.hidden = true;
  const k = e.target.dataset.i;
  if (k === 'search') top().search(e.target.value); else if (k === 'qty') top().qty(e.target.value); else if (k === 'servings') top().servings(e.target.value);
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.c === 'flag') { S.dayFlags[view] = t.checked; persist(); }
  else if (t.dataset.c === 'size') top().size(+t.dataset.v, t.value);
  else if (t.name === 'group') top().group(t.value);
  else if (t.name === 'unit') top().unit(t.value);
});
document.addEventListener('focusin', (e) => { if (e.target.id === 'qty') e.target.select(); });
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f)), kind = f.dataset.f;
  if (kind === 'search') { document.activeElement?.blur(); return top().online(); }
  if (kind === 'weigh') {
    const lb = L.num(v.lb);
    if (!(lb >= 60 && lb <= 700)) return toast('Enter your weight in pounds');
    document.activeElement?.blur();
    S.weights = [...S.weights.filter((w) => w.date !== L.dayKey()), { date: L.dayKey(), lb }];
    commit(); return toast('Weight saved');
  }
  if (kind === 'setup') {
    const heightIn = L.num(v.ft) * 12 + L.num(v.inch), lb = L.num(v.lb);
    const bad = (!(heightIn >= 48 && heightIn <= 90) && 'Enter your height in feet and inches.') || (!(lb >= 60 && lb <= 700) && 'Enter your weight in pounds.') || checkProfile({ age: L.num(v.age) });
    if (bad) return showErr(f, bad);
    const profile = { ...readProfile(v), heightIn, proteinPerLb: 0.9 }, today = L.dayKey();
    S.profile = profile; S.weights = [{ date: today, lb }]; S.lastCheckin = today;
    S.target = L.buildTargets({ maintenance: L.formulaMaintenance({ ...profile, weightLb: lb }), rate: profile.rate, weightLb: lb, floor: floorKcal() });
    S.targetLog = [{ date: today, kcal: S.target.kcal }];
    navigator.storage?.persist?.().catch(() => {});
    commit(); scrollTo(0, 0); return;
  }
  top()?.submit?.(v);
});
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !S) return;
  const now = L.dayKey();
  if (now !== todayWas) { if (view === todayWas) view = now; todayWas = now; }
  if (!sheet.open) { await Store.settled(); S = await Store.load().catch(() => S); render(); }
});

// ---------- start ----------
try { S = await Store.load(); render(); } catch {
  paint($('#view'), html`<div class="stack" style="padding-top:2rem"><h1>Can’t open your log</h1><p>This browser is blocking storage. Turn off private browsing, then open the app again.</p></div>`);
}
// Updates: look for one at launch and every time the app is reopened, then switch to it
// at a moment when nothing is being typed.
let updateReady = false;
function applyUpdate() {
  if (!updateReady || sheet.open || document.activeElement?.matches('input')) return;
  updateReady = false;
  Store.settled().then(() => location.reload());
}
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  const sw = navigator.serviceWorker;
  if (sw.controller) sw.addEventListener('controllerchange', () => { updateReady = true; applyUpdate(); });
  sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      applyUpdate();
      reg.update().catch(() => {});
    });
  }).catch(() => {});
}
