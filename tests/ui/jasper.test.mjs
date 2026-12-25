// Tab Jasper Saya: komponen Jasper, KPI Great Sales dan komponen yang dibantunya, data yang belum ada tidak ditaksir, pindah salesman, 360/390/820/1280 tanpa gulir mendatar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from './serve.mjs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', skip = !fs.existsSync(CHROME);
const PORT = 8931;
async function dom(url, w = 1200) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'jas-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},900`, '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:' + PORT + url], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const panel = h => { const i = h.indexOf('id="p-jas"'); return h.slice(i, h.indexOf('<!-- SIMULATOR -->', i)); };
const U = '/index.html?fx=dummy-mh&multi=1&jasNow=1';
test('isi: urutan Jasper, KPI Great Sales dari Ranking, kehadiran, data belum ada ditulis', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const all = await dom(U + '#jas'), h = panel(all);
    assert.ok(!/id="__errs"/.test(all));
    assert.match(h, /Proyeksi akhir bulan<b>Rp/);
    assert.match(h, /Prioritas hari ini/);
    assert.doesNotMatch(h, /Pantauan tim/); assert.doesNotMatch(h, /Tren omzet/); assert.match(h, /Toko prioritas/); assert.match(h, /data-ke="manual"/);
    assert.match(h, /class="js-risk">(Aman|Tertinggal|Kritis)/);
    const n = [...h.matchAll(/class="js-n"><b>([^<]+)/g)].map(m => m[1]);
    const ix = ['Kehadiran', 'SSV', 'Pasti Untung Pasti Laku', 'SKU Fokus', 'Penyetaraan kuartal', 'Perfect Store', 'Banded', 'Weekly FOP', 'Assortment', 'BU Partnership', 'Aktivitas tematik'].map(x => n.indexOf(x));
    assert.ok(ix.every((v, i) => v >= 0 && (!i || v > ix[i - 1])), n.join(', '));
    assert.match(h, /3 Full, 3 Lite dari 8 toko/); assert.match(h, /\d+ dari \d+ toko order minimal 3 minggu bulan ini/); assert.match(h, /toko tercapai|Daftar SKU Banded belum diupload/); assert.match(h, /SKU berbeda dari target|lines, target|Menunggu trend penjualan per toko/);
    assert.match(h, /dari 14 hari, kunjungan pertama/); assert.match(h, /Data belum dimasukkan/);
    assert.ok(!/NaN|undefined|Infinity|Memuat/.test(h));
    assert.match(h, /href="great-sales\.html#fop"/); assert.match(h, /Membantu <b>BU Partnership<\/b>/); assert.ok(!/TOP 100/.test(h));
    const b = panel(await dom(U + '&click=' + encodeURIComponent('[data-pane="4"]|[data-jp-member="2"]') + '#jas'));
    assert.match(b, /Insentif saat ini · Salesman Timika 3[\s\S]*Data 17 Nov/); assert.notEqual(b, h);
  } finally { srv.close(); }
});
test('tanpa Ranking dan Kehadiran: ditulis belum ada, tombol Simulator berpindah tab', { skip }, async () => {
  const srv = await startServer(PORT, 'dark');
  try {
    const h = panel(await dom('/index.html?fx=dummy-mh#jas'));
    assert.match(h, /Data belum ada/); assert.ok(!/NaN|undefined/.test(h));
    const s = await dom(U + '&click=' + encodeURIComponent('[data-ke="sim"]') + '#jas');
    assert.match(s, /id="tab-jas"[^>]*aria-current="page"/); assert.match(s, /id="p-jas"[^>]*hidden/);
    const p = await dom(U + '&mhpusat=1#jas'); assert.match(p, /Pilih DT/);
  } finally { srv.close(); }
});
test('tanpa gulir mendatar di 360, 390, 820, 1280', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const u = U + '&probe=1#jas', sw = h => /data-sw="(\d+)\/(\d+)"/.exec(h).slice(1).map(Number);
    for (const w of [360, 390, 820, 1280]) { const r = sw(await dom(w < 500 ? '/__frame?w=' + w + '&u=' + encodeURIComponent(u) : u, w)); assert.equal(r[1], w); assert.ok(r[0] <= r[1], w + ': ' + r); }
  } finally { srv.close(); }
});

