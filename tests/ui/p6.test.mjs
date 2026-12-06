// Halaman Penilaian 6P (fixture dummy-p6*): toko dan kategori, form menghitung SOS, tugas hanya untuk skor < 6, akun salesman hanya melihat, rekap pusat, tanpa gulir mendatar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from './serve.mjs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', skip = !fs.existsSync(CHROME);
const PORT = 8935;
async function dom(url, w = 1200) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'p6-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},1400`, '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:' + PORT + url], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const k = s => '&click=' + encodeURIComponent(s);
const sw = h => /data-sw="(\d+)\/(\d+)"/.exec(h).slice(1).map(Number);

test('Supervisor: toko, kategori dengan skor, tugas terlambat, form SOS, tombol tugas', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/penilaian.html?fx=dummy-p6' + k('[data-toko="T01"]'));
    assert.ok(!/id="__errs"/.test(h));
    assert.match(h, /SUPER ANGGREK[\s\S]*2 dari 3 kategori · rata-rata 4,5/);
    assert.match(h, /Tugas terlambat: 1/); assert.match(h, /data-ingat="a{64}"/);
    assert.match(h, /Skin Cleansing<\/b><small>SOS 30 %, target 33 %[^<]*<\/small><\/span><span class="p6-skor kurang">3\/6/);
    assert.match(h, /Toothbrush<\/b><small>Belum dinilai/);
    assert.ok(!/NaN|undefined/.test(h.slice(h.indexOf('<main>'))));
    const d = await dom('/penilaian.html?fx=dummy-p6' + k('[data-toko="T01"]|[data-kat="sabun"]'));
    assert.match(d, /<dialog[^>]*id="p6Dlg"[^>]*open/);
    assert.match(d, /SOS 30 %, target 33 %: <b class="p6-bad">tidak lolos/); assert.match(d, /Skor <b>3<\/b> dari 6/);
    assert.match(d, /Buat tugas perombakan/); assert.match(d, /id="p6Simpan"/); assert.match(d, /Foto rak \(wajib\)/); assert.match(d, /Ganti foto<input/); assert.match(d, /Semua SKU COTC kategori ini ada di rak/); assert.match(d, /tidak lolos, kurang 2 facing Unilever/);
    assert.ok(!/id="p6Ar"|id="p6Ct"/.test(d), 'arahan dan catatan umum di bawah diganti catatan per P');
    assert.equal((d.match(/data-pn="/g) || []).length, 6, 'satu catatan untuk tiap P');
    const o = await dom('/penilaian.html?fx=dummy-p6' + k('[data-toko="T01"]|[data-kat="odol"]'));
    assert.ok(!/Buat tugas perombakan/.test(o), 'skor 6 tanpa tugas');
    const b = await dom('/penilaian.html?fx=dummy-p6' + k('[data-toko="T01"]|[data-kat="sikat"]|[data-p="product"][data-v="ya"]'));
    assert.match(b, /Isi facing untuk menghitung SOS/); assert.match(b, /Ambil foto rak<input/); assert.match(b, /data-p="product" data-v="ya" aria-pressed="true"/);
  } finally { srv.close(); }
});
test('akun salesman: lihat saja; pusat: rekap 7 hari', { skip }, async () => {
  const srv = await startServer(PORT, 'dark');
  try {
    const h = await dom('/penilaian.html?fx=dummy-p6-dt' + k('[data-toko="T01"]|[data-kat="sabun"]'));
    assert.match(h, /Hanya Supervisor yang menilai/); assert.ok(!/id="p6Simpan"|data-ingat|Buat tugas/.test(h));
    assert.match(h, /data-kat="sikat" disabled/);
    const p = await dom('/penilaian.html?fx=dummy-p6-pusat');
    assert.match(p, /Rekap 7 hari/); assert.match(p, /Dikirim 16\.40/); assert.match(p, /Tidak wajib/); assert.match(p, /class="p6-bad">Belum kirim/);
    assert.match(p, /1 tugas terlambat · 1 kendala terbuka/);
  } finally { srv.close(); }
});
test('tanpa gulir mendatar 820 dan 1280', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try { for (const w of [820, 1280]) { const r = sw(await dom('/penilaian.html?fx=dummy-p6&probe=1' + k('[data-toko="T01"]'), w)); assert.ok(r[0] <= r[1], w + ': ' + r); } } finally { srv.close(); }
});
test('XSS: nama toko, kategori, penerima, catatan dari server tidak menjadi HTML', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    for (const u of ['/penilaian.html?fx=dummy-p6-xss' + k('[data-toko="T01"]|[data-kat="sabun"]'), '/tugas.html?fx=dummy-tugas-xss&t=' + 'a'.repeat(64)]) {
      const h = await dom(u), m = h.slice(h.indexOf('<main'));
      assert.ok(!/<img src="x"/.test(m), u); assert.match(m, /&lt;img src=x onerror=alert\(1\)&gt;/, u);
    }
  } finally { srv.close(); }
});

test('daftar SKU SBA App: lipat per Product dan Pack, hanya SKU aktif, catatan per P tampil, nama SKU tidak jadi HTML', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const open = await dom('/penilaian.html?fx=dummy-p6-sku' + k('[data-toko="T01"]|[data-kat="skin_cleansing"]'));
    assert.ok(!/id="__errs"/.test(open));
    assert.match(open, /<b>SKU COTC \(3\)<\/b>/);          // A, B, dan nama berisi HTML; yang Delisted dan Active No Production tidak ikut; Zwitsal bukan Skin Cleansing
    assert.match(open, /<b>SKU NPD dan market making \(2\)<\/b>/);
    assert.ok(open.indexOf('SABUN UJI A 12X80G') < open.indexOf('SABUN UJI B 12X80G'), 'urut abjad');
    assert.ok(!/SABUN UJI MATI|BAYI UJI/.test(open));
    assert.ok(!/<img src=x/.test(open.slice(open.indexOf('<dialog'))) && /&lt;img src=x onerror=alert\(1\)&gt;/.test(open));
    assert.ok(!/<details[^>]* open/.test(open), 'tertutup bawaan');
    assert.equal((open.match(/<details class="p6-more" data-skud="/g) || []).length, 6, 'satu bagian lipat per P');
    assert.match(open, /<summary>Daftar SKU dan catatan<\/summary>/); assert.match(open, /<summary>Catatan · ada catatan<\/summary>/);
    assert.match(open, /data-pn="price"[^>]*value="Price tag Rexona hilang"/); assert.match(open, /data-pn="promo"[^>]*value="Pasang wobbler promo Desember"/);
    assert.ok(!/data-sku="price"/.test(open), 'daftar SKU hanya di Product dan Pack');
    const buka = await dom('/penilaian.html?fx=dummy-p6-sku' + k('[data-toko="T01"]|[data-kat="skin_cleansing"]|[data-skud="product"] summary|[data-p="product"][data-v="ya"]'));
    assert.match(buka, /<details class="p6-more" data-skud="product" open="">/, "terbuka setelah diketuk");
    const lihat = await dom('/penilaian.html?fx=dummy-p6-dt' + k('[data-toko="T01"]|[data-kat="sabun"]'));
    assert.ok(!/data-pn=/.test(lihat), 'akun salesman tidak punya kolom catatan');
  } finally { srv.close(); }
});
