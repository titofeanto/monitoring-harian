// Server PO toko modern (foto-server/POTM.gs): unggah lewat link, nomor PO dari waktu, pembersihan baris, konfirmasi, pilihan tanggal Senin/Rabu/Jumat, akses.
// Data sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = ['Code.gs', 'P6.gs', 'TT.gs', 'POTM.gs'].map(f => fs.readFileSync(new URL('../foto-server/' + f, import.meta.url), 'utf8')).join('\n');
const REG = [['kode_akses', 'peran', 'dt_kode', 'nama_dt', 'sheet_id', 'aktif', 'jabatan'],
  ['kP', 'pusat', '', '', '', true, ''], ['kT', 'dt', '15241000', 'ADITAMA', 'sA', true, ''], ['kTS', 'spv', '15241000', 'ADITAMA', 'sA', true, 'Supervisor'],
  ['kS', 'dt', '77700000', 'SWIKIE', 'sB', true, ''], ['kSal', 'sales', '15241000', 'ADITAMA', 'sA', true, '']];

function setup(wit = '2026-12-12T14:30:55') {
  const tabs = { DAFTAR_DT: REG.map(r => [...r]),
    STOK_GUDANG: [['dt_kode', 'tanggal', 'sku', 'karton', 'lusin', 'pcs', 'isi', 'rpp'], ['15241000', '2026-12-11', '100', 10, 6, 0, 24, 0], ['77700000', '2026-12-11', '100', 99, 0, 0, 24, 0]],
    HARGA_PL: [['sku', 'barcode', 'nama', 'isi'], ['100', '8999999002503', 'BANGO', 24]] };
  const mk = name => ({
    getDataRange: () => ({ getValues: () => tabs[name].map(r => [...r]) }), getLastRow: () => tabs[name].length,
    getMaxRows: () => 1000, getMaxColumns: () => 26, appendRow: r => { tabs[name].push([...r]); },
    getRange: (r, c) => ({ setNumberFormat() {}, setValues: v => { v.forEach((row, i) => { tabs[name][r - 1 + i] = tabs[name][r - 1 + i] || []; row.forEach((x, j) => { tabs[name][r - 1 + i][c - 1 + j] = x; }); }); } }),
  });
  const cache = new Map(), props = new Map([['PUSAT_ID', 'p1']]); let uu = 0;
  const st = { wit };
  const ctx = {
    console, Logger: { log() {} }, tabs, st,
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => { cache.set(k, v); } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) ?? null, setProperty: (k, v) => { props.set(k, v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { sleep() {}, formatDate: () => st.wit, getUuid: () => ('0000000' + (++uu)).slice(-8) + '-aaaa-4bbb-8ccc-dddddddddddd', base64Encode: b => Buffer.from(b).toString('base64'), computeDigest: (_a, s) => [...Buffer.from(String(s))], DigestAlgorithm: { MD5: 'MD5' }, base64Decode: s => [...Buffer.from(s, 'base64')] },
    ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput: s => ({ getContent: () => s, setMimeType() { return this; } }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: n => tabs[n] ? mk(n) : null, insertSheet: n => { tabs[n] = []; return mk(n); } }) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '[]' }) }, DriveApp: {}, ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({}) },
  };
  vm.createContext(ctx); vm.runInContext(SRC, ctx);
  return ctx;
}
const J = o => JSON.parse(o.getContent());
const get = (c, p) => J(c.doGet({ parameter: p }));
const post = (c, b) => J(c.doPost({ postData: { contents: JSON.stringify(b) } }));
const plain = v => JSON.parse(JSON.stringify(v));
const buatLink = c => { post(c, { action: 'potmPembeli', code: 'kP', dt: '15241000', pembeli_id: 'tmjs', nama: 'Pembeli Uji' }); return post(c, { action: 'potmLink', code: 'kP', dt: '15241000', pembeli_id: 'TMJS' }).token; };
const B = (bc, qty, nama = 'BARANG ' + bc, satuan = 'CTN') => ({ barcode: bc, nama, qty, satuan });

