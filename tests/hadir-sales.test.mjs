// Kehadiran: akun salesman melihat hasil dirinya sendiri; daftar salesman terdaftar (tab DSR) ikut ke akun DT dan Pusat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';

const plain = v => JSON.parse(JSON.stringify(v));
const reg = [
  { kode_akses: 'kodeS21', peran: 'sales', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 'sA', aktif: true, kode_dsr: '021' },
  { kode_akses: 'kodeDT', peran: 'dt', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 'sA', aktif: true },
  { kode_akses: 'kodeB', peran: 'dt', dt_kode: 'D02', nama_dt: 'DT Beta', sheet_id: 'sB', aktif: true },
  { kode_akses: 'kodeP', peran: 'pusat', dt_kode: '', nama_dt: '', sheet_id: '', aktif: true },
];
const KEH = [['dt_kode', 'salesman', 'tanggal', 'jam', 'geo1', 'n'],
  ['D01', '21', '2026-12-01', '08:10', 1, 5], ['D01', '22', '2026-12-01', '09:30', 1, 4], ['D01', '07', '2026-12-01', '08:00', 1, 3], ['D02', '21', '2026-12-01', '08:00', 1, 2]];
const SM = [['dt_kode', 'salesman', 'nama'], ['D01', '21', 'Sales A'], ['D01', '22', 'Sales B'], ['D02', '21', 'Lain DT']];
const sheet = aoa => ({ getLastRow: () => aoa.length, getRange: (r, c, n, m) => ({ getValues: () => aoa.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + m)) }), getDataRange: () => ({ getValues: () => aoa }) });
function setup(dsrFor = () => [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', 'MT'], ['022', 'Sales B', 'MT'], ['23', 'Keluar', '-']]) {
  const tabs = { KEHADIRAN: KEH, SALES_MASTER: SM };
  const ss = { getSheetByName: n => (tabs[n] ? sheet(tabs[n]) : null), getSpreadsheetTimeZone: () => 'Asia/Jayapura' };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss }, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  ctx.__reg = reg; ctx.__dsr = dsrFor;
  vm.runInContext(`readRegistry_ = () => __reg; getPayload_ = id => { const d = __dsr(id); if (!d) throw new Error('gagal'); return { builtAt: 't', tabs: { DSR: d } }; };`, ctx);
  return ctx;
}
const get = (ctx, p) => JSON.parse(ctx.doGet({ parameter: p }).getContent());

test('salesman: hanya barisnya sendiri di DT sendiri, tanpa daftar salesman lain atau kode akses', () => {
  const r = get(setup(), { code: 'kodeS21', view: 'hadir' });
  assert.equal(r.mode, 'hadir'); assert.equal(r.saya, '21');
  assert.deepEqual(r.rows.map(x => [x[0], x[1]]), [['D01', '21']]);
  assert.deepEqual(r.sales.map(x => [x[0], x[1]]), [['D01', '21']]);
  assert.deepEqual(r.dts.map(d => d.kode), ['D01']);
  assert.ok(!('dsr' in r), 'daftar terdaftar tidak dikirim ke salesman');
  assert.ok(!/kodeS21|kodeDT|Lain DT|"22"|"07"|sA|sB/.test(JSON.stringify(r)));
});
test('salesman view lain tetap ditolak', () => {
  const ctx = setup();
  ['rank', 'gs', 'stok', 'kategori', 'poidm'].forEach(view => assert.equal(get(ctx, { code: 'kodeS21', view }).error, 'forbidden', view));
});
test('akun DT: daftar terdaftar dari tab DSR (kode dinormalkan, channel - dibuang), hanya DT sendiri', () => {
  const r = get(setup(), { code: 'kodeDT', view: 'hadir' });
  assert.deepEqual(plain(r.dsr), [['D01', '21'], ['D01', '22']]);
  assert.deepEqual(r.rows.map(x => x[1]).sort(), ['07', '21', '22']);
});
test('pusat: daftar terdaftar semua DT; DT yang gagal dibaca memberi dsr null untuk DT itu', () => {
  const ctx = setup(id => id === 'sB' ? null : [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'A', 'MT']]);
  const r = get(ctx, { code: 'kodeP', view: 'hadir' });
  assert.deepEqual(plain(r.dsr), [['D01', '21']]);
  assert.deepEqual(plain(r.dsrGagal), ['D02']);
});
