// Halaman Distribusi SKU (distribusi.html) dengan fixture sintetis dummy-taktis.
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
async function dom(port, q, width = 420) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-prof-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${width},1600`, '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}/distribusi.html?` + q], { timeout: 90000, maxBuffer: 64 * 1024 * 1024 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const click = s => '&click=' + encodeURIComponent(s);
const body = h => (/<main class="ds">[\s\S]*?<\/main>/.exec(h) || [''])[0];

test('Distribusi SKU pusat: brief, kartu per SKU, persen terhadap garis target, stok dan intransit', { skip }, async () => {
  const srv = await startServer(8910, 'light');
  try {
    const h = await dom(8910, 'fx=dummy-taktis'), m = body(h);
    assert.ok(!/id="__errs"/.test(h));
    assert.match(m, /DAM\/AAM Challenge Hairmask/); assert.match(m, /1 Nov 2026 sampai 31 Des 2026 · target distribusi 90% toko/);
    assert.match(m, /Nov 2026 dari trend per outlet \(per bulan\), Des 2026 dari extract \(per tanggal\)\./);
    assert.match(m, /Kode tidak ditemukan di Master Produk: 99999/);
    assert.match(m, /Data extract s\.d\. /, 'tanggal extract tertulis');
    assert.equal((m.match(/class="card ds-sku"/g) || []).length, 2, 'dua SKU');
    assert.match(m, /SUNSILK MASK CERAMIDE-DYNOXIDIL 64X20ML/); assert.match(m, /8991/);
    assert.match(m, /<b>\d+<\/b> dari 16 toko/, 'target = toko dua DT (8 + 8)');
    assert.match(m, /Kurang <b>\d+<\/b> toko ke target 90% \(15 toko\)/, '90% dari 16 = 14,4 jadi 15');
    assert.match(m, /Stok DT 3 karton · Intransit 20 karton, ETA 20 Des/);
    assert.match(m, /<summary>Per DT<\/summary>/); assert.match(m, /DT Alfa/); assert.match(m, /DT Beta/);
    assert.match(m, /data-ed="baru"/, 'pusat bisa menambah brief'); assert.match(m, /data-ed="ubah"/);
    assert.match(h, /aria-current="page"[^>]*>\s*<svg[^>]*>.*?<\/svg><span class="side-l">Distribusi SKU/s);
  } finally { srv.close(); }
});

test('Distribusi SKU: daftar belum beli dikelompokkan per salesman dan terisi saat dibuka; saringan channel mengubah target', { skip }, async () => {
  const srv = await startServer(8911, 'light');
  try {
    const d = body(await dom(8911, 'fx=dummy-taktis' + click('.ds-sku[data-k="65690477"] details[data-j="belum"]>summary')));
    assert.match(d, /<h4>ADITYA <span>\d+<\/span><\/h4><ul class="ds-ls"><li><b>AL SPM/); assert.match(d, /<h4>RIZAL <span>\d+<\/span>/);
    assert.match(d, /DT Alfa · Senin/, 'nama DT dan hari PJP di tiap toko saat dua DT');
    const g = body(await dom(8911, 'fx=dummy-taktis' + click('#sl-g>summary') + '|' + encodeURIComponent('[data-slc="g"][value="SPM"]')));
    assert.match(g, /dari 10 toko/, 'hanya Local SPM: 5 + 5');
    assert.match(g, /<b>Channel<\/b>|po-sl-l">Channel<\/span><b>Local SPM<\/b>/);
  } finally { srv.close(); }
});

test('Distribusi SKU akun DT: hanya DT sendiri, tanpa tombol ubah; fixture kosong dijelaskan', { skip }, async () => {
  const srv = await startServer(8912, 'light');
  try {
    const m = body(await dom(8912, 'fx=dummy-taktis-dt'));
    assert.match(m, /dari 8 toko/); assert.doesNotMatch(m, /data-ed=/); assert.doesNotMatch(m, /<summary>Per DT<\/summary>/, 'satu DT tidak perlu rincian per DT');
    const k = body(await dom(8912, 'fx=dummy-taktis-kosong'));
    assert.match(k, /Belum ada brief/); assert.match(k, /data-ed="baru"/);
  } finally { srv.close(); }
});

test('Distribusi SKU pusat: editor brief, kode dari teks, simpan memuat ulang', { skip }, async () => {
  const srv = await startServer(8913, 'light');
  try {
    const e = body(await dom(8913, 'fx=dummy-taktis' + click('[data-ed="ubah"]')));
    assert.match(e, /id="dsForm"/); assert.match(e, /value="DAM\/AAM Challenge Hairmask"/); assert.match(e, /type="date" id="edMulai" value="2026-11-01"/); assert.match(e, /65690473\n65690477\n99999/);
    assert.match(e, /id="edFile"[^>]*accept="\.csv,\.txt/); assert.match(e, /data-ed="hapus"/);
    const hp = body(await dom(8913, 'fx=dummy-taktis' + click('[data-ed="ubah"]') + '|' + encodeURIComponent('[data-ed="hapus"]')));
    assert.match(hp, /Hapus brief ini\?/); assert.match(hp, /data-ed="hapusya"/);
    const s = body(await dom(8913, 'fx=dummy-taktis' + click('[data-ed="ubah"]') + '|' + encodeURIComponent('#edSimpan')));
    assert.doesNotMatch(s, /id="dsForm"/, 'form tertutup setelah simpan berhasil');
  } finally { srv.close(); }
});
