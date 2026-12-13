// Laporan sore tahap 1: data "hari ini" per salesman dan blok laporan. Angka dihitung tangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const win = {};
const load = f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} });
['util.js', 'app.js', 'lap.js'].forEach(load);
const M = win.MonitoringHarian, L = win.MHLap;

const H = ['Salesman', 'Sub_division', 'GSV', 'Outlet', 'Outlet Name', 'SubChannel', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate'];
const R = (sm, gsv, o, sku, qty, tgl) => [sm, 'HOME CARE', gsv, o, 'Toko ' + o, 'LOCAL SUPERMARKET', sku, qty, tgl];
const payload = dms => ({ config: { dt_kode: 'D01', dt_nama: 'Dummy', periode: '2026-11' }, tabs: {
  DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['101', 'Andi', 'GT'], ['102', 'Budi', 'GT']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_hc'], ['2026-11', '101', 1000000], ['2026-11', '102', 500000]],
  MASTER_PRODUK: [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack'], ['7001', 'BP-A', 'HOME CARE', 'Sabun A'], ['7002', 'BP-B', 'HOME CARE', 'Sabun B'], ['7003', 'BP-C', 'HOME CARE', 'Bukan Fokus']],
  SKU_FOKUS: [['channel', 'LEVEL-9'], ['LOCAL SUPERMARKET', 'BP-A'], ['LOCAL SUPERMARKET', 'BP-B']],
  OUTLET_MASTER: [['Outlet Code', 'Outlet Name', 'Salesman', 'PJP Day', 'Outlet Type Desc'], ['A1', 'Toko A1', 'Andi', 'Monday', 'LOCAL SUPERMARKET'], ['A2', 'Toko A2', 'Andi', 'Monday', 'LOCAL SUPERMARKET'], ['B1', 'Toko B1', 'Budi', 'Monday', 'LOCAL SUPERMARKET']],
  DMS_EXTRACT: [H, ...dms],
} });
const DMS = [
  R('101', 100000, 'A1', '7001', 5, '2026-11-02'),
  R('101', 200000, 'A1', '7002', 3, '2026-11-17'),
  R('101', 50000, 'A1', '7003', 2, '2026-11-17'),
  R('101', 70000, 'A2', '7001', 4, '2026-11-17'),
  R('101', -70000, 'A2', '7001', -4, '2026-11-17'),   // retur penuh hari yang sama
  R('102', 90000, 'B1', '7001', 1, '2026-11-10'),
];
const model = M.buildModel(payload(DMS)), andi = model.dsrList[0], budi = model.dsrList[1];
const rank = { bulan: '2026-11', total: { belumCukup: [], rows: [
  { kode: '101', dt_kode: 'D99', kpi: { banded: { hit: 99, n: 99, pct: 1, target: 0.5, tanpaData: false } } },
  { kode: '101', dt_kode: 'D01', kpi: { banded: { hit: 3, n: 10, pct: 0.3, target: 0.74, tanpaData: false }, fop: { weekly: 9, n: 10, pct: 0.9, target: 0.8, tanpaData: false } } },
] } };
const x = o => Object.assign({ model, d: andi, rank, rankStatus: 'ok', hariIni: '2026-11-17' }, o);

test('hari: toko belanja tanggal data terakhir dan SKU Fokus bersih > 0', () => {
  assert.deepEqual(andi.hari.toko, [{ kode: 'A1', nama: 'Toko A1', omset: 250000 }]);
  assert.deepEqual(andi.hari.fokus, [{ kode: 'A1', toko: 'Toko A1', sku: 'Sabun B' }]);
  assert.deepEqual(budi.hari, { toko: [], fokus: [] });
});

test('laporan salesman: penjualan, Banded dan FOP terhadap target, SKU Fokus, DT lain tidak ikut', () => {
  const t = L.teks(L.blokSales(x()));
  assert.match(t, /Andi/);
  assert.match(t, /Omset: Rp 250\.000/);
  assert.match(t, /Capaian: 35 %/);            // (100+200+50+70-70)/1000 = 350/1000
  assert.match(t, /Toko belanja hari ini: 1/);
  assert.match(t, /Banded: 30 % \(3 dari 10 toko, target 74 %\)/);
  assert.match(t, /Weekly FOP: 90 % \(9 dari 10 toko, target 80 %\)/);
  assert.match(t, /Toko A1: 1 SKU \(Sabun 1\)/, 'SKU Fokus diringkas per merek, bukan daftar nama panjang');
  assert.ok(!/99 dari|NaN|undefined|Bukan Fokus/.test(t), t);
  assert.ok(!/bukan hari ini/.test(t));
});

test('salesman tanpa faktur hari itu, Ranking gagal, data lama', () => {
  const t = L.teks(L.blokSales(x({ d: budi, rank: null, rankStatus: 'gagal', hariIni: '2026-11-19' })));
  assert.match(t, /Toko belanja hari ini: 0/);
  assert.match(t, /Banded.*belum ada/);
  assert.match(t, /bukan hari ini/);
  assert.ok(!/NaN|undefined/.test(t), t);
});

test('laporan Supervisor merekap semua salesman', () => {
  const t = L.teks(L.blokSpv(x()));
  assert.match(t, /Supervisor/);
  assert.match(t, /Omset: Rp 250\.000/);
  assert.match(t, /Capaian: 29 % \(Rp 440\.000 dari Rp 1,5 Jt/);
  assert.match(t, /Andi[\s\S]*Budi/);
  assert.match(t, /Budi.*0 toko/);
  assert.match(t, /Budi.*Banded belum ada/);
  assert.ok(!/NaN|undefined/.test(t), t);
});

test('pilih bagian: hanya bagian yang dicentang, judul selalu ikut', () => {
  const t = L.teks(L.pilih(L.blokSales(x()), new Set(['fokus'])));
  assert.match(t, /Laporan · Andi/); assert.match(t, /SKU Fokus terdistribusi hari ini: 1/);
  assert.ok(!/Penjualan|Toko belanja|Banded/.test(t), t);
  const s = L.teks(L.pilih(L.blokSpv(x()), new Set(['fop'])));
  assert.match(s, /Weekly FOP/); assert.ok(!/Banded|Per salesman|SKU Fokus/.test(s), s);
  assert.deepEqual(L.ISI.saya.map(i => i[0]), ['jual', 'toko', 'dist', 'fokus', 'tugas']);
});

load('p6-calc.js');
const P6 = { hari_ini: '2026-12-02', kategori: [{ k: 'sabun', label: 'Skin Cleansing', target: 33 }, { k: 'odol', label: 'Toothpaste', target: 50 }],
  kendala: [{ k: 'nego_pic', label: 'Perlu nego dengan PIC toko' }], toko: [{ id: 'T1', nama: 'SUPER SATU' }],
  penilaian: [
    { toko_id: 'T1', kategori: 'sabun', skor: 3, product: true, pack: true, price: false, placement: false, preposition: true, promo: false, kendala: 'nego_pic', file_id: 'R1' },
    { toko_id: 'T1', kategori: 'odol', skor: 6, product: true, pack: true, price: true, placement: true, preposition: true, promo: true, kendala: '' }],
  tugas: [
    { toko_id: 'T1', kategori: 'sabun', penerima_jenis: 'salesman', penerima_nama: 'andi', batas: '2026-12-01T10:00:00', dibuat_pada: '2026-11-30T10:00:00', before: 'F1', after: '', after_pada: '' },
    { toko_id: 'T1', kategori: 'odol', penerima_jenis: 'sba', penerima_nama: 'Rina', batas: '2026-12-03T10:00:00', dibuat_pada: '2026-12-02T10:00:00', before: 'F2', after: 'F3', after_pada: '2026-12-02T15:00:00' },
    { toko_id: 'T1', kategori: 'odol', penerima_jenis: 'sba', penerima_nama: 'Lama', batas: '2026-11-20T10:00:00', dibuat_pada: '2026-11-19T10:00:00', before: 'F4', after: 'F5', after_pada: '2026-11-19T15:00:00' }] };

test('laporan Supervisor: 6P per toko dan tugas hari ini; salesman hanya tugasnya', () => {
  const t = L.teks(L.blokSpv(x({ p6: P6, p6Status: 'ok', sekarang: '2026-12-02T16:00:00' })));
  assert.match(t, /Penilaian 6P hari ini: 1 toko/);
  assert.match(t, /SUPER SATU: 4,5\/6 \(2 dari 2 kategori dinilai, 1 kategori 6\/6\)/);
  assert.match(t, /- Skin Cleansing 3\/6: Price, Placement, Promo\. Kendala: Perlu nego dengan PIC toko/);
  assert.match(t, /Tugas perombakan: 1 selesai, 1 terlambat, 0 berjalan/);
  assert.ok(!/Lama/.test(t), 'tugas selesai hari lain tidak ikut');
  const bs = L.blokSpv(x({ p6: P6, p6Status: 'ok', sekarang: '2026-12-02T16:00:00' }));
  assert.equal(bs.filter(b => b.t === 'foto').length, 1);
  assert.deepEqual(bs.filter(b => b.t === 'grid').map(b => b.items), [[{ id: 'R1', label: 'Skin Cleansing 3/6', kurang: true }]], 'foto rak Supervisor ikut laporan');
  const s = L.teks(L.blokSales(x({ p6: P6, p6Status: 'ok', sekarang: '2026-12-02T16:00:00' })));
  assert.match(s, /Tugas dari Supervisor: 0 selesai, 1 terlambat, 0 berjalan/); assert.ok(!/Rina/.test(s));
  assert.match(L.teks(L.blokSpv(x({ p6: null, p6Status: 'gagal' }))), /Penilaian 6P: belum ada[\s\S]*Tugas perombakan: belum ada/);
});

test('Laporan harian grup: ringkasan DT, per salesman, per BU, teks dan blok', () => {
  const z = { t: 0, a: 0 };
  const d = (nama, t, a, hari, bu) => ({ nama, ss: { target: t, aktual: a, omsetHariIni: hari, omsetKemarin: a - hari, bu }, asrt: { ada: true, target: 10, aktual: 4 }, eco: { pjp: 20, tx: 10 }, hari: { toko: [], fokus: [] } });
  const model = { dt: { nama: 'DT Alfa' }, lastUploadDate: '2026-12-11', hkTotal: 26, hkRun: 11, hkLeft: 15, dsrList: [
    d('Andi', 1000e6, 600e6, 50e6, { bw: { t: 100e6, a: 50e6 }, pc: { t: 400e6, a: 300e6 }, hc: { t: 300e6, a: 150e6 }, fo: { t: 200e6, a: 100e6 } }),
    d('Budi', 500e6, 100e6, 5e6, { bw: z, pc: { t: 500e6, a: 100e6 }, hc: z, fo: z })] };
  const blok = L.blokHarian({ model, hariIni: '2026-12-11' }), t = L.teks(blok);
  assert.equal(blok[0].t, 'judul'); assert.equal(blok[0].logo, true);
  const hero = blok.find(b => b.t === 'hero');
  assert.equal(Math.round(hero.p * 100), 47, '700/1500 = 47%');          // (600+100)/(1000+500)
  assert.match(hero.sub, /700 Jt dari 1,5 M, kurang 800 Jt/);
  assert.deepEqual(hero.stat.map(x => x[1]), ['11 dari 26', '15 hari', '53,3 Jt']);   // 800 Jt / 15 hari
  const tabel = blok.filter(b => b.t === 'tabel');
  assert.equal(tabel.length, 2, 'per salesman dan per BU');
  assert.deepEqual(tabel[0].baris.map(r => r.c[0]), ['Andi', 'Budi']);
  assert.equal(tabel[0].baris[1].bad, true, 'Budi 20% di bawah timegone 42%');
  assert.equal(tabel[0].baris[0].bad, false);
  assert.deepEqual(tabel[0].baris[0].c, ['Andi', '1 M', '600 Jt', '60 %', '50 Jt', 'OK'], 'Andi: 50 Jt >= kebutuhan 450 Jt / 15 hari = 30 Jt');
  assert.deepEqual(tabel[0].baris[1].c.slice(4), ['5 Jt', 'Kurang'], 'Budi: 5 Jt < 405 Jt / 15 = 27 Jt');
  assert.equal(tabel[0].baris[1].badC, true); assert.equal(tabel[0].baris[0].badC, false);
  assert.match(tabel[0].baris[0].s, /Kebutuhan hari ini 30 Jt · Assortment 40 % · ECO 50 %/);
  assert.deepEqual(tabel[0].total.c, ['Total DT', '1,5 M', '700 Jt', '47 %', '55 Jt', 'Kurang'], 'total: 55 Jt < 855 Jt / 15 = 57 Jt');
  assert.deepEqual(hero.stat2.map(z => z[1]), ['55 Jt', '57 Jt', 'Kurang 2 Jt']); assert.equal(hero.stat2[2][2], true); assert.equal(hero.judul2, 'Hari ini');
  assert.ok(tabel[1].baris.length >= 3);
  assert.ok(!/NaN|undefined|Infinity/.test(t), t); assert.match(t, /Capaian SS DT \(MTD\): 47 %/); assert.match(t, /Hari ini\*\nOmset 55 Jt · Kebutuhan 57 Jt · Status Kurang 2 Jt/); assert.match(t, /Total DT/);
  assert.equal(blok.at(-1).t, 'kaki');
  assert.ok(!/bukan hari ini/.test(t));
  const hanya = L.pilih(blok, new Set(['ringkas']));
  assert.ok(!hanya.some(b => b.t === 'tabel') && hanya.some(b => b.t === 'hero'), 'bagian bisa dipilih');
});

test('laporan salesman: MTD dan hari ini dengan tanda OK atau Kurang; alasan Banded dan FOP kosong jelas', () => {
  const m2 = Object.assign({}, model, { hkLeft: 10 });
  const ok = L.teks(L.blokSales(x({ model: m2 })));
  assert.match(ok, /Bulan berjalan \(MTD\)/); assert.match(ok, /\*Hari ini\*/);
  // Andi: target 1 Jt, kemarin 100 rb -> kebutuhan (1 Jt - 100 rb)/10 = 90 rb; hari ini 250 rb -> OK
  assert.match(ok, /Status: OK \(Di atas kebutuhan harian\)/); assert.match(ok, /Kebutuhan hari ini Rp 90\.000/);
  const kurang = L.teks(L.blokSales(x({ model: Object.assign({}, model, { hkLeft: 1 }) })));
  assert.match(kurang, /Status: Kurang Rp 650\.000/);                  // kebutuhan 900 rb, omset 250 rb
  const tanpa = L.teks(L.blokSales(x({ rank: { bulan: '2026-11', total: { belumCukup: [], rows: [] } } })));
  assert.match(tanpa, /Banded: belum ada \(salesman belum punya toko di data bulan ini\)/);
  const rk = (toko, alasan, kpi) => ({ bulan: '2026-11', toko, dts: [{ kode: 'D01', alasan }], total: { belumCukup: [], rows: kpi ? [{ kode: '101', dt_kode: 'D01', kpi }] : [] } });
  const tanpaBanded = L.teks(L.blokSales(x({ rank: rk('pilihan', ['daftar_banded_kosong', 'tanpa_toko_pilihan'], { banded: { n: 0, tanpaData: true }, fop: { n: 0, tanpaData: true } }) })));
  assert.match(tanpaBanded, /Banded \(toko pilihan HO\): belum ada \(daftar SKU Banded belum diupload\)/);
  assert.match(tanpaBanded, /Weekly FOP \(toko pilihan HO\): belum ada \(belum ada toko ditandai remark di Outlet Master\)/);
  const adaSemua = L.teks(L.blokSales(x({ rank: rk('semua', [], { banded: { n: 10, hit: 5, pct: 0.5, target: 0.8 }, fop: { n: 10, weekly: 4, pct: 0.4, target: 0.8 } }) })));
  assert.match(adaSemua, /Banded \(semua outlet\): 50 %/); assert.match(adaSemua, /Weekly FOP \(semua outlet\): 40 %/);
  assert.ok(!/hitungan JJ/.test(adaSemua));
  const kosongSemua = L.teks(L.blokSales(x({ rank: rk('semua', [], { banded: { n: 0, tanpaData: true }, fop: { n: 0, tanpaData: false } }) })));
  assert.match(kosongSemua, /Banded \(semua outlet\): belum ada \(belum ada toko dengan daftar Banded\)/);
  assert.match(kosongSemua, /Weekly FOP \(semua outlet\): belum ada \(belum ada toko atas nama salesman ini\)/);
  assert.match(L.teks(L.blokSales(x({ rank: null, rankStatus: 'gagal' }))), /Banded: belum ada \(gagal dimuat/);
});
