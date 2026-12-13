// Daftar SKU KPI: kolom LEVEL-9 boleh berisi LEVEL-9 atau barcode, NPD Perfect Store = Market Maker, flag NPD Thematic. Data sintetis.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';
const plain = v => JSON.parse(JSON.stringify(v));

const up = (() => {
  const ctx = { SpreadsheetApp: {}, Utilities: {}, Session: {}, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8'), ctx); return ctx;
})();

test('jenisKpi_: NPD lama dibaca Market Maker, NPD Thematic dikenal, NPD Regular tidak (datang dari Daftar NPD Jasper)', () => {
  assert.equal(up.jenisKpi_('NPD'), 'MM'); assert.equal(up.jenisKpi_(' Market Maker '), 'MM'); assert.equal(up.jenisKpi_('mm'), 'MM');
  assert.equal(up.jenisKpi_('NPD Thematic'), 'THEMATIC'); assert.equal(up.jenisKpi_('Big Bets'), 'THEMATIC'); assert.equal(up.jenisKpi_('thematic'), 'THEMATIC');
  assert.equal(up.jenisKpi_('NPD Regular'), ''); assert.equal(up.jenisKpi_('COTC'), 'COTC'); assert.equal(up.jenisKpi_('sku fokus'), 'FOKUS');
});

test('adaptSkuKpi_: judul kolom Barcode atau Basepack dibakukan jadi LEVEL-9, barcode tetap teks, NPD jadi MM', () => {
  const r = plain(up.adaptSkuKpi_([['Jenis', 'Channel', 'Barcode', 'nama'], ['COTC', ' LOCAL SPM ', '8992694246166', 'x'], ['NPD', 'LOCAL SPM', 8992694246340, ''], ['NPD Thematic', 'LOCAL SPM', '31020N2151U310169', ''], ['COTC', '', '8999', '']]));
  assert.deepEqual(r[0], ['Jenis', 'Channel', 'LEVEL-9', 'nama']);
  assert.deepEqual(r.slice(1), [['COTC', 'LOCAL SPM', '8992694246166', 'x'], ['MM', 'LOCAL SPM', '8992694246340', ''], ['THEMATIC', 'LOCAL SPM', '31020N2151U310169', '']]);
  assert.throws(() => up.adaptSkuKpi_([['jenis', 'channel', 'LEVEL-9'], ['Promo', 'A', '1']]), /NPD Thematic/);
  const SPEC = vm.runInContext('SPECS', up).find(s => s.key === 'SKU_KPI');
  assert.ok(SPEC.required[2].includes('Barcode') && SPEC.textCols[0].includes('Barcode'), 'kolom Barcode diterima dan disimpan sebagai teks');
});

const master = [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack', 'parent_sku', 'parent_desc', 'barcode', 'parent_barcode'], ['100', 'L1', 'FOODS', 'A', '100', 'PARENT A', '8990001', '8990001'], ['101', 'L1', 'FOODS', 'A', '100', 'PARENT A', '8990002', '8990001'], ['200', 'L2', 'HOME', 'B', '200', 'PARENT B', '8990003', '8990003']];
test('skuKpiKenali_: LEVEL-9, barcode, dan nilai tak dikenal; menyuruh upload ulang Product Hierarchy bila master belum punya barcode', () => {
  const rows = [['jenis', 'channel', 'LEVEL-9'], ['COTC', 'A', 'L1'], ['COTC', 'A', '8990003'], ['MM', 'A', '8990003'], ['MM', 'A', '899009999'], ['MM', 'A', 'XYZ']];
  const w = plain(up.skuKpiKenali_(null, rows, master));
  assert.deepEqual(w, ['1 nilai dikenali sebagai barcode dan dipetakan ke LEVEL-9 lewat Master Produk.', '2 nilai tidak dikenali sebagai LEVEL-9 maupun barcode, SKU itu tidak tampil di Kunjungan Toko. Contoh: 899009999, XYZ.']);
  const lama = plain(up.skuKpiKenali_(null, rows, master.map(r => r.slice(0, 6))));
  assert.match(lama.join(' '), /Master Produk belum punya kolom barcode: upload ulang Product Hierarchy/);
  assert.deepEqual(plain(up.skuKpiKenali_(null, rows, [])), [], 'tanpa master tidak ada peringatan');
});

test('produkHierBaris_: barcode produk (Product (PC)) dan barcode parent ikut ke MASTER_PRODUK', () => {
  const h = plain(up.produkHierBaris_([['100', 'B', 'C', 'D', 'L1', 'BP', 'FOODS', '65740061', 'PARENT X', '8999999000011', '8999999502416']]));
  assert.deepEqual(h.master, [['100', 'L1', 'FOODS', 'BP', '65740061', 'PARENT X', '8999999000011', '8999999502416']]);
  assert.deepEqual(plain(vm.runInContext('MASTER_PRODUK_HEADER', up)), ['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack', 'parent_sku', 'parent_desc', 'barcode', 'parent_barcode']);
});

test('trimProduk_ (API utama): baris master yang barcode atau parent barcode-nya dipakai daftar SKU ikut disimpan', () => {
  const g = loadGs({ SpreadsheetApp: {} });
  const kpi = [['jenis', 'channel', 'LEVEL-9'], ['COTC', 'A', '8990003'], ['MM', 'A', 'L1'], ['MM', 'A', '']];
  const out = plain(vm.runInContext('trimProduk_', g)(master, [kpi], {}));
  assert.deepEqual(out.slice(1).map(r => r[0]), ['100', '101', '200'], 'L1 lewat LEVEL-9, 200 lewat barcode; sel kosong tidak menahan semua baris');
  const sedikit = plain(vm.runInContext('trimProduk_', g)(master, [[['jenis', 'channel', 'LEVEL-9'], ['COTC', 'A', '8990001']]], {}));
  assert.deepEqual(sedikit.slice(1).map(r => r[0]), ['100', '101'], 'parent barcode memetakan semua SKU di bawahnya');
  const tanpaKolom = plain(vm.runInContext('trimProduk_', g)(master.map(r => r.slice(0, 6)), [[['jenis', 'channel', 'LEVEL-9'], ['COTC', 'A', 'L2']]], {}));
  assert.deepEqual(tanpaKolom.slice(1).map(r => r[0]), ['200'], 'master lama tanpa kolom barcode tetap jalan');
});

// ---- halaman (assets/app.js)
const win = {};
const load = f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} });
['util.js', 'kunjungan-calc.js', 'app.js'].forEach(load);
const M = win.MonitoringHarian;
const H = ['Salesman', 'Sub_division', 'GSV', 'Outlet', 'Outlet Name', 'SubChannel', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate'];
const model = (extra, cfg = {}) => M.buildModel({ config: Object.assign({ dt_kode: 'D01', periode: '2026-12' }, cfg), tabs: Object.assign({
  DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', 'MT']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_pc'], ['2026-12', '21', 1000]],
  MASTER_PRODUK: master.map((r, i) => (i === 0 ? r : [r[0], r[1], 'PERSONAL CARE', r[3], r[4], r[5], r[6], r[7]])),
  OUTLET_MASTER: [['Outlet Code', 'Outlet Name', 'Salesman', 'PJP Day', 'Outlet Type Desc', 'Outlet sub-Type Description'], ['D01A1', 'Toko A1', 'SALES A', 'Senin', 'LOCAL SPM', 'LOCAL SPM EC BIG']],
  DMS_EXTRACT: [H, ['21', 'FOODS', 5000, 'A1', 'Toko A1', '', '100', 2, '08/12/2026']],
}, extra) }, new Date('2026-12-11T09:00:00'));
const kpiOf = m => m.dsrList.find(d => d.kode === '21').kunj[0].kpi;

