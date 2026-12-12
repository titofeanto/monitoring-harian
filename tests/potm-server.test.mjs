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
    getMaxRows: () => 1000, getMaxColumns: () => 26, appendRow: r => { tabs[name].push([...r]); }, getLastColumn: () => tabs[name].reduce((m, r) => Math.max(m, r.length), 0),
    getRange: (r, c, nr = 1, nc = 1) => ({ getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (tabs[name][r - 1 + i] || [])[c - 1 + j] ?? '')), setNumberFormat() {}, setValues: v => { v.forEach((row, i) => { tabs[name][r - 1 + i] = tabs[name][r - 1 + i] || []; row.forEach((x, j) => { tabs[name][r - 1 + i][c - 1 + j] = x; }); }); } }),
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
  assert.match(post(c, { action: 'potokoBatal', t, no_po: no }).message, /lewat tim/);
  // pengiriman nyata: berapa, tanggal berapa. Baris 1 pesan 2, baris 2 pesan 6 (dikonfirmasi 4)
  assert.match(post(c, { action: 'potmKirimCatat', code: 'kTS', no_po: no, tanggal: '2026-12-16', baris: [{ no: 2, qty: 7 }] }).message, /melebihi sisa 6/);
  assert.match(post(c, { action: 'potmKirimCatat', code: 'kTS', no_po: no, tanggal: '16/12/2026', baris: [{ no: 2, qty: 1 }] }).message, /tanggal pengiriman yang sah/);
  assert.match(post(c, { action: 'potmKirimCatat', code: 'kTS', no_po: no, tanggal: '2026-12-16', baris: [{ no: 1, qty: 0 }] }).message, /sedikitnya satu barang/);
  const k1 = post(c, { action: 'potmKirimCatat', code: 'kTS', no_po: no, tanggal: '2026-12-16', baris: [{ no: 1, qty: 2 }, { no: 2, qty: 3 }] });
  assert.equal(k1.ok, true); assert.equal(k1.status, 'sebagian'); assert.equal(k1.total_kirim, 5);
  v = get(c, { view: 'potoko', t });
  assert.equal(v.po[0].status, 'sebagian'); assert.deepEqual(plain(v.po[0].baris.map(x => x.terkirim)), [2, 3]); assert.deepEqual(plain(v.po[0].baris[1].kirim), [{ tanggal: '2026-12-16', qty: 3 }]);
  assert.match(post(c, { action: 'potmBatal', code: 'kTS', no_po: no, alasan: 'x' }).message, /Sudah ada pengiriman/);
  assert.match(post(c, { action: 'potmKonfirmasi', code: 'kTS', no_po: no, baris: [{ no: 1, qty_konfirm: 1 }, { no: 2, qty_konfirm: 1 }] }).message, /sudah sebagian|konfirmasi tidak bisa diubah/);
  // sisa baris 2 = 3: estimasi tanggal dulu, pembeli melihatnya
  assert.match(post(c, { action: 'potmRencana', code: 'kTS', no_po: no, baris: [{ no: 1, rencana_tgl: '2026-12-21' }] }).message, /sudah terkirim penuh/);
  assert.match(post(c, { action: 'potmRencana', code: 'kTS', no_po: no, baris: [{ no: 2, rencana_tgl: 'besok' }] }).message, /Tanggal estimasi baris 2 tidak sah/);
  assert.equal(post(c, { action: 'potmRencana', code: 'kTS', no_po: no, baris: [{ no: 2, rencana_tgl: '2026-12-21', rencana_ket: 'Intransit shipment 123' }] }).status, 'sebagian');
  v = get(c, { view: 'potoko', t }); assert.equal(v.po[0].baris[1].rencana_tgl, '2026-12-21'); assert.equal(v.po[0].baris[1].rencana_ket, 'Intransit shipment 123'); assert.equal(v.po[0].baris[1].tutup, false);
  // kirim sisa di tanggal lain: selesai
  const k2 = post(c, { action: 'potmKirimCatat', code: 'kTS', no_po: no, tanggal: '2026-12-21', baris: [{ no: 2, qty: 2 }] });
  assert.equal(k2.status, 'sebagian');
  // sisa 1 ditutup (loss) dengan alasan wajib
  assert.match(post(c, { action: 'potmRencana', code: 'kTS', no_po: no, baris: [{ no: 2, tutup: true }] }).message, /Tulis alasan baris 2/);
  assert.equal(post(c, { action: 'potmRencana', code: 'kTS', no_po: no, baris: [{ no: 2, tutup: true, alasan_tutup: 'Stok pabrik kosong' }] }).status, 'selesai');
  v = get(c, { view: 'potoko', t }); assert.equal(v.po[0].status, 'selesai'); assert.equal(v.po[0].baris[1].tutup, true); assert.equal(v.po[0].baris[1].alasan_tutup, 'Stok pabrik kosong'); assert.equal(v.po[0].baris[1].terkirim, 5);
  assert.match(post(c, { action: 'potmKirimCatat', code: 'kTS', no_po: no, tanggal: '2026-12-22', baris: [{ no: 2, qty: 1 }] }).message, /setelah PO dikonfirmasi/);
});

