// buildModel + kunjungan-calc: toko dari Outlet Master, pasangan salesman, SKU_KPI, TREND_OUTLET, kategori per salesman.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const win = {};
const load = f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} });
['util.js', 'kunjungan-calc.js', 'app.js'].forEach(load);
const M = win.MonitoringHarian;

const H = ['Salesman', 'Sub_division', 'GSV', 'Outlet', 'Outlet Name', 'SubChannel', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate'];
const tabs = extra => Object.assign({
  DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', 'MT'], ['22', 'Sales B', 'MT']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_pc', 'target_ss_fo'], ['2026-12', '21', 1000, 0], ['2026-12', '22', 0, 1000]],
  MASTER_PRODUK: [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack'], ['P1', 'BP-P1', 'PERSONAL CARE', 'Sabun'], ['P2', 'BP-P2', 'PERSONAL CARE', 'Odol'], ['F1', 'BP-F1', 'FOODS', 'Kecap']],
  OUTLET_MASTER: [['Outlet Code', 'Outlet Name', 'Salesman', 'PJP Day', 'Outlet Type Desc', 'Outlet sub-Type Description'],
    ['D01A1', 'Toko A1', 'SALES A', 'Senin', 'LOCAL MINIS', 'LOCAL MINIS BIG'], ['D01A2', 'Toko A2', 'SALES B', 'Selasa', 'LOCAL MINIS', 'LOCAL MINIS SMALL']],
  DMS_EXTRACT: [H,
    ['21', 'PERSONAL CARE', 5000, 'A1', 'Toko A1', '', 'P1', 2, '08/12/2026'],
    ['22', 'FOODS', 7000, 'A1', 'Toko A1', '', 'F1', 1, '10/12/2026'],
    ['21', 'PERSONAL CARE', 9000, 'X9', 'Toko Luar', '', 'P2', 1, '09/12/2026']],
}, extra);
const model = (extra, cfg = {}) => M.buildModel({ config: Object.assign({ dt_kode: 'D01', periode: '2026-12' }, cfg), tabs: tabs(extra) }, new Date('2026-12-11T09:00:00'));

test('kunjungan: toko dari Outlet Master saja, belanja per salesman', () => {
  const m = model({});
  assert.equal(m.kunjTanggal, '2026-12-10');
  const r = m.dsrList.find(d => d.kode === '21').kunj, a = m.dsrList.find(d => d.kode === '22').kunj;
  assert.deepEqual(r.map(x => x.kode), ['A1'], 'X9 tidak di master, tidak masuk');
  assert.equal(r[0].mingguIni, true);
  assert.deepEqual(a.map(x => x.kode), ['A2'], 'tanpa pasangan: A1 bukan milik 22');
});

test('kunjungan: pasangan 21-22 dari CONFIG, ECO tidak berubah', () => {
  const tanpa = model({}), m = model({}, { dsr_berbagi_toko: '21-22' });
  const a = m.dsrList.find(d => d.kode === '22').kunj;
  assert.deepEqual(a.map(x => [x.kode, x.pjp, x.bersama, x.mingguIni]), [['A1', 'Kamis', true, true], ['A2', 'Selasa', true, false]]);
  assert.deepEqual(m.dsrList.map(d => d.eco), tanpa.dsrList.map(d => d.eco));
});

test('kunjungan: SKU_KPI per kategori salesman, FOKUS dari SKU_FOKUS bila SKU_KPI tidak punya', () => {
  const m = model({
    SKU_KPI: [['jenis', 'channel', 'LEVEL-9', 'nama', 'berlaku_sd'], ['COTC', 'LOCAL MINIS', 'BP-P1', '', ''], ['COTC', 'LOCAL MINIS', 'BP-F1', '', ''], ['Market Maker', 'LOCAL MINIS BIG', 'BP-P2', 'Odol MM', ''], ['xx', 'LOCAL MINIS', 'BP-P2', '', '']],
    SKU_FOKUS: [['channel', 'LEVEL-9'], ['LOCAL MINIS', 'BP-P2']],
  });
  const r = m.dsrList.find(d => d.kode === '21').kunj[0];
  assert.deepEqual(r.kpi.COTC.ada.map(x => x.bp), ['BP-P1']);
  assert.equal(r.kpi.COTC.total, 1, 'BP-F1 milik Foods, bukan kategori 21');
  assert.deepEqual(r.kpi.MM.kurang.map(x => x.nama), ['Odol MM']);
  assert.deepEqual(r.kpi.FOKUS.kurang.map(x => x.bp), ['BP-P2']);
  assert.ok(m.warn.some(w => /1 baris SKU_KPI dilewati/.test(w)));
});

test('kunjungan: assortment trend per outlet, hanya SKU kategori salesman', () => {
  const m = model({ TREND_OUTLET: [['outlet', 'bulan', 'sku'], ['A1', '2026-11', 'P1,P2,F1'], ['A1', '2025-12', 'P1'], ['A1', 'bukan', 'P1']] });
  const r = m.dsrList.find(d => d.kode === '21').kunj[0].asrt;
  assert.equal(r.now, 1); assert.equal(r.avg3, 2); assert.equal(r.ly, 1); assert.equal(r.naik3, false); assert.equal(r.naikLy, false);
  assert.equal(m.kunjAdaTrend, true);
});

test('kunjungan akun salesman: pasangan dikirim nonaktif, toko bersama tetap muncul, tanpa kartu pasangan', () => {
  const m = M.buildModel({ config: { dt_kode: 'D01', periode: '2026-12', dsr_berbagi_toko: '21-22' }, sales: { kode: '22' }, tabs: tabs({
    DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', '-'], ['22', 'Sales B', 'MT']],
    TARGET: [['periode', 'kode_dsr', 'target_ss_fo'], ['2026-12', '22', 1000]],
    DMS_EXTRACT: [H, ['22', 'FOODS', 7000, 'A1', 'Toko A1', '', 'F1', 1, '10/12/2026']],
  }) }, new Date('2026-12-11T09:00:00'));
  assert.deepEqual(m.dsrList.map(d => d.kode), ['22']);
  assert.equal(m.sales, '22');
  assert.deepEqual(m.dsrList[0].kunj.map(x => [x.kode, x.pjp, x.mingguIni]), [['A1', 'Kamis', true], ['A2', 'Selasa', false]]);
});
