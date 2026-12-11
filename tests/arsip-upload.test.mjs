// Alur lengkap processUpload (tool upload) untuk Extract DMS dengan spreadsheet palsu: pindah bulan mengarsipkan bulan lama,
// file bulan lama hanya diarsipkan, bulan sama menimpa biasa. Data sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8');
const HDR = 'DistID,DistName,Salesman,Outlet,SKUCode,TotalQuantity(PCS),INVDate,Sub_division,GSV';
const csv = rows => Buffer.from([HDR, ...rows].join('\n')).toString('base64');
const row = (sm, o, tgl, bu, gsv) => `90000001,DT,${sm},${o},S1,1,${tgl},${bu},${gsv}`;

function setup(live) {
  const tabs = { DMS_EXTRACT: live.map(r => r.slice()), CONFIG: [['key', 'value'], ['dt_kode', '90000001'], ['periode', '2026-12']] }, hidden = {};
  const sheet = name => ({
    getName: () => name, clearContents() { tabs[name].length = 0; }, hideSheet() { hidden[name] = true; }, clearDataValidations() {},
    getMaxRows: () => 100000, getMaxColumns: () => 40, insertRowsAfter() {}, insertColumnsAfter() {},
    getLastRow: () => tabs[name].length, getLastColumn: () => tabs[name].reduce((m, r) => Math.max(m, r.length), 0),
    getDataRange() { return { getValues: () => tabs[name].map(r => r.slice()) }; },
    setValue() {},
    getRange: (r, c, nr = 1, nc = 1) => ({
      setNumberFormat() { return this; }, setValue(v) { tabs[name][r - 1] = tabs[name][r - 1] || []; tabs[name][r - 1][c - 1] = v; return this; },
      setValues(v) { v.forEach((row, i) => { tabs[name][r - 1 + i] = tabs[name][r - 1 + i] || []; row.forEach((x, j) => { tabs[name][r - 1 + i][c - 1 + j] = x; }); }); },
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (tabs[name][r - 1 + i] || [])[c - 1 + j] ?? '')),
      copyTo(dest) { dest.__copy(tabs[name].map(x => x.slice())); },
      __copy(vals) { tabs[name] = vals; },
    }),
  });
  const ss = { getSheetByName: n => tabs[n] ? sheet(n) : null, insertSheet: n => { tabs[n] = []; return sheet(n); }, getSheets: () => Object.keys(tabs).map(sheet) };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getScriptTimeZone: () => 'Asia/Jayapura' },
    Utilities: {
      base64Decode: b => [...Buffer.from(b, 'base64')], newBlob: b => ({ getDataAsString: () => Buffer.from(b).toString('utf8') }),
      parseCsv: (t, d) => t.split(/\r?\n/).map(l => l.split(d)), formatDate: (d, tz, f) => f.indexOf('HH') >= 0 ? '2026-12-12T08:00:00' : '2026-12-12',
      getUuid: () => 'u', computeDigest: () => [1, 2, 3],
    },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 500, getContentText: () => '{}' }) },
  };
  vm.createContext(ctx);
  vm.runInContext(SRC + `;readRegistry_ = () => [{ peran: 'dt', dt_kode: '90000001', nama_dt: 'DT Uji', sheet_id: 'S', kode_akses: 'x' }];clearWebCache_ = () => false;`, ctx);
  return { ctx, tabs, hidden };
}
const H2 = HDR.split(',');
const liveNov = [H2, ['90000001', 'DT', '01', 'O1', 'S1', 1, '29/11/2026', 'FOODS', 1000], ['90000001', 'DT', '01', 'O1', 'S1', 1, '30/11/2026', 'HOME CARE', 500], ['90000001', 'DT', '02', 'O2', 'S1', 1, '30/11/2026', 'FOODS', 70]];
const up = (c, rows) => JSON.parse(JSON.stringify(c.processUpload('90000001', 'DMS_EXTRACT', csv(rows), 'x.csv', '')));

test('pindah bulan: extract Des menimpa, isi Nov diarsipkan otomatis dan SS_BULANAN terisi', () => {
  const { ctx, tabs, hidden } = setup(liveNov);
  const r = up(ctx, [row('01', 'O1', '01/12/2026', 'FOODS', 300), row('02', 'O2', '02/12/2026', 'PERSONAL CARE', 40)]);
  assert.equal(r.ok, true); assert.match(r.info, /Data Nov 2026 diarsipkan otomatis/);
  assert.ok(hidden['(Arsip) DMS_2026-11']);
  assert.equal(tabs['(Arsip) DMS_2026-11'].length, 4);
  assert.deepEqual(tabs['SS_BULANAN'].slice(1).map(x => x.slice(0, 7)), [['2026-11', '1', '0', '0', '500', '1000', '1500'], ['2026-11', '2', '0', '0', '0', '70', '70']]);
  assert.equal(tabs['DMS_EXTRACT'].length, 3, 'tab live berisi Des saja');
  assert.ok(tabs['DMS_EXTRACT'].slice(1).every(x => String(x[6]).includes('/12/2026')));
});

