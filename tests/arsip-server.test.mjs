// Server utama: &periode=YYYY-MM memakai arsip bulan lalu (extract DMS, Norms, NGDMS) dan menolak bulan tanpa arsip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';

const H = ['Salesman', 'Sub_division', 'GSV', 'Outlet', 'SKUCode', 'INVDate'];
const sheets = {
  CONFIG: [['key', 'value'], ['dt_kode', 'D01'], ['periode', '2026-12'], ['tanggal_data', '2026-12-10']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_pc'], ['2026-11', '21', 100], ['2026-12', '21', 200]],
  DMS_EXTRACT: [H, ['21', 'PERSONAL CARE', 5, 'A1', 'P1', '10/12/2026']],
  NORMS_SKU: [['OutletCode', 'LEVEL-9', 'PACKTYPE', 'Target SOQ (in pcs)'], ['BA1', 'L-DES', 'NPD', 1]],
  SKU_FOKUS: [['channel', 'LEVEL-9']], DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', 'MT']], OUTLET_MASTER: [['Outlet Code', 'Salesman']],
  KPI: [['id']], HARI_LIBUR: [['tanggal']], NGDMS_ASRT: [['Laporan DES']],
  MASTER_PRODUK: [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack'], ['P1', 'L-NOV', 'PERSONAL CARE', 'Sabun'], ['P2', 'L-DES', 'FOODS', 'Kecap'], ['P3', 'L-LAIN', 'FOODS', 'Lain']],
  HASIL_PERHITUNGAN: [['periode', 'kode_dsr']],
  '(Arsip) DMS_2026-11': [H, ['21', 'PERSONAL CARE', 900, 'A1', 'P1', '30/11/2026'], ['21', 'PERSONAL CARE', 100, 'A2', 'P1', '05/11/2026']],
  '(Arsip) NORMS_2026-11': [['OutletCode', 'LEVEL-9', 'PACKTYPE', 'Target SOQ (in pcs)'], ['BA1', 'L-NOV', 'NPD', 1]],
  '(Arsip) NGDMS_2026-11': [['Laporan NOV']],
};
function setup() {
  const mk = n => ({ getDataRange: () => ({ getValues: () => sheets[n].map(r => r.slice()) }), getLastRow: () => sheets[n].length, getName: () => n });
  const ss = { getSheetByName: n => sheets[n] ? mk(n) : null, getSheets: () => Object.keys(sheets).map(mk), getSpreadsheetTimeZone: () => 'Asia/Jayapura' };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss }, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  vm.runInContext("readRegistry_ = () => [{ kode_akses: 'kD', peran: 'dt', dt_kode: 'D01', nama_dt: 'DT', sheet_id: 'S', aktif: true, jabatan: '' }];", ctx);
  return ctx;
}
const get = (ctx, p) => JSON.parse(ctx.doGet({ parameter: Object.assign({ code: 'kD' }, p) }).getContent());

test('bulan berjalan: tab live, daftar arsip tersedia', () => {
  const r = get(setup(), {});
  assert.deepEqual(r.arsip, ['2026-11']); assert.equal(r.periodeLihat, '');
  assert.equal(r.config.periode, '2026-12'); assert.equal(r.tabs.DMS_EXTRACT[1][2], 5);
});

test('periode arsip: extract, norms, NGDMS dari arsip; periode dan tanggal di config; master produk untuk SKU arsip', () => {
  const r = get(setup(), { periode: '2026-11' });
  assert.equal(r.error, undefined); assert.equal(r.periodeLihat, '2026-11'); assert.equal(r.config.periode, '2026-11'); assert.equal(r.config.tanggal_data, '2026-11-30');
  assert.deepEqual(r.tabs.DMS_EXTRACT.slice(1).map(x => x[2]), [900, 100]);
  assert.equal(r.tabs.NORMS_SKU[1][1], 'L-NOV'); assert.equal(r.tabs.NGDMS_ASRT[0][0], 'Laporan NOV');
  assert.deepEqual(r.tabs.MASTER_PRODUK.slice(1).map(x => x[0]), ['P1'], 'hanya SKU yang dipakai arsip bulan itu, tanpa kode akses');
  assert.deepEqual(r.tabs.TARGET.map(x => x[0]), ['periode', '2026-11', '2026-12'], 'TARGET multi-periode tetap utuh');
});

test('periode tanpa arsip atau tidak sah: galat, bukan data bulan lain', () => {
  const ctx = setup();
  assert.match(get(ctx, { periode: '2026-10' }).message, /Arsip 2026-10 tidak ada/);
  assert.match(get(ctx, { periode: 'x' }).message, /periode tidak sah/);
});
