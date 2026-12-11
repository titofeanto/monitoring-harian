// Server checklist SSTD (foto-server/SSTD.gs): penilaian per panel, tugas lewat token, rekap per kategori. Konfigurasi dan angka sintetis, dihitung tangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = ['Code.gs', 'P6.gs', 'SSTD.gs'].map(f => fs.readFileSync(new URL('../foto-server/' + f, import.meta.url), 'utf8')).join('\n');
const JPEG = 'data:image/jpeg;base64,' + Buffer.alloc(2000, 7).toString('base64');
const STORES = [
  { id: '940000000000000001', name: 'SUPER SATU', area: 'Timika', scopeChannel: 'LMT SPM', distributor: '15241000-PT ADITAMA JAYA' },
  { id: '940000000000000002', name: 'MINI DUA', area: 'Timika', scopeChannel: 'LOCAL MINIS', distributor: 'PT ADITAMA JAYA' },
  { id: '940000000000000003', name: 'SUPER SORONG', area: 'Sorong', scopeChannel: 'LMT SPM', distributor: '77700000-PT SWIKIE' },
];
const T1 = STORES[0].id;
const REG = [['kode_akses', 'peran', 'dt_kode', 'nama_dt', 'sheet_id', 'aktif', 'jabatan'],
  ['kP', 'pusat', '', '', '', true, ''], ['kT', 'dt', '15241000', 'ADITAMA', 'sA', true, ''], ['kTS', 'spv', '15241000', 'ADITAMA', 'sA', true, 'Supervisor'],
  ['kS', 'dt', '77700000', 'SWIKIE', 'sB', true, ''], ['kSS', 'spv', '77700000', 'SWIKIE', 'sB', true, 'Supervisor']];
// Panel sintetis: satu bagian (ps) dan dua bagian (pd: a dan b). Target dan teks ketentuan bukan angka nyata.
const CFG = [['panel', 'panel_label', 'sub', 'sub_label', 'target_sos', 'cek', 'contoh'],
  ['ps', 'Panel Satu', 'ps', 'Panel Satu', 40, JSON.stringify(['Ketentuan A', 'Ketentuan B']), '20 facing: minimal 5 besar'],
  ['pd', 'Panel Dua', 'a', 'Bagian A', 30, JSON.stringify(['A satu', 'A dua']), ''], ['pd', 'Panel Dua', 'b', 'Bagian B', 50, JSON.stringify(['B satu']), '']];
// Kategori sintetis (bukan angka trading term nyata)
const KAT = [['kategori', 'label', 'aktif', 'target_sos'], ['teh', 'Teh', false, 30], ['sabun', 'Sabun', true, 33], ['odol', 'Odol', true, 50], ['kosong', 'Tanpa Target', true, '']];

