// Penilaian 6P oleh akun DT di Kunjungan Toko (assets/kunjungan-6p.js). Fixture sintetis: dummy-kunj (akun DT), dummy-kunj-sales (salesman), dummy-p6-kunj (server foto).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startServer } from './serve.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const skip = !fs.existsSync(CHROME) && 'Chrome tidak ada';
async function dom(port, q, fx = 'dummy-kunj') {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'k6-prof-'));
  try {
    return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=390,1400', '--virtual-time-budget=12000', '--dump-dom',
      `http://localhost:${port}/index.html?probe=1&fx=${fx}&p6=kunj&hari=Minggu&tgl=2026-12-10${q}`], { timeout: 90000, maxBuffer: 30e6 })).stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const click = s => '&click=' + encodeURIComponent(s);
const panel = h => (/<section class="tab" id="p-kunj"[\s\S]*?<!-- AKUN/.exec(h) || [''])[0];
const TOKO = 'A1001';
const buka = '#tab-kunj|[data-kf="semua"]|details.k6[data-k6="' + TOKO + '"] > summary';
const kat = k => 'details.k6-k[data-k6k="' + TOKO + ':' + k + '"] > summary';

test('akun DT melihat bagian Penilaian 6P di kartu toko, akun salesman tidak', { skip }, async () => {
  const srv = await startServer(8931, 'light');
  try {
    const p = panel(await dom(8931, click('#tab-kunj|[data-kf="semua"]')));
    assert.match(p, /data-k6="A1001"/);
    assert.match(p, /Penilaian 6P/);
    const s = panel(await dom(8931, click('#tab-kunj|[data-kf="semua"]'), 'dummy-kunj-sales'));
    assert.doesNotMatch(s, /data-k6=/, 'salesman tidak menilai');
  } finally { srv.close(); }
});

test('kategori: SKU COTC jadi Product, NPD Market Maker Banded jadi Pack; menyilang mengubah progres dan bertahan setelah daftar digambar ulang', { skip }, async () => {
  const srv = await startServer(8932, 'light');
  try {
    const a = panel(await dom(8932, click(buka + '|' + kat('odol'))));
    assert.match(a, /data-k6s="BP-FO-01"/, 'Product: COTC');
    assert.match(a, /data-k6s="BP-FO-02"/, 'Pack: Market Maker');
    assert.match(a, /Product<\/b><small>[^<]*<\/small><em[^>]*>0 dari 1/);
    const b = panel(await dom(8932, click(buka + '|' + kat('odol') + '|[data-k6s="BP-FO-01"]|[data-kf="semua"]')));
    assert.match(b, /data-k6s="BP-FO-01"[^>]*aria-pressed="true"/, 'silang bertahan setelah fill()');
    assert.match(b, /Product<\/b><small>[^<]*<\/small><em[^>]*>1 dari 1/);
  } finally { srv.close(); }
});

test('SKU tanpa peta tampil di Tanpa kategori; kategori tanpa SKU memakai Ya atau Tidak manual', { skip }, async () => {
  const srv = await startServer(8933, 'light');
  try {
    const a = panel(await dom(8933, click(buka + '|' + kat('sikat'))));
    assert.match(a, /belum terpetakan/, 'ada SKU tanpa kategori');
    assert.match(a, /Margarin Dummy/);
    assert.match(a, /data-k6n="product"/, 'sikat tanpa SKU: Product manual');
    assert.match(a, /data-k6n="pack"/);
  } finally { srv.close(); }
});

test('Simpan tanpa foto menampilkan galat dan tidak mengirim', { skip }, async () => {
  const srv = await startServer(8934, 'light');
  try {
    const a = panel(await dom(8934, click(buka + '|' + kat('sikat') + '|[data-k6n="product"][data-v="1"]|[data-k6n="pack"][data-v="1"]|[data-k6n="price"][data-v="1"]|[data-k6n="preposition"][data-v="1"]|[data-k6n="promo"][data-v="1"]|[data-k6save]')));
    assert.match(a, /Foto rak wajib/);
    assert.doesNotMatch(a, /Tersimpan/);
  } finally { srv.close(); }
});

test('penilaian tersimpan: skor tampil; tugas yang sudah ada dipakai, tidak dibuat dobel; form tugas tetap terbuka setelah memilih penerima', { skip }, async () => {
  const srv = await startServer(8935, 'light');
  try {
    const a = panel(await dom(8935, click(buka + '|' + kat('odol'))));
    assert.match(a, /skor 3 dari 6/);
    assert.match(a, /Tugas sudah ada untuk Rina/, 'tugas dari server ditampilkan');
    assert.match(a, /data-k6salin="[^"]*tok123/);
    assert.doesNotMatch(a, /data-k6tugas/, 'tidak ada form buat tugas ke dua');
    const b = panel(await dom(8935, click(buka + '|' + kat('sabun') + '|.k6-tgd > summary|[data-k6pj="sba"]')));
    assert.match(b, /<details class="k6-tgd"[^>]*\sopen/, 'form tidak menutup sendiri');
    assert.match(b, /data-k6pj="sba" aria-pressed="true"/);
  } finally { srv.close(); }
});

test('facing: SOS dihitung di tempat saat mengetik tanpa menggambar ulang daftar', { skip }, async () => {
  const srv = await startServer(8936, 'light');
  try {
    const a = panel(await dom(8936, click(buka + '|' + kat('sikat') + '|[data-k6f="ul"]|type:12|[data-k6f="tt"]|type:40')));
    assert.match(a, /SOS 30%/);
  } finally { srv.close(); }
});
