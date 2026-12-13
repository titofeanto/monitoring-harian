// Stok DT, intransit, flag, dan insentif di Kunjungan Toko (assets/kunjungan-calc.js stokBp + hitung, assets/todo-calc.js skuSemua). Data sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
for (const f of ['kunjungan-calc.js', 'todo-calc.js']) new Function('window', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win);
const K = win.MHKunjCalc, T = win.MHTodoCalc;

const stokDt = () => ({ tanggal: '2026-12-10', stok: [['S1', 2, 1, 6, 24], ['S2', 0, 0, 0, 12], ['S3', 1, 0, 0, 12]],
  intransit: { shipments: [['A', 'x', '', '2026-12-20', '', 4, false], ['B', 'x', '', '2026-12-15', '', 2, false], ['C', 'x', '', '2026-12-12', '', 9, true]],
    rows: [['A', 'S2', 4], ['B', 'S2', 2], ['C', 'S2', 9], ['B', 'S4', 1]] } });
const peta = { P1: ['S1', 'S2'], P2: ['S3'], P3: ['S4'], P4: ['S9'] };

test('stokBp: stok per basepack dijumlah dalam pcs, kode SKU yang ready terurut', () => {
  const r = K.stokBp(stokDt(), peta);
  assert.equal(r.P1.ada, true);
  assert.equal(r.P1.pcs, 2 * 24 + 12 + 6);
  assert.deepEqual(r.P1.skus.map(s => s.sku), ['S1']);
  assert.equal(r.P1.skus[0].ctn, (2 * 24 + 12 + 6) / 24);
  assert.equal(r.P2.ada, true); assert.equal(r.P4.ada, false); assert.equal(r.P4.pcs, 0);
});

test('stokBp: intransit tidak menghitung shipment yang sudah masuk; ETA terdekat dan urutan', () => {
  const r = K.stokBp(stokDt(), peta);
  assert.equal(r.P1.itCtn, 6, 'A 4 + B 2, C sudah masuk');
  assert.equal(r.P1.itEta, '2026-12-15');
  assert.deepEqual(r.P1.itShip.map(s => s.no), ['B', 'A']);
  assert.equal(r.P1.ada, true, 'S1 ada stok walau S2 kosong');
  assert.equal(r.P3.ada, false); assert.equal(r.P3.itCtn, 1); assert.equal(r.P3.itEta, '2026-12-15');
  assert.equal(r.P4.itCtn, 0); assert.equal(r.P4.itEta, '');
});

test('stokBp: tanpa laporan stok atau tanpa intransit', () => {
  assert.equal(K.stokBp(null, peta), null);
  assert.equal(K.stokBp({ tanggal: '', stok: [] }, peta), null);
  const r = K.stokBp({ tanggal: '2026-12-10', stok: [['S1', 1, 0, 0, 12]], intransit: null }, peta);
  assert.equal(r.P1.itCtn, 0); assert.equal(r.P1.ada, true);
});

const kpiRows = [
  { jenis: 'FOKUS', ch: 'LOCAL SPM EC BIG', bp: 'P1', nama: 'Sampo', sd: '' },
  { jenis: 'COTC', ch: 'LOCAL SPM EC BIG', bp: 'P1', nama: 'Sampo', sd: '' },
  { jenis: 'NPD', ch: 'LOCAL SPM EC BIG', bp: 'P2', nama: 'Sabun', sd: '' },
  { jenis: 'FOKUS', ch: 'LOCAL SPM EC BIG', bp: 'P3', nama: 'Teh', sd: '' }];
const toko = [{ kode: 'T1', nama: 'Toko', pjp: 'Senin', ch: 'LOCAL SPM', sub: 'LOCAL SPM EC BIG' }];

