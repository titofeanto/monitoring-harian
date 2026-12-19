// Distribusi SKU / brief taktis: pemetaan kode ke SKUCode dan hitungan pembelian per toko dari DMS dan TREND_OUTLET.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGs } from './helpers/load-gs.mjs';
const G = loadGs();
const plain = x => JSON.parse(JSON.stringify(x));

const PRODUK = [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack', 'parent_sku', 'parent_desc', 'barcode', 'parent_barcode'],
  ['65690473', 'BPA', 'PERSONAL CARE', 'SUNSILK MASK CERAMIDE 64X20ML', '65690473', 'SUNSILK MASK CERAMIDE 64X20ML', '8991', '8881'],
  ['65690477', 'BPB', 'PERSONAL CARE', 'SUNSILK MASK KERATIN 64X20ML', '65690477', 'SUNSILK MASK KERATIN 64X20ML', '8992', '8882'],
  ['70000001', 'BPC', 'PERSONAL CARE', 'SUNSILK MASK COLLAGEN 48X60ML', '65727241', 'SUNSILK MASK COLLAGEN 48X60ML', '8993', '8883'],
  ['70000002', 'BPC', 'PERSONAL CARE', 'SUNSILK MASK COLLAGEN 48X60ML B', '65727241', 'SUNSILK MASK COLLAGEN 48X60ML', '8994', '8883']];

test('taktisPeta_: kode dicocokkan ke SKUCode, parent SKU, barcode, parent barcode, lalu LEVEL-9; sisanya tidak cocok', () => {
  const r = plain(G.taktisPeta_(PRODUK, ['65690473', '65727241', '8992', '8883', 'BPA', '99999', '  65690477  ', '65690473']));
  assert.deepEqual(r.item.map(x => [x.kode, x.sku]), [['65690473', ['65690473']], ['65727241', ['70000001', '70000002']], ['8992', ['65690477']], ['8883', ['70000001', '70000002']], ['BPA', ['65690473']], ['65690477', ['65690477']]], 'duplikat dibuang, spasi dipotong');
  assert.deepEqual(r.tidakCocok, ['99999']);
  assert.equal(r.item[1].nama, 'SUNSILK MASK COLLAGEN 48X60ML', 'nama dari parent_desc');
  assert.equal(r.item[2].barcode, '8992');
  assert.deepEqual(plain(G.taktisPeta_([], ['1'])), { item: [], tidakCocok: ['1'] }, 'tanpa master produk semua tidak cocok');
});

const DMS = [['Salesman', 'SKUCode', 'Outlet', 'INVDate', 'TotalQuantity(PCS)'],
  ['01', '65690473', '917102200301256582', '2026-12-02', 6], ['01', '65690473', '917102200301256582', '2026-12-09', -6],   // retur penuh: tidak dihitung
  ['01', '65690477', '917102300300864625', '11/12/2026', 3],
  ['02', '70000002', '917102300300864625', '2026-12-20', 2],
  ['02', '65690473', '917102300300864999', '2026-11-30', 5]];       // di luar bulan data? tetap di DMS: bulan 2026-11 dianggap DMS (tanggal lengkap)
const OM = [['Outlet Code', 'Outlet Name', 'Salesman', 'PJP Day', 'Outlet Type Desc', 'Outlet sub-Type Description', 'Active'],
  ['18078740917102200301256582', 'TOKO A', 'ADITYA', 'Tuesday', 'LOCAL SUPERMARKET', 'LOCAL SPM EC BIG', 'Active'],
  ['18078740917102300300864625', 'TOKO B', 'AKBAR', 'Monday', 'LOCAL MINIS', 'LOCAL MINIS BIG', 'Active'],
  ['18078740917102300300864999', 'TOKO C', 'AKBAR', 'Monday', 'COSMETIC', 'COSMETIC EXPERT', 'Active'],
  ['18078740917102300300111111', 'TOKO D', 'AKBAR', 'Friday', 'TRADITIONAL TRADE', 'TT MEDIUM', 'Active'],
  ['18078740917102300300222222', 'TOKO MATI', 'AKBAR', 'Friday', 'LOCAL MINIS', '', 'Inactive']];
const TREND = [['outlet', 'bulan', 'sku'], ['917102200301256582', '2026-11', '65690473,12345'], ['917102300300111111', '2026-11', '65690477'], ['917102200301256582', '2026-10', '65690477']];
const base = { dms: DMS, trend: TREND, produk: PRODUK, outletMaster: OM, dsr: [], dtKode: '18078740' };