test('kode kehadiran 022 cocok dengan DSR 22; kode lain tidak ikut', () => {
  const ctx = { window: { MHUtil: { esc: String, JALUR: {}, jalur: () => '' } } };
  new Function('window', fs.readFileSync(new URL('../../assets/jasper.js', import.meta.url), 'utf8'))(ctx.window);
  const data = { dts: [{ kode: 'D1', nama: 'DT' }], sales: [['D1', '022', 'AUSTIN']], rows: [['D1', '022', '2026-11-02', '08:00', 1, 3], ['D1', '022', '2026-11-03', '09:30', 1, 3], ['D1', '021', '2026-11-04', '08:00', 1, 3]] };
  assert.deepEqual(ctx.window.MHJasper.hadirOf(data, 'D1', { kode: '22', nama: 'AUSTIN DANDURU' }, '2026-11'), { ok: 1, tot: 3, pct: 1 / 3 });
  assert.equal(ctx.window.MHJasper.hadirOf(data, 'D1', { kode: '2', nama: 'LAIN' }, '2026-11'), null);
});

test('akun salesman: rincian Great Sales tidak mengarah ke halaman yang ditolak server, diganti Kunjungan Toko; Perfect Store tanpa tautan', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = panel(await dom('/index.html?fx=dummy-kunj-sales#jas', 390));
    assert.doesNotMatch(h, /Pantauan tim|data-jp-member/);
    assert.doesNotMatch(h, /href="great-sales\.html/, 'tidak ada tautan ke Great Sales');
    assert.match(h, /<button type="button" class="js-l" data-ke="kunj">Lihat per toko di Kunjungan Toko<\/button>/);
    assert.equal((h.match(/data-ke="kunj"/g) || []).length, 3, 'Banded, Weekly FOP, Assortment');
    assert.doesNotMatch(h, /Buka Perfect Store/); assert.match(h, /href="kehadiran\.html"/, 'Kehadiran tetap terbuka untuk salesman');
    const dt = panel(await dom(U + '#jas')); assert.match(dt, /href="great-sales\.html#banded"/, 'akun DT tetap memakai Great Sales');
  } finally { srv.close(); }
});

test('bar KPI: warna menurut timegone dan garis TF di tiap bar Jasper Saya', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = panel(await dom(U + '#jas'));
    const bars = [...h.matchAll(/<div class="tg-bar js-bar" data-tf="1" data-tone="(ok|mid|bad|)"[^>]*><i[^>]*><\/i><u class="tf-m"/g)];
    assert.ok(bars.length >= 4, 'bar KPI bertanda TF: ' + bars.length);
    assert.match(h, /class="js-p t-(ok|mid|bad)"/, 'persen berwarna menurut aturan yang sama');
  } finally { srv.close(); }
});

test('semua prioritas cocok dengan simulator dan bisa dipulihkan', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const buka = klik => dom(U + '&click=' + encodeURIComponent('[data-ke="sim"]' + klik) + '#jas', 390);
    const hasil = await buka('');
    const total = /Jika semua prioritas tercapai, estimasi insentif <b>([^<]+)/.exec(hasil);
    assert.ok(total);
    const kpi = html => html.split('id="simKpis"')[1].split('id="simControls"')[0];
    assert.ok(kpi(hasil).includes('<b>' + total[1] + '</b>'));
    assert.ok(hasil.includes('id="simUndo"'));
    const pulih = await buka('|#simUndo');
    assert.ok(!pulih.includes('id="simUndo"'));
    assert.ok(kpi(pulih).includes('Sama dengan sekarang'));
    assert.ok(kpi(await buka('|#simClear')).includes('Sama dengan sekarang'));
  } finally { srv.close(); }
});

