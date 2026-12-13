// Server 6P (foto-server/P6.gs): penilaian, tugas lewat token, laporan, rekap pusat. Data sintetis, angka dihitung tangan.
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
  ['kS', 'dt', '77700000', 'SWIKIE', 'sB', true, ''], ['kSALES', 'sales', '15241000', 'ADITAMA', 'sA', true, ''], ['kSS', 'spv', '77700000', 'SWIKIE', 'sB', true, 'Supervisor']];
// Kategori sintetis (bukan angka trading term nyata)
const KAT = [['kategori', 'label', 'aktif', 'target_sos'], ['teh', 'Teh', false, 30], ['sabun', 'Sabun', true, 33], ['odol', 'Odol', true, 50], ['kosong', 'Tanpa Target', true, '']];

function setup() {
  const tabs = { DAFTAR_DT: REG.map(r => [...r]), KONFIG_6P: KAT.map(r => [...r]) };
  const sheet = name => ({
    getDataRange: () => ({ getValues: () => tabs[name].map(r => [...r]) }),
    getMaxRows: () => 1000, getMaxColumns: () => 26, clearContents() { tabs[name].length = 0; }, insertRowsAfter() {},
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
const NILAI = { product: true, pack: true, price: false, preposition: true, promo: false, facing_ul: 12, facing_total: 40 };
const nilai = (c, o = {}) => post(c, Object.assign({ action: 'simpanPenilaian', code: 'kTS', toko: T1, kategori: 'sabun', foto: JPEG }, NILAI, o));
const tugas = (c, o = {}) => post(c, Object.assign({ action: 'buatTugas', code: 'kTS', toko: T1, kategori: 'sabun', penerima_jenis: 'sba', penerima_nama: 'Rina', arahan: 'Geser rak  kompetitor' }, o));

test('view p6: hanya toko LMT SPM milik DT, kategori aktif, id toko utuh', () => {
  const c = setup(), v = get(c, { view: 'p6', code: 'kTS' });
  assert.equal(v.mode, 'p6'); assert.equal(v.boleh_nilai, true);
  assert.deepEqual(v.toko.map(t => t.id), [T1]);
  assert.deepEqual(v.kategori.map(k => k.k), ['sabun', 'odol', 'kosong']);
  assert.equal(get(c, { view: 'p6', code: 'kT' }).boleh_nilai, true, 'akun DT (DSS dan OM) boleh menilai');
  assert.equal(get(c, { view: 'p6', code: 'kS' }).toko[0].id, STORES[2].id);
});

test('simpan penilaian: SOS 12/40 = 30 % di bawah target 33, skor 3 dari 6; ulang hari sama menimpa', () => {
  const c = setup();
  const r = nilai(c);
  assert.deepEqual([r.ok, r.skor, r.sos, r.placement], [true, 3, 30, false]);
  const r2 = nilai(c, { facing_ul: 14, kendala: 'nego_pic' });   // 35 % lolos
  assert.deepEqual([r2.skor, r2.sos, r2.placement], [4, 35, true]);
  const v = get(c, { view: 'p6', code: 'kTS' });
  assert.equal(v.penilaian.length, 1);
  assert.equal(v.penilaian[0].kendala, 'nego_pic'); assert.equal(v.penilaian[0].toko_id, T1); assert.ok(v.penilaian[0].file_id);
  c.clock.now = '2026-12-03T08:00:00';
  nilai(c);
  assert.equal(c.tabs.PENILAIAN_6P.length, 3, 'hari baru = baris baru, kemarin tetap');
  assert.equal(get(c, { view: 'p6', code: 'kTS', tgl: '2026-12-02' }).penilaian[0].skor, 4);
});

test('validasi penilaian dan hak akses', () => {
  const c = setup();
  assert.equal(nilai(c, { code: 'kSALES' }).error, 'invalid_code', 'akun salesman ditolak');
  assert.equal(nilai(c, { code: 'kSS' }).ok, true, 'toko dicatat di DT akunnya sendiri');
  assert.equal(c.tabs.PENILAIAN_6P[1][1], '77700000', 'dt_kode dari akun, bukan dari permintaan');
  assert.equal(nilai(c, { code: 'kSS', dt: '15241000' }).error, 'forbidden');
  assert.equal(nilai(c, { kategori: 'teh' }).error, 'bad_request', 'nonaktif');
  assert.match(nilai(c, { kategori: 'kosong' }).message, /Target SOS/);
  assert.equal(nilai(c, { toko: STORES[1].id }).ok, true, 'toko Outlet Master tidak dibatasi daftar SBA App');
  assert.equal(nilai(c, { toko: 'A B' }).error, 'bad_request', 'kode toko dengan spasi');
  assert.equal(nilai(c, { toko: '' }).error, 'bad_request', 'kode toko kosong');
  assert.equal(nilai(c, { facing_total: 0 }).error, 'bad_request');
  assert.equal(nilai(c, { facing_ul: 41 }).error, 'bad_request');
  assert.equal(nilai(c, { facing_ul: 2.5 }).error, 'bad_request');
  assert.equal(nilai(c, { price: 'ya' }).error, 'bad_request');
  assert.equal(nilai(c, { kendala: 'aneh' }).error, 'bad_request');
  assert.match(nilai(c, { foto: '' }).message, /Foto rak wajib/, 'tanpa foto');
  assert.equal(nilai(c, { code: 'kP', dt: '15241000' }).ok, true, 'pusat boleh');
  assert.equal(nilai(c, { foto: '' }).ok, true, 'ubah hari yang sama memakai foto yang sudah ada');
  c.clock.now = '2026-12-03T08:00:00';
  assert.equal(nilai(c, { foto: '' }).error, 'bad_request', 'hari baru wajib foto baru');
});

test('tugas: butuh penilaian hari ini dengan skor < 6; token membuka satu tugas saja', () => {
  const c = setup();
  assert.equal(tugas(c).error, 'bad_request', 'belum dinilai');
  nilai(c);
  assert.equal(tugas(c, { code: 'kSALES' }).error, 'invalid_code');
  assert.equal(tugas(c, { penerima_jenis: 'bos' }).error, 'bad_request');
  assert.equal(tugas(c, { penerima_nama: ' ' }).error, 'bad_request');
  const t = tugas(c);
  assert.equal(t.ok, true); assert.match(t.token, /^[a-f0-9]{64}$/); assert.equal(t.batas, '2026-12-03T09:00:00');
  const v = get(c, { view: 'tugas', t: t.token });
  assert.deepEqual([v.toko, v.kategori, v.status, v.penerima_nama, v.before], ['SUPER SATU', 'Sabun', 'baru', 'Rina', false]);
  assert.deepEqual(v.p_gagal, ['Price', 'Placement', 'Promo']); assert.deepEqual(v.p_gagal_k, ['price', 'placement', 'promo']);
  assert.equal(v.arahan, 'Geser rak kompetitor');
  assert.deepEqual([v.nilai.skor, v.nilai.sos, v.nilai.target, v.nilai.facing_ul, v.nilai.facing_total, v.nilai.foto], [3, 30, 33, 12, 40, true]);
  assert.ok(get(c, { view: 'tugasimg', t: t.token, jenis: 'spv' }).data.startsWith('data:image/jpeg;base64,'), 'foto rak Supervisor terlihat lewat link');
  assert.ok(!JSON.stringify(v).includes('15241000'), 'tanpa kode DT');
  assert.equal(get(c, { view: 'tugas', t: 'f'.repeat(64) }).error, 'not_found');
  assert.equal(get(c, { view: 'tugas', t: '../x' }).error, 'not_found');
  nilai(c, { price: true, promo: true, facing_ul: 20 });
  assert.equal(tugas(c).error, 'bad_request', 'skor 6');
  const s = get(c, { view: 'p6', code: 'kTS' }).tugas[0], d = get(c, { view: 'p6', code: 'kT' }).tugas[0];
  assert.equal(s.token, t.token); assert.equal(d.token, t.token, 'akun DT yang boleh menilai juga melihat token untuk dibagikan');
});

test('unggah tugas: after sebelum before ditolak, before lalu after selesai, terlambat, kedaluwarsa', () => {
  const c = setup(); nilai(c);
  const { token } = tugas(c), up = (j, t = token) => post(c, { action: 'unggahTugas', t, jenis: j, foto: JPEG });
  assert.equal(up('after').error, 'bad_request');
  assert.equal(up('tengah').error, 'bad_request');
  assert.equal(up('before', 'f'.repeat(64)).error, 'not_found');
  assert.equal(up('before').status, 'before');
  const lama = c.tabs.TUGAS_6P[1][9];
  assert.equal(up('before').status, 'before'); assert.ok(c.log.trashed.includes(lama), 'before lama dibuang');
  c.clock.now = '2026-12-03T09:00:01';
  assert.equal(get(c, { view: 'p6', code: 'kTS' }).tugas[0].status, 'terlambat');
  assert.equal(up('after').status, 'selesai');
  assert.ok(get(c, { view: 'tugasimg', t: token, jenis: 'after' }).data.startsWith('data:image/jpeg;base64,'));
  c.clock.now = '2026-12-10T09:00:02';
  assert.equal(get(c, { view: 'tugas', t: token }).error, 'expired');
  assert.equal(up('after').error, 'expired');
});

test('laporan: dua kali sehari satu baris, jam pertama tetap; salesman ditolak', () => {
  const c = setup();
  assert.equal(post(c, { action: 'kirimLaporan', code: 'kSALES', ringkasan: 'x' }).error, 'invalid_code');
  assert.equal(post(c, { action: 'kirimLaporan', code: 'kTS', ringkasan: 'a' }).dikirim_pada, '2026-12-02T09:00:00');
  c.clock.now = '2026-12-02T17:30:00';
  assert.equal(post(c, { action: 'kirimLaporan', code: 'kTS', ringkasan: 'b' }).dikirim_pada, '2026-12-02T09:00:00');
  assert.equal(c.tabs.LAPORAN_6P.length, 2);
  assert.equal(get(c, { view: 'p6', code: 'kTS' }).laporan.dikirim_pada, '2026-12-02T09:00:00');
});

test('rekap pusat: 7 hari per DT, Minggu dan libur tidak wajib, tugas terlambat, kendala terbuka', () => {
  const c = setup();
  c.tabs.LIBUR_6P = [['tanggal', 'ket'], ['2026-12-01', 'Libur uji']];
  nilai(c, { kendala: 'stok_kosong' }); tugas(c);
  post(c, { action: 'kirimLaporan', code: 'kTS', ringkasan: 'a' });
  c.clock.now = '2026-12-03T10:00:00';
  const r = get(c, { view: 'p6', code: 'kP' }).rekap, a = r.find(x => x.dt_kode === '15241000');
  assert.equal(r.length, 2);
  assert.deepEqual(a.hari.map(h => h.tgl), ['2026-12-03', '2026-12-02', '2026-12-01', '2026-11-30', '2026-11-29', '2026-11-28', '2026-11-27']);
  assert.deepEqual(a.hari.map(h => h.wajib), [true, true, false, true, false, true, true]);
  assert.deepEqual([a.hari[1].dikirim_pada, a.hari[1].toko, a.hari[1].skor_rata], ['2026-12-02T09:00:00', 1, 3]);
  assert.deepEqual([a.terlambat, a.kendala_terbuka], [1, 1]);
  assert.equal(get(c, { view: 'p6', code: 'kTS' }).rekap, undefined);
});

test('foto penilaian hanya untuk DT sendiri; tab baru tanpa kode akses; tanpa izin ScriptApp', () => {
  const c = setup(), f = nilai(c, { foto: JPEG }).file_id;
  assert.ok(get(c, { view: 'p6img', code: 'kT', file: f }).data);
  assert.equal(get(c, { view: 'p6img', code: 'kS', file: f }).error, 'not_found');
  c.pasang6p();
  assert.ok(!/ScriptApp\./.test(SRC), 'tanpa pemicu waktu: tidak butuh izin baru');
  const semua = JSON.stringify(Object.keys(c.tabs).filter(k => k !== 'DAFTAR_DT').map(k => c.tabs[k]));
  assert.ok(!/kTS|kSS|kP"/.test(semua));
});

test('bersihkan: foto > 90 hari dibuang sekali sehari saat halaman dibuka, baris tetap', () => {
  const c = setup(); nilai(c, { foto: JPEG });
  get(c, { view: 'p6', code: 'kTS' });
  assert.equal(c.log.trashed.length, 0);
  c.clock.now = '2027-03-03T09:00:00';
  get(c, { view: 'p6', code: 'kTS' });
  assert.equal(c.log.trashed.length, 0, 'sudah jalan hari ini (cache)');
  c.bersihkan6p();
  assert.equal(c.log.trashed.length, 1);
  assert.equal(c.tabs.PENILAIAN_6P.length, 2); assert.equal(c.tabs.PENILAIAN_6P[1][16], '');
});

test('catatan per P: tersimpan, dipangkas 120 karakter, kunci asing dibuang, terlihat di view p6 dan link tugas; ubah hari sama menimpa', () => {
  const c = setup();
  const panjang = 'x'.repeat(300);
  nilai(c, { catatan_p: { price: '  Price tag   Rexona hilang ', promo: panjang, hack: 'x', product: 42, pack: '' } });
  const o = get(c, { view: 'p6', code: 'kTS' }).penilaian[0];
  assert.deepEqual(Object.keys(o.catatan_p).sort(), ['price', 'promo']);
  assert.equal(o.catatan_p.price, 'Price tag Rexona hilang'); assert.equal(o.catatan_p.promo.length, 120);
  const t = tugas(c);
  assert.equal(get(c, { view: 'tugas', t: t.token }).nilai.catatan_p.price, 'Price tag Rexona hilang');
  nilai(c, { catatan_p: { price: 'Ganti' } });
  assert.deepEqual(get(c, { view: 'p6', code: 'kTS' }).penilaian[0].catatan_p, { price: 'Ganti' });
  nilai(c);   // tanpa catatan_p = kosong, tidak error
  assert.deepEqual(get(c, { view: 'p6', code: 'kTS' }).penilaian[0].catatan_p, {});
  c.tabs.PENILAIAN_6P[1][c.tabs.PENILAIAN_6P[0].indexOf('catatan_p')] = '{rusak';   // sel rusak di sheet tidak merusak view
  assert.deepEqual(get(c, { view: 'p6', code: 'kTS' }).penilaian[0].catatan_p, {});
});

test('oleh tercatat dt:<kode> untuk akun DT, spv:<kode> untuk supervisor, pusat untuk pusat', () => {
  const c = setup();
  nilai(c, { code: 'kT' }); nilai(c, { code: 'kTS', kategori: 'odol' }); nilai(c, { code: 'kP', dt: '15241000', kategori: 'kosong', facing_ul: 1 });
  const rows = c.tabs.PENILAIAN_6P, oleh = rows[0].indexOf('dinilai_oleh');
  assert.deepEqual(rows.slice(1, 3).map(r => r[oleh]), ['dt:15241000', 'spv:15241000']);
});

test('Foto Toko dan SSTD tetap hanya untuk supervisor dan pusat (izin DT hanya untuk 6P)', () => {
  const c = setup();
  assert.equal(get(c, { view: 'foto', code: 'kT' }).boleh_nilai, false);
});

const kode = n => Array.from({ length: n }, (_, i) => 'B' + (100 + i));
test('bukti SKU: Product dan Pack dihitung server dari silang, mengabaikan nilai kiriman', () => {
  const c = setup();
  const r = nilai(c, { product: false, pack: true, sku_product: { ada: kode(3), total: 3 }, sku_pack: { ada: kode(2), total: 3 } });
  assert.equal(r.ok, true);
  const o = get(c, { view: 'p6', code: 'kT' }).penilaian[0];
  assert.equal(o.product, true, 'sku_product lengkap = Product ya walau body false');
  assert.equal(o.pack, false, 'sku_pack kurang satu = Pack tidak walau body true');
  assert.deepEqual(o.sku_product, { ada: kode(3), total: 3 }); assert.deepEqual(o.sku_pack, { ada: kode(2), total: 3 });
  assert.equal(r.skor, 2, 'product, preposition lolos; pack, price, promo, placement (SOS 30 < 33) tidak');
});

test('bukti SKU: total 0 atau tidak ada memakai nilai kiriman; kode ganda dihitung sekali; terlalu panjang ditolak', () => {
  const c = setup();
  nilai(c, { product: true, pack: false, sku_product: { ada: [], total: 0 } });
  let o = get(c, { view: 'p6', code: 'kT' }).penilaian[0];
  assert.deepEqual([o.product, o.pack, o.sku_product, o.sku_pack], [true, false, null, null]);
  nilai(c, { sku_product: { ada: ['B1', 'B1', 'B2'], total: 2 } });
  o = get(c, { view: 'p6', code: 'kT' }).penilaian[0];
  assert.deepEqual(o.sku_product.ada, ['B1', 'B2'], 'ganda dibuang'); assert.equal(o.product, true);
  assert.equal(nilai(c, { sku_pack: { ada: kode(501), total: 501 } }).error, 'bad_request', 'lebih dari 500 kode');
  assert.equal(nilai(c, { sku_pack: { ada: ['A B'], total: 1 } }).error, 'bad_request', 'kode dengan spasi');
  assert.equal(nilai(c, { sku_pack: { ada: [], total: -1 } }).error, 'bad_request', 'total negatif');
});

const muat6 = (c, o = {}) => post(c, Object.assign({ action: 'muatP6', code: 'kT' }, o));
test('muatP6: peta hanya untuk kunci yang diminta (SKU anak atau parent), lewat category GS_KAT_PRODUK dan PETA_6P; tanpa baris peta atau kategori nonaktif tidak masuk', () => {
  const c = setup();
  c.tabs.GS_KAT_PRODUK = [['sku', 'category', 'brand', 'division'], ['700011', 'Cat A', 'b', 'd'], ['700012', ' CAT B ', 'b', 'd'], ['700013', 'Cat C', 'b', 'd'], ['700014', 'cat a', 'b', 'd'], ['700015', 'Cat A', 'b', 'd']];
  c.tabs.PETA_6P = [['category', 'kategori6'], ['cat a', 'sabun'], ['Cat B', 'teh'], ['Cat X', 'odol']];
  const v = muat6(c, { kunci: ['700011', '700012', '700013', '700014', 'tidak-ada'] });
  assert.deepEqual(v.peta, { 700011: 'sabun', 700014: 'sabun' }, 'Cat B menuju kategori nonaktif, Cat C tanpa baris peta, 700015 tidak diminta');
  assert.equal(v.boleh_nilai, true);
});

test('muatP6: tanpa kunci atau tab kosong menghasilkan peta kosong; tidak memanggil daftar toko SBA App; PETA_6P dibuat otomatis; akun salesman ditolak', () => {
  const c = setup();
  c.UrlFetchApp.fetch = () => { throw new Error('SBA App tidak boleh dipanggil'); };
  assert.deepEqual(muat6(c).peta, {});
  assert.deepEqual(muat6(c, { kunci: ['1'] }).peta, {});
  assert.deepEqual(c.tabs.PETA_6P, [['category', 'kategori6']], 'tab dibuat dengan header');
  assert.equal(muat6(c, { code: 'kSALES' }).error, 'invalid_code');
  assert.equal(muat6(c, { code: 'kSS', dt: '15241000' }).error, 'forbidden', 'DT lain');
});

test('view p6 (halaman Penilaian 6P lama) tidak membawa peta; boleh_spv hanya untuk supervisor dan pusat', () => {
  const c = setup();
  assert.deepEqual(get(c, { view: 'p6', code: 'kT' }).peta, {});
  assert.deepEqual([get(c, { view: 'p6', code: 'kT' }).boleh_spv, get(c, { view: 'p6', code: 'kTS' }).boleh_spv, get(c, { view: 'p6', code: 'kP' }).boleh_spv], [false, true, true]);
});

test('buang6pLama: tanpa konfirmasi BUANG tidak mengubah apa pun', () => {
  const c = setup(); nilai(c); tugas(c);
  assert.throws(() => c.buang6pLama(), /BUANG/);
  assert.throws(() => c.buang6pLama('buang'), /BUANG/);
  assert.equal(c.tabs.PENILAIAN_6P.length, 2); assert.equal(c.tabs.TUGAS_6P.length, 2);
});

test('buang6pLama: cadangan dibuat, penilaian dan tugas 6P dibuang, tugas SSTD tetap', () => {
  const c = setup(); nilai(c); nilai(c, { kategori: 'odol' }); tugas(c);
  const h = c.tabs.TUGAS_6P[0], iKat = h.indexOf('kategori'), sstd = h.map(() => ''); sstd[h.indexOf('token')] = 'tokensstd'; sstd[iKat] = 'sstd_pajangan'; sstd[h.indexOf('dt_kode')] = '15241000';
  c.tabs.TUGAS_6P.push(sstd);
  const r = c.buang6pLama('BUANG');
  assert.deepEqual([r.penilaian, r.tugas], [2, 1]);
  assert.equal(c.tabs.PENILAIAN_6P.length, 1, 'tinggal header');
  assert.deepEqual(c.tabs.TUGAS_6P.slice(1).map(x => x[iKat]), ['sstd_pajangan'], 'tugas SSTD tetap');
  const cad = Object.keys(c.tabs).filter(n => /^PENILAIAN_6P_LAMA_/.test(n)), cadT = Object.keys(c.tabs).filter(n => /^TUGAS_6P_LAMA_/.test(n));
  assert.equal(cad.length, 1); assert.equal(c.tabs[cad[0]].length, 3, 'header dan dua baris cadangan'); assert.equal(c.tabs[cadT[0]].length, 3, 'header, tugas 6P, tugas SSTD');
});