test('file bulan lama (extract Okt diupload belakangan): hanya arsip, tab bulan berjalan tidak diubah', () => {
  const liveDes = [H2, ['90000001', 'DT', '01', 'O1', 'S1', 1, '10/12/2026', 'FOODS', 999]];
  const { ctx, tabs, hidden } = setup(liveDes);
  const r = up(ctx, [row('01', 'O1', '31/10/2026', 'FOODS', 100), row('01', 'O1', '15/10/2026', 'PERSONAL CARE', 50)]);
  assert.equal(r.ok, true); assert.match(r.info, /Disimpan sebagai arsip Okt 2026/);
  assert.ok(hidden['(Arsip) DMS_2026-10']);
  assert.deepEqual(tabs['DMS_EXTRACT'], liveDes, 'bulan berjalan utuh');
  assert.deepEqual(tabs['SS_BULANAN'].slice(1).map(x => x.slice(0, 7)), [['2026-10', '1', '0', '50', '0', '100', '150']]);
});

test('bulan sama: ganti total seperti biasa, tanpa arsip', () => {
  const { ctx, tabs, hidden } = setup(liveNov);
  const r = up(ctx, [row('01', 'O1', '30/11/2026', 'FOODS', 2000)]);
  assert.equal(r.ok, true); assert.doesNotMatch(r.info, /diarsipkan/);
  assert.deepEqual(Object.keys(hidden).filter(n => n.startsWith('(Arsip)')), []); assert.equal(tabs['SS_BULANAN'], undefined);
  assert.equal(tabs['DMS_EXTRACT'].length, 2);
});

const csvTxt = lines => Buffer.from(lines.join('\n')).toString('base64');
const NG_H = 'Country,Distributor,Salesman,Salesman Name,E2E Target,E2S Target,E2E Achieved,E2S Achieved';
const ngRows = (thn, bln, n) => [['4P Salesman Summary View'], ['', '', '', '', '', '', '', thn], ['', '', '', '', '', '', '', bln], NG_H.split(','), ['ID', '90000001', '01', 'A', n, 1, 1, 1]];
const ngCsv = (thn, bln, n) => csvTxt([`4P Salesman Summary View`, `,,,,,,,${thn}`, `,,,,,,,${bln}`, NG_H, `ID,90000001,01,A,${n},1,1,1`]);

test('report NGDMS: periode lebih baru mengarsipkan yang lama, periode lebih lama hanya diarsipkan', () => {
  const { ctx, tabs, hidden } = setup(liveNov);
  tabs['NGDMS_ASRT'] = ngRows('2026', '11', 5);
  const r = JSON.parse(JSON.stringify(ctx.processUpload('90000001', 'NGDMS_ASRT', ngCsv('2026', '12', 7), 'n.csv', '2026-12-11')));
  assert.equal(r.ok, true); assert.match(r.info, /Report Nov 2026 diarsipkan otomatis/);
  assert.equal(tabs['(Arsip) NGDMS_2026-11'][4][4], 5, 'isi Nov tersalin');
  assert.equal(tabs['NGDMS_ASRT'][4][4], '7', 'tab live berisi Des');
  const r2 = JSON.parse(JSON.stringify(ctx.processUpload('90000001', 'NGDMS_ASRT', ngCsv('2026', '10', 3), 'n.csv', '2026-10-31')));
  assert.match(r2.info, /Disimpan sebagai arsip Okt 2026/);
  assert.equal(tabs['(Arsip) NGDMS_2026-10'][4][4], '3'); assert.equal(tabs['NGDMS_ASRT'][4][4], '7', 'tab Des tidak berubah');
});

test('Norms SKU: bulan dicatat di CONFIG norms_bulan; ganti bulan mengarsipkan norms lama di bulan yang tercatat', () => {
  const { ctx, tabs } = setup(liveNov);
  const NH = ['DT Key', 'OutletCode', 'Outlet Name', 'LEVEL-9', 'Category', 'SUB DIVISION2', 'PACKTYPE', 'Target SOQ (in pcs)'];
  tabs['NORMS_SKU'] = [NH, ['90000001-DT', 'B1', 'T', 'L-NOV', 'C', 'FOODS', 'Everbilled', 10]];
  tabs['CONFIG'].push(['norms_bulan', '2026-11']);
  const norms = csvTxt([NH.join(','), '90000001-DT,B1,T,L-DES,C,FOODS,Everbilled,12']);
  const r = JSON.parse(JSON.stringify(ctx.processUpload('90000001', 'NORMS_SKU', norms, 'n.csv', '')));
  assert.equal(r.ok, true); assert.match(r.info, /Norms Nov 2026 diarsipkan otomatis/);
  assert.equal(tabs['(Arsip) NORMS_2026-11'][1][3], 'L-NOV');
  assert.equal(tabs['NORMS_SKU'][1][3], 'L-DES');
  assert.equal(tabs['CONFIG'].find(x => x[0] === 'norms_bulan')[1], '2026-12', 'tag bulan diperbarui');
});
