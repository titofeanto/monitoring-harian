// Daftar NPD Jasper: pembaca upload (adaptSkuNpd_) dan hitungan NPD per toko di buildModel. Data sintetis, bukan daftar asli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const plain = x => JSON.parse(JSON.stringify(x));

// ---------- pembaca upload ----------
const src = fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8');
const ctx = { SpreadsheetApp: {}, Utilities: {}, Session: {}, LockService: {} };
vm.createContext(ctx); vm.runInContext(src, ctx);
const spec = vm.runInContext('SPECS', ctx).find(s => s.key === 'SKU_NPD');

const HEAD = ['CATEGORY', 'SKU TARGET CODE', 'SKU TARGET DESC', 'Basepack Target Code', 'Basepack Target Name', 'MOQ (incentive)', 'CLUSTER/TYPE', 'INCENTIVE/ ASSORTMENT', 'CHANNEL FOR',
  'RSM WEST JAVA', 'RSM BANUSRA PAPUA', 'LOCAL SPM EC BIG', 'LOCAL MINIS BIG', 'LOCAL MINIS SMALL', 'COSMETIC SEMI SD'];
const bulan = (rows) => [['CATEGORY', 'SKU TARGET CODE'], ['', '', '', '', '', '', '', '', '', 10, 11, 4, 4, 4, 1], HEAD, ...rows];
const R = {
  gt: ['FOODS', '9001', 'GT SKU', 'BPG1', 'GT SKU', 12, 'NPD REGULAR', 1000, 'GT', 1, 1, 1, 1, 1, 0],
  lmt1: ['HOME', '9101', 'SKU LMT SATU', 'BPL1', 'SKU LMT SATU', 3, 'NPD REGULAR', 2000, 'LMT', 1, 1, 1, 1, 0, 0],
  lmt2: ['HAIR', '9102', 'SKU LMT DUA', 'BPL2', 'SKU LMT DUA', 6, 'BIG BETS', 2000, 'LMT', 1, 1, 0, 1, 1, 1],
  bukanPapua: ['HAIR', '9103', 'SKU JAWA', 'BPL3', 'SKU JAWA', 6, 'NPD REGULAR', 2000, 'LMT', 1, 0, 1, 1, 1, 0],
  tanpaSub: ['HAIR', '9104', 'SKU TANPA TIPE', 'BPL4', 'SKU TANPA TIPE', 6, 'NPD REGULAR', 2000, 'LMT', 1, 1, 0, 0, 0, 0],
  salah: ['HAIR', '9105', 'SKU MOQ KOSONG', 'BPL5', 'SKU MOQ KOSONG', '', 'NPD REGULAR', 2000, 'LMT', 1, 1, 1, 0, 0, 0],
};
const file = () => ({ 'recap (npd only)': [['x']], 'NOV-26': bulan([R.gt]), 'DEC-26': bulan(Object.values(R)), Sheet3: [['x']] });

test('SKU_NPD: sheet bulan terbaru, hanya LMT dan RSM Banusra Papua, satu baris per tipe toko', () => {
  const a = ctx.adaptSkuNpd_(file()), rows = plain(a);
  assert.deepEqual(rows[0], ['bulan', 'jenis', 'channel', 'subtype', 'LEVEL-9', 'nama', 'moq', 'insentif', 'sku_kode']);
  assert.deepEqual(rows.slice(1).map(r => [r[0], r[1], r[3], r[4], r[6], r[7]]), [
    ['2026-12', 'NPD', 'LOCAL SPM EC BIG', 'BPL1', 3, 2000], ['2026-12', 'NPD', 'LOCAL MINIS BIG', 'BPL1', 3, 2000],
    ['2026-12', 'BIG BETS', 'LOCAL MINIS BIG', 'BPL2', 6, 2000], ['2026-12', 'BIG BETS', 'LOCAL MINIS SMALL', 'BPL2', 6, 2000], ['2026-12', 'BIG BETS', 'COSMETIC SEMI SD', 'BPL2', 6, 2000],
  ]);
  const c = plain(a.catatan);
  assert.ok(/Sheet DEC-26 dipakai/.test(c[0]) && /Des 2026/.test(c[0]));
  assert.ok(c.some(x => /1 SKU channel selain LMT dilewati/.test(x)));
  assert.ok(c.some(x => /1 SKU LMT tidak berlaku untuk RSM BANUSRA PAPUA/.test(x)));
  assert.ok(c.some(x => /1 SKU LMT tidak bertanda 1/.test(x)));
  assert.ok(c.some(x => /1 SKU LMT dilewati karena kode basepack, MOQ/.test(x)));
});

test('SKU_NPD: hasil dikenali sebagai spec, bulan terbaca untuk upsert', () => {
  const a = ctx.adaptSkuNpd_(file()), rows = plain(a);
  assert.equal(ctx.pickSheet_({ npd: a }, spec).header.ok, true);
  const f = plain(ctx.factsFromRows_(rows, spec));
  assert.equal(f.headerOk, true); assert.deepEqual(f.periodes, ['2026-12']); assert.equal(f.rows, 5);
});

