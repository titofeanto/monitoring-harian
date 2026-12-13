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

// Ringkasan per flag: jumlah SKU, sudah dibeli, Rp didapat menurut extract, dicentang, perkiraan tambahan Rp
const tokoRp = kode => ({ kode, nama: 'T' + kode, kpi: {
  FOKUS: { total: 2, ada: [{ bp: 'F1', nama: 'Fokus1', rp: 1000, got: true }], kurang: [{ bp: 'F2', nama: 'Fokus2', rp: 1000, got: false }] },
  NPD: { total: 2, ada: [{ bp: 'N1', nama: 'Npd1', jp: { rp: 5000, moq: 3, got: true } }], kurang: [{ bp: 'N2', nama: 'Npd2', jp: { rp: 7000, moq: 3, got: false } }] },
  COTC: { total: 1, ada: [], kurang: [{ bp: 'C1', nama: 'Cotc1' }] },
  THEMATIC: { total: 0, ada: [], kurang: [] }, MM: { total: 0, ada: [], kurang: [] }, BANDED: { total: 0, ada: [], kurang: [] } } });

test('ringkasFlag: jumlah, Rp didapat, centang dan perkiraan tambahan per flag', () => {
  const byKode = { A: tokoRp('A'), B: tokoRp('B') };
  const recs = [{ tanggal: '2026-12-10', toko: 'A', sku: ['FOKUS:F2', 'NPD:N2', 'COTC:C1', 'NPD:N1'] }, { tanggal: '2026-11-10', toko: 'B', sku: ['FOKUS:F2'] }];
  const r = T.ringkasFlag(Object.values(byKode), recs, '2026-12-13');
  const f = Object.fromEntries(r.flag.map(x => [x.j, x]));
  assert.deepEqual([f.FOKUS.n, f.FOKUS.sudah, f.FOKUS.rpAda, f.FOKUS.dic, f.FOKUS.rpDic], [4, 2, 2000, 1, 1000]);
  assert.deepEqual([f.NPD.n, f.NPD.sudah, f.NPD.rpAda, f.NPD.dic, f.NPD.rpDic], [4, 2, 10000, 2, 7000], 'NPD N1 sudah tercapai: dicentang tapi tanpa tambahan');
  assert.deepEqual([f.COTC.n, f.COTC.dic, f.COTC.uang], [2, 1, false], 'COTC tanpa Rp');
  assert.equal(f.FOKUS.uang, true);
  assert.deepEqual([f.FOKUS.rpMax, f.NPD.rpMax, f.COTC.rpMax], [4000, 24000, 0], 'maksimal = semua SKU berinsentif di semua toko');
  assert.deepEqual(r.total, { rpAda: 12000, rpMax: 28000, dic: 4, rpDic: 8000 }, 'centang bulan lain tidak dihitung');
  assert.equal(r.flag.some(x => x.j === 'MM'), false, 'flag tanpa SKU tidak muncul');
});

test('ringkasFlag: filter flag membatasi total, SKU yang sama di dua flag dihitung sekali di total', () => {
  const t = tokoRp('A'); t.kpi.COTC.kurang.push({ bp: 'N2', nama: 'Npd2', jp: { rp: 7000, moq: 3, got: false } });
  const recs = [{ tanggal: '2026-12-10', toko: 'A', sku: ['NPD:N2', 'COTC:N2'] }];
  const r = T.ringkasFlag([t], recs, '2026-12-13');
  assert.equal(r.total.rpDic, 7000);
  assert.equal(T.ringkasFlag([t], recs, '2026-12-13', 'COTC').total.rpDic, 7000);
  assert.equal(T.ringkasFlag([t], recs, '2026-12-13', 'FOKUS').total.rpDic, 0);
});

test('kosongkan: semua centang tugas dan SKU dihapus, ditandai belum terkirim agar server ikut kosong', () => {
  let s = {};
  s = T.ubah(s, '2026-12-10', 'A1', 'tugas', 'stok', 't1');
  s = T.ubah(s, '2026-12-10', 'A1', 'sku', 'COTC:12', 't2');
  s = T.ubah(s, '2026-12-11', 'B2', 'sku', 'NPD:21', 't3');
  s = T.ubah(s, '2026-12-11', 'C3', 'tugas', 'harga', 't4'); s = T.ubah(s, '2026-12-11', 'C3', 'tugas', 'harga', 't5');
  assert.equal(T.hitungCentang(s), 3, 'tugas dan SKU dihitung, baris yang sudah kosong tidak');
  const r = T.kosongkan(s, 't9');
  assert.equal(r.n, 3);
  assert.equal(T.hitungCentang(r.state), 0);
  assert.deepEqual(r.state['2026-12-10|A1'], { tanggal: '2026-12-10', toko: 'A1', tugas: [], sku: [], pada: 't9', terkirim: false });
  assert.equal(r.state['2026-12-11|C3'].pada, 't5', 'baris yang sudah kosong tidak disentuh');
  assert.equal(s['2026-12-10|A1'].tugas.length, 1, 'state asli tidak diubah');
  assert.equal(T.belumKirim(r.state).length, 3);
});

test('ringkasFlag: beberapa flag sekaligus (larik) membatasi total ke gabungan flag itu', () => {
  const t = tokoRp('A'), recs = [{ tanggal: '2026-12-10', toko: 'A', sku: ['FOKUS:F2', 'NPD:N2', 'COTC:C1'] }];
  assert.equal(T.ringkasFlag([t], recs, '2026-12-13', ['FOKUS', 'NPD']).total.rpDic, 8000, 'Fokus 1.000 + NPD 7.000');
  assert.equal(T.ringkasFlag([t], recs, '2026-12-13', ['FOKUS', 'NPD']).total.dic, 2, 'COTC tidak ikut');
  assert.equal(T.ringkasFlag([t], recs, '2026-12-13', ['COTC']).total.rpDic, 0);
  assert.equal(T.ringkasFlag([t], recs, '2026-12-13', []).total.dic, 3, 'larik kosong = semua flag');
  assert.equal(T.ringkasFlag([t], recs, '2026-12-13', new Set(['NPD'])).total.rpDic, 7000, 'Set juga diterima');
});
