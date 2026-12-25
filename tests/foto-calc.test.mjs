import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const w = {}; vm.runInNewContext(fs.readFileSync(new URL('../assets/foto-calc.js', import.meta.url), 'utf8'), { window: w });
const C = w.MHFotoCalc;
const plain = v => JSON.parse(JSON.stringify(v));
const SENIN = '2026-11-30';

test('fitSize: mengecilkan sisi terpanjang, tidak memperbesar', () => {
  assert.deepEqual(plain(C.fitSize(4000, 3000, 1280)), { w: 1280, h: 960 });
  assert.deepEqual(plain(C.fitSize(3000, 4000, 1280)), { w: 960, h: 1280 });
  assert.deepEqual(plain(C.fitSize(800, 600, 1280)), { w: 800, h: 600 });
  assert.deepEqual(plain(C.fitSize(0, 0, 1280)), { w: 0, h: 0 });
});
test('stateOf: foto minggu lalu = lama, status tidak dikenal = menunggu', () => {
  assert.equal(C.stateOf(undefined, SENIN), 'belum');
  assert.equal(C.stateOf({ pada: '2026-11-29T23:59:00', status: 'lolos' }, SENIN), 'lama');
  assert.equal(C.stateOf({ pada: '2026-11-30T00:00:00', status: 'lolos' }, SENIN), 'lolos');
  assert.equal(C.stateOf({ pada: '2026-12-01T10:00:00', status: 'ulang' }, SENIN), 'ulang');
  assert.equal(C.stateOf({ pada: '2026-12-01T10:00:00', status: '' }, SENIN), 'menunggu');
});
const J = [{ k: 'pajangan' }, { k: 'banded' }];
const T = [{ id: 'a', nama: 'Zeta', area: 'Timika', channel: 'LMT SPM' }, { id: 'b', nama: 'Alfa', area: 'Timika', channel: 'LOCAL MINIS' }, { id: 'c', nama: 'Beta', area: 'Sorong', channel: 'HABA DT' }];
const F = {
  'a|pajangan': { pada: '2026-12-01T08:00:00', status: 'ulang' },
  'b|pajangan': { pada: '2026-12-01T09:00:00', status: 'menunggu' }, 'b|banded': { pada: '2026-12-01T07:00:00', status: 'menunggu' },
  'c|pajangan': { pada: '2026-12-01T09:00:00', status: 'lolos' }, 'c|banded': { pada: '2026-12-01T09:00:00', status: 'lolos' },
};
test('urutToko: perlu diulang dulu, lalu belum foto, lalu nama; pencarian menyaring', () => {
  assert.deepEqual(plain(C.urutToko(T, F, J, SENIN, '').map(x => x.t.id)), ['a', 'b', 'c']);
  assert.deepEqual(plain(C.urutToko(T, F, J, SENIN, 'sorong').map(x => x.t.id)), ['c']);
  assert.deepEqual(plain(C.urutToko(T, F, J, SENIN, 'zeta')[0].st), ['ulang', 'belum']);
});
test('antrean: hanya menunggu minggu ini, paling lama dulu', () => {
  assert.deepEqual(plain(C.antrean(T, F, J, SENIN).map(x => x.t.id + '|' + x.j.k)), ['b|banded', 'b|pajangan']);
  assert.equal(C.antrean(T, F, J, '2026-12-07').length, 0);
});
test('qTambah: item baru menggantikan yang sama, batas penuh', () => {
  const a = { dt: 'D', toko: 'a', jenis: 'pajangan', foto: '1' };
  let r = C.qTambah([], a, 2); assert.equal(r.list.length, 1);
  r = C.qTambah(r.list, Object.assign({}, a, { foto: '2' }), 2); assert.deepEqual(plain(r.list.map(x => x.foto)), ['2']);
  r = C.qTambah(r.list, { dt: 'D', toko: 'b', jenis: 'banded', foto: '3' }, 2); assert.equal(r.list.length, 2);
  r = C.qTambah(r.list, { dt: 'D', toko: 'c', jenis: 'banded', foto: '4' }, 2); assert.equal(r.penuh, true);
  assert.equal(r.list.length, 2);
});

test('foto baru dan akun lain tetap ada saat unggahan lama selesai', () => {
  const old = { code:'A', dt:'D', toko:'T', jenis:'rak', foto:'lama' };
  const other = { ...old, code:'B' }, next = { ...old, foto:'baru' };
  const q = C.qTambah([old, other], next, 5).list;
  assert.deepEqual(plain(C.qSelesai(q, old)), [other, next]);
  assert.deepEqual(plain(C.qSelesai(q, next)), [other]);
});
