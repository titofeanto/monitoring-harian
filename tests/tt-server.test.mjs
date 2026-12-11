// Server Trading Term (foto-server/TT.gs): akses pusat/spv, upload faktur dan klaim tanpa dobel, pembayaran, link toko.
// Data sintetis (bukan angka trading term nyata).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = ['Code.gs', 'P6.gs', 'SSTD.gs', 'TT.gs'].map(f => fs.readFileSync(new URL('../foto-server/' + f, import.meta.url), 'utf8')).join('\n');
const A1 = '940000000000000001', A2 = '940000000000000002', B1 = '917000000000000001';
const REG = [['kode_akses', 'peran', 'dt_kode', 'nama_dt', 'sheet_id', 'aktif', 'jabatan'],
  ['kP', 'pusat', '', '', '', true, ''], ['kT', 'dt', '15241000', 'ADITAMA', 'sA', true, ''], ['kTS', 'spv', '15241000', 'ADITAMA', 'sA', true, 'Supervisor'],
  ['kS', 'dt', '77700000', 'SWIKIE', 'sB', true, ''], ['kSS', 'spv', '77700000', 'SWIKIE', 'sB', true, 'Supervisor']];
const TT = {
  TT_GRUP: [['grup_id', 'nama', 'dt_kode', 'tahun', 'token_toko', 'token_aktif', 'dibuat_pada', 'catatan_data'], ['G1', 'Grup Uji A', '15241000', '2026', '', '', '', 'Kode outlet uji belum ada'], ['G2', 'Grup Uji B', '77700000', '2026', '', '', '', '']],
  TT_OUTLET: [['grup_id', 'outlet_kode', 'nama_outlet', 'aktif'], ['G1', A1, 'TOKO A1', 'Y'], ['G1', A2, 'TOKO A2', 'Y'], ['G2', B1, 'TOKO B1', 'Y']],
  TT_PLAN: [['grup_id', 'tahun', 'kode', 'komponen', 'induk', 'fy', 'q1', 'q2', 'q3', 'q4', 'mekanisme', 'catatan_internal', 'tampil_toko', 'cara_bayar'],
    ['G1', '2026', '2.1a', 'Consumer promo', '2', '400', '100', '100', '100', '100', 'Promo di faktur', '', 'Y', 'faktur'],
    ['G1', '2026', '2.2b', 'Visibility HC', '2', '40', '10', '10', '10', '10', 'Sewa gondola', 'rahasia internal', 'Y', 'klaim'],
    ['G1', '2026', '3.1', 'EOTTS', '3', '8', '2', '2', '2', '2', '', '', 'N', 'faktur']],
  TT_TARGET: [['grup_id', 'tahun', 'bu', 'fy_lalu', 'fy', 'q1', 'q2', 'q3', 'q4'], ['G1', '2026', 'TOTAL', '900', '1000', '250', '250', '250', '250']],
};
const FK = (tgl, outlet, gross = 1000, pu = 100) => ({ tgl, no_faktur: 'F-' + tgl + outlet.slice(-1), outlet_kode: outlet, billing_type: 'Cashmemo Normal', gross, promosi_barang: 0, promosi_uang: pu, discount: 12, ppn: 110, nilai_faktur: 1100, no_faktur_pajak: 'X' });
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 uji').toString('base64');