test('fungsi murni: tanggal pilihan Senin, Rabu, Jumat terdekat mulai besok', () => {
  const c = setup();
  assert.deepEqual(plain(c.poTanggalOpsi_('2026-12-12')), ['2026-12-14', '2026-12-16', '2026-12-18'], 'Sabtu -> Sen, Rab, Jum berikutnya');
  assert.deepEqual(plain(c.poTanggalOpsi_('2026-12-14')), ['2026-12-16', '2026-12-18', '2026-12-21'], 'Senin -> mulai Rabu, bukan hari yang sama');
  assert.deepEqual(plain(c.poTanggalOpsi_('2026-12-18')), ['2026-12-21', '2026-12-23', '2026-12-25']);
  assert.deepEqual(plain(c.poTanggalOpsi_('2026-12-31')), ['2027-01-01', '2027-01-04', '2027-01-06'], 'lintas tahun');
});

test('fungsi murni: baris bersih, barcode dobel dijumlahkan, baris tidak sah dilaporkan, satuan hanya karton', () => {
  const c = setup();
  const r = plain(c.poBarisBersih_([B('8999999612573', 5), B('8999999618032', 1), B('8999999612573', '5'), { barcode: '', nama: '', qty: '' }, { barcode: '899999990250.0', nama: 'X', qty: '2,0', satuan: 'ctn' }]));
  assert.deepEqual(r.baris.map(x => [x.no, x.barcode, x.qty, x.ket]), [[1, '8999999612573', 10, 'digabung'], [2, '8999999618032', 1, ''], [3, '899999990250', 2, '']]);
  assert.equal(r.digabung, 1); assert.deepEqual(r.salah, []);
  const s = plain(c.poBarisBersih_([B('123', 1), B('8999999612573', 0), B('8999999612573', 1.5), B('8999999612573', 2, 'x', 'PCS'), B('8999999612573', 3, 'x', 'KARTON')]));
  assert.deepEqual(s.salah.map(x => x.no), [1, 2, 3, 4]); assert.equal(s.baris.length, 1, 'KARTON diterima sebagai CTN');
  assert.match(s.salah[3].alasan, /Satuan harus CTN/);
});

test('nomor PO dari tanggal dan jam unggah; akhiran bila kembar', () => {
  const c = setup();
  assert.equal(c.poNomor_('TMJS', '2026-12-12T14:30:55', {}), 'TMJS-20261212-143055');
  assert.equal(c.poNomor_('TMJS', '2026-12-12T14:30:55', { 'TMJS-20261212-143055': 1 }), 'TMJS-20261212-143055-2');
});

