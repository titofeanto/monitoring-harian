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

// Baris supervisor: bukan DT tersendiri, dan hanya melihat DT-nya.
function sheetCtx(rows) {
  const head = ['kode_akses', 'peran', 'dt_kode', 'nama_dt', 'sheet_id', 'aktif', 'jabatan'];
  const sh = { getDataRange: () => ({ getValues: () => [head, ...rows] }) };
  const ss = { getSheetByName: n => n === 'DAFTAR_DT' ? sh : null, getSpreadsheetTimeZone: () => 'Asia/Jayapura' };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss }, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  vm.runInContext(`respondRank_ = me => ({ mode: 'rank', peran: me.peran, spv: me.spv, dt: me.dt_kode }); respond_ = r => ({ mode: 'dt', dt: r.dt_kode });`, ctx);
  return ctx;
}
const ROWS = [['kP', 'pusat', '', '', '', true, ''], ['kA', 'dt', 'DA', 'DT Alfa', 'sA', true, ''], ['kB', 'dt', 'DB', 'DT Beta', 'sB', true, '']];
for (const [nama, peran, jabatan] of [['peran spv', 'spv', ''], ['telanjur peran dt', 'dt', 'Supervisor'], ['spv berlabel', 'SPV', 'Supervisor Area']]) {
  test('baris supervisor (' + nama + ') tidak menggandakan DT dan terbatas ke DT-nya', () => {
    for (const rows of [[...ROWS, ['kS', peran, 'DA', 'DT Alfa', 'sA', true, jabatan]], [['kS', peran, 'DA', 'DT Alfa', 'sA', true, jabatan], ...ROWS]]) {
      const ctx = sheetCtx(rows), get = p => JSON.parse(ctx.doGet({ parameter: p }).getContent());
      assert.deepEqual(get({ code: 'kP' }).dts.map(d => d.kode), ['DA', 'DB']);
      const r = get({ code: 'kS', view: 'rank' });
      assert.deepEqual([r.peran, r.spv, r.dt], ['dt', true, 'DA']);
      assert.equal(r.masuk.jabatan, jabatan || 'Supervisor');
      assert.equal(get({ code: 'kS', dt: 'DB' }).dt, 'DA');
      assert.equal(get({ code: 'kA', view: 'rank' }).spv, false);
    }
  });
}
test('peran salah ketik tidak membuka semua DT', () => {
  const ctx = sheetCtx([...ROWS, ['kX', 'supervisor', 'DA', 'DT Alfa', 'sA', true, '']]);
  assert.equal(JSON.parse(ctx.doGet({ parameter: { code: 'kX', view: 'rank' } }).getContent()).peran, 'dt');
});
