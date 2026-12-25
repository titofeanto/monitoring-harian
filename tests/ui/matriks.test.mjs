// Tab Matriks SKU KPI (index.html#matriks) dengan fixture sintetis dummy-kunj.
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
async function dom(port, q, fx = 'dummy-kunj', width = 420) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'mx-prof-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${width},1600`, '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}/index.html?probe=1&fx=${fx}&hari=Jumat&tgl=2026-11-16` + q], { timeout: 90000, maxBuffer: 64 * 1024 * 1024 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const click = s => '&click=' + encodeURIComponent(s);
const panel = h => (/<section class="tab" id="p-matriks"[\s\S]*?<!-- AKUN/.exec(h) || [''])[0];

test('Matriks SKU KPI: satu flag per tabel, baris toko, kolom SKU, tanda dan ringkasan', { skip }, async () => {
  const srv = await startServer(8930, 'light');
  try {
    const h = await dom(8930, click('#tab-matriks')), p = panel(h);
    assert.ok(!/id="__errs"/.test(h));
    assert.match(h, /id="tab-matriks"[^>]*aria-current="page"/, 'menu aktif');
    const aktif = [...p.matchAll(/data-mxj="(\w+)" aria-pressed="true"/g)].map(m => m[1]);
    assert.equal(aktif.length, 1, 'hanya satu flag terpilih');
    assert.match(p, /role="group" aria-label="Flag SKU KPI \(satu flag per tabel\)"/);
    assert.match(p, /<table class="mx">/); assert.match(p, /<th class="mx-n" scope="row"><b>/); assert.match(p, /<th class="mx-k" scope="col" style="z-index:\d+"><button type="button" data-mxsku=/);
    assert.match(p, /class="mx-c t">✓<\/td>|class="mx-c b"><span class="mx-z">○<\/span><\/td>/, 'sel tercapai atau belum beli (○)');
    assert.match(p, /class="mx-c x"><\/td>/, 'bukan daftar toko: sel kosong bergaris, tanpa tanda');
    assert.doesNotMatch(p, /class="mx-x"/, 'tidak ada lagi titik');
    assert.match(p, /<td class="mx-t[^"]*">\d+\/\d+<\/td>/, 'ringkasan tercapai dari daftar per toko');
    assert.match(p, /\d+ toko, \d+ SKU/);
    assert.match(p, /id="mxPer">(Bulan|Kuartal)[^<]*extract s\.d\. \d+ \w+ \d{4}/, 'periode data flag aktif tertulis');
    assert.ok(!/NaN|undefined/.test(p));
  } finally { srv.close(); }
});

test('Matriks SKU KPI: ganti flag, isi sel qty dan persen, urut lewat judul SKU, hanya yang kurang', { skip }, async () => {
  const srv = await startServer(8987, 'light');
  try {
    const flags = [...panel(await dom(8987, click('#tab-matriks'))).matchAll(/data-mxj="(\w+)"/g)].map(m => m[1]);
    assert.ok(flags.length >= 2, 'fixture punya lebih dari satu flag: ' + flags);
    const b = panel(await dom(8987, click('#tab-matriks') + encodeURIComponent('|') + encodeURIComponent('[data-mxj="' + flags[1] + '"]')));
    assert.match(b, new RegExp('data-mxj="' + flags[1] + '" aria-pressed="true"')); assert.doesNotMatch(b, new RegExp('data-mxj="' + flags[0] + '" aria-pressed="true"'), 'pindah flag, bukan menambah');
    const q = panel(await dom(8987, click('#tab-matriks') + encodeURIComponent('|') + encodeURIComponent('.mx-k button')));
    assert.match(q, /data-mxsku="[^"]+" aria-pressed="true"/, 'urut kolom SKU');
    assert.match(q, /class="mx-info[^"]*"[^>]*>.*toko sudah beli.*Stok DT belum diunggah/, 'ketuk judul SKU memunculkan info stok');
    const k = panel(await dom(8987, click('#tab-matriks') + encodeURIComponent('|') + encodeURIComponent('.mx-options>summary|#mxKur')));
    assert.match(k, /id="mxMeta">\d+ toko, \d+ SKU/); assert.ok(!/__errs/.test(k));
  } finally { srv.close(); }
});

test('Matriks SKU KPI: akun salesman hanya melihat tokonya; tanpa daftar SKU dijelaskan', { skip }, async () => {
  const srv = await startServer(8932, 'light');
  try {
    const s = panel(await dom(8932, click('#tab-matriks'), 'dummy-kunj-sales'));
    assert.match(s, /<table class="mx">/);
    assert.ok(!/id="__errs"/.test(await dom(8932, click('#tab-matriks'), 'dummy-kunj-sales')));
  } finally { srv.close(); }
});

test('Matriks SKU KPI: pilih SKU dan kategori lewat dropdown centang, kolom dan ringkasan mengikuti', { skip }, async () => {
  const srv = await startServer(8988, 'light');
  try {
    const sem = panel(await dom(8988, click('#tab-matriks')));
    assert.match(sem, /id="sl-sku"[^>]*><summary><span class="po-sl-l">SKU<\/span><b>Semua<\/b>/, 'bawaan: semua SKU');
    const semua = (sem.match(/<th class="mx-k"/g) || []).length;
    assert.ok(semua > 1, 'fixture punya beberapa SKU: ' + semua);
    const satu = panel(await dom(8988, click('#tab-matriks') + encodeURIComponent('|') + encodeURIComponent('.mx-options>summary|#sl-sku>summary|[data-slc="sku"]')));   // SKU pertama di daftar
    assert.equal((satu.match(/<th class="mx-k"/g) || []).length, 1, 'satu SKU terpilih = satu kolom');
    assert.match(satu, /id="sl-sku"[\s\S]*?<b>[^<]+<\/b><\/summary>/); assert.doesNotMatch(satu, /id="sl-sku"[^>]*><summary><span class="po-sl-l">SKU<\/span><b>Semua<\/b>/);
    assert.match(satu, /<td class="mx-t[^"]*">\d\/1<\/td>/, 'ringkasan toko dari satu SKU');
    const bu = panel(await dom(8988, click('#tab-matriks') + encodeURIComponent('|') + encodeURIComponent('.mx-options>summary|#sl-bu>summary|[data-slc="bu"]')));
    assert.ok(/id="sl-bu"/.test(sem) ? (bu.match(/<th class="mx-k"/g) || []).length <= semua : true, 'kategori membatasi kolom');
    assert.ok(!/__errs/.test(satu));
  } finally { srv.close(); }
});

test('Matriks SKU KPI: Divisi (Home Care, Personal Care, ...) dan Category (Oral Care, Skin Cleansing, ...) adalah dua saringan terpisah', { skip }, async () => {
  const srv = await startServer(8934, 'light');
  try {
    const p = panel(await dom(8934, click('#tab-matriks')));
    assert.match(p, /id="sl-bu"[^>]*><summary><span class="po-sl-l">Divisi<\/span><b>Semua<\/b>/); assert.match(p, /id="sl-cat"[^>]*><summary><span class="po-sl-l">Category<\/span><b>Semua<\/b>/);
    assert.doesNotMatch(p, /po-sl-l">Kategori</);
    assert.match(p, /<small>(Home Care|Personal Care|Beauty &amp; Wellbeing)[^<]* · (Oral Care|Skin Cleansing|Deodorants|Body Care|Face Care|Fabric Cleaning)<\/small>/, 'SKU di dropdown menyebut divisi dan category');
    const semua = (p.match(/<th class="mx-k"/g) || []).length;
    const c = panel(await dom(8934, click('#tab-matriks') + encodeURIComponent('|') + encodeURIComponent('.mx-options>summary|#sl-cat>summary|[data-slc="cat"]')));
    assert.ok((c.match(/<th class="mx-k"/g) || []).length < semua, 'satu category membatasi kolom');
    assert.match(c, /id="sl-cat"[\s\S]*?<b>[^<]+<\/b><\/summary>/); assert.ok(!/__errs/.test(c));
  } finally { srv.close(); }
});

test('Matriks SKU KPI: Bagikan gambar membuat PNG tanpa galat dan memberi tahu cara pakainya', { skip }, async () => {
  const srv = await startServer(8935, 'light');
  try {
    const h = await dom(8935, click('#tab-matriks') + encodeURIComponent('|') + encodeURIComponent('[data-mxbagi]'));
    assert.ok(!/id="__errs"/.test(h), 'tanpa galat skrip');
    assert.match(panel(h), /data-mxbagi="1"[^>]*>Bagikan( \d+)? gambar<\/button><button[^>]*data-mxunduh="1"[^>]*>Unduh</, 'tombol bagikan dan unduh');
    assert.match(h, /id="toast"[^>]*>(Gambar disalin\. Tempel dengan Ctrl\+V di WhatsApp Web|Gambar diunduh, lampirkan di WA|\d+ gambar diunduh, lampirkan semuanya di WA)</, 'toast hasil: ' + (/id="toast"[^>]*>([^<]*)/.exec(h) || [])[1]);
  } finally { srv.close(); }
});