test('halaman: baris SKU_KPI berisi barcode produk, barcode parent, dan LEVEL-9 dipetakan ke LEVEL-9; nama dari parent desc SKU-nya', () => {
  const m = model({ SKU_KPI: [['jenis', 'channel', 'LEVEL-9', 'nama', 'berlaku_sd'], ['COTC', 'LOCAL SPM EC BIG', '8990002', '', ''], ['COTC', 'LOCAL SPM EC BIG', 'L2', '', ''], ['Market Maker', 'LOCAL SPM EC BIG', '8990001', '', ''], ['Market Maker', 'LOCAL SPM EC BIG', 'TAKDIKENAL', '', '']] });
  const k = kpiOf(m);
  assert.deepEqual(k.COTC.ada.concat(k.COTC.kurang).map(x => [x.bp, x.nama]).sort(), [['L1', 'PARENT A'], ['L2', 'PARENT B']], 'barcode produk 8990002 -> SKU 101 -> LEVEL-9 L1');
  assert.deepEqual(k.COTC.ada.map(x => x.bp), ['L1'], 'pembelian SKU 100 (LEVEL-9 L1) terbaca');
  assert.ok(k.MM.ada.concat(k.MM.kurang).some(x => x.bp === 'L1'), 'barcode parent -> LEVEL-9 di bawahnya');
  assert.match((m.note || []).join(' '), /2 baris SKU_KPI berisi barcode dan dipetakan/, 'catatan jumlah barcode');
  assert.match((m.note || []).join(' '), /1 baris SKU_KPI berisi nilai yang tidak dikenal/, 'catatan nilai tak dikenal');
});