test('intransit DT ini yang belum masuk stok ikut ke halaman tim: [sku, eta, karton, shipment]; harga ikut di pemetaan produk', () => {
  const c = setup();
  c.tabs.INTRANSIT = [['dt_kode', 'shipment', 'status', 'tgl_kirim', 'eta', 'rencana', 'material', 'deskripsi', 'qty_ctn'],
    ['15241000', 'S1', 'x', '2026-12-10', '2026-12-16', '', '100', 'BANGO', 20], ['15241000', 'S2', 'x', '2026-12-10', '2026-12-20', '', '100', 'BANGO', 5], ['77700000', 'S9', 'x', '', '2026-12-16', '', '100', 'BANGO', 99], ['15241000', 'S3', 'x', '', '2026-12-18', '', '200', 'X', 0]];
  c.tabs.INTRANSIT_MASUK = [['dt_kode', 'shipment', 'oleh', 'pada'], ['15241000', 'S2', 'u', '']];
  c.tabs.HARGA_PL[0].push('h_new'); c.tabs.HARGA_PL[1].push(111000);
  const m = get(c, { view: 'potm', code: 'kTS' });
  assert.deepEqual(plain(m.intransit), [['100', '2026-12-16', 20, 'S1']], 'S2 sudah masuk stok, DT lain dan qty 0 tidak ikut');
  assert.equal(m.produk[0][4], 111000);
});

test('PO lama berstatus dikirim dibaca selesai; tab lama tanpa kolom baru dimigrasi tanpa menghilangkan data', () => {
  const c = setup(), t = buatLink(c);
  post(c, { action: 'potokoUnggah', t, baris: [B('8999999002503', 2)] });
  const hdr = c.tabs.PO_TM_BARIS[0]; c.tabs.PO_TM_BARIS[0] = hdr.slice(0, 8);   // tab versi pertama: 8 kolom
  c.tabs.PO_TM_BARIS[1] = c.tabs.PO_TM_BARIS[1].slice(0, 8);
  c.tabs.PO_TM[1][5] = 'dikirim';
  const v = get(c, { view: 'potoko', t });
  assert.equal(v.po[0].status, 'selesai'); assert.equal(v.po[0].baris[0].qty, 2); assert.equal(v.po[0].baris[0].tutup, false);
  assert.deepEqual(c.tabs.PO_TM_BARIS[0].slice(8), ['rencana_tgl', 'rencana_ket', 'tutup', 'alasan_tutup', 'harga'], 'kolom baru ditambahkan ke header');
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

test('harga berlaku: h_new bila mulai sudah lewat, h_old bila mulai di masa depan', () => {
  const c = setup();
  c.tabs.HARGA_PL[0].push('mulai', 'h_new', 'h_old'); c.tabs.HARGA_PL[1].push('2000-01-01', 111000, 99000);
  assert.equal(get(c, { view: 'potm', code: 'kTS' }).produk[0][4], 111000);
  c.tabs.HARGA_PL[1][c.tabs.HARGA_PL[1].length - 3] = '2999-01-01';
  assert.equal(get(c, { view: 'potm', code: 'kTS' }).produk[0][4], 99000);
});

test('harga dikunci saat konfirmasi: edit konfirmasi dan perubahan daftar harga sesudahnya tidak mengubahnya; pembeli tidak melihat harga', () => {
  const c = setup(), t = buatLink(c);
  c.tabs.HARGA_PL[0].push('mulai', 'h_new', 'h_old'); c.tabs.HARGA_PL[1].push('2000-01-01', 111000, 99000);
  const u = post(c, { action: 'potokoUnggah', t, file_nama: 'a.xlsx', baris: [B('8999999002503', 2)] });
  assert.equal(get(c, { view: 'potm', code: 'kTS' }).po[0].baris[0].harga, null, 'sebelum konfirmasi belum ada harga terkunci');
  assert.equal(post(c, { action: 'potmKonfirmasi', code: 'kTS', no_po: u.no_po, baris: [{ no: 1, qty_konfirm: 2 }] }).ok, true);
  assert.equal(get(c, { view: 'potm', code: 'kTS' }).po[0].baris[0].harga, 111000);
  c.tabs.HARGA_PL[1][c.tabs.HARGA_PL[1].length - 2] = 150000; // harga baru naik sesudah konfirmasi
  assert.equal(post(c, { action: 'potmKonfirmasi', code: 'kTS', no_po: u.no_po, baris: [{ no: 1, qty_konfirm: 1 }] }).ok, true);
  assert.equal(get(c, { view: 'potm', code: 'kTS' }).po[0].baris[0].harga, 111000, 'edit konfirmasi tetap harga lama');
  assert.ok(!JSON.stringify(get(c, { view: 'potoko', t })).includes('111000'));
});
