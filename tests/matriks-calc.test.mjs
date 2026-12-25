// Hitungan murni Matriks SKU KPI (assets/matriks-calc.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
new Function('window', fs.readFileSync(new URL('../assets/matriks-calc.js', import.meta.url), 'utf8'))(win);
const X = win.MHMatriks;
const plain = v => JSON.parse(JSON.stringify(v));

const it = (bp, qty, o = {}) => Object.assign({ bp, nama: 'SKU ' + bp, bu: 'HC', qty }, o);
const kpi = (j, ada, kurang) => ({ [j]: { total: ada.length + kurang.length, ada, kurang } });
const toko = (kode, nama, k, o = {}) => Object.assign({ kode, nama, pjp: 'Monday', ch: 'LOCAL SPM', sub: 'LOCAL SPM EC BIG', kpi: k }, o);
// FOKUS dengan SOQ: got = qty >= soq
const F = (bp, qty, soq) => it(bp, qty, { soq, rp: 1000, got: qty >= soq });
const DSR = [
  { nama: 'ADITYA', kunj: [
    toko('A', 'Toko A', kpi('FOKUS', [F('b1', 6, 6), F('b2', 2, 6)], [F('b3', 0, 6)])),                      // b1 tercapai, b2 masuk di bawah SOQ, b3 belum
    toko('B', 'Toko B', kpi('FOKUS', [F('b1', 12, 6)], [F('b2', 0, 6)]), { ch: 'LOCAL MINIS', sub: 'LOCAL MINIS BIG' })] },   // B tidak punya b3 di daftarnya
  { nama: 'AKBAR', kunj: [toko('C', 'Toko C', kpi('FOKUS', [], [F('b1', 0, 6), F('b2', 0, 6), F('b3', 0, 6)]))] }];

test('flagTersedia: hanya flag yang punya SKU, urut tetap', () => {
  const d = [{ nama: 'X', kunj: [toko('A', 'A', Object.assign({}, kpi('MM', [it('m1', 1)], []), kpi('FOKUS', [], [F('b1', 0, 1)])))] }];
  assert.deepEqual(plain(X.flagTersedia(d)).map(f => [f.j, f.skus]), [['FOKUS', 1], ['MM', 1]]);
  assert.deepEqual(X.flagTersedia([{ nama: 'X', kunj: null }]), []);
});

test('susun: kolom SKU gabungan daftar toko, sel tercapai, masuk, belum, dan bukan daftar', () => {
  const m = plain(X.susun(DSR, 'FOKUS', {}));
  assert.deepEqual(m.skus.map(s => [s.bp, s.punya, s.sudah]), [['b1', 3, 2], ['b2', 3, 1], ['b3', 2, 0]], 'b3 hanya ada di daftar toko A dan C; sudah = qty > 0');
  const a = m.tokos.find(t => t.kode === 'A');
  assert.deepEqual([a.sel.b1.st, a.sel.b2.st, a.sel.b3.st], ['tercapai', 'masuk', 'belum']);
  assert.deepEqual([a.tercapai, a.n], [1, 3]);
  const b = m.tokos.find(t => t.kode === 'B');
  assert.equal(b.sel.b3, undefined, 'bukan daftar toko B'); assert.deepEqual([b.sel.b1.st, b.sel.b2.st], ['tercapai', 'belum']);
  assert.equal(a.sel.b1.qty, 6); assert.equal(a.sel.b2.pct, 2 / 6); assert.equal(m.tokos.find(t => t.kode === 'A').sm, 'ADITYA');
});