test('alur lengkap: pembeli, link, unggah, tim konfirmasi, pembeli pilih tanggal, kirim', () => {
  const c = setup(), t = buatLink(c);
  assert.match(t, /^[a-f0-9]{64}$/);
  const u = post(c, { action: 'potokoUnggah', t, file_nama: 'PO_DES.xlsx', catatan: 'Mohon cepat', baris: [B('8999999002503', 2), B('8999999618032', 5), B('8999999618032', 1)] });
  assert.equal(u.ok, true); assert.equal(u.no_po, 'TMJS-20261212-143055'); assert.equal(u.baris, 2); assert.equal(u.total_qty, 8); assert.equal(u.digabung, 1);
  // pembeli melihat PO sendiri tanpa catatan tim, stok, harga
  let v = get(c, { view: 'potoko', t });
  assert.equal(v.pembeli.nama, 'Pembeli Uji'); assert.deepEqual(plain(v.hari), ['Senin', 'Rabu', 'Jumat']);
  assert.equal(v.po[0].status, 'diterima'); assert.equal(v.po[0].catatan_pembeli, 'Mohon cepat'); assert.equal(v.po[0].catatan_tim, undefined);
  assert.ok(!JSON.stringify(v).includes('stok') && !JSON.stringify(v).includes('kP'));
  // tim melihat stok dan pemetaan
  const m = get(c, { view: 'potm', code: 'kTS' });
  assert.equal(m.po.length, 1); assert.deepEqual(plain(m.stok), [['100', 10, 6, 0, 24]]); assert.deepEqual(plain(m.produk)[0].slice(0, 3), ['8999999002503', '100', 24]); assert.equal(m.pembeli[0].token, '', 'token hanya untuk pemilik');
  // konfirmasi: qty > pesan ditolak; semua nol ditolak
  const no = u.no_po;
  assert.match(post(c, { action: 'potmKonfirmasi', code: 'kTS', no_po: no, baris: [{ no: 1, qty_konfirm: 3 }, { no: 2, qty_konfirm: 6 }] }).message, /baris 1 harus bilangan bulat 0 sampai 2/);
  assert.match(post(c, { action: 'potmKonfirmasi', code: 'kTS', no_po: no, baris: [{ no: 1, qty_konfirm: 0 }, { no: 2, qty_konfirm: 0 }] }).message, /Semua qty konfirmasi nol/);
  const k = post(c, { action: 'potmKonfirmasi', code: 'kTS', no_po: no, baris: [{ no: 1, qty_konfirm: 2 }, { no: 2, qty_konfirm: 4, ket: 'stok kurang' }], catatan_tim: 'catatan rahasia' });
  assert.equal(k.ok, true); assert.deepEqual(plain(k.tanggal_opsi), ['2026-12-14', '2026-12-16', '2026-12-18']); assert.equal(k.total_konfirm, 6);
  v = get(c, { view: 'potoko', t }); assert.equal(v.po[0].status, 'dikonfirmasi'); assert.deepEqual(plain(v.po[0].baris.map(x => x.qty_konfirm)), [2, 4]); assert.equal(v.po[0].baris[1].ket, 'stok kurang'); assert.ok(!JSON.stringify(v).includes('rahasia'));
  // pembeli memilih tanggal: hanya dari tiga opsi
  assert.match(post(c, { action: 'potokoPilih', t, no_po: no, tanggal: '2026-12-15' }).message, /bukan salah satu pilihan/);
  assert.equal(post(c, { action: 'potokoPilih', t, no_po: no, tanggal: '2026-12-16' }).ok, true);
  assert.equal(get(c, { view: 'potoko', t }).po[0].tanggal_pilih, '2026-12-16');
  assert.match(post(c, { action: 'potmKonfirmasi', code: 'kTS', no_po: no, baris: [{ no: 1, qty_konfirm: 1 }, { no: 2, qty_konfirm: 1 }] }).message, /dipilih tanggal kirimnya/);
  assert.equal(post(c, { action: 'potmKirim', code: 'kTS', no_po: no }).ok, true);
  assert.equal(get(c, { view: 'potoko', t }).po[0].status, 'dikirim');
  assert.match(post(c, { action: 'potokoBatal', t, no_po: no }).message, /lewat tim/);
});

test('unggah dobel dalam 30 menit ditolak, baris tidak sah ditolak dengan rincian, PO pembeli lain tidak terlihat', () => {
  const c = setup(), t = buatLink(c);
  const a = post(c, { action: 'potokoUnggah', t, baris: [B('8999999002503', 2)] });
  c.st.wit = '2026-12-12T14:40:00';
  const d = post(c, { action: 'potokoUnggah', t, baris: [B('8999999002503', 2)] });
  assert.equal(d.error, 'dobel'); assert.equal(d.no_po, a.no_po); assert.equal(c.tabs.PO_TM.length, 2);
  c.st.wit = '2026-12-12T16:00:00';
  assert.equal(post(c, { action: 'potokoUnggah', t, baris: [B('8999999002503', 2)] }).ok, true, 'lewat 30 menit boleh');
  const bad = post(c, { action: 'potokoUnggah', t, baris: [B('12', 2), B('8999999002503', -1)] });
  assert.equal(bad.error, 'bad_request'); assert.equal(bad.salah.length, 2);
  assert.equal(post(c, { action: 'potokoUnggah', t, baris: [] }).error, 'bad_request');
  // pembeli kedua dengan link sendiri tidak melihat PO pembeli pertama
  post(c, { action: 'potmPembeli', code: 'kP', dt: '15241000', pembeli_id: 'ABC', nama: 'Lain' });
  const t2 = post(c, { action: 'potmLink', code: 'kP', dt: '15241000', pembeli_id: 'ABC' }).token;
  assert.deepEqual(plain(get(c, { view: 'potoko', t: t2 }).po), []);
});

