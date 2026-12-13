// Akun salesman (peran sales di DAFTAR_DT): hanya Monitoring Harian, server hanya mengirim baris miliknya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';

const reg = [
  { kode_akses: 'kodeS21', peran: 'sales', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 'sheetRAHASIA', aktif: true, jabatan: '', kode_dsr: '021' },
  { kode_akses: 'kodeS22', peran: 'salesman', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 'sheetRAHASIA', aktif: true, jabatan: '', kode_dsr: '22' },
  { kode_akses: 'kodeSX', peran: 'sales', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 'sheetRAHASIA', aktif: true, jabatan: '', kode_dsr: '' },
  { kode_akses: 'kodeDT', peran: 'dt', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 'sheetRAHASIA', aktif: true, jabatan: '' },
];
const payload = () => ({ builtAt: 'x', config: { kode_akses: 'RAHASIA', dt_kode: 'D01', dsr_berbagi_toko: '21-22' }, catatan: {}, tabs: {
  DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', 'MT'], ['22', 'Sales B', 'MT'], ['23', 'Lain', 'GT']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_pc'], ['2026-12', '21', 1], ['2026-12', '22', 2], ['2026-12', '23', 3]],
  HASIL_PERHITUNGAN: [['periode', 'kode_dsr'], ['2026-11', '21'], ['2026-11', '23']],
  DMS_EXTRACT: [['Salesman', 'Outlet', 'GSV'], ['021', 'A1', 1], ['22', 'A1', 2], ['23', 'C1', 3], ['21', 'X9', 4]],
  OUTLET_MASTER: [['Outlet Code', 'Salesman'], ['D01A1', 'SALES A'], ['D01A2', 'sales b'], ['D01C1', 'LAIN']],
  NORMS_SKU: [['OutletCode', 'LEVEL-9'], ['BA1', 'L1'], ['BA2', 'L2'], ['BC1', 'L3'], ['BX9', 'L4']],
  TREND_OUTLET: [['outlet', 'bulan', 'sku'], ['A1', '2026-11', 'P1'], ['C1', '2026-11', 'P2'], ['A2', '2026-11', 'P3']],
  NGDMS_ASRT: [['Laporan'], ['Salesman', 'Salesman Name', 'E2E Target'], ['021', 'SALES A', 5], ['23', 'LAIN', 6]],
  MASTER_PRODUK: [['SKUCode', 'LEVEL-9'], ['P1', 'L1']], SKU_KPI: [], KPI: [], HARI_LIBUR: [], SKU_FOKUS: [],
} });
function setup() {
  const ss = { getSheetByName: () => null, getSpreadsheetTimeZone: () => 'Asia/Jayapura' };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss }, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  ctx.__reg = reg; ctx.__payload = payload;
  vm.runInContext(`readRegistry_ = () => __reg; getPayload_ = () => __payload(); respondRank_ = () => ({ mode: 'rank', ok: 1 }); respondGs_ = () => ({ mode: 'gs' });`, ctx);
  return ctx;
}
const get = (ctx, p) => JSON.parse(ctx.doGet({ parameter: p }).getContent());
const rows = t => t.slice(1).map(r => r.join('|'));

test('salesman 21: hanya barisnya, toko pasangan ikut dari master, tanpa kode akses atau sheet_id', () => {
  const r = get(setup(), { code: 'kodeS21' });
  assert.equal(r.mode, 'dt'); assert.equal(r.sales.kode, '21');
  assert.deepEqual(JSON.parse(JSON.stringify(r.masuk)), { peran: 'sales', jabatan: 'Salesman', dt_kode: 'D01', nama_dt: 'DT Alfa', kode_dsr: '21' });
  const t = r.tabs;
  assert.deepEqual(rows(t.DSR), ['21|Sales A|MT', '22|Sales B|-'], 'pasangan ikut sebagai nonaktif');
  assert.deepEqual(rows(t.TARGET), ['2026-12|21|1']);
  assert.deepEqual(rows(t.HASIL_PERHITUNGAN), ['2026-11|21']);
  assert.deepEqual(rows(t.DMS_EXTRACT), ['021|A1|1', '21|X9|4'], 'baris 22 di toko bersama tidak ikut');
  assert.deepEqual(rows(t.OUTLET_MASTER), ['D01A1|SALES A', 'D01A2|sales b'], 'toko pasangan 22 ikut untuk aturan toko bersama');
  assert.deepEqual(rows(t.NORMS_SKU), ['BA1|L1', 'BA2|L2', 'BX9|L4']);
  assert.deepEqual(rows(t.TREND_OUTLET), ['A1|2026-11|P1', 'A2|2026-11|P3']);
  assert.deepEqual(t.NGDMS_ASRT.map(r => r.join('|')), ['Laporan', 'Salesman|Salesman Name|E2E Target', '021|SALES A|5']);
  const raw = JSON.stringify(r);
  assert.ok(!raw.includes('RAHASIA') && !raw.includes('kodeS21'));
  assert.ok(!raw.includes('Lain') && !raw.includes('C1'), 'data salesman lain tidak terkirim');
});

