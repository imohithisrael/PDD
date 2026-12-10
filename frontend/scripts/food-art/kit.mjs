// Drawing kit for the food illustrations. Everything is drawn on a 64 x 64 grid in a flat style
// (solid fills, one darker shade for depth, no outlines) so the dishes sit well next to the
// Fluent Emoji pictures used for whole fruit, vegetables and a few packaged foods.

export const W = 64;

// Small seeded random generator, so each food always gets the same picture.
export function seeded(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Lighten (amt > 0) or darken (amt < 0) a hex colour.
export function tone(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = amt >= 0 ? c + (255 - c) * amt : c * (1 + amt);
    return Math.max(0, Math.min(255, Math.round(v)));
  });
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
}

const f = (n) => Math.round(n * 100) / 100;
export const ell = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra}/>`;
export const circ = (cx, cy, r, fill, extra = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}"${extra}/>`;
export const rect = (x, y, w, h, rx, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}" fill="${fill}"${extra}/>`;
export const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra}/>`;
export const stroke = (d, color, width, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

// Points spread inside an ellipse, used for garnish, vegetable bits and seeds.
export function scatter(rand, cx, cy, rx, ry, n, minGap = 0) {
  const pts = [];
  for (let tries = 0; pts.length < n && tries < n * 40; tries++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand());
    const p = [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
    if (pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= minGap)) pts.push(p);
  }
  return pts;
}

// One small piece of garnish or food bit.
export function bit(rand, x, y, spec) {
  const { c, s = 1, shape = 'dot' } = spec;
  switch (shape) {
    case 'cube': return rect(x - 1.6 * s, y - 1.3 * s, 3.2 * s, 2.6 * s, 0.6 * s, c) + rect(x - 1.6 * s, y - 1.3 * s, 3.2 * s, 0.9 * s, 0.5 * s, tone(c, 0.25));
    case 'leaf': { const a = rand() * 180; return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(1.8 * s)}" ry="${f(0.8 * s)}" fill="${c}" transform="rotate(${f(a)} ${f(x)} ${f(y)})"/>`; }
    case 'ball': return circ(x, y, 1.9 * s, c) + circ(x - 0.6 * s, y - 0.7 * s, 0.6 * s, tone(c, 0.35));
    case 'chunk': { const a = rand() * 60 - 30; return `<rect x="${f(x - 2.4 * s)}" y="${f(y - 1.7 * s)}" width="${f(4.8 * s)}" height="${f(3.4 * s)}" rx="${f(1.3 * s)}" fill="${c}" transform="rotate(${f(a)} ${f(x)} ${f(y)})"/>` + circ(x - 0.8 * s, y - 0.6 * s, 0.6 * s, tone(c, 0.25)); }
    case 'swirl': return stroke(`M${f(x - 3 * s)} ${f(y)} q${f(1.5 * s)} ${f(-1.5 * s)} ${f(3 * s)} 0 t${f(3 * s)} 0`, c, 1.1 * s);
    case 'ring': return circ(x, y, 1.4 * s, 'none', ` stroke="${c}" stroke-width="${f(0.8 * s)}"`);
    case 'seed': return ell(x, y, 0.7 * s, 0.45 * s, c);
    case 'stick': { const a = rand() * 180; return `<rect x="${f(x - 2.2 * s)}" y="${f(y - 0.5 * s)}" width="${f(4.4 * s)}" height="${f(1 * s)}" rx="${f(0.5 * s)}" fill="${c}" transform="rotate(${f(a)} ${f(x)} ${f(y)})"/>`; }
    default: return circ(x, y, 0.9 * s, c);
  }
}

export function bits(rand, list, cx, cy, rx, ry) {
  let out = '';
  for (const b of list) {
    for (const [x, y] of scatter(rand, cx, cy, rx, ry, b.n ?? 4, (b.s ?? 1) * 1.6)) out += bit(rand, x, y, b);
  }
  return out;
}

export const VESSEL = {
  steel: '#c5ccd3',
  white: '#eeeeea',
  clay: '#b8633c',
  copper: '#c47a3a',
  blue: '#4f86b0',
  black: '#4a4a4a',
  cream: '#efe3c8',
};

function steam(x = 32, y = 14) {
  return [-7, 0, 7].map((dx) => stroke(`M${x + dx} ${y + 6} c-2 -2 2 -3 0 -5 c-2 -2 2 -3 0 -5`, '#b9c2cc', 1.4, ' opacity="0.8"')).join('');
}

// A bowl seen slightly from above. `fill` is the food colour; `top` can be 'liquid', 'thick' or 'heap'.
export function bowl(rand, o) {
  const s = o.size ?? 1;
  const body = VESSEL[o.vessel ?? 'steel'] ?? o.vessel;
  const cy = o.cy ?? 30;
  const rx = 26 * s, ry = 9 * s, depth = 20 * s;
  let out = '';
  if (o.steam) out += steam(32, cy - 24 * s);
  out += ell(32, cy + depth - 1, 9 * s, 2.6 * s, tone(body, -0.3));
  out += path(`M${32 - rx} ${cy} C${32 - rx} ${cy + depth * 0.75} ${32 - rx * 0.55} ${cy + depth} 32 ${cy + depth} C${32 + rx * 0.55} ${cy + depth} ${32 + rx} ${cy + depth * 0.75} ${32 + rx} ${cy}Z`, body);
  out += path(`M${32 - rx + 2.5} ${cy + 3} C${32 - rx + 3} ${cy + depth * 0.6} ${32 - rx * 0.5} ${cy + depth - 2} ${32 - 6} ${cy + depth - 1.2}`, 'none', ` stroke="${tone(body, 0.35)}" stroke-width="${f(1.6 * s)}" stroke-linecap="round"`);
  out += path(`M${32 + rx} ${cy} C${32 + rx} ${cy + depth * 0.75} ${32 + rx * 0.55} ${cy + depth} 32 ${cy + depth} L32 ${cy + depth - 3} C${32 + rx * 0.5} ${cy + depth - 3} ${32 + rx - 3} ${cy + depth * 0.65} ${32 + rx - 3} ${cy}Z`, tone(body, -0.12));
  out += ell(32, cy, rx, ry, tone(body, 0.25));
  const top = o.top ?? 'liquid';
  if (top === 'heap') {
    out += ell(32, cy + 0.6, rx - 2.5, ry - 1.4, tone(o.fill, -0.25));
    out += path(`M${32 - rx + 3} ${cy + 0.5} C${32 - rx + 6} ${cy - 10 * s} ${32 + rx - 6} ${cy - 10 * s} ${32 + rx - 3} ${cy + 0.5} C${32 + rx - 8} ${cy + 4} ${32 - rx + 8} ${cy + 4} ${32 - rx + 3} ${cy + 0.5}Z`, o.fill);
    out += path(`M${32 - rx + 7} ${cy - 2} C${32 - 8} ${cy - 8 * s} ${32 + 2} ${cy - 8.4 * s} ${32 + 8} ${cy - 6.8 * s}`, 'none', ` stroke="${tone(o.fill, 0.3)}" stroke-width="${f(1.6 * s)}" stroke-linecap="round"`);
    out += bits(rand, o.bits ?? [], 32, cy - 3 * s, rx - 9, 3.6 * s);
  } else {
    out += ell(32, cy + 0.4, rx - 2.4, ry - 1.3, tone(o.fill, -0.22));
    out += ell(32, cy + 1.2, rx - 3.4, ry - 2.1, o.fill);
    if (top === 'thick') out += ell(29, cy + 0.6, rx - 12, ry - 4.2, tone(o.fill, 0.18));
    if (o.swirl) out += stroke(`M${32 - 9} ${cy + 1} c3 -2.6 7 -2.6 9 0 c2 2.4 6 2 8 -0.6`, o.swirl, 1.4);
    out += bits(rand, o.bits ?? [], 32, cy + 1.2, rx - 8, ry - 3.4);
  }
  if (o.spoon) out += spoon(o.spoon === true ? '#9aa4ae' : o.spoon, cy);
  return out;
}

function spoon(c, cy) {
  return `<g transform="rotate(-38 46 ${cy - 4})">${rect(44.6, cy - 20, 2.6, 17, 1.3, c)}${ell(45.9, cy - 2.5, 3.4, 4.4, tone(c, 0.1))}</g>`;
}

