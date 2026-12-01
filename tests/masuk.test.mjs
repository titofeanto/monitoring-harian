import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';

// Keterangan "Masuk sebagai": balasan membawa masuk {peran, jabatan, dt_kode, nama_dt}, tidak pernah kode akses atau sheet_id.
const reg = [
  { kode_akses: 'kodeSPV', peran: 'dt', dt_kode: 'DA', nama_dt: 'DT Alfa', sheet_id: 'sheetRAHASIA', aktif: true, jabatan: 'Supervisor' },
  { kode_akses: 'kodeDT', peran: 'dt', dt_kode: 'DA', nama_dt: 'DT Alfa', sheet_id: 'sheetRAHASIA', aktif: true, jabatan: '' },
  { kode_akses: 'kodeP', peran: 'pusat', dt_kode: '', nama_dt: '', sheet_id: '', aktif: true, jabatan: '' },
];
function setup() {
  const ss = { getSheetByName: () => null, getSpreadsheetTimeZone: () => 'Asia/Jayapura' };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss }, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  ctx.__reg = reg;
  vm.runInContext(`readRegistry_ = () => __reg; respondRank_ = () => ({ mode: 'rank', ok: 1 }); respondKategori_ = () => ({ error: 'boom' });`, ctx);
  return ctx;
}
const call = (ctx, code, view = 'rank') => JSON.parse(ctx.doGet({ parameter: { view, code } }).getContent());

test('akun supervisor: masuk memuat jabatan dan DT, tanpa kode atau sheet_id', () => {
  const r = call(setup(), 'kodeSPV');
  assert.deepEqual(JSON.parse(JSON.stringify(r.masuk)), { peran: 'dt', jabatan: 'Supervisor', dt_kode: 'DA', nama_dt: 'DT Alfa' });
  const raw = JSON.stringify(r);
  assert.ok(!raw.includes('kodeSPV') && !raw.includes('sheetRAHASIA'));
});
test('akun DT biasa dan pusat: jabatan kosong, peran tetap menentukan hak', () => {
  const ctx = setup();
  assert.equal(call(ctx, 'kodeDT').masuk.jabatan, '');
  assert.equal(call(ctx, 'kodeP').masuk.peran, 'pusat');
});
test('balasan error tidak membawa masuk; kode salah tetap invalid_code', () => {
  const ctx = setup();
  assert.equal(call(ctx, 'kodeSPV', 'kategori').masuk, undefined);
  assert.equal(call(ctx, 'salah').error, 'invalid_code');
});