test('SKU_NPD: tanpa sheet bulan atau tanpa kolom wajib ditolak dengan pesan jelas', () => {
  assert.throws(() => ctx.adaptSkuNpd_({ A: [['x']] }), /Sheet bulan \(contoh DEC-26\) tidak ditemukan/);
  assert.throws(() => ctx.adaptSkuNpd_({ 'DEC-26': [['a', 'b']] }), /Header SKU TARGET CODE dan CHANNEL FOR tidak ditemukan/);
  const tanpaRegion = bulan([R.lmt1]); tanpaRegion[2] = tanpaRegion[2].map(h => h === 'RSM BANUSRA PAPUA' ? 'RSM LAIN' : h);
  assert.throws(() => ctx.adaptSkuNpd_({ 'DEC-26': tanpaRegion }), /RSM BANUSRA PAPUA/);
});

test('SKU_NPD: nama sheet bahasa Indonesia dan tahun berbeda, yang terbaru menang', () => {
  const rows = plain(ctx.adaptSkuNpd_({ 'DES-26': bulan([R.lmt1]), 'JAN-27': bulan([R.lmt1]), 'DEC-25': bulan([R.lmt1]) }));
  assert.equal(rows[1][0], '2027-01');
});

// ---------- hitungan di buildModel ----------
const win = {};
const load = f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} });
['util.js', 'kunjungan-calc.js', 'app.js'].forEach(load);
const M = win.MonitoringHarian;

