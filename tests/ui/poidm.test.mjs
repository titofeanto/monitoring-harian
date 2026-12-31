// Uji browser: halaman PO IDM. Kartu PO, ringkasan, filter, rincian baris, keadaan forbidden, tanpa gulir mendatar.
// Fixture dari kode server asli (npm run dummy): DT Sorong, 3 PO (lengkap, kurang, expired belum dikirim). Dilewati bila Chrome tidak ada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startServer } from './serve.mjs';
import { auditOne, PAGES } from './layout-audit.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const skip = !fs.existsSync(CHROME) && 'Chrome tidak ada';

async function dom(port, url, budget = 8000) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'po-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=1200,900', '--virtual-time-budget=' + budget, '--dump-dom', `http://localhost:${port}${url}`], { timeout: 90000, maxBuffer: 30e6 });
    return stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const text = h => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const cards = h => (h.match(/<article class="[^"]*\bpo-card\b/g) || []).length;
const summary = h => { const m = /<section class="card st-top">[\s\S]*?<\/section>/.exec(h); return m ? text(m[0]) : ''; };
const click = s => '&click=' + encodeURIComponent(s);

test('halaman termuat: menu PO IDM aktif, ringkasan per kategori, daftar hanya kategori terpilih', { skip }, async () => {
  const srv = await startServer(8841, 'light');
  try {
    const h = await dom(8841, '/po-idm.html?fx=dummy-poidm');
    assert.match(h, /<a[^>]*href="po-idm\.html"[^>]*aria-current="page"|<a[^>]*aria-current="page"[^>]*href="po-idm\.html"/);
    assert.equal(cards(h), 1, 'hanya kategori terpilih yang tampil');
    const s = summary(h);
    assert.match(s, /2 PO bisa dikirim/); assert.match(s, /Siap kirim 1\b/); assert.match(s, /Stok kurang 1\b/); assert.match(s, /PO Mati 1\b/);
    assert.match(text(h), /Stok per 16 Nov 2026/); assert.match(text(h), /Dummy Sorong/);
    assert.ok(!/id="__errs"/.test(h));
    assert.match(h, /id="poZip"[^>]*multiple|multiple[^>]*id="poZip"/);
    assert.doesNotMatch(h, /data-tab="master"/, 'tab Master hanya untuk pusat');
  } finally { srv.close(); }
});

test('filter Kurang menyisakan satu kartu (RHBQ90002)', { skip }, async () => {
  const srv = await startServer(8842, 'light');
  try {
    const h = await dom(8842, '/po-idm.html?fx=dummy-poidm' + click('.po-fbtn|#poFilter [data-f="kurang"]'));
    assert.equal(cards(h), 1);
    assert.match(h, /data-no="RHBQ90002"/);
    assert.match(h, /data-f="kurang"[^>]*aria-pressed="true"/);
  } finally { srv.close(); }
});

test('rincian kartu expired: Harga beda dan Belum dipetakan untuk baris non-Unilever, tombol kirim', { skip }, async () => {
  const srv = await startServer(8843, 'light');
  try {
    const h = await dom(8843, '/po-idm.html?fx=dummy-poidm' + click('[data-kp="mati"]|.po-card[data-no="RHBQ90003"] .po-tg'));
    const m = /<article class="[^"]*po-card[^"]*" data-no="RHBQ90003"[\s\S]*?<\/article>/.exec(h);
    assert.ok(m, 'kartu RHBQ90003 ada');
    const t = text(m[0]);
    assert.match(t, /PO Mati/);
    assert.match(t, /Harga beda/); assert.match(t, /PO lebih tinggi/);
    assert.match(t, /Belum dipetakan/); assert.match(t, /99999001/); assert.match(t, /BARANG NON UNILEVER DUMMY/);
    assert.match(t, /Benar, stok kosong/); assert.match(t, /Sudah kirim lengkap/); assert.match(t, /Sudah kirim sebagian/);
    assert.match(t, /Rp 209\.505/, 'harga DT format Rupiah');
    assert.doesNotMatch(t, /Batalkan konfirmasi/, 'batal hanya pusat');
  } finally { srv.close(); }
});

