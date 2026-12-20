// Hitungan Kunjungan Toko (assets/kunjungan-calc.js). Kalender Des 2026: 1 Des = Selasa.
// Minggu ISO 49 (1-6 Des), 50 (7-13), 51 (14-20), 52 (21-27), 53 (28-31).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
new Function('window', fs.readFileSync(new URL('../assets/kunjungan-calc.js', import.meta.url), 'utf8'))(win);
const C = win.MHKunjCalc;
const plain = v => JSON.parse(JSON.stringify(v));

test('minggu ISO dan minggu dalam bulan', () => {
  assert.equal(C.isoWeek('2026-12-01'), 49);
  assert.equal(C.isoWeek('2026-12-11'), 50);
  assert.equal(C.isoWeek('2026-12-31'), 53);
  assert.equal(C.isoWeek('2027-01-01'), 53);
  assert.deepEqual(C.weeksOfMonth('2026-12').map(w => [w.w, w.kerja]), [[49, 5], [50, 6], [51, 6], [52, 6], [53, 4]]);
  assert.equal(C.geserBulan('2026-01', -1), '2025-12');
  assert.equal(C.geserBulan('2026-12', -12), '2025-12');
});

test('jenis dari teks bebas', () => {
  assert.equal(C.jenisOf('Market Maker'), 'MM');
  assert.equal(C.jenisOf(' sku fokus '), 'FOKUS');
  assert.equal(C.jenisOf('banded'), 'BANDED');
  assert.equal(C.jenisOf('cotc'), 'COTC');
  assert.equal(C.jenisOf('lain'), '');
});

test('pasangan salesman: Senin dengan Kamis, dua arah', () => {
  assert.deepEqual(C.pasanganOf('21-22, 31:32; x-1, 5-5'), [['21', '22'], ['31', '32']]);
  assert.equal(C.geserHari('Senin', 3), 'Kamis');
  assert.equal(C.geserHari('Kamis', 3), 'Senin');
  assert.equal(C.geserHari('Sabtu', 3), 'Rabu');
  assert.equal(C.geserHari('Uncovered', 3), 'Uncovered');
  const nama = { 21: 'SALES A', 22: 'SALES B' };
  const pjp = {
    T1: [{ sm: 'SALES A', pjp: 'Senin', nama: 'Toko 1' }],
    T2: [{ sm: 'Sales B', pjp: 'Selasa', nama: 'Toko 2' }],
    T3: [{ sm: 'SALES A', pjp: 'Rabu' }, { sm: 'SALES B', pjp: 'Sabtu' }],
    T4: [{ sm: 'LAIN', pjp: 'Senin' }],
  };
  assert.equal(C.terapkanPasangan(pjp, [['21', '22']], k => nama[k] || ''), 2);
  assert.deepEqual(pjp.T1.map(x => [x.sm, x.pjp, !!x.bersama]), [['SALES A', 'Senin', true], ['SALES B', 'Kamis', true]]);
  assert.deepEqual(pjp.T2.map(x => [x.sm, x.pjp]), [['Sales B', 'Selasa'], ['SALES A', 'Jumat']]);
  assert.equal(pjp.T3.length, 2, 'toko yang sudah punya keduanya tidak digandakan');
  assert.ok(pjp.T3.every(x => x.bersama));
  assert.equal(pjp.T4.length, 1);
  assert.equal(C.terapkanPasangan(pjp, [['21', '99']], k => nama[k] || ''), 0, 'kode tanpa nama dilewati');
});

test('daftar SKU KPI: sub-type menang per jenis, type berlaku untuk semua sub-type', () => {
  const rows = [
    { jenis: 'COTC', ch: 'COSMETIC', bp: 'A' }, { jenis: 'COTC', ch: 'COSMETIC EXPERT', bp: 'B' },
    { jenis: 'NPD', ch: 'COSMETIC', bp: 'C' }, { jenis: 'NPD', ch: 'cosmetic', bp: 'C' },
    { jenis: 'BANDED', ch: 'COSMETIC', bp: 'D', sd: '2026-11-30' },
  ];
  const ex = C.daftarUntuk(rows, { ch: 'Cosmetic', sub: 'Cosmetic Expert' }, '2026-12-11');
  assert.deepEqual(ex.COTC.map(x => x.bp), ['B'], 'baris sub-type saja');
  assert.deepEqual(ex.NPD.map(x => x.bp), ['C'], 'tanpa sub-type: type, tanpa ganda');
  assert.deepEqual(ex.BANDED, [], 'sudah lewat berlaku_sd');
  const sd = C.daftarUntuk(rows, { ch: 'COSMETIC', sub: 'COSMETIC SD' }, '2026-12-11');
  assert.deepEqual(sd.COTC.map(x => x.bp), ['A']);
  assert.deepEqual(C.daftarUntuk(rows, { ch: 'COSMETIC', sub: '' }, '2026-11-01').BANDED.map(x => x.bp), ['D']);
});