function setup() {
  const tabs = { DAFTAR_DT: REG.map(r => [...r]) };
  const tt = {}; Object.keys(TT).forEach(k => { tt[k] = TT[k].map(r => [...r]); });
  const mk = store => name => ({
    getDataRange: () => ({ getValues: () => store[name].map(r => [...r]) }),
    getMaxRows: () => 1000, getMaxColumns: () => 26,
    appendRow: r => { store[name].push([...r]); },
    clearContents: () => { store[name] = []; },
    getRange: (r, c) => ({ setNumberFormat() {}, setValues: v => { v.forEach((row, i) => { store[name][r - 1 + i] = store[name][r - 1 + i] || []; row.forEach((x, j) => { store[name][r - 1 + i][c - 1 + j] = x; }); }); } }),
  });
  const pusatSheet = mk(tabs), ttSheet = mk(tt);
  const files = new Map(); let seq = 0, uu = 0; const log = { trashed: [] };
  const cache = new Map(), props = new Map([['PUSAT_ID', 'p1'], ['TT_ID', 't1']]);
  const folder = { getId: () => 'FOLDER', getName: () => 'F', createFolder: () => folder, createFile: b => { const id = 'F' + (++seq); files.set(id, b); return { getId: () => id }; } };
  const ctx = {
    console, Logger: { log() {} }, log, files, tabs, tt,
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => { cache.set(k, v); } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => { props.set(k, v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { sleep() {}, formatDate: () => '2026-12-11T09:00:00', getUuid: () => ('0000000' + (++uu)).slice(-8) + '-aaaa-4bbb-8ccc-dddddddddddd', base64Encode: b => Buffer.from(b).toString('base64'), base64Decode: s => [...Buffer.from(s, 'base64')], newBlob: (bytes, mime, n) => ({ bytes, mime, n }) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '[]' }) },
    ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }) },
    SpreadsheetApp: { openById: id => id === 't1'
      ? { getSheetByName: n => tt[n] ? ttSheet(n) : null, insertSheet: n => { tt[n] = []; return ttSheet(n); } }
      : { getSheetByName: n => tabs[n] ? pusatSheet(n) : null, insertSheet: n => { tabs[n] = []; return pusatSheet(n); } } },
    DriveApp: { createFolder: () => folder, getFolderById: () => folder, getFileById: id => ({ setTrashed: () => { log.trashed.push(id); files.delete(id); }, getBlob: () => ({ getBytes: () => files.get(id).bytes, getContentType: () => files.get(id).mime }) }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({}) },
  };
  vm.createContext(ctx); vm.runInContext(SRC, ctx);
  return ctx;
}
const J = o => JSON.parse(o.getContent());
const get = (c, p) => J(c.doGet({ parameter: p }));
const post = (c, b) => J(c.doPost({ postData: { contents: JSON.stringify(b) } }));
const nRows = (c, tab) => c.tt[tab].length - 1;