test('forbidden: pesan belum tersedia untuk DT Anda', { skip }, async () => {
  const srv = await startServer(8844, 'light');
  try {
    const h = await dom(8844, '/po-idm.html?fx=dummy-poidm-forbidden');
    assert.match(text(h), /belum tersedia untuk DT Anda/);
    assert.equal(cards(h), 0);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('layout: tanpa gulir mendatar di HP 390, iPad 820, laptop 1366', { skip }, async () => {
  const srv = await startServer(8845, 'light');
  try {
    const pg = PAGES.find(p => p.id === 'po-idm');
    assert.ok(pg, 'po-idm ada di PAGES');
    const runs = await Promise.all([[390, 844], [820, 1180], [1366, 900]].map(([w, h]) => auditOne(8845, pg, w, h, 'light')));
    for (const r of runs) {
      assert.equal(r.fail, undefined, r.w + ': ' + r.fail);
      assert.equal(r.hscroll, false, `${r.w}: gulir mendatar (${r.scrollWidth})`);
      assert.deepEqual(r.overflow, [], `${r.w}: elemen keluar layar`);
      assert.deepEqual(r.errs, [], `${r.w}: galat konsol`);
    }
  } finally { srv.close(); }
});

test('kategori PO, rekap loss, tab PO Mati dan Beda harga', { skip }, async () => {
  const srv = await startServer(8846, 'light');
  try {
    let h = await dom(8846, '/po-idm.html?fx=dummy-poidm');
    assert.match(h, /data-kp="siap" aria-pressed="true"/); assert.match(h, /data-no="RHBQ90001"/); assert.match(text(h), /sisa \d+ hari|hari terakhir/);
    assert.match(text(await dom(8846, '/po-idm.html?fx=dummy-poidm' + click('[data-kp="mati"]'))), /PO Mati · 1 RHBQ90003[\s\S]*Jawab/);
    assert.match(text(h), /Rekap loss/); assert.match(text(h), /Total loss Rp 0\b/); assert.match(text(h), /PO Mati belum dijawab 1 PO/);
    assert.match(h, /data-tab="mati"[^>]*>PO Mati \(1\)/); assert.match(h, /data-tab="harga"[^>]*>Beda harga \(1\)/);
    h = await dom(8846, '/po-idm.html?fx=dummy-poidm' + click('#poTabs [data-tab="mati"]'));
    const m = /<article class="rk po-mati" data-no="RHBQ90003"[\s\S]*?<\/article>/.exec(h);
    assert.ok(m, 'PO Mati RHBQ90003 tampil'); assert.match(text(m[0]), /Benar, stok kosong/);
    h = await dom(8846, '/po-idm.html?fx=dummy-poidm' + click('#poTabs [data-tab="harga"]'));
    assert.match(h, /<table class="po-tbl"/); assert.match(text(h), /RHBQ90003/); assert.match(text(h), /PO lebih tinggi/); assert.match(h, /data-act="x-harga"/);
    assert.ok(!/id="__errs"/.test(h));
    h = await dom(8846, '/po-idm.html?fx=dummy-poidm' + click('#poTabs [data-tab="harga"]|[data-act="x-harga"]|#poTabs [data-tab="po"]|[data-fold="rekap"]|[data-act="x-rekap"]'));
    assert.match(text(h), /File Excel diunduh/, 'ekspor berjalan tanpa galat'); assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('tab Belum dipetakan: tombol Petakan membuka form (barcode PO terisi), centang lalu Tandai Non ULI minta konfirmasi', { skip }, async () => {
  const srv = await startServer(8847, 'light');
  try {
    let h = await dom(8847, '/po-idm.html?fx=dummy-poidm' + click('#poTabs [data-tab="belum"]'));
    assert.match(h, /data-act="petakan"/); assert.match(h, /class="um-ck"/); assert.match(h, /id="umNon"[^>]*disabled/);
    h = await dom(8847, '/po-idm.html?fx=dummy-poidm' + click('#poTabs [data-tab="belum"]|[data-act="petakan"]'));
    const f = /<form class="po-mf"[\s\S]*?<\/form>/.exec(h);
    assert.ok(f, 'form mapping tampil'); assert.match(f[0], /id="pmSku"/); assert.match(f[0], /id="pmBc"[^>]*value="\d+"/); assert.match(text(f[0]), /Simpan mapping/);
    h = await dom(8847, '/po-idm.html?fx=dummy-poidm' + click('#poTabs [data-tab="belum"]|.um-ck|#umNon'));
    assert.match(text(h), /Tandai 1 PLU bukan barang Unilever\?/); assert.match(h, /data-act="um-ok"/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('slicer Tanggal PO, Jenis PO, dan No PO: sama bentuk, ada kolom cari, centang menyaring daftar', { skip }, async () => {
  const srv = await startServer(8848, 'light');
  try {
    const ids = h => [...h.matchAll(/<article class="[^"]*po-card[^"]*" data-no="([^"]+)"/g)].map(m => m[1]);
    let h = await dom(8848, '/po-idm.html?fx=dummy-poidm');
    assert.equal((h.match(/<details class="po-sl"/g) || []).length, 4, 'empat slicer seragam (bulan, tanggal, jenis, NO PO)');
    assert.equal((h.match(/class="po-slq"/g) || []).length, 4, 'kolom cari di tiap slicer');
    assert.match(text(h), /16 Nov 2026 \(terbaru\)/);
    assert.equal((h.match(/class="po-slc" data-sl="po"/g) || []).length, 3, '3 NO PO bisa dicentang');
    h = await dom(8848, '/po-idm.html?fx=dummy-poidm' + click('.po-fbtn|#sl-tg summary|#sl-tg .po-slc[value="2026-11-16"]'));
    assert.deepEqual(ids(h), ['RHBQ90002']); assert.match(text(h), /1 tanggal dicentang/);
    assert.equal((h.match(/class="po-slc" data-sl="po"/g) || []).length, 1, 'daftar NO PO ikut tanggal');
    h = await dom(8848, '/po-idm.html?fx=dummy-poidm' + click('.po-fbtn|#sl-po summary|#sl-po .po-slc[value="RHBQ90003"]'));
    assert.deepEqual(ids(h), ['RHBQ90003']); assert.match(text(h), /1 NO PO dicentang/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('rekap loss: daftar SKU perlu follow up dan tombol salin ringkasan; PO diedit diberi tanda', { skip }, async () => {
  const srv = await startServer(8849, 'light');
  try {
    const h = await dom(8849, '/po-idm.html?fx=dummy-poidm-loss' + click('[data-kp="selesai"]'));
    const fu = /<div class="po-fu">[\s\S]*?<\/button><\/div>/.exec(h);
    assert.ok(fu, 'blok follow up ada'); assert.match(text(fu[0]), /SKU perlu follow up/); assert.match(text(fu[0]), /1x loss · \d+ ctn · Rp/);
    assert.match(fu[0], /data-act="x-salin"/);
    assert.match(text(h), /Diedit 1x/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('jenis PO: umur bukan reguler/CMO diparkir untuk ditandai; pemenuhan reguler dan CMO terpisah; slicer jenis', { skip }, async () => {
  const srv = await startServer(8850, 'light');
  try {
    let h = await dom(8850, '/po-idm.html?fx=dummy-poidm-jenis');
    assert.match(h, /data-no="RHBQ90005"/, 'PO belum jelas jenisnya tampil');
    const buka = async no => (await dom(8850, '/po-idm.html?fx=dummy-poidm-jenis#po=' + no)).match(new RegExp('<article class="po-card[^"]*" data-no="' + no + '"[\\s\\S]*?</article>'))[0];
    const k5 = await buka('RHBQ90005');
    assert.match(k5, /data-act="jn-set" data-no="RHBQ90005" data-j="cmo"/); assert.match(text(k5), /Jenis PO\? umur \d+ hari/);
    assert.doesNotMatch(await buka('RHBQ90001'), /data-act="jn-set"/, 'PO reguler tidak ditanya jenis');
    assert.match(text(await buka('RHBQ90006')), /Ditandai manual: Non reguler lain/);
    assert.match(text(await dom(8850, '/po-idm.html?fx=dummy-poidm-jenis' + click('[data-kp="selesai"]'))), /RHBQ90004[\s\S]*?CMO, umur 1 hari/);
    const rk = /<div class="po-jr">[\s\S]*?<\/table>/.exec(h);
    assert.ok(rk, 'tabel pemenuhan per jenis ada');
    assert.match(text(rk[0]), /Reguler \d+ –/);                 // reguler belum ada PO final
    assert.match(text(rk[0]), /CMO 1 100%/);
    assert.match(text(h), /dari 6 PO · CMO 100%/);
    h = await dom(8850, '/po-idm.html?fx=dummy-poidm-jenis' + click('.po-fbtn|#sl-jn summary|#sl-jn .po-slc[value="cmo"]'));
    assert.deepEqual((h.match(/<article class="[^"]*\bpo-card\b[^"]*" data-no="([^"]+)"/g) || []).map(x => x.replace(/.*data-no="/, '').replace('"', '')), ['RHBQ90004']);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('rekap loss ikut filter (bulan, jenis); PO Non ULI disembunyikan bawaan, bisa ditampilkan, tidak masuk rekap', { skip }, async () => {
  const srv = await startServer(8856, 'light');
  try {
    const ids = h => [...h.matchAll(/<article class="[^"]*po-card[^"]*" data-no="([^"]+)"/g)].map(m => m[1]);
    let h = await dom(8856, '/po-idm.html?fx=dummy-poidm-jenis');
    assert.ok(!ids(h).includes('RHBQ90007'), 'PO Non ULI tersembunyi');
    assert.match(text(h), /Sembunyikan PO Non ULI \(1 PO tanpa barang Unilever\)/);
    assert.match(text(h), /Rekap loss Total loss Rp 0 · 0% dari 6 PO ·/);
    assert.match(text(h), /Bulan PO Semua bulan Centang semua \(1\) Kosongkan November 2026 6 PO terbit/);   // bulan yang isinya hanya PO Non ULI ikut tersembunyi
    h = await dom(8856, '/po-idm.html?fx=dummy-poidm-jenis' + click('.po-fbtn|#poHideNu|[data-kp="selesai"]'));
    assert.ok(ids(h).includes('RHBQ90007'), 'PO Non ULI tampil setelah centang dilepas');
    assert.match(text(h), /dari 6 PO ·/, 'Non ULI tetap tidak masuk rekap');
    h = await dom(8856, '/po-idm.html?fx=dummy-poidm-jenis' + click('.po-fbtn|#sl-jn summary|#sl-jn .po-slc[value="cmo"]'));
    assert.match(text(h), /dari 1 PO \(sesuai filter\)/);
    assert.match(text(h), /Mengikuti filter: jenis CMO/);
    h = await dom(8856, '/po-idm.html?fx=dummy-poidm-jenis' + click('.po-fbtn|#sl-bl summary|#sl-bl .po-slc[value="2026-11"]'));
    assert.match(text(h), /dari 6 PO \(sesuai filter\)/);
    assert.match(text(h), /Mengikuti filter: bulan November 2026/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('IDM 3 halaman: menu IDM, PO Monitoring tanpa tab Barkos', { skip }, async () => {
  const srv = await startServer(8857, 'light');
  try {
    const h = await dom(8857, '/po-idm.html?fx=dummy-poidm-stok');
    ['po-idm.html', 'idm-stok.html', 'idm-barkos.html'].forEach(f => assert.match(h, new RegExp('href="' + f.replace('.', '\\.') + '"'), 'menu ' + f));
    assert.match(text(h), /PO Monitoring/); assert.match(text(h), /Stock SKU Aktif/);
    assert.doesNotMatch(h, /data-tab="barkos"/, 'tab Barkos pindah ke halaman sendiri');
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('Stock SKU aktif: kondisi WC, status Y bawaan, satu kondisi tampil, drill tidak menyaring, dropdown menyaring', { skip }, async () => {
  const srv = await startServer(8858, 'light');
  try {
    const U = '/idm-stok.html?fx=dummy-poidm-stok';
    let h = await dom(8858, U);
    const rows = () => (h.match(/<li class="st-row /g) || []).length;
    const dipilih = () => (/data-sk="(\w+)" aria-pressed="true"/.exec(h) || [])[1];
    assert.match(h, /<a[^>]*href="idm-stok\.html"[^>]*aria-current="page"/); assert.ok(!/id="__errs"/.test(h));
    assert.ok(/id="poTabs"[^>]*hidden/.test(h)); assert.ok(/id="poHead"[^>]*hidden/.test(h));
    assert.equal(dipilih(), 'kosong'); assert.equal(rows(), 1, 'hanya satu kondisi tampil');
    assert.match(text(h), /2 dari 6 PLU perlu dijaga/); assert.match(text(h), /Jan–Sep 2026/);
    assert.match(text(h), /Data penjualan baru sampai September 2026, omzet IDM baru sampai Oktober 2026\. Closing November 2026 belum masuk/);
    assert.equal((h.match(/class="st-ingat"/g) || []).length, 1, 'satu pengingat saja');
    const bu = [...h.matchAll(/class="rk-n l0"[^>]*>[\s\S]*?<span class="rk-nm">([^<]+)<\/span><span class="rk-pc">([^<]+)</g)].map(m => m[1] + ' ' + m[2]);
    assert.deepEqual(bu, ['Foods 80%', 'Home Care 20%', 'Belum Terpetakan 0%']);
    h = await dom(8858, U + click('[data-fold="omzet"]|[data-rk="FOODS"]|[data-rk="FOODS / SAUS"]'));
    assert.match(h, /data-rk="FOODS \/ SAUS" aria-expanded="true"/); assert.match(text(h), /Merek Saus/);
    assert.equal(dipilih(), 'kosong', 'drill tidak mengubah daftar'); assert.equal(rows(), 1);
    assert.ok(!/data-rkb/.test(h) && !/Hapus filter/.test(text(h)), 'drill tidak memasang filter');
    assert.equal((h.match(/<details class="po-sl" id="sl-s/g) || []).length, 3, 'slicer BU, Kategori, Brand model centang');
    assert.ok(!/Update SKU Aktif/.test(text(h)), 'DT tidak melihat unggah');
    h = await dom(8858, U + click('.po-fbtn|#sl-scat summary|#sl-scat .po-slc[value="SAUS"]'));
    assert.match(text(h), /dari 2 PLU perlu dijaga/); assert.match(text(h), /1 dicentang/); assert.match(text(h), /Hapus filter/);
    h = await dom(8858, U + click('.po-fbtn|#sl-scat summary|#sl-scat .po-slc[value="SAUS"]|#sl-sbu summary|#sl-sbu .po-slc[value="HOME CARE"]'));
    assert.match(text(h), /dari 1 PLU perlu dijaga/, 'centang kategori di luar BU dilepas');
    h = await dom(8858, U + click('[data-sk="cek"]')); assert.match(text(h), /Barcode tidak cocok ke SKU DT/);
    h = await dom(8858, U + click('.po-fbtn|[data-st="N"]')); assert.equal(dipilih(), 'aman');
    h = await dom(8858, U + click('[data-sk="waspada"]')); assert.equal(dipilih(), 'waspada'); assert.equal(rows(), 1);
  } finally { srv.close(); }
});

test('Barkos: tren 12 minggu dengan target 5, Perlu kamu, Berulang 3x', { skip }, async () => {
  const srv = await startServer(8859, 'light');
  try {
    const h = await dom(8859, '/idm-barkos.html?fx=dummy-poidm-stok');
    assert.match(h, /<a[^>]*href="idm-barkos\.html"[^>]*aria-current="page"/);
    assert.ok(!/id="__errs"/.test(h));
    assert.equal((h.match(/<div class="bt-c/g) || []).length, 12);
    assert.equal((h.match(/<div class="bt-c over"/g) || []).length, 3, 'W39, W42, W46 di atas 5'); assert.match(text(h), /3 dari 12 minggu di atas target/);
    assert.match(text(h), /Target 5 barkos per minggu/); assert.match(text(h), /4 barkos di minggu 47/);
    const seg = /<section class="po-grp" id="bkIsi">[\s\S]*?<\/section>/.exec(h);
    assert.ok(seg, 'daftar Segera penuhi'); assert.match(text(h), /Sesuai target 5/);
    assert.match(seg[0], /data-act="po-go" data-no="RHBQ90002"/); assert.match(text(seg[0]), /Barang dummy PO aktif/); assert.match(text(seg[0]), /Berulang 3×/);
    assert.match(seg[0], /data-act="bk-salin"/);
  } finally { srv.close(); }
});

test('Stock SKU aktif: kode pusat melihat Update SKU Aktif kecil di kartu atas', { skip }, async () => {
  const f = new URL('./fixtures/tmp-stok-pusat.json', import.meta.url), d = JSON.parse(fs.readFileSync(new URL('./fixtures/dummy-poidm-stok.json', import.meta.url)));
  fs.writeFileSync(f, JSON.stringify(Object.assign(d, { peran: 'pusat', dts: [] })));
  const srv = await startServer(8861, 'light');
  try {
    const h = await dom(8861, '/idm-stok.html?fx=tmp-stok-pusat'), atas = h.match(/<section class="card st-top">[\s\S]*?<\/section>/g).find(x => /item-buka/.test(x));
    assert.match(atas, /data-act="item-buka"[\s\S]*Update SKU Aktif/); assert.ok(!/id="poItemBtn"/.test(atas), 'pilih file belum tampil sebelum diketuk');
    const b = await dom(8861, '/idm-stok.html?fx=tmp-stok-pusat' + click('[data-act="item-buka"]'));
    assert.match(text(b), /Terakhir diupdate 1 Des 2026, pukul 21\.30\. 7 PLU, 6 status Y\./); assert.match(b, /id="poItemBtn"/); assert.match(text(b), /Batal/);
    const c = await dom(8861, '/idm-stok.html?fx=tmp-stok-pusat' + click('[data-act="item-buka"]|[data-act="item-x"]'));
    assert.ok(!/id="poItemBtn"/.test(c) && /data-act="item-buka"/.test(c), 'Batal menutup panel');
  } finally { srv.close(); fs.rmSync(f, { force: true }); }
});

test('Barkos menyambung PO: email pengajuan (AAM / HO), centang; PO Monitoring menandai PO dan chip Barkos; tautan membuka kartu PO', { skip }, async () => {
  const srv = await startServer(8863, 'light');
  try {
    const U = '/idm-barkos.html?fx=dummy-poidm-stok';
    let h = await dom(8863, U + click('[data-bk="email"]')), em = /id="bkEm"[\s\S]*?<\/section>/.exec(h)[0];
    assert.match(text(em), /1 SKU barkos stok DT ready, PO belum ada/); assert.match(text(em), /Yth\. Bapak\/Ibu AAM/); assert.match(text(em), /Barang dummy stok ada, PLU 20000004/); assert.match(text(em), /Salin email \(1 SKU\)/);
    assert.match(em, /href="mailto:\?subject=Permohonan%20PO/);
    h = await dom(8863, U + click('[data-bk="email"]|[data-emk="ho"]')); assert.match(text(h), /Yth\. Bapak\/Ibu HO dan MD IDM/);
    h = await dom(8863, U + click('[data-bk="email"]|.bk-ck')); em = /id="bkEm"[\s\S]*?<\/section>/.exec(h)[0]; assert.match(text(em), /Salin email \(0 SKU\)/); assert.match(em, /data-act="em-salin" disabled/);
    h = await dom(8863, '/po-idm.html?fx=dummy-poidm-stok' + click('[data-kp="sebagian"]'));
    assert.match(h, /data-act="isi-stok" data-no="RHBQ90002"/, 'PO barkos punya tombol kirim'); assert.doesNotMatch(h, /data-fold="seg-po"/, 'kartu Segera penuhi hanya di halaman Barkos'); assert.match(h, /<span class="tag r">1 barkos<\/span>/);
    h = await dom(8863, '/po-idm.html?fx=dummy-poidm-stok' + click('.po-fbtn|[data-f="barkos"]')); assert.equal(cards(h), 1);
    h = await dom(8863, U + click('[data-act="po-go"]'), 12000);
    assert.match(h, /data-hal="po"/); assert.match(h, /class="po-card po-row open" data-no="RHBQ90002"/); assert.match(text(h), /Barkos W47, stok ready, berulang 3×/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('Intransit: kartu dan slicer shipment, Tunggu intransit di Barkos, + ctn intransit di Stock', { skip }, async () => {
  const srv = await startServer(8871, 'light');
  try {
    let h = await dom(8871, '/idm-barkos.html?fx=dummy-poidm-it');
    assert.ok(!/id="__errs"/.test(h));
    const it = /<section class="card st-card it-card"[\s\S]*?<\/section>/.exec(h);
    assert.ok(it, 'kartu intransit'); assert.match(text(it[0]), /1 dari 2 shipment dihitung, 8 ctn/);
    assert.match(it[0], /class="it-ck" value="4500000001" checked/); assert.match(it[0], /class="it-ck" value="4500000002">/);
    assert.match(it[0], /id="poItBtn"/);
    assert.match(h, /data-act="bk-xl"/);
    const tunggu = text(await dom(8871, '/idm-barkos.html?fx=dummy-poidm-it' + click('[data-bk="tunggu_it"]')));
    assert.match(tunggu, /Tunggu intransit · 1/); assert.match(tunggu, /Datang 24 Nov, stok DT kosong/); assert.match(tunggu, /intransit 4 ctn, shipment 4500000001, ETA 24 Nov/);
    h = await dom(8871, '/idm-barkos.html?fx=dummy-poidm-it' + click('[data-act="bk-xl"]'));
    assert.ok(!/id="__errs"/.test(h), 'ekspor Excel tanpa galat'); assert.match(text(h), /File Excel diunduh/);
    h = await dom(8871, '/idm-stok.html?fx=dummy-poidm-it' + click('[data-sk="kritis"]'));
    assert.ok(!/id="__errs"/.test(h));
    assert.match(text(h), /\+ 2 ctn intransit/); assert.match(text(h), /stok saja 2,2/);
  } finally { srv.close(); }
});

test('Intransit di PO Monitoring: baris kurang punya rincian shipment dan ETA, kartu memberi keterangan', { skip }, async () => {
  const srv = await startServer(8872, 'light');
  try {
    let h = await dom(8872, '/po-idm.html?fx=dummy-poidm-it' + click('[data-kp="sebagian"]'));
    assert.ok(!/id="__errs"/.test(h)); assert.match(text(h), /1 baris kurang ada di intransit, ETA paling awal 24 Nov \(setelah PO expired\)/);
    h = await dom(8872, '/po-idm.html?fx=dummy-poidm-it' + click('[data-kp="sebagian"]|.po-card[data-no="RHBQ90002"] .po-tg'));
    const it = /<details class="po-it">[\s\S]*?<\/details>/.exec(h);
    assert.ok(it, 'rincian intransit'); assert.match(text(it[0]), /Intransit 2 ctn/); assert.match(text(it[0]), /menutup sebagian/);
    assert.match(text(it[0]), /4500000001/); assert.match(text(it[0]), /ETA setelah PO expired/);
  } finally { srv.close(); }
});

test('PO revisi: kartu daftar jangan diproses, PO lama tanpa tombol kirim, pengganti menyebut PO lama', { skip }, async () => {
  const srv = await startServer(8851, 'light');
  try {
    const h = await dom(8851, '/po-idm.html?fx=dummy-poidm-revisi' + click('.po-card[data-no="RHBQ90001"] .po-tg'));
    const t = text(h);
    assert.match(t, /Diganti · 1 RHBQ90001 Diganti PO RHBQ90002\. Jangan diproses\. PO lama · Di luar SL Tutup/);
    assert.match(text(await dom(8851, '/po-idm.html?fx=dummy-poidm-revisi' + click('[data-kp="sebagian"]'))), /Pengganti PO RHBQ90001/);
    assert.match(t, /PO mati, sudah diganti PO/);
    assert.ok(!/data-act="lengkap" data-no="RHBQ90001"/.test(h), 'PO lama tanpa tombol kirim');
    assert.match(h, /data-act="ganti-salin"/);
    assert.match(t, /PO lama dan pengganti 1 pasangan · 1 di luar SL/);
    assert.match(h, /data-act="x-pasangan"/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('daftar panjang: lima per kategori; satu PO terbuka dan bisa ditutup dari tombolnya', { skip }, async () => {
  const f = new URL('./fixtures/tmp-po-banyak.json', import.meta.url), d = JSON.parse(fs.readFileSync(new URL('./fixtures/dummy-poidm.json', import.meta.url)));
  const asal = d.po.find(p => p.no_po === 'RHBQ90002');
  for (let i = 0; i < 12; i++) d.po.push(Object.assign({}, asal, { no_po: 'RHBQ91' + String(i).padStart(3, '0'), tgl_po: '2026-11-12', tgl_expired: '2026-11-26' }));
  fs.writeFileSync(f, JSON.stringify(d));
  const srv = await startServer(8873, 'light');
  try {
    const U = '/po-idm.html?fx=tmp-po-banyak', K = '[data-kp="kosong"]|';
    let h = await dom(8873, U + click('[data-kp="kosong"]'));
    assert.equal(cards(h), 5, 'tidak semua PO tampil sekaligus'); assert.match(text(h), /Tampilkan 5 lagi \(sisa \d+\)/);
    h = await dom(8873, U + click(K + '#poNormal')); assert.equal(cards(h), 10);
    const [a, b] = [...(await dom(8873, U + click('[data-kp="kosong"]'))).matchAll(/po-card po-row" data-no="([^"]+)"/g)].map(m => m[1]);
    h = await dom(8873, U + click(K + '.po-card[data-no="' + a + '"] .po-tg|.po-card[data-no="' + b + '"] .po-tg'));
    assert.deepEqual([...h.matchAll(/po-card po-row open" data-no="([^"]+)"/g)].map(m => m[1]), [b], 'hanya satu terbuka');
    assert.match(h, new RegExp('data-act="tutup-row" data-no="' + b + '"'));
    h = await dom(8873, U + click(K + '.po-card[data-no="' + a + '"] .po-tg|[data-act="tutup-row"]'));
    assert.doesNotMatch(h, /po-card po-row open/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); fs.rmSync(f, { force: true }); }
});

test('Daftar PO: tombol Excel mengikuti filter ada di toolbar', { skip }, async () => {
  const srv = await startServer(8847, 'light');
  try {
    const h = await dom(8847, '/po-idm.html?fx=dummy-poidm');
    assert.match(h, /data-act="x-daftar"[^>]*aria-label="Unduh Excel sesuai filter">Excel</);
  } finally { srv.close(); }
});

test('Daftar PO: Excel sesuai filter terbentuk tanpa galat (toast berhasil)', { skip }, async () => {
  const srv = await startServer(8848, 'light');
  try {
    const h = await dom(8848, '/po-idm.html?fx=dummy-poidm' + click('[data-act="x-daftar"]'));
    assert.match(h, /File Excel diunduh/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('Beda harga: kolom Efektif sejak menampilkan tanggal mulai berlaku harga DT', { skip }, async () => {
  const srv = await startServer(8849, 'light');
  try {
    const h = await dom(8849, '/po-idm.html?fx=dummy-poidm' + click('[data-tab="harga"]'));
    assert.match(h, /<th class="n">Efektif sejak<\/th>/);
    assert.doesNotMatch(h, /harga DT sejak/, 'tanggal pindah dari keterangan ke kolom sendiri');
  } finally { srv.close(); }
});

test('Barkos: filter PO seperti PO Monitoring (jenis, tanggal, NO PO), tiap PO ditulis jenisnya, hanya PO yang belum dikonfirmasi', { skip }, async () => {
  const srv = await startServer(8935, 'light');
  try {
    const U = '/idm-barkos.html?fx=dummy-poidm-stok';
    let h = await dom(8935, U);
    assert.match(h, /id="sl-jn"/); assert.match(h, /id="sl-tg"/); assert.match(h, /id="sl-bl"/); assert.match(h, /id="sl-po"/);
    assert.match(text(h), /PO RHBQ90002 \(Reguler\)/, 'jenis PO ikut di baris barkos');
    assert.match(text(h), /Hanya PO yang belum dikonfirmasi ikut/, 'PO terkonfirmasi tidak ditampilkan di Barkos');
    h = await dom(8935, U + click('[data-sl="jn"][value="cmo"]'));
    assert.doesNotMatch(text(/id="bkIsi"[\s\S]*?<\/section>/.exec(h) ? /id="bkIsi"[\s\S]*?<\/section>/.exec(h)[0] : h), /RHBQ90002/, 'filter CMO: PO reguler tidak muncul');
    assert.match(text(h), /Filter PO: jenis CMO/);
    h = await dom(8935, U + click('[data-sl="jn"][value="reguler"]'));
    assert.match(text(h), /PO RHBQ90002 \(Reguler\)/);
    assert.ok(!/id="__errs"/.test(h));
  } finally { srv.close(); }
});

test('Stock SKU aktif: tombol Excel di toolbar (bukan hanya di header) dan file terbentuk tanpa galat', { skip }, async () => {
  const srv = await startServer(8850, 'light');
  try {
    const h = await dom(8850, '/idm-stok.html?fx=dummy-poidm-stok');
    assert.match(h, /<button[^>]*data-act="st-x"[^>]*class="po-fbtn"|<button[^>]*class="po-fbtn"[^>]*data-act="st-x"/, 'tombol Excel di toolbar');
    const d = await dom(8850, '/idm-stok.html?fx=dummy-poidm-stok' + click('.po-fbtn[data-act="st-x"]'));
    assert.match(d, /File Excel diunduh/); assert.ok(!/id="__errs"/.test(d));
  } finally { srv.close(); }
});

test('IDM barcode alternatif: 8 menjadi 10, pintasan, pencarian barcode lain', { skip }, async () => {
  const server = await startServer(8879, 'light');
  const url = '/idm-stok.html?fx=dummy-idm-alt';
  try {
    const full = await dom(8879, url + click('#stLagi'));
    assert.equal((full.match(/class="st-row po-st"/g) || []).length, 10);
    assert.doesNotMatch(full, /id="stLagi"|id="__errs"/);
    const alt = await dom(8879, url + click('#stAlt'));
    assert.match(text(alt), /Kembali ke daftar stok/);
    assert.match(text(alt), /77 ctn 3 pcs/);
    assert.equal((alt.match(/class="st-row po-st"/g) || []).length, 1);
    const search = await dom(8879, url + click('#stQ|type:8999999638054'));
    assert.match(text(search), /Hasil pencarian · 1/);
    assert.match(text(search), /PLU 20117107 · stok 0 ctn/);
  } finally { server.close(); }
});

test('unggah PO: pratinjau dulu, tersimpan hanya setelah Simpan, bisa batal dan coba lagi saat gagal', { skip }, async () => {
  const srv = await startServer(8871, 'light');
  try {
    const h = await dom(8871, '/tests/ui/po-upload-frame.html', 14000), o = JSON.parse(/id="hasil">([\s\S]*?)<\/script>/.exec(h)[1]);
    assert.equal(o.galat, undefined); assert.deepEqual(o.errs, []);
    assert.equal(o.kirimSebelum, 0, 'belum ada kiriman sebelum Simpan'); assert.match(o.pratinjau, /1 PO siap disimpan, belum tersimpan\..*RHBQ00001/); assert.ok(o.fokus);
    assert.ok(o.batal, 'Batal tidak mengirim'); assert.ok(o.gagal, 'gagal: pratinjau tetap ada');
    assert.equal(o.kirim, 2); assert.equal(o.aksi, 'simpanPoIdm'); assert.deepEqual(o.po, ['RHBQ00001']); assert.equal(o.kode, 'F00000RBQ');
    assert.match(o.hasil, /1 PO baru, 0 sudah ada/); assert.ok(o.bersih);
  } finally { srv.close(); }
});