test('hitung: tanda Jasper dari daftar NPD dan insentif SKU Fokus', () => {
  const r = K.hitung({ toko, tx: [], kpi: kpiRows, trend: {}, tanggal: '2026-12-10', fokusRate: 1500,
    jasper: t => (t.sub === 'LOCAL SPM EC BIG' ? { P2: { rp: 5000, moq: 3, jenis: 'NPD' } } : {}) })[0];
  const f = r.kpi.FOKUS.kurang.find(x => x.bp === 'P1');
  assert.equal(f.rp, 1500); assert.equal(f.jp, undefined);
  const n = r.kpi.NPD.kurang[0];
  assert.deepEqual(n.jp, { rp: 5000, moq: 3, jenis: 'NPD', best: 0, got: false }); assert.equal(n.rp, undefined, 'NPD Jasper tidak memakai tarif Fokus');
  const c = r.kpi.COTC.kurang[0]; assert.equal(c.rp, undefined);
});

test('hitung: tanpa daftar Jasper dan tanpa tarif Fokus tidak ada insentif', () => {
  const r = K.hitung({ toko, tx: [], kpi: kpiRows, trend: {}, tanggal: '2026-12-10', fokusRate: 0, jasper: null })[0];
  assert.equal(r.kpi.FOKUS.kurang[0].rp, undefined); assert.equal(r.kpi.NPD.kurang[0].jp, undefined);
});

test('skuSemua: flag gabungan per basepack, jp dan rp terbawa', () => {
  const r = K.hitung({ toko, tx: [{ o: 'T1', iso: '2026-12-02', sku: 'S3', bp: 'P2', g: 100, q: 3 }], kpi: kpiRows, trend: {}, tanggal: '2026-12-10', fokusRate: 1500,
    jasper: () => ({ P2: { rp: 5000, moq: 3, jenis: 'NPD' } }) })[0];
  const l = T.skuSemua(r);
  const p1 = l.filter(i => i.bp === 'P1');
  assert.deepEqual(p1.map(i => i.jenis), ['COTC', 'FOKUS']);
  p1.forEach(i => assert.deepEqual(i.flags.slice().sort(), ['COTC', 'FOKUS']));
  const n = l.find(i => i.bp === 'P2'); assert.equal(n.sudah, true); assert.equal(n.jp.rp, 5000); assert.deepEqual(n.flags, ['NPD']);
  assert.equal(l.find(i => i.jenis === 'FOKUS' && i.bp === 'P1').rp, 1500);
});

test('insentif: Fokus per SKU, Jasper sekali per basepack walau dicentang di dua flag', () => {
  const r = K.hitung({ toko, tx: [], kpi: kpiRows.concat([{ jenis: 'NPD', ch: 'LOCAL SPM EC BIG', bp: 'P1', nama: 'Sampo', sd: '' }]), trend: {}, tanggal: '2026-12-10', fokusRate: 1500,
    jasper: () => ({ P1: { rp: 5000, moq: 3, jenis: 'NPD' } }) })[0];
  const by = { T1: r };
  const rec = sku => [{ tanggal: '2026-12-10', toko: 'T1', tugas: [], sku }];
  assert.deepEqual(T.insentif(rec(['FOKUS:P1']), by), { total: 6500, fokus: 1500, jasper: 5000, sku: 1 });
  assert.equal(T.insentif(rec(['FOKUS:P1', 'NPD:P1']), by).jasper, 5000, 'Jasper P1 hanya sekali');
  assert.equal(T.insentif(rec(['COTC:P1']), by).total, 5000, 'COTC tanpa tarif Fokus, tetap kena Jasper bila ada di daftar');
  assert.equal(T.insentif(rec(['FOKUS:P3']), by).total, 1500);
  assert.equal(T.insentif(rec(['FOKUS:TIDAKADA']), by).total, 0);
  assert.equal(T.insentif([], by).total, 0);
});

test('insentif: SKU yang sama di hari berbeda dihitung sekali, centang bulan lain tidak dihitung', () => {
  const r = K.hitung({ toko, tx: [], kpi: kpiRows, trend: {}, tanggal: '2026-12-10', fokusRate: 1500, jasper: null })[0];
  const by = { T1: r };
  const recs = [{ tanggal: '2026-12-08', toko: 'T1', tugas: [], sku: ['FOKUS:P1'] }, { tanggal: '2026-12-09', toko: 'T1', tugas: [], sku: ['FOKUS:P1', 'FOKUS:P3'] }, { tanggal: '2026-11-30', toko: 'T1', tugas: [], sku: ['FOKUS:P3'] }];
  assert.equal(T.insentif(recs, by, '2026-12-10').total, 3000);
  assert.equal(T.insentif(recs, by).total, 3000, 'tanpa tanggal data tetap sekali per toko dan SKU');
});