const tx = (o, iso, g, sku = 'S1', bp = 'B1', q = 1) => ({ o, iso, g, sku, bp, q });

test('minggu belanja, status target 3, belum belanja minggu ini', () => {
  const toko = [{ kode: 'A', nama: 'Toko A', pjp: 'Senin' }, { kode: 'B', nama: 'Toko B' }, { kode: 'C', nama: 'Toko C' }, { kode: 'D', nama: 'Toko D' }];
  const rows = [
    tx('A', '2026-12-02', 100), tx('A', '2026-12-08', 50), tx('A', '2026-12-10', 10),
    tx('B', '2026-12-03', 100), tx('B', '2026-12-04', -100),          // retur penuh: minggu 49 nol, tidak dihitung
    tx('C', '2026-12-01', 100), tx('C', '2026-11-30', 100),            // bulan lain dilewati
    tx('X', '2026-12-01', 100),
  ];
  const r = C.hitung({ toko, tx: rows, tanggal: '2026-12-11' });
  const by = Object.fromEntries(r.map(x => [x.kode, x]));
  assert.equal(by.A.minggu, 2); assert.equal(by.A.mingguIni, true); assert.equal(by.A.terakhir, '2026-12-10');
  assert.equal(by.A.sisa, 3, 'minggu 51, 52, 53'); assert.equal(by.A.status, 'kejar');
  assert.equal(by.B.minggu, 0); assert.equal(by.B.terakhir, '2026-12-03', 'tanggal belanja terakhir dari faktur positif');
  assert.equal(by.B.sisa, 4); assert.equal(by.B.status, 'kejar');
  assert.equal(by.C.minggu, 1); assert.equal(by.D.minggu, 0); assert.equal(by.D.terakhir, '');
  // akhir bulan: 28 Des, minggu 53 tersisa satu
  const akhir = C.hitung({ toko: [{ kode: 'A' }, { kode: 'B' }, { kode: 'C' }], tanggal: '2026-12-28', tx: [
    tx('A', '2026-12-02', 1), tx('A', '2026-12-08', 1), tx('B', '2026-12-02', 1), tx('C', '2026-12-02', 1), tx('C', '2026-12-08', 1), tx('C', '2026-12-28', 1), tx('A', '2026-12-15', 1)] });
  assert.deepEqual(akhir.map(x => [x.kode, x.minggu, x.sisa, x.status]), [['A', 3, 1, 'aman'], ['B', 1, 1, 'gagal'], ['C', 3, 0, 'aman']]);
  const k = C.hitung({ toko: [{ kode: 'A' }], tanggal: '2026-12-28', tx: [tx('A', '2026-12-02', 1), tx('A', '2026-12-08', 1)] })[0];
  assert.equal(k.status, 'kritis', 'kurang 1, sisa 1');
  const p = C.perluDihubungi(r).map(x => x.kode);
  assert.deepEqual(p, ['D', 'C', 'B'], 'A sudah belanja minggu ini; terlama tidak belanja dulu');
  assert.deepEqual(plain(C.ringkas(r)), { toko: 4, mingguIni: 1, aman: 0, kritis: 0, gagal: 0, kejar: 4, belumBulanIni: 2 });
});