test('agenda: checklist, perbandingan arsip, riwayat dan pembatasan tim', {skip}, async()=>{
  const srv=await startServer(PORT,'light');
  try{
    const show=async (steps,base=U+'&agDemo=1')=>panel(await dom(base+'&click='+encodeURIComponent(steps)+'#jas'));
    const check=await show('[data-pane="1"]|.ag-check input|[data-pane="0"]|[data-pane="1"]');
    assert.match(check,/1 \/\s*\d+ selesai/);
    const peluang=await show('[data-pane="2"]|[data-archive]');
    assert.match(peluang,/Perbandingan 14 hari kerja/);
    assert.match(peluang,/SKU belum berulang/);
    const history=await show('[data-pane="3"]|[data-month="12"]');
    assert.match(history,/2 dari 12 bulan/);
    assert.match(await show('[data-pane="4"]'),/Insentif berisiko/);
    const sales=await show('[data-pane="1"]','/index.html?fx=dummy-kunj-sales&jasNow=1');
    assert.match(sales,/Perlu perhatian/); assert.doesNotMatch(sales,/data-pane="4"/);
  }finally{srv.close();}
});

test('pintasan simulator menaikkan estimasi dan bisa dibatalkan', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const pilih = '#steps button[data-id="asrt"]';
    const buka = klik => dom(U + '&click=' + encodeURIComponent(klik) + '#sim', 390);
    const hasil = await buka(pilih);
    assert.match(hasil, /class="sim-up">[^<]*50\.000</);
    const pulih = await buka(pilih + '|' + pilih);
    assert.ok(pulih.includes('Sama dengan sekarang'));
    assert.ok(!pulih.includes('class="sim-up"'));
  } finally { srv.close(); }
});

test('Tambah Insentifku menghitung satu transaksi sekali di Simulator lewat tautan lama', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const buka = klik => dom(U + '&click=' + encodeURIComponent('#steps button' + klik) + '#fruit', 390);
    const h = await buka('');
    assert.match(h, /id="simKpis"[^>]*>\s*<div>[^<]*<b>Rp 1\.732\.000/);
    assert.equal((h.split('id="steps"')[1].split('id="tLines"')[0].match(/>Batal<\/button>/g) || []).length, 1);
    assert.doesNotMatch(h, /id="p-sim"[^>]* hidden/);
    assert.match(await buka('|#steps button'), /id="simKpis"[^>]*>\s*<div>[^<]*<b>Rp 1\.582\.000/);
  } finally { srv.close(); }
});

test('Tren omzet tertutup di Ringkasan dan batang bisa dipilih', {skip}, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom(U + '#ring', 390);
    assert.match(h, /id="trend">/);
    assert.doesNotMatch(h, /id="tab-(sim|fruit)"/);
    const opened = await dom(U + '&click=' + encodeURIComponent('#trend summary|.trend-plot button') + '#ring', 390);
    assert.match(opened, /id="trend" open/);
    assert.match(opened, /<output>Tanggal 10 · Rp /);
  } finally { srv.close(); }
});

test('Simulator dibuka tanpa menerapkan prioritas dan bisa kembali ke Jasper Saya', {skip}, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const buka = klik => dom(U + '&click=' + encodeURIComponent('[data-ke="manual"]' + klik) + '#jas',390);
    const h = await buka('');
    assert.doesNotMatch(h, /id="p-sim"[^>]*hidden/);
    assert.match(h, /Sama dengan sekarang/);
    const back = await buka('|#backJas');
    assert.match(back, /id="p-sim"[^>]*hidden/);
    assert.doesNotMatch(back, /id="p-jas"[^>]*hidden/);
  } finally { srv.close(); }
});

test('rata-rata belanja memakai bulan tutup, termasuk bulan tanpa order', {skip}, async()=>{
  const srv=await startServer(PORT,'light');
  try {
    const show=async q=>panel(await dom(U+'&agDemo=1'+q+'&click='+encodeURIComponent('[data-belanja]')+'#jas',390));
    const full=await show('&buyDemo=1');
    for(const val of ['1.550.000','2.650.000','3.000.000']) assert.ok(full.includes(val),val);
    const partial=await show('');
    assert.ok(partial.includes('1 dari 3 bln'));
    assert.ok(partial.includes('1 dari 10 bln'));
  }finally{srv.close();}
});
