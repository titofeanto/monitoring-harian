// Tool upload: Norms SKU format baru (satu file dua DT, Basepack, #Norms_Qty) dibaca dan disamakan dengan format lama.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8');
const ctx = { SpreadsheetApp: {}, Utilities: {}, Session: {}, LockService: {} };
vm.createContext(ctx); vm.runInContext(src, ctx);
const plain = x => JSON.parse(JSON.stringify(x));
const spec = vm.runInContext('SPECS', ctx).filter(s => s.key === 'NORMS_SKU')[0];

const baru = [
  ['Applied filters:\nIncluded (1) 2026 (Year) + December (Month)'],
  ['DT Key', 'OutletCode', 'Outlet Name', 'Basepack', 'Category', 'SUB DIVISION2', 'PACKTYPE', '#Norms_Qty (in pcs)', '#Deliver_Qty (in pcs)', '% Qty Ach'],
  ['111-DT SATU', 'B1', 'TOKO A', 'AB12-SUNSILK SHAMPOO 9ML', 'HAIR', 'BEAUTY', 'Everbilled', 25200, 20, 0.5],
  ['222-DT DUA', 'B2', 'TOKO B', 'CD34-ROYCO 8G', 'FOOD', 'FOODS', 'Redlines', 100, 10, 0.1],
  ['111-DT SATU', 'B3', 'TOKO C', 'EF56-LIFEBUOY', 'SOAP', 'PERSONAL CARE', 'Width', 300, 0, 0],
];

test('format baru lolos pemeriksaan header (baris judul di atas header)', () => {
  const rows = baru.filter(r => r.length > 1);
  const h = ctx.findHeader_([['judul'], ...rows], Object.assign({}, spec, { maxScan: 3 }));
  assert.equal(h.ok, true);
});

test('adaptNorms_: Basepack jadi LEVEL-9 (kode), #Norms_Qty jadi Target SOQ, hanya baris DT ini', () => {
  const rows = baru.slice(1);
  const a = plain(ctx.adaptNorms_(rows, '111'));
  assert.equal(a[0][3], 'LEVEL-9'); assert.equal(a[0][7], 'Target SOQ (in pcs)');
  assert.deepEqual(a.slice(1).map(r => [r[1], r[3], r[7]]), [['B1', 'AB12', 25200], ['B3', 'EF56', 300]]);
  assert.deepEqual(plain(ctx.adaptNorms_(rows, '222')).slice(1).map(r => r[1]), ['B2']);
  assert.ok(ctx.findHeader_(a, spec).ok, 'hasil dikenali sebagai Norms SKU');
});

test('adaptNorms_: DT tidak ada di file ditolak dengan pesan jelas; format lama tidak berubah', () => {
  assert.throws(() => ctx.adaptNorms_(baru.slice(1), '999'), /tidak berisi data DT 999\. DT di file: 111, 222/);
  const lama = [['PACKTYPE', 'OutletCode', 'LEVEL-9', 'SUB DIVISION2', 'Target SOQ (in pcs)'], ['Redlines', 'B9', 'ZZ9', 'FOODS', 5]];
  assert.deepEqual(plain(ctx.adaptNorms_(lama, '111')), lama);
});

test('adaptNorms_: DT Key dengan spasi dikenali; DT Key kosong semua tidak memfilter; Basepack tanpa tanda - diberi catatan', () => {
  const sp = baru.slice(1).map((r, i) => i ? [r[0].replace('-', ' - ')].concat(r.slice(1)) : r);
  assert.deepEqual(plain(ctx.adaptNorms_(sp, '111')).slice(1).map(r => r[1]), ['B1', 'B3']);
  const kosong = baru.slice(1).map((r, i) => i ? [''].concat(r.slice(1)) : r);
  assert.equal(ctx.adaptNorms_(kosong, '111').length, 4);
  const tanpa = baru.slice(1).map((r, i) => i === 1 ? r.slice(0, 3).concat(['TANPA KODE'], r.slice(4)) : r);
  const a = ctx.adaptNorms_(tanpa, '111'); assert.match(a.catatan[0], /1 baris Basepack tanpa tanda/);
});

test('writeTab_: validasi data lama di tab dihapus supaya kolom yang bergeser tidak ditolak Sheets', () => {
  const calls = [];
  const rng = () => ({ setNumberFormat() { return this; }, setValues() { return this; }, clearDataValidations() { calls.push('validasi'); return this; } });
  const sh = { clearContents() { calls.push('isi'); }, getMaxRows: () => 1000, getMaxColumns: () => 20, getLastRow: () => 1000, getLastColumn: () => 20, insertRowsAfter() {}, insertColumnsAfter() {}, getRange: rng };
  const ss = { getSheetByName: () => sh, insertSheet: () => sh };
  ctx.writeTab_(ss, spec, [['DT Key', 'OutletCode', 'Outlet Name', 'LEVEL-9', 'Category', 'SUB DIVISION2', 'PACKTYPE', 'Target SOQ (in pcs)'], ['1-X', 'B1', 'TOKO', 'AB12', 'H', 'B', 'Everbilled', 5]], false);
  assert.ok(calls.includes('validasi'), calls.join(','));
});
