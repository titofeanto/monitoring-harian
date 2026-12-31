// Modul hitung PO IDM: angka kecil yang bisa dihitung tangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../assets/po-calc.js', import.meta.url), 'utf8'), ctx);
const C = ctx.window.MHPoCalc;
const plain = v => JSON.parse(JSON.stringify(v));

const line = (plu, o = {}) => Object.assign({ plu, barcode_po: 'B' + plu, nama: 'X', isi: 10, qty_ctn: 2, fr: 0, hrg_sat: 1000, diskon: 0, disc_rinci: '', ppn: 0, jumlah: 0 }, o);
const po = (no, exp, lines, o = {}) => Object.assign({ no_po: no, tgl_po: '2026-11-27', tgl_expired: exp, lines }, o);
const base = (o = {}) => Object.assign({
  today: '2026-12-01', stokTanggal: '2026-11-30', po: [], kirim: {},
  stok: [['S1', 3, 0, 0, 10]], skuBc: { S1: 'B1' },
  harga: [['S1', 'B1', 10, '2026-01-01', 1000]], pluMap: [['1', 'B1']], barkos: null,
}, o);
const byNo = (r, n) => r.po.find(p => p.no_po === n);

test('batas expired dihitung inklusif', () => {
  const p = po('A', '2026-12-04', []);
  let f = plain(C.dateFlags(p, '2026-12-03'));
  assert.equal(f.h6, true); assert.equal(f.sisa, 1); assert.equal(f.expired, false); assert.equal(f.tglH6, '2026-12-03');
  f = plain(C.dateFlags(p, '2026-12-04'));
  assert.equal(f.expired, false); assert.equal(f.sisa, 0);
  f = plain(C.dateFlags(p, '2026-12-05'));
  assert.equal(f.expired, true); assert.equal(f.sisa, -1); assert.equal(f.h6, false);
  assert.equal(C.addDays('2026-12-30', 3), '2027-01-02');
});

test('alokasi mendahulukan expired terdekat', () => {
  const d = base({ today: '2026-12-01', stok: [['S1', 3, 0, 0, 10]],
    po: [po('A', '2026-12-04', [line('1', { hrg_sat: 1000 })]), po('B', '2026-12-03', [line('1')])] });
  const r = C.allocate(d, d.today);
  assert.equal(byNo(r, 'B').status, 'lengkap');
  assert.equal(byNo(r, 'A').status, 'kurang');
  assert.equal(byNo(r, 'A').sl, 10 / 20);
  assert.equal(byNo(r, 'A').nilaiHilang, 1000);
  assert.equal(byNo(r, 'A').lines[0].kurangCtn, 1);
  assert.equal(r.stokTanggal, '2026-11-30');
  assert.equal(d.stok[0][1], 3);
});

test('urutan pengganti tgl_po lalu no_po saat expired sama', () => {
  const d = base({ stok: [['S1', 2, 0, 0, 10]],
    po: [po('B', '2026-12-04', [line('1')], { tgl_po: '2026-11-27' }), po('A', '2026-12-04', [line('1')], { tgl_po: '2026-11-27' }), po('C', '2026-12-04', [line('1')], { tgl_po: '2026-11-26' })] });
  const r = C.allocate(d, d.today);
  assert.equal(byNo(r, 'C').status, 'lengkap');
  assert.equal(byNo(r, 'A').status, 'kurang');
  assert.equal(byNo(r, 'B').status, 'kurang');
  const d2 = base({ stok: [['S1', 2, 0, 0, 10]], po: [po('B', '2026-12-04', [line('1')]), po('A', '2026-12-04', [line('1')])] });
  const r2 = C.allocate(d2, d2.today);
  assert.equal(byNo(r2, 'A').status, 'lengkap');
  assert.equal(byNo(r2, 'B').status, 'kurang');
});

test('baris tanpa mapping tidak memengaruhi status', () => {
  const d = base({ po: [po('A', '2026-12-04', [line('1'), line('9', { barcode_po: 'ZZZ' })])] });
  const r = C.allocate(d, d.today);
  const p = byNo(r, 'A');
  assert.equal(p.status, 'lengkap');
  assert.equal(p.lines[1].res.sumber, 'none');
  assert.equal(p.sl, 1);
});

test('tanpa stok sama sekali: status stok_kosong_data', () => {
  const d = base({ stok: [], po: [po('A', '2026-12-04', [line('1')])] });
  const p = byNo(C.allocate(d, d.today), 'A');
  assert.equal(p.status, 'stok_kosong_data');
  assert.equal(p.sl, null); assert.equal(p.nilaiHilang, 0);
  assert.equal(p.lines[0].dapatPcs, 0);
});

test('PO terkirim dan expired tidak mengambil stok', () => {
  const d = base({ stok: [['S1', 2, 0, 0, 10]],
    po: [po('T', '2026-12-02', [line('1')]), po('E', '2026-11-30', [line('1')]), po('N', '2026-12-05', [line('1')])],
    kirim: { T: { mode: 'lengkap', oleh: 'dt:X', pada: 'x', lines: { '1': 2 } } } });
  const r = C.allocate(d, d.today);
  assert.equal(byNo(r, 'T').status, 'terkirim');
  assert.equal(byNo(r, 'T').sl, 1);
  assert.equal(byNo(r, 'T').aktif, false);
  assert.equal(byNo(r, 'E').status, 'expired_belum');
  assert.equal(byNo(r, 'E').lines[0].harga.status, 'sesuai');
  assert.equal(byNo(r, 'N').status, 'lengkap');
  const dB = base({ po: [po('T', '2026-12-02', [line('1')])], kirim: { T: { mode: 'batal', lines: {} } } });
  assert.equal(byNo(C.allocate(dB, dB.today), 'T').status, 'lengkap');
});

