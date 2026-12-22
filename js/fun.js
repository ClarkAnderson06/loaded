// The playful layer: food faces, day stages and the target-hit celebration.
const FACES = [
  ['🥤', /shake|smoothie|cola|soda|sports drink|gainer/], ['🧇', /waffle/], ['🥞', /pancake/], ['🍕', /pizza/], ['🍔', /burger/], ['🌯', /burrito|wrap/], ['🌮', /taco|quesadilla/],
  ['🌭', /hot dog/], ['🍟', /fries|hash brown/], ['🍣', /sushi/], ['🍜', /ramen|noodle|pad thai|pho|soup/], ['🍝', /pasta|spaghetti|lasagna|mac and|marinara|alfredo/],
  ['🥗', /salad|greens/], ['🥪', /sandwich|pb&j|grilled cheese|\bsub\b/], ['🌶️', /chili|salsa/], ['🍪', /cookie/], ['🍫', /chocolate|brownie|protein bar|granola bar/], ['🍩', /donut/], ['🍨', /ice cream/],
  ['🥜', /peanut|almond|cashew|nut\b|nuts\b|trail mix/], ['🥓', /bacon/], ['🥩', /steak|beef|ribeye|sirloin|lamb|brisket/], ['🍖', /pork|ham\b|sausage|halal/], ['🍗', /chicken|turkey|wings/],
  ['🍤', /shrimp/], ['🐟', /salmon|tuna|tilapia|fish|cod\b/], ['🥚', /egg/], ['🥯', /bagel/], ['🥐', /croissant/], ['🧁', /muffin|cupcake/], ['🍞', /bread|toast|bun\b/], ['🫓', /tortilla|pita|naan/],
  ['🍚', /rice|quinoa/], ['🥣', /oat|cereal|granola|yogurt/], ['🧀', /cheese/], ['🥛', /milk|whey|protein powder/], ['🧈', /butter|oil/], ['🥔', /potato/], ['🫘', /bean|lentil|chickpea|hummus/],
  ['🍌', /banana/], ['🍎', /apple/], ['🍊', /orange/], ['🍓', /strawberr/], ['🫐', /blueberr/], ['🍇', /grape|raisin/], ['🥑', /avocado|guac/], ['🥦', /broccoli|vegetable|green bean/], ['🌽', /corn/],
  ['🍿', /popcorn/], ['🥨', /pretzel|chips|cracker/], ['🍯', /honey|syrup|jam/], ['☕', /coffee|latte|espresso/], ['🍺', /beer/], ['🍷', /wine/], ['🧃', /juice/], ['⚡', /quick add/],
];
export const face = (name, kind) => FACES.find(([, r]) => r.test(name.toLowerCase()))?.[0] || (kind === 'spot' ? '📍' : kind === 'recipe' ? '🍲' : '🍽️');

export function stage(eaten, target) {
  const r = eaten / target;
  if (r >= 1) return { color: 'red', say: 'Good lift! Target hit.', done: true };
  if (r >= 0.85) return { color: 'red', say: 'One more plate.' };
  if (r >= 0.5) return { color: 'blue', say: 'Working weight.' };
  if (r >= 0.25) return { color: 'yellow', say: 'Plates are going on.' };
  return { color: 'green', say: eaten > 0 ? 'Warming up.' : 'Empty bar. Let’s load it.' };
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function countTo(el, from, to, format) {
  if (!el || calm() || from === to) return;
  const t0 = performance.now(), run = (t) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / 600);
    el.textContent = format(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(run);
  };
  el.textContent = format(from);
  requestAnimationFrame(run);
}

export function celebrate() {
  if (calm()) return;
  const box = document.createElement('div');
  box.className = 'rain';
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 28; i++) {
    const p = document.createElement('i');
    p.className = `k-${['red', 'blue', 'yellow', 'green'][i % 4]}`;
    const s = 16 + Math.random() * 26;
    p.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;animation-delay:${Math.random() * 0.7}s;animation-duration:${1.5 + Math.random()}s`;
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3600);
}