// A plate (or banana leaf) seen from the front. Food is drawn on top afterwards, around y = 36..42.
export function plate(o = {}) {
  const style = o.style ?? 'steel';
  const cy = o.cy ?? 45;
  if (style === 'leaf') {
    return path(`M3 ${cy + 2} C8 ${cy - 10} 50 ${cy - 12} 62 ${cy - 4} C58 ${cy + 8} 14 ${cy + 13} 3 ${cy + 2}Z`, '#3f8f3a')
      + path(`M5 ${cy + 1.6} C12 ${cy - 7} 48 ${cy - 9} 59 ${cy - 3.6} C54 ${cy + 6} 16 ${cy + 10} 5 ${cy + 1.6}Z`, '#5cae4d')
      + stroke(`M4 ${cy + 2} C22 ${cy - 1} 42 ${cy - 4} 61 ${cy - 4}`, '#8fd37c', 1.1)
      + [12, 20, 28, 36, 44, 52].map((x) => stroke(`M${x} ${cy + 0.6 - (x - 4) * 0.105} l3 -4.5 M${x} ${cy + 0.6 - (x - 4) * 0.105} l3 4.5`, '#4d9e40', 0.7)).join('');
  }
  const c = style === 'white' ? '#f3f3f0' : style === 'slate' ? '#5a6068' : style === 'wood' ? '#b98a57' : '#c3cad1';
  return ell(32, cy + 1.6, 29, 11, tone(c, -0.22)) + ell(32, cy, 29, 11, c) + ell(32, cy + 0.6, 23, 8, tone(c, style === 'white' ? -0.05 : 0.18))
    + path(`M8 ${cy - 2} C14 ${cy - 8} 26 ${cy - 10} 36 ${cy - 10}`, 'none', ` stroke="${tone(c, 0.4)}" stroke-width="1.2" stroke-linecap="round"`);
}

// Small round katori bowl, placed beside the main food (for sambar, chutney and the like).
export function katori(x, y, fill, vessel = 'steel', s = 0.36) {
  const body = VESSEL[vessel] ?? vessel;
  const rx = 26 * s, ry = 7 * s, depth = 20 * s;
  return path(`M${x - rx} ${y} C${x - rx} ${y + depth * 0.75} ${x - rx * 0.55} ${y + depth} ${x} ${y + depth} C${x + rx * 0.55} ${y + depth} ${x + rx} ${y + depth * 0.75} ${x + rx} ${y}Z`, tone(body, -0.08))
    + ell(x, y, rx, ry, tone(body, 0.25)) + ell(x, y + 0.4, rx - 1.1, ry - 0.8, fill);
}

// Domes (idli, mishti, kozhukattai), placed in a row.
export function domes(rand, o) {
  const n = o.n ?? 3, r = o.r ?? 8.5, y = o.y ?? 41;
  const xs = n === 1 ? [32] : n === 2 ? [23, 41] : n === 3 ? [17, 32, 47] : [14, 26, 38, 50];
  let out = '';
  xs.forEach((x, i) => {
    const yy = y - (i % 2 === 1 && n > 2 ? 2 : 0);
    const h = r * (o.tall ?? 0.7);
    out += ell(x, yy + 1, r, r * 0.32, tone(o.c, -0.28));
    out += path(`M${x - r} ${yy} C${x - r} ${yy - h * 1.3} ${x + r} ${yy - h * 1.3} ${x + r} ${yy} C${x + r * 0.6} ${yy + r * 0.32} ${x - r * 0.6} ${yy + r * 0.32} ${x - r} ${yy}Z`, o.c);
    out += ell(x - r * 0.35, yy - h * 0.6, r * 0.3, h * 0.22, tone(o.c, 0.45));
    if (o.dots) out += bits(rand, o.dots, x, yy - h * 0.45, r * 0.6, h * 0.35);
    if (o.tip) out += path(`M${x - 2} ${yy - h * 0.95} Q${x} ${yy - h * 1.5} ${x + 2} ${yy - h * 0.95}Z`, o.c);
  });
  return out;
}

// Balls (gulab jamun, laddu, bonda, paniyaram, rasgulla). `syrup` draws them in a bowl of syrup.
export function balls(rand, o) {
  const n = o.n ?? 3, r = o.r ?? 7;
  const spots = n === 1 ? [[32, 37]] : n === 2 ? [[25, 38], [39, 38]] : n === 3 ? [[22, 39], [42, 39], [32, 33]] : n === 4 ? [[20, 40], [32, 41], [44, 40], [32, 32]] : [[17, 41], [28, 42], [39, 42], [49, 40], [25, 33], [40, 33]];
  let out = '';
  for (const [x, y] of spots) {
    out += ell(x, y + r * 0.85, r * 0.9, r * 0.28, 'rgba(0,0,0,0.12)');
    out += circ(x, y, r, o.c);
    out += path(`M${x + r * 0.95} ${y + r * 0.2} A${r} ${r} 0 0 1 ${x - r * 0.6} ${y + r * 0.8} A${r * 1.1} ${r * 1.1} 0 0 0 ${x + r * 0.95} ${y + r * 0.2}Z`, tone(o.c, -0.2));
    out += ell(x - r * 0.35, y - r * 0.4, r * 0.3, r * 0.22, tone(o.c, 0.5));
    if (o.dots) out += bits(rand, o.dots, x, y, r * 0.6, r * 0.6);
    if (o.hole) out += ell(x, y - r * 0.1, r * 0.32, r * 0.2, tone(o.c, -0.4));
  }
  return out;
}

// Ring-shaped fried snacks (medu vada) and doughnut-like shapes.
export function rings(rand, o) {
  const n = o.n ?? 2, r = o.r ?? 9;
  const xs = n === 1 ? [32] : n === 2 ? [23, 42] : [16, 32, 48];
  let out = '';
  xs.forEach((x, i) => {
    const y = (o.y ?? 39) - (i === 1 && n === 3 ? 3 : 0);
    out += ell(x, y + 2, r, r * 0.48, tone(o.c, -0.3));
    out += ell(x, y, r, r * 0.48, o.c);
    out += ell(x, y - 0.4, r * 0.34, r * 0.17, tone(o.c, -0.35));
    out += path(`M${x - r * 0.8} ${y - r * 0.15} Q${x - r * 0.3} ${y - r * 0.5} ${x + r * 0.2} ${y - r * 0.44}`, 'none', ` stroke="${tone(o.c, 0.35)}" stroke-width="1.2" stroke-linecap="round"`);
    if (o.dots) out += bits(rand, o.dots, x, y, r * 0.75, r * 0.32);
  });
  return out;
}

// Round flatbreads (chapati, roti, paratha, uttapam), stacked and slightly tilted.
export function flats(rand, o) {
  const n = o.n ?? 2, r = o.r ?? 19, y = o.y ?? 40;
  let out = '';
  for (let i = n - 1; i >= 0; i--) {
    const x = 32 + (i - (n - 1) / 2) * (o.spread ?? 5), yy = y + i * 1.2;
    out += ell(x, yy + 1.4, r, r * 0.36, tone(o.c, -0.3));
    out += ell(x, yy, r, r * 0.36, o.c);
  }
  const top = 32 - ((n - 1) / 2) * (o.spread ?? 5);
  const spots = o.spots ?? tone(o.c, -0.25);
  for (const [x, yy] of scatter(rand, top, y, r * 0.75, r * 0.24, o.spotCount ?? 9, 2.2)) out += ell(x, yy, 1.3 + rand() * 0.8, 0.6 + rand() * 0.3, spots);
  if (o.layers) out += ell(top, y, r * 0.55, r * 0.18, 'none', ` stroke="${tone(o.c, -0.18)}" stroke-width="0.9"`) + ell(top, y, r * 0.28, r * 0.09, 'none', ` stroke="${tone(o.c, -0.18)}" stroke-width="0.9"`);
  if (o.shine) out += ell(top - 4, y - 1, r * 0.4, r * 0.1, tone(o.c, 0.4), ' opacity="0.8"');
  if (o.dots) out += bits(rand, o.dots, top, y, r * 0.7, r * 0.22);
  return out;
}

