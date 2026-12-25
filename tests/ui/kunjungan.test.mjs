// Halaman Kunjungan Toko (index.html#kunj) dengan fixture sintetis dummy-kunj (dummy-mh + SKU_KPI, TREND_OUTLET, pasangan 101-102).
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
async function dom(port, q, width = 390, theme = '', fx = 'dummy-kunj') {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));
  try {
    return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${width},1400`, '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}/index.html?probe=1&fx=${fx}${/[?&]hari=/.test(q) ? '' : '&hari=Minggu'}${q}`], { timeout: 90000, maxBuffer: 30e6 })).stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const click = s => '&click=' + encodeURIComponent(s);
const noScroll = h => { const sw = /data-sw="(\d+)\/(\d+)"/.exec(h); assert.ok(sw && +sw[1] <= +sw[2], 'gulir mendatar: ' + (sw && sw[0])); };
const panel = h => (/<section class="tab" id="p-kunj"[\s\S]*?<!-- AKUN/.exec(h) || [''])[0];

test('Kunjungan Toko: Rute hari ini jadi filter awal dan hanya berisi toko PJP hari itu', { skip }, async () => {
  const srv = await startServer(8890, 'light');
  try {
    const p = panel(await dom(8890, '&hari=Jumat' + click('#tab-kunj')));
    assert.match(p, /data-kf="hari" aria-pressed="true">Rute hari ini · Jumat <b>9<\/b>/);
    assert.match(p, /9 dari 24 toko/);
    assert.match(p, /Toko Permata/);
    assert.doesNotMatch(p, /PJP Senin/, 'toko PJP Senin tidak ikut');
    const q = panel(await dom(8890, '&hari=Minggu' + click('#tab-kunj')));
    assert.doesNotMatch(q, /data-kf="hari"/, 'Minggu tanpa rute');
    assert.match(q, /data-kf="minggu" aria-pressed="true"/);
  } finally { srv.close(); }
});

test('Kunjungan Toko: menu, ringkasan, daftar belum order minggu ini, rincian SKU KPI', { skip }, async () => {
  const srv = await startServer(8871, 'light');
  try {
    const h = await dom(8871, click('#tab-kunj'));
    assert.match(h, /id="tab-kunj"[^>]*aria-current="page"/);
    const p = panel(h);
    assert.doesNotMatch(p, /id="p-kunj"[^>]*hidden/);
    assert.match(p, /Order minggu ini/);
    assert.match(p, /Hubungi atau kunjungi ulang/);
    assert.match(p, /data-kf="minggu" aria-pressed="true"/);
    assert.match(p, /class="rk"/);
    assert.match(p, /SKU KPI yang belum masuk/);
    assert.match(p, /NPD Sabun Dummy &lt;b&gt;x&lt;\/b&gt;/, 'nama SKU dari Sheet di-escape');
    assert.doesNotMatch(p, /Perbandingan assortment dengan 3 bulan terakhir/, 'trend ada');
    assert.match(p, /<em>3 bln: [0-9]/);
    noScroll(h);
    const s = panel(await dom(8871, click('#tab-kunj|[data-kf="semua"]')));
    assert.match(s, /data-kf="semua" aria-pressed="true"/);
    assert.match(s, /toko bersama/, 'pasangan 101-102 dari CONFIG');
    const c = panel(await dom(8871, click('#dsrPicker summary|#dsrChips .chip[data-i="1"]|#tab-kunj')));
    assert.match(c, /Salesman Timika 2/);
  } finally { srv.close(); }
});

test('Kunjungan Toko: tema gelap dan lebar desktop tanpa gulir mendatar', { skip }, async () => {
  const srv = await startServer(8872, 'dark');
  try {
    noScroll(await dom(8872, click('#tab-kunj|[data-kf="semua"]')));
    noScroll(await dom(8872, click('#tab-kunj'), 1280));
  } finally { srv.close(); }
});

