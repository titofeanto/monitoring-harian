// Trading Term: modul hitung murni (assets/tt-calc.js). Data sintetis, angka dihitung tangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const w = {}; vm.runInNewContext(fs.readFileSync(new URL('../assets/tt-calc.js', import.meta.url), 'utf8'), { window: w });
const C = w.MHTTCalc;
const plain = v => JSON.parse(JSON.stringify(v));
const A = '940000000000000001', B = '940000000000000002', X = '940000000000000099';
const HEAD = ['TGL.Faktur', 'No Faktur', 'Outlet', 'Nama Outlet', 'Business Type', 'Gross Sales', 'Billing Type', 'Promosi Barang', 'Promosi Uang', 'Discount', 'P.P.N', 'Nilai Faktur', 'Bayar', 'Kredit', 'No.Faktur Pajak'];
const f = (tgl, no, outlet, gross, pu, disc, bt = 'Cashmemo Normal') => [tgl, no, outlet, 'TOKO', 'B2B Outlet', gross, bt, 0, pu, disc, gross * 0.11, gross * 1.11, 0, 0, '010.001-26.1'];

test('parseUid: baris salesman dilewati, retur ikut, outlet di luar TT dibuang, tanggal serial/Date/teks', () => {
  const rows = [HEAD, ['Salesman: 011- X,Tipe Operational:Order Booker', '', '', '', ''],
    f(46238, '26001-01', A, 1000000, 50000, 12000),                          // serial Excel 2026-08-04
    f(new Date(Date.UTC(2026, 7, 10)), '26001-02', A, -200000, 0, 0, 'Cashmemo Normal (partial Return)'),
    f('12/08/2026', '26001-03', X, 500000, 0, 0),
    f('2026-08-20', '26001-04', B, 300000, 10000, 3000)];
  const r = C.parseUid(rows, [A, B]);
  assert.equal(r.bulan, '2026-08');
  assert.equal(r.faktur.length, 3);
  assert.equal(r.dilewati, 1);
  assert.equal(r.faktur.reduce((s, x) => s + x.gross, 0), 1100000);
  assert.equal(r.faktur[0].tgl, '2026-08-04');
  assert.equal(r.faktur[1].tgl, '2026-08-10');
  assert.equal(r.faktur[0].outlet_kode, A);
  assert.equal(r.faktur[0].promosi_uang, 50000);
  assert.equal(r.faktur[0].bulan, '2026-08');
});
test('parseUid: dua bulan ditolak, header tidak ketemu ditolak, kode outlet berspasi dirapikan', () => {
  assert.equal(C.parseUid([HEAD, f('2026-08-01', 'a', A, 1, 0, 0), f('2026-09-01', 'b', A, 1, 0, 0)], [A]).error, 'multi_bulan');
  assert.equal(C.parseUid([['x', 'y'], [1, 2]], [A]).error, 'no_header');
  const r = C.parseUid([HEAD, f('2026-08-01', 'a', ' ' + A + ' ', 1, 0, 0)], [A]);
  assert.equal(r.faktur.length, 1);
});
test('dtDariParam dan teksKode', () => {
  assert.equal(C.dtDariParam([[null], [null, '15168386~ADITAMA CITRA PAPUA GT']]), '15168386');
  assert.equal(C.dtDariParam([['tidak ada']]), '');
  assert.equal(C.teksKode(8999999572709), '8999999572709');
  assert.equal(C.teksKode('8999999572709.0'), '8999999572709');
  assert.equal(C.teksKode(' 0899 '), '0899');
  assert.equal(C.teksKode(null), '');
});
test('parseKlaim: total, qty × nilai, beda ditandai, tanpa barcode ditolak, baris TOTAL diabaikan', () => {
  const rows = [['Barcode', 'Nama Barang', 'Qty Promo', 'Nilai Promo', 'Total Promo'],
    [8999999000001, 'SABUN A', 10, 1500, null],
    ['8999999000002', 'SABUN B', 5, null, 7000],
    ['8999999000003', 'ODOL', 4, 2300, 6900],
    [null, 'TANPA KODE', 3, 1000, null],
    ['8999999000004', 'TANPA NILAI', 3, null, null],
    [null, null, null, null, null],
    ['TOTAL', null, null, null, 28900]];
  const r = C.parseKlaim(rows);
  assert.equal(r.baris.length, 3);
  assert.equal(r.baris[0].barcode, '8999999000001');
  assert.equal(r.baris[0].total_promo, 15000);
  assert.equal(r.baris[1].total_promo, 7000);
  assert.equal(r.baris[2].total_promo, 6900);
  assert.equal(r.baris[2].dicek, 'Y');
  assert.equal(r.total, 28900);
  assert.equal(r.dicek, 1);
  assert.deepEqual(plain(r.ditolak), [{ baris: 5, alasan: 'barcode kosong' }, { baris: 6, alasan: 'nilai promo kosong' }]);
  assert.equal(C.parseKlaim([['a', 'b']]).error, 'no_header');
});
test('parseKlaim: baris contoh template diabaikan', () => {
  const r = C.parseKlaim([['barcode', 'nama_barang', 'qty_promo', 'nilai_promo', 'total_promo'], ['8990000000001', 'Contoh: Sabun Cair 400ml Refill', 12, 3000, null], ['8999999000009', 'ODOL', 2, 1000, null]]);
  assert.equal(r.baris.length, 1); assert.equal(r.total, 2000); assert.equal(r.ditolak.length, 0);
});

