// Draws the app icon and splash picture from the same mark as the website's favicon.
//   node scripts/build-icons.mjs
import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const mark = (stroke = 2.4) => `<path d="M9 15c0-5 7-6.5 9-2.5s-2.5 7-5.5 5-1-5.5 3-5.5" fill="none" stroke="#DCFCE7" stroke-width="${stroke}" stroke-linecap="round"/><path d="M17 22c5 0 7.5-4 6-8" fill="none" stroke="#5EEAD4" stroke-width="${stroke}" stroke-linecap="round"/>`;
const png = (svg, size, file) => writeFileSync(join(out, file), new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());

// Full square icon (iOS rounds the corners itself).
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#14532D"/>${mark()}</svg>`, 1024, 'icon.png');
// Android adaptive icon: the mark sits inside the middle safe zone on a plain background.
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 48 48">${mark()}</svg>`, 1024, 'android-icon-foreground.png');
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#14532D"/></svg>`, 1024, 'android-icon-background.png');
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 48 48"><g fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round"><path d="M9 15c0-5 7-6.5 9-2.5s-2.5 7-5.5 5-1-5.5 3-5.5"/><path d="M17 22c5 0 7.5-4 6-8"/></g></svg>`, 1024, 'android-icon-monochrome.png');
// Splash: the rounded mark on its own.
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#14532D"/>${mark()}</svg>`, 512, 'splash-icon.png');
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#14532D"/>${mark()}</svg>`, 48, 'favicon.png');
console.log('Icons written');