test('akun salesman: hanya menu Monitoring Harian dan Alat (Kehadiran), tanpa tombol simpan ke Sheet', { skip }, async () => {
  const srv = await startServer(8873, 'light');
  try {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));
    let h;
    try { h = (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=390,1400', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8873/index.html?probe=1&fx=dummy-kunj-sales' + click('#tab-kunj')], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
    finally { fs.rmSync(prof, { recursive: true, force: true }); }
    const groups = [...h.matchAll(/<div class="side-g[^"]*"( hidden="")?><button type="button" class="side-gt"[^>]*><span>([^<]*)<\/span>/g)].map(m => [m[2], !!m[1]]);
    assert.deepEqual(groups.filter(g => !g[1]).map(g => g[0]), ['Monitoring Harian', 'Alat']);   // Alat hanya memuat Kehadiran (item lain disembunyikan)
    assert.match(h, /id="saveHasilBtn"[^>]*hidden/);
    assert.match(h, /<b>Salesman<\/b>/);
    assert.match(panel(h), /Salesman Timika 1/);
    noScroll(h);
  } finally { srv.close(); }
});

test('pilihan bulan: chip arsip tampil, pilih arsip menampilkan banner dan menyembunyikan tombol simpan, kembali ke bulan ini', { skip }, async () => {
  const srv = await startServer(8874, 'light');
  try {
    const h = await dom(8874, '');
    assert.match(h, /id="blnSec"(?![^>]*hidden)/);
    assert.match(h, /data-bln="" aria-pressed="true">Bulan ini</);
    assert.match(h, /data-bln="2026-11" aria-pressed="false">Nov 2026</);
    assert.match(h, /id="blnBanner"[^>]*hidden/);
    const a = await dom(8874, click('[data-bln="2026-11"]'));
    assert.match(a, /data-bln="2026-11" aria-pressed="true">Nov 2026</);
    assert.doesNotMatch(a, /id="blnBanner"[^>]*hidden/);
    assert.match(a, /Menampilkan arsip Nov 2026/);
    assert.match(a, /id="saveHasilBtn"[^>]*hidden/);
    noScroll(a);
    const b = await dom(8874, click('[data-bln="2026-11"]|#blnBannerBtn'));
    assert.match(b, /data-bln="" aria-pressed="true">Bulan ini</);
    assert.match(b, /id="blnBanner"[^>]*hidden/);
  } finally { srv.close(); }
});

test('To-do kunjungan: akun salesman mencentang, kemajuan dan rekap tampil, SKU belum terbaca diberi peringatan', { skip }, async () => {
  const srv = await startServer(8891, 'light');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));
  try {
    const url = '/index.html?probe=1&fx=dummy-kunj-sales&hari=Jumat&tgl=2026-11-16' + click('#tab-kunj|[data-td^="tugas~stok"]|[data-td^="sku~"]');
    const h = (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=390,1400', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8891' + url], { timeout: 90000, maxBuffer: 30e6 })).stdout;
    const p = panel(h);
    assert.match(p, /id="tdRekap"(?![^>]*hidden)/, 'rekap tampil');
    assert.match(p, /Centang Anda dan data sistem/);
    assert.match(p, /data-td="tugas~stok"[^>]*aria-pressed="true"/);
    assert.match(p, /1\/4 tugas · 1 SKU dicentang/);
    assert.match(p, /belum terbaca di sistem/);
    assert.match(p, /class="td-warn"/);
    noScroll(h);
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
});