test('taktisHitung_: toko aktif, bulan DMS per tanggal, bulan lampau dari TREND_OUTLET, retur dan toko nonaktif tidak dihitung', () => {
  const r = plain(G.taktisHitung_(Object.assign({ kodeList: ['65690473', '65690477', '65727241'], mulai: '2026-12-01', selesai: '2026-12-31' }, base)));
  assert.deepEqual(r.bulan, ['2026-12']); assert.deepEqual(r.sumber, { '2026-12': 'dms' });
  assert.deepEqual(r.tokos.map(t => [t.o, t.nama, t.g, t.sm, t.pjp]), [['917102200301256582', 'TOKO A', 'SPM', 'ADITYA', 'Tuesday'], ['917102300300864625', 'TOKO B', 'MINIS', 'AKBAR', 'Monday'], ['917102300300864999', 'TOKO C', 'COSM', 'AKBAR', 'Monday'], ['917102300300111111', 'TOKO D', 'LAIN', 'AKBAR', 'Friday']]);
  const m = Object.fromEntries(r.item.map(x => [x.kode, x.m]));
  assert.deepEqual(m['65690473'], [0, 0, 0, 0], 'A beli 6 lalu retur 6: nol; C beli di November (di luar periode)');
  assert.deepEqual(m['65690477'], [0, 1, 0, 0], 'B beli 3 pada 11/12/2026');
  assert.deepEqual(m['65727241'], [0, 1, 0, 0], 'parent 65727241: SKU anak 70000002 dibeli B');
});

test('taktisHitung_: periode dua bulan, November dari TREND_OUTLET, bit per bulan', () => {
  const r = plain(G.taktisHitung_(Object.assign({ kodeList: ['65690473', '65690477'], mulai: '2026-11-15', selesai: '2026-12-31' }, base, { dms: DMS.filter(x => x[3] === 'INVDate' || /2026-12|12\/2026/.test(String(x[3]))) })));
  assert.deepEqual(r.bulan, ['2026-11', '2026-12']); assert.deepEqual(r.sumber, { '2026-11': 'trend', '2026-12': 'dms' });
  const m = Object.fromEntries(r.item.map(x => [x.kode, x.m]));
  assert.deepEqual(m['65690473'], [1, 0, 0, 0], 'A: November lewat trend (bit 1), Desember retur penuh');
  assert.deepEqual(m['65690477'], [0, 2, 0, 1], 'B: Desember (bit 2); D: November lewat trend (bit 1)');
});

test('taktisHitung_: bulan tanpa data ditandai kosong; tanpa DMS dan tanpa trend tidak error; tanggal rusak dilewati', () => {
  const r = plain(G.taktisHitung_({ kodeList: ['65690473'], mulai: '2026-10-01', selesai: '2026-11-30', dms: [], trend: [], produk: PRODUK, outletMaster: OM, dsr: [], dtKode: '18078740' }));
  assert.deepEqual(r.sumber, { '2026-10': 'kosong', '2026-11': 'kosong' }); assert.deepEqual(r.item[0].m, [0, 0, 0, 0]);
  const x = plain(G.taktisHitung_({ kodeList: ['65690473'], mulai: '2026-13-01', selesai: '2026-11-30', dms: DMS, trend: TREND, produk: PRODUK, outletMaster: OM, dsr: [], dtKode: '18078740' }));
  assert.equal(x.error, 'periode_tidak_valid');
});