// Puffed round breads (puri, bhatura, luchi).
export function puffs(rand, o) {
  const n = o.n ?? 3, r = o.r ?? 10;
  const xs = n === 1 ? [32] : n === 2 ? [24, 40] : [18, 32, 46];
  let out = '';
  xs.forEach((x, i) => {
    const y = (o.y ?? 40) - (i === 1 && n === 3 ? 2 : 0);
    out += ell(x, y + 1.5, r, r * 0.4, tone(o.c, -0.3));
    out += path(`M${x - r} ${y} C${x - r} ${y - r * 0.9} ${x + r} ${y - r * 0.9} ${x + r} ${y} C${x + r * 0.7} ${y + r * 0.45} ${x - r * 0.7} ${y + r * 0.45} ${x - r} ${y}Z`, o.c);
    for (const [sx, sy] of scatter(rand, x, y - r * 0.3, r * 0.6, r * 0.25, 4, 2)) out += ell(sx, sy, 1.2, 0.6, tone(o.c, -0.22));
    out += ell(x - r * 0.4, y - r * 0.45, r * 0.3, r * 0.12, tone(o.c, 0.45));
  });
  return out;
}

// A long crisp dosa rolled into a tube, lying across the plate, with an optional filling peeking out.
export function dosaRoll(rand, o) {
  const c = o.c ?? '#d9993a';
  let out = '';
  out += path('M6 42 C10 30 50 24 60 30 L58 36 C46 33 14 40 9 46Z', tone(c, -0.15));
  out += path('M6 42 C10 31 50 25 60 30 C58 33 50 33 40 35 C28 37 14 41 6 42Z', tone(c, 0.2));
  out += ell(8, 44, 4.4, 3, tone(c, -0.35));
  if (o.filling) out += ell(8, 44, 3, 2, o.filling) + circ(7, 44, 0.9, tone(o.filling, -0.3));
  out += ell(59, 33, 2.4, 3.2, tone(c, -0.3));
  for (const [x, y] of scatter(rand, 34, 34, 20, 3, o.spots ?? 10, 2)) out += ell(x, y, 1.4, 0.5, tone(c, -0.32));
  if (o.ghee) out += path('M14 38 C24 34 40 31 52 30', 'none', ` stroke="${tone(c, 0.5)}" stroke-width="1.3" stroke-linecap="round"`);
  return out;
}

// A dosa folded into a half circle or triangle (neer dosa, rava dosa, pesarattu).
export function folded(rand, o) {
  const c = o.c;
  let out = path('M8 44 C12 26 52 22 58 40 C44 46 22 48 8 44Z', tone(c, -0.18));
  out += path('M10 42 C14 28 50 25 55 39 C42 43 24 45 10 42Z', c);
  if (o.lace) for (const [x, y] of scatter(rand, 32, 36, 16, 4, 16, 2)) out += circ(x, y, 0.8 + rand() * 0.6, tone(c, -0.25));
  if (o.dots) out += bits(rand, o.dots, 32, 37, 15, 4);
  out += path('M14 38 C22 31 38 29 48 33', 'none', ` stroke="${tone(c, 0.35)}" stroke-width="1.2" stroke-linecap="round"`);
  return out;
}

// A mound of rice or anything spooned onto a plate (biryani, pongal, upma, poha, halwa).
export function mound(rand, o) {
  const c = o.c, cx = o.x ?? 32, y = o.y ?? 42, w = o.w ?? 19, h = o.h ?? 15;
  let out = path(`M${cx - w} ${y} C${cx - w + 2} ${y - h} ${cx + w - 2} ${y - h} ${cx + w} ${y} C${cx + w * 0.6} ${y + 3.5} ${cx - w * 0.6} ${y + 3.5} ${cx - w} ${y}Z`, c);
  out += path(`M${cx + w} ${y} C${cx + w * 0.6} ${y + 3.5} ${cx - w * 0.6} ${y + 3.5} ${cx - w} ${y} C${cx - w * 0.5} ${y + 1} ${cx + w * 0.5} ${y + 1} ${cx + w * 0.86} ${y - h * 0.35}Z`, tone(c, -0.15));
  if (o.grain) for (const [x, yy] of scatter(rand, cx, y - h * 0.45, w * 0.75, h * 0.4, 26, 1.4)) out += `<ellipse cx="${f(x)}" cy="${f(yy)}" rx="1.1" ry="0.45" fill="${o.grain}" transform="rotate(${f(rand() * 180)} ${f(x)} ${f(yy)})"/>`;
  out += path(`M${cx - w * 0.6} ${y - h * 0.4} C${cx - w * 0.3} ${y - h * 0.85} ${cx} ${y - h * 0.92} ${cx + w * 0.2} ${y - h * 0.9}`, 'none', ` stroke="${tone(c, 0.35)}" stroke-width="1.4" stroke-linecap="round"`);
  if (o.bits) out += bits(rand, o.bits, cx, y - h * 0.45, w * 0.65, h * 0.36);
  return out;
}

// Loose pieces on a plate (chicken 65, fish fry, paneer tikka, cutlets, pakoras).
export function pieces(rand, o) {
  const n = o.n ?? 6, c = o.c;
  let out = '';
  const pts = scatter(rand, 32, 37, 15, 5, n, 5.5).sort((a, b) => a[1] - b[1]);
  for (const [x, y] of pts) {
    const s = o.s ?? 1;
    if (o.shape === 'blob') {
      out += path(`M${x - 5 * s} ${y + 1} c-1 -4 3 -6 5 -5 c3 -2 7 0 6 3 c2 2 0 5 -3 5 c-2 1 -7 1 -8 -3z`, c) + circ(x - 1.5 * s, y - 1.5 * s, 1 * s, tone(c, 0.3)) + circ(x + 2 * s, y + 1 * s, 1.1 * s, tone(c, -0.25));
    } else if (o.shape === 'oval') {
      out += ell(x, y + 1.2, 6 * s, 3 * s, tone(c, -0.3)) + ell(x, y, 6 * s, 3 * s, c) + ell(x - 2, y - 1, 2.4 * s, 0.9 * s, tone(c, 0.35));
    } else if (o.shape === 'cube') {
      out += rect(x - 3.5 * s, y - 3 * s, 7 * s, 6 * s, 1.2, tone(c, -0.18)) + rect(x - 3.5 * s, y - 3 * s, 7 * s, 3 * s, 1.2, c) + (o.char ? rect(x - 2.5, y - 2.4, 2, 1.2, 0.4, o.char) : '');
    } else {
      out += `<g transform="rotate(${f(rand() * 50 - 25)} ${f(x)} ${f(y)})">${rect(x - 4.5 * s, y - 2.8 * s, 9 * s, 5.6 * s, 2.4 * s, tone(c, -0.2))}${rect(x - 4.5 * s, y - 3.2 * s, 9 * s, 4.6 * s, 2.3 * s, c)}${ell(x - 1.5, y - 1.8, 2, 0.8, tone(c, 0.3))}</g>`;
    }
    if (o.dots) out += bits(rand, o.dots, x, y - 1, 3, 1.4);
  }
  if (o.garnish) out += bits(rand, o.garnish, 32, 38, 14, 4.5);
  return out;
}

// Skewered pieces (tikka, seekh kebab).
export function skewer(rand, o) {
  let out = stroke('M6 44 L58 28', '#8b5a2b', 1.4);
  if (o.kebab) {
    out += `<g transform="rotate(-17 32 36)">${rect(12, 32, 40, 8, 4, tone(o.c, -0.2))}${rect(12, 31, 40, 7, 3.5, o.c)}${[18, 26, 34, 42].map((x) => rect(x, 32, 1.4, 5, 0.6, tone(o.c, -0.3))).join('')}</g>`;
  } else {
    [[16, 40], [26, 37], [36, 34], [46, 31]].forEach(([x, y], i) => {
      const c = o.alt && i % 2 ? o.alt : o.c;
      out += rect(x - 4, y - 4, 8, 8, 1.8, tone(c, -0.2)) + rect(x - 4, y - 4.4, 8, 6, 1.8, c) + rect(x - 2.6, y - 3.4, 2.4, 1.2, 0.5, tone(c, -0.45));
    });
  }
  return out;
}

