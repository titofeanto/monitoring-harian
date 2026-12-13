// Uji browser: halaman Kehadiran. Salesman tidak terdaftar dipisah dan bisa dicentang masuk; akun salesman hanya melihat dirinya; error punya tombol Kembali.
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
const PORT = 8811;
async function dom(url, w = 600) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hd-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},900`, '--virtual-time-budget=8000', '--dump-dom', `http://localhost:${PORT}${url}`], { maxBuffer: 1e8 });
    return stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const click = (...s) => '&click=' + encodeURIComponent(s.join('|'));
const baris = h => (h.match(/data-hd="/g) || []).length;

test('salesman tidak terdaftar dipisah, tidak dihitung, dan bisa dicentang masuk', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/kehadiran.html?fx=dummy-hadir-dsr');
    assert.equal(baris(h), 2, 'hanya 101 dan 102 di daftar utama');
    assert.match(h, /id="hdTidak"/); assert.match(h, /Tidak terdaftar di DSS/);
    assert.match(h, /data-inc="103"[^>]*>/); assert.ok(!/data-inc="101"/.test(h));
    assert.match(h, /<dt>Salesman<\/dt><dd>2<\/dd>/);
    const h2 = await dom('/kehadiran.html?fx=dummy-hadir-dsr' + click('#hdTidak summary', '[data-inc="103"]'));
    assert.equal(baris(h2), 3, 'setelah dicentang 103 ikut dihitung');
    assert.match(h2, /<dt>Salesman<\/dt><dd>3<\/dd>/);
  } finally { srv.close(); }
});

test('tanpa daftar terdaftar dari server: semua salesman dianggap terdaftar, tanpa bagian terpisah', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/kehadiran.html?fx=dummy-hadir');
    assert.equal(baris(h), 3); assert.ok(!/id="hdTidak"/.test(h));
  } finally { srv.close(); }
});

test('akun salesman: hanya dirinya, tanpa bagian tidak terdaftar', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/kehadiran.html?fx=dummy-hadir-sales');
    assert.equal(baris(h), 1); assert.ok(!/id="hdTidak"/.test(h)); assert.match(h, /<dt>Salesman<\/dt><dd>1<\/dd>/);
  } finally { srv.close(); }
});

test('error dari server: ada tombol Kembali selain Coba lagi dan Pakai kode lain', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/kehadiran.html?fx=dummy-poidm-forbidden');
    assert.match(h, /id="bootRetry"/); assert.match(h, /id="bootBack"[^>]*>Kembali/);
  } finally { srv.close(); }
});

test('menu akun salesman memuat Kehadiran, item Alat lain tersembunyi', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/index.html?fx=dummy-kunj-sales');
    const alat = h.slice(h.indexOf('id="sgl4"') - 80, h.indexOf('id="sgl4"') + 3000);
    const item = href => { const m = new RegExp('<a[^>]*href="' + href + '"[^>]*>').exec(alat); return m ? m[0] : ''; };
    assert.ok(item('kehadiran.html') && !/\shidden/.test(item('kehadiran.html')), 'Kehadiran terlihat');
    assert.ok(/\shidden/.test(item('cek-stok.html')), 'Cek Stok tersembunyi');
    assert.ok(!/<div[^>]*class="side-g"[^>]*id="sgl4"[^>]*\shidden/.test(h.slice(h.indexOf('id="sgl4"') - 120, h.indexOf('id="sgl4"') + 40)), 'grup Alat tidak tersembunyi');
  } finally { srv.close(); }
});