function setup() {
  const tabs = { DAFTAR_DT: REG.map(r => [...r]), KONFIG_6P: KAT.map(r => [...r]), KONFIG_SSTD: CFG.map(r => [...r]) };
  const sheet = name => ({
    getDataRange: () => ({ getValues: () => tabs[name].map(r => [...r]) }),
    getMaxRows: () => 1000, getMaxColumns: () => 26,
    appendRow: r => { tabs[name].push([...r]); },
    getRange: (r, c) => ({ setNumberFormat() {}, setValues: v => { v.forEach((row, i) => { tabs[name][r - 1 + i] = tabs[name][r - 1 + i] || []; row.forEach((x, j) => { tabs[name][r - 1 + i][c - 1 + j] = x; }); }); } }),
  });
  const files = new Map(); let seq = 0, uu = 0; const log = { trashed: [], triggers: [] };
  const cache = new Map(), props = new Map([['PUSAT_ID', 'p1']]), clock = { now: '2026-12-02T09:00:00' };
  const folder = { getId: () => 'FOLDER', getName: () => 'F', createFolder: () => folder, createFile: b => { const id = 'F' + (++seq); files.set(id, b.bytes); return { getId: () => id }; } };
  const ctx = {
    console, Logger: { log() {} }, log, files, tabs, clock,
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => { cache.set(k, v); } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => { props.set(k, v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { sleep() {}, formatDate: () => clock.now, getUuid: () => ('0000000' + (++uu)).slice(-8) + '-aaaa-4bbb-8ccc-dddddddddddd', base64Encode: b => Buffer.from(b).toString('base64'), base64Decode: s => [...Buffer.from(s, 'base64')], newBlob: (bytes, t, n) => ({ bytes, n }) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(STORES) }) },
    ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: n => tabs[n] ? sheet(n) : null, insertSheet: n => { tabs[n] = []; return sheet(n); } }) },
    DriveApp: { createFolder: () => folder, getFolderById: () => folder, getFileById: id => ({ setTrashed: () => { log.trashed.push(id); files.delete(id); }, getBlob: () => ({ getBytes: () => files.get(id) }) }) },
    ScriptApp: { getProjectTriggers: () => log.triggers, newTrigger: h => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => log.triggers.push({ getHandlerFunction: () => h }) }) }) }) }) },
  };
  vm.createContext(ctx); vm.runInContext(SRC, ctx);
  return ctx;
}
const J = o => JSON.parse(o.getContent());
const get = (c, p) => J(c.doGet({ parameter: p }));
const post = (c, b) => J(c.doPost({ postData: { contents: JSON.stringify(b) } }));
const PS = [{ sub: 'ps', facing_ul: 12, facing_total: 40, cek: [false, true] }];   // SOS 30 % < 40: SOS gagal, SSTD lolos
const PD = [{ sub: 'a', facing_ul: 15, facing_total: 40, cek: [true, false] }, { sub: 'b', facing_ul: 22, facing_total: 40, cek: [false] }];   // a: 37,5 % >= 30 sesuai; b: 55 % >= 50 tapi cek gagal
const nilai = (c, o = {}) => post(c, Object.assign({ action: 'simpanSstd', code: 'kTS', toko: T1, panel: 'ps', items: PS, foto: JPEG }, o));
const tugas = (c, o = {}) => post(c, Object.assign({ action: 'buatTugasSstd', code: 'kTS', toko: T1, panel: 'ps', penerima_jenis: 'sba', penerima_nama: 'Rina', arahan: 'Tambah facing' }, o));

test('view sstd: panel dari KONFIG_SSTD, toko LMT SPM milik DT, hak nilai', () => {
  const c = setup(), v = get(c, { view: 'sstd', code: 'kTS' });
  assert.equal(v.mode, 'sstd'); assert.equal(v.boleh_nilai, true); assert.equal(v.aturan_lolos, 6);
  assert.deepEqual(v.panel.map(p => [p.k, p.subs.map(s => s.k)]), [['ps', ['ps']], ['pd', ['a', 'b']]]);
  assert.deepEqual(v.panel[0].subs[0], { k: 'ps', label: 'Panel Satu', target: 40, cek: ['Ketentuan A', 'Ketentuan B'], contoh: '20 facing: minimal 5 besar' });
  assert.deepEqual(v.toko.map(t => t.id), [T1]);
  assert.equal(get(c, { view: 'sstd', code: 'kT' }).boleh_nilai, false);
  assert.equal(get(c, { view: 'sstd', code: 'kP', dt: '77700000' }).toko[0].id, STORES[2].id);
});

test('hitungSstd_: bagian sesuai bila SOS >= target dan minimal 1 ketentuan Ya; panel sesuai bila semua bagian sesuai', () => {
  const c = setup(), p = c.panelSstd_(), h = x => JSON.parse(JSON.stringify(x));
  const a = h(c.hitungSstd_(p[0], PS));
  assert.deepEqual([a.sesuai, a.sos_ok, a.sstd_ok, a.subs[0].sos], [false, false, true, 30]);
  assert.equal(h(c.hitungSstd_(p[0], [{ sub: 'ps', facing_ul: 16, facing_total: 40, cek: [false, true] }])).sesuai, true, '40 % = target lolos');
  assert.equal(h(c.hitungSstd_(p[0], [{ sub: 'ps', facing_ul: 16, facing_total: 40, cek: [false, false] }])).sesuai, false, 'tanpa satu pun ketentuan Ya');
  const d = h(c.hitungSstd_(p[1], PD));
  assert.deepEqual([d.sesuai, d.sos_ok, d.sstd_ok, d.subs.map(s => s.sesuai)], [false, true, false, [true, false]]);
  assert.equal(h(c.hitungSstd_(p[1], PD.slice(0, 1))).error, 'Isi semua bagian panel ini.');
  assert.match(h(c.hitungSstd_(p[0], [{ sub: 'ps', facing_ul: 0, facing_total: 0, cek: [true, true] }])).error, /facing tidak sah/);
  assert.match(h(c.hitungSstd_(p[0], [{ sub: 'ps', facing_ul: 5, facing_total: 40, cek: [true] }])).error, /semua ketentuan SSTD/);
});