// Triangles (samosa), with a crimped edge.
export function triangles(rand, o) {
  const n = o.n ?? 2, c = o.c;
  const spots = n === 1 ? [[32, 42]] : n === 2 ? [[23, 43], [42, 41]] : [[18, 44], [32, 40], [46, 44]];
  let out = '';
  for (const [x, y] of spots) {
    out += path(`M${x - 10} ${y} L${x} ${y - 17} L${x + 10} ${y} Q${x} ${y + 3} ${x - 10} ${y}Z`, tone(c, -0.2));
    out += path(`M${x - 10} ${y} L${x} ${y - 17} L${x + 3} ${y - 11} L${x - 3} ${y + 1.6} Q${x - 7} ${y + 1} ${x - 10} ${y}Z`, c);
    out += stroke(`M${x} ${y - 17} L${x - 3} ${y + 1.6}`, tone(c, -0.3), 0.8);
    for (const [sx, sy] of scatter(rand, x - 3, y - 5, 3.5, 4, 4, 1.8)) out += circ(sx, sy, 0.6, tone(c, -0.25));
  }
  return out;
}

// Short cylinders (spring rolls, kathi rolls, khandvi, dahi vada rolls).
export function rolls(rand, o) {
  const n = o.n ?? 3, c = o.c, len = o.len ?? 22, r = o.r ?? 3.6;
  let out = '';
  for (let i = 0; i < n; i++) {
    const y = 34 + i * (r * 2 + 0.8) - (n - 1) * r;
    const x = 32 + (i % 2 ? 2 : -2);
    out += `<g transform="rotate(-12 32 ${f(y)})">`;
    out += rect(x - len / 2, y - r, len, r * 2, r, tone(c, -0.15)) + rect(x - len / 2, y - r, len, r * 1.3, r * 0.8, c);
    out += ell(x + len / 2 - 1, y, r * 0.7, r, o.end ?? tone(c, -0.3));
    if (o.end) out += circ(x + len / 2 - 1, y, r * 0.35, tone(o.end, -0.3));
    if (o.wrap) out += rect(x - 2, y - r, 4, r * 2, 0.4, o.wrap);
    out += '</g>';
  }
  if (o.dots) out += bits(rand, o.dots, 32, 34, 12, 6);
  return out;
}

// Spirals (jalebi, murukku, chakli).
export function spirals(rand, o) {
  const n = o.n ?? 3, c = o.c;
  const spots = n === 1 ? [[32, 36]] : n === 2 ? [[24, 38], [41, 36]] : [[19, 40], [45, 40], [32, 33]];
  let out = '';
  for (const [x, y] of spots) {
    let d = `M${x} ${y}`;
    for (let t = 0; t < 14.5; t += 0.5) {
      const r = 0.6 * t;
      d += ` L${f(x + Math.cos(t) * r)} ${f(y + Math.sin(t) * r * 0.55)}`;
    }
    out += stroke(d, tone(c, -0.25), o.w ? o.w + 0.8 : 2.8, ` transform="translate(0 0.8)"`) + stroke(d, c, o.w ?? 2.2);
    if (o.shine) out += stroke(d, tone(c, 0.45), 0.6, ' opacity="0.7"');
  }
  return out;
}

// A loose heap of small things (mixture, chips, popcorn, makhana, sundal, nuts).
export function heap(rand, o) {
  let out = '';
  const pts = scatter(rand, 32, 37, 18, 6.5, o.n ?? 40, o.gap ?? 2.2).sort((a, b) => a[1] - b[1]);
  pts.forEach(([x, y], i) => {
    const c = Array.isArray(o.c) ? o.c[i % o.c.length] : o.c;
    const s = (o.s ?? 1) * (0.8 + rand() * 0.4);
    const yy = y - (6.5 - Math.abs(x - 32) / 3) * 0.9;
    switch (o.shape) {
      case 'disc': out += ell(x, yy, 3 * s, 2 * s, tone(c, -0.15)) + ell(x, yy - 0.3, 2.6 * s, 1.6 * s, c) + circ(x, yy - 0.3, 0.6 * s, tone(c, -0.25)); break;
      case 'chip': out += `<path d="M${f(x - 3 * s)} ${f(yy)} q${f(3 * s)} ${f(-3 * s)} ${f(6 * s)} 0 q${f(-3 * s)} ${f(2 * s)} ${f(-6 * s)} 0z" fill="${c}" transform="rotate(${f(rand() * 60 - 30)} ${f(x)} ${f(yy)})"/>`; break;
      case 'puff': out += circ(x, yy, 1.8 * s, c) + circ(x + 1.1 * s, yy - 0.9 * s, 1.3 * s, tone(c, 0.15)) + circ(x - 0.5, yy - 0.6, 0.5, '#fff'); break;
      case 'stick': out += `<rect x="${f(x - 2.4 * s)}" y="${f(yy - 0.5 * s)}" width="${f(4.8 * s)}" height="${f(1.1 * s)}" rx="0.5" fill="${c}" transform="rotate(${f(rand() * 180)} ${f(x)} ${f(yy)})"/>`; break;
      case 'nut': out += `<ellipse cx="${f(x)}" cy="${f(yy)}" rx="${f(2.2 * s)}" ry="${f(1.4 * s)}" fill="${c}" transform="rotate(${f(rand() * 180)} ${f(x)} ${f(yy)})"/>` + circ(x - 0.6, yy - 0.4, 0.45 * s, tone(c, 0.35)); break;
      case 'cashew': out += `<path d="M${f(x - 2 * s)} ${f(yy)} a${f(2.4 * s)} ${f(2.4 * s)} 0 1 0 ${f(4 * s)} ${f(-1.5 * s)} a${f(1.3 * s)} ${f(1.3 * s)} 0 1 1 ${f(-4 * s)} ${f(1.5 * s)}z" fill="${c}" transform="rotate(${f(rand() * 180)} ${f(x)} ${f(yy)})"/>`; break;
      default: out += circ(x, yy, 1.3 * s, c) + circ(x - 0.4 * s, yy - 0.4 * s, 0.4 * s, tone(c, 0.4));
    }
  });
  return out;
}

// Diamonds and squares (kaju katli, mysore pak, barfi, dhokla, khakhra).
export function tiles(rand, o) {
  const c = o.c, shape = o.shape ?? 'square';
  const spots = [[19, 42], [32, 43], [45, 42], [25, 35], [39, 35]];
  let out = '';
  for (const [x, y] of spots.slice(0, o.n ?? 5)) {
    if (shape === 'diamond') {
      out += path(`M${x} ${y - 6} L${x + 8} ${y} L${x} ${y + 3} L${x - 8} ${y}Z`, tone(c, -0.15)) + path(`M${x} ${y - 6.6} L${x + 8} ${y - 0.6} L${x} ${y + 2.2} L${x - 8} ${y - 0.6}Z`, c);
      if (o.foil) out += path(`M${x} ${y - 5} L${x + 5} ${y - 1.2} L${x} ${y + 0.6} L${x - 5} ${y - 1.2}Z`, o.foil, ' opacity="0.8"');
    } else if (shape === 'disc') {
      out += ell(x, y + 1.2, 5.6, 2.6, tone(c, -0.25)) + ell(x, y, 5.6, 2.6, c) + ell(x - 1, y - 0.7, 2, 0.8, tone(c, 0.35));
      if (o.dot) out += circ(x, y, 1, o.dot);
    } else {
      out += path(`M${x - 6} ${y - 2} L${x} ${y - 5} L${x + 6} ${y - 2} L${x + 6} ${y + 2} L${x} ${y + 5} L${x - 6} ${y + 2}Z`, tone(c, -0.2));
      out += path(`M${x - 6} ${y - 2} L${x} ${y - 5} L${x + 6} ${y - 2} L${x} ${y + 1}Z`, tone(c, 0.15));
      if (o.dots) out += bits(rand, o.dots, x, y - 2, 3.5, 1.4);
      if (o.holes) for (const [hx, hy] of scatter(rand, x, y + 1.5, 4, 2, 4, 1.4)) out += circ(hx, hy, 0.6, tone(c, -0.35));
    }
  }
  return out;
}

