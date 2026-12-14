// Foto-server TAKTIS.gs: validasi brief, tulis hanya pusat, ganti dan hapus brief beserta kodenya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = ['Code.gs', 'TAKTIS.gs'].map(f => fs.readFileSync(new URL('../foto-server/' + f, import.meta.url), 'utf8')).join('\n');
const REG = [['kode_akses', 'peran', 'dt_kode', 'nama_dt', 'sheet_id', 'aktif', 'jabatan'], ['kP', 'pusat', '', 'Pemilik', '', true, ''], ['kT', 'dt', '15241000', 'ADITAMA', 'sA', true, ''], ['kS', 'sales', '15241000', 'ADITAMA', 'sA', true, '']];
function setup() {
  const tabs = { DAFTAR_DT: REG.map(r => [...r]) };
  const sheet = name => ({
    getDataRange: () => ({ getValues: () => tabs[name].map(r => [...r]) }), getMaxRows: () => 1000, getMaxColumns: () => 26, clearContents: () => { tabs[name] = []; },
    getRange: (r, c, nr) => ({ setNumberFormat() {}, setValues: v => { tabs[name] = tabs[name] || []; v.forEach((row, i) => { tabs[name][r - 1 + i] = row.slice(); }); } }),
  });
  const ctx = { console, Logger: { log() {} }, tabs,
    CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'p1', setProperty() {} }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { sleep() {}, formatDate: () => '2026-12-14 09:00' },
    ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: n => tabs[n] ? sheet(n) : null, insertSheet: n => { tabs[n] = []; return sheet(n); } }) } };
  vm.createContext(ctx); vm.runInContext(SRC, ctx)
  return ctx;
}
const J = o => JSON.parse(o.getContent()), P = x => JSON.parse(JSON.stringify(x));
const post = (c, b) => J(c.doPost({ postData: { contents: JSON.stringify(b) } }));
const B = o => Object.assign({ action: 'simpanTaktis', code: 'kP', nama: 'Hairmask Challenge', mulai: '2026-11-01', selesai: '2026-12-31', target_pct: 90, catatan: 'DAM/AAM', kode: ['65690473', ' 8991 ', '65690473'] }, o);

test('taktisCek_: nama, tanggal sah, target 1-100, kode bersih dan tidak ganda', () => {
  const c = setup(), h = x => JSON.parse(JSON.stringify(x));
  assert.deepEqual(h(c.taktisCek_(B())), { brief: { nama: 'Hairmask Challenge', mulai: '2026-11-01', selesai: '2026-12-31', target_pct: 90, catatan: 'DAM/AAM' }, kode: ['65690473', '8991'] });
  for (const [o, re] of [[{ nama: '  ' }, /Nama brief/], [{ mulai: '2026-13-01' }, /tanggal yang sah/], [{ mulai: '2027-01-01' }, /tidak boleh setelah/], [{ target_pct: 0 }, /1 sampai 100/], [{ target_pct: 'x' }, /1 sampai 100/],
    [{ kode: [] }, /minimal satu/], [{ kode: ['<b>'] }, /tidak valid/], [{ kode: 'abc' }, /tidak valid/], [{ kode: Array.from({ length: 301 }, (_, i) => 'K' + (100000 + i)) }, /Maksimal 300/]])
    assert.match(c.taktisCek_(B(o)).message, re, JSON.stringify(o).slice(0, 40));
});

test('simpanTaktis: hanya pusat; baru lalu ubah mengganti kode; hapus membuang brief dan kodenya', () => {
  const c = setup();
  assert.equal(post(c, B({ code: 'kT' })).error, 'forbidden'); assert.equal(post(c, B({ code: 'kS' })).error, 'invalid_code'); assert.equal(post(c, B({ code: 'x' })).error, 'invalid_code');
  const a = post(c, B()); assert.equal(a.ok, true); assert.equal(a.kode, 2);
  assert.deepEqual(P(c.tabs.BRIEF_TAKTIS[1].slice(0, 7)), [a.id, 'Hairmask Challenge', '2026-11-01', '2026-12-31', '90', 'DAM/AAM', 'Pemilik']);
  assert.deepEqual(P(c.tabs.BRIEF_TAKTIS_SKU.slice(1)), [[a.id, '65690473', ''], [a.id, '8991', '']]);
  const b = post(c, B({ nama: 'Lain', kode: ['111'] })); assert.equal(c.tabs.BRIEF_TAKTIS.length, 3);
  const u = post(c, B({ id: a.id, nama: 'Hairmask Challenge v2', kode: ['70000001', '70000002', '70000003'] }));
  assert.equal(u.id, a.id); assert.equal(c.tabs.BRIEF_TAKTIS.length, 3, 'ubah tidak menambah baris');
  assert.deepEqual(P(c.tabs.BRIEF_TAKTIS_SKU.slice(1).filter(r => r[0] === a.id).map(r => r[1])), ['70000001', '70000002', '70000003']);
  assert.equal(c.tabs.BRIEF_TAKTIS_SKU.slice(1).filter(r => r[0] === b.id).length, 1, 'brief lain utuh');
  assert.equal(post(c, B({ id: 'NADA' })).error, 'not_found');
  assert.equal(post(c, { action: 'hapusTaktis', code: 'kT', id: a.id }).error, 'forbidden');
  assert.equal(post(c, { action: 'hapusTaktis', code: 'kP', id: a.id }).ok, true);
  assert.deepEqual(P(c.tabs.BRIEF_TAKTIS.slice(1).map(r => r[0])), [b.id]); assert.deepEqual(P(c.tabs.BRIEF_TAKTIS_SKU.slice(1).map(r => r[0])), [b.id]);
  assert.equal(post(c, { action: 'hapusTaktis', code: 'kP', id: a.id }).error, 'not_found');
});