test('PO tanpa baris terpetakan: status belum_map, bukan lengkap', () => {
  const d = base({ po: [po('A', '2026-12-04', [line('8', { barcode_po: 'ZZ1' }), line('9', { barcode_po: 'ZZ2' })])] });
  const r = C.allocate(d, d.today);
  const p = byNo(r, 'A');
  assert.equal(p.status, 'belum_map'); assert.equal(p.sl, null); assert.equal(p.nilaiHilang, 0);
  const s = plain(C.ringkas(r));
  assert.equal(s.lengkap, 0); assert.equal(s.kurang, 0); assert.equal(s.belumMap, 1); assert.equal(s.aktif, 1);
  const dK = base({ po: [po('A', '2026-12-04', [line('8', { barcode_po: 'ZZ1' })])], kirim: { A: { mode: 'lengkap', lines: {} } } });
  assert.equal(byNo(C.allocate(dK, dK.today), 'A').status, 'terkirim');
  const dS = base({ stok: [], po: [po('A', '2026-12-04', [line('8', { barcode_po: 'ZZ1' })])] });
  assert.equal(byNo(C.allocate(dS, dS.today), 'A').status, 'stok_kosong_data');
});

test('PLU dobel dalam satu PO: qty kirim dihitung sekali per PLU', () => {
  const d = base({ po: [po('T', '2026-12-04', [line('1', { qty_ctn: 2 }), line('1', { qty_ctn: 2 })])],
    kirim: { T: { mode: 'sebagian', oleh: 'dt:X', pada: 'x', lines: { '1': 3 } } } });
  const p = byNo(C.allocate(d, d.today), 'T');
  assert.equal(p.status, 'terkirim'); assert.equal(p.sl, 0.75);
  const dL = base({ po: [po('T', '2026-12-04', [line('1', { qty_ctn: 2 }), line('1', { qty_ctn: 2 })])],
    kirim: { T: { mode: 'lengkap', lines: {} } } });
  assert.equal(byNo(C.allocate(dL, dL.today), 'T').sl, 1);
});

test('PLU dua barcode memakai stok keduanya', () => {
  const d = base({ stok: [['S1', 1, 0, 0, 10], ['S2', 1, 0, 5, 10]], skuBc: { S1: 'B1', S2: 'B2' },
    harga: [], pluMap: [['1', 'B1'], ['1', 'B2']], po: [po('A', '2026-12-04', [line('1', { qty_ctn: 2 })])] });
  const p = byNo(C.allocate(d, d.today), 'A');
  assert.equal(p.lines[0].dapatPcs, 20);
  assert.equal(p.status, 'lengkap');
  assert.equal(p.lines[0].harga.status, 'tidak_ada');
  assert.equal(p.hargaBeda, 1);
});

test('priceCheck: dua kandidat, rendah, mulai setelah tgl PO, tidak ada', () => {
  const m = C.buildMap(base({ harga: [['K1', 'B1', 10, '2026-01-01', 480000], ['K2', 'B1', 10, '2026-06-01', 500000], ['K3', 'B1', 10, '2026-12-31', 1]] }));
  let r = plain(C.priceCheck({ hrg_sat: 500000 }, ['B1'], m, '2026-11-27'));
  assert.equal(r.status, 'sesuai'); assert.equal(r.sku, 'K2'); assert.equal(r.harga, 500000); assert.equal(r.selisih, 0);
  r = plain(C.priceCheck({ hrg_sat: 495000 }, ['B1'], m, '2026-11-27'));
  assert.equal(r.status, 'po_rendah'); assert.equal(r.selisih, -5000); assert.equal(r.harga, 500000);
  r = plain(C.priceCheck({ hrg_sat: 700000 }, ['B1'], m, '2026-11-27'));
  assert.equal(r.status, 'po_tinggi');
  r = plain(C.priceCheck({ hrg_sat: 500001 }, ['B1'], m, '2026-11-27'));
  assert.equal(r.status, 'sesuai');
  r = plain(C.priceCheck({ hrg_sat: 1 }, ['B1'], m, '2026-02-01'));
  assert.equal(r.sku, 'K1');
  r = plain(C.priceCheck({ hrg_sat: 5 }, ['B1'], m, '2025-01-01'));
  assert.equal(r.status, 'tidak_ada'); assert.equal(r.harga, null);
  r = plain(C.priceCheck({ hrg_sat: 5 }, [], m, '2026-11-27'));
  assert.equal(r.status, 'tidak_ada');
});

test('resolveLine: map, po, none, bedaPo', () => {
  const m = C.buildMap(base({ stok: [['S1', 1, 0, 0, 10], ['S9', 1, 0, 0, 10]], skuBc: { S1: 'B1', S9: 'B9' } }));
  let r = plain(C.resolveLine({ plu: '1', barcode_po: 'B1' }, m));
  assert.deepEqual(r, { barcodes: ['B1'], sumber: 'map', bedaPo: false });
  r = plain(C.resolveLine({ plu: '1', barcode_po: 'BX' }, m));
  assert.equal(r.bedaPo, true); assert.equal(r.sumber, 'map');
  r = plain(C.resolveLine({ plu: '77', barcode_po: 'B9' }, m));
  assert.deepEqual(r, { barcodes: ['B9'], sumber: 'po', bedaPo: false });
  r = plain(C.resolveLine({ plu: '77', barcode_po: 'NOPE' }, m));
  assert.equal(r.sumber, 'none'); assert.deepEqual(r.barcodes, []);
  const mm = plain(C.buildMap(base({ stok: [['S1', 1, 2, 3, 10]] })));
  assert.equal(mm.stokBc.B1, 10 + 24 + 3); assert.equal(mm.adaStok, true);
});