test('view tt: pusat semua grup + link, spv hanya DT sendiri, akun dt ditolak', () => {
  const c = setup();
  const p = get(c, { view: 'tt', code: 'kP' });
  assert.equal(p.mode, 'tt'); assert.equal(p.boleh_bayar, true);
  assert.deepEqual(p.grup.map(g => g.grup_id), ['G1', 'G2']);
  assert.ok(p.link && 'G1' in p.link);
  assert.deepEqual(p.grup[0].outlet.map(o => o.kode), [A1, A2]);
  assert.equal(p.grup[0].catatan_data, 'Kode outlet uji belum ada'); assert.equal(p.grup[1].catatan_data, '');
  assert.equal(p.data.G1.plan.length, 3);
  const s = get(c, { view: 'tt', code: 'kTS' });
  assert.deepEqual(s.grup.map(g => g.grup_id), ['G1']); assert.equal(s.boleh_bayar, false); assert.equal(s.link, undefined);
  assert.equal(get(c, { view: 'tt', code: 'kT' }).error, 'forbidden');
  assert.equal(get(c, { view: 'tt', code: 'salah' }).error, 'invalid_code');
});
test('simpanFakturTT: upload ulang bulan sama mengganti, outlet asing dibuang, DT lain ditolak untuk spv', () => {
  const c = setup();
  const r1 = post(c, { action: 'simpanFakturTT', code: 'kTS', dt: '15241000', bulan: '2026-08', faktur: [FK('2026-08-01', A1), FK('2026-08-02', A2), FK('2026-08-03', B1)] });
  assert.equal(r1.ok, true); assert.equal(r1.disimpan, 2); assert.equal(r1.dibuang, 1);
  post(c, { action: 'simpanFakturTT', code: 'kTS', dt: '15241000', bulan: '2026-09', faktur: [FK('2026-09-01', A1)] });
  const r2 = post(c, { action: 'simpanFakturTT', code: 'kTS', dt: '15241000', bulan: '2026-08', faktur: [FK('2026-08-05', A1, 5000, 300)] });
  assert.equal(r2.disimpan, 1);
  assert.equal(nRows(c, 'TT_FAKTUR'), 2);   // Agustus diganti, September tetap
  assert.equal(post(c, { action: 'simpanFakturTT', code: 'kTS', dt: '77700000', bulan: '2026-08', faktur: [] }).error, 'forbidden');
  assert.equal(post(c, { action: 'simpanFakturTT', code: 'kP', dt: '15241000', bulan: '2026-08', faktur: [FK('2026-09-01', A1)] }).error, 'bad_request');
  const v = get(c, { view: 'tt', code: 'kP' });
  assert.equal(v.data.G1.faktur.length, 2); assert.equal(v.data.G2.faktur.length, 0);
  assert.equal(v.data.G1.faktur.find(f => f.bulan === '2026-08').promosi_uang, '300');
});
test('simpanKlaimTT: batch sama mengganti, outlet grup lain ditolak, spv ke grup DT lain ditolak', () => {
  const c = setup();
  const base = { action: 'simpanKlaimTT', code: 'kTS', grup_id: 'G1', outlet_kode: A1, program: 'Best Deal', periode_awal: '2026-11-11', periode_akhir: '2026-12-05' };
  const r = post(c, Object.assign({}, base, { baris: [{ barcode: '8999999000001', nama_barang: 'SABUN', qty_promo: 10, nilai_promo: 1500, total_promo: 15000 }, { barcode: '8999999000002', qty_promo: 4, nilai_promo: 2300, total_promo: 6900, dicek: 'Y' }] }));
  assert.equal(r.ok, true); assert.equal(r.disimpan, 2);
  post(c, Object.assign({}, base, { baris: [{ barcode: '8999999000001', qty_promo: 10, nilai_promo: 1500, total_promo: 15000 }] }));
  assert.equal(nRows(c, 'TT_KLAIM'), 1);
  const k = get(c, { view: 'tt', code: 'kP' }).data.G1.klaim[0];
  assert.equal(k.bulan_pakai, '2026-11');
  assert.equal(post(c, Object.assign({}, base, { outlet_kode: B1, baris: [{ barcode: '1', total_promo: 1 }] })).error, 'bad_request');
  assert.equal(post(c, Object.assign({}, base, { grup_id: 'G2', outlet_kode: B1, baris: [{ barcode: '1', total_promo: 1 }] })).error, 'forbidden');
  assert.equal(post(c, Object.assign({}, base, { periode_akhir: '2026-11-01', baris: [{ barcode: '1', total_promo: 1 }] })).error, 'bad_request');
  assert.equal(post(c, Object.assign({}, base, { baris: [{ barcode: '<b>', total_promo: 1 }] })).error, 'bad_request');
});
test('simpanBayarTT: hanya pusat, bukti PDF ke Drive, ubah dan hapus', () => {
  const c = setup();
  const base = { action: 'simpanBayarTT', grup_id: 'G1', kode: '2.2b', kuartal: 1, brief: 'Sewa gondola Q1', mekanisme: 'Potong tagihan', nominal: 16350000, tgl_tanda_terima: '2026-06-01', status: 'diajukan', tgl_potong: '' };
  assert.equal(post(c, Object.assign({ code: 'kTS' }, base)).error, 'forbidden');
  const r = post(c, Object.assign({ code: 'kP', bukti: PDF }, base));
  assert.equal(r.ok, true); assert.ok(r.bukti_file_id);
  assert.equal(c.files.get(r.bukti_file_id).mime, 'application/pdf');
  const u = post(c, Object.assign({ code: 'kP', id: r.id }, base, { status: 'sudah dipotong', tgl_potong: '2026-06-15' }));
  assert.equal(u.ok, true); assert.equal(u.bukti_file_id, r.bukti_file_id);
  assert.equal(nRows(c, 'TT_BAYAR'), 1);
  assert.equal(get(c, { view: 'tt', code: 'kP' }).data.G1.bayar[0].status, 'sudah dipotong');
  const bk = get(c, { view: 'ttbukti', code: 'kTS', id: r.id });
  assert.match(bk.data, /^data:application\/pdf;base64,/);
  assert.equal(post(c, Object.assign({ code: 'kP' }, base, { kode: '9.9' })).error, 'bad_request');
  assert.equal(post(c, Object.assign({ code: 'kP' }, base, { nominal: -5 })).error, 'bad_request');
  assert.equal(post(c, Object.assign({ code: 'kP' }, base, { bukti: 'data:text/html;base64,PGI+' })).error, 'bad_request');
  assert.equal(post(c, Object.assign({ code: 'kP' }, base, { kode: 'ADD', brief: 'Raffle di luar plan' })).ok, true);
  const h = post(c, { action: 'simpanBayarTT', code: 'kP', grup_id: 'G1', id: r.id, hapus: true });
  assert.equal(h.ok, true); assert.equal(nRows(c, 'TT_BAYAR'), 1); assert.ok(c.log.trashed.includes(r.bukti_file_id));
});
test('linkTT dan tttoko: hanya pusat, tanpa catatan internal dan bukti, dicabut = tidak berlaku', () => {
  const c = setup();
  post(c, { action: 'simpanBayarTT', code: 'kP', grup_id: 'G1', kode: '2.2b', kuartal: 1, brief: 'Sewa', nominal: 10, status: 'diajukan', bukti: PDF });
  assert.equal(post(c, { action: 'linkTT', code: 'kTS', grup_id: 'G1' }).error, 'forbidden');
  const l = post(c, { action: 'linkTT', code: 'kP', grup_id: 'G1' });
  assert.match(l.token, /^[a-f0-9]{64}$/);
  const t = get(c, { view: 'tttoko', t: l.token });
  assert.equal(t.mode, 'tttoko'); assert.equal(t.grup.nama, 'Grup Uji A');
  const s = JSON.stringify(t);
  assert.ok(!s.includes('catatan_internal') && !s.includes('rahasia internal') && !s.includes('bukti_file_id') && !s.includes('Kode outlet uji'));
  assert.deepEqual(t.data.plan.map(p => p.kode), ['2.1a', '2.2b']);
  assert.deepEqual(t.grup.outlet, [{ kode: A1, nama: 'TOKO A1' }, { kode: A2, nama: 'TOKO A2' }]);
  post(c, { action: 'simpanFakturTT', code: 'kP', dt: '15241000', bulan: '2026-08', faktur: [FK('2026-08-01', A1)] });
  const f = get(c, { view: 'tttoko', t: l.token }).data.faktur[0];
  assert.deepEqual(Object.keys(f).sort(), ['billing_type', 'bulan', 'discount', 'gross', 'nilai_faktur', 'no_faktur', 'no_faktur_pajak', 'outlet_kode', 'ppn', 'promosi_barang', 'promosi_uang', 'tgl']);
  assert.equal(get(c, { view: 'tt', code: 'kP' }).link.G1, l.token);
  const l2 = post(c, { action: 'linkTT', code: 'kP', grup_id: 'G1' });
  assert.equal(get(c, { view: 'tttoko', t: l.token }).error, 'not_found');   // token lama mati saat dibuat baru
  post(c, { action: 'linkTT', code: 'kP', grup_id: 'G1', cabut: true });
  assert.equal(get(c, { view: 'tttoko', t: l2.token }).error, 'not_found');
  assert.equal(get(c, { view: 'tttoko', t: 'zz' }).message, 'Link tidak berlaku.');
});