// Hollow puri shells for pani puri and dahi puri, with filling on top.
export function shells(rand, o) {
  const spots = [[17, 42], [32, 43], [47, 42], [24, 34], [40, 34]];
  let out = '';
  for (const [x, y] of spots) {
    out += path(`M${x - 6} ${y} C${x - 6} ${y - 7} ${x + 6} ${y - 7} ${x + 6} ${y} C${x + 4} ${y + 3} ${x - 4} ${y + 3} ${x - 6} ${y}Z`, o.c ?? '#e2a650');
    out += ell(x, y - 3.4, 3, 1.3, o.fill ?? '#7a4a2a');
    if (o.top) out += bits(rand, o.top, x, y - 4.2, 2.4, 1);
  }
  return out;
}

// Soft bread rolls (pav, bun) with something in or beside them.
export function buns(rand, o) {
  const n = o.n ?? 2, c = o.c ?? '#e0a35a';
  const xs = n === 1 ? [32] : [22, 42];
  let out = '';
  for (const x of xs) {
    const y = 40;
    out += ell(x, y + 3, 10, 3, tone(c, -0.35));
    if (o.filling) out += ell(x, y + 1, 10.5, 3, o.filling) + (o.filling2 ? ell(x + 1, y + 0.4, 7, 1.6, o.filling2) : '');
    out += path(`M${x - 10} ${y} C${x - 10} ${y - 9} ${x + 10} ${y - 9} ${x + 10} ${y} C${x + 6} ${y + 1.4} ${x - 6} ${y + 1.4} ${x - 10} ${y}Z`, c);
    out += ell(x - 3, y - 5, 3.4, 1.2, tone(c, 0.4));
    if (o.seeds) for (const [sx, sy] of scatter(rand, x, y - 4, 6, 2, 6, 1.4)) out += ell(sx, sy, 0.6, 0.35, '#fff7e0');
  }
  return out;
}

// Pleated dumplings (momos, modak).
export function dumplings(rand, o) {
  const n = o.n ?? 4, c = o.c ?? '#f3efe6';
  const spots = n === 3 ? [[20, 41], [44, 41], [32, 35]] : [[18, 42], [32, 43], [46, 42], [32, 34]];
  let out = '';
  for (const [x, y] of spots.slice(0, n)) {
    out += ell(x, y + 2, 8, 2.4, tone(c, -0.3));
    out += path(`M${x - 8} ${y + 1} C${x - 8} ${y - 6} ${x - 2} ${y - 9} ${x} ${y - 10} C${x + 2} ${y - 9} ${x + 8} ${y - 6} ${x + 8} ${y + 1} C${x + 4} ${y + 3} ${x - 4} ${y + 3} ${x - 8} ${y + 1}Z`, c);
    for (const dx of [-3, 0, 3]) out += stroke(`M${x + dx * 0.6} ${y - 9} Q${x + dx} ${y - 5} ${x + dx * 1.6} ${y - 1}`, tone(c, -0.18), 0.8);
    out += ell(x - 3.5, y - 2, 1.6, 2.4, tone(c, 0.4));
  }
  return out;
}

// Noodles or pasta in a bowl or on a plate.
export function noodles(rand, o) {
  let out = '';
  for (let i = 0; i < (o.n ?? 9); i++) {
    const y = 30 + rand() * 9, x = 13 + rand() * 6;
    out += stroke(`M${f(x)} ${f(y)} c4 -4 7 4 11 0 s7 4 11 0 s6 3 9 1`, i % 2 ? o.c : tone(o.c, -0.15), 1.4);
  }
  if (o.bits) out += bits(rand, o.bits, 32, 34, 13, 4);
  return out;
}

// Glasses for drinks. `level` is how full (0..1). `layers` paints bands (falooda, jigarthanda).
export function glass(rand, o) {
  const x0 = 18, x1 = 46, xb0 = 21, xb1 = 43, top = o.short ? 22 : 12, bot = 56;
  const level = o.level ?? 0.82;
  const ly = bot - (bot - top) * level;
  const lx0 = xb0 + (x0 - xb0) * ((bot - ly) / (bot - top)), lx1 = xb1 + (x1 - xb1) * ((bot - ly) / (bot - top));
  let out = '';
  out += path(`M${x0} ${top} L${x1} ${top} L${xb1} ${bot} Q32 ${bot + 2} ${xb0} ${bot}Z`, '#dbeaf3', ' opacity="0.95"');
  if (o.layers) {
    const n = o.layers.length;
    o.layers.forEach((c, i) => {
      const yTop = ly + ((bot - ly) * i) / n;
      const xt0 = xb0 + (x0 - xb0) * ((bot - yTop) / (bot - top)), xt1 = xb1 + (x1 - xb1) * ((bot - yTop) / (bot - top));
      out += path(`M${f(xt0 + 1)} ${f(yTop)} L${f(xt1 - 1)} ${f(yTop)} L${xb1 - 1} ${bot - 1} Q32 ${bot + 1} ${xb0 + 1} ${bot - 1}Z`, c);
    });
  } else {
    out += path(`M${f(lx0 + 1)} ${f(ly)} L${f(lx1 - 1)} ${f(ly)} L${xb1 - 1} ${bot - 1} Q32 ${bot + 1} ${xb0 + 1} ${bot - 1}Z`, o.c);
    out += path(`M${f(lx1 - 1)} ${f(ly)} L${xb1 - 1} ${bot - 1} Q37 ${bot + 0.6} 35 ${bot - 0.4} L${f(lx1 - 4)} ${f(ly)}Z`, tone(o.c, -0.12));
  }
  out += ell(32, ly, (lx1 - lx0) / 2 - 1, 2.2, o.foam ?? tone(o.layers ? o.layers[0] : o.c, 0.2));
  if (o.ice) for (const [x, y] of [[27, ly + 4], [35, ly + 7], [30, ly + 11]]) out += rect(x - 2.6, y - 2.6, 5.2, 5.2, 1, '#ffffff', ' opacity="0.55"');
  if (o.bubbles) for (const [x, y] of scatter(rand, 32, (ly + bot) / 2, 7, (bot - ly) / 2.6, 10, 2)) out += circ(x, y, 0.6 + rand() * 0.5, '#ffffff', ' opacity="0.75"');
  if (o.seeds) for (const [x, y] of scatter(rand, 32, (ly + bot) / 2 + 3, 7, (bot - ly) / 3, 14, 1.6)) out += circ(x, y, 0.55, o.seeds);
  if (o.cream) out += path(`M${f(lx0 + 2)} ${f(ly)} C${f(lx0)} ${f(ly - 7)} ${f(lx1)} ${f(ly - 7)} ${f(lx1 - 2)} ${f(ly)}Z`, o.cream) + circ(32, ly - 6, 2, o.cherry ?? tone(o.cream, -0.08));
  out += path(`M${x0 + 2.4} ${top + 2} L${xb0 + 2} ${bot - 3}`, 'none', ' stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity="0.8"');
  out += ell(32, top, (x1 - x0) / 2, 2.2, 'none', ' stroke="#c7d9e5" stroke-width="1"');
  if (o.straw) out += path(`M37 ${top - 8} L39 ${top - 8} L36 ${ly + 6} L34 ${ly + 6}Z`, o.straw);
  if (o.slice) out += circ(x1 - 1, top + 1, 5.2, tone(o.slice, -0.15)) + circ(x1 - 1, top + 1, 4.2, o.slice) + [0, 60, 120].map((a) => `<path d="M${x1 - 1} ${top + 1} l${f(Math.cos((a * Math.PI) / 180) * 4)} ${f(Math.sin((a * Math.PI) / 180) * 4)}" stroke="${tone(o.slice, 0.4)}" stroke-width="0.6"/><path d="M${x1 - 1} ${top + 1} l${f(-Math.cos((a * Math.PI) / 180) * 4)} ${f(-Math.sin((a * Math.PI) / 180) * 4)}" stroke="${tone(o.slice, 0.4)}" stroke-width="0.6"/>`).join('');
  if (o.mint) out += ell(25, top - 1, 3, 1.5, '#4caf50', ' transform="rotate(-25 25 11)"') + ell(29, top - 2, 2.6, 1.3, '#66bb6a', ' transform="rotate(20 29 10)"');
  if (o.garnish) out += bits(rand, o.garnish, 32, ly - 0.4, (lx1 - lx0) / 2 - 4, 1.2);
  return out;
}

