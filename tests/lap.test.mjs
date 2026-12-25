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
  assert.match(t, /Toko belanja 17 Nov 2026: 0/);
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
  assert.match(t, /Penilaian 6P 2 Des 2026: 1 toko/);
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

test('laporan salesman: MTD dan hari ini dengan tanda OK atau Kurang; alasan Banded dan FOP kosong jelas', () => {
  const m2 = Object.assign({}, model, { hkLeft: 10, hkBeforeData: model.hkTotal - 10, hkThroughData: model.hkTotal - 9 });
  const ok = L.teks(L.blokSales(x({ model: m2 })));
  assert.match(ok, /Bulan berjalan \(MTD\)/); assert.match(ok, /\*Hari ini\*/);
  // Andi: target 1 Jt, kemarin 100 rb -> kebutuhan (1 Jt - 100 rb)/10 = 90 rb; hari ini 250 rb -> OK
  assert.match(ok, /Status: OK \(Di atas kebutuhan harian\)/); assert.match(ok, /Kebutuhan hari ini Rp 90\.000/);
  const kurang = L.teks(L.blokSales(x({ model: Object.assign({}, model, { hkLeft: 1, hkBeforeData: model.hkTotal - 1, hkThroughData: model.hkTotal }) })));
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

const z0 = { t: 0, a: 0 }, buKosong = { bw: z0, pc: z0, hc: z0, fo: z0 };
const dsrH = (nama, kode, t, a, hari, as, eco, kunj, bu) => ({ kode, nama, ss: { target: t, aktual: a, omsetHariIni: hari, omsetKemarin: a - hari, bu: bu || buKosong }, asrt: { ada: !!as, target: as ? as[1] : 0, aktual: as ? as[0] : 0, e2eA: as ? as[2] || 0 : 0, e2eT: as ? as[3] || 0 : 0, e2sA: as ? as[4] || 0 : 0, e2sT: as ? as[5] || 0 : 0 }, eco: { pjp: eco[1], tx: eco[0] }, kunj, hari: { toko: [], fokus: [] } });
const kjH = (nama, mingguIni, status) => ({ nama, mingguIni, minggu: mingguIni ? 1 : 0, status, terakhir: '2026-12-10', kpi: {} });
const TIER3 = { bawah: 0.95, achieve: 0.97, juara: 0 };   // brief Jasper SSV: Achieve 97%, Batas bawah 95%, tanpa Juara

test('Laporan harian grup: tangga tier, tier terdekat, kekurangan dan usaha per hari', () => {
  const T = L.tangga(TIER3, 900, 1000, 15, false);
  assert.deepEqual(T.map(r => [r.nama, r.target, r.kurang, r.ok]), [['Batas bawah', 950, 50, false], ['Achieve', 970, 70, false]], 'Juara 0 = tidak ada');
  assert.equal(Math.round(T[0].perHari * 100) / 100, 3.33, '50 / 15 hari kerja');
  const lewat = L.tangga(TIER3, 960, 1000, 15, false);
  assert.deepEqual(lewat.map(r => r.ok), [true, false]); assert.equal(lewat[0].perHari, null, 'tier tercapai tidak dikejar lagi');
  assert.deepEqual(L.tangga({ bawah: 0.7 }, 3, 10, 4, true).map(r => [r.target, r.kurang]), [[7, 4]], 'lines dibulatkan ke atas');
  assert.deepEqual(L.tangga(null, 1, 1, 1, false), []); assert.deepEqual(L.tangga({ bawah: 0.95 }, 1, 0, 1, false), [], 'tanpa target tidak ada tangga');
});

test('Laporan harian grup: tiga gambar berupa tabel, tiap target punya kekurangan dan effort per hari', () => {
  load('kunjungan-calc.js');
  const model = { dt: { nama: 'DT Alfa' }, lastUploadDate: '2026-12-13', hkTotal: 26, hkRun: 11, hkLeft: 15,
    rules: { comps: [{ id: 'ss', tipe: 'ss_total', dsr: [], tiers: TIER3 }, { id: 'a', tipe: 'asrt', dsr: [], tiers: { bawah: 0.7, achieve: 0.9, juara: 1.1 } }, { id: 'e', tipe: 'eco', dsr: [], tiers: { bawah: 0.95, achieve: 1, juara: 1 } }] },
    dsrList: [dsrH('Andi', '1', 1000e6, 600e6, 10e6, [4, 10, 3, 6, 1, 4], [10, 20], [kjH('Toko A', true, 'aman'), kjH('Toko B', false, 'kritis')]), dsrH('Budi', '2', 500e6, 480e6, 10e6, [12, 10, 7, 5, 5, 5], [20, 20], null)] };
  const gr = L.grupHarian({ model, hariIni: '2026-12-13' }, null), t = L.teks([].concat(...gr.map(g => g.blok)));
  assert.deepEqual(gr.map(g => g.id), ['ssv', 'asrt', 'fop']);
  assert.ok(gr.every(g => g.blok[0].t === 'judul' && g.blok.at(-1).t === 'kaki'), 'tiap gambar punya judul dan kaki');
  assert.equal(gr[0].blok[0].b, 'DT Alfa · omset s.d. Minggu 13 Des 2026', 'hari dan tanggal omset jelas');
  assert.equal(gr[0].blok.find(b => b.t === 'hero').judul2, 'Omset hari ini, Minggu 13 Des 2026');
  // tabel target DT: total 1,5 M, MTD 1,08 M. Batas bawah 95% = 1,425 M: kurang 345 Jt = 23 Jt per hari. Achieve 97% = 1,455 M: kurang 375 Jt = 25 Jt per hari
  assert.match(t, /- Batas bawah 95 %: kurang 345 Jt, 23 Jt per hari/); assert.match(t, /- Achieve 97 %: kurang 375 Jt, 25 Jt per hari/); assert.ok(!/Juara/.test(L.teks(gr[0].blok)), 'omset: tanpa tier Juara tidak ada baris Juara');
  const tgt = gr[0].blok.find(b => b.t === 'tabel' && b.kolom[0] === 'Tier');
  assert.deepEqual(tgt.baris.map(r => !!r.hl), [true, false], 'tier terdekat diblok');
  // per salesman: Andi 600 dari 1000 -> Bawah kurang 350 Jt (23,3 per hari); Budi 480 dari 500 sudah lewat 95%, terdekat Achieve 97% = 485 Jt: kurang 5 Jt (333 rb per hari)
  assert.match(t, /- Andi: 60 %, Bawah kurang 350 Jt, 23,3 Jt per hari/); assert.match(t, /- Budi: 96 %, Achieve kurang 5 Jt, 333 rb per hari/);
  // assortment 4/10 -> Bawah 70% = 7 lines, kurang 3, 0,2 per hari; Budi 12/10 sudah Juara
  assert.match(t, /- Andi: 40 %, Bawah kurang 3, 0,2 per hari/); assert.match(t, /- Budi: 120 %, semua tier tercapai/);
  // kejar tiap tier: Andi 4/10 -> Bawah 70% = 7 (kurang 3, 0,2/hari), Achieve 90% = 9 (kurang 5, 0,3/hari), Juara 110% = 11 (kurang 7, 0,5/hari). Budi 12/10 semua tercapai
  assert.match(t, /- Andi: Batas bawah kurang 3, 0,2 per hari; Achieve kurang 5, 0,3 per hari; Juara kurang 7, 0,5 per hari/);
  assert.match(t, /- Budi: Batas bawah tercapai; Achieve tercapai; Juara tercapai/);
  // E2E dan E2S terpisah, sisa sampai 100% target masing-masing
  assert.match(t, /- Andi: E2E 3\/6 \(sisa 3\), E2S 1\/4 \(sisa 3\)/); assert.match(t, /- Budi: E2E 7\/5 \(sisa 0\), E2S 5\/5 \(sisa 0\)/);
  // ECO 10/20 -> Bawah 95% = 19 toko, kurang 9, 0,6 per hari
  assert.match(t, /- Andi: 50 %, Bawah kurang 9, 0,6 per hari/);
  // FOP dari kunjungan toko
  assert.match(t, /minggu 7 Des sampai 13 Des/);
  assert.match(t, /- Andi: 1 dari 2 toko order minggu ini, 1 sudah 3 minggu, 1 wajib order tiap minggu\n  Belum order: Toko B/);
  assert.match(t, /\*Total DT\*: 1 dari 2 toko/);
  assert.ok(!/NaN|undefined|Infinity/.test(t), t);
  assert.ok(t.split('\n').length < 80, 'ringkas: ' + t.split('\n').length + ' baris');
  const hanya = L.grupHarian({ model, hariIni: '2026-12-13' }, new Set(['fop']));
  assert.deepEqual(hanya.map(g => g.id), ['fop'], 'gambar tanpa bagian terpilih tidak dibuat');
});

test('Laporan harian grup: tier per business unit bila tab KPI tidak punya ss_total, dan tanpa tier dijelaskan', () => {
  const bu = { bw: { t: 100e6, a: 50e6 }, pc: { t: 400e6, a: 150e6 }, hc: z0, fo: z0 };
  const model = { dt: { nama: 'DT Alfa' }, lastUploadDate: '2026-12-13', hkTotal: 26, hkRun: 11, hkLeft: 15, dsrList: [dsrH('Andi', '1', 500e6, 200e6, 0, null, [0, 0], null, bu)],
    rules: { comps: [{ id: 'a', tipe: 'ss_bu', bu: 'bw', dsr: [], tiers: TIER3 }, { id: 'b', tipe: 'ss_bu', bu: 'pc', dsr: [], tiers: { bawah: 0.5, achieve: 1, juara: 1.1 } }] } };
  const t = L.teks(L.blokHarian({ model, hariIni: '2026-12-13' }));
  assert.match(t, /Tier ada per business unit/, 'tanpa ss_total, DT total diarahkan ke tabel BU');
  assert.match(t, /- Beauty & Wellbeing: 50 %, Bawah kurang 45 Jt, 3 Jt per hari/, 'BW: 95 Jt - 50 Jt = 45 Jt / 15 hari');
  assert.match(t, /- Personal Care: 38 %, Bawah kurang 50 Jt, 3,3 Jt per hari/);
  assert.match(t, /Data assortment|–/); assert.ok(!/NaN|undefined|Infinity/.test(t), t);
  const tanpa = L.teks(L.blokHarian({ model: Object.assign({}, model, { rules: { comps: [] } }), hariIni: '2026-12-13' }));
  assert.match(tanpa, /Tier insentif belum diisi di tab KPI/, 'tanpa aturan tier dijelaskan, tidak ditaksir');
});

test('Laporan harian grup: SKU Fokus dan NPD memakai total daftar per toko (sama dengan Kunjungan Toko), bukan hanya SKU yang pernah terbeli', () => {
  const it = (bp, got, jp) => Object.assign({ bp, nama: bp, got }, jp ? { jp: { rp: 2000, moq: 3, got: jp === 'got' } } : {});
  const kpi = { FOKUS: { total: 4, ada: [it('f1', true), it('f2', false)], kurang: [it('f3', false), it('f4', false)] },
    NPD: { total: 3, ada: [it('n1', false, 'got')], kurang: [it('n2', false, 'no'), it('n3', false, 'no')] }, THEMATIC: { total: 0, ada: [], kurang: [] } };
  const kpi2 = { FOKUS: { total: 2, ada: [it('f1', true)], kurang: [it('f3', true)] }, NPD: { total: 0, ada: [], kurang: [] }, THEMATIC: { total: 0, ada: [], kurang: [] } };
  const d = dsrH('Andi', '1', 100e6, 50e6, 1e6, [4, 10], [10, 20], [Object.assign(kjH('Toko A', true, 'aman'), { kpi }), Object.assign(kjH('Toko B', false, 'kejar'), { kpi: kpi2 })]);
  d.sku = { iq: { fokus: { tot: 3, ach: 3 }, npdReg: { tot: 1, ach: 1 }, bigBets: { tot: 0, ach: 0 } } };   // hitungan lama: hanya SKU yang pernah terbeli
  const model = { dt: { nama: 'DT Alfa' }, lastUploadDate: '2026-12-13', hkTotal: 26, hkRun: 11, hkLeft: 15, rules: { comps: [] }, dsrList: [d] };
  const t = L.teks(L.blokHarian({ model, hariIni: '2026-12-13' }));
  assert.match(t, /- Andi: Fokus 3\/6, NPD 1\/3, Thematic –/, 'Fokus: 3 SOQ tercapai dari 6 SKU di dua toko; NPD 1 dari 3');
  assert.ok(!/Fokus 3\/3/.test(t), 'tidak memakai penyebut lama');
  const tanpaKunj = Object.assign({}, d, { kunj: null });
  assert.match(L.teks(L.blokHarian({ model: Object.assign({}, model, { dsrList: [tanpaKunj] }), hariIni: '2026-12-13' })), /- Andi: Fokus 3\/3, NPD 1\/1/, 'tanpa data kunjungan jatuh ke hitungan lama');
});

test('format gratis menghormati batas minggu, retur, dan cakupan akun',()=>{
  const d={nama:'A',ss:{target:101,aktual:50},asrt:{target:12,aktual:7},eco:{pjp:5,tx:4},
    transaksi:[['2026-11-15',500],['2026-11-16',80],['2026-11-17',-10]].map(([iso,g])=>({iso,g,o:'X'}))};
  const model={sales:'1',dt:{nama:'DT'},hkLeft:2,lastUploadDate:'2026-11-17',dsrList:[d,{...d,nama:'B'}]};
  const x={model,d};
  const week=L.ringkas(x,'pekan',true);
  assert.equal(week.filter(b=>b.t==='baris').length,1);
  assert.equal(week.find(b=>b.t==='baris').v,M.rpFull(70));
  assert.equal(L.ringkas(x,'pagi',true).find(b=>b.t==='baris').v,M.rpFull(26));
  model.sales='';
  assert.equal(L.ringkas(x,'pekan',true).find(b=>b.a==='Total tim').v,M.rpFull(140));
});

test('Rekap tanggal data mempertahankan kebutuhan awal meskipun dibuka setelah tutup bulan', () => {
  const laporan = L.teks(L.blokSales(x({model:{...model,hkLeft:0},hariIni:'2026-12-01'})));
  assert.match(laporan, /Laju hari kerja: 56 %/);
  assert.match(laporan, /Kebutuhan 17 Nov 2026 Rp 75\.000/);
  assert.doesNotMatch(laporan, /Toko belanja hari ini|SKU Fokus terdistribusi hari ini/);
});

test('Rekap mingguan membandingkan hari yang setara termasuk retur', () => {
  const d = {...andi,transaksi:[['2026-11-09',100],['2026-11-10',100],['2026-11-11',500],['2026-11-16',260],['2026-11-17',-10]].map(([iso,g])=>({o:'A',iso,g}))};
  const laporan = L.teks(L.ringkas(x({d}),'pekan',false));
  assert.match(laporan,/9 Nov 2026 – 10 Nov 2026/);
  assert.match(laporan,/\+25 %/);
});
