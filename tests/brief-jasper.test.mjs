// Brief Jasper: tool upload menyimpan halaman PDF (gambar JPEG) di tab BRIEF_JASPER, API utama menyajikan halaman sesuai peran. Data sintetis.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';
const plain = v => JSON.parse(JSON.stringify(v));

// ---- tool upload
const up = (() => {
  const ctx = { SpreadsheetApp: { getActiveSpreadsheet: () => ({}) }, Utilities: {}, Session: { getScriptTimeZone: () => 'Asia/Jayapura' }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8'), ctx);
  ctx.__tab = [];
  vm.runInContext(`readTextTab_ = () => __tab.map(r => r.slice()); writeTextTab_ = (ss, n, h, rows) => { __tab = rows.map(r => r.map(String)); }; todayIso_ = () => '2026-12-14';`, ctx);
  return ctx;
})();
const jpg = n => 'data:image/jpeg;base64,' + 'A'.repeat(n);
const simpan = (...a) => vm.runInContext('saveBriefHalaman', up)(...a);

test('briefPotong_: potongan <= 45.000 karakter dan tersambung utuh', () => {
  const t = jpg(100000), p = up.briefPotong_(t);
  assert.ok(p.length === 3 && p.every(x => x.length <= 45000)); assert.equal(p.join(''), t);
});

test('saveBriefHalaman: halaman pertama (mulai) menghapus brief lama, halaman sama diganti, peran lain tetap', () => {
  up.__tab = [['sr', '0', '0', '1', 'LAMA', 'Q3', '5', '2026-09-01']];
  simpan('sr', 0, '19', jpg(100), 'Q4 2026', true);
  assert.equal(up.__tab.length, 1); assert.equal(up.__tab[0][5], 'Q4 2026'); assert.ok(!up.__tab.some(r => r[4] === 'LAMA'));
  simpan('dss', 0, '12', jpg(100), 'Q4 2026', false);
  simpan('sr', 1, '20', jpg(100), 'Q4 2026', false);
  simpan('sr', 0, '19', jpg(200), 'Q4 2026', false);
  assert.deepEqual(plain(up.__tab.map(r => [r[0], r[1]])), [['dss', '0'], ['sr', '1'], ['sr', '0']]);
  assert.equal(plain(up.__tab.find(r => r[0] === 'sr' && r[1] === '0')[4]).length, 23 + 200);
});

test('saveBriefHalaman: menolak peran asing, bukan JPEG, terlalu besar, dan lebih dari 6 halaman', () => {
  assert.throws(() => simpan('ceo', 0, '1', jpg(10), 'x', true), /Peran brief/);
  assert.throws(() => simpan('sr', 0, '1', 'data:image/png;base64,AAAA', 'x', true), /JPEG/);
  assert.throws(() => simpan('sr', 0, '1', jpg(800000), 'x', true), /terlalu besar/);
  assert.throws(() => simpan('sr', 6, '1', jpg(10), 'x', true), /Maksimal 6/);
});

test('getBriefStatus: merah bila kosong, kuning bila ada peran yang belum, hijau bila lengkap', () => {
  up.__tab = []; assert.equal(plain(up.getBriefStatus()).level, 'red');
  simpan('sr', 0, '19', jpg(10), 'Q4 2026', true);
  let s = plain(up.getBriefStatus()); assert.equal(s.level, 'amber'); assert.match(s.text, /Belum ada untuk DSS, OM/);
  simpan('dss', 0, '12', jpg(10), 'Q4 2026'); simpan('om', 0, '8', jpg(10), 'Q4 2026');
  s = plain(up.getBriefStatus()); assert.equal(s.level, 'green'); assert.match(s.text, /Q4 2026: Salesman 1 halaman, DSS 1 halaman, OM 1 halaman/);
});

// ---- API utama
const api = (reg, tab) => {
  const ctx = loadGs({ SpreadsheetApp: { getActiveSpreadsheet: () => ({}) } });
  ctx.__reg = reg; ctx.__tab = tab;
  vm.runInContext(`readRegistry_ = () => __reg; readObjs_ = () => __tab.map(r => Object.assign({}, r)); noteBadCode_ = () => {};`, ctx);
  return ctx;
};
const reg = [
  { kode_akses: 'KS', peran: 'sales', dt_kode: 'D1', sheet_id: 's', kode_dsr: '21', aktif: true },
  { kode_akses: 'KV', peran: 'dt', dt_kode: 'D1', sheet_id: 's', jabatan: 'Supervisor', aktif: true },
  { kode_akses: 'KD', peran: 'dt', dt_kode: 'D1', sheet_id: 's', jabatan: 'OM', aktif: true },
  { kode_akses: 'KP', peran: 'pusat', aktif: true },
];
const baris = (peran, urut, bagian, data, extra = {}) => Object.assign({ peran, urut: String(urut), bagian: String(bagian), jumlah: '2', data, label: 'Q4 2026', halaman: String(urut + 19), diunggah: '2026-12-14' }, extra);
const tab = [
  baris('sr', 1, 0, 'data:image/jpeg;base64,BB'), baris('sr', 0, 1, 'CC'), baris('sr', 0, 0, 'data:image/jpeg;base64,AA'),
  baris('dss', 0, 0, 'data:image/jpeg;base64,DSS'), baris('om', 0, 0, 'data:image/jpeg;base64,OM'), baris('dt', 0, 0, 'data:image/jpeg;base64,LAMA'),
];
const muat = (kode, peran) => plain(vm.runInContext('muatBrief_', api(reg, tab))({ code: kode, peran }));

test('briefPeranOf_: salesman sr, semua akun DT (DSS, OM, supervisor) dss dan om, pusat ketiganya', () => {
  const f = vm.runInContext('briefPeranOf_', api(reg, tab));
  assert.deepEqual(plain(f({ peran: 'sales' })), ['sr']);
  assert.deepEqual(plain(f({ peran: 'dt', spv: true, jabatan: 'Supervisor' })), ['dss', 'om']);
  assert.deepEqual(plain(f({ peran: 'dt', jabatan: 'OM' })), ['dss', 'om']);
  assert.deepEqual(plain(f({ peran: 'dt', jabatan: '' })), ['dss', 'om']);
  assert.deepEqual(plain(f({ peran: 'pusat' })), ['sr', 'dss', 'om']);
});

test('muatBrief_: salesman hanya halaman sr, urut halaman, bagian disambung; tidak bisa minta DSS atau OM', () => {
  const r = muat('KS', 'dss');
  assert.equal(r.ok, true); assert.equal(r.peran, 'sr'); assert.deepEqual(r.boleh, ['sr']);
  assert.deepEqual(r.halaman.map(h => [h.halaman, h.img]), [['19', 'data:image/jpeg;base64,AACC'], ['20', 'data:image/jpeg;base64,BB']]);
  assert.deepEqual(r.tersedia, { sr: 2 }); assert.equal(r.label, 'Q4 2026');
  assert.doesNotMatch(JSON.stringify(r), /jpeg;base64,(DSS|OM)/);
});

test('muatBrief_: akun DT memilih halaman DSS atau OM (terpisah) dan tidak bisa membuka halaman salesman; pusat bisa ketiganya', () => {
  const v = muat('KV'); assert.equal(v.peran, 'dss'); assert.deepEqual(v.boleh, ['dss', 'om']); assert.deepEqual(v.halaman.map(h => h.img), ['data:image/jpeg;base64,DSS']); assert.deepEqual(v.tersedia, { dss: 1, om: 1 });
  const o = muat('KD', 'om'); assert.equal(o.peran, 'om'); assert.deepEqual(o.halaman.map(h => h.img), ['data:image/jpeg;base64,OM']);
  const s = muat('KD', 'sr'); assert.equal(s.peran, 'dss'); assert.doesNotMatch(JSON.stringify(s), /AACC/);
  const p = muat('KP', 'sr'); assert.equal(p.peran, 'sr'); assert.deepEqual(p.boleh, ['sr', 'dss', 'om']);
  assert.doesNotMatch(JSON.stringify([v, o, s, p]), /LAMA/, 'baris peran lama (dt) diabaikan');
});

test('muatBrief_: kode salah ditolak; brief belum diupload = daftar halaman kosong', () => {
  assert.equal(muat('SALAH').error, 'invalid_code'); assert.equal(muat('').error, 'invalid_code');
  const kosong = plain(vm.runInContext('muatBrief_', api(reg, []))({ code: 'KS' }));
  assert.equal(kosong.ok, true); assert.deepEqual(kosong.halaman, []);
});

test('muatBrief_ terdaftar di doPost', () => {
  assert.match(fs.readFileSync(new URL('../google-apps-script/Code.gs', import.meta.url), 'utf8'), /body\.action === 'muatBrief'\) return jsonOut\(muatBrief_\(body\)\)/);
});

