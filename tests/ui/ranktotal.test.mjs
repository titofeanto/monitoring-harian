// Uji browser: papan Total di halaman Ranking (plan 023): urutan, nilai kembar, lembar detail, Esc, Per KPI, chip DT, tanpa gulir mendatar.
// Dilewati bila Chrome tidak ada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startServer } from './serve.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const has = fs.existsSync(CHROME);
const PORT = 8803;

async function dom(url, w = 1000) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},900`, '--virtual-time-budget=8000', '--dump-dom', `http://localhost:${PORT}${url}`], { timeout: 60000, maxBuffer: 20e6 });
    return stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const list = html => { const i = html.indexOf('id="rkList"'); const seg = i < 0 ? '' : html.slice(i, html.indexOf('<details', i));
  const out = []; const re = /<div class="rk tap rk-total[^"]*"[^>]*data-sel="D\d+~(\d+)"[\s\S]*?aria-label="Peringkat (\d+)"[\s\S]*?<div class="nm">([^<]+)/g; let m;
  while ((m = re.exec(seg))) out.push([m[3].trim(), +m[2]]); return out; };
const click = (...s) => '&click=' + encodeURIComponent(s.join('|'));

test('Total: urut skor, nilai kembar berbagi nomor, titik KPI, chip DT memakai rankDt', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/ranking.html?fx=dummy-rank&multi=1');
    assert.match(h, /data-grup="total" aria-pressed="true"/);
    const a = list(h);
    assert.equal(a.length, 5);
    assert.deepEqual(a.map(r => r[1]), [1, 1, 3, 4, 5]);                      // dua DSR kembar sama-sama peringkat 1
    assert.deepEqual(a.slice(2).map(r => r[0]), ['Salesman Timika 2', 'Salesman Timika 3', 'Salesman Sorong 2']);
    assert.equal((h.match(/class="kdots"/g) || []).length >= 5, true);
    assert.match(h, /Belum diperingkat \(kurang dari 8 toko\)/);              // DSR 203 di lipatan
    const one = list(await dom('/ranking.html?fx=dummy-rank&multi=1' + click('[data-dt="D02"]')));
    assert.deepEqual(one.map(r => r[1]), [1, 2]);                              // rankDt: Sorong 1 lalu Sorong 2
    assert.deepEqual(one.map(r => r[0]), ['Salesman Sorong 1', 'Salesman Sorong 2']);
  } finally { srv.close(); }
});

test('Ketuk baris membuka lembar dengan sembilan KPI; Esc menutup; Non Jasper punya pilihan BU', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const open = await dom('/ranking.html?fx=dummy-rank&multi=1' + click('[data-sel$="~102"]'), 800);
    assert.match(open, /<aside class="sheet card open" id="rkSheet" role="dialog" aria-labelledby="shT"/);
    assert.match(open, /<h2 id="shT">Salesman Timika 2/);
    for (const n of ['SSV', 'Pasti Untung Pasti Laku', 'SKU Fokus', 'Red to Green', 'Kehadiran', 'Perfect Store', 'Banded', 'Weekly FOP', 'Assortment']) assert.ok(open.includes('<b>' + n), n);
    assert.equal((open.match(/class="rd-k kpi-row/g) || []).length, 9);
    assert.match(open, /#3 dari 5/);
    assert.match(open, /Selisih ke peringkat di atas<\/small><b>\+7,3 poin/);
    assert.match(open, /toko tanpa baseline/);
    assert.match(open, /Poin paling menentukan/);
    const closed = await dom('/ranking.html?fx=dummy-rank&multi=1' + click('[data-sel$="~102"]', 'key:Escape'), 800);
    assert.match(closed, /<aside class="sheet card" id="rkSheet"/);            // tanpa kelas open
    const kpi = await dom('/ranking.html?fx=dummy-rank&multi=1' + click('[data-grup="non"]', '[data-kpi="fop"]'), 800);
    assert.match(kpi, /data-kpi="fop" aria-pressed="true"/);
    assert.match(kpi, /id="rkBu"/);
  } finally { srv.close(); }
});

test('DSR belum diperingkat: lembar tetap bisa dibuka', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/ranking.html?fx=dummy-rank&multi=1' + click('.rkx-l details.box>summary', '[data-sel$="~203"]'), 800);
    assert.match(h, /<h2 id="shT">Salesman Sorong 3/);
    assert.match(h, /belum diperingkat/);
  } finally { srv.close(); }
});

test('tanpa gulir mendatar di 390, 768, 1280', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const u = '/ranking.html?fx=dummy-rank&multi=1&probe=1' + click('[data-sel$="~101"]');
    const sw = html => /data-sw="(\d+)\/(\d+)"/.exec(html).slice(1).map(Number);
    const f = sw(await dom('/__frame?w=390&h=1600&u=' + encodeURIComponent(u), 500)); assert.ok(f[0] <= f[1], '390: ' + f);
    for (const w of [768, 1280]) { const r = sw(await dom(u, w)); assert.ok(r[0] <= r[1], w + ': ' + r); }
  } finally { srv.close(); }
});

