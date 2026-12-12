// Server foto toko: akun, daftar toko SBA, satu foto terbaru per toko+jenis, penilaian hanya spv/pusat. Data sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = fs.readFileSync(new URL('../foto-server/Code.gs', import.meta.url), 'utf8');
const JPEG = 'data:image/jpeg;base64,' + Buffer.alloc(2000, 7).toString('base64');
const STORES = [
  { id: 'T1', name: 'TOKO SATU', area: 'Timika', scopeChannel: 'LMT SPM', distributor: '15241000-PT ADITAMA JAYA' },
  { id: 'T2', name: 'TOKO DUA', area: 'Timika', scopeChannel: 'LOCAL MINIS', distributor: 'PT ADITAMA JAYA' },
  { id: 'S1', name: 'TOKO SORONG', area: 'Sorong', scopeChannel: 'HABA DT', distributor: '77700000-PT SWIKIE' },
  { id: 'X1', name: 'TOKO LAIN', area: 'Biak', scopeChannel: 'LMT SPM', distributor: '99999999-PT LAIN' },
];
const REG = [['kode_akses', 'peran', 'dt_kode', 'nama_dt', 'sheet_id', 'aktif', 'jabatan', 'kode_dsr'],
  ['kP', 'pusat', '', '', '', true, ''], ['kT', 'dt', '15241000', 'ADITAMA', 'sA', true, ''], ['kTS', 'spv', '15241000', 'ADITAMA', 'sA', true, 'Supervisor'],
  ['kS', 'dt', '77700000', 'SWIKIE', 'sB', true, ''], ['kSS', 'dt', '77700000', 'SWIKIE', 'sB', true, 'Supervisor'],
  ['kSal', 'sales', '15241000', 'ADITAMA', 'sA', true, '', '021'], ['kSal2', 'sales', '15241000', 'ADITAMA', 'sA', true, '', '22'], ['kSalX', 'sales', '15241000', 'ADITAMA', 'sA', true, '', '']];

function setup({ storeCode = 200, now = '2026-12-02T09:00:00' } = {}) {
  const tabs = { DAFTAR_DT: REG.map(r => [...r]) };
  const sheet = name => ({
    getDataRange: () => ({ getValues: () => tabs[name].map(r => [...r]) }),
    appendRow: r => { tabs[name].push([...r]); },
    getMaxRows: () => 1000, getMaxColumns: () => 26,
    getRange: (r, c, nr, nc) => ({ setNumberFormat() {}, setValues: v => { v.forEach((row, i) => { tabs[name][r - 1 + i] = tabs[name][r - 1 + i] || []; row.forEach((x, j) => { tabs[name][r - 1 + i][c - 1 + j] = x; }); }); } }),
  });
  const files = new Map(); let seq = 0; const log = { trashed: [] };
  const cache = new Map(), props = new Map([['PUSAT_ID', 'p1']]);
  const folder = { getId: () => 'FOLDER', getName: () => 'F', createFile: b => { const id = 'F' + (++seq); files.set(id, b.bytes); return { getId: () => id }; } };
  const ctx = {
    console, Logger: { log() {} }, log, files, tabs,
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => { cache.set(k, v); } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => { props.set(k, v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { sleep() {}, formatDate: () => now, base64Encode: b => Buffer.from(b).toString('base64'), base64Decode: s => [...Buffer.from(s, 'base64')], newBlob: (bytes, t, n) => ({ bytes, n }) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => storeCode, getContentText: () => JSON.stringify(STORES) }) },
    ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: n => tabs[n] ? sheet(n) : null, insertSheet: n => { tabs[n] = []; return sheet(n); } }) },
    DriveApp: {
      createFolder: () => folder, getFolderById: () => folder,
      getFileById: id => ({ setTrashed: () => { log.trashed.push(id); files.delete(id); }, getBlob: () => ({ getBytes: () => files.get(id) }) }),
    },
  };
  vm.createContext(ctx); vm.runInContext(SRC, ctx);
  return ctx;
}
const J = o => JSON.parse(o.getContent());
const get = (c, p) => J(c.doGet({ parameter: p }));
const post = (c, b) => J(c.doPost({ postData: { contents: JSON.stringify(b) } }));
const up = (c, o = {}) => post(c, Object.assign({ action: 'unggahFoto', code: 'kT', toko: 'T1', jenis: 'pajangan', salesman: 'Ani', foto: JPEG }, o));
const fotoT = c => get(c, { view: 'foto', code: 'kT' }).foto['T1|pajangan'];