test('assortment toko: bulan ini vs rata-rata 3 bulan dan tahun lalu, kategori salesman saja', () => {
  const rows = [tx('A', '2026-12-02', 1, 'S1'), tx('A', '2026-12-03', 1, 'S2'), tx('A', '2026-12-03', 1, 'S3', 'B3', 2), tx('A', '2026-12-04', -1, 'S3', 'B3', -2), tx('A', '2026-12-05', 1, 'S4')];
  const trend = { A: { '2026-11': ['S1', 'S2', 'F1'], '2026-10': ['S1'], '2026-09': ['S1', 'S2', 'S5', 'S6'], '2025-12': ['S1', 'S2', 'S3', 'S4'] } };
  const skuOk = s => s[0] === 'S';
  const a = C.hitung({ toko: [{ kode: 'A' }], tx: rows, trend, skuOk, tanggal: '2026-12-11' })[0].asrt;
  assert.equal(a.now, 3, 'S3 retur penuh tidak dihitung');
  assert.equal(a.n3, 3); assert.equal(a.avg3, (2 + 1 + 4) / 3, 'F1 milik salesman lain tidak dihitung');
  assert.equal(a.naik3, true); assert.equal(a.ly, 4); assert.equal(a.naikLy, false);
  const kosong = C.hitung({ toko: [{ kode: 'Z' }], tx: [], tanggal: '2026-12-11' })[0].asrt;
  assert.deepEqual(plain(kosong), { now: 0, avg3: null, n3: 0, ly: null, naik3: null, naikLy: null });
});

test('SKU KPI per toko: sudah masuk bulan ini, kategori salesman saja', () => {
  const kpi = [{ jenis: 'COTC', ch: 'LOCAL MINIS', bp: 'B1' }, { jenis: 'COTC', ch: 'LOCAL MINIS', bp: 'B2' }, { jenis: 'COTC', ch: 'LOCAL MINIS', bp: 'Z9' }, { jenis: 'NPD', ch: 'LOCAL MINIS BIG', bp: 'B3' }];
  const r = C.hitung({ toko: [{ kode: 'A', ch: 'LOCAL MINIS', sub: 'LOCAL MINIS BIG' }], tx: [tx('A', '2026-12-02', 1, 'S1', 'B1'), tx('A', '2026-12-02', 1, 'S3', 'B3', 0)], kpi, bpOk: b => b[0] === 'B', tanggal: '2026-12-11' })[0];
  assert.equal(r.kpi.COTC.total, 2); assert.deepEqual(r.kpi.COTC.ada.map(x => x.bp), ['B1']); assert.deepEqual(r.kpi.COTC.kurang.map(x => x.bp), ['B2']);
  assert.deepEqual(r.kpi.NPD.kurang.map(x => x.bp), ['B3'], 'qty 0 belum masuk');
  assert.equal(r.kpi.BANDED.total, 0);
});

test('KPI Great Sales per salesman dari data harian: FOP, Banded (ambang SPM 0,8, Minis 0,7), Assortment (rata-rata 3 bulan x 1,15)', () => {
  const kpi = (tot, ada) => ({ BANDED: { total: tot, ada: Array.from({ length: ada }), kurang: [] } });
  const t = (o) => Object.assign({ minggu: 0, sub: 'LOCAL MINIS BIG', ch: 'LOCAL MINIS', kpi: kpi(0, 0), asrt: { now: 0, avg3: null } }, o);
  const L = [
    t({ minggu: 3, kpi: kpi(10, 7), asrt: { now: 12, avg3: 10 } }),                       // Minis 0,7 tercapai; 12 >= 11,5
    t({ minggu: 4, kpi: kpi(10, 6), asrt: { now: 11, avg3: 10 } }),                       // Minis 0,6 belum; 11 < 11,5
    t({ minggu: 2, sub: 'LOCAL SPM EC BIG', ch: 'LOCAL SPM', kpi: kpi(10, 7), asrt: { now: 5, avg3: 4 } }),   // SPM 0,7 belum (butuh 0,8); 5 < 4,6? tidak: 5 >= 4,6
    t({ minggu: 0, sub: 'LOCAL SPM EC BIG', ch: 'LOCAL SPM', kpi: kpi(10, 8), asrt: { now: 3, avg3: null } }), // SPM 0,8 tercapai; tanpa pembanding
    t({ minggu: 1 }),                                                                     // tanpa daftar banded
  ];
  const g = C.gsRingkas(L, {});
  assert.deepEqual(plain(g.fop), { n: 5, weekly: 2, pct: 0.4 });
  assert.deepEqual(plain(g.banded), { n: 4, hit: 2, pct: 0.5, sku: 40, skuAda: 28, skuPct: 0.7 }, 'persen SKU x toko = SKU banded terbeli / total SKU banded semua toko');
  assert.equal(g.asrt.tokoTarget, 3); assert.equal(g.asrt.tokoNaik, 2); assert.equal(g.asrt.aktual, 28); assert.equal(Math.round(g.asrt.target * 100) / 100, Math.round((10 + 10 + 4) * 1.15 * 100) / 100); assert.equal(g.asrt.tanpaPembanding, 2);
  const kosong = C.gsRingkas([], {});
  assert.deepEqual(plain([kosong.fop.pct, kosong.banded.pct, kosong.asrt.pct]), [null, null, null]);
  assert.equal(C.gsRingkas([t({ minggu: 2 })], { fop: 2 }).fop.weekly, 1, 'minggu order bisa diatur lewat CONFIG fop_weekly');
});

