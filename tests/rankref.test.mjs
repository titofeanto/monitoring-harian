import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGs } from './helpers/load-gs.mjs';
import { cfg } from './helpers/fixtures.mjs';

// Toko dan daftar Banded dari OUTLET_MASTER + SKU_KPI; riwayat kuartal dari TREND_OUTLET (rancangan 2026-12-13).
const g = loadGs();
const plain = v => JSON.parse(JSON.stringify(v));
const OM = ['Outlet Code', 'Outlet Type Desc', 'Outlet sub-Type Description', 'Banner Desc', 'Active'];
const KPI = ['jenis', 'channel', 'LEVEL-9', 'nama', 'berlaku_sd'];
const stores = (om, kpi, o = {}) => plain(g.rankStoresFromRef_({ produk: o.produk, outletMaster: [o.hdr || OM, ...om], skuKpi: [KPI, ...kpi], cfg: cfg(), dtKode: o.dtKode || 'DT1', tanggal: o.tanggal || '2026-11-17' }));
const kpiSpm = [['BANDED', 'LOCAL SUPERMARKET', 'BP1', 'x', ''], ['BANDED', 'LOCAL MINIS', 'BP2', 'y', '']];

test('toko aktif SPM dan MINIS masuk, LAIN dan nonaktif tidak', () => {
  const r = stores([['A', 'LOCAL SUPERMARKET', '', 'OTHERS', 'Active'], ['B', 'LOCAL MINIS', '', 'OTHERS', 'Active'], ['C', 'WARUNG', '', 'OTHERS', 'Active'], ['D', 'LOCAL MINIS', '', 'OTHERS', 'Inactive']], kpiSpm);
  assert.deepEqual(r.stores.map(s => [s.o, s.g]), [['A', 'SPM'], ['B', 'MINIS']]);
});
test('pilihan dari Banner Desc bila kolom Remark tidak ada', () => {
  const r = stores([['A', 'LOCAL SUPERMARKET', '', 'LOCAL SPM', 'Active'], ['B', 'LOCAL MINIS', '', 'TOP 1000 LOCAL MINIS', 'Active'], ['C', 'LOCAL MINIS', '', 'OTHERS', 'Active']], kpiSpm);
  assert.deepEqual(r.stores.map(s => s.pilihan), [true, true, false]);
});
test('kolom Remark dipakai bila ada, mengalahkan Banner Desc', () => {
  const r = stores([['A', 'LOCAL SUPERMARKET', '', 'LOCAL SPM', 'OTHERS', 'Active']], kpiSpm, { hdr: ['Outlet Code', 'Outlet Type Desc', 'Outlet sub-Type Description', 'Banner Desc', 'Remark', 'Active'] });
  assert.equal(r.stores[0].pilihan, false);
});
test('awalan kode DT dipotong', () => {
  assert.equal(stores([['DT1ABC', 'LOCAL SUPERMARKET', '', 'OTHERS', 'Active']], kpiSpm).stores[0].o, 'ABC');
});
test('bp per toko: baris sub-type mengalahkan baris type', () => {
  const kpi = [['BANDED', 'LOCAL SUPERMARKET', 'BP1', '', ''], ['BANDED', 'MINIMARKET CHAIN', 'BP2', '', '']];
  const r = stores([['A', 'LOCAL SUPERMARKET', 'MINIMARKET CHAIN', 'OTHERS', 'Active'], ['B', 'LOCAL SUPERMARKET', 'LAINNYA', 'OTHERS', 'Active']], kpi);
  assert.deepEqual(r.stores.map(s => s.bp), [['BP2'], ['BP1']]);
});
test('channel SKU_KPI dinormalkan lewat grup bila tidak ada baris persis', () => {
  assert.deepEqual(stores([['A', 'LOCAL SUPERMARKET', '', 'OTHERS', 'Active']], [['BANDED', 'SPM', 'BP3', '', '']]).stores[0].bp, ['BP3']);
});
test('berlaku_sd lebih awal dari tanggal dilewati; jenis lain dilewati', () => {
  const r = stores([['A', 'LOCAL SUPERMARKET', '', 'OTHERS', 'Active']], [['BANDED', 'LOCAL SUPERMARKET', 'BP1', '', '2026-10-31'], ['BANDED', 'LOCAL SUPERMARKET', 'BP2', '', '2026-12-31'], ['COTC', 'LOCAL SUPERMARKET', 'BP9', '', '']]);
  assert.deepEqual(r.stores[0].bp, ['BP2']);
});
test('alasan: tanpa baris BANDED dan tanpa toko pilihan', () => {
  const r = stores([['A', 'LOCAL SUPERMARKET', '', 'OTHERS', 'Active']], [['COTC', 'LOCAL SUPERMARKET', 'BP9', '', '']]);
  assert.deepEqual(r.alasan.sort(), ['daftar_banded_kosong', 'tanpa_toko_pilihan']);
  assert.deepEqual(r.stores[0].bp, []);
});
test('tanpa kolom Active: semua toko dianggap aktif; tanpa kolom remark: tidak crash', () => {
  const r = stores([['A', 'LOCAL SUPERMARKET']], kpiSpm, { hdr: ['Outlet Code', 'Outlet Type Desc'] });
  assert.equal(r.stores.length, 1); assert.equal(r.stores[0].pilihan, false); assert.ok(r.alasan.includes('tanpa_toko_pilihan'));
});

