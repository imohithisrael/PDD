// Builds public/food-art/<food id>.svg for every row of backend/data/foods.csv, plus one picture per
// category for foods that people add themselves. Run with `npm run food-art` after editing the CSV.
//
// Whole fruit, some vegetables and a few packaged or fast foods use Fluent Emoji (flat style,
// Copyright (c) Microsoft Corporation, MIT licence). Everything else is drawn by kit.mjs.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seeded } from './kit.mjs';
import { categoryArt, specs } from './specs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const csvPath = resolve(root, '../backend/data/foods.csv');
const outDir = resolve(root, 'public/food-art');
const require = createRequire(import.meta.url);
const emojiSet = JSON.parse(readFileSync(require.resolve('@iconify-json/fluent-emoji-flat/icons.json'), 'utf8'));

function e(name, x, y, size) {
  const icon = emojiSet.icons[name];
  if (!icon) throw new Error(`No emoji called ${name}`);
  const w = icon.width ?? emojiSet.width ?? 32;
  return `<g transform="translate(${x} ${y}) scale(${size / w})">${icon.body}</g>`;
}

// Same quoting rules as the backend parser: commas inside double quotes, "" for a quote.
function parseLine(line) {
  const out = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const svg = (title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img"><title>${escape(title)}</title>${body}</svg>\n`;

const lines = readFileSync(csvPath, 'utf8').trim().split(/\r?\n/);
const header = parseLine(lines[0]);
const rows = lines.slice(1).map((l) => Object.fromEntries(parseLine(l).map((v, i) => [header[i], v])));

const art = specs(e);
const byCategory = categoryArt(e);
const missing = rows.filter((r) => !art[r.id]).map((r) => r.id);
const unused = Object.keys(art).filter((id) => !rows.some((r) => r.id === id));
if (missing.length) throw new Error(`No picture for: ${missing.join(', ')}`);
if (unused.length) throw new Error(`Pictures for foods that are not in the CSV: ${unused.join(', ')}`);
const cats = [...new Set(rows.map((r) => r.category))];
const noCat = cats.filter((c) => !byCategory[c]);
if (noCat.length) throw new Error(`No category picture for: ${noCat.join(', ')}`);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(resolve(outDir, 'category'), { recursive: true });
let bytes = 0;
for (const row of rows) {
  const text = svg(row.name, art[row.id](seeded(row.id)));
  bytes += text.length;
  writeFileSync(resolve(outDir, `${row.id}.svg`), text);
}
for (const [cat, draw] of Object.entries(byCategory)) writeFileSync(resolve(outDir, 'category', `${cat}.svg`), svg(cat.replace(/-/g, ' '), draw(seeded(cat))));

// The public pages (home, sign-in, sign-up) show about twenty pictures. They are also packed into one
// file with an SVG <view> per food, so those pages load them in a single request: <img src="sprite-public.svg#idli">.
const publicIds = JSON.parse(readFileSync(resolve(root, 'src/data/public-foods.json'), 'utf8'));
const views = [];
const parts = publicIds.map((id, i) => {
  if (!art[id]) throw new Error(`public-foods.json names ${id}, which has no picture`);
  views.push(`<view id="${id}" viewBox="${i * 80} 0 64 64"/>`);
  return `<g transform="translate(${i * 80} 0)">${art[id](seeded(id))}</g>`;
});
writeFileSync(resolve(outDir, 'sprite-public.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${publicIds.length * 80} 64">${views.join('')}${parts.join('')}</svg>\n`);

// A contact sheet for checking the set by eye. Not used by the app.
if (process.argv.includes('--sheet')) {
  const cells = rows.map((r) => `<figure><img src="../../public/food-art/${r.id}.svg" alt=""><figcaption>${escape(r.name)}<br><small>${r.category}</small></figcaption></figure>`).join('');
  const catCells = Object.keys(byCategory).map((c) => `<figure><img src="../../public/food-art/category/${c}.svg" alt=""><figcaption>${c}</figcaption></figure>`).join('');
  writeFileSync(resolve(here, 'sheet.html'), `<!doctype html><meta charset="utf-8"><style>body{font:11px system-ui;margin:12px;display:flex;flex-wrap:wrap;gap:6px}figure{margin:0;width:104px;text-align:center}img{width:96px;height:96px;background:#f4efe6;border-radius:14px}small{color:#888}</style>${cells}<hr style="width:100%">${catCells}`);
}
console.log(`${rows.length} food pictures and ${Object.keys(byCategory).length} category pictures, ${Math.round(bytes / 1024)} KB`);