test('simpan: hasil per bagian, ulang hari sama menimpa, hari baru baris baru, foto wajib', () => {
  const c = setup(), r = nilai(c);
  assert.deepEqual([r.ok, r.sesuai, r.sos_ok, r.sstd_ok], [true, false, false, true]);
  assert.ok(r.file_id);
  const r2 = nilai(c, { items: [{ sub: 'ps', facing_ul: 20, facing_total: 40, cek: [true, true] }], foto: '' });
  assert.equal(r2.sesuai, true, 'ubah hari yang sama memakai foto yang sudah ada');
  const v = get(c, { view: 'sstd', code: 'kTS' });
  assert.equal(v.penilaian.length, 1); assert.equal(v.penilaian[0].sesuai, true); assert.equal(v.penilaian[0].detail[0].sos, 50);
  c.clock.now = '2026-12-03T08:00:00';
  assert.match(nilai(c, { foto: '' }).message, /Foto rak wajib/);
  assert.equal(nilai(c).ok, true);
  assert.equal(c.tabs.PENILAIAN_SSTD.length, 3, 'header + dua hari');
});

test('validasi dan hak akses', () => {
  const c = setup();
  assert.equal(nilai(c, { code: 'kT' }).error, 'forbidden', 'akun salesman');
  assert.equal(nilai(c, { code: 'kSS' }).error, 'bad_toko', 'spv DT lain');
  assert.equal(nilai(c, { panel: 'nyasar' }).error, 'bad_request');
  assert.equal(nilai(c, { toko: STORES[1].id }).error, 'bad_toko', 'bukan LMT SPM');
  assert.equal(nilai(c, { kendala: 'aneh' }).error, 'bad_request');
  assert.equal(nilai(c, { items: 'x' }).error, 'bad_request');
  assert.equal(nilai(c, { code: 'kP', dt: '15241000' }).ok, true, 'pusat boleh');
  assert.equal(get(c, { view: 'sstd', code: 'kT' }).penilaian.length, 1, 'akun salesman melihat hasil, tidak mengubah');
});

test('target kosong di KONFIG_SSTD ditolak dengan pesan', () => {
  const c = setup(); c.tabs.KONFIG_SSTD[1][4] = '';
  assert.match(nilai(c).message, /Target SOS Panel Satu belum diisi/);
});

test('tugas SSTD: hanya untuk panel yang belum sesuai, isi tugas memuat SOS dan ketentuan', () => {
  const c = setup();
  assert.equal(tugas(c).error, 'bad_request', 'belum dinilai');
  nilai(c, { panel: 'pd', items: PD });
  assert.equal(tugas(c, { panel: 'pd', code: 'kT' }).error, 'forbidden');
  assert.equal(tugas(c, { panel: 'pd', penerima_jenis: 'bos' }).error, 'bad_request');
  nilai(c, { panel: 'ps', items: [{ sub: 'ps', facing_ul: 20, facing_total: 40, cek: [true, true] }] });
  assert.match(tugas(c).message, /sudah sesuai/);
  nilai(c);
  const t = tugas(c), v = get(c, { view: 'tugas', t: t.token });
  assert.equal(t.ok, true); assert.match(t.token, /^[a-f0-9]{64}$/);
  assert.equal(c.tabs.TUGAS_6P[1][3], 'sstd_ps'); assert.equal(c.tabs.TUGAS_6P[1][4], 'ps.sos');
  assert.deepEqual([v.toko, v.kategori, v.status, v.penerima_nama], ['SUPER SATU', 'SSTD · Panel Satu', 'baru', 'Rina']);
  assert.deepEqual(v.sstd.items.map(x => x.judul), ['Panel Satu: SOS']);
  assert.match(v.sstd.items[0].detail, /Sekarang 12 dari 40 facing \(SOS 30 %\), target 40 %/);
  const d = tugas(c, { panel: 'pd' }), vd = get(c, { view: 'tugas', t: d.token });
  assert.deepEqual(vd.sstd.items.map(x => x.judul), ['Bagian B: ketentuan SSTD']);
  assert.match(vd.sstd.items[0].detail, /Penuhi minimal satu: B satu\./);
  assert.equal(get(c, { view: 'sstd', code: 'kTS' }).tugas.length, 2, 'tugas ps dan pd tampil di daftar SSTD');
  assert.equal(get(c, { view: 'p6', code: 'kTS' }).tugas.length, 0, 'tugas SSTD tidak ikut daftar tugas 6P (tampil di bagian SSTD)');
});