test('To-do kunjungan: akun non salesman tidak melihat to-do', { skip }, async () => {
  const srv = await startServer(8892, 'light');
  try {
    const p = panel(await dom(8892, '&hari=Jumat' + click('#tab-kunj')));
    assert.doesNotMatch(p, /class="box td"/);
    assert.doesNotMatch(p, /Centang Anda dan data sistem/);
    assert.match(p, /<b>Insentif dan SKU per flag<\/b>/, 'SPV dan pusat melihat rekap SKU dan insentif per flag');
    assert.match(p, /<div class="kj-fb ro"><span class="kj-fh"><b>/, 'baris flag hanya baca');
    assert.doesNotMatch(p, /data-sflag|class="kj-mini"|dicentang/, 'tanpa centang dan tanpa tombol filter');
    assert.doesNotMatch(p, /`;/, 'tidak ada sisa kode di layar');
  } finally { srv.close(); }
});

test('To-do kunjungan: tanpa tugas PIC, foto before after, satu ketukan, SKU terlipat per flagging, sudah dibeli disembunyikan', { skip }, async () => {
  const srv = await startServer(8893, 'light');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));
  try {
    const url = '/index.html?probe=1&fx=dummy-kunj-sales&hari=Jumat&tgl=2026-11-16' + click('#tab-kunj|[data-td^="tugas~pajangan"]');
    const h = (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=390,1400', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8893' + url], { timeout: 90000, maxBuffer: 30e6 })).stdout;
    const p = panel(h);
    assert.doesNotMatch(p, /Negosiasi dengan PIC/);
    assert.match(p, /data-fo="sebelum"/); assert.match(p, /data-fo="sesudah"/);
    assert.match(p, /Kirim foto sebelum dan sesudah dulu/, 'syarat foto tampil di baris pajangan');
    assert.match(p, /data-td="tugas~pajangan"[^>]*disabled/, 'pajangan terkunci sampai foto lengkap');
    assert.doesNotMatch(p, /Sudah dikerjakan|td-y|data-yes/, 'tidak ada tombol konfirmasi');
    assert.match(p, /<details class="td-sec"[^>]*><summary>SKU Fokus/, 'bagian SKU lipat per flagging');
    assert.match(p, /class="td-q"/); assert.match(p, /class="td-shc"/);
    assert.match(p, /td-row td-sku"[^>]*data-sudah="1"[^>]*data-on="0"[^>]* hidden/, 'SKU yang sudah dibeli tersembunyi');
    noScroll(h);
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
});

test('To-do kunjungan: baris SKU padat, +insentif, stok DT, intransit, centang menambah pencapaian, filter flag mengubah angka', { skip }, async () => {
  const srv = await startServer(8894, 'light');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));
  const jalan = async steps => {
    const url = '/index.html?probe=1&fx=dummy-kunj-sales&hari=Jumat&tgl=2026-11-16' + click('[data-kf="semua"]' + (steps ? '|' + steps : '')) + '#kunj';
    return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + fs.mkdtempSync(path.join(prof,'scenario-')), '--window-size=390,1400', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8894' + url], { timeout: 90000, maxBuffer: 64 * 1024 * 1024 })).stdout;
  };
  try {
    const h = await jalan(''), p = panel(h);
    assert.match(p, /data-bp="BP-HC-01"[^>]*data-rp="1000"[\s\S]*?<span class="td-ex">juga COTC<\/span>/, 'flag lain hanya ditulis bila beda dari bagiannya');
    assert.match(p, /<span class="td-rp">\+1\.000<\/span>/, 'insentif ringkas +1.000 di baris SKU');
    assert.match(p, /<p class="td-ins">Per toko bila tercapai: SKU Fokus \+1\.000\.<\/p>/, "keterangan insentif satu kali di kartu atas");
    assert.equal((p.match(/Nilai final hanya dari data sistem/g) || []).length, 1, 'kalimat itu hanya sekali');
    assert.doesNotMatch(p, /`;/, 'tidak ada sisa kode di layar');
    assert.equal((p.match(/class="td-ins"/g) || []).length, 1, 'keterangan insentif tidak diulang di tiap toko');
    assert.equal((p.match(/Insentif Rp/g) || []).length, 0, 'tidak ada teks insentif panjang di tiap SKU');
    assert.match(p, /<span class="td-got">SOQ 6 pcs tercapai<\/span>/, 'Fokus yang SOQ-nya tercapai');
    assert.match(p, /<span class="td-rp got">\+1\.000<\/span>/, 'insentif yang sudah didapat berwarna hijau');
    assert.match(p, /<span class="td-soq">SOQ 500 pcs, sisa \d+ pcs<\/span>/, 'sisa SOQ untuk SKU yang belum tercapai');
    assert.match(p, /<p class="td-got-l">Insentif didapat dari toko ini bulan ini: <b>Rp 1\.000<\/b> \(SKU Fokus 1, Jasper 0\)<\/p>/, 'insentif yang sudah didapat di toko');
    assert.match(p, /<span class="td-nm">PARENT DETERJEN BUBUK DUMMY 2X6X100ML<\/span>/, 'nama = Parent SKU Description dari master produk');
    assert.match(p, /<button type="button" class="td-lk td-ok" data-stok="BP-HC-01" aria-expanded="false">Stok DT 2,8 karton<\/button>/);
    assert.match(p, /<span class="td-no">Stok DT kosong<\/span><button type="button" class="td-lk" data-itn="BP-HC-02" aria-expanded="false">Intransit 8 karton, ETA 20 Nov<\/button>/, 'intransit dijumlah, ETA paling awal, bisa diketuk');
    assert.match(p, /<code>SHP-DUMMY-1<\/code> ETA 20 Nov · 5 karton/, 'nomor shipment, ETA, jumlah');
    assert.match(p, /<code>700101<\/code> PARENT DETERJEN BUBUK DUMMY 2X6X100ML · 2 karton/, 'kode SKU yang ready dengan parent desc');
    assert.doesNotMatch(p, /<code>700021<\/code>/, 'kode dengan stok 0 tidak tampil');
    assert.match(p, /Stok DT per 17 Nov/);
    assert.match(p, /\d+\/\d+ \(\d+% sudah dibeli\)/, 'pencapaian: x/y (z% sudah dibeli)');
    assert.doesNotMatch(p, /belum dibeli/, 'tidak ada lagi wording belum dibeli');
    const awal = /class="td-sum"[^>]*>(\d+)\/(\d+) SKU \(\d+% sudah dibeli\)</.exec(p);
    assert.ok(awal, 'ringkasan toko'); assert.match(p, /id="sl-flag"/, 'filter flag (slicer)'); assert.match(p, /id="sl-bu"/, 'filter kategori (slicer)');
    // mencentang SKU yang belum dibeli menambah pencapaian dan perkiraan insentif
    const c = panel(await jalan('.kj-filter>summary|.td-shc|.td[data-tk="A1010"]>summary|.td-sec[data-tk^="A1010"]>summary|[data-toko="A1010"][data-td="sku~FOKUS:BP-HC-02"]'));
    const naik = /class="td-sum"[^>]*>(\d+)\/(\d+) SKU \(\d+% sudah dibeli\) · 1 dicentang, perkiraan tambahan \+1\.000</.exec(c);
    assert.ok(naik, 'centang menambah pencapaian dan perkiraan: ' + (/class="td-sum"[^>]*>[^<]*/.exec(c) || [''])[0]);
    const q = panel(await jalan('.kj-filter>summary|#sl-flag>summary|[data-slc="flag"][value="COTC"]'));
    assert.match(q, /data-slc="flag" value="COTC" checked/);
    assert.match(q, /sudah dibeli\) menurut filter/, 'ringkasan ikut filter');
    assert.match(q, /<details class="td-sec"[^>]*hidden[^>]*><summary>SKU Fokus/, 'bagian flag lain disembunyikan');
    const f = /class="td-sum"[^>]*>(\d+)\/(\d+) SKU/.exec(q);
    assert.ok(+f[2] <= +awal[2] && +f[2] > 0, 'penyebut menyusut mengikuti flag: ' + awal[2] + ' menjadi ' + f[2]);
    const r = panel(await jalan('.kj-filter>summary|.td-shc|.td[data-tk="A1010"]>summary|.td-sec[data-tk^="A1010"]>summary|.td[data-tk="A1010"] [data-stok="BP-HC-01"]|.td[data-tk="A1010"] [data-itn="BP-HC-02"]'));
    assert.match(r, /data-stok="BP-HC-01" aria-expanded="true"/, 'ketuk stok DT membuka daftar kode');
    assert.match(r, /<div class="td-codes td-kd">/, 'daftar kode terbuka');
    assert.match(r, /data-itn="BP-HC-02" aria-expanded="true"/, 'ketuk intransit membuka shipment');
    assert.match(r, /<div class="td-codes td-itl">/, 'daftar shipment terbuka');
    noScroll(h);
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
});