test('barkosMatch: tanpa PO + stok = email, PO tanpa stok = po_kosong, stok < 1 karton = kosong, PO terakhir', () => {
  const d = base({ stok: [['S1', 3, 0, 0, 10], ['S2', 0, 0, 0, 10], ['S3', 0, 0, 9, 10], ['S4', 2, 0, 0, 10]], skuBc: { S1: 'B1', S2: 'B2', S3: 'B3', S4: 'B4' }, harga: [], pluMap: [['1', 'B1'], ['2', 'B2'], ['3', 'B3'], ['4', 'B4']],
    po: [po('K', '2026-12-04', [line('2')]), po('T', '2026-11-30', [line('1')], { tgl_po: '2026-11-23' }), po('S', '2026-12-04', [line('4', { qty_ctn: 5 })])],
    kirim: { T: { mode: 'lengkap', pada: '2026-11-28T08:00:00', lines: {} } },
    barkos: { minggu: 47, rows: ['1', '2', '3', '4', '1'].map(p => ({ cab: 'SON', plu: p, desc: p, barcode: 'B' + p })) } });
  const r = plain(C.barkosMatch(d, C.allocate(d, d.today)));
  assert.deepEqual(r.map(x => x.kategori), ['email', 'po_kosong', 'stok_kosong', 'penuhi']);
  assert.deepEqual([r[0].poLalu.no_po, r[0].poLalu.status], ['T', 'terkirim']); assert.equal(r[2].poLalu, null);
  assert.deepEqual(r[3].po[0], { no_po: 'S', sisa: 3, cukup: false, dapat: 2, butuh: 5 }, 'stok sebagian tetap harus dipenuhi');
});

test('barkosMatch empat kategori + ringkas', () => {
  const d = base({
    stok: [['S1', 3, 0, 5, 10], ['S2', 0, 0, 0, 10]], skuBc: { S1: 'B1', S2: 'B2' }, harga: [],
    pluMap: [['1', 'B1'], ['2', 'B2'], ['3', 'B1']],
    po: [po('A', '2026-12-04', [line('1', { qty_ctn: 2 })]), po('Z', '2026-11-20', [line('3')])],
    barkos: { minggu: 47, rows: [
      { cab: 'c', plu: '1', desc: 'a', barcode: 'B1' },
      { cab: 'c', plu: '3', desc: 'b', barcode: 'B1' },
      { cab: 'c', plu: '2', desc: 'c', barcode: 'B2' },
      { cab: 'c', plu: '8', desc: 'd', barcode: 'NOPE' },
    ] } });
  const v = C.allocate(d, d.today);
  const r = plain(C.barkosMatch(d, v));
  assert.equal(r[0].kategori, 'penuhi'); assert.deepEqual(r[0].po, [{ no_po: 'A', sisa: 3, cukup: true, dapat: 2, butuh: 2 }]); assert.equal(r[0].stokCtn, 3);
  assert.equal(r[1].kategori, 'penuhi', 'PLU lain dengan barcode sama di PO aktif'); assert.deepEqual([r[1].poLalu.no_po, r[1].poLalu.status], ['Z', 'mati']);
  assert.equal(r[2].kategori, 'stok_kosong'); assert.equal(r[2].stokCtn, 0);
  assert.equal(r[3].kategori, 'belum_map');
  const s = plain(C.ringkas(v));
  assert.equal(s.aktif, 1); assert.equal(s.lengkap, 1); assert.equal(s.kurang, 0);
  assert.equal(s.expiredBelum, 1); assert.equal(s.slMinggu, 1); assert.equal(s.h6, 0);
});

test('ringkas tanpa stok: slMinggu null', () => {
  const d = base({ stok: [], po: [po('A', '2026-12-04', [line('1')])] });
  const s = plain(C.ringkas(C.allocate(d, d.today)));
  assert.equal(s.aktif, 1); assert.equal(s.slMinggu, null);
});

test('PO Mati, loss, rekap, H-3, dan beda harga', () => {
  const d = base({ today: '2026-12-01', stok: [['S1', 100, 0, 0, 10]],
    harga: [['S1', 'B1', 10, '2026-01-01', 900]],
    po: [
      po('K', '2026-11-30', [line('1', { qty_ctn: 4, hrg_sat: 1000 })]),           // terkirim sebagian 1 dari 4
      po('M', '2026-11-29', [line('1', { qty_ctn: 2, hrg_sat: 1000 })]),           // PO Mati dijawab stok kosong
      po('E', '2026-11-28', [line('1', { qty_ctn: 3, hrg_sat: 1000 })]),           // PO Mati belum dijawab
      po('H', '2026-12-03', [line('1', { qty_ctn: 1, hrg_sat: 900 })]),            // aktif, sisa 2 hari
      po('L', '2026-12-10', [line('1', { qty_ctn: 1, hrg_sat: 900 })]),            // aktif, masih lama
    ],
    kirim: { K: { mode: 'sebagian', lines: { 1: 1 } }, M: { mode: 'kosong', lines: { 1: 0 } } } });
  const v = C.allocate(d, d.today);
  assert.equal(byNo(v, 'K').status, 'terkirim'); assert.equal(byNo(v, 'K').nilaiKirim, 1000); assert.equal(byNo(v, 'K').nilaiHilang, 3000);
  assert.equal(byNo(v, 'M').status, 'mati_kosong'); assert.equal(byNo(v, 'M').aktif, false); assert.equal(byNo(v, 'M').nilaiHilang, 2000);
  assert.equal(byNo(v, 'E').status, 'expired_belum'); assert.equal(byNo(v, 'E').nilaiHilang, 0);
  const r = plain(C.rekap(v));
  assert.deepEqual(r.upload, { n: 5, nilai: 4000 + 2000 + 3000 + 900 + 900 });
  assert.deepEqual(r.terkirim, { n: 1, nilai: 1000 });
  assert.deepEqual(r.lossSebagian, { n: 1, nilai: 3000 });
  assert.deepEqual(r.lossMati, { n: 1, nilai: 2000 });
  assert.deepEqual(r.matiBelum, { n: 1, nilai: 3000 });
  assert.deepEqual(r.berjalan, { n: 2, nilai: 1800 });
  assert.equal(r.totalLoss, 5000); assert.equal(r.pctLoss, 5000 / 10800);
  assert.deepEqual(C.hampirExpired(v).map(p => p.no_po), ['H']);
  assert.equal(C.ringkas(v).hampir, 1);
  const b = plain(C.bedaHarga(v));
  assert.deepEqual(b.map(x => x.no_po), ['E'], 'PO terkonfirmasi (K terkirim, M kosong) tidak dibandingkan; hanya PO yang belum dikonfirmasi');
  assert.equal(b[0].hrg_po, 1000); assert.equal(b[0].hrg_dt, 900); assert.equal(b[0].selisih, 100); assert.equal(b[0].total, 300); assert.equal(b[0].jenis, 'po_tinggi');
});