test('susun: urutan paling kurang dulu, nama, atau satu kolom SKU; saringan', () => {
  const ur = (o, s = {}) => X.susun(DSR, 'FOKUS', s, o).tokos.map(t => t.kode).join('');
  assert.equal(ur({}), 'CAB', 'kurang terbanyak: C 0/3, A 1/3, B 1/2 (kurang 1)');
  assert.equal(ur({ urut: 'nama' }), 'ABC');
  assert.equal(ur({ urut: 'sku', bp: 'b2' }), 'CBA', 'belum beli SKU itu dulu, lalu masuk, lalu tercapai');
  assert.equal(ur({}, { sm: 'AKBAR' }), 'C'); assert.equal(ur({}, { ch: 'LOCAL MINIS' }), 'B');
  assert.equal(ur({}, { q: 'toko a' }), 'A'); assert.equal(ur({}, { kurang: true }), 'CAB');
  assert.equal(X.susun(DSR, 'FOKUS', { kurang: true }).tokos.length, 3);
  const lengkap = [{ nama: 'Z', kunj: [toko('Z', 'Z', kpi('FOKUS', [F('b1', 9, 6)], []))] }];
  assert.equal(X.susun(lengkap, 'FOKUS', { kurang: true }).tokos.length, 0, 'toko yang semua SKU-nya tercapai disembunyikan');
});

test('flag tanpa target: ada = tercapai; NPD memakai MoQ; pilihan saringan', () => {
  const N = (bp, qty, got) => it(bp, qty, { jp: { rp: 2000, moq: 3, got } });
  const d = [{ nama: 'S', kunj: [toko('A', 'A', Object.assign({}, kpi('NPD', [N('n1', 5, true), N('n2', 1, false)], []), kpi('COTC', [it('c1', 2)], [it('c2', 0)])), { ch: 'X', sub: '' })] }];
  const n = plain(X.susun(d, 'NPD', {})).tokos[0].sel;
  assert.deepEqual([n.n1.st, n.n2.st, n.n2.pct], ['tercapai', 'masuk', 1 / 3]);
  const c = plain(X.susun(d, 'COTC', {})).tokos[0].sel;
  assert.deepEqual([c.c1.st, c.c2.st, c.c1.pct], ['tercapai', 'belum', null], 'COTC: qty > 0 = tercapai, tanpa persen');
  const pl = plain(X.pilihan(DSR, 'FOKUS'));
  assert.deepEqual([pl.sm, pl.ch, pl.bu], [['ADITYA', 'AKBAR'], ['LOCAL MINIS', 'LOCAL SPM'], ['HC']]);
  assert.deepEqual(pl.sku.map(x => [x.bp, x.nama, x.bu]), [['b1', 'SKU b1', 'HC'], ['b2', 'SKU b2', 'HC'], ['b3', 'SKU b3', 'HC']]);
});

test('susun: saringan kategori (BU) dan pilihan SKU membatasi kolom, ringkasan toko ikut, toko tanpa SKU terpilih hilang', () => {
  const mix = [{ nama: 'S', kunj: [
    toko('A', 'Toko A', kpi('FOKUS', [Object.assign(F('h1', 6, 6), { bu: 'HC' })], [Object.assign(F('p1', 0, 6), { bu: 'PC' }), Object.assign(F('p2', 6, 6), { bu: 'PC' })])),
    toko('B', 'Toko B', kpi('FOKUS', [], [Object.assign(F('h1', 0, 6), { bu: 'HC' })]))] }];
  const all = plain(X.susun(mix, 'FOKUS', {}));
  assert.deepEqual(all.skus.map(s => s.bp), ['h1', 'p1', 'p2']); assert.deepEqual(all.tokos.map(t => [t.kode, t.tercapai, t.n]), [['A', 2, 3], ['B', 0, 1]], 'sama-sama kurang 1: urut nama');
  const pc = plain(X.susun(mix, 'FOKUS', { bu: ['PC'] }));
  assert.deepEqual(pc.skus.map(s => s.bp), ['p1', 'p2'], 'hanya kategori PC'); assert.deepEqual(pc.tokos.map(t => [t.kode, t.tercapai, t.n]), [['A', 1, 2]], 'Toko B tidak punya SKU PC: tidak tampil; ringkasan A hanya dari SKU yang tampil');
  const sk = plain(X.susun(mix, 'FOKUS', { sku: ['h1', 'p2'] }));
  assert.deepEqual(sk.skus.map(s => s.bp), ['h1', 'p2']); assert.deepEqual(sk.tokos.map(t => [t.kode, t.tercapai, t.n]), [['B', 0, 1], ['A', 2, 2]]);
  assert.deepEqual(plain(X.susun(mix, 'FOKUS', { bu: ['HC'], sku: ['p1'] })).tokos, [], 'kategori dan SKU saling membatasi');
  assert.deepEqual(plain(X.pilihan(mix, 'FOKUS')).bu, ['HC', 'PC']);
});

