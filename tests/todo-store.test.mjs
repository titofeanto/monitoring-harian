// Antrean HP dan sinkron to-do kunjungan (assets/todo-store.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
function muatModul() {
  const mem = new Map(), win = { localStorage: { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) } };
  const src = n => fs.readFileSync(new URL('../assets/' + n, import.meta.url), 'utf8');
  new Function('window', src('todo-calc.js'))(win);
  new Function('window', src('todo-store.js'))(win);
  return { win, mem, C: win.MHTodoCalc, S: win.MHTodoStore };
}
const rec = (o = {}) => Object.assign({ tanggal: '2026-12-10', toko: 'A1', tugas: ['stok'], sku: [], pada: 't1', terkirim: false }, o);

test('simpan dan muat per kunci; salinan rusak jadi kosong', () => {
  const { S, mem } = muatModul();
  S.simpan('k1', { 'a|b': rec() });
  assert.deepEqual(Object.keys(S.muat('k1')), ['a|b']);
  assert.deepEqual(S.muat('k2'), {});
  mem.set('mh_todo_k3', '{rusak'); assert.deepEqual(S.muat('k3'), {});
});

test('sinkron sukses: menandai terkirim, mengirim per 40, lalu menggabung hasil server', async () => {
  const { S } = muatModul(), kirimanBaris = [];
  const state = {}; for (let i = 0; i < 45; i++) state['2026-12-10|T' + i] = rec({ toko: 'T' + i });
  const r = await S.sinkron({ state, kirim: async rows => { kirimanBaris.push(rows.length); }, ambil: async () => [{ tanggal: '2026-12-09', toko: 'Z9', tugas: ['pic'], sku: [] }] });
  assert.deepEqual(kirimanBaris, [40, 5]);
  assert.equal(r.gagal, 0); assert.equal(r.terkirim, 45);
  assert.ok(Object.values(r.state).every(b => b.terkirim));
  assert.deepEqual(r.state['2026-12-09|Z9'].tugas, ['pic']);
});

test('sinkron gagal: tetap belum terkirim, dan sinkron ulang tidak mengirim yang sudah terkirim', async () => {
  const { S } = muatModul();
  let state = { '2026-12-10|A1': rec(), '2026-12-10|B2': rec({ toko: 'B2' }) };
  let r = await S.sinkron({ state, kirim: async () => { throw new Error('offline'); }, ambil: async () => [] });
  assert.equal(r.gagal, 2); assert.ok(Object.values(r.state).every(b => !b.terkirim));
  const kirim = []; r = await S.sinkron({ state: r.state, kirim: async rows => kirim.push(...rows.map(x => x.toko)), ambil: async () => [] });
  assert.deepEqual(kirim.sort(), ['A1', 'B2']);
  const lagi = []; r = await S.sinkron({ state: r.state, kirim: async rows => lagi.push(...rows), ambil: async () => [] });
  assert.deepEqual(lagi, []);
});

test('centang berubah saat sinkron berjalan: tidak ditandai terkirim', async () => {
  const { S } = muatModul(), state = { '2026-12-10|A1': rec() }, live = { s: state };
  const r = await S.sinkron({ state, kirim: async () => { live.s = Object.assign({}, state, { '2026-12-10|A1': rec({ tugas: ['stok', 'pic'], pada: 't2' }) }); }, ambil: async () => [], sekarang: () => live.s });
  assert.equal(r.state['2026-12-10|A1'].terkirim, false);
  assert.deepEqual(r.state['2026-12-10|A1'].tugas, ['stok', 'pic']);
});

const rf = (o = {}) => Object.assign({ tanggal: '2026-12-10', toko: 'A1', tipe: 'sebelum', foto: 'data:image/jpeg;base64,AAAA' }, o);
test('foto: tambah ke antrean, ganti foto yang sama, tolak bila antrean penuh', () => {
  const { S } = muatModul();
  let f = S.muatFoto('x');
  f = S.tambahFoto(f, rf(), 't1').fo; f = S.tambahFoto(f, rf(), 't2').fo;
  assert.equal(f.q.length, 1); assert.equal(f.meta['2026-12-10|A1|sebelum'].pada, 't2');
  for (let i = 0; i < 3; i++) f = S.tambahFoto(f, rf({ toko: 'B' + i }), 't').fo;
  assert.equal(f.q.length, 4);
  assert.equal(S.tambahFoto(f, rf({ toko: 'Z' }), 't').error, 'penuh');
  assert.equal(S.tambahFoto(f, rf(), 't3').error, undefined, 'mengganti foto yang sama tetap boleh');
  S.simpanFoto('x', f); assert.equal(S.muatFoto('x').q.length, 4);
});
test('foto: sinkron mengirim antrean, gagal tetap antre, ambil menandai yang sudah di server', async () => {
  const { S } = muatModul();
  let f = S.tambahFoto(S.muatFoto('x'), rf(), 't').fo; f = S.tambahFoto(f, rf({ tipe: 'sesudah' }), 't').fo;
  let r = await S.sinkronFoto({ fo: f, kirim: async () => { throw new Error('offline'); }, ambil: async () => [] });
  assert.equal(r.gagal, 2); assert.equal(r.fo.q.length, 2);
  const kirim = []; r = await S.sinkronFoto({ fo: r.fo, kirim: async x => kirim.push(x.tipe), ambil: async () => [{ tanggal: '2026-12-09', toko: 'Z', tipe: 'sebelum', pada: 'p' }] });
  assert.deepEqual(kirim, ['sebelum', 'sesudah']); assert.equal(r.fo.q.length, 0);
  assert.equal(r.fo.meta['2026-12-10|A1|sebelum'].terkirim, true);
  assert.equal(r.fo.meta['2026-12-09|Z|sebelum'].terkirim, true);
});

test('centang yang diketuk selama ambil dari server berjalan tidak hilang (balapan sinkron)', async () => {
  const { S, C } = muatModul();
  let hidup = { '2026-12-10|A1': rec() };
  // sinkron tanpa baris belum terkirim (dipicu saat halaman dibuka): ambil lambat, pengguna mengetuk SKU baru di tengahnya
  hidup['2026-12-10|A1'].terkirim = true;
  const r = await S.sinkron({ state: Object.assign({}, hidup), sekarang: () => hidup, kirim: async () => {},
    ambil: async () => { hidup = C.ubah(hidup, '2026-12-10', 'A1', 'sku', 'FOKUS:P1', 't9'); return [{ tanggal: '2026-12-10', toko: 'A1', tugas: ['stok'], sku: [] }]; } });
  assert.deepEqual(r.state['2026-12-10|A1'].sku, ['FOKUS:P1'], 'centang baru bertahan walau server belum tahu');
  assert.equal(r.state['2026-12-10|A1'].terkirim, false, 'masih menunggu dikirim');
});

test('baris yang sudah diterima server ditandai terkirim, baris yang berubah sesudah dikirim tidak', async () => {
  const { S, C } = muatModul();
  let hidup = { '2026-12-10|A1': rec({ pada: 'p1' }), '2026-12-10|B2': rec({ toko: 'B2', pada: 'p1' }) };
  const r = await S.sinkron({ state: Object.assign({}, hidup), sekarang: () => hidup, kirim: async () => {},
    ambil: async () => { hidup = C.ubah(hidup, '2026-12-10', 'B2', 'tugas', 'harga', 'p2'); return []; } });
  assert.equal(r.state['2026-12-10|A1'].terkirim, true);
  assert.equal(r.state['2026-12-10|B2'].terkirim, false);
  assert.deepEqual(r.state['2026-12-10|B2'].tugas.sort(), ['harga', 'stok']);
});
