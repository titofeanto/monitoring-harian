// SKU Fokus di Jasper Saya: penyebut = seluruh daftar SKU Fokus per toko (sama dengan Kunjungan Toko), bukan hanya SKU yang pernah terbeli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
['util.js', 'kunjungan-calc.js', 'app.js'].forEach(f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} }));
const M = win.MonitoringHarian;
const H = ['Salesman', 'Sub_division', 'GSV', 'Outlet', 'Outlet Name', 'SubChannel', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate'];
const payload = dms => ({ config: { dt_kode: 'D01', dt_nama: 'Dummy', periode: '2026-11' }, tabs: {
  DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['101', 'Andi', 'GT']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_hc'], ['2026-11', '101', 1000000]],
  MASTER_PRODUK: [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack'], ['7001', 'BP-A', 'HOME CARE', 'Sabun A'], ['7002', 'BP-B', 'HOME CARE', 'Sabun B'], ['7003', 'BP-C', 'HOME CARE', 'Sabun C']],
  SKU_FOKUS: [['channel', 'LEVEL-9'], ['LOCAL SUPERMARKET', 'BP-A'], ['LOCAL SUPERMARKET', 'BP-B'], ['LOCAL SUPERMARKET', 'BP-C']],
  OUTLET_MASTER: [['Outlet Code', 'Outlet Name', 'Salesman', 'PJP Day', 'Outlet Type Desc'], ['A1', 'Toko A1', 'Andi', 'Monday', 'LOCAL SUPERMARKET']],
  DMS_EXTRACT: [H, ...dms] } });
const R = (sku, qty) => ['101', 'HOME CARE', 100000, 'A1', 'Toko A1', 'LOCAL SUPERMARKET', sku, qty, '2026-11-17'];

test('penyebut SKU Fokus: semua SKU di daftar channel toko ikut, yang belum pernah terbeli tetap dihitung belum tercapai', () => {
  const d = M.buildModel(payload([R('7001', 5)])).dsrList[0];
  assert.deepEqual([d.sku.iq.fokus.tot, d.sku.iq.fokus.ach], [3, 1], '1 tercapai dari 3 SKU di daftar (dulu 1 dari 1)');
  assert.equal(d.sku.fokus, 1, 'jumlah SKU tercapai (dasar insentif) tidak berubah');
  const dua = M.buildModel(payload([R('7001', 5), R('7002', 2)])).dsrList[0];
  assert.deepEqual([dua.sku.iq.fokus.tot, dua.sku.iq.fokus.ach], [3, 2]);
  const nol = M.buildModel(payload([R('7003', 0)])).dsrList[0];
  assert.deepEqual([nol.sku.iq.fokus.tot, nol.sku.iq.fokus.ach], [3, 0]);
});

test('kunj: tiap SKU KPI membawa kategori (category) dan divisi dari MASTER_PRODUK bila kolomnya ada', () => {
  const p = payload([R('7001', 5)]);
  p.tabs.MASTER_PRODUK = [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack', 'category', 'division'], ['7001', 'BP-A', 'HOME CARE', 'Sabun A', 'Fabric Cleaning', 'HOME CARE'], ['7002', 'BP-B', 'HOME CARE', 'Sabun B', 'Dishwash', 'HOME CARE'], ['7003', 'BP-C', 'HOME CARE', 'Sabun C', '', '']];
  const k = M.buildModel(p).dsrList[0].kunj[0].kpi.FOKUS, semua = k.ada.concat(k.kurang), cat = Object.fromEntries(semua.map(i => [i.bp, i.cat]));
  assert.deepEqual(cat, { 'BP-A': 'Fabric Cleaning', 'BP-B': 'Dishwash', 'BP-C': '' });
  const lama = M.buildModel(payload([R('7001', 5)])).dsrList[0].kunj[0].kpi.FOKUS;   // MASTER_PRODUK tanpa kolom category (sebelum Product Hierarchy diupload ulang)
  assert.ok(lama.ada.concat(lama.kurang).every(i => i.cat === ''), 'tanpa kolom: kosong, tidak error');
});