test('konfirmasi batal setelah kosong: PO kembali jadi PO Mati belum dijawab', () => {
  const d = base({ po: [po('M', '2026-11-29', [line('1')])], kirim: { M: { mode: 'batal', lines: {} } } });
  assert.equal(byNo(C.allocate(d, d.today), 'M').status, 'expired_belum');
});

test('PLU non ULI: keluar dari hitungan stok, harga, rekap; PO yang semuanya non ULI tidak aktif dan tidak jadi PO Mati', () => {
  const d = base({ pluMap: [['1', 'B1', 'uli'], ['7', '', 'non_uli', 'ROTI']],
    po: [po('A', '2026-12-04', [line('1'), line('7', { hrg_sat: 99 })]), po('N', '2026-11-28', [line('7')]), po('M', '2026-12-04', [line('8', { barcode_po: 'ZZ' })])] });
  const r = C.allocate(d, d.today);
  const a = byNo(r, 'A'), n = byNo(r, 'N');
  assert.equal(a.lines[1].res.sumber, 'non_uli'); assert.equal(a.status, 'lengkap'); assert.equal(a.nilaiPo, 2000); assert.equal(a.hargaBeda, 0);
  assert.equal(n.status, 'non_uli'); assert.equal(n.aktif, false);
  assert.equal(byNo(r, 'M').status, 'belum_map');
  const s = plain(C.ringkas(r));
  assert.equal(s.expiredBelum, 0); assert.equal(s.aktif, 2);
  const k = plain(C.rekap(r));
  assert.equal(k.upload.n, 2);
  assert.equal(C.bedaHarga(r).filter(x => x.plu === '7').length, 0);
  const bk = C.barkosMatch(base({ pluMap: [['7', '', 'non_uli']], barkos: { rows: [{ plu: '7', desc: 'ROTI', barcode: 'B7' }] } }), r);
  assert.equal(bk[0].kategori, 'non_uli');
});

test('lossSku: loss per PO per PLU dari kirim sebagian dan PO Mati; rekap menghitung berapa kali PLU loss', () => {
  const d = base({
    po: [po('A', '2026-11-29', [line('1', { qty_ctn: 5 })]), po('B', '2026-11-29', [line('1', { qty_ctn: 4 }), line('2', { barcode_po: 'B1', qty_ctn: 3 })]),
      po('C', '2026-11-29', [line('1', { qty_ctn: 2 })]), po('D', '2026-11-29', [line('1', { qty_ctn: 9 })])],
    kirim: { A: { mode: 'sebagian', lines: { 1: 3 } }, B: { mode: 'kosong', lines: {} }, C: { mode: 'lengkap', lines: {} } },
  });
  const r = C.allocate(d, d.today), ls = plain(C.lossSku(r));
  assert.deepEqual(ls.detail.map(x => [x.no_po, x.plu, x.qty_po, x.qty_kirim, x.qty_loss, x.nilai]), [['A', '1', 5, 3, 2, 2000], ['B', '1', 4, 0, 4, 4000], ['B', '2', 3, 0, 3, 3000]]);
  assert.deepEqual(ls.rekap.map(x => [x.plu, x.kali, x.qty_loss, x.nilai, x.po]), [['1', 2, 6, 6000, ['A', 'B']], ['2', 1, 3, 3000, ['B']]]);
  assert.equal(ls.detail.reduce((s, x) => s + x.nilai, 0), C.rekap(r).totalLoss, 'jumlah detail = total loss rekap');
});

test('jenis PO dari umur: 6-7 hari reguler, 1-2 hari CMO, lainnya cek; tanda manual menang', () => {
  const d = base({ po: [
    po('R7', '2026-12-04', [line('A')]),                          // terbit 27 Nov, s.d. 4 Des = 7 hari
    po('R6', '2026-12-03', [line('A')]),
    po('C1', '2026-11-28', [line('A')]),
    po('C2', '2026-11-29', [line('A')]),
    po('X4', '2026-12-01', [line('A')]),
    po('X0', '2026-11-27', [line('A')]),
    po('M4', '2026-12-01', [line('A')]),
  ], jenis: { M4: 'cmo', R7: 'bukan-jenis' } });
  const r = C.allocate(d, '2026-11-27');
  const j = n => { const p = byNo(r, n); return plain([p.jenis, p.umur, p.jenisManual]); };
  assert.deepEqual(j('R7'), ['reguler', 7, false]);
  assert.deepEqual(j('R6'), ['reguler', 6, false]);
  assert.deepEqual(j('C1'), ['cmo', 1, false]);
  assert.deepEqual(j('C2'), ['cmo', 2, false]);
  assert.deepEqual(j('X4'), ['cek', 4, false]);
  assert.deepEqual(j('X0'), ['cek', 0, false]);
  assert.deepEqual(j('M4'), ['cmo', 4, true]);
  assert.equal(C.umurPo({ tgl_po: '', tgl_expired: '2026-12-01' }), null);
  assert.equal(C.jenisPo({ no_po: 'Z', tgl_po: '', tgl_expired: '' }).jenis, 'cek');
});

