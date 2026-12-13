import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';

// Pembanding HO vs JJ: data HO (GS_SCORECARD) hanya pembanding, selisihnya untuk feedback ke HO.
const g = loadGs();
const plain = v => JSON.parse(JSON.stringify(v));
const S = (gg, wk, bh) => ({ g: gg, wk, bh });
const jj = {
  bulan: '2026-10', tanggalData: '2026-10-23', grupN: { SPM: 4, MINIS: 5 }, grupBandedN: { SPM: 4, MINIS: 2 },
  total: { stores: [S('SPM', 3, 1), S('SPM', 3, 0), S('SPM', 1, 1), S('MINIS', 4, 1), S('MINIS', 0, null), S('', 5, 1)] },
};
const sc = [
  { tanggal: '2026-10-16', kpi: 'FOP_SPM', aktual: 0.9 }, { tanggal: '2026-10-23', kpi: 'FOP_SPM', aktual: 0.5 },
  { tanggal: '2026-10-23', kpi: 'FOP_MINIS', aktual: 20 }, { tanggal: '2026-10-23', kpi: 'BANDED_SPM', aktual: 0.75 },
];
const run = (o = {}) => plain(g.bandingHoJj_(Object.assign({ jj, scorecard: sc, need: 3 }, o)));
const row = (r, k) => r.rows.find(x => x.kpi === k);

test('JJ: FOP hit dari minggu >= need per grup, penyebut = toko varian; Banded penyebut = toko ber-daftar', () => {
  const r = run();
  assert.deepEqual(row(r, 'FOP_SPM').jj, { hit: 2, n: 4, pct: 0.5 });          // dua dari tiga SPM beratribusi >= 3 minggu, 4 toko
  assert.deepEqual(row(r, 'FOP_MINIS').jj, { hit: 1, n: 5, pct: 0.2 });
  assert.deepEqual(row(r, 'BANDED_SPM').jj, { hit: 2, n: 4, pct: 0.5 });        // bh 1,0,1
  assert.deepEqual(row(r, 'BANDED_MINIS').jj, { hit: 1, n: 2, pct: 0.5 });      // bh null tidak dihitung hit
});
test('HO: snapshot terbaru per KPI; angka > 1 dianggap persen; selisih dalam poin persentase', () => {
  const r = run();
  assert.equal(row(r, 'FOP_SPM').ho.pct, 0.5); assert.equal(row(r, 'FOP_SPM').ho.tanggal, '2026-10-23');
  assert.equal(row(r, 'FOP_MINIS').ho.pct, 0.2);
  assert.equal(row(r, 'FOP_SPM').selisih, 0); assert.equal(row(r, 'FOP_SPM').perhatian, false);
  assert.equal(row(r, 'BANDED_SPM').selisih, -25); assert.equal(row(r, 'BANDED_SPM').perhatian, true);   // 50 - 75 poin
});
test('KPI tanpa data HO: ho null, selisih null; scorecard kosong tidak crash', () => {
  assert.equal(row(run(), 'BANDED_MINIS').ho, null); assert.equal(row(run(), 'BANDED_MINIS').selisih, null);
  assert.equal(run({ scorecard: [] }).rows.length, 4);
});
test('penyebut nol: pct null, tanpa NaN', () => {
  const r = run({ jj: Object.assign({}, jj, { grupN: { SPM: 0, MINIS: 0 }, grupBandedN: { SPM: 0, MINIS: 0 }, total: { stores: [] } }) });
  assert.ok(!/NaN|undefined/.test(JSON.stringify(r))); assert.equal(row(r, 'FOP_SPM').jj.pct, null);
});

test('respondBanding_: peran dt hanya DT sendiri; kode toko tidak bocor', () => {
  const ss = { getSheetByName: n => n === 'GS_SCORECARD' ? { getLastRow: () => 2, getDataRange: () => ({ getValues: () => [['tanggal', 'kpi', 'label', 'target', 'bobot', 'aktual', 'poin', 'catatan'], ['2026-10-23', 'BANDED_SPM', 'Banded SPM', 0.8, 6, 0.75, 4, '']] }) } : null, getSpreadsheetTimeZone: () => 'Asia/Jayapura' };
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ss }, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  ctx.__calls = [];
  vm.runInContext(`readGsCfg_ = () => ({ fop_weekly: 3 }); salesRankForDt_ = (r, cfg, v) => (__calls.push([r.dt_kode, v]), { dist_kode: r.dt_kode, dist_nama: r.nama_dt, bulan: '2026-10', tanggalData: '2026-10-23', grupN: { SPM: 1, MINIS: 0 }, grupBandedN: { SPM: 1, MINIS: 0 }, total: { stores: [{ o: 'RAHASIA1', sm: '1', g: 'SPM', wk: 3, bh: 1, ln: 1 }] } });`, ctx);
  const reg = [{ peran: 'dt', dt_kode: 'DA', nama_dt: 'A', sheet_id: 'sA' }, { peran: 'dt', dt_kode: 'DB', nama_dt: 'B', sheet_id: 'sB' }];
  const r = plain(ctx.respondBanding_({ peran: 'dt', dt_kode: 'DB' }, reg, 'DA'));
  assert.deepEqual(plain(ctx.__calls), [['DB', 'pilihan']]);
  assert.equal(r.dt.kode, 'DB'); assert.ok(!/RAHASIA1/.test(JSON.stringify(r)));
  assert.equal(r.rows.find(x => x.kpi === 'BANDED_SPM').selisih, 25);
  assert.equal(plain(ctx.respondBanding_({ peran: 'pusat' }, reg, 'DA')).dt.kode, 'DA');
  assert.equal(plain(ctx.respondBanding_({ peran: 'pusat' }, reg, '')).error, 'bad_request');
});
