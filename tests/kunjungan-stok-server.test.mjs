// stokKunjungan_: stok terbaru dan intransit satu DT untuk Kunjungan Toko, dibaca dari Sheet pusat. Data sintetis.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';

function setup(tabs, { failRead = false } = {}) {
  const store = {};
  const ss = { getSpreadsheetTimeZone: () => 'Asia/Jayapura', getSheetByName: () => null };
  const cache = { get: k => store[k] ?? null, getAll: ks => Object.fromEntries(ks.filter(k => k in store).map(k => [k, store[k]])), putAll: o => Object.assign(store, o), put: (k, v) => { store[k] = v; } };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss }, globals: { CacheService: { getScriptCache: () => cache }, Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  ctx.__tabs = tabs; ctx.__fail = failRead; ctx.__reads = 0;
  vm.runInContext(`readObjs_ = (ss, name) => { __reads++; if (__fail) throw new Error('baca gagal'); return (__tabs[name] || []).map(r => Object.assign({}, r)); };`, ctx);
  return ctx;
}
const plain = x => JSON.parse(JSON.stringify(x));
const row = (dt, tgl, sku, k, l, p, isi) => ({ dt_kode: dt, tanggal: tgl, sku, karton: k, lusin: l, pcs: p, isi, rpp: 99 });
const itRow = (dt, no, mat, q, eta = '2026-12-20') => ({ dt_kode: dt, shipment: no, status: 'x', tgl_kirim: '2026-12-10', eta, rencana: '', material: mat, deskripsi: 'x', qty_ctn: q, diunggah_pada: '2026-12-11T01:00:00Z', diunggah_oleh: 'x' });

test('hanya laporan stok terbaru DT itu; tanpa harga atau biaya', () => {
  const c = setup({ STOK_GUDANG: [row('D1', '2026-12-08', '100', 9, 0, 0, 12), row('D1', '2026-12-10', '100', 2, 1, 6, 24), row('D2', '2026-12-10', '100', 7, 0, 0, 12)] });
  const r = plain(vm.runInContext("stokKunjungan_('D1')", c));
  assert.equal(r.tanggal, '2026-12-10');
  assert.deepEqual(r.stok, [['100', 2, 1, 6, 24]]);
  assert.equal(r.intransit, null);
  assert.doesNotMatch(JSON.stringify(r), /99/);
});

test('intransit: shipment yang sudah di-uncheck (masuk) dan baris DT lain tidak ikut', () => {
  const c = setup({ STOK_GUDANG: [row('D1', '2026-12-10', '100', 1, 0, 0, 12)],
    INTRANSIT: [itRow('D1', 'A', '100', 4), itRow('D1', 'B', '100', 2, '2026-12-15'), itRow('D2', 'Z', '100', 8)], INTRANSIT_MASUK: [{ dt_kode: 'D1', shipment: 'B', oleh: 'x', pada: 'y' }] });
  const r = plain(vm.runInContext("stokKunjungan_('D1')", c));
  assert.deepEqual(r.intransit.shipments.map(s => s[0]), ['A']);
  assert.deepEqual(r.intransit.rows, [['A', '100', 4]]);
});

test('gagal baca atau kode DT kosong: null, tidak melempar galat', () => {
  assert.equal(vm.runInContext("stokKunjungan_('')", setup({})), null);
  assert.equal(vm.runInContext("stokKunjungan_('D1')", setup({}, { failRead: true })), null);
});

test('hasil di-cache: pemanggilan kedua tidak membaca Sheet lagi', () => {
  const c = setup({ STOK_GUDANG: [row('D1', '2026-12-10', '100', 1, 0, 0, 12)] });
  vm.runInContext("stokKunjungan_('D1')", c); const n = c.__reads;
  const r = plain(vm.runInContext("stokKunjungan_('D1')", c));
  assert.equal(c.__reads, n); assert.equal(r.tanggal, '2026-12-10');
});