test('rekapJenis: pemenuhan per jenis dari PO final saja; kelompok kosong dilewati', () => {
  const d = base({ po: [
    po('R1', '2026-12-04', [line('1', { qty_ctn: 4 })]),
    po('R2', '2026-12-04', [line('1', { qty_ctn: 2 })]),
    po('C1', '2026-11-28', [line('1', { qty_ctn: 2 })]),
  ], kirim: { R1: { mode: 'sebagian', lines: { 1: 3 } }, C1: { mode: 'lengkap', lines: {} } } });
  const rj = C.rekapJenis(C.allocate(d, '2026-11-27'));
  assert.deepEqual(plain(rj.map(x => x.jenis)), ['reguler', 'cmo']);
  const reg = rj[0];
  assert.equal(reg.r.upload.n, 2); assert.equal(reg.r.berjalan.n, 1);
  assert.equal(reg.pemenuhan, 0.75);                              // R1: 3 dari 4 karton; R2 masih berjalan, tidak dihitung
  assert.equal(rj[1].pemenuhan, 1);
  assert.equal(C.rekapJenis({ po: [] }).length, 0);
});

test('stokAktif: kategori WC, barcode dua SKU dijumlah, cek data, urutan', () => {
  // isi 10; jual pcs/minggu per SKU; stok [sku, karton, lusin, pcs, isi]
  const d = base({
    skuBc: { S1: 'B1', S2: 'B1', S3: 'B3', S4: 'B4', S5: 'B5', S6: 'B6', S7: 'B7', S8: 'B8' },
    stok: [['S1', 2, 0, 0, 10], ['S2', 1, 0, 0, 10], ['S3', 0, 0, 0, 10], ['S4', 3, 0, 0, 10], ['S5', 5, 0, 0, 10], ['S6', 0, 0, 131, 10], ['S8', 4, 0, 0, 10]],
    jualMgg: { S1: 5, S2: 5, S3: 5, S4: 10, S5: 10, S6: 10, S7: 0, S8: 0 },
    harga: [], pluMap: [['20000009', 'B4'], ['20000005', 'B5'], ['20000006', 'BXX']],
    itemAktif: [
      ['20000001', 'DUA SKU', 'Y', '10', '', 'B1'],     // 30 pcs / 10 = 3,0 waspada
      ['20000003', 'KOSONG', 'Y', '10', '', 'B3'],      // 0 stok, jual 5 -> kosong
      ['20000004', 'KRITIS', 'Y', '10', '', ''],        // barcode dari PLU_MAP? tidak: PLU beda -> Barcode kosong
      ['20000009', 'DARI MAP', 'N', '10', '', ''],      // PLU_MAP -> B4: 30/10 = 3,0 waspada
      ['20000005', 'AMAN', 'Y', '10', 'SUP', 'B1'],     // barcode file (B1) diabaikan, PLU_MAP -> B5: 50/10 = 5 aman
      ['20000006', 'LEBIH', 'Y', '10', '', 'B6'],       // 131/10 = 13,1 lebih
      ['20000007', 'TANPA JUAL', 'Y', '10', '', 'B7'],  // jual 0, stok 0
      ['20000008', 'STOK TANPA JUAL', 'Y', '10', '', 'B8'],
      ['20000010', 'TAK COCOK', 'Y', '10', '', 'BX'],
    ],
  });
  const r = plain(C.stokAktif(d)), by = p => r.find(x => x.plu === p);
  assert.equal(by('20000001').stokPcs, 30); assert.equal(by('20000001').jualMgg, 10); assert.equal(by('20000001').wc, 3); assert.equal(by('20000001').kat, 'waspada');
  assert.deepEqual(by('20000001').skus, ['S1', 'S2']); assert.equal(by('20000001').stokCtn, 3);
  assert.equal(by('20000003').kat, 'kosong'); assert.equal(by('20000003').wc, 0);
  assert.equal(by('20000004').kat, 'cek'); assert.equal(by('20000004').alasan, 'Barcode kosong');
  assert.equal(by('20000009').kat, 'waspada'); assert.equal(by('20000009').barcode, 'B4');
  assert.equal(by('20000005').kat, 'aman'); assert.equal(by('20000005').barcode, 'B5'); assert.deepEqual(by('20000005').skus, ['S5']);
  assert.equal(by('20000006').kat, 'lebih'); assert.equal(by('20000006').barcode, 'B6', 'mapping tidak cocok: barcode file jadi cadangan');
  assert.equal(by('20000007').kat, 'cek'); assert.equal(by('20000008').alasan, 'Belum ada data jual');
  assert.equal(by('20000010').alasan, 'Barcode tidak cocok ke SKU DT');
  assert.deepEqual(r.map(x => x.kat), ['kosong', 'waspada', 'waspada', 'aman', 'lebih', 'cek', 'cek', 'cek', 'cek']);
  const k = plain(C.stokAktif(base({ skuBc: { S1: 'B1' }, stok: [['S1', 0, 0, 29, 10]], jualMgg: { S1: 10 }, itemAktif: [['20000001', 'X', 'Y', '', '', 'B1']] })));
  assert.equal(k[0].kat, 'kritis'); assert.equal(k[0].wc, 2.9);
  assert.deepEqual(plain(C.stokAktif(base())), []);
  const h = plain(C.stokAktif(base({ skuBc: { S1: 'B1' }, stok: [['S1', 1, 0, 0, 10]], jualMgg: { S1: 5 }, hierList: [['FOODS', 'SAUS', 'BANGO']], hierSku: { S1: 0 },
    itemAktif: [['20000001', 'X', 'Y', '', '', 'B1'], ['20000002', 'Y', 'Y', '', '', 'BX']] })));
  assert.deepEqual([h[0].bu, h[0].cat, h[0].brand], ['FOODS', 'SAUS', 'BANGO']);
  assert.equal(h[1].bu, 'Belum terpetakan');
});