// ---- ?view=taktis end to end dengan Spreadsheet palsu ----
import vm from 'node:vm';
const SHEETS = () => ({
  CONFIG: [['key', 'value'], ['dt_kode', '18078740'], ['periode', '2026-12'], ['tanggal_data', '2026-12-13']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_pc'], ['2026-12', '01', 100]],
  DMS_EXTRACT: DMS, TREND_OUTLET: TREND, OUTLET_MASTER: OM, MASTER_PRODUK: PRODUK, DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['01', 'AKBAR', 'MT']],
  NORMS_SKU: [['OutletCode', 'LEVEL-9']], SKU_FOKUS: [['channel', 'LEVEL-9']], KPI: [['id']], HARI_LIBUR: [['tanggal']], NGDMS_ASRT: [['Laporan']], HASIL_PERHITUNGAN: [['periode', 'kode_dsr']],
  BRIEF_TAKTIS: [['id', 'nama', 'mulai', 'selesai', 'target_pct', 'catatan', 'dibuat_oleh', 'dibuat_pada'], ['T1', 'Hairmask Challenge', '2026-12-01', '2026-12-31', 90, 'DAM/AAM', 'pusat', '2026-12-14']],
  BRIEF_TAKTIS_SKU: [['brief_id', 'kode_input', 'nama'], ['T1', '65690473', ''], ['T1', '65690477', ''], ['T1', '99999', '']],
  STOK_GUDANG: [['dt_kode', 'tanggal', 'sku', 'karton', 'lusin', 'pcs', 'isi'], ['18078740', '2026-12-13', '65690473', 3, 0, 0, 12], ['18078740', '2026-12-13', '77777', 9, 0, 0, 12]],
});
function setup(sheets) {
  const mk = n => ({ getDataRange: () => ({ getValues: () => sheets[n].map(r => r.slice()) }), getLastRow: () => sheets[n].length, getName: () => n });
  const ss = { getSheetByName: n => sheets[n] ? mk(n) : null, getSheets: () => Object.keys(sheets).map(mk), getSpreadsheetTimeZone: () => 'Asia/Jayapura' };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss }, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  vm.runInContext("readRegistry_ = () => [{ kode_akses: 'kD', peran: 'dt', dt_kode: '18078740', nama_dt: 'SWIKIE', sheet_id: 'S', aktif: true, jabatan: '' }, { kode_akses: 'kD2', peran: 'dt', dt_kode: 'D2', nama_dt: 'LAIN', sheet_id: 'S2', aktif: true, jabatan: '' }, { kode_akses: 'kP', peran: 'pusat', dt_kode: '', nama_dt: '', sheet_id: '', aktif: true, jabatan: '' }, { kode_akses: 'kS', peran: 'sales', dt_kode: '18078740', nama_dt: 'SWIKIE', sheet_id: 'S', aktif: true, jabatan: '', kode_dsr: '01' }];", ctx);
  return ctx;
}
const get = (ctx, p) => JSON.parse(ctx.doGet({ parameter: p }).getContent());

test('view=taktis: pusat melihat semua DT, hasil per brief, stok hanya SKU brief; kode tak cocok dilaporkan', () => {
  const r = get(setup(SHEETS()), { view: 'taktis', code: 'kP' });
  assert.equal(r.error, undefined, JSON.stringify(r)); assert.equal(r.mode, 'taktis');
  assert.deepEqual(r.briefs.map(b => [b.id, b.nama, b.mulai, b.selesai, b.target_pct, b.kode]), [['T1', 'Hairmask Challenge', '2026-12-01', '2026-12-31', 90, ['65690473', '65690477', '99999']]]);
  assert.deepEqual(r.dts.map(d => d.kode).sort(), ['18078740', 'D2']);
  const h = r.hasil.T1['18078740'];
  assert.deepEqual(h.bulan, ['2026-12']); assert.deepEqual(h.tidakCocok, ['99999']); assert.equal(h.tokos.length, 4);
  assert.deepEqual(h.item.find(x => x.kode === '65690477').m, [0, 1, 0, 0]);
  assert.deepEqual(r.stok['18078740'].stok, [['65690473', 3, 0, 0, 12]], 'stok SKU di luar brief tidak ikut');
});

test('view=taktis: akun DT hanya DT sendiri; tanpa brief respons kosong; salesman ditolak', () => {
  const r = get(setup(SHEETS()), { view: 'taktis', code: 'kD' });
  assert.deepEqual(r.dts.map(d => d.kode), ['18078740']); assert.deepEqual(Object.keys(r.hasil.T1), ['18078740']); assert.equal(r.me.dt_kode, '18078740');
  const s = SHEETS(); delete s.BRIEF_TAKTIS; delete s.BRIEF_TAKTIS_SKU;
  const k = get(setup(s), { view: 'taktis', code: 'kP' }); assert.deepEqual(k.briefs, []); assert.deepEqual(k.hasil, {});
  assert.equal(get(setup(SHEETS()), { view: 'taktis', code: 'kS' }).error, 'forbidden');
  assert.equal(get(setup(SHEETS()), { view: 'taktis', code: 'salah' }).error !== undefined, true);
});

test('taktisHitung_: sampai = tanggal terakhir di extract; kosong bila tanpa extract', () => {
  const r = G.taktisHitung_(Object.assign({ kodeList: ['65690473'], mulai: '2026-11-01', selesai: '2026-12-31' }, base));
  assert.match(r.sampai, /^2026-12-\d{2}$/);
  assert.equal(G.taktisHitung_(Object.assign({ kodeList: ['65690473'], mulai: '2026-11-01', selesai: '2026-12-31' }, base, { dms: [] })).sampai, '');
});
