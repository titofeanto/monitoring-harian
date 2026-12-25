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
  assert.deepEqual(r.kpi.MM.kurang.map(x => x.nama), ['Odol'], 'parent desc dari master menang atas kolom nama SKU_KPI (Odol MM)');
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

test('penyetaraan: bulan lalu dari SS_BULANAN (kode salesman), bulan tanpa data tetap "belum disimpan"', () => {
  const m = M.buildModel({ config: { dt_kode: 'D01', periode: '2026-12' }, tabs: tabs({
    TARGET: [['periode', 'kode_dsr', 'target_ss_pc', 'target_ss_fo'], ['2026-10', '21', 100, 0], ['2026-11', '21', 200, 0], ['2026-12', '21', 300, 0]],
    SS_BULANAN: [['periode', 'kode_dsr', 'ss_bw', 'ss_pc', 'ss_hc', 'ss_fo', 'ss_total'], ['2026-11', '021', 0, 150, 0, 0, 150]],
    HASIL_PERHITUNGAN: [['periode', 'kode_dsr', 'ss_bw_aktual', 'ss_pc_aktual', 'ss_hc_aktual', 'ss_fo_aktual', 'ss_aktual'], ['2026-10', '21', 0, 90, 0, 0, 90], ['2026-11', '21', 0, 1, 0, 0, 1]],
  }) }, new Date('2026-12-11T09:00:00'));
  const k = m.dsrList.find(d => d.kode === '21').kuartal;
  assert.deepEqual(k.bulan.map(b => [b.periode, b.target, b.aktual, b.sumber]), [['2026-10', 100, 90, 'tersimpan'], ['2026-11', 200, 150, 'tersimpan'], ['2026-12', 300, 14000, 'live']], 'SS_BULANAN menang atas HASIL untuk bulan yang sama');
  assert.equal(k.lengkap, true); assert.equal(k.totalAktual, 14240);
});

test('Outlet Master mentah: Emp Code = kode salesman jadi kunci, nama hanya cadangan, salesman GT diabaikan', () => {
  const m = M.buildModel({ config: { dt_kode: 'D01', periode: '2026-12' }, tabs: tabs({
    OUTLET_MASTER: [['Outlet Code', 'Outlet Name', 'Emp Code', 'Salesman', 'PJP Day', 'Outlet Type Desc', 'Outlet sub-Type Description'],
      ['D01A1', 'Toko A1', '21', 'NAMA LAIN DI DMS', 'Senin', 'LOCAL MINIS', 'LOCAL MINIS BIG'],
      ['D01A2', 'Toko A2', '6', 'SALESMAN GT', 'Selasa', 'LOCAL MINIS', 'LOCAL MINIS BIG'],
      ['D01A3', 'Toko A3', '', 'SALES B', 'Rabu', 'LOCAL MINIS', 'LOCAL MINIS SMALL']],
  }) }, new Date('2026-12-11T09:00:00'));
  assert.deepEqual(m.dsrList.find(d => d.kode === '21').kunj.map(x => [x.kode, x.pjp]), [['A1', 'Senin']]);
  assert.deepEqual(m.dsrList.find(d => d.kode === '22').kunj.map(x => [x.kode, x.pjp]), [['A3', 'Rabu']], 'tanpa Emp Code jatuh ke nama');
});

test('diagnosa mapping: konflik Emp Code vs nama, salesman GT, salesman tanpa toko, toko bertransaksi di luar master', () => {
  const m = M.buildModel({ config: { dt_kode: 'D01', periode: '2026-12' }, tabs: tabs({
    OUTLET_MASTER: [['Outlet Code', 'Outlet Name', 'Emp Code', 'Salesman', 'PJP Day', 'Outlet Type Desc', 'Outlet sub-Type Description'],
      ['D01A1', 'Toko A1', '21', 'SALES B', 'Senin', 'LOCAL MINIS', 'LOCAL MINIS BIG'],      // Emp Code 21 (Sales A) tapi nama Sales B
      ['D01G1', 'Toko GT 1', '6', 'SALESMAN GT', 'Selasa', 'LOCAL MINIS', 'LOCAL MINIS BIG'],
      ['D01G2', 'Toko GT 2', '7', 'SALESMAN GT 2', 'Rabu', 'LOCAL MINIS', 'LOCAL MINIS BIG']],
  }) }, new Date('2026-12-11T09:00:00'));
  assert.ok(m.warn.some(w => /1 baris Outlet Master: Emp Code dan nama Salesman menunjuk salesman berbeda.*Toko A1 \(Emp Code 21 Sales A, nama Sales B\)/.test(w)), m.warn.join('|'));
  assert.ok(m.note.some(n => /2 dari 3 baris Outlet Master milik salesman yang tidak ada di tab DSR/.test(n)));
  assert.ok(m.warn.some(w => /Salesman tanpa toko di Outlet Master: Sales B \(22\)/.test(w)));
  assert.ok(m.note.some(n => /Toko bertransaksi yang tidak ada di daftar toko salesman itu.*Sales B 1/.test(n)), m.note.join('|'));
  assert.deepEqual(m.dsrList.find(d => d.kode === '21').kunj.map(x => x.kode), ['A1'], 'Emp Code menang');
});

test('diagnosa mapping: master tanpa kolom Emp Code dicatat, master yang cocok tidak memberi peringatan', () => {
  const m = model({});
  assert.ok(m.note.some(n => /tanpa kolom Emp Code/.test(n)));
  assert.ok(!m.warn.some(w => /tanpa toko|Emp Code dan nama/.test(w)), m.warn.join('|'));
});