test('barkosTren: 12 minggu terakhir, non ULI tidak dihitung, berulang, di atas target', () => {
  const hist = Array.from({ length: 13 }, (_, i) => ({ minggu: i + 40, pada: '2026-0' + 1 + '-' + String(i + 10), plu: ['20000001'] }));
  hist[12].plu = ['20000001', '20000002', '20000003', '20000004', '20000005', '20000006', '29999999'];
  hist[11].plu = ['20000002', '20000002'];
  const t = plain(C.barkosTren(base({ barkosHist: hist, pluMap: [['29999999', '', 'non_uli']] })));
  assert.equal(t.minggu.length, 12); assert.equal(t.minggu[0].minggu, 41); assert.equal(t.minggu[11].minggu, 52);
  assert.equal(t.minggu[11].n, 6); assert.equal(t.minggu[11].lebih, true);
  assert.equal(t.minggu[10].n, 1); assert.equal(t.minggu[10].lebih, false);
  assert.equal(t.ulang['20000001'], 11); assert.equal(t.ulang['20000002'], 2); assert.equal(t.ulang['29999999'], undefined);
  assert.equal(t.target, 5); assert.equal(t.batasUlang, 3);
  assert.deepEqual(plain(C.barkosTren(base())).minggu, []);
});

test('stokRingkas: BU > kategori > brand, jumlah kondisi, omzet dan kontribusi', () => {
  const r = (bu, cat, brand, kat) => ({ bu, cat, brand, kat });
  const rows = [r('FOODS', 'SAUS', 'Bango', 'kritis'), r('Foods', 'Saus', 'BANGO', 'aman'), r('FOODS', 'SUP', 'ROYCO', 'kosong'), r('HOME CARE', 'FABRIC', 'RINSO', 'waspada'), r('Belum terpetakan', 'Belum terpetakan', 'Belum terpetakan', 'cek')];
  const omzet = [['FOODS', 'SAUS', 'BANGO', 600], ['FOODS', 'SUP', 'ROYCO', 100], ['FOODS', 'SUP', 'SARIWANGI', 100], ['HOME CARE', 'FABRIC', 'RINSO', 200]];
  const t = plain(C.stokRingkas(rows, omzet));
  assert.equal(t.total, 1000);
  assert.deepEqual(t.tree.map(x => x.nama), ['FOODS', 'HOME CARE', 'BELUM TERPETAKAN']);
  const f = t.tree[0];
  assert.equal(f.n, 3); assert.equal(f.omzet, 800, 'BU: semua brand termasuk SARIWANGI'); assert.equal(f.kontribusi, 0.8);
  assert.deepEqual([f.kat.kritis, f.kat.aman, f.kat.kosong], [1, 1, 1]);
  assert.deepEqual(f.anak.map(x => [x.nama, x.omzet]), [['SAUS', 600], ['SUP', 200]]);
  assert.deepEqual(f.anak[1].anak.map(x => x.nama), ['ROYCO'], 'brand tanpa PLU aktif tidak jadi baris');
  assert.equal(f.anak[0].anak[0].n, 2, 'huruf besar/kecil disatukan');
  assert.equal(t.tree[2].kontribusi, 0);
  assert.equal(plain(C.stokRingkas(rows, [])).tree[0].kontribusi, null);
});

test('hierarki PLU: LAINNYA tidak menang, brand banyak kategori dipilih lewat nama barang, bukan kategori pertama', () => {
  const brandKat = [['BW', 'HAIR CARE', 'LIFEBUOY'], ['PC', 'SKIN CLEANSING', 'LIFEBUOY'], ['HC', 'HOME & HYGIENE', 'LIFEBUOY'], ['PC', 'ORAL CARE', 'PEPSODENT'],
    ['PC', 'DEODORANTS & FRAGRANCES', 'REXONA'], ['PC', 'DEODORANTS & FRAGRANCES', 'REXONA MEN'], ['BW', 'SKIN CARE', "POND'S"], ['HC', 'PROFESSIONAL CLEANING CATEGORY', 'SUNLIGHT'], ['HC', 'HOME & HYGIENE', 'SUNLIGHT']];
  const item = ds => ds.map((d, i) => ['2000000' + i, d, 'Y', '', '', d[0] === '*' ? 'B1' : '']);
  const r = plain(C.stokAktif(base({ brandKat, hierList: [['PC', 'ORAL CARE', 'PEPSODENT']], hierSku: { S2: 0 }, skuBc: { S1: 'B1', S2: 'B1' }, skuBrand: { S1: 'LIFEBUOY' }, pluMap: [],
    itemAktif: item(['* APA SAJA', 'LIFEBUOY SABUN MANDI CAIR', 'LIFEBUOY SHAMPOO 170ml', 'LIFEBUOY PENCUCI PIRING', 'LIFEBUOY HADIAH', 'PEPSODENT KIDS', 'REXONA MEN ROLL ON', 'PONDS PEMBERSIH WAJAH', 'SUNLIGHT CONTAINER', 'MEREK ASING']) })));
  const by = p => { const x = r.find(y => y.plu === '2000000' + p); return [x.bu, x.cat, x.brand, x.hierDari]; };
  assert.deepEqual(by(0), ['PC', 'ORAL CARE', 'PEPSODENT', 'master'], 'SKU kedua yang punya hierarki dipakai');
  assert.deepEqual(by(1).slice(0, 2), ['PC', 'SKIN CLEANSING']); assert.deepEqual(by(2).slice(0, 2), ['BW', 'HAIR CARE']); assert.deepEqual(by(3).slice(0, 2), ['HC', 'HOME & HYGIENE']);
  assert.deepEqual(by(4), ['Belum terpetakan', 'Belum terpetakan', 'LIFEBUOY', ''], 'tidak menebak kategori pertama');
  assert.deepEqual(by(5), ['PC', 'ORAL CARE', 'PEPSODENT', 'nama']); assert.equal(by(6)[2], 'REXONA MEN'); assert.deepEqual(by(7).slice(0, 2), ['BW', 'SKIN CARE']);
  assert.deepEqual(by(8).slice(0, 2), ['HC', 'HOME & HYGIENE'], 'kategori professional tidak dipakai'); assert.equal(by(9)[0], 'Belum terpetakan');
});

