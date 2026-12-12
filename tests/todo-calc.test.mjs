// Logika to-do kunjungan (assets/todo-calc.js). Murni, tanpa DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
new Function('window', fs.readFileSync(new URL('../assets/todo-calc.js', import.meta.url), 'utf8'))(win);
const T = win.MHTodoCalc;
const toko = () => ({ kode: 'A1', nama: 'Toko A', kpi: {
  COTC: { total: 2, ada: [{ bp: '11', nama: 'Sabun' }], kurang: [{ bp: '12', nama: 'Sampo' }] },
  NPD: { total: 1, ada: [], kurang: [{ bp: '21', nama: 'Baru' }] },
  MM: { total: 0, ada: [], kurang: [] }, BANDED: { total: 0, ada: [], kurang: [] }, FOKUS: { total: 0, ada: [], kurang: [] } } });

test('lima tugas tetap dengan kunci tetap', () => {
  assert.deepEqual(T.TUGAS.map(t => t[0]), ['pajangan', 'stok', 'harga', 'promo']);
});

test('skuItems hanya SKU yang belum masuk, urut jenis', () => {
  assert.deepEqual(T.skuItems(toko()).map(x => [x.key, x.nama]), [['COTC:12', 'Sampo'], ['NPD:21', 'Baru']]);
  assert.deepEqual(T.skuItems({ kpi: {} }), []);
});

test('statusSku: terbaca, menunggu, tidak, lewat', () => {
  const rec = { tanggal: '2026-12-10', sku: ['COTC:11', 'COTC:12', 'NPD:21'] };
  const s = T.statusSku(rec, toko(), '2026-12-11');
  assert.deepEqual(s, { 'COTC:11': 'terbaca', 'COTC:12': 'tidak', 'NPD:21': 'tidak' });
  assert.equal(T.statusSku(rec, toko(), '2026-12-10')['COTC:12'], 'menunggu', 'extract belum lewat tanggal kunjungan');
  assert.equal(T.statusSku(rec, toko(), '2026-12-10')['COTC:11'], 'terbaca', 'sudah terbaca walau extract sama');
  assert.equal(T.statusSku(rec, toko(), '2027-01-05')['COTC:12'], 'lewat', 'bulan berbeda tidak dibandingkan');
});

test('ubah: centang lalu batal, dan menandai belum terkirim', () => {
  let s = {};
  s = T.ubah(s, '2026-12-10', 'A1', 'tugas', 'stok', 't1');
  assert.deepEqual(s['2026-12-10|A1'].tugas, ['stok']);
  assert.equal(s['2026-12-10|A1'].terkirim, false);
  s = T.ubah(s, '2026-12-10', 'A1', 'sku', 'COTC:12', 't2');
  s = T.ubah(s, '2026-12-10', 'A1', 'tugas', 'stok', 't3');
  assert.deepEqual(s['2026-12-10|A1'].tugas, []);
  assert.deepEqual(s['2026-12-10|A1'].sku, ['COTC:12']);
  assert.equal(T.belumKirim(s).length, 1);
});

test('gabung: baris belum terkirim di HP menang, sisanya dari server', () => {
  const lokal = { '2026-12-10|A1': { tanggal: '2026-12-10', toko: 'A1', tugas: ['stok'], sku: [], pada: 't', terkirim: false } };
  const g = T.gabung(lokal, [{ tanggal: '2026-12-10', toko: 'A1', tugas: ['promo'], sku: [] }, { tanggal: '2026-12-09', toko: 'B2', tugas: ['harga'], sku: ['NPD:21'] }]);
  assert.deepEqual(g['2026-12-10|A1'].tugas, ['stok']);
  assert.deepEqual(g['2026-12-09|B2'].sku, ['NPD:21']);
  assert.equal(g['2026-12-09|B2'].terkirim, true);
});

test('ringkas: hitung tugas, SKU per status, dan daftar tidak terbaca', () => {
  const recs = [{ tanggal: '2026-12-10', toko: 'A1', tugas: ['stok', 'promo'], sku: ['COTC:11', 'COTC:12'] }];
  const r = T.ringkas(recs, { A1: toko() }, '2026-12-11');
  assert.equal(r.tugas, 2); assert.equal(r.sku, 2); assert.equal(r.terbaca, 1); assert.equal(r.tidak, 1); assert.equal(r.menunggu, 0);
  assert.deepEqual(r.tidakList, [{ toko: 'Toko A', nama: 'Sampo', tanggal: '2026-12-10' }]);
});

test('skuSemua: kurang lalu sudah dibeli per jenis, dengan kategori BU', () => {
  const t = toko(); t.kpi.COTC.kurang[0].bu = 'FOODS'; t.kpi.COTC.ada[0].bu = 'HOME CARE';
  assert.deepEqual(T.skuSemua(t).map(x => [x.key, x.sudah, x.bu]), [['COTC:12', false, 'FOODS'], ['COTC:11', true, 'HOME CARE'], ['NPD:21', false, '']]);
});
test('fotoLengkap butuh sebelum dan sesudah', () => {
  const m = { '2026-12-10|A1|sebelum': { pada: 't' } };
  assert.equal(T.fotoLengkap(m, '2026-12-10', 'A1'), false);
  m['2026-12-10|A1|sesudah'] = { pada: 't' };
  assert.equal(T.fotoLengkap(m, '2026-12-10', 'A1'), true);
  assert.equal(T.fotoLengkap(m, '2026-12-11', 'A1'), false);
});
test('ringkas tidak menghitung tugas lama yang sudah dihapus', () => {
  const r = T.ringkas([{ tanggal: '2026-12-10', toko: 'A1', tugas: ['stok', 'pic'], sku: [] }], { A1: toko() }, '2026-12-11');
  assert.equal(r.tugas, 1);
});