test('foto tugas SSTD: before, after, dan foto Supervisor lewat token; foto SSTD hanya untuk DT sendiri', () => {
  const c = setup(), r = nilai(c), t = tugas(c);
  assert.equal(post(c, { action: 'unggahTugas', t: t.token, jenis: 'after', foto: JPEG }).error, 'bad_request');
  assert.equal(post(c, { action: 'unggahTugas', t: t.token, jenis: 'before', foto: JPEG }).ok, true);
  assert.equal(post(c, { action: 'unggahTugas', t: t.token, jenis: 'after', foto: JPEG }).status, 'selesai');
  assert.match(get(c, { view: 'tugasimg', t: t.token, jenis: 'spv' }).data, /^data:image\/jpeg;base64,/);
  assert.match(get(c, { view: 'p6img', code: 'kTS', file: r.file_id }).data, /^data:image\/jpeg/);
  assert.equal(get(c, { view: 'p6img', code: 'kSS', file: r.file_id }).error, 'not_found');
});

test('rekap: penilaian terbaru per toko dan panel bulan ini; lolos bila >= 6 panel sesuai', () => {
  const c = setup(), p = [];
  for (let i = 0; i < 7; i++) p.push({ k: 'p' + i, label: 'P' + i, subs: [] });
  const baris = (toko, panel, sesuai, tgl, pada) => ({ dt_kode: 'D', toko_id: toko, panel, sesuai: String(sesuai), tanggal: tgl, pada: pada });
  const rows = [];
  p.slice(0, 6).forEach(x => rows.push(baris('T1', x.k, true, '2026-12-01', 'a')));
  rows.push(baris('T1', 'p6', false, '2026-12-02', 'a'));                 // belum sesuai
  rows.push(baris('T2', 'p0', true, '2026-12-01', 'a'), baris('T2', 'p0', false, '2026-12-05', 'a'));   // yang terbaru menang
  rows.push(baris('T1', 'p0', false, '2026-11-30', 'a'));                // bulan lain diabaikan
  const r = JSON.parse(JSON.stringify(c.rekapSstd_(p, [{ id: 'T1', nama: 'Satu' }, { id: 'T2', nama: 'Dua' }], rows, 'D', '2026-12')));
  assert.deepEqual(r.panel.map(x => [x.k, x.dinilai, x.sesuai]).slice(0, 2), [['p0', 2, 1], ['p1', 1, 1]]);
  assert.deepEqual(r.toko.map(x => [x.id, x.dinilai, x.sesuai, x.lolos]), [['T1', 7, 6, true], ['T2', 1, 0, false]]);
  assert.equal(r.lolos, 1);
  assert.deepEqual(r.toko[0].status.p6, { sesuai: false, tanggal: '2026-12-02' }); assert.deepEqual(r.toko[1].status, { p0: { sesuai: false, tanggal: '2026-12-05' } });
});

test('foto SSTD lebih dari 90 hari dibuang oleh bersihkan6p, baris tetap', () => {
  const c = setup(); nilai(c);
  c.clock.now = '2027-03-10T09:00:00'; c.bersihkan6p();
  assert.equal(c.log.trashed.length, 1); assert.equal(c.tabs.PENILAIAN_SSTD[1][10], '');
});
