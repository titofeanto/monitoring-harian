// Tool upload: pembaca Perfect Stores format baru (sheet Outlet PS + Detail SKU + Outlet x Category). Data sintetis, bukan data asli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8');
const ctx = { SpreadsheetApp: {}, Utilities: {}, Session: {}, LockService: {} };
vm.createContext(ctx); vm.runInContext(src, ctx);
const plain = x => JSON.parse(JSON.stringify(x));

const H_OUT = ['Data s/d', 'Periode', 'Kode DT', 'Nama Distributor', 'Kode Outlet', 'Nama Outlet', 'Channel', 'Status Audit', 'Status PS', 'Total KPI Achieve', 'Target KPI', 'Flag PS (1/0)',
  'COTC Score', 'COTC Achieve', 'NPD Score', 'NPD Achieve', 'SOS Score', 'SOS Achieve', 'SSTD Score', 'SSTD Achieve', 'Banded EVB Score', 'Banded EVB Achieve'];
const out = [H_OUT,
  ['2026-12-10', '2026-12', 111, 'DT SATU', '900000000000000001', 'TOKO A', 'LMT SPM', 'Sudah audit', 'PS LITE', 3, 3, 1, 0.92, 1, 0.8, 1, 0.4, 1, 0.6, 1, 1, 1],
  ['2026-12-10', '2026-12', 111, 'DT SATU', '900000000000000002', 'TOKO B', 'LMT FG', 'Sudah audit', 'NOT PERFECT', 1, 3, 0, 0.5, 0, 0.8, 1, 0.4, 1, '', '', 0, 0],
  ['2026-12-10', '2026-12', 111, 'DT SATU', '900000000000000003', 'TOKO C', 'LMT FG', 'Belum audit', 'Belum audit', '', '', '', '', '', '', '', '', '', '', '', '', ''],
  ['2026-12-10', '2026-12', 222, 'DT DUA', '900000000000000004-2', 'TOKO D CAB 2', 'LMT FG', 'Sudah audit', 'PS FULL', 5, 5, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];
const H_DET = ['Data s/d', 'Periode', 'Kode DT', 'Nama Distributor', 'Kode Outlet', 'Nama Outlet', 'Channel', 'KPI', 'Category', 'SKU Code', 'Barcode', 'SKU Name', 'Compliance Raw', 'Available (1/0)', 'Status SKU', 'Hitung (1=unik)', 'Catatan', 'Jml Audit (info)'];
const det = [H_DET,
  ['2026-12-10', '2026-12', 111, 'DT SATU', '900000000000000002', 'TOKO B', 'LMT FG', 'COTC', 'Hair Care', 1001, '899', 'SKU SATU', 0, 0, 'Tidak Tersedia', 1, '', 1],
  ['2026-12-10', '2026-12', 111, 'DT SATU', '900000000000000002', 'TOKO B', 'LMT FG', 'COTC', 'Hair Care', 1002, '898', 'SKU DUA', 2, 1, 'Tersedia', 1, '', 1],
  ['2026-12-10', '2026-12', 111, 'DT SATU', '900000000000000002', 'TOKO B', 'LMT FG', 'NPD', 'Body Care', 2001, '897', 'SKU NPD', 0, 0, 'Tidak Tersedia', 1, '', 1],
  ['2026-12-10', '2026-12', 111, 'DT SATU', '900000000000000002', 'TOKO B', 'LMT FG', 'NPD', 'Body Care', 2001, '897', 'SKU NPD', 0, 0, 'Tidak Tersedia', 0, 'Duplikat', 1],
  ['2026-12-10', '2026-12', 111, 'DT SATU', '999999999999999999', 'TOKO ASING', 'LMT FG', 'COTC', 'Hair Care', 1003, '896', 'SKU TIGA', 0, 0, 'Tidak Tersedia', 1, '', 1],
];
const cat = [['Data s/d', 'Kode DT', 'Nama Distributor', 'Kode Outlet', 'Nama Outlet', 'KPI', 'Category', 'SKU Dicek', 'Tersedia', 'Tidak Tersedia', '% Tersedia (info)'],
  ['2026-12-10', 111, 'DT SATU', '900000000000000002', 'TOKO B', 'COTC', 'Hair Care', 2, 1, 1, 0.5],
  ['2026-12-10', 111, 'DT SATU', '900000000000000001', 'TOKO A', 'COTC', 'Hair Care', 3, 3, 0, 1],
  ['2026-12-10', 222, 'DT DUA', '900000000000000004-2', 'TOKO D CAB 2', 'COTC', 'Hair Care', 3, 3, 0, 1],
];
const sheets = () => ({ 'Ringkasan DT': [['judul'], ['x']], 'Outlet PS': out.map(r => r.slice()), 'Detail SKU': det.map(r => r.slice()), 'Outlet x Category': cat.map(r => r.slice()), Info: [['Info']] });

test('format baru dikenali; format lama (Perfect Stores) tidak', () => {
  assert.equal(ctx.isPsV2_(sheets()), true);
  assert.equal(ctx.isPsV2_({ 'Perfect Stores': [['Distributor Code&Name', 'Store Name', 'Status PS'], ['1-A', '2-B', 'PS FULL']] }), false);
  assert.equal(ctx.parsePerfectStoresV2_({ X: [['a', 'b']] }), null);
});

test('toko: status, belum audit, kode dengan akhiran, flag dan skor per komponen', () => {
  const r = plain(ctx.parsePerfectStoresV2_(sheets()));
  assert.equal(r.stores.length, 4); assert.equal(r.audited, 3); assert.equal(r.tanggal, '2026-12-10'); assert.equal(r.periode, '2026-12');
  const by = k => r.stores.find(s => s.outlet_kode === k);
  assert.equal(by('900000000000000001').status, 'PS LITE'); assert.equal(by('900000000000000001').total_kpi, '3P');
  assert.equal(by('900000000000000002').status, 'NOT PERFECT'); assert.equal(by('900000000000000002').cotc, 0); assert.equal(by('900000000000000002').npd, 1);
  assert.equal(by('900000000000000002').sstd, ''); assert.equal(by('900000000000000002').s_sstd, '');
  assert.equal(by('900000000000000003').status, 'BELUM AUDIT'); assert.equal(by('900000000000000003').cotc, ''); assert.equal(by('900000000000000003').total_kpi, '');
  assert.equal(by('900000000000000004-2').status, 'PS FULL'); assert.equal(by('900000000000000004-2').dist_kode, '222');
  assert.equal(by('900000000000000001').s_cotc, 0.92); assert.equal(by('900000000000000001').banded, 1);
});

test('SKU tidak tersedia: hanya Available=0 dan Hitung=1, toko asing dilewati dengan peringatan', () => {
  const r = plain(ctx.parsePerfectStoresV2_(sheets()));
  assert.deepEqual(r.sku.map(s => [s.outlet_kode, s.kpi, s.category, s.sku_kode]), [['900000000000000002', 'COTC', 'Hair Care', '1001'], ['900000000000000002', 'NPD', 'Body Care', '2001']]);
  assert.ok(r.warnings.some(w => /1 toko di Detail SKU tidak ada di sheet Outlet PS/.test(w)));
  assert.equal(r.kat.length, 3); assert.deepEqual(r.kat[0], { dist_kode: '111', outlet_kode: '900000000000000002', kpi: 'COTC', category: 'Hair Care', dicek: 2, tersedia: 1 });
});

test('peringatan: status perfect tapi Flag PS 0; kode toko kembar; tanggal kosong', () => {
  const s = sheets();
  s['Outlet PS'][4][11] = 0; // TOKO D PS FULL, flag 0
  s['Outlet PS'].push(s['Outlet PS'][1].slice());
  s['Outlet PS'].forEach((row, i) => { if (i) row[0] = ''; });
  const r = plain(ctx.parsePerfectStoresV2_(s));
  assert.ok(r.warnings.some(w => /Flag PS 0 di file: TOKO D CAB 2/.test(w)));
  assert.ok(r.warnings.some(w => /1 baris toko kembar/.test(w)));
  assert.ok(r.warnings.some(w => /"Data s\/d" kosong/.test(w)));
  assert.equal(r.stores.length, 4);
});

test('tanpa sheet Detail SKU: toko tetap terbaca, SKU tidak diubah', () => {
  const s = sheets(); delete s['Detail SKU']; delete s['Outlet x Category'];
  const r = plain(ctx.parsePerfectStoresV2_(s));
  assert.equal(r.sku, null); assert.equal(r.kat, null); assert.ok(r.warnings.some(w => /Detail SKU tidak ditemukan/.test(w)));
  assert.equal(r.stores.length, 4);
});

test('tanpa baris toko: error jelas', () => {
  const s = sheets(); s['Outlet PS'] = [H_OUT];
  assert.throws(() => ctx.parsePerfectStoresV2_(s), /Tidak ada baris toko/);
});

test('summarizePs_: BELUM AUDIT tidak dihitung perfect', () => {
  const r = plain(ctx.parsePerfectStoresV2_(sheets()));
  const sum = plain(ctx.summarizePs_(r.stores));
  assert.equal(sum['111'].perfect, 1); assert.equal(sum['111'].stores, 3); assert.equal(sum['222'].full, 1);
});