test('susun: saringan Category (Oral Care, Skin Cleansing, ...) terpisah dari Divisi; pilihan Category dari data', () => {
  const mix = [{ nama: 'S', kunj: [toko('A', 'Toko A', kpi('FOKUS', [Object.assign(F('o1', 6, 6), { bu: 'pc', cat: 'Oral Care' })],
    [Object.assign(F('s1', 0, 6), { bu: 'pc', cat: 'Skin Cleansing' }), Object.assign(F('d1', 0, 6), { bu: 'hc', cat: 'Dishwash' }), Object.assign(F('x1', 0, 6), { bu: 'pc' })]))] }];
  const pl = plain(X.pilihan(mix, 'FOKUS'));
  assert.deepEqual(pl.cat, ['Dishwash', 'Oral Care', 'Skin Cleansing'], 'SKU tanpa category tidak jadi pilihan'); assert.deepEqual(pl.bu, ['hc', 'pc']);
  const oral = plain(X.susun(mix, 'FOKUS', { cat: ['Oral Care', 'Skin Cleansing'] }));
  assert.deepEqual(oral.skus.map(s => s.bp), ['o1', 's1']);
  assert.deepEqual(plain(X.susun(mix, 'FOKUS', { cat: ['Oral Care'], bu: ['hc'] })).tokos, [], 'Divisi dan Category saling membatasi');
  assert.deepEqual(plain(X.susun(mix, 'FOKUS', { bu: ['pc'] })).skus.map(s => s.bp), ['o1', 's1', 'x1']);
  assert.deepEqual(pl.sku.map(x => x.cat), ['Oral Care', 'Skin Cleansing', 'Dishwash', '']);
});

test('Banded: beli bulan lalu dalam kuartal = tercapai dengan penanda bulan; beli bulan data tidak diberi penanda', () => {
  const d = [{ nama: 'X', kunj: [toko('A', 'A', kpi('BANDED', [it('b1', 3, { lalu: ['2026-10'] })], [it('b2', 0, { lalu: ['2026-10', '2026-11'] }), it('b3', 0)]))] }];
  const m = plain(X.susun(d, 'BANDED', {}));
  const s = m.tokos[0].sel;
  assert.deepEqual([s.b1.st, s.b1.lalu], ['tercapai', undefined]);
  assert.deepEqual([s.b2.st, s.b2.lalu], ['tercapai', '2026-11'], 'bulan terakhir beli');
  assert.equal(s.b3.st, 'belum');
  assert.deepEqual([m.tokos[0].tercapai, m.tokos[0].missing], [2, 1]);
  assert.deepEqual(m.skus.map(k => k.sudah), [1, 1, 0]);
});

test('jumlah pembeli dan kolom SKU mengikuti toko yang lolos saringan', () => {
  const m = X.susun(DSR,'FOKUS',{q:'Toko B'});
  assert.deepEqual(plain(m.skus.map(s=>[s.bp,s.punya,s.sudah])),[['b1',1,1],['b2',1,0]]);
  assert.equal(X.susun(DSR,'FOKUS',{q:'toko fiktif',kurang:true}).matched,0);
  assert.equal(X.susun(DSR,'FOKUS',{sm:'AKBAR'}).skus[0].sudah,0);
});