test('stokBp: parent desc ikut di tiap kode SKU yang ready', () => {
  const r = K.stokBp(stokDt(), peta, { S1: 'SAMPO 2X6X100ML' });
  assert.equal(r.P1.skus[0].par, 'SAMPO 2X6X100ML');
  assert.equal(K.stokBp(stokDt(), peta).P1.skus[0].par, '', 'tanpa pemetaan parent: kosong');
});

const soqTx = (q, iso = '2026-12-05') => ({ o: 'T1', iso, sku: 'S1', bp: 'P1', g: 100, q });
test('Fokus per SOQ: sisa SOQ, tercapai, dan fallback qty > 0 bila SOQ tidak ada', () => {
  const soq = (k, bp) => (k === 'T1' && bp === 'P1' ? 12 : 0);
  const f = (tx, o) => K.hitung(Object.assign({ toko, tx, kpi: kpiRows, trend: {}, tanggal: '2026-12-10', fokusRate: 1500, soq }, o || {}))[0].kpi.FOKUS;
  let a = f([soqTx(5)]).ada.find(x => x.bp === 'P1');
  assert.equal(a.soq, 12); assert.equal(a.qty, 5); assert.equal(a.sisa, 7); assert.equal(a.got, false);
  a = f([soqTx(5), soqTx(7, '2026-12-08')]).ada.find(x => x.bp === 'P1');
  assert.equal(a.sisa, 0); assert.equal(a.got, true, 'qty kumulatif bulan ini >= SOQ');
  const b = f([{ o: 'T1', iso: '2026-12-05', sku: 'S9', bp: 'P3', g: 1, q: 1 }]).ada.find(x => x.bp === 'P3');
  assert.equal(b.soq, 0); assert.equal(b.sisa, null); assert.equal(b.got, true, 'tanpa SOQ: qty > 0');
  assert.equal(f([]).kurang.find(x => x.bp === 'P3').got, false);
});

test('insentif toko yang sudah didapat: Fokus tercapai SOQ dan Jasper MOQ sekali order', () => {
  const soq = (k, bp) => (bp === 'P1' ? 12 : 0);
  const base = { toko, kpi: kpiRows.concat([{ jenis: 'NPD', ch: 'LOCAL SPM EC BIG', bp: 'P1', nama: 'Sampo', sd: '' }]), trend: {}, tanggal: '2026-12-10', fokusRate: 1500, soq, jasper: () => ({ P1: { rp: 5000, moq: 3, jenis: 'NPD' } }) };
  let r = K.hitung(Object.assign({ tx: [soqTx(12)] }, base))[0];
  assert.deepEqual(r.ins, { fokusN: 1, fokusRp: 1500, jasperN: 1, jasperRp: 5000, total: 6500 });
  r = K.hitung(Object.assign({ tx: [soqTx(2), soqTx(2, '2026-12-06')] }, base))[0];
  assert.equal(r.ins.jasperN, 0, 'MOQ harus tercapai dalam satu tanggal, bukan kumulatif');
  assert.equal(r.ins.fokusN, 0);
  assert.equal(r.kpi.NPD.ada.find(x => x.bp === 'P1').jp.best, 2);
});

test('insentif centang: yang sudah didapat dari data sistem tidak dihitung lagi sebagai perkiraan', () => {
  const soq = (k, bp) => (bp === 'P1' ? 12 : 0);
  const r = K.hitung({ toko, tx: [soqTx(12)], kpi: kpiRows, trend: {}, tanggal: '2026-12-10', fokusRate: 1500, soq })[0];
  const rec = [{ tanggal: '2026-12-10', toko: 'T1', tugas: [], sku: ['FOKUS:P1', 'FOKUS:P3'] }];
  assert.deepEqual(T.insentif(rec, { T1: r }, '2026-12-10'), { total: 1500, fokus: 1500, jasper: 0, sku: 1 }, 'P1 sudah didapat, hanya P3 yang jadi perkiraan');
});