// ---- riwayat trend ----
const PROD = [['SKUCode', 'LEVEL-9', 'BU'], ['S1', 'BP1', 'FOODS'], ['S2', 'BP1', 'FOODS'], ['S3', 'BP3', 'FOODS']];
const prior = (trend, bulan, dtKode = 'DT1') => plain(g.rankPriorFromTrend_({ trend: [['outlet', 'bulan', 'sku'], ...trend], produk: PROD, bulan, dtKode }));
test('trend: bulan sebelumnya di kuartal sama dipetakan ke basepack', () => {
  const r = prior([['X', '2026-10', 'S1,S3'], ['X', '2026-09', 'S2']], '2026-11');
  assert.deepEqual(r.prior, { X: { BP1: true, BP3: true } });
});
test('trend: bulan data sendiri dan kuartal lain diabaikan; lintas tahun tidak dipakai', () => {
  assert.deepEqual(prior([['X', '2026-11', 'S1']], '2026-11').prior, {});
  assert.deepEqual(prior([['X', '2026-12', 'S1']], '2027-01').prior, {});
});
test('trend: awalan kode DT dipotong; SKU tanpa basepack dilewati', () => {
  assert.deepEqual(prior([['DT1X', '2026-10', 'S1,ZZ']], '2026-11').prior, { X: { BP1: true } });
});
test('trend: kosong -> lengkap false untuk bulan non-awal-kuartal; true untuk awal kuartal', () => {
  assert.equal(prior([], '2026-11').lengkap, false);
  assert.equal(prior([], '2026-10').lengkap, true);
  assert.equal(prior([['X', '2026-10', 'S1']], '2026-11').lengkap, true);
});

// ---- kolom LEVEL-9 di SKU_KPI boleh berisi barcode atau barcode parent (dipetakan lewat MASTER_PRODUK, seperti halaman)
const MP = [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack', 'parent_sku', 'parent_desc', 'barcode', 'parent_barcode'],
  ['100', 'L1', 'FOODS', 'A', '100', 'PARENT A', '8990001', '8990009'], ['101', 'L2', 'FOODS', 'B', '101', 'PARENT B', '8990002', '8990009'], ['200', 'L3', 'HOME CARE', 'C', '200', 'PARENT C', '8990003', '']];
test('SKU_KPI berisi barcode produk, barcode parent, atau LEVEL-9: semua jadi LEVEL-9', () => {
  const r = stores([['A', 'LOCAL SUPERMARKET', '', 'OTHERS', 'Active']], [['BANDED', 'LOCAL SUPERMARKET', 'L3', '', ''], ['BANDED', 'LOCAL SUPERMARKET', '8990001', '', ''], ['BANDED', 'LOCAL SUPERMARKET', '8990009', '', ''], ['BANDED', 'LOCAL SUPERMARKET', 'TAKDIKENAL', '', '']], { produk: MP });
  assert.deepEqual(r.stores[0].bp.sort(), ['L1', 'L2', 'L3', 'TAKDIKENAL']);   // parent 8990009 = L1 dan L2; L1 dari barcode tidak dobel
});
test('tanpa produk: nilai dipakai apa adanya', () => {
  assert.deepEqual(stores([['A', 'LOCAL SUPERMARKET', '', 'OTHERS', 'Active']], [['BANDED', 'LOCAL SUPERMARKET', '8990001', '', '']]).stores[0].bp, ['8990001']);
});