// Cups: 'mug', 'teacup' (with saucer), 'kulhad' (clay), 'davara' (South Indian steel tumbler and bowl).
export function cup(rand, o) {
  const type = o.type ?? 'teacup';
  let out = '';
  if (o.steam !== false) out += steam(31, 4);
  if (type === 'davara') {
    out += path('M10 46 C10 58 54 58 54 46 L54 44 L10 44Z', tone(VESSEL.steel, -0.12)) + ell(32, 44, 22, 5, tone(VESSEL.steel, 0.2)) + ell(32, 44.4, 19, 3.8, tone(o.c, -0.1));
    out += path('M20 16 L44 16 L41 46 Q32 48 23 46Z', VESSEL.steel) + path('M38 16 L44 16 L41 46 Q38 47 36 46.6Z', tone(VESSEL.steel, -0.15));
    out += ell(32, 16, 12, 3, tone(VESSEL.steel, 0.3)) + ell(32, 16.4, 10.6, 2.3, o.c) + ell(30, 16, 5, 1, o.foam ?? tone(o.c, 0.35));
    out += path('M23 19 L25 43', 'none', ' stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity="0.7"');
    return out;
  }
  if (type === 'kulhad') {
    const c = VESSEL.clay;
    out += path('M17 20 L47 20 L43 52 Q32 55 21 52Z', c) + path('M40 20 L47 20 L43 52 Q40 53.6 37 53.8Z', tone(c, -0.18));
    out += ell(32, 20, 15, 3.6, tone(c, 0.25)) + ell(32, 20.5, 13, 2.7, o.c) + ell(29, 20.3, 5, 0.9, tone(o.c, 0.3));
    out += path('M20 24 L23 49', 'none', ` stroke="${tone(c, 0.3)}" stroke-width="1.4" stroke-linecap="round"`);
    return out;
  }
  const body = o.body ?? (type === 'mug' ? '#4f86b0' : '#f2f2ee');
  if (type === 'teacup') out += ell(32, 52, 24, 6, tone('#e6e6e1', -0.15)) + ell(32, 51, 24, 5.6, '#e9e9e4') + ell(32, 51, 14, 3, tone('#e9e9e4', -0.08));
  if (type === 'glasscup') {
    out += path('M17 22 L47 22 L44 52 Q32 55 20 52Z', '#dbeaf3') + path('M18.4 28 L45.6 28 L44 52 Q32 54 20 52Z', o.c) + ell(32, 28, 13.6, 2.2, o.foam ?? tone(o.c, 0.25));
    out += path('M20 24 L22 49', 'none', ' stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity="0.8"');
    return out;
  }
  const top = type === 'mug' ? 18 : 26, bottom = type === 'mug' ? 54 : 49;
  out += path(`M46 ${top + 6} C56 ${top + 6} 56 ${top + 20} 44 ${top + 19}`, 'none', ` stroke="${tone(body, -0.1)}" stroke-width="3.6"`);
  out += path(`M15 ${top} L49 ${top} C49 ${bottom - 8} 44 ${bottom} 32 ${bottom} C20 ${bottom} 15 ${bottom - 8} 15 ${top}Z`, body);
  out += path(`M40 ${top} L49 ${top} C49 ${bottom - 8} 44 ${bottom} 32 ${bottom} C38 ${bottom - 2} 41 ${bottom - 10} 40 ${top}Z`, tone(body, -0.1));
  out += ell(32, top, 17, 4, tone(body, 0.2)) + ell(32, top + 0.5, 15, 3, o.c);
  if (o.foam) out += ell(32, top + 0.3, 12, 2.2, o.foam) + (o.art ? stroke(`M27 ${top + 0.3} q5 -2.4 10 0`, tone(o.c, -0.1), 0.9) : '');
  if (o.tag) out += stroke(`M42 ${top - 1} L44 ${top + 14}`, '#d8d0c0', 0.6) + rect(42, top + 13, 5, 6, 0.8, o.tag);
  out += path(`M18 ${top + 4} C18 ${bottom - 10} 22 ${bottom - 4} 26 ${bottom - 2}`, 'none', ' stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.55"');
  return out;
}

// Drink can.
export function can(rand, o) {
  const c = o.c;
  let out = rect(19, 12, 26, 44, 4, c) + rect(36, 12, 9, 44, 4, tone(c, -0.18));
  out += ell(32, 12, 13, 3, '#c9cfd5') + ell(32, 12, 10, 2, '#aab3bb') + rect(30, 10.2, 5, 1.6, 0.8, '#8e979f');
  out += ell(32, 56, 13, 2.6, tone(c, -0.3));
  if (o.band) out += rect(19, 28, 26, 10, 0, o.band) + rect(36, 28, 9, 10, 0, tone(o.band, -0.15));
  if (o.wave) out += path('M19 34 C26 28 36 40 45 32 L45 38 C36 46 26 34 19 40Z', o.wave);
  out += rect(22, 16, 2.4, 36, 1.2, '#ffffff', ' opacity="0.35"');
  if (o.bubbles) for (const [x, y] of [[26, 46], [30, 49], [28, 43]]) out += circ(x, y, 0.9, '#fff', ' opacity="0.7"');
  return out;
}

// Bottle (sauces, soft drinks, sports drinks, toddy pots handled elsewhere).
export function bottle(rand, o) {
  const c = o.c;
  let out = rect(27, 6, 10, 5, 1.5, o.cap ?? '#d8d8d8');
  out += path('M27 11 L37 11 L37 18 C44 21 45 24 45 30 L45 54 Q45 57 42 57 L22 57 Q19 57 19 54 L19 30 C19 24 20 21 27 18Z', c);
  out += path('M37 18 C44 21 45 24 45 30 L45 54 Q45 57 42 57 L38 57 L38 30 C38 24 38 21 37 18Z', tone(c, -0.15));
  if (o.label) out += rect(19, 32, 26, 14, 0, o.label) + rect(38, 32, 7, 14, 0, tone(o.label, -0.12));
  if (o.mark) out += circ(30, 39, 3.2, o.mark);
  out += rect(22, 22, 2, 30, 1, '#ffffff', ' opacity="0.35"');
  return out;
}

// Glass jar with a lid (pickles, ghee, podi, mayonnaise, jaggery pieces).
export function jar(rand, o) {
  const c = o.c;
  let out = rect(16, 10, 32, 7, 2.5, o.lid ?? '#c0392b') + rect(36, 10, 12, 7, 2.5, tone(o.lid ?? '#c0392b', -0.18));
  out += rect(14, 16, 36, 42, 7, '#dbeaf3', ' opacity="0.95"');
  out += rect(16, o.full ? 21 : 26, 32, o.full ? 35 : 30, 5.6, c);
  out += rect(36, o.full ? 21 : 26, 12, o.full ? 35 : 30, 5.6, tone(c, -0.12));
  if (o.chunks) for (const [x, y] of scatter(rand, 32, 42, 12, 11, 12, 4)) out += rect(x - 2.2, y - 1.6, 4.4, 3.2, 1, o.chunks, ` transform="rotate(${f(rand() * 90)} ${f(x)} ${f(y)})"`);
  if (o.dots) for (const [x, y] of scatter(rand, 32, 42, 13, 12, 26, 2)) out += circ(x, y, 0.7, o.dots);
  if (o.label) out += rect(14, 34, 36, 12, 0, o.label) + rect(22, 38, 20, 1.6, 0.8, tone(o.label, -0.3));
  out += rect(18, 20, 2.4, 32, 1.2, '#ffffff', ' opacity="0.55"');
  return out;
}

// Packet (chips, biscuits, instant noodles).
export function packet(rand, o) {
  const c = o.c;
  let out = path('M14 10 L50 10 L48 14 L50 18 L50 50 L48 54 L50 58 L14 58 L16 54 L14 50 L14 18 L16 14Z', c);
  out += path('M38 10 L50 10 L48 14 L50 18 L50 50 L48 54 L50 58 L38 58Z', tone(c, -0.15));
  out += ell(32, 36, 11, 9, o.window ?? '#fff3cf');
  if (o.inside) out += o.inside;
  out += rect(18, 16, 28, 4, 2, tone(c, 0.3));
  return out;
}