test('stokRingkas: omzet LAINNYA dikembalikan bila brand berkategori tunggal; saringan tidak mengubah total', () => {
  const data = { brandKat: [['PC', 'ORAL CARE', 'PEPSODENT'], ['PC', 'SKIN CLEANSING', 'DOVE'], ['BW', 'HAIR CARE', 'DOVE']] };
  const om = [['PC', 'ORAL CARE', 'PEPSODENT', 700], ['LAINNYA', 'LAINNYA', 'PEPSODENT', 100], ['LAINNYA', 'LAINNYA', 'DOVE', 200]], rows = [{ bu: 'PC', cat: 'ORAL CARE', brand: 'PEPSODENT', kat: 'aman' }];
  let t = plain(C.stokRingkas(rows, om, data));
  assert.deepEqual(t.tree.map(x => [x.nama, x.omzet]), [['PC', 800], ['BELUM TERPETAKAN', 200]]);
  t = plain(C.stokRingkas(rows, om, data, o => o[0] === 'PC'));
  assert.deepEqual(t.tree.map(x => x.nama), ['PC']); assert.equal(t.total, 1000); assert.equal(t.tree[0].kontribusi, 0.8);
});
test('barkosMatch: PLU kembar di data tersimpan memakai baris paling bawah', () => {
  const d = { po: [], stok: [], hargaPl: [], map: [], barkos: { minggu: 49, rows: [{ plu: '20000001', desc: 'lama', barcode: '', stock_oh: 5, stock_it: 0 }, { plu: '20000001', desc: 'baru', barcode: '', stock_oh: 0, stock_it: 9 }] } };
  const r = C.barkosMatch(d, { po: [] });
  assert.equal(r.length, 1); assert.equal(r[0].desc, 'baru');
});
test('barkosMatch: PO terakhir terkirim membawa jumlah terkirim dan jumlah PO (ctn)', () => {
  const po = { no_po: 'P1', aktif: false, status: 'terkirim', tgl_po: '2026-12-01', kirim: { mode: 'sebagian', lines: { 20000001: 40 }, pada: '2026-12-02' }, lines: [{ plu: '20000001', qty_ctn: 92, res: { barcodes: [] } }] };
  const d = { po: [], stok: [], hargaPl: [], map: [], barkos: { minggu: 49, rows: [{ plu: '20000001', desc: 'x', barcode: '', stock_oh: 0, stock_it: 0 }] } };
  const r = C.barkosMatch(d, { po: [po] })[0];
  assert.equal(r.poLalu.status, 'terkirim'); assert.equal(r.poLalu.kirimCtn, 40); assert.equal(r.poLalu.poCtn, 92);
});

test('harga: PO belum dikonfirmasi dibandingkan dengan harga berlaku hari ini, PO terkonfirmasi tidak dibandingkan', () => {
  const harga = [['S1', 'B1', 10, '2026-11-01', 402984], ['S1', 'B1', 10, '2026-12-10', 414372], ['S1', 'B1', 10, '2027-01-01', 999999]];
  const mk = no => po(no, '2026-12-20', [line('1', { hrg_sat: 402984, qty_ctn: 10 })], { tgl_po: '2026-12-01' });
  const d = base({ today: '2026-12-15', harga, po: [mk('A'), mk('B'), mk('C'), mk('D')], kirim: { B: { mode: 'lengkap' }, C: { mode: 'kosong' }, D: { mode: 'sebagian' } } });
  const r = C.allocate(d, d.today);
  const a = byNo(r, 'A'), h = a.lines[0].harga;
  assert.deepEqual([h.status, h.harga, h.selisih, h.mulai], ['po_rendah', 414372, -11388, '2026-12-10'], 'harga berlaku 15 Des = baris 10 Des; harga 1 Jan belum berlaku');
  assert.equal(a.hargaBeda, 1);
  for (const n of ['B', 'C', 'D']) { const p = byNo(r, n); assert.equal(p.hargaBeda, 0, n + ' terkonfirmasi: tidak dibandingkan'); assert.equal(p.lines[0].harga.status, 'sesuai'); }
  const beda = plain(C.bedaHarga(r));
  assert.deepEqual(beda.map(x => [x.no_po, x.hrg_po, x.hrg_dt, x.selisih, x.total, x.mulai]), [['A', 402984, 414372, -11388, -113880, '2026-12-10']], 'hanya PO yang belum dikonfirmasi');
  assert.equal(C.ringkas(r).hargaBeda, 1);
});

test('alokasi: expired dan tanggal terbit sama, PO dengan karton terbanyak dilayani dulu; urutan tercatat', () => {
  const d = base({ stok: [['S1', 3, 0, 0, 10]], po: [po('A', '2026-12-04', [line('1', { qty_ctn: 1 })]), po('B', '2026-12-04', [line('1', { qty_ctn: 3 })]), po('C', '2026-12-03', [line('1', { qty_ctn: 1 })])] });
  const r = C.allocate(d, d.today);
  assert.deepEqual([byNo(r, 'C').urutan, byNo(r, 'B').urutan, byNo(r, 'A').urutan], [1, 2, 3], 'C expired lebih dulu, lalu B (3 karton) sebelum A (1 karton)');
  assert.equal(byNo(r, 'C').status, 'lengkap'); assert.equal(byNo(r, 'B').status, 'kurang', 'stok 3 karton: C ambil 1, B dapat 2 dari 3');
  assert.equal(byNo(r, 'B').lines[0].dapatPcs, 20); assert.equal(byNo(r, 'A').lines[0].dapatPcs, 0);
});

