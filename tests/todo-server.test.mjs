// Server to-do kunjungan (Code.gs): simpanTodo dan muatTodo. Hanya akun salesman, hanya baris miliknya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';
import { buildDummy, witToday, shiftIso } from './dummy/dataset.mjs';
import { makeSpreadsheetApp } from './dummy/fakeSpreadsheet.mjs';

const reg = [
  { kode_akses: 'kS21', peran: 'sales', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 's1', aktif: true, jabatan: '', kode_dsr: '021' },
  { kode_akses: 'kS22', peran: 'sales', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 's1', aktif: true, jabatan: '', kode_dsr: '22' },
  { kode_akses: 'kDT', peran: 'dt', dt_kode: 'D01', nama_dt: 'DT Alfa', sheet_id: 's1', aktif: true, jabatan: '' },
];
function fmt(d, tz, f) { const x = new Date(d.getTime() + 9 * 3600e3).toISOString(); return f.replace(/yyyy/, x.slice(0, 4)).replace(/MM/, x.slice(5, 7)).replace(/dd/, x.slice(8, 10)).replace(/HH/, x.slice(11, 13)).replace(/mm/, x.slice(14, 16)).replace(/ss/, x.slice(17, 19)).replace(/XXX/, '+09:00').replace(/'/g, ''); }
function server() {
  const ds = buildDummy();
  const ctx = loadGs({ SpreadsheetApp: makeSpreadsheetApp(ds), globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  ctx.Utilities.formatDate = fmt; ctx.__reg = reg;
  vm.runInContext('readRegistry_ = () => __reg;', ctx);
  ctx.__ds = ds;
  return ctx;
}
const post = (ctx, body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
const hariIni = witToday();
const row = (o = {}) => Object.assign({ tanggal: hariIni, toko: 'A1', tugas: ['stok', 'promo'], sku: ['COTC:12'] }, o);

test('salesman menyimpan lalu membaca barisnya sendiri', () => {
  const c = server();
  assert.deepEqual(post(c, { action: 'simpanTodo', code: 'kS21', rows: [row()] }), { ok: true, rows: 1 });
  const r = post(c, { action: 'muatTodo', code: 'kS21' });
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.rows[0], { tanggal: hariIni, toko: 'A1', tugas: ['stok', 'promo'], sku: ['COTC:12'], pada: r.rows[0].pada });
  assert.ok(r.rows[0].pada);
  assert.equal(post(c, { action: 'muatTodo', code: 'kS22' }).rows.length, 0, 'DSR lain tidak melihat');
});

test('kode_dsr di body diabaikan: baris selalu milik pemilik kode', () => {
  const c = server();
  post(c, { action: 'simpanTodo', code: 'kS21', kode_dsr: '22', rows: [row()] });
  assert.equal(post(c, { action: 'muatTodo', code: 'kS22' }).rows.length, 0);
  assert.equal(post(c, { action: 'muatTodo', code: 'kS21' }).rows.length, 1);
  assert.equal(c.__ds.pusat.TODO_KUNJUNGAN[1][1], '21');
});

test('bukan salesman ditolak; kode salah ditolak', () => {
  const c = server();
  assert.equal(post(c, { action: 'simpanTodo', code: 'kDT', rows: [row()] }).error, 'forbidden');
  assert.equal(post(c, { action: 'muatTodo', code: 'kDT' }).error, 'forbidden');
  assert.equal(post(c, { action: 'simpanTodo', code: 'ngawur', rows: [row()] }).error, 'forbidden');
});

test('kirim dua kali = satu baris; baris kosong menghapus; ganti isi menimpa', () => {
  const c = server();
  post(c, { action: 'simpanTodo', code: 'kS21', rows: [row()] });
  post(c, { action: 'simpanTodo', code: 'kS21', rows: [row()] });
  assert.equal(post(c, { action: 'muatTodo', code: 'kS21' }).rows.length, 1);
  post(c, { action: 'simpanTodo', code: 'kS21', rows: [row({ tugas: ['harga'], sku: [] })] });
  assert.deepEqual(post(c, { action: 'muatTodo', code: 'kS21' }).rows[0].tugas, ['harga']);
  post(c, { action: 'simpanTodo', code: 'kS21', rows: [row({ tugas: [], sku: [] })] });
  assert.equal(post(c, { action: 'muatTodo', code: 'kS21' }).rows.length, 0);
});

test('validasi: tugas tak dikenal, kunci SKU, tanggal di luar rentang, terlalu banyak baris', () => {
  const c = server(), kirim = r => post(c, { action: 'simpanTodo', code: 'kS21', rows: Array.isArray(r) ? r : [r] });
  assert.equal(kirim(row({ tugas: ['hapus'] })).error, 'bad_request');
  assert.equal(kirim(row({ sku: ['x y'] })).error, 'bad_request');
  assert.equal(kirim(row({ toko: '' })).error, 'bad_request');
  assert.equal(kirim(row({ tanggal: shiftIso(hariIni, 3) })).error, 'bad_request');
  assert.equal(kirim(row({ tanggal: shiftIso(hariIni, -15) })).error, 'bad_request');
  assert.equal(kirim(Array.from({ length: 41 }, (_, i) => row({ toko: 'T' + i }))).error, 'bad_request');
  assert.equal(post(c, { action: 'simpanTodo', code: 'kS21', rows: [] }).error, 'bad_request');
  assert.equal(post(c, { action: 'muatTodo', code: 'kS21' }).rows.length, 0, 'tidak ada yang tertulis');
});

test('baris lebih tua dari 45 hari dibuang saat menulis', () => {
  const c = server();
  post(c, { action: 'simpanTodo', code: 'kS21', rows: [row()] });
  const tab = c.__ds.pusat.TODO_KUNJUNGAN;
  tab.push([shiftIso(hariIni, -60), '21', 'D01', 'B2', 'stok', '', '2026-01-01T00:00:00+09:00']);
  post(c, { action: 'simpanTodo', code: 'kS21', rows: [row({ toko: 'C3' })] });
  assert.deepEqual(post(c, { action: 'muatTodo', code: 'kS21' }).rows.map(r => r.toko).sort(), ['A1', 'C3']);
});

test('tugas pic sudah dihapus: ditolak saat tulis, disaring saat baca baris lama', () => {
  const c = server();
  assert.equal(post(c, { action: 'simpanTodo', code: 'kS21', rows: [row({ tugas: ['pic'] })] }).error, 'bad_request');
  post(c, { action: 'simpanTodo', code: 'kS21', rows: [row()] });
  c.__ds.pusat.TODO_KUNJUNGAN[1][4] = 'stok,pic';
  assert.deepEqual(post(c, { action: 'muatTodo', code: 'kS21' }).rows[0].tugas, ['stok']);
});