test('link: acak, bisa dicabut, token palsu atau salah format mati', () => {
  const c = setup(), t = buatLink(c);
  assert.equal(get(c, { view: 'potoko', t: 'x'.repeat(64) }).error, 'link_mati'); assert.equal(get(c, { view: 'potoko', t: 'abc' }).error, 'link_mati'); assert.equal(get(c, { view: 'potoko' }).error, 'link_mati');
  assert.equal(post(c, { action: 'potmLink', code: 'kP', dt: '15241000', pembeli_id: 'TMJS', cabut: true }).token, '');
  assert.equal(get(c, { view: 'potoko', t }).error, 'link_mati');
  assert.equal(post(c, { action: 'potokoUnggah', t, baris: [B('8999999002503', 1)] }).error, 'link_mati');
  const t3 = post(c, { action: 'potmLink', code: 'kP', dt: '15241000', pembeli_id: 'TMJS' }).token;
  assert.notEqual(t3, t); assert.equal(get(c, { view: 'potoko', t: t3 }).pembeli.nama, 'Pembeli Uji');
  assert.equal(get(c, { view: 'potm', code: 'kP', dt: '15241000' }).pembeli[0].token, t3, 'pemilik melihat token');
});

test('akses: sales dan kode salah ditolak, DT lain tidak melihat atau mengubah, hanya pemilik membuat pembeli dan link', () => {
  const c = setup(), t = buatLink(c);
  const no = post(c, { action: 'potokoUnggah', t, baris: [B('8999999002503', 2)] }).no_po;
  assert.equal(get(c, { view: 'potm', code: 'kSal' }).error, 'invalid_code'); assert.equal(get(c, { view: 'potm', code: 'nope' }).error, 'invalid_code'); assert.equal(get(c, { view: 'potm' }).error, 'missing_code');
  assert.deepEqual(plain(get(c, { view: 'potm', code: 'kS' }).po), [], 'DT Swikie tidak melihat PO Timika');
  assert.match(post(c, { action: 'potmKonfirmasi', code: 'kS', no_po: no, baris: [{ no: 1, qty_konfirm: 1 }] }).message, /bukan milik DT Anda/);
  assert.match(post(c, { action: 'potmBatal', code: 'kS', no_po: no, alasan: 'x' }).message, /bukan milik DT Anda/);
  assert.equal(post(c, { action: 'potmPembeli', code: 'kTS', dt: '15241000', pembeli_id: 'ZZZ', nama: 'Z' }).error, 'forbidden');
  assert.equal(post(c, { action: 'potmLink', code: 'kTS', pembeli_id: 'TMJS' }).error, 'forbidden');
  assert.match(post(c, { action: 'potmBatal', code: 'kTS', no_po: no, alasan: '' }).message, /Tulis alasan/);
  assert.equal(post(c, { action: 'potmBatal', code: 'kTS', no_po: no, alasan: 'Stok kosong' }).ok, true);
  const v = get(c, { view: 'potoko', t }); assert.equal(v.po[0].status, 'batal'); assert.equal(v.po[0].alasan_batal, 'Stok kosong');
  assert.equal(post(c, { action: 'potokoPilih', t, no_po: no, tanggal: '2026-12-14' }).error, 'status');
  assert.equal(post(c, { action: 'potmPembeli', code: 'kP', dt: '15241000', pembeli_id: 'x', nama: 'y' }).error, 'bad_request');
});

test('PO dibatalkan pembeli hanya saat belum dikonfirmasi', () => {
  const c = setup(), t = buatLink(c);
  const no = post(c, { action: 'potokoUnggah', t, baris: [B('8999999002503', 2)] }).no_po;
  assert.equal(post(c, { action: 'potokoBatal', t, no_po: no }).ok, true);
  assert.equal(get(c, { view: 'potoko', t }).po[0].alasan_batal, 'Dibatalkan pembeli');
  assert.equal(post(c, { action: 'potokoBatal', t, no_po: 'tidak-ada' }).error, 'not_found');
});