const H = ['Salesman', 'Sub_division', 'GSV', 'Outlet', 'Outlet Name', 'SubChannel', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate'];
const tabs = extra => Object.assign({
  DSR: [['kode_dsr', 'nama_dsr', 'channel'], ['21', 'Sales A', 'MT'], ['22', 'Sales B', 'MT']],
  TARGET: [['periode', 'kode_dsr', 'target_ss_pc', 'target_ss_fo'], ['2026-12', '21', 1000, 0], ['2026-12', '22', 1000, 0]],
  MASTER_PRODUK: [['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack'], ['P1', 'BP-P1', 'PERSONAL CARE', 'Sabun'], ['P2', 'BP-P2', 'PERSONAL CARE', 'Odol']],
  OUTLET_MASTER: [['Outlet Code', 'Outlet Name', 'Salesman', 'PJP Day', 'Outlet Type Desc', 'Outlet sub-Type Description'],
    ['D01A1', 'Toko A1', 'SALES A', 'Senin', 'LOCAL MINIS', 'LOCAL MINIS BIG'], ['D01A2', 'Toko A2', 'SALES A', 'Selasa', 'LOCAL MINIS', 'LOCAL MINIS SMALL'],
    ['D01A3', 'Toko A3', 'SALES B', 'Rabu', 'LOCAL SUPERMARKET', 'LOCAL SPM EC BIG'], ['D01A4', 'Toko A4', 'SALES B', 'Kamis', 'TTB RETAILER', 'TTB RETAILER BIG']],
  DMS_EXTRACT: [H,
    ['21', 'PERSONAL CARE', 5000, 'A1', 'Toko A1', '', 'P1', 2, '08/12/2026'],
    ['21', 'PERSONAL CARE', 5000, 'A2', 'Toko A2', '', 'P1', 1, '08/12/2026'],
    ['22', 'PERSONAL CARE', 5000, 'A3', 'Toko A3', '', 'P1', 4, '09/12/2026'],
    ['22', 'PERSONAL CARE', 5000, 'A4', 'Toko A4', '', 'P1', 9, '09/12/2026']],
  NORMS_SKU: [['PACKTYPE', 'OutletCode', 'LEVEL-9', 'SUB DIVISION2', 'Target SOQ (in pcs)'], ['NPD', 'BA1', 'BP-P1', 'PERSONAL CARE', 100]],
  SKU_NPD: [['bulan', 'jenis', 'channel', 'subtype', 'LEVEL-9', 'nama', 'moq', 'insentif', 'sku_kode'],
    ['2026-12', 'NPD', 'LMT', 'LOCAL MINIS BIG', 'BP-P1', 'Sabun', 2, 2000, 'P1'], ['2026-12', 'NPD', 'LMT', 'LOCAL MINIS SMALL', 'BP-P1', 'Sabun', 2, 2000, 'P1'],
    ['2026-12', 'NPD', 'LMT', 'LOCAL SPM EC BIG', 'BP-P1', 'Sabun', 3, 2000, 'P1'], ['2026-11', 'NPD', 'LMT', 'LOCAL SPM EC BIG', 'BP-P2', 'Odol', 1, 5000, 'P2']],
}, extra);
const model = (extra, cfg = {}) => M.buildModel({ config: Object.assign({ dt_kode: 'D01', periode: '2026-12', rate_npd_regular: 777, rate_npd_thematic: 888 }, cfg), tabs: tabs(extra) }, new Date('2026-12-11T09:00:00'));
const dsr = (m, k) => m.dsrList.find(d => d.kode === k);

test('NPD Jasper: toko bertipe sesuai dan qty bulan ini >= MOQ tercapai, insentif per SKU per toko', () => {
  const m = model({}), a = dsr(m, '21'), b = dsr(m, '22');
  assert.deepEqual([a.sku.iq.npdReg.tot, a.sku.iq.npdReg.ach, a.sku.npdRp], [2, 1, 2000], 'A1 qty 2 >= MOQ 2 tercapai; A2 qty 1 belum');
  assert.deepEqual([b.sku.iq.npdReg.tot, b.sku.iq.npdReg.ach, b.sku.npdRp], [1, 1, 2000], 'A3 qty 4 >= MOQ 3; A4 (TTB) tidak berhak');
  assert.equal(M.calc(a, m.rules, M.zeroSim()).sku, 2000, 'rupiah dari daftar, bukan tarif CONFIG 777');
});

test('NPD Jasper: MOQ harus tercapai dalam satu kali belanja, bukan kumulatif bulan', () => {
  const hari = (a, b) => [H, ['21', 'PERSONAL CARE', 5000, 'A1', 'Toko A1', '', 'P1', 1, a], ['21', 'PERSONAL CARE', 5000, 'A1', 'Toko A1', '', 'P1', 1, b]];
  const beda = dsr(model({ DMS_EXTRACT: hari('08/12/2026', '09/12/2026') }), '21'), sama = dsr(model({ DMS_EXTRACT: hari('08/12/2026', '08/12/2026') }), '21');
  assert.equal(beda.sku.iq.npdReg.ach, 0, '1 pcs hari Selasa + 1 pcs hari Rabu = 2 pcs total tapi tidak sekali belanja');
  assert.equal(sama.sku.iq.npdReg.ach, 1, 'dua baris di tanggal faktur yang sama = satu belanja 2 pcs');
  const l = beda.lines.find(x => x.toko === 'Toko A1' && x.c === 'N');
  assert.ok(l && l.need === 2 && l.qty === 1, 'butuh 2 pcs sekali belanja, belanja terbesar sejauh ini 1 pcs');
});

test('NPD Jasper: baris periode lain diabaikan, simulasi menambah rupiah SKU yang dipilih', () => {
  const m = model({}), a = dsr(m, '21');
  assert.ok(a.lines.some(l => l.c === 'N' && l.toko === 'Toko A2' && l.rp === 2000 && l.need === 2));
  const sim = M.zeroSim(); sim.picks.add(a.lines.findIndex(l => l.toko === 'Toko A2'));
  assert.equal(M.calc(a, m.rules, sim).sku, 4000);
});

test('NPD Jasper: tanpa baris periode aktif, hitungan lama dari NORMS_SKU dan tarif CONFIG tetap', () => {
  const m = model({ SKU_NPD: [['bulan', 'jenis', 'channel', 'subtype', 'LEVEL-9', 'nama', 'moq', 'insentif', 'sku_kode'], ['2026-11', 'NPD', 'LMT', 'LOCAL SPM EC BIG', 'BP-P2', 'Odol', 1, 5000, 'P2']] });
  assert.ok(m.warn.some(w => /SKU_NPD tidak punya baris untuk periode 2026-12/.test(w)));
  assert.equal(dsr(m, '21').sku.npdRp, 0);
  assert.deepEqual([dsr(m, '21').sku.iq.npdReg.tot, dsr(m, '21').sku.iq.npdReg.ach], [1, 0], 'NPD dari NORMS_SKU: A1 qty 2 < SOQ 100');
  const n = model({ SKU_NPD: [] });
  assert.ok(!n.warn.some(w => /SKU_NPD/.test(w)));
});

test('NPD Jasper: daftar tanpa toko bertipe cocok memberi peringatan', () => {
  const m = model({ OUTLET_MASTER: tabs({}).OUTLET_MASTER.map((r, i) => i ? [r[0], r[1], r[2], r[3], 'GT', 'WARUNG'] : r) });
  assert.ok(m.warn.some(w => /tidak ada toko PJP dengan tipe toko yang cocok/.test(w)));
});

test('NPD Jasper: Big Bets dari daftar baru dihitung terpisah dan butuh ECO minimum', () => {
  const m = model({ SKU_NPD: [['bulan', 'jenis', 'channel', 'subtype', 'LEVEL-9', 'nama', 'moq', 'insentif', 'sku_kode'], ['2026-12', 'BIG BETS', 'LMT', 'LOCAL MINIS BIG', 'BP-P1', 'Sabun', 1, 3000, 'P1']] }, { npd_thematic_eco_min: 0 });
  const a = dsr(m, '21');
  assert.deepEqual([a.sku.iq.bigBets.tot, a.sku.iq.bigBets.ach, a.sku.bbRp, a.sku.iq.npdReg.tot], [1, 1, 3000, 0]);
});
