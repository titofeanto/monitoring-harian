// Hitungan murni halaman Distribusi SKU (assets/distribusi-calc.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
new Function('window', fs.readFileSync(new URL('../assets/distribusi-calc.js', import.meta.url), 'utf8'))(win);
const D = win.MHDist;

const TOKOS = [{ o: 'A', nama: 'Toko A', g: 'SPM', ch: 'LOCAL SPM', sm: 'ADITYA', pjp: 'Monday' }, { o: 'B', nama: 'Toko B', g: 'MINIS', ch: 'LOCAL MINIS', sm: 'AKBAR', pjp: 'Tuesday' },
  { o: 'C', nama: 'Toko C', g: 'SPM', ch: 'LOCAL SPM', sm: 'AKBAR', pjp: 'Friday' }, { o: 'D', nama: 'Toko D', g: 'LAIN', ch: 'TT', sm: 'AKBAR', pjp: 'Friday' }];
// bit0 = November, bit1 = Desember
const HASIL = { bulan: ['2026-11', '2026-12'], sumber: { '2026-11': 'trend', '2026-12': 'dms' }, tokos: TOKOS, tidakCocok: ['999'],
  item: [{ kode: 'K1', nama: 'Hairmask A', barcode: '8991', n: 1, sku: ['S1'], m: [1, 2, 3, 0] }, { kode: 'K2', nama: 'Hairmask B', barcode: '', n: 1, sku: ['S2'], m: [0, 0, 0, 0] }] };
const BRIEF = { id: 'T1', nama: 'Challenge', mulai: '2026-11-01', selesai: '2026-12-31', target_pct: 90, kode: ['K1', 'K2'] };

test('ringkas: toko target semua channel, beli per bulan, gabungan unik, persen, kurang ke target', () => {
  const r = D.ringkas(HASIL, BRIEF, { g: [], sm: [] });
  assert.equal(r.target, 4);
  const k1 = r.item[0];
  assert.deepEqual(k1.beli, [2, 2]); assert.equal(k1.gabung, 3); assert.equal(k1.pct, 75);
  assert.equal(k1.perlu, 4, '90% dari 4 toko = 3,6 dibulatkan ke atas 4'); assert.equal(k1.kurang, 1);
  assert.deepEqual(k1.belum.map(t => t.nama), ['Toko D']); assert.deepEqual(k1.sudah.map(t => [t.nama, t.bulan]), [['Toko A', ['2026-11']], ['Toko B', ['2026-12']], ['Toko C', ['2026-11', '2026-12']]]);
  assert.equal(r.item[1].gabung, 0); assert.equal(r.item[1].kurang, 4);
  assert.deepEqual(r.tidakCocok, ['999']);
});

test('ringkas: saringan channel dan salesman mengubah toko target', () => {
  const spm = D.ringkas(HASIL, BRIEF, { g: ['SPM'], sm: [] });
  assert.equal(spm.target, 2); assert.equal(spm.item[0].gabung, 2); assert.equal(spm.item[0].pct, 100); assert.equal(spm.item[0].kurang, 0, 'sudah melewati target');
  const sm = D.ringkas(HASIL, BRIEF, { g: [], sm: ['AKBAR'] });
  assert.equal(sm.target, 3); assert.deepEqual(sm.item[0].belum.map(t => t.nama), ['Toko D']);
  assert.equal(D.ringkas(HASIL, BRIEF, { g: ['SPM'], sm: ['ADITYA'] }).target, 1);
  assert.equal(D.ringkas(HASIL, BRIEF, { g: ['COSM'], sm: [] }).item[0].pct, null, 'tanpa toko target persen tidak ada');
});

test('ringkas: tanpa hasil atau bulan kosong tidak error; persen dibulatkan', () => {
  assert.equal(D.ringkas(null, BRIEF, { g: [], sm: [] }), null);
  const h3 = Object.assign({}, HASIL, { tokos: TOKOS.slice(0, 3), item: [{ kode: 'K1', nama: 'x', barcode: '', n: 1, sku: [], m: [1, 0, 0] }] });
  assert.equal(D.ringkas(h3, BRIEF, { g: [], sm: [] }).item[0].pct, 33);
});

test('gabungDt: jumlah beberapa DT per SKU, toko belum diberi nama DT, pilihan saringan dari semua DT', () => {
  const h2 = Object.assign({}, HASIL, { item: [{ kode: 'K1', nama: 'Hairmask A', barcode: '8991', n: 1, sku: ['S1'], m: [3, 3, 3, 3] }, { kode: 'K2', nama: 'Hairmask B', barcode: '', n: 1, sku: ['S2'], m: [0, 0, 0, 0] }] });
  const g = D.gabungDt({ A: D.ringkas(HASIL, BRIEF, { g: [], sm: [] }), B: D.ringkas(h2, BRIEF, { g: [], sm: [] }) }, { A: 'DT Alfa', B: 'DT Beta' }, BRIEF);
  assert.equal(g.target, 8); assert.equal(g.item[0].gabung, 7); assert.equal(g.item[0].pct, 88); assert.equal(g.item[0].perlu, 8); assert.equal(g.item[0].kurang, 1);
  assert.deepEqual(g.item[0].belum.map(t => [t.dt, t.nama]), [['DT Alfa', 'Toko D']]);
  assert.deepEqual(D.pilihan({ A: HASIL, B: h2 }).g, ['SPM', 'MINIS', 'LAIN']); assert.deepEqual(D.pilihan({ A: HASIL }).sm, ['ADITYA', 'AKBAR']);
});

test('nama bulan dan bulan sumber untuk keterangan', () => {
  assert.equal(D.namaBulan('2026-11'), 'Nov 2026'); assert.equal(D.namaBulan('2026-12'), 'Des 2026');
  assert.equal(D.catatanSumber({ '2026-11': 'kosong', '2026-12': 'dms' }), 'Data Nov 2026 belum ada (upload trend per outlet).');
  assert.equal(D.catatanSumber({ '2026-11': 'trend', '2026-12': 'dms' }), 'Nov 2026 dari trend per outlet (per bulan), Des 2026 dari extract (per tanggal).');
  assert.equal(D.catatanSumber({ '2026-12': 'dms' }), '');
});