test('halaman: jenis NPD di SKU_KPI dibaca Market Maker, NPD dan NPD Thematic datang dari SKU_NPD dengan insentif', () => {
  const m = model({
    SKU_KPI: [['jenis', 'channel', 'LEVEL-9', 'nama', 'berlaku_sd'], ['NPD', 'LOCAL SPM EC BIG', 'L1', '', '']],
    SKU_NPD: [['bulan', 'jenis', 'channel', 'subtype', 'LEVEL-9', 'nama', 'moq', 'insentif', 'sku_kode'], ['2026-12', 'NPD', 'LMT', 'LOCAL SPM EC BIG', 'L1', 'x', 3, 2000, ''], ['2026-12', 'BIG BETS', 'LMT', 'LOCAL SPM EC BIG', 'L2', 'y', 6, 5000, '']],
  });
  const k = kpiOf(m), all = j => k[j].ada.concat(k[j].kurang);
  assert.deepEqual(all('MM').map(x => x.bp), ['L1'], 'NPD lama = Market Maker');
  assert.deepEqual(all('NPD').map(x => [x.bp, x.jp.rp, x.jp.moq]), [['L1', 2000, 3]], 'NPD Jasper dari SKU_NPD');
  assert.deepEqual(all('THEMATIC').map(x => [x.bp, x.jp.rp, x.jp.moq]), [['L2', 5000, 6]], 'NPD Thematic 5000');
  assert.equal(m.kunjJenis.THEMATIC.length, 1);
  assert.deepEqual(Object.keys(model({}).dsrList[0].kunj[0].kpi), ['COTC', 'NPD', 'THEMATIC', 'MM', 'BANDED', 'FOKUS'], 'enam flag, thematic ada walau kosong');
});

test('halaman: bulan tanpa baris Thematic tidak membuat flag NPD Thematic (opsional)', () => {
  const m = model({ SKU_NPD: [['bulan', 'jenis', 'channel', 'subtype', 'LEVEL-9', 'nama', 'moq', 'insentif', 'sku_kode'], ['2026-12', 'NPD', 'LMT', 'LOCAL SPM EC BIG', 'L1', 'x', 3, 2000, '']] });
  assert.equal(kpiOf(m).THEMATIC.total, 0); assert.equal(kpiOf(m).NPD.total, 1);
});