test('Pintasan melayang: tombol kanan bawah membuka kartu berisi Kunjungan Toko, Ringkasan, Jasper Saya, Laporan', { skip }, async () => {
  const srv = await startServer(8894, 'light');
  try {
    const h = await dom(8894, click('#qnFab'));
    assert.match(h, /id="qnFab"[^>]*aria-expanded="true"/);
    assert.match(h, /id="qnCard"(?![^>]*hidden)/, 'kartu terbuka');
    assert.match(h, /id="qnScrim"(?![^>]*hidden)/, 'latar meredup');
    for (const l of ['Kunjungan Toko', 'Ringkasan', 'Jasper Saya', 'Laporan']) assert.match(h, new RegExp('class="qn-i"[^>]*>(?:(?!</button>).)*' + l));
    noScroll(h);
  } finally { srv.close(); }
});

test('Ringkasan akun salesman: Total DT memakai total seluruh DSR dari server, bukan hanya angka sendiri', { skip }, async () => {
  const srv = await startServer(8895, 'light');
  try {
    const h = await dom(8895, '', 390, '', 'dummy-kunj-sales');
    assert.match(h, /Posisi Anda dan Total DT/);
    assert.match(h, /6 DSR di DT ini/, 'kartu Total DT');
    assert.match(h, /<div>Penjualan SS Anda<b>/, 'angka utama di atas = milik salesman itu sendiri');
    assert.doesNotMatch(h, /Penjualan SS DT|Total 6 DSR di DT ini\./, 'bukan total DT');
    assert.match(h, /<td>Total DT<\/td>/, 'baris Total di Omset Harian = seluruh DT');
    assert.doesNotMatch(h, /Insentif 6 DSR/, 'insentif DT tidak ditampilkan ke salesman');
  } finally { srv.close(); }
});