test('Jasper: papan SSV dari data Red to Green, Kehadiran dari view=hadir; laptop: pindah salesman di jendela kiri', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const U = '/ranking.html?fx=dummy-rank&multi=1';
    const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/dummy-rank.json', import.meta.url), 'utf8'));
    const urut = fx.total.rows.concat(fx.total.belumCukup).filter(r => r.kpi.r2g.komponen && r.kpi.r2g.komponen.ss.pct != null).sort((a, b) => b.kpi.r2g.komponen.ss.pct - a.kpi.r2g.komponen.ss.pct).map(r => r.nama);
    const j = await dom(U + click('[data-grup="jasper"]'), 1280), a = list(j);
    assert.deepEqual(a.map(r => r[0]), urut); assert.deepEqual(a.map(r => r[1]), urut.map((x, i) => i + 1));
    assert.equal((j.match(/ juara/g) || []).length, 2);                          // peringkat 1 dan 2 ditonjolkan
    assert.match(j, new RegExp('<h2 id="shT">' + urut[0]));                      // jendela kiri mengikuti peringkat teratas
    assert.match(j, /data-rd="ss"[^>]* open/); assert.match(j, /href="great-sales\.html#fop"/);
    assert.ok(!/id="__errs"|NaN|undefined/.test(j.slice(j.indexOf('id="rkCard"'), j.indexOf('id="toast"'))));
    const n = await dom(U + click('[data-grup="jasper"]', '[data-geser="1"]'), 1280); assert.match(n, new RegExp('<h2 id="shT">' + urut[1]));
    const h = await dom(U + click('[data-grup="jasper"]', '[data-kpi="hadir"]'), 1280); assert.match(h, /Ranking Kehadiran/); assert.ok(list(h).length >= 3); assert.match(h, /dari 14 hari kerja/);
    const bu = await dom(U + '&set=' + encodeURIComponent('rkBu=FOODS') + click('[data-grup="non"]', '[data-kpi="fop"]'), 1280); assert.match(bu, /\d+\/\d+ toko · SPM \d+\/\d+/);
  } finally { srv.close(); }
});

test('akun DT: kehadiran dan tautan halaman hanya untuk salesman DT sendiri; Ranking menitipkan salesman ke Jasper Saya', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  const f = new URL('./fixtures/zz-rank-dt.json', import.meta.url);
  try {
    const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/dummy-rank.json', import.meta.url), 'utf8')); fx.peran = 'dt'; fx.me = { dt_kode: 'D01' }; fs.writeFileSync(f, JSON.stringify(fx));
    const u = '/ranking.html?fx=zz-rank-dt', det = h => h.slice(h.indexOf('id="rkSheet"'), h.indexOf('sheet-scrim'));
    assert.match(det(await dom(u + click('[data-sel$="~102"]'), 1280)), /Buka Weekly FOP/);
    assert.ok(!/Buka |Jasper Saya/.test(det(await dom(u + click('[data-sel$="~201"]'), 1280))));
  } finally { fs.rmSync(f, { force: true }); srv.close(); }
});

test('skor total kosong: mulai dari Jasper; kode tanpa KPI tidak tampil', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  const f = new URL('./fixtures/zz-rank-kosong.json', import.meta.url);
  try {
    const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/dummy-rank.json', import.meta.url), 'utf8'));
    const kosong = { tanpaData: true, pct: null, skor: 0, bobot: 10, n: 0 };
    fx.total.belumCukup = fx.total.rows.map(r => Object.assign(r, { rank: null, skor: null, n: 0, kpi: Object.assign({}, r.kpi, { ps: kosong, fop: kosong, asrt: kosong, banded: kosong }) })).concat([{ kode: '0', nama: 'KODEASING', dt_kode: 'D01', dt_nama: 'Dummy Timika', n: 0, rank: null, skor: null, kpi: { ps: kosong, fop: kosong, asrt: kosong, banded: kosong, r2g: kosong } }]);
    fx.total.rows = []; fs.writeFileSync(f, JSON.stringify(fx));
    const h = await dom('/ranking.html?fx=zz-rank-kosong&multi=hadir', 1280);
    assert.match(h, /data-grup="jasper" aria-pressed="true"/); assert.equal(list(h).length, 5); assert.ok(!/KODEASING/.test(h)); assert.ok(!/NaN|undefined/.test(h.slice(h.indexOf('id="rkCard"'), h.indexOf('id="toast"'))));
  } finally { fs.rmSync(f, { force: true }); srv.close(); }
});

test('Pemilih toko pilihan HO atau semua outlet muncul untuk peran non-salesman dan tersimpan', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/ranking.html?fx=dummy-rank&multi=1');
    assert.match(h, /id="rkToko"/);
    assert.match(h, /data-toko="pilihan" aria-pressed="true">Toko pilihan HO/);
    assert.match(h, /data-toko="semua" aria-pressed="false">Semua outlet/);
    const h2 = await dom('/ranking.html?fx=dummy-rank&multi=1' + click('[data-toko="semua"]'));
    assert.match(h2, /data-toko="semua" aria-pressed="true">Semua outlet/);
  } finally { srv.close(); }
});

test('Panel banding dengan HO muncul untuk Pusat dan minta pilih satu DT', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/ranking.html?fx=dummy-rank&multi=1');
    assert.match(h, /id="rkBandBox"/); assert.match(h, /Pilih satu DT di atas untuk membandingkan dengan data HO/);
  } finally { srv.close(); }
});