const PLAN = [
  { kode: '1.1', komponen: 'Rebate target', fy: '400', q1: '100', q2: '100', q3: '100', q4: '100', cara_bayar: 'klaim', tampil_toko: 'Y', catatan_internal: 'margin internal', mekanisme: 'Klaim per kuartal' },
  { kode: '2.1a', komponen: 'Consumer promo', fy: '1200000', q1: '300000', q2: '300000', q3: '300000', q4: '300000', cara_bayar: 'faktur', tampil_toko: 'Y', catatan_internal: '', mekanisme: '' },
  { kode: '2.2b', komponen: 'Visibility HC', fy: '60000000', q1: '15000000', q2: '15000000', q3: '15000000', q4: '15000000', cara_bayar: 'klaim', tampil_toko: 'Y', catatan_internal: '', mekanisme: '' },
  { kode: '3.1', komponen: 'EOTTS', fy: '40000', q1: '10000', q2: '10000', q3: '10000', q4: '10000', cara_bayar: 'faktur', tampil_toko: 'N', catatan_internal: '', mekanisme: '' },
];
const DATA = {
  plan: PLAN,
  target: [{ bu: 'TOTAL', fy: '4000000', q1: '1000000', q2: '1000000', q3: '1000000', q4: '1000000' }, { bu: 'PC', fy: '2000000', q1: '500000', q2: '500000', q3: '500000', q4: '500000' }],
  faktur: [{ bulan: '2026-01', gross: '600000', promosi_uang: '100000', discount: '7000' }, { bulan: '2026-02', gross: '300000', promosi_uang: '100000', discount: '3000' }],
  klaim: [{ bulan_pakai: '2026-01', total_promo: '150000' }],
  bayar: [{ id: 'b1', kode: '2.2b', kuartal: '1', nominal: '16350000', status: 'sudah dipotong' }, { id: 'b2', kode: '1.1', kuartal: '1', nominal: '90', status: 'diajukan' }, { id: 'b3', kode: 'ADD', kuartal: '1', nominal: '4780000', status: 'sudah dipotong', brief: 'Raffle' }],
};
test('ringkasGrup: masuk = promo × 1,11, terpakai per bulan pakai, saldo berjalan, kuartal dan komponen', () => {
  const r = plain(C.ringkasGrup(DATA, 2026));
  assert.equal(r.bulan.length, 12);
  const jan = r.bulan[0], feb = r.bulan[1];
  assert.equal(jan.masuk, 111000); assert.equal(jan.terpakai, 150000); assert.equal(jan.sisa, -39000); assert.equal(jan.saldo, -39000);
  assert.equal(feb.masuk, 111000); assert.equal(feb.saldo, 72000); assert.equal(feb.diskon, 3000);
  assert.equal(r.kuartal[0].target, 1000000); assert.equal(r.kuartal[0].gross, 900000); assert.equal(r.kuartal[0].pct, 0.9);
  assert.equal(r.kuartal[0].plan21a, 300000); assert.equal(r.kuartal[0].masuk, 222000); assert.equal(r.kuartal[0].diskon, 10000); assert.equal(r.kuartal[0].plan3x, 10000);
  const k22 = r.komponen.find(k => k.kode === '2.2b');
  assert.equal(k22.dipotong, 16350000); assert.deepEqual(k22.bayar_q, [16350000, 0, 0, 0]);
  assert.equal(r.komponen.find(k => k.kode === '1.1').diajukan, 90);
  assert.equal(r.add.length, 1);
  assert.equal(r.total.saldo, 72000); assert.equal(r.total.gross, 900000); assert.equal(r.total.target, 4000000);
});
test('untukToko: komponen internal dan catatan internal tidak ikut', () => {
  const t = plain(C.untukToko(C.ringkasGrup(DATA, 2026)));
  assert.equal(t.komponen.find(k => k.kode === '3.1'), undefined);
  assert.ok(!JSON.stringify(t).includes('catatan_internal'));
  assert.ok(!JSON.stringify(t).includes('margin internal'));
});
test('ringkasGrup: angka dari Sheet dibaca apa adanya (titik = desimal, bukan ribuan)', () => {
  const r = C.ringkasGrup({ plan: [{ kode: '1.1', komponen: 'x', fy: '0', q1: '0', q2: '0', q3: '0', q4: '0' }], bayar: [{ kode: '1.1', kuartal: '1', nominal: '123.456', status: 'diajukan' }], faktur: [{ bulan: '2026-01', gross: '100.5', promosi_uang: '0', discount: '0' }] }, 2026);
  assert.equal(r.komponen[0].diajukan, 123.46);
  assert.equal(r.bulan[0].gross, 100.5);
});
test('pisahNota: pasangan retur penuh (nilai sama persis, tanda berlawanan, toko sama, bulan sama) dipisah', () => {
  const r = (tgl, no, outlet, gross, pu, nf, bt = 'Cashmemo Normal') => ({ bulan: tgl.slice(0, 7), tgl, no_faktur: no, outlet_kode: outlet, billing_type: bt, gross: String(gross), promosi_uang: String(pu), nilai_faktur: String(nf) });
  const fk = [
    r('2026-05-16', 'N1', A, 10299024, 902914.8, 10429681.21),
    r('2026-05-18', 'R1', A, -10299024, -902914.8, -10429681.21, 'Cashmemo Normal (Full Return)'),
    r('2026-05-20', 'N2', A, 5000000, 100000, 5050000),
    r('2026-05-21', 'N3', B, 5000000, 100000, 5050000),
    r('2026-05-22', 'R2', A, -5000000, -100000, -5050000, 'Cashmemo Normal (Full Return)'),   // pasangan N2 (toko A), bukan N3 (toko B)
    r('2026-05-01', 'R0', A, -3000000, -50000, -3030000, 'Cashmemo Normal (Full Return)'),     // retur faktur bulan lalu: tetap tampil
    r('2026-05-02', 'P1', A, -400000, 0, -404000, 'Cashmemo Normal (partial Return)'),
    r('2026-06-02', 'N9', A, 3000000, 50000, 3030000),                                          // bulan lain: bukan pasangan R0
  ];
  const m = plain(C.pisahNota(fk));
  assert.deepEqual(Object.keys(m).sort(), ['2026-05', '2026-06']);
  assert.deepEqual(m['2026-05'].nota.map(x => x.no_faktur), ['R0', 'P1', 'N3']);
  assert.deepEqual(m['2026-05'].retur_penuh.map(x => x.no_faktur), ['N1', 'R1', 'N2', 'R2']);
  assert.deepEqual(m['2026-06'].nota.map(x => x.no_faktur), ['N9']);
  assert.equal(m['2026-06'].retur_penuh.length, 0);
});
test('barisExcelNota: kolom seperti sheet FAKTUR TT, total, lalu bagian faktur dikeluarkan', () => {
  const nota = [{ tgl: '2026-05-20', no_faktur: '26002100001-01', no_faktur_pajak: '010.1', outlet_kode: A, billing_type: 'Cashmemo Normal', gross: '1000000', promosi_uang: '100000', discount: '12500', promosi_barang: '0', ppn: '110000', nilai_faktur: '997500' }];
  const ret = [{ tgl: '2026-05-16', no_faktur: 'N1', no_faktur_pajak: '', outlet_kode: A, billing_type: 'Cashmemo Normal', gross: '50', promosi_uang: '10', discount: '0', promosi_barang: '0', ppn: '0', nilai_faktur: '40' },
    { tgl: '2026-05-18', no_faktur: 'R1', no_faktur_pajak: '', outlet_kode: A, billing_type: 'Cashmemo Normal (Full Return)', gross: '-50', promosi_uang: '-10', discount: '0', promosi_barang: '0', ppn: '0', nilai_faktur: '-40' }];
  const a = plain(C.barisExcelNota({ nota: nota, retur_penuh: ret }, k => k === A ? 'TOKO A' : k, 'FAKTUR MEI 2026 - GRUP UJI'));
  const H = ['No', 'Tgl Faktur', 'No Faktur', 'No Faktur Pajak', 'Toko', 'Jenis Faktur', 'Gross Sales', 'Promo Konsumen (2.1a)', 'Promo Konsumen + PPN 11%', 'Volume Diskon (3.1+3.2)', 'Promosi Barang', 'PPN', 'Nilai Faktur'];
  assert.equal(a[0][0], 'FAKTUR MEI 2026 - GRUP UJI');
  const hi = a.findIndex(r => r[0] === 'No');
  assert.deepEqual(a[hi], H);
  assert.deepEqual(a[hi + 1], [1, '20/05/2026', '26002100001-01', '010.1', 'TOKO A', 'Cashmemo Normal', 1000000, 100000, 111000, 12500, 0, 110000, 997500]);
  assert.deepEqual(a[hi + 2], ['TOTAL', '', '', '', '', '', 1000000, 100000, 111000, 12500, 0, 110000, 997500]);
  const ki = a.findIndex(r => /^FAKTUR DIKELUARKAN/.test(String(r[0])));
  assert.ok(ki > hi + 2);
  assert.deepEqual(a[ki + 1], H);
  assert.deepEqual(a[ki + 2].slice(0, 3), [1, '16/05/2026', 'N1']);
  assert.deepEqual(a[ki + 4], ['TOTAL', '', '', '', '', '', 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(C.barisExcelNota({ nota: nota, retur_penuh: [] }, k => k, 'x').findIndex(r => /^FAKTUR DIKELUARKAN/.test(String(r[0]))), -1);
});