// ---- kotak Brief Jasper di Index.html tool upload (pembaca nomor halaman)
const halaman = (() => {
  const h = fs.readFileSync(new URL('../upload-tool/Index.html', import.meta.url), 'utf8');
  const src = h.slice(h.indexOf('function halamanList'), h.indexOf('function renderHal'));
  return new Function(src + '; return halamanList;')();
})();

test('halamanList: angka, daftar, rentang, kosong', () => {
  assert.deepEqual(halaman('19'), [19]); assert.deepEqual(halaman('19, 21-22'), [19, 21, 22]); assert.deepEqual(halaman(' 3;5 ; 5 '), [3, 5]);
  assert.deepEqual(halaman(''), []); assert.deepEqual(halaman(null), []);
});
test('halamanList: salah format, rentang terbalik, lebih dari 6 halaman ditolak', () => {
  assert.throws(() => halaman('19a'), /tidak bisa dibaca/); assert.throws(() => halaman('22-19'), /tidak masuk akal/); assert.throws(() => halaman('0'), /tidak masuk akal/);
  assert.throws(() => halaman('1-6, 8-9'), /Maksimal 6/);
});
test('kotak BRF terdaftar: PDF, mengganti seluruh brief, memanggil saveBriefHalaman dan getBriefStatus', () => {
  const h = fs.readFileSync(new URL('../upload-tool/Index.html', import.meta.url), 'utf8');
  assert.match(h, /reg\(\{ id: 'BRF'[^\n]*acc: '\.pdf'[^\n]*ganti: 1[^\n]*extra: 'brf'/);
  assert.match(h, /call\('saveBriefHalaman'/); assert.match(h, /call\('getBriefStatus'\)/);
  assert.match(h, /pdf\.js\/3\.11\.174\//, 'versi pdf.js dikunci');
});