test('toko hanya dari daftar SBA yang cocok dengan DT akun', () => {
  const c = setup();
  assert.deepEqual(get(c, { view: 'foto', code: 'kT' }).toko.map(t => t.id), ['T1', 'T2']);
  assert.deepEqual(get(c, { view: 'foto', code: 'kS' }).toko.map(t => t.id), ['S1']);
});
test('kode salah dan DT lain ditolak', () => {
  const c = setup();
  assert.equal(get(c, { view: 'foto', code: 'nope' }).error, 'invalid_code');
  assert.equal(get(c, { view: 'foto', code: 'kSal' }).error, 'invalid_code', 'akun salesman tidak membuka Foto Toko');
  assert.equal(get(c, { view: 'foto', code: 'kT', dt: '77700000' }).error, 'forbidden');
  assert.equal(up(c, { toko: 'S1' }).error, 'bad_toko');
  assert.equal(up(c, { toko: 'X1' }).error, 'bad_toko');
});
test('unggah menyimpan satu foto; foto baru menggantikan dan membuang yang lama', () => {
  const c = setup();
  assert.equal(up(c).ok, true);
  assert.equal(c.files.size, 1);
  assert.equal(up(c, { salesman: 'Budi' }).ok, true);
  assert.equal(c.files.size, 1);
  assert.equal(c.log.trashed.length, 1);
  const f = fotoT(c);
  assert.deepEqual([f.salesman, f.status], ['Budi', 'menunggu']);
  assert.equal(c.tabs.FOTO_TOKO.length, 2);   // header + satu baris
  up(c, { jenis: 'banded' });
  assert.equal(c.files.size, 2);
});
test('validasi: bukan jpeg, kosong, terlalu besar, tanpa nama, jenis salah', () => {
  const c = setup();
  assert.match(up(c, { foto: 'data:image/png;base64,AAAA' }).message, /JPEG/);
  assert.match(up(c, { foto: 'data:image/jpeg;base64,AAAA' }).message, /kosong/);
  assert.match(up(c, { foto: 'data:image/jpeg;base64,' + Buffer.alloc(900 * 1024, 1).toString('base64') }).message, /besar/);
  assert.match(up(c, { salesman: '  ' }).message, /nama/i);
  assert.match(up(c, { jenis: 'x' }).message, /jenis/);
  assert.equal(c.files.size, 0);
});
test('hanya spv dan pusat yang boleh menilai; alasan wajib untuk ulang', () => {
  const c = setup(); up(c);
  const id = fotoT(c).file_id;
  const nilai = (code, o) => post(c, Object.assign({ action: 'nilaiFoto', code, toko: 'T1', jenis: 'pajangan', file_id: id, hasil: 'lolos' }, o));
  assert.equal(nilai('kT', {}).error, 'forbidden');
  assert.equal(get(c, { view: 'foto', code: 'kT' }).boleh_nilai, false);
  assert.equal(get(c, { view: 'foto', code: 'kTS' }).boleh_nilai, true);
  assert.match(nilai('kTS', { hasil: 'ulang' }).message, /alasan/);
  assert.equal(nilai('kTS', { hasil: 'ulang', alasan: 'Gelap, ulangi' }).status, 'ulang');
  assert.deepEqual([fotoT(c).status, fotoT(c).alasan], ['ulang', 'Gelap, ulangi']);
  assert.equal(nilai('kP', { dt: '15241000' }).status, 'lolos');
  assert.equal(fotoT(c).alasan, '');
  assert.equal(nilai('kSS', {}).error, 'not_found');   // spv Sorong tidak menilai foto Timika
});
test('foto diganti salesman: penilaian foto lama ditolak, foto baru kembali menunggu', () => {
  const c = setup(); up(c);
  const lama = fotoT(c).file_id, nilai = () => post(c, { action: 'nilaiFoto', code: 'kTS', toko: 'T1', jenis: 'pajangan', file_id: lama, hasil: 'lolos' });
  assert.equal(nilai().ok, true);
  up(c);
  assert.equal(nilai().error, 'changed');
  assert.equal(fotoT(c).status, 'menunggu');
});
test('gambar hanya untuk DT sendiri; balasan tanpa kode akses', () => {
  const c = setup(); up(c);
  assert.match(get(c, { view: 'fotoimg', code: 'kTS', toko: 'T1', jenis: 'pajangan' }).data, /^data:image\/jpeg;base64,/);
  assert.equal(get(c, { view: 'fotoimg', code: 'kSS', toko: 'T1', jenis: 'pajangan' }).error, 'not_found');
  assert.equal(get(c, { view: 'fotoimg', code: 'kT', toko: 'T1', jenis: 'x' }).error, 'bad_request');
  const raw = JSON.stringify(get(c, { view: 'foto', code: 'kTS' }));
  for (const rahasia of ['"kTS"', '"kP"', '"sA"', '"p1"']) assert.ok(!raw.includes(rahasia), rahasia);
});
test('rekap minggu ini: foto minggu lalu dihitung belum', () => {
  const c = setup(); up(c); up(c, { toko: 'T2' });
  c.tabs.FOTO_TOKO[2][4] = '2026-11-25T10:00:00';   // T2 minggu lalu
  const r = get(c, { view: 'foto', code: 'kT' });
  assert.equal(r.senin, '2026-11-30');
  assert.deepEqual(r.rekap.pajangan, { toko: 2, ada: 1, menunggu: 1, lolos: 0, ulang: 0, belum: 1 });
  assert.equal(r.rekap.banded.belum, 2);
});
test('daftar toko SBA tidak terbaca: error jelas, bukan daftar kosong', () => {
  const c = setup({ storeCode: 500 });
  assert.equal(get(c, { view: 'foto', code: 'kT' }).error, 'server_error');
});
test('tokoUntukDt_: kode DT dicocokkan utuh, kata nama pendek diabaikan', () => {
  const c = setup(), f = (stores, dt) => c.tokoUntukDt_(stores, dt).map(t => t.id);
  const st = [{ id: 'a', distributor: '1524100-PT X' }, { id: 'b', distributor: '15241000-PT Y' }, { id: 'c', distributor: 'PT ABC DEF' }];
  assert.deepEqual(f(st, { dt_kode: '15241000', nama_dt: 'DT ABC' }), ['b']);
  assert.deepEqual(f(st, { dt_kode: '', nama_dt: '' }), []);
});