test('Kunjungan Toko: filter channel dan hari PJP, ringkasan per flag dengan Rp dan jadi filter semua kartu', { skip }, async () => {
  const srv = await startServer(8895, 'light');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));
  const jalan = async steps => {
    const url = '/index.html?probe=1&fx=dummy-kunj-sales&hari=Jumat&tgl=2026-11-16' + click('[data-kf="semua"]' + (steps ? '|' + steps : '')) + '#kunj';
    return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + fs.mkdtempSync(path.join(prof,'scenario-')), '--window-size=390,1400', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8895' + url], { timeout: 90000, maxBuffer: 64 * 1024 * 1024 })).stdout;
  };
  try {
    const p = panel(await jalan(''));
    assert.match(p, /<details class="kj-dash"( open="")?>/, 'kartu centang dan ringkasan flag jadi satu');
    assert.match(p, /Semua toko · 12<\/em><strong>Rp 28\.000/, 'Ringkasan = Fokus 27.000 dan NPD dari norms 1.000');
    assert.match(p, /<b>NPD<\/b><span>Rp 1\.000/, 'NPD tanpa flag KPI tetap terlihat');
    assert.doesNotMatch(p, /class="kj-big"/, 'jangan bandingkan nominal aktual dengan maksimal dari daftar berbeda');
    assert.match(p, /data-sflag="FOKUS"[^>]*><span class="kj-fh"><b>SKU Fokus<\/b><span>Rp 27\.000 dari Rp [\d.]+ · \d+%<\/span>/, 'flag ber-Rp: didapat dari maksimal');
    assert.match(p, /data-sflag="COTC"[^>]*><span class="kj-fh"><b>COTC<\/b><span>\d+\/\d+ SKU masuk · \d+%<\/span>/, 'flag tanpa Rp: hanya jumlah SKU');
    assert.equal((p.match(/class="kj-seg"/g) || []).length, 3, '3 flag KPI');
    assert.match(p, /id="kjHr"/, 'filter hari PJP');
    const q = panel(await jalan('.kj-dash>summary|[data-sflag="COTC"]'));
    assert.match(q, /data-sflag="COTC" aria-pressed="true"/, 'ketuk flag di ringkasan');
    assert.match(q, /data-slc="flag" value="COTC" checked/, 'sama dengan dropdown Flag di filter');
    assert.match(q, /data-sflag="">Tampilkan semua flag<\/button>/, "ada tombol lepas filter flag");
    assert.doesNotMatch(q, /class="kj-big"/, "COTC tanpa Rp: angka besar Rp hilang");
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
});

test('To-do kunjungan: hapus semua centang lewat dua tahap konfirmasi, Batal membatalkan', { skip }, async () => {
  const srv = await startServer(8898, 'light');
  const jalan = async steps => {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));   // profil baru tiap jalan: centang tersimpan di HP
    const url = '/index.html?probe=1&fx=dummy-kunj-sales&hari=Jumat&tgl=2026-11-16' + click('#tab-kunj|[data-td^="tugas~stok"]|[data-td^="sku~"]' + (steps ? '|' + steps : ''));
    try { return panel((await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=390,1400', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8898' + url], { timeout: 90000, maxBuffer: 64 * 1024 * 1024 })).stdout); } finally { fs.rmSync(prof, { recursive: true, force: true }); }
  };
  try {
    const a = await jalan('');
    assert.match(a, /data-hps="1" aria-label="Hapus semua 2 centang">Hapus<\/button>/, 'tombol awal dengan jumlah centang');
    assert.doesNotMatch(a, /kj-hps/, 'belum ada konfirmasi');
    const b = await jalan('.kj-dash>summary|[data-hps="1"]');
    assert.match(b, /Hapus semua <b>2<\/b> centang di seluruh toko\?/, 'konfirmasi pertama');
    assert.match(b, /data-hps="2">Lanjut/);
    assert.doesNotMatch(b, /data-hps="do"/, 'belum bisa menghapus di tahap 1');
    const c = await jalan('.kj-dash>summary|[data-hps="1"]|[data-hps="2"]');
    assert.match(c, /<b>Yakin\?<\/b>/, 'konfirmasi kedua');
    assert.match(c, /data-hps="do">Ya, hapus semua/);
    const n = await jalan('.kj-dash>summary|[data-hps="1"]|[data-hps="2"]|[data-hps="0"]');
    assert.match(n, /data-hps="1"[^>]*>Hapus<\/button>/, 'Batal kembali ke tombol awal, centang utuh');
    const d = await jalan('.kj-dash>summary|[data-hps="1"]|[data-hps="2"]|[data-hps="do"]');
    assert.doesNotMatch(d, /data-hps/, 'tanpa centang tombol hilang');
    assert.match(d, /0\/4 tugas · 0 SKU dicentang/, 'semua centang terhapus');
    assert.doesNotMatch(d, /data-td="tugas~stok"[^>]*aria-pressed="true"/);
  } finally { srv.close(); }
});