// Whole fruit seen from the side, with an optional cut half in front (papaya, guava, sapota...).
export function fruit(rand, o) {
  let out = '';
  const rx = o.rx ?? 13, ry = o.ry ?? 14;
  const x = o.half ? 25 : 32, y = 30;
  out += ell(x, y + ry - 1, rx * 0.8, 2.4, 'rgba(0,0,0,0.1)');
  out += ell(x, y, rx, ry, o.skin);
  out += path(`M${x + rx} ${y} A${rx} ${ry} 0 0 1 ${x - rx * 0.4} ${y + ry * 0.92} A${rx * 1.1} ${ry * 1.05} 0 0 0 ${x + rx} ${y}Z`, tone(o.skin, -0.18));
  out += ell(x - rx * 0.4, y - ry * 0.45, rx * 0.22, ry * 0.15, tone(o.skin, 0.4));
  if (o.speckle) for (const [sx, sy] of scatter(rand, x, y, rx * 0.8, ry * 0.8, 18, 2)) out += circ(sx, sy, 0.45, o.speckle);
  if (o.stem !== false) out += stroke(`M${x} ${y - ry} q1 -4 3 -5`, '#6b4a2b', 1.4) + ell(x + 5, y - ry - 4, 4, 1.8, '#4caf50', ` transform="rotate(-25 ${x + 5} ${y - ry - 4})"`);
  if (o.crown) out += path(`M${x - 3} ${y - ry + 1} l-1 -4 l3 2 l1 -4 l2 4 l3 -2 l-1 4z`, o.crown);
  if (o.half) {
    const hx = 42, hy = 42, hr = o.hr ?? 11;
    out += ell(hx, hy + 1, hr, hr * 0.75, tone(o.skin, -0.2)) + ell(hx, hy, hr, hr * 0.75, o.skin) + ell(hx, hy, hr - 1.6, hr * 0.75 - 1.4, o.flesh);
    if (o.core) out += ell(hx, hy, hr * 0.42, hr * 0.3, o.core);
    if (o.seeds) for (const [sx, sy] of scatter(rand, hx, hy, hr * (o.core ? 0.3 : 0.6), hr * (o.core ? 0.22 : 0.45), o.seedN ?? 10, 1.3)) out += ell(sx, sy, 0.8, 0.55, o.seeds);
  }
  return out;
}

// A cluster of small round fruit (jamun, litchi, amla, berries).
export function cluster(rand, o) {
  let out = '';
  const pts = [[20, 42], [32, 44], [44, 42], [26, 34], [38, 34], [32, 25]].slice(0, o.n ?? 6);
  for (const [x, y] of pts) {
    const r = o.r ?? 6.5;
    out += circ(x, y, r, o.c);
    if (o.bumpy) for (const [sx, sy] of scatter(rand, x, y, r * 0.7, r * 0.7, 8, 1.4)) out += circ(sx, sy, 0.7, tone(o.c, -0.2));
    if (o.oval) out += ell(x, y, r * 0.6, r, o.c);
    out += path(`M${x + r} ${y} A${r} ${r} 0 0 1 ${x - r * 0.5} ${y + r * 0.86} A${r * 1.1} ${r * 1.1} 0 0 0 ${x + r} ${y}Z`, tone(o.c, -0.2));
    out += ell(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.2, tone(o.c, 0.45));
    if (o.lines) out += stroke(`M${x} ${y - r} Q${x - r * 0.5} ${y} ${x} ${y + r}`, tone(o.c, -0.12), 0.6) + stroke(`M${x} ${y - r} Q${x + r * 0.5} ${y} ${x} ${y + r}`, tone(o.c, -0.12), 0.6);
  }
  if (o.leaf) out += ell(44, 24, 6, 2.6, '#4caf50', ' transform="rotate(-30 44 24)"');
  return out;
}

// Slice of cake or a wedge (cake slice, pizza is an emoji).
export function cakeSlice(rand, o) {
  const c = o.c ?? '#e9c58f', icing = o.icing ?? '#fdf6ec';
  let out = ell(32, 50, 24, 6, '#e7e7e2');
  out += path('M10 46 L46 52 L54 34 L20 30Z', tone(c, -0.12));
  out += path('M10 46 L10 36 L46 42 L46 52Z', c);
  out += path('M10 36 L20 26 L54 32 L46 42Z', icing);
  out += path('M46 42 L54 32 L54 40 L46 52Z', tone(c, -0.25));
  if (o.layer) out += path('M10 41 L46 47 L46 45 L10 39Z', o.layer);
  if (o.cherry) out += circ(36, 31, 2.6, o.cherry) + circ(35.2, 30.2, 0.8, '#fff', ' opacity="0.7"');
  return out;
}

// Ice cream on a stick (kulfi) or in a cup.
export function kulfi(rand, o) {
  let out = rect(30, 44, 4, 14, 1.6, '#d6b07a');
  out += path('M22 18 C22 10 42 10 42 18 L40 46 Q32 49 24 46Z', o.c);
  out += path('M36 13 C40 14 42 16 42 18 L40 46 Q37 47.6 34 47.8Z', tone(o.c, -0.12));
  for (const [x, y] of scatter(rand, 32, 24, 7, 6, 10, 2)) out += ell(x, y, 1, 0.7, o.nuts ?? '#7cb342');
  return out;
}

// Small clay pot (toddy, mishti doi, kanji).
export function pot(rand, o) {
  const c = VESSEL.clay;
  let out = ell(32, 56, 14, 3, tone(c, -0.35));
  out += path('M18 22 C8 34 12 54 32 56 C52 54 56 34 46 22Z', c) + path('M40 22 C50 34 50 52 32 56 C44 50 46 36 40 22Z', tone(c, -0.15));
  out += ell(32, 22, 14, 4, tone(c, 0.25)) + ell(32, 22.6, 12, 3, o.c);
  out += stroke('M14 36 C24 39 40 39 50 36', tone(c, -0.2), 1.2);
  out += path('M16 30 C14 38 16 46 22 51', 'none', ` stroke="${tone(c, 0.3)}" stroke-width="1.4" stroke-linecap="round"`);
  return out;
}

// Bread slices (bread, toast, sandwich).
export function breadSlices(rand, o) {
  const crust = o.crust ?? '#c98a46', crumb = o.crumb ?? '#f5deb0';
  let out = '';
  for (const [x, y, a] of [[26, 34, -8], [38, 36, 8]]) {
    out += `<g transform="rotate(${a} ${x} ${y})">`;
    out += path(`M${x - 11} ${y + 12} L${x - 11} ${y - 6} C${x - 14} ${y - 8} ${x - 13} ${y - 16} ${x - 6} ${y - 15} C${x - 2} ${y - 19} ${x + 6} ${y - 18} ${x + 8} ${y - 13} C${x + 14} ${y - 12} ${x + 13} ${y - 6} ${x + 11} ${y - 5} L${x + 11} ${y + 12}Z`, crust);
    out += path(`M${x - 9} ${y + 10} L${x - 9} ${y - 6} C${x - 11} ${y - 8} ${x - 10} ${y - 13} ${x - 5} ${y - 13} C${x - 2} ${y - 16} ${x + 5} ${y - 15} ${x + 6} ${y - 11} C${x + 11} ${y - 10} ${x + 10} ${y - 6} ${x + 9} ${y - 5} L${x + 9} ${y + 10}Z`, crumb);
    if (o.spread) out += path(`M${x - 8} ${y + 6} L${x - 8} ${y - 6} C${x - 6} ${y - 11} ${x + 4} ${y - 12} ${x + 8} ${y - 5} L${x + 8} ${y + 6}Z`, o.spread, ' opacity="0.9"');
    out += '</g>';
  }
  return out;
}

// Round biscuits or rusks, fanned out.
export function biscuits(rand, o) {
  const c = o.c;
  let out = '';
  [[20, 42], [32, 40], [44, 42]].forEach(([x, y], i) => {
    if (o.rusk) {
      out += `<g transform="rotate(${-15 + i * 15} ${x} ${y})">${rect(x - 5, y - 12, 10, 22, 3, tone(c, -0.15))}${rect(x - 4, y - 11, 8, 20, 2.6, c)}${scatter(rand, x, y, 2.6, 8, 8, 2).map(([a, b]) => circ(a, b, 0.6, tone(c, -0.3))).join('')}</g>`;
      return;
    }
    out += ell(x, y + 1.4, 9, 9 * 0.55, tone(c, -0.3)) + ell(x, y, 9, 9 * 0.55, c);
    if (o.cream) out += ell(x, y + 0.9, 9, 1.3, o.cream);
    for (const [a, b] of scatter(rand, x, y, 6, 3, 6, 2)) out += circ(a, b, 0.55, tone(c, -0.35));
    if (o.rect) out += rect(x - 6, y - 1.6, 12, 0.7, 0.3, tone(c, -0.2));
  });
  return out;
}