// ---- foto pajangan sebelum dan sesudah (akun salesman) ----
const upP = (c, o = {}) => post(c, Object.assign({ action: 'unggahPajangan', code: 'kSal', tanggal: '2026-12-02', toko: 'A1', tipe: 'sebelum', foto: JPEG }, o));
const muatP = (c, code = 'kSal') => post(c, { action: 'muatPajangan', code });

test('pajangan: salesman unggah sebelum dan sesudah, lalu memuat daftar tanpa isi foto', () => {
  const c = setup();
  assert.equal(upP(c).ok, true);
  assert.equal(upP(c, { tipe: 'sesudah' }).ok, true);
  assert.equal(c.files.size, 2);
  const r = muatP(c);
  assert.deepEqual(r.rows.map(x => [x.tanggal, x.toko, x.tipe]).sort(), [['2026-12-02', 'A1', 'sebelum'], ['2026-12-02', 'A1', 'sesudah']]);
  assert.ok(!JSON.stringify(r).includes('base64'));
  assert.equal(muatP(c, 'kSal2').rows.length, 0, 'DSR lain tidak melihat');
});
test('pajangan: foto ulang menggantikan dan membuang foto lama', () => {
  const c = setup();
  upP(c); upP(c);
  assert.equal(c.files.size, 1); assert.equal(c.log.trashed.length, 1);
  assert.equal(muatP(c).rows.length, 1);
});
test('pajangan: bukan salesman, kode salah, salesman tanpa kode_dsr ditolak', () => {
  const c = setup();
  assert.equal(upP(c, { code: 'kT' }).error, 'forbidden');
  assert.equal(upP(c, { code: 'kP' }).error, 'forbidden');
  assert.equal(upP(c, { code: 'kSalX' }).error, 'forbidden');
  assert.equal(upP(c, { code: 'nope' }).error, 'invalid_code');
  assert.equal(muatP(c, 'kT').error, 'forbidden');
});
test('pajangan: validasi tipe, toko, tanggal, foto', () => {
  const c = setup();
  assert.equal(upP(c, { tipe: 'tengah' }).error, 'bad_request');
  assert.equal(upP(c, { toko: '' }).error, 'bad_request');
  assert.equal(upP(c, { toko: 'a b' }).error, 'bad_request');
  assert.equal(upP(c, { tanggal: '2026-12-10' }).error, 'bad_request');
  assert.equal(upP(c, { tanggal: '2026-11-01' }).error, 'bad_request');
  assert.equal(upP(c, { foto: 'data:text/plain;base64,AAAA' }).error, 'bad_request');
  assert.equal(c.files.size, 0);
});