test('SKU Fokus: insentif per SOQ dari NORMS_SKU, dan hanya qty > 0 bila SOQ tidak ada', () => {
  const norms = soq => ({ NORMS_SKU: [['PACKTYPE', 'OutletCode', 'LEVEL-9', 'SUB DIVISION2', 'Target SOQ (in pcs)'], ['Everbilled', 'A1', 'BP-P1', 'PERSONAL CARE', soq]],
    SKU_FOKUS: [['channel', 'LEVEL-9'], ['LOCAL MINIS BIG', 'BP-P1']] });
  const f = (soq, extra) => { const m = model(Object.assign(norms(soq), extra || {})), d = m.dsrList.find(x => x.kode === '21'); return { sku: d.sku, kunj: d.kunj[0] }; };
  // A1 membeli P1 sebanyak 2 pcs di extract dasar
  assert.equal(f(5).sku.fokus, 0, 'qty 2 < SOQ 5: belum dapat insentif');
  assert.equal(f(2).sku.fokus, 1, 'qty 2 >= SOQ 2: dapat');
  assert.equal(f('').sku.fokus, 1, 'tanpa SOQ di norms: aturan lama qty > 0');
  const it = model(Object.assign(norms(5), { SKU_KPI: [['jenis', 'channel', 'LEVEL-9', 'nama', 'berlaku_sd'], ['Fokus', 'LOCAL MINIS BIG', 'BP-P1', '', '']] }), { rate_sku_fokus: 1000 }).dsrList.find(x => x.kode === '21').kunj[0].kpi.FOKUS.ada[0];
  assert.equal(it.soq, 5); assert.equal(it.sisa, 3); assert.equal(it.got, false);
});

test('bpKunciPeta: LEVEL-9 ke kunci peta kategori 6P (parent_sku, lalu SKUCode), tanpa duplikat; bp tanpa keduanya tidak masuk', () => {
  const m = model({ MASTER_PRODUK: [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack', 'parent_sku'],
    ['P1', 'BP-P1', 'PERSONAL CARE', 'Sabun', 'PAR1'], ['P1B', 'BP-P1', 'PERSONAL CARE', 'Sabun', 'PAR1'], ['P1C', 'BP-P1', 'PERSONAL CARE', 'Sabun', 'PAR2'],
    ['P2', 'BP-P2', 'PERSONAL CARE', 'Odol', ''], ['F1', 'BP-F1', 'FOODS', 'Kecap', 'PAR9']] });
  assert.deepEqual(JSON.parse(JSON.stringify(m.bpKunciPeta)), { 'BP-P1': ['PAR1', 'PAR2', 'P1', 'P1B', 'P1C'], 'BP-P2': ['P2'], 'BP-F1': ['PAR9', 'F1'] });
  assert.deepEqual(JSON.parse(JSON.stringify(model({}).bpKunciPeta['BP-P1'])), ['P1'], 'master tanpa kolom parent_sku: hanya SKUCode');
});

test('SKU aktual dan CSV mengikuti Ringkasan meski flag KPI berbeda dan ECO Thematic gagal', () => {
  const m = model({
    NORMS_SKU: [['PACKTYPE','OutletCode','LEVEL-9','SUB DIVISION2','Target SOQ (in pcs)'], ['Width','A1','BP-P1','PERSONAL CARE',2]],
    SKU_FOKUS: [['channel','LEVEL-9'], ['LOCAL MINIS','BP-P1']],
    SKU_KPI: [['jenis','channel','LEVEL-9'], ['Fokus','LOCAL MINIS','BP-P2']],
    SKU_NPD: [['bulan','jenis','subtype','LEVEL-9','moq','insentif'],
      ['2026-12','BIG BETS','LOCAL MINIS','BP-P1',1,2000],
      ['2026-12','NPD','LOCAL MINIS','BP-P1',2,3000]]
  }, { rate_sku_fokus:1000, npd_thematic_eco_min:0.8 });
  const d = m.dsrList.find(x => x.kode === '21');
  assert.equal(M.calc(d,m.rules,M.zeroSim()).sku,4000);
  assert.equal(d.kunj[0].ins.total,4000);
  assert.equal(d.skuPaid.reduce((n,x) => n+x.rp,0),4000);
  const soq = M.skuCsv(m,d,true);
  assert.equal(soq.split('\r\n').length,2);
  assert.match(soq, /"A1".*"BP-P1".*"SOQ bulanan","2","2","1000"/);
  assert.match(M.skuCsv(m,d,false), /"MOQ harian tertinggi","2","2","3000"/);
  assert.doesNotMatch(M.skuCsv(m,d,false), /Thematic/);
});

test('tanpa SOQ tidak masuk ekspor SOQ, tarif nol tidak masuk ekspor aktual', () => {
  for (const rate of [0,1000]) {
    const m = model({ SKU_FOKUS:[['channel','LEVEL-9'],['LOCAL MINIS','BP-P1']] }, { rate_sku_fokus:rate });
    const d = m.dsrList.find(x => x.kode === '21');
    assert.equal(M.skuCsv(m,d,true).split('\r\n').length,1);
    assert.equal(M.skuCsv(m,d,false).split('\r\n').length,rate ? 2 : 1);
    assert.equal(d.kunj[0].ins.total,rate);
  }
});
