// HK berjalan dihitung s.d. tanggal faktur terakhir di extract (closing tanggal itu ikut). Angka dihitung tangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const win = {};
const load = f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} });
['util.js', 'app.js'].forEach(load);
const M = win.MonitoringHarian;

const H = ['Salesman', 'Sub_division', 'GSV', 'Outlet', 'Outlet Name', 'SubChannel', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate'];
const model = tgl => M.buildModel({ config: { dt_kode: 'D01', dt_nama: 'Dummy', periode: '2026-12' }, tabs: {
  DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['101', 'Andi', 'GT']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_hc'], ['2026-12', '101', 1000000]],
  HARI_LIBUR: [['tanggal'], ['2026-12-25']],
  DMS_EXTRACT: [H, ['101', 'HOME CARE', 100000, 'A1', 'Toko A1', 'LOCAL SUPERMARKET', '7001', 1, '2026-12-01'], ['101', 'HOME CARE', 100000, 'A1', 'Toko A1', 'LOCAL SUPERMARKET', '7001', 1, tgl]],
} });

test('Desember 2026: 26 HK (31 hari - 4 Minggu - 25 Des)', () => {
  assert.equal(model('2026-12-10').hkTotal, 26);
});
test('data s.d. 10 Des = 9 HK (1-10 tanpa Minggu 6 Des); s.d. 11 Des = 10 HK', () => {
  assert.equal(model('2026-12-10').hkRun, 9);
  assert.equal(model('2026-12-11').hkRun, 10);
});
test('tanggal terakhir hari Minggu tidak menambah HK', () => {
  assert.equal(model('2026-12-05').hkRun, 5);
  assert.equal(model('2026-12-06').hkRun, 5);
});
