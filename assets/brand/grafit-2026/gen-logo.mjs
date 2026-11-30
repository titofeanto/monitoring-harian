// Jendela Jasper logo, brand kit grafit 2026 (Monitoring Harian)
import opentype from 'opentype.js';
import { writeFileSync, mkdirSync } from 'node:fs';

const F = 'node_modules/geist/dist/fonts/';
const sans = opentype.loadSync(F + 'geist-sans/Geist-SemiBold.ttf');
const mono = opentype.loadSync(F + 'geist-mono/GeistMono-Medium.ttf');

const C = { amb: '#F5A623', ink: '#18181B', shell: '#0F0F10', light: '#F5F5F7', onDark: '#EDEDED', mute: '#71717A', muteD: '#A1A1AA' };

// ---- mark, grid 120 x 160 ----
// arch window head (half disc) + J (stem + quarter-annulus hook), split by an 8u gap.
// negative: rising notch cut into the stem (growth / roof), echoing Planrr-style single cut.
const G = 8;
const mark = [
  // arch: half disc center (60,56) r50, sits on y=56
  `M10 56 A50 50 0 0 1 110 56 Z`,
  // J: stem x70..110 from y=56+G down to 160, hook quarter annulus center (70,110) r50/r20
  `M70 ${56 + G} H110 V110 A50 50 0 0 1 60 160 L60 160 A50 50 0 0 1 10 110 H40 A30 30 0 0 0 70 140 Z`,
].join(' ');
// window panes cut out of arch: one vertical mullion + small square light
const markD = mark + ' M56 14 H64 V56 H56 Z M70 104 L94 80 V104 Z';
const markSvg = (fill) => `<path d="${markD}" fill="${fill}" fill-rule="evenodd"/>`;

// ---- wordmark ----
function textPath(font, str, size, x, y, track = 0) {
  let cx = x, d = '';
  const glyphs = font.stringToGlyphs(str);
  glyphs.forEach((g, i) => {
    d += g.getPath(cx, y, size).toPathData(2);
    let adv = g.advanceWidth * size / font.unitsPerEm;
    if (i < glyphs.length - 1) adv += font.getKerningValue(g, glyphs[i + 1]) * size / font.unitsPerEm;
    cx += adv + track * size;
  });
  return { d, w: cx - x - track * size };
}

// lockup: mark height 160 -> word cap height matches mark body
const WS = 132; // font size
const word = textPath(sans, 'Jendela Jasper', WS, 0, 0, -0.035);
const capH = sans.tables.os2.sCapHeight * WS / sans.unitsPerEm;
const markScale = (capH * 1.62) / 160;
const markW = 120 * markScale, markH = 160 * markScale;
const gap = 0.36 * markW;
const lockW = markW + gap + word.w;

function lockup(markFill, cut, textFill) {
  const tx = markW + gap, ty = markH - (markH - capH) / 2 - 2; // baseline centered on mark
  const w = textPath(sans, 'Jendela Jasper', WS, tx, ty, -0.035);
  return { svg: `<g transform="scale(${markScale})">${markSvg(markFill)}</g><path d="${w.d}" fill="${textFill}"/>`, w: lockW, h: markH };
}

mkdirSync('out', { recursive: true });
const pad = 24;
const svgWrap = (vb, bg, inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}">${bg ? `<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${bg}"/>` : ''}${inner}</svg>`;
for (const [name, bg, tf] of [['terang', C.light, C.ink], ['gelap', C.shell, C.onDark]]) {
  const L = lockup(C.amb, bg, tf);
  const vb = [-pad, -pad, L.w + pad * 2, L.h + pad * 2];
  writeFileSync(`out/jj-horizontal-${name}.svg`, svgWrap(vb, bg, L.svg));
  writeFileSync(`out/jj-horizontal-${name}-transparan.svg`, svgWrap(vb, null, L.svg));
}
writeFileSync('out/jj-mark-amber.svg', svgWrap([0, 0, 120, 160], null, markSvg(C.amb)));
writeFileSync('out/jj-mark-amber-grafit.svg', svgWrap([-20, -10, 160, 180], C.shell, markSvg(C.amb)));
writeFileSync('out/jj-mark-grafit.svg', svgWrap([0, 0, 120, 160], null, markSvg(C.ink)));

// ---- presentation boards 1840 x 1140 like reference ----
function board(dark) {
  const bg = dark ? C.shell : C.light, tf = dark ? C.onDark : C.ink, cap = dark ? C.muteD : C.mute;
  const W = 1840, H = 1140;
  const L = lockup(C.amb, bg, tf);
  const s = 1180 / L.w; const lx = 150, ly = 520 - L.h * s / 2;
  // construction outline of mark, big, right side
  const cs = 5.7, cx = 900, cy = 80;
  const line = dark ? 'rgba(245,166,35,.45)' : 'rgba(245,166,35,.85)';
  const cons = `<g transform="translate(${cx},${cy}) scale(${cs})" fill="none" stroke="${line}" stroke-width="${1.6 / cs}">
    <path d="${markD}"/>
    <circle cx="60" cy="56" r="50" stroke-dasharray="${2 / cs} ${4 / cs}"/><circle cx="70" cy="110" r="50" stroke-dasharray="${2 / cs} ${4 / cs}"/>
    <line x1="0" y1="56" x2="140" y2="56" stroke-dasharray="${2 / cs} ${4 / cs}"/></g>`;
  const barY = cy + 160 * cs + 8, barX = cx + 10 * cs, barW = 100 * cs;
  const bar = `<rect x="${barX}" y="${barY}" width="${barW * .5}" height="14" fill="${C.amb}"/><rect x="${barX + barW * .5}" y="${barY}" width="${barW * .5}" height="14" fill="${tf}"/>`;
  const c = textPath(mono, '© JENDELA JASPER · MONITORING PENCAPAIAN SALES HARIAN', 20, 150, barY + 13, 0.04);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${cons}
  <g transform="translate(${lx},${ly}) scale(${s})">${L.svg}</g>${bar}<path d="${c.d}" fill="${cap}"/></svg>`;
}
writeFileSync('out/board-light.svg', board(false));
writeFileSync('out/board-dark.svg', board(true));
console.log('ok', lockW.toFixed(0), markH.toFixed(0));