test('daftarBaris: satu baris per barang dengan harga PO, harga DT hari tarik, selisih, order, stok terpenuhi dan urutan; harga tetap dicek walau PO sudah terkirim', () => {
  const d = base({ stok: [['S1', 2, 0, 0, 10]], harga: [['S1', 'B1', 10, '2026-01-01', 1000]],
    po: [po('A', '2026-12-04', [line('1', { qty_ctn: 3, hrg_sat: 1200 })]), po('K', '2026-12-04', [line('1', { qty_ctn: 1, hrg_sat: 900 })], { tgl_po: '2026-11-28' }), po('N', '2026-12-04', [line('9', { qty_ctn: 1 })])],
    kirim: { K: { mode: 'lengkap' } } });
  const r = C.allocate(d, d.today), rows = plain(C.daftarBaris(r.po)), a = rows.find(x => x.no_po === 'A'), k = rows.find(x => x.no_po === 'K'), n = rows.find(x => x.no_po === 'N');
  assert.deepEqual([a.tgl_po, a.tgl_expired, a.plu, a.qty_ctn, a.hrg_po, a.hrg_dt, a.selisih, a.total_selisih, a.ket_harga], ['2026-11-27', '2026-12-04', '1', 3, 1200, 1000, 200, 600, 'po_tinggi']);
  assert.deepEqual([a.dapat_ctn, a.kurang_ctn, a.urutan], [2, 1, 1], 'stok 2 karton dibagi ke A');
  assert.deepEqual([k.status, k.hrg_dt, k.selisih, k.ket_harga, k.dapat_ctn, k.urutan], ['terkirim', 1000, -100, 'po_rendah', null, null], 'PO terkirim: harga tetap dicek, stok tidak dibagi');
  assert.equal(byNo(r, 'K').hargaBeda, 0, 'hitungan Beda harga di halaman tidak berubah untuk PO terkonfirmasi');
  assert.deepEqual([n.ket_harga, n.hrg_dt, n.selisih], ['belum_map', null, null]);
});

test('harga PO kosong atau bukan angka tidak membuat hitungan gagal (baris dianggap harga tidak ada)', () => {
  const d = base({ po: [po('A', '2026-12-04', [line('1', { hrg_sat: undefined })]), po('K', '2026-12-04', [line('1', { hrg_sat: 'x' })])], kirim: { K: { mode: 'lengkap' } } });
  const r = C.allocate(d, d.today), rows = plain(C.daftarBaris(r.po));
  assert.deepEqual(rows.map(x => x.ket_harga), ['tidak_ada', 'tidak_ada']);
});

test('daftarBaris: harga DT memuat tanggal mulai berlaku (baris harga terbaru yang sudah berlaku pada tanggal tarik); kosong bila harga tidak ada', () => {
  const d = base({ harga: [['S1', 'B1', 10, '2026-01-01', 900], ['S1', 'B1', 10, '2026-11-15', 1000], ['S1', 'B1', 10, '2026-12-20', 1100]],
    po: [po('A', '2026-12-04', [line('1', { hrg_sat: 1200 })]), po('N', '2026-12-04', [line('9')])] });
  const rows = plain(C.daftarBaris(C.allocate(d, d.today).po)), a = rows.find(x => x.no_po === 'A'), n = rows.find(x => x.no_po === 'N');
  assert.deepEqual([a.hrg_dt, a.mulai], [1000, '2026-11-15'], 'tarik 2026-12-01: baris 15 Nov berlaku, baris 20 Des belum');
  assert.equal(n.mulai, '');
});

test('IDM: barcode lain satu parent atau basepack ditinjau sekali tanpa menambah stok PLU', () => {
  const data = base({
    itemAktif: [['20117107', 'Bango 920g', 'Y', '', '', '8999999578282']],
    skuBc: { A: '8999999578282', B: '8999999638054', C: '333', D: '444', E: '555' },
    stok: [['A', 0, 0, 0, 6], ['B', 77, 0, 3, 12], ['E', 4, 0, 0, 12]],
    keluargaSku: { A: ['P', 'BP'], B: ['P', 'BP'], C: ['Q', 'BP'], D: ['P', 'X'], E: ['', ''], F: ['P', '', '666'] },
    jualMgg: { A: 6, B: 50 },
    intransit: { shipments: [['on'], ['off', '', '', '', '', '', true]],
      rows: [['on', 'C', 5], ['off', 'D', 7], ['on', 'F', 2]] }
  });
  const [r] = plain(C.stokAktif(data));
  assert.deepEqual([r.kat, r.stokPcs, r.itCtn, r.jualMgg], ['kosong', 0, 0, 6]);
  assert.deepEqual(r.alternatif.map(a => [a.sku, a.dasar, a.stokPcs, a.itCtn]),
    [['B', 'Parent SKU P', 927, 0], ['C', 'Basepack BP', 0, 5], ['F', 'Parent SKU P', 0, 2]]);
  data.skuBc.B = data.skuBc.A;
  assert.equal(C.stokAktif(data)[0].alternatif.some(a => a.sku === 'B'), false);
});

test('Barkos: SKU pengganti muncul saat stok asli kosong, tidak saat stok cukup', () => {
  const data = base({ pluMap: [['20117107', '8999999578282', 'uli']], skuBc: { A: '8999999578282', B: '8999999638054' }, stok: [['A', 0, 0, 0, 6], ['B', 69, 0, 2, 12]],
    keluargaSku: { A: ['P', 'BP', '', 'Bango 950'], B: ['Q', 'BQ', '', 'Bango 920'] }, barkos: { minggu: 52, rows: [{ plu: '20117107', desc: 'BANGO', barcode: '8999999578282' }] } });
  const hit = () => plain(C.barkosMatch(data, { po: [] }))[0];
  assert.equal(hit().kategori, 'stok_kosong'); assert.deepEqual(hit().alternatif.map(a => [a.sku, a.nama, a.stokPcs]), [['B', 'Bango 920', 830]]);
  data.keluargaSku.C = ['Z', 'BP', '', 'Sampo']; data.skuBc.C = '777'; data.skuBc.D = '8999999638054'; data.keluargaSku.D = ['Q', 'BQ', '', 'Bango 920']; data.stok.push(['C', 5, 0, 0, 12], ['D', 1, 0, 0, 12]);
  assert.deepEqual(hit().alternatif.map(a => [a.sku, a.stokPcs]), [['B, D', 842]], 'beda merek dibuang, barcode sama digabung');
  data.stok[0][1] = 5;
  assert.equal(hit().kategori, 'email'); assert.deepEqual(hit().alternatif, []);
});
