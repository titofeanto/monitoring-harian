// Halaman PO toko modern: pembeli (po-toko.html, link token) dan tim (po-tm.html). Fixture sintetis dummy-potoko dan dummy-potm.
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
async function dom(port, pageUrl, width = 390) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-prof-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${width},1600`, '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}${pageUrl}`], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const click = s => '&click=' + encodeURIComponent(s);
const noScroll = h => { const sw = /data-sw="(\d+)\/(\d+)"/.exec(h); assert.ok(sw && +sw[1] <= +sw[2], 'gulir mendatar: ' + (sw && sw[0])); };
const T = '&t=' + 'a'.repeat(64);

test('pembeli: tab Unggah dan PO saya, status per PO, pilihan tiga tanggal, tanpa data internal', { skip }, async () => {
  const srv = await startServer(8875, 'light');
  try {
    const u = await dom(8875, '/po-toko.html?probe=1&fx=dummy-potoko' + T);
    assert.match(u, /PO Pembeli Uji/); assert.match(u, /Unggah PO/); assert.match(u, /type="file" id="pkFile"/); assert.match(u, /Nomor PO dibuat otomatis dari tanggal dan jam unggah/);
    noScroll(u);
    const p = await dom(8875, '/po-toko.html?probe=1&fx=dummy-potoko' + T + click('[data-tab="po"]'));
    assert.match(p, /UJI-20261212-143055/); assert.match(p, /Diterima, menunggu dicek tim Unilever/);
    assert.match(p, /Sudah dikonfirmasi\. Pilih tanggal pengiriman/);
    for (const t of ['Senin 14 Des', 'Rabu 16 Des', 'Jumat 18 Des']) assert.match(p, new RegExp('data-aksi="pilih"[^>]*data-t="[^"]*"[^>]*>' + t));
    assert.match(p, /Sebagian sudah dikirim\. Sisanya menunggu pemenuhan/); assert.match(p, /Terkirim 6<\/b>: 6 pada Selasa 8 Des/); assert.match(p, /Sisa 4 karton, estimasi dipenuhi <b>Rabu 16 Des<\/b> \(Intransit shipment X1\)/);
    assert.match(p, /Tidak dapat dipenuhi \(3 karton\): Stok pabrik kosong/); assert.match(p, /Terkirim lengkap/); assert.match(p, /Setelah tim Unilever mengonfirmasi, tombol pilih tanggal pengiriman muncul di sini/); assert.match(p, /Dibatalkan\. Stok kosong dari pabrik/); assert.match(p, /Muat ulang/);
    assert.match(p, /stok kurang/); assert.match(p, /Batalkan PO/);
    assert.match(p, /BARANG UJI DUA &lt;b&gt;x&lt;\/b&gt;/, 'nama barang di-escape');
    assert.doesNotMatch(p, /rahasia|Stok DT|catatan_tim|<b>x<\/b>/);
    noScroll(p);
    noScroll(await dom(8875, '/po-toko.html?probe=1&fx=dummy-potoko' + T + click('[data-tab="po"]'), 1280));
  } finally { srv.close(); }
});

test('pembeli: link tanpa token atau mati menampilkan pesan', { skip }, async () => {
  const srv = await startServer(8876, 'light');
  try {
    assert.match(await dom(8876, '/po-toko.html?fx=dummy-potoko'), /Link ini tidak lengkap/);
  } finally { srv.close(); }
});

test('tim: pembeli dan link, PO dengan stok DT, filter, saran qty dari stok, tanpa gulir', { skip }, async () => {
  const srv = await startServer(8877, 'dark');
  try {
    const h = await dom(8877, '/po-tm.html?probe=1&fx=dummy-potm');
    assert.match(h, /PO Toko Modern/); assert.match(h, /Pembeli Uji/); assert.match(h, /value="[^"]*po-toko\.html\?t=a{64}"/); assert.match(h, /Buat link/);
    assert.match(h, /Perlu dicek/); assert.match(h, /Menunggu pembeli pilih tanggal/); assert.match(h, /Sebagian terkirim/);
    assert.doesNotMatch(h, /UJI-20261201-081000/, 'PO dikirim tersembunyi di filter bawaan');
    // stok SKU1 = 3 + 6 lusin(72 pcs/24 = 3) = 6; P2 dikonfirmasi 3 menahan -> sisa 3; PO baru butuh 5 -> tersedia 3; SKU2 20 - 2 = 18 -> butuh 8 cukup; barcode 3 belum dipetakan
    assert.match(h, /class="pm-q" data-no="1" value="3"/); assert.match(h, /class="pm-q" data-no="2" value="8"/); assert.match(h, /class="pm-q" data-no="3" value="0"/);
    assert.match(h, /Barcode belum dipetakan/); assert.match(h, /Stok kurang/); assert.match(h, /Stok cukup/); assert.match(h, /Pesan 5 karton · tersedia 3/); assert.match(h, /Pesan 5 karton · tersedia 3/);
    assert.match(h, /Konfirmasi dan tawarkan tanggal/); assert.match(h, /Pilihan tanggal untuk pembeli: Senin 14 Des, Rabu 16 Des, Jumat 18 Des/);
    assert.match(h, /Catat pengiriman/); assert.match(h, /Simpan pengiriman/); assert.match(h, /Rencana sisa/); assert.match(h, /Simpan rencana sisa/);
    assert.match(h, /Intransit 30 karton, terdekat 20 ETA Rabu 16 Des/); assert.match(h, /type="date" class="pm-tgl pm-rt" id="" value="2026-12-16"/, 'estimasi terisi dari intransit terdekat');
    assert.match(h, /Terkirim 6: 6 pada Selasa 8 Des/); assert.match(h, /Ditutup, tidak dipenuhi \(3\): Stok pabrik kosong/); assert.match(h, /BARANG UJI DUA &lt;b&gt;x&lt;\/b&gt;/); assert.match(h, /Stok DT per Jumat 11 Des/);
    noScroll(h);
    const a = await dom(8877, '/po-tm.html?fx=dummy-potm' + click('#pmSeg [data-f="semua"]'));
    assert.match(a, /UJI-20261201-081000/); assert.match(a, /UJI-20261130-081000/); assert.match(a, /Alasan: Stok kosong dari pabrik/);
    const l = await dom(8877, '/po-tm.html?probe=1&fx=dummy-potm' + click('#pmSeg [data-f="loss"]'));
    assert.match(l, /Rekap loss/); assert.match(l, /Fill rate/); assert.match(l, /Service level/); assert.match(l, /belum punya estimasi/); assert.match(l, /Barang dengan loss dan sisa terbesar/); assert.match(l, /Alasan loss/); assert.match(l, /Stok pabrik kosong/); assert.match(l, /perkiraan Rp/);
    noScroll(l);
    noScroll(await dom(8877, '/po-tm.html?probe=1&fx=dummy-potm', 1280));
  } finally { srv.close(); }
});