test('hari menurut WIT dan rute hari ini', () => {
  assert.equal(C.hariWit(Date.UTC(2026, 11, 11, 14, 59)), 'Jumat');   // 23.59 WIT
  assert.equal(C.hariWit(Date.UTC(2026, 11, 11, 15, 0)), 'Sabtu');    // 00.00 WIT
  assert.equal(C.hariWit(Date.UTC(2026, 11, 13, 2, 0)), 'Minggu');
  const l = [{ nama: 'B', pjp: 'Jumat' }, { nama: 'A', pjp: ' Jumat ' }, { nama: 'C', pjp: 'Senin' }, { nama: 'D', pjp: '' }];
  assert.deepEqual(C.ruteHari(l, 'Jumat').map(x => x.nama).sort(), ['A', 'B']);
  assert.deepEqual(C.ruteHari(l, 'Minggu'), []);
});

test('Banded: bulan sebelumnya dalam kuartal yang sama diambil dari trend (item.lalu), jenis lain tidak', () => {
  const kpi = [{ jenis: 'BANDED', ch: 'LOCAL SPM', bp: 'b1', nama: 'B1' }, { jenis: 'BANDED', ch: 'LOCAL SPM', bp: 'b2', nama: 'B2' }, { jenis: 'MM', ch: 'LOCAL SPM', bp: 'b1', nama: 'B1' }];
  const trend = { T1: { '2026-09': ['p1'], '2026-10': ['p1', 'zz'], '2026-11': ['p1', 'p2'], '2026-12': ['p2'] } };
  const r = C.hitung({ toko: [{ kode: 'T1', nama: 'A', ch: 'LOCAL SPM', sub: '' }], tx: [], kpi, trend, tanggal: '2026-12-19', trendBp: s => ({ p1: ['b1'], p2: ['b2'] })[s] || [] });
  const l = plain(r[0].kpi.BANDED.ada);
  assert.deepEqual(plain(r[0].kpi.BANDED.kurang), [], 'sudah dibeli di kuartal ini tidak dikejar lagi');
  assert.deepEqual(l.map(x => [x.bp, x.lalu]), [['b1', ['2026-10', '2026-11']], ['b2', ['2026-11']]], 'September (kuartal lain) dan Desember (bulan data, dari extract) tidak dihitung');
  assert.equal(r[0].kpi.MM.kurang[0].lalu, undefined);
});

test('infoSku: barcode SKU berstok didahulukan, maksimum 3, stok dan intransit sebagai teks', () => {
  const bc = [{ sku: 'a', bc: '111' }, { sku: 'b', bc: '222' }];
  const stok = { ada: true, skus: [{ ctn: 2.5 }], itCtn: 3, itEta: '2026-12-22', rinci: [{ sku: 'b', ctn: 2.5, it: {} }] };
  assert.deepEqual(plain(C.infoSku(bc, stok, true)), { bc: '222', stok: '2,5 karton', it: '3 karton', eta: '2026-12-22' });
  assert.deepEqual(plain(C.infoSku(bc, undefined, true)), { bc: '111, 222', stok: 'kosong', it: 'tidak ada', eta: '' });
  assert.equal(C.infoSku(['1', '2', '3', '4'].map(x => ({ sku: x, bc: x })), undefined, false).bc, '1, 2, 3 (+1 lain)');
  assert.equal(C.infoSku(undefined, undefined, false).bc, '');
});