test('Kunjungan Toko: Flag dan Kategori memakai dropdown centang beberapa, kosong = semua', { skip }, async () => {
  const srv = await startServer(8900, 'light');
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kj-prof-'));
  const jalan = async steps => {
    const url = '/index.html?probe=1&fx=dummy-kunj-sales&hari=Jumat&tgl=2026-11-16' + click('[data-kf="semua"]' + (steps ? '|' + steps : '')) + '#kunj';
    return panel((await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + fs.mkdtempSync(path.join(prof,'scenario-')), '--window-size=390,1400', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8900' + url], { timeout: 90000, maxBuffer: 64 * 1024 * 1024 })).stdout);
  };
  try {
    const a = await jalan('');
    assert.match(a, /<details class="po-sl" id="sl-flag"[^>]*><summary><span class="po-sl-l">Flag<\/span><b>Semua<\/b>/, 'bawaan: Semua');
    const b = await jalan('.kj-filter>summary|#sl-flag>summary|[data-slc="flag"][value="COTC"]|[data-slc="flag"][value="FOKUS"]');
    assert.match(b, /id="sl-flag"[\s\S]*?<b>2 dicentang<\/b>/, 'dua flag dicentang');
    assert.match(b, /data-slc="flag" value="COTC" checked/); assert.match(b, /data-slc="flag" value="FOKUS" checked/);
    assert.match(b, /Flag<\/span><b>2 dicentang/);
    const c = await jalan('.kj-filter>summary|#sl-flag>summary|[data-slc="flag"][value="COTC"]|[data-slall="flag"]|[data-slnone="flag"]');
    assert.match(c, /id="sl-flag"[^>]*><summary><span class="po-sl-l">Flag<\/span><b>Semua<\/b>/, 'Kosongkan kembali ke Semua');
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
});

test('rekap mengikuti rute, hasil kosong dan pemulihan pencarian', {skip}, async () => {
  const srv = await startServer(8890, 'light');
  try {
    const show = async steps => panel(await dom(8890, '&hari=Jumat' + click('#tab-kunj|' + steps),390,'','dummy-kunj-sales'));
    const kosong = await show('#kjQ|type:ZZZTIDAKADA');
    assert.match(kosong, /id="tdRekap" hidden/);
    assert.match(kosong, /id="kjTiles" hidden/);
    const pulih = await show('#kjQ|type:ZZZTIDAKADA|#kjClr');
    assert.match(pulih, /data-kf="hari" aria-pressed="true"/);
    assert.match(pulih, /Order minggu ini<\/div><div class="v">2 \/ 4</);
    assert.match(pulih, /<details class="kj-dash">/);
  } finally { srv.close(); }
});

test('pencarian menjangkau toko dalam dan luar rute sekaligus, nominal rute terpisah', {skip}, async () => {
  const srv = await startServer(8890,'light');
  try {
    const show = async steps => panel(await dom(8890,'&hari=Jumat'+click('#tab-kunj|#kjQ|type:ma'+steps),390,'','dummy-kunj-sales'));
    const h = await show('');
    assert.match(h,/Toko Permata/);
    assert.match(h,/Mini Makmur/);
    assert.match(h,/Hasil pencarian ·/);
    const r = await show('|#kjClr');
    assert.match(r,/Semua toko · 12<\/em><strong>Rp 28\.000/);
    assert.match(r,/Rute Jumat · 4 toko<\/em><strong>Rp 8\.000/);
  } finally {srv.close();}
});