// Wrap or roll cut in half, filling visible (kathi roll, shawarma, frankie).
export function wrap(rand, o) {
  const c = o.c ?? '#e8c48a';
  let out = '';
  for (const [x, y, a] of [[24, 38, -18], [40, 36, 14]]) {
    out += `<g transform="rotate(${a} ${x} ${y})">`;
    out += rect(x - 7, y - 3, 14, 18, 4, tone(c, -0.12)) + rect(x - 7, y - 3, 10, 18, 4, c);
    out += ell(x, y - 3, 7, 3.2, tone(c, 0.15)) + ell(x, y - 3, 5.4, 2.3, o.fill ?? '#c8553d');
    out += bits(rand, o.bits ?? [{ c: '#7cb342', n: 3, shape: 'leaf', s: 0.6 }], x, y - 3.2, 3.6, 1.2);
    out += rect(x - 7, y + 7, 14, 6, 1, o.paper ?? '#f5f1e6') + rect(x - 7, y + 7, 14, 1.4, 0.5, tone(o.paper ?? '#f5f1e6', -0.15));
    out += '</g>';
  }
  return out;
}

// A dosa-style wide pancake with toppings (uttapam, pancakes, adai, thalipeeth).
export function thick(rand, o) {
  const c = o.c, r = o.r ?? 20, y = 40;
  let out = ell(32, y + 2.4, r, r * 0.4, tone(c, -0.35)) + ell(32, y, r, r * 0.4, c) + ell(32, y - 0.4, r - 2, r * 0.4 - 1.6, tone(c, 0.1));
  for (const [x, yy] of scatter(rand, 32, y, r * 0.7, r * 0.25, o.spotCount ?? 8, 2)) out += ell(x, yy, 1.4, 0.6, tone(c, -0.25));
  if (o.dots) out += bits(rand, o.dots, 32, y - 0.4, r * 0.7, r * 0.26);
  if (o.lace) out += ell(32, y, r - 1, r * 0.4 - 1, 'none', ` stroke="${tone(c, -0.3)}" stroke-width="1.4" stroke-dasharray="1 1.6"`);
  return out;
}

// Appam: a bowl-shaped crepe with a soft white centre and lacy golden edge.
export function appam(rand) {
  return ell(32, 42, 24, 9, '#d7a95c') + ell(32, 41, 22, 8, '#ead2a4') + ell(32, 41, 13, 5, '#f7f1e3') + ell(31, 40.4, 6, 2, '#fffdf6')
    + scatter(rand, 32, 41, 19, 6.6, 18, 2).filter(([x, y]) => Math.hypot((x - 32) / 13, (y - 41) / 5) > 1).map(([x, y]) => circ(x, y, 0.7, '#c18e3e')).join('');
}

// Puttu: a cylinder of steamed rice flour layered with coconut.
export function puttu(rand) {
  let out = '';
  [[20, 0], [24, 1], [28, 0], [32, 1], [36, 0], [40, 1]].forEach(([y, alt]) => {
    out += rect(20, y, 24, 4, 1, alt ? '#fbfaf5' : '#ebe1cc');
  });
  out = rect(20, 18, 24, 26, 3, '#ebe1cc') + out;
  out += ell(32, 18, 12, 3, '#f4efe2') + scatter(rand, 32, 18, 9, 2, 8, 1.6).map(([x, y]) => circ(x, y, 0.5, '#d9cfb8')).join('');
  out += ell(32, 44, 12, 3, '#d9ccb1');
  return out;
}

// Idiyappam: nests of thin rice noodles.
export function nests(rand, o) {
  let out = '';
  for (const [x, y] of [[20, 40], [44, 40], [32, 33]]) {
    out += ell(x, y + 2, 10, 4, tone(o.c, -0.2));
    for (let i = 0; i < 9; i++) out += ell(x + (rand() - 0.5) * 3, y - (rand() - 0.2) * 2, 4 + rand() * 6, 2 + rand() * 2.6, 'none', ` stroke="${i % 2 ? o.c : tone(o.c, -0.1)}" stroke-width="0.9"`);
  }
  return out;
}

// Fried fish, flat and spiced.
export function fishFry(rand, o) {
  const c = o.c ?? '#b5541f';
  let out = path('M8 40 C14 30 40 28 50 36 L58 30 L56 40 L58 50 L50 44 C40 52 14 50 8 40Z', tone(c, -0.15));
  out += path('M8 40 C14 31 40 29 50 36 C40 42 20 43 8 40Z', c);
  out += circ(15, 38, 1.4, '#3a2a1e') + stroke('M20 36 q2 4 0 8', tone(c, -0.3), 1);
  for (const [x, y] of scatter(rand, 34, 39, 13, 4, 12, 2)) out += circ(x, y, 0.7, tone(c, -0.35));
  if (o.lemon) out += ell(48, 50, 5, 3, '#f4d03f') + ell(48, 50, 3.6, 2, '#fbe58a');
  return out;
}

// Crab and prawn curries share the bowl; a single grilled fish uses this.
export function grilledFish(rand) {
  let out = path('M8 40 C14 30 40 28 50 36 L58 30 L56 40 L58 50 L50 44 C40 52 14 50 8 40Z', '#d9a25f');
  out += [18, 26, 34, 42].map((x) => stroke(`M${x} 32 l-4 14`, '#8b5a2b', 1.4)).join('');
  out += circ(14, 38, 1.4, '#3a2a1e') + ell(47, 51, 5, 3, '#f4d03f') + ell(47, 51, 3.6, 2, '#fbe58a');
  return out;
}

export function drumsticks(rand, o) {
  const c = o.c;
  let out = '';
  for (const [x, y, a] of [[24, 38, -28], [41, 39, 24]]) {
    out += `<g transform="rotate(${a} ${x} ${y})">`;
    out += rect(x - 1.5, y - 17, 3, 9, 1.4, '#f5ecd8') + circ(x - 1.7, y - 17.5, 2, '#f5ecd8') + circ(x + 1.7, y - 17.5, 2, '#f5ecd8');
    out += path(`M${x - 2.2} ${y - 10} C${x - 9} ${y - 5} ${x - 10} ${y + 7} ${x} ${y + 9} C${x + 10} ${y + 7} ${x + 9} ${y - 5} ${x + 2.2} ${y - 10}Z`, tone(c, -0.15));
    out += path(`M${x - 2.2} ${y - 10} C${x - 8} ${y - 5} ${x - 9} ${y + 6} ${x - 1} ${y + 7.6} C${x + 6} ${y + 5} ${x + 6} ${y - 5} ${x + 2.2} ${y - 10}Z`, c);
    out += ell(x - 3.4, y - 1, 1.5, 3, tone(c, 0.35));
    for (const [sx, sy] of scatter(rand, x, y + 1, 4, 4, 5, 1.6)) out += circ(sx, sy, 0.6, tone(c, -0.35));
    out += '</g>';
  }
  return out;
}

// Burger-style stack (vada pav uses buns, dabeli too).
export function sandwichTriangles(rand, o) {
  let out = '';
  for (const [x, y, a] of [[24, 40, -6], [40, 40, 6]]) {
    out += `<g transform="rotate(${a} ${x} ${y})">`;
    out += path(`M${x - 11} ${y + 8} L${x + 11} ${y + 8} L${x} ${y - 12}Z`, o.crust ?? '#d49a52');
    out += path(`M${x - 9.4} ${y + 6.6} L${x + 9.4} ${y + 6.6} L${x} ${y - 10}Z`, o.crumb ?? '#f2d6a2');
    for (const [i, c] of (o.layers ?? ['#7cb342', '#e8553d']).entries()) out += rect(x - 10 + i, y + 8 + i * 1.6, 20 - i * 2, 1.8, 0.8, c);
    out += '</g>';
  }
  return out;
}