test('salesman tanpa pasangan di CONFIG: toko orang lain tidak ikut', () => {
  const ctx = setup();
  vm.runInContext(`const __p0 = __payload; __payload = () => { const p = __p0(); p.config.dsr_berbagi_toko = ''; return p; };`, ctx);
  const t = get(ctx, { code: 'kodeS22' }).tabs;
  assert.deepEqual(rows(t.OUTLET_MASTER), ['D01A2|sales b']);
  assert.deepEqual(rows(t.DMS_EXTRACT), ['22|A1|2']);
  assert.deepEqual(rows(t.DSR), ['22|Sales B|MT']);
});

test('salesman ditolak di semua view lain, POST, dan sebagai akun DT', () => {
  const ctx = setup();
  for (const view of ['gs', 'stok', 'hadir', 'rank', 'poidm', 'kategori']) assert.equal(get(ctx, { code: 'kodeS21', view }).error, 'forbidden', view);
  assert.equal(get(ctx, { code: 'kodeS21', dt: 'D01', cek: '1', view: 'x' }).error, 'forbidden');
  assert.equal(ctx.findMe_(reg, 'kodeS21'), null);
  assert.equal(ctx.findMe_(reg, 'kodeS22'), null);
  const post = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action: 'simpanHasil', code: 'kodeS21', periode: '2026-12', rows: [] }) } }).getContent());
  assert.equal(post.error, 'invalid_code');
  assert.equal(get(ctx, { code: 'kodeDT', view: 'rank' }).ok, 1, 'akun DT tetap jalan');
});

test('baris salesman tidak lengkap atau kode tidak ada di DSR: pesan jelas', () => {
  const ctx = setup();
  assert.match(get(ctx, { code: 'kodeSX' }).message, /kode_dsr/);
  ctx.__reg = reg.concat([{ kode_akses: 'kodeS99', peran: 'sales', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 's', aktif: true, jabatan: '', kode_dsr: '99' }]);
  assert.match(get(ctx, { code: 'kodeS99' }).message, /99 tidak ada di tab DSR/);
});

test('master dengan Emp Code: salesman dilayani lewat Emp Code, bukan nama; konflik nama diabaikan', () => {
  const master = "[['Outlet Code', 'Emp Code', 'Salesman'], ['D01A1', '21', 'NAMA LAIN DI DMS'], ['D01A2', '22', 'SALES A'], ['D01G1', '6', 'SALESMAN GT'], ['D01A3', '', 'SALES A']]";
  const ctx = setup();
  vm.runInContext(`const __p1 = __payload; __payload = () => { const p = __p1(); p.tabs.OUTLET_MASTER = ${master}; return p; };`, ctx);
  assert.deepEqual(rows(get(ctx, { code: 'kodeS21' }).tabs.OUTLET_MASTER), ['D01A1|21|NAMA LAIN DI DMS', 'D01A2|22|SALES A', 'D01A3||SALES A'], 'A1 lewat Emp Code, A3 lewat nama, A2 milik 22 ikut sebagai toko pasangan, GT tidak');
  const ctx2 = setup();
  vm.runInContext(`const __p1 = __payload; __payload = () => { const p = __p1(); p.config.dsr_berbagi_toko = ''; p.tabs.OUTLET_MASTER = ${master}; return p; };`, ctx2);
  assert.deepEqual(rows(get(ctx2, { code: 'kodeS21' }).tabs.OUTLET_MASTER), ['D01A1|21|NAMA LAIN DI DMS', 'D01A3||SALES A'], 'tanpa pasangan: A2 (Emp Code 22) bukan miliknya meski namanya cocok');
});

test('total DT: akun salesman menerima jumlah seluruh DSR sebagai angka saja, sama dengan hitungan model penuh, tanpa data salesman lain', async () => {
  const { createRequire } = await import('node:module');
  const ctx = setup();
  vm.runInContext(`const __p1 = __payload; __payload = () => { const p = __p1(); p.config.periode = '2026-12'; p.config.hk_total = 26; p.config.hk_run = 11; p.config.tanggal_data = '2026-12-11';
    p.tabs.TARGET = [['periode','kode_dsr','target_ss_pc','target_ss_fo'], ['2026-12','21',1000,500], ['2026-12','22',2000,300], ['2026-12','23',3000,0]]; return p; };`, ctx);
  const r = get(ctx, { code: 'kodeS21' });
  assert.ok(r.dtTotal, 'dtTotal ada');
  assert.equal(r.dtTotal.n, 3, 'seluruh DSR aktif di DT, bukan hanya salesman ini');
  assert.equal(r.dtTotal.ss.target, 1000 + 500 + 2000 + 300 + 3000);
  const raw = JSON.stringify(r.dtTotal);
  assert.ok(!/Sales|Lain|nama/i.test(raw), 'tanpa nama salesman');
  assert.deepEqual(Object.keys(r.dtTotal).sort(), ['asrt', 'eco', 'n', 'ss']);
});

test('total DT: gagal hitung tidak merusak jawaban salesman', () => {
  const ctx = setup();
  vm.runInContext(`const __p2 = __payload; __payload = () => { const p = __p2(); p.tabs.DSR = [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', 'MT']]; p.tabs.TARGET = 5; return p; };`, ctx);
  const r = get(ctx, { code: 'kodeS21' });
  assert.equal(r.mode, 'dt');
});
