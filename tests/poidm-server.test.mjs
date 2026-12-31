// Server halaman PO IDM (Code.gs hanya menyimpan dan membaca): view=poidm, simpanPoIdm, konfirmasiKirimPo, simpanPluMap, simpanHargaIdm, simpanBarkos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { loadGs } from './helpers/load-gs.mjs';
import { buildDummy, ACCESS, PO_IDM_PROPS, witToday, shiftIso } from './dummy/dataset.mjs';
import { makeSpreadsheetApp } from './dummy/fakeSpreadsheet.mjs';

// formatDate palsu yang menghormati zona (WIT = UTC+9) dan pola yang dipakai Code.gs
function fmt(d, tz, f) {
  const x = new Date(d.getTime() + (tz === 'Asia/Jayapura' ? 9 * 3600e3 : 0)), iso = x.toISOString();
  return f.replace(/yyyy/, iso.slice(0, 4)).replace(/MM/, iso.slice(5, 7)).replace(/dd/, iso.slice(8, 10))
    .replace(/HH/, iso.slice(11, 13)).replace(/mm/, iso.slice(14, 16)).replace(/ss/, iso.slice(17, 19))
    .replace(/XXX/, tz === 'Asia/Jayapura' ? '+09:00' : 'Z').replace(/'/g, '');
}
function server(ds = buildDummy(), props = PO_IDM_PROPS) {
  const ctx = loadGs({ SpreadsheetApp: makeSpreadsheetApp(ds), props, globals: { Session: { getScriptTimeZone: () => 'Asia/Jayapura' } } });
  ctx.Utilities.formatDate = fmt;
  let tick = 0; ctx.__tick = () => tick++;   // pada unik per konfirmasi: jam palsu maju satu detik tiap panggilan Date()
  return ctx;
}
const get = (ctx, parameter) => JSON.parse(ctx.doGet({ parameter }).getContent());
const post = (ctx, body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent());
const SRG = ACCESS.srg, TMK = ACCESS.tmk, PUSAT = ACCESS.pusat;
const tab = (ds, n) => ds.pusat[n];
const noCodes = obj => { const s = JSON.stringify(obj); Object.values(ACCESS).forEach(c => assert.ok(!s.includes(c), 'kode akses bocor: ' + c)); };

const poRec = (no, o = {}) => Object.assign({
  no_po: no, tgl_po: witToday(), tgl_expired: shiftIso(witToday(), 5), div: 'DUMMY', top: 14, krm_ke: 'GUDANG SRG', total: 1000,
  lines: [{ plu: '20000001', barcode_po: '8990000000011', nama: 'BARANG X', isi: 12, qty_ctn: 2, fr: 0, hrg_sat: 500, diskon: 0, disc_rinci: '', ppn: 55, jumlah: 1000 }],
}, o);

test('view=poidm kode srg: hanya DT sendiri, bentuk respons lengkap', () => {
  const r = get(server(), { code: SRG, view: 'poidm' });
  assert.equal(r.mode, 'poidm'); assert.equal(r.peran, 'dt');
  assert.deepEqual(r.dt, { kode: 'D02', nama: 'Dummy Sorong' }); assert.deepEqual(r.dts, []);
  ['po', 'kirim', 'stok', 'skuBc', 'harga', 'pluMap', 'barkos', 'today', 'stokTanggal'].forEach(k => assert.ok(k in r, 'kunci ' + k));
  assert.equal(r.today, witToday());
  assert.equal(r.po.length, 3); assert.ok(r.po.every(p => p.dt_kode === 'D02' && Array.isArray(p.lines) && p.lines.length));
  assert.equal(typeof r.po[0].top, 'number'); assert.equal(typeof r.po[0].lines[0].qty_ctn, 'number');
  assert.ok(r.stok.length > 0 && r.stok[0].length === 5 && r.stok.every(x => x.slice(1).every(Number.isFinite)));
  assert.equal(r.stokTanggal, '2026-11-16');
  assert.equal(r.harga.length, 4); assert.equal(typeof r.harga[0][4], 'number');
  assert.ok(Object.keys(r.skuBc).length >= r.stok.length);
  assert.equal(r.barkos.minggu, 47); assert.equal(r.barkos.rows.length, 4); assert.equal(r.barkos.rows[3].lama, null);
  noCodes(r);
});

test('view=poidm kode pusat: dts berisi DT berhak, dt boleh dipilih, dt tidak berhak ditolak', () => {
  const ctx = server();
  const r = get(ctx, { code: PUSAT, view: 'poidm' });
  assert.equal(r.peran, 'pusat'); assert.deepEqual(r.dts, [{ kode: 'D02', nama: 'Dummy Sorong' }]); assert.equal(r.dt.kode, 'D02');
  assert.equal(get(ctx, { code: PUSAT, view: 'poidm', dt: 'D02' }).po.length, 3);
  assert.equal(get(ctx, { code: PUSAT, view: 'poidm', dt: 'D01' }).error, 'forbidden');
  noCodes(r);
});

test('view=poidm kode tmk (tidak berhak): forbidden; PO_IDM_DTS kosong: forbidden untuk dt', () => {
  const r = get(server(), { code: TMK, view: 'poidm' });
  assert.equal(r.error, 'forbidden'); assert.equal(r.message, 'Halaman ini belum tersedia untuk DT Anda.');
  assert.equal(get(server(buildDummy(), {}), { code: SRG, view: 'poidm' }).error, 'forbidden');
  assert.equal(get(server(), { code: 'salah', view: 'poidm' }).error, 'invalid_code');
});

test('view=poidm: PO expired lebih dari 60 hari tidak dikirim; kirim terbaru per PO, batal ikut', () => {
  const ds = buildDummy(), t = witToday();
  tab(ds, 'PO_IDM').push(['RHBQ90009', 'D02', 'Z', shiftIso(t, -80), shiftIso(t, -61), 'D', 14, 'G', 10, 'x', 'dt:D02']);
  tab(ds, 'PO_IDM_DTL').push(['RHBQ90009', '20000001', 'b', 'n', 12, 1, 0, 10, 0, '', 1, 10]);
  tab(ds, 'PO_IDM').push(['RHBQ90008', 'D02', 'Z', shiftIso(t, -70), shiftIso(t, -60), 'D', 14, 'G', 10, 'x', 'dt:D02']);
  tab(ds, 'PO_IDM_DTL').push(['RHBQ90008', '20000001', 'b', 'n', 12, 1, 0, 10, 0, '', 1, 10]);
  tab(ds, 'PO_IDM_KIRIM').push(['RHBQ90001', '20000001', '1', 'sebagian', 'dt:D02', '2026-11-20T08:00:00+09:00'], ['RHBQ90001', '20000002', '0', 'sebagian', 'dt:D02', '2026-11-20T08:00:00+09:00'],
    ['RHBQ90001', '20000001', '2', 'lengkap', 'dt:D02', '2026-11-21T08:00:00+09:00'], ['RHBQ90001', '20000002', '2', 'lengkap', 'dt:D02', '2026-11-21T08:00:00+09:00'],
    ['RHBQ90002', '', '', 'batal', 'pusat:', '2026-11-22T08:00:00+09:00']);
  const r = get(server(ds), { code: SRG, view: 'poidm' }), nos = r.po.map(p => p.no_po);
  assert.ok(!nos.includes('RHBQ90009')); assert.ok(nos.includes('RHBQ90008'));
  assert.deepEqual(r.kirim.RHBQ90001, { mode: 'lengkap', oleh: 'dt:D02', pada: '2026-11-21T08:00:00+09:00', edit: 1, lines: { '20000001': 2, '20000002': 2 } });
  assert.equal(r.kirim.RHBQ90002.mode, 'batal'); assert.deepEqual(r.kirim.RHBQ90002.lines, {});
  assert.ok(!('RHBQ90003' in r.kirim));
});

test('dummy: ringkas lengkap 1 kurang 1 expired 1', () => {
  const ctxC = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../assets/po-calc.js', import.meta.url), 'utf8'), ctxC);
  const C = ctxC.window.MHPoCalc;
  const resp = get(server(), { code: SRG, view: 'poidm' });
  const view = C.allocate(JSON.parse(JSON.stringify(resp)), resp.today), s = JSON.parse(JSON.stringify(C.ringkas(view)));
  assert.equal(s.lengkap, 1); assert.equal(s.kurang, 1); assert.equal(s.expiredBelum, 1);
  const st = Object.fromEntries(view.po.map(p => [p.no_po, p.status]));
  assert.deepEqual(st, { RHBQ90001: 'lengkap', RHBQ90002: 'kurang', RHBQ90003: 'expired_belum' });
  assert.equal(s.hargaBeda, 1);
  const c = view.po.find(p => p.no_po === 'RHBQ90003');
  assert.ok(c.lines.some(l => l.harga.status === 'po_tinggi') && c.lines.some(l => l.res.sumber === 'none'));
  assert.deepEqual(view.po.find(p => p.no_po === 'RHBQ90001').lines.map(l => l.harga.status), ['sesuai', 'sesuai']);
  const kat = C.barkosMatch(JSON.parse(JSON.stringify(resp)), view).map(x => x.kategori).sort();
  assert.deepEqual(kat, ['belum_map', 'email', 'penuhi', 'stok_kosong']);
  for (const p of resp.po) assert.match(p.no_po, /^[A-Z0-9]{4}\d{5}$/);
});

test('simpanPoIdm melewati no_po yang sudah ada', () => {
  const ds = buildDummy(), ctx = server(ds), n0 = tab(ds, 'PO_IDM').length, l0 = tab(ds, 'PO_IDM_DTL').length;
  const r = post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'ZIP1', po: [poRec('RHBQ90001'), poRec('RHBQ90010')] });
  assert.deepEqual(r, { ok: true, baru: 1, sudahAda: 1, ditolak: [] });
  assert.equal(tab(ds, 'PO_IDM').length, n0 + 1); assert.equal(tab(ds, 'PO_IDM_DTL').length, l0 + 1);
  const row = tab(ds, 'PO_IDM').at(-1);
  assert.equal(row[0], 'RHBQ90010'); assert.equal(row[1], 'D02'); assert.equal(row[2], 'ZIP1'); assert.equal(row[10], 'dt:D02');
  const r2 = post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'ZIP1', po: [poRec('RHBQ90010'), poRec('RHBQ90010')] });
  assert.equal(r2.baru, 0); assert.equal(r2.sudahAda, 2); assert.equal(tab(ds, 'PO_IDM').length, n0 + 1);
  assert.ok(get(ctx, { code: SRG, view: 'poidm' }).po.some(p => p.no_po === 'RHBQ90010'));
  assert.ok(!JSON.stringify(tab(ds, 'PO_IDM')).includes('dummy-'));
});

test('simpanPoIdm menerima no_po apa adanya dari file (tanpa aturan format), hanya yang kosong ditolak', () => {
  const ds = buildDummy(), ctx = server(ds);
  const r = post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: [poRec('1HCQ90001'), poRec('hcq-2/x'), poRec(' TRIM90003 '), poRec('  ')] });
  assert.equal(r.baru, 3); assert.deepEqual(r.ditolak, ['  ']);
  assert.ok(tab(ds, 'PO_IDM').some(x => x[0] === 'TRIM90003'));
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'hcq-2/x', mode: 'lengkap' }).ok, true);
});

test('simpanPoIdm: pusat menulis ke DT pilihan dengan oleh pusat:', () => {
  const ds = buildDummy(), ctx = server(ds);
  assert.equal(post(ctx, { action: 'simpanPoIdm', code: PUSAT, dt: 'D02', kodeZip: 'Z', po: [poRec('RHBQ90011')] }).baru, 1);
  assert.equal(tab(ds, 'PO_IDM').at(-1)[10], 'pusat:');
  assert.equal(post(ctx, { action: 'simpanPoIdm', code: PUSAT, dt: 'D01', kodeZip: 'Z', po: [poRec('RHBQ90012')] }).error, 'forbidden');
  assert.equal(post(ctx, { action: 'simpanPoIdm', code: TMK, kodeZip: 'Z', po: [poRec('RHBQ90012')] }).error, 'forbidden');
});

test('simpanPoIdm menolak no_po rusak dan angka negatif', () => {
  const ds = buildDummy(), ctx = server(ds), n0 = tab(ds, 'PO_IDM').length;
  const neg = poRec('RHBQ90020'); neg.lines[0].qty_ctn = -1;
  const nan = poRec('RHBQ90021'); nan.lines[0].hrg_sat = 'abc';
  const tgl = poRec('RHBQ90022', { tgl_expired: '2026-13-40' });
  const kosong = poRec('RHBQ90023', { lines: [] });
  const r = post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: [poRec(''), neg, nan, tgl, kosong, poRec('RHBQ90024')] });
  assert.equal(r.baru, 1); assert.equal(r.sudahAda, 0);
  assert.deepEqual(r.ditolak, ['', 'RHBQ90020', 'RHBQ90021', 'RHBQ90022', 'RHBQ90023']);
  assert.equal(tab(ds, 'PO_IDM').length, n0 + 1);
  assert.equal(post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: [] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: Array.from({ length: 301 }, (_, i) => poRec('RHBQ' + String(10000 + i))) }).error, 'bad_request');
});

test('konfirmasiKirimPo: lengkap ok, oleh tanpa kode akses, terbaru yang berlaku', () => {
  const ds = buildDummy(), ctx = server(ds);
  assert.deepEqual(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'lengkap' }), { ok: true });
  const rows = tab(ds, 'PO_IDM_KIRIM').slice(1);
  assert.equal(rows.length, 2); assert.ok(rows.every(r => r[0] === 'RHBQ90001' && r[3] === 'lengkap' && r[4] === 'dt:D02' && r[5].length >= 10));
  noCodes(tab(ds, 'PO_IDM_KIRIM'));
  let g = get(ctx, { code: SRG, view: 'poidm' });
  assert.equal(g.kirim.RHBQ90001.mode, 'lengkap'); assert.equal(Object.keys(g.kirim.RHBQ90001.lines).length, 2);
  // pusat membatalkan, lalu dt konfirmasi ulang sebagian: yang terbaru berlaku
  let t = 0; ctx.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + (++t) * 60000); } };
  assert.deepEqual(post(ctx, { action: 'konfirmasiKirimPo', code: PUSAT, dt: 'D02', no_po: 'RHBQ90001', mode: 'batal' }), { ok: true });
  g = get(ctx, { code: SRG, view: 'poidm' });
  assert.equal(g.kirim.RHBQ90001.mode, 'batal'); assert.equal(g.kirim.RHBQ90001.oleh, 'pusat:');
  const lines = g.po.find(p => p.no_po === 'RHBQ90001').lines;
  assert.deepEqual(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'sebagian', lines: lines.map((l, i) => ({ plu: l.plu, qty: i ? 0 : 1 })) }), { ok: true });
  g = get(ctx, { code: SRG, view: 'poidm' });
  assert.equal(g.kirim.RHBQ90001.mode, 'sebagian'); assert.deepEqual(g.kirim.RHBQ90001.lines, { [lines[0].plu]: 1, [lines[1].plu]: 0 });
  // riwayat ditambah di bawah, baris lama tidak diubah: 2 lengkap, 1 batal, 2 sebagian
  const all = tab(ds, 'PO_IDM_KIRIM');
  assert.equal(all.length, 6); assert.deepEqual(all.slice(1).map(r => r[3]), ['lengkap', 'lengkap', 'batal', 'sebagian', 'sebagian']);
});
test('konfirmasiKirimPo: tab kirim kosong diberi header, lalu baris ditambah', () => {
  const ds = buildDummy(); ds.pusat.PO_IDM_KIRIM.length = 0;
  const ctx = server(ds);
  assert.deepEqual(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'lengkap' }), { ok: true });
  const t = tab(ds, 'PO_IDM_KIRIM');
  assert.equal(t[0][0], 'no_po'); assert.equal(t.length, 3);
});

test('konfirmasiKirimPo sebagian: qty melebihi PO, bukan angka, plu kurang atau asing -> bad_request', () => {
  const ds = buildDummy(), ctx = server(ds);
  const lines = get(ctx, { code: SRG, view: 'poidm' }).po.find(p => p.no_po === 'RHBQ90001').lines;
  const mk = f => post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'sebagian', lines: lines.map(f) });
  assert.equal(mk(l => ({ plu: l.plu, qty: l.qty_ctn + 1 })).error, 'bad_request');
  assert.equal(mk(l => ({ plu: l.plu, qty: 'abc' })).error, 'bad_request');
  assert.equal(mk(l => ({ plu: l.plu, qty: 0.5 })).error, 'bad_request');
  assert.equal(mk(l => ({ plu: l.plu, qty: -1 })).error, 'bad_request');
  assert.equal(mk(l => ({ plu: '12345678', qty: 0 })).error, 'bad_request');
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'sebagian', lines: [{ plu: lines[0].plu, qty: 0 }] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'aneh' }).error, 'bad_request');
  assert.equal(tab(ds, 'PO_IDM_KIRIM').length, 1);
});

test('konfirmasiKirimPo: PO DT lain forbidden, batal oleh dt forbidden', () => {
  const ds = buildDummy(), ctx = server(ds), t = witToday();
  tab(ds, 'PO_IDM').push(['RHBQ90030', 'D01', 'Z', t, shiftIso(t, 5), 'D', 14, 'G', 10, 'x', 'dt:D01']);
  tab(ds, 'PO_IDM_DTL').push(['RHBQ90030', '20000001', 'b', 'n', 12, 1, 0, 10, 0, '', 1, 10]);
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90030', mode: 'lengkap' }).error, 'forbidden');
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: PUSAT, dt: 'D02', no_po: 'RHBQ90030', mode: 'lengkap' }).error, 'forbidden');
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'batal' }).error, 'forbidden');
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: TMK, no_po: 'RHBQ90001', mode: 'lengkap' }).error, 'forbidden');
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ99999', mode: 'lengkap' }).error, 'bad_request');
  assert.equal(tab(ds, 'PO_IDM_KIRIM').length, 1);
});

test('simpanPluMap dan simpanHargaIdm: dt forbidden, pusat mengganti total', () => {
  const ds = buildDummy(), ctx = server(ds);
  const map = [['20000009', '8990000000099', 'M1', 'Barang baru']];
  assert.equal(post(ctx, { action: 'simpanPluMap', code: SRG, rows: map }).error, 'forbidden');
  assert.equal(post(ctx, { action: 'simpanHargaIdm', code: SRG, tanggal: '2026-11-27', rows: [['S', 'B', 12, '2026-11-01', 100]] }).error, 'forbidden');
  assert.equal(tab(ds, 'PLU_MAP').length, 6);
  assert.deepEqual(post(ctx, { action: 'simpanPluMap', code: PUSAT, rows: map }), { ok: true, rows: 1, dariWeb: 0 });
  assert.equal(tab(ds, 'PLU_MAP').length, 2); assert.equal(tab(ds, 'PLU_MAP')[1][0], '20000009');
  assert.deepEqual(post(ctx, { action: 'simpanHargaIdm', code: PUSAT, tanggal: '2026-11-27', rows: [['S1', 'B1', 12, '2026-11-01', 123456.5], ['S2', 'B2', 24, '2026-11-01', 200]] }), { ok: true, rows: 2 });
  assert.equal(tab(ds, 'HARGA_IDM').length, 3); assert.equal(tab(ds, 'HARGA_IDM')[1][5], '2026-11-27');
  const g = get(ctx, { code: SRG, view: 'poidm' });
  assert.deepEqual(g.pluMap.map(r => r.slice(0, 3)), [['20000009', '8990000000099', 'uli']]); assert.deepEqual(g.harga[0], ['S1', 'B1', 12, '2026-11-01', 123456.5]);
  assert.equal(g.skuBc.S1, 'B1');
  // validasi
  assert.equal(post(ctx, { action: 'simpanPluMap', code: PUSAT, rows: [] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanPluMap', code: PUSAT, rows: [['12', 'B']] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanHargaIdm', code: PUSAT, tanggal: 'x', rows: [['S1', 'B1', 12, '2026-11-01', 1]] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanHargaIdm', code: PUSAT, tanggal: '2026-11-27', rows: [['S1', 'B1', 12, '2026-11-01', -1]] }).error, 'bad_request');
  assert.equal(tab(ds, 'HARGA_IDM').length, 3);
});

test('simpanBarkos menimpa minggu yang sama, minggu lain tetap', () => {
  const ds = buildDummy(), ctx = server(ds);
  const row = (plu, o = {}) => Object.assign({ cab: 'SON', plu, desc: 'D', barcode: '8990000000099', stock_oh: 1, stock_it: 2, remarks_cf: 'ok', lama: 7 }, o);
  assert.equal(post(ctx, { action: 'simpanBarkos', code: TMK, minggu: 47, rows: [row('20000001')] }).error, 'forbidden');
  assert.deepEqual(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 47, rows: [row('20000001'), row('20000002', { lama: null })] }), { ok: true, rows: 2 });
  let g = get(ctx, { code: SRG, view: 'poidm' });
  assert.equal(g.barkos.minggu, 47); assert.deepEqual(g.barkos.rows.map(r => r.plu), ['20000001', '20000002']); assert.equal(g.barkos.rows[1].lama, null);
  assert.equal(g.barkos.rows[0].stock_it, 2);
  assert.equal(post(ctx, { action: 'simpanBarkos', code: PUSAT, dt: 'D02', minggu: 48, rows: [row('20000003')] }).ok, true);
  g = get(ctx, { code: SRG, view: 'poidm' });
  assert.equal(g.barkos.minggu, 48); assert.deepEqual(g.barkos.rows.map(r => r.plu), ['20000003']);
  assert.equal(tab(ds, 'BARKOS').filter(r => String(r[0]) === '47').length, 2);
  assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 0, rows: [row('20000001')] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 48, rows: [row('x')] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 48, rows: Array.from({ length: 2001 }, () => row('20000001')) }).error, 'bad_request');
});

test('barkos terbaru dipilih dari waktu unggah, bukan nomor minggu', () => {
  const ds = buildDummy(), ctx = server(ds);
  let t = 0; ctx.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + 2 * 86400000 + (++t) * 60000); } };
  const row = plu => ({ cab: 'SON', plu, desc: 'D', barcode: '8990000000099', stock_oh: 1, stock_it: 2, remarks_cf: '', lama: 1 });
  assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 52, rows: [row('20000001')] }).ok, true);
  assert.equal(get(ctx, { code: SRG, view: 'poidm' }).barkos.minggu, 52);
  assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 1, rows: [row('20000002')] }).ok, true);
  const g = get(ctx, { code: SRG, view: 'poidm' });
  assert.equal(g.barkos.minggu, 1); assert.deepEqual(g.barkos.rows.map(r => r.plu), ['20000002']);
});

test('konfirmasiKirimPo kosong: hanya PO lewat expired, semua PLU qty 0, terbaca sebagai mode kosong', () => {
  const ds = buildDummy(), ctx = server(ds);
  const aktif = post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'kosong' });
  assert.equal(aktif.error, 'bad_request'); assert.match(aktif.message, /belum lewat tanggal expired/);
  assert.deepEqual(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90003', mode: 'kosong' }), { ok: true });
  const g = get(ctx, { code: SRG, view: 'poidm' }).kirim.RHBQ90003;
  assert.equal(g.mode, 'kosong'); assert.ok(Object.values(g.lines).length >= 1 && Object.values(g.lines).every(q => q === 0));
  noCodes(tab(ds, 'PO_IDM_KIRIM'));
});

test('petakanPlu: DT memetakan PLU, menandai non ULI, membatalkan; unggah master menyimpan baris dari web', () => {
  const ds = buildDummy(), ctx = server(ds);
  const pm = (code, b) => post(ctx, Object.assign({ action: 'petakanPlu', code }, b));
  assert.equal(pm(TMK, { plu: '30000001', jenis: 'non_uli' }).error, 'forbidden');
  assert.equal(pm(SRG, { plu: '30000001', jenis: 'uli' }).error, 'bad_request', 'barcode wajib');
  assert.equal(pm(SRG, { plu: '', jenis: 'non_uli' }).error, 'bad_request');
  assert.equal(pm(SRG, { plu: '30000001', jenis: 'x' }).error, 'bad_request');
  assert.deepEqual(pm(SRG, { plu: '30000001', jenis: 'uli', barcode: '8990000000301', sku: 'SKU301', nama: 'BARANG ULI BARU' }), { ok: true, plu: '30000001', jenis: 'uli' });
  assert.deepEqual(pm(SRG, { plu: '30000002', jenis: 'non_uli', nama: 'ROTI LAIN' }), { ok: true, plu: '30000002', jenis: 'non_uli' });
  let g = get(ctx, { code: SRG, view: 'poidm' });
  assert.deepEqual(g.pluMap.filter(r => r[0] >= '3').map(r => r.slice(0, 6)), [['30000001', '8990000000301', 'uli', 'BARANG ULI BARU', 'SKU301', 'dt:D02'], ['30000002', '', 'non_uli', 'ROTI LAIN', '', 'dt:D02']]);
  assert.match(g.pluMap.find(r => r[0] === '30000001')[6], /^\d{4}-\d{2}-\d{2}T/);
  const row = tab(ds, 'PLU_MAP').find(r => r[0] === '30000001');
  assert.deepEqual([row[2], row[3], row[5], row[6]], ['SKU301', 'BARANG ULI BARU', 'uli', 'dt:D02']);
  // PLU yang sudah ULI tidak boleh ditandai non ULI; non ULI lalu dipetakan ULI menghapus tandanya
  assert.equal(pm(SRG, { plu: '30000001', jenis: 'non_uli' }).error, 'bad_request');
  // unggah master (pusat) yang tidak memuat PLU web: baris web tetap; PLU yang ada di file menang
  const r = post(ctx, { action: 'simpanPluMap', code: PUSAT, rows: [['20000009', '8990000000099', 'M1', 'Barang baru'], ['30000001', '8990000000999', 'M2', 'Dari file']] });
  assert.deepEqual(r, { ok: true, rows: 2, dariWeb: 1 });
  g = get(ctx, { code: SRG, view: 'poidm' });
  assert.deepEqual(g.pluMap.map(r => r.slice(0, 4)), [['20000009', '8990000000099', 'uli', 'Barang baru'], ['30000001', '8990000000999', 'uli', 'Dari file'], ['30000002', '', 'non_uli', 'ROTI LAIN']]);
  assert.deepEqual(g.pluMap.map(r => r[5]), ['', '', 'dt:D02'], 'baris file master bukan tanda manual');
  assert.deepEqual(pm(PUSAT, { dt: 'D02', plu: '30000002', jenis: 'batal' }), { ok: true, plu: '30000002', jenis: 'batal' });
  assert.ok(!get(ctx, { code: SRG, view: 'poidm' }).pluMap.some(r => r[0] === '30000002'));
  noCodes(tab(ds, 'PLU_MAP'));
});

test('petakanPlu massal: banyak PLU non ULI sekaligus, PLU yang sudah ULI dilewati', () => {
  const ds = buildDummy(), ctx = server(ds);
  const pm = b => post(ctx, Object.assign({ action: 'petakanPlu', code: SRG }, b));
  assert.equal(pm({ plu: '30000001', jenis: 'uli', barcode: '8990000000301' }).ok, true);
  const r = pm({ jenis: 'non_uli', items: [{ plu: '30000002', nama: 'ROTI A' }, { plu: '30000003', nama: 'ROTI B' }, { plu: '30000001', nama: 'X' }] });
  assert.deepEqual(r, { ok: true, jenis: 'non_uli', n: 2, dilewati: ['30000001'] });
  const g = get(ctx, { code: SRG, view: 'poidm' }).pluMap;
  assert.deepEqual(g.filter(x => x[2] === 'non_uli').map(x => [x[0], x[3]]), [['30000002', 'ROTI A'], ['30000003', 'ROTI B']]);
  assert.deepEqual(g.find(x => x[0] === '30000001').slice(0, 3), ['30000001', '8990000000301', 'uli']);
  assert.equal(pm({ jenis: 'non_uli', items: [] }).error, 'bad_request');
  assert.equal(pm({ jenis: 'uli', items: [{ plu: '1' }] }).error, 'bad_request');
  assert.equal(pm({ jenis: 'non_uli', items: Array.from({ length: 501 }, (_, i) => ({ plu: 'P' + i })) }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'petakanPlu', code: TMK, jenis: 'non_uli', items: [{ plu: '9' }] }).error, 'forbidden');
});

test('edit konfirmasi kirim: konfirmasi ulang menggantikan yang lama dan dihitung sebagai edit', () => {
  const ds = buildDummy(), ctx = server(ds);
  const f0 = ctx.Utilities.formatDate; let n = 0;   // jam palsu: tiap stempel waktu konfirmasi maju 1 detik
  ctx.Utilities.formatDate = (d, tz, p) => f0(/HH/.test(p) ? new Date(d.getTime() + 1000 * n++) : d, tz, p);
  assert.equal(post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: [poRec('EDIT00001')] }).baru, 1);
  const k = () => get(ctx, { code: SRG, view: 'poidm' }).kirim.EDIT00001;
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'EDIT00001', mode: 'lengkap' }).ok, true);
  assert.equal(k().edit, 0); assert.equal(k().mode, 'lengkap');
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'EDIT00001', mode: 'sebagian', lines: [{ plu: '20000001', qty: 1 }] }).ok, true);
  assert.equal(k().edit, 1); assert.equal(k().mode, 'sebagian'); assert.equal(k().lines['20000001'], 1);
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'EDIT00001', mode: 'lengkap' }).ok, true);
  assert.equal(k().edit, 2); assert.equal(k().mode, 'lengkap');
});

test('tandaiJenisPo: DT menandai jenis PO miliknya, batal menghapus; PO DT lain dan jenis asing ditolak', () => {
  const ds = buildDummy({ poToday: witToday() }), ctx = server(ds);
  const tj = (b, code = SRG) => post(ctx, Object.assign({ action: 'tandaiJenisPo', code }, b));
  const nos = get(ctx, { code: SRG, view: 'poidm' }).po.map(p => p.no_po);
  assert.ok(nos.length >= 2);
  assert.deepEqual(tj({ items: [nos[0], nos[1], nos[0]], jenis: 'cmo' }), { ok: true, jenis: 'cmo', n: 2 });
  assert.deepEqual(get(ctx, { code: SRG, view: 'poidm' }).jenis, { [nos[0]]: 'cmo', [nos[1]]: 'cmo' });
  assert.equal(tj({ items: [nos[0]], jenis: 'lain' }).ok, true);            // tanda baru menggantikan, tidak dobel
  assert.equal(tab(ds, 'PO_IDM_JENIS').length, 3);
  assert.ok(tab(ds, 'PO_IDM_JENIS').slice(1).every(r => r[3] === 'dt:D02'));
  assert.equal(tj({ items: [nos[1]], jenis: 'batal' }).ok, true);
  assert.deepEqual(get(ctx, { code: SRG, view: 'poidm' }).jenis, { [nos[0]]: 'lain' });
  assert.equal(tj({ items: [nos[1]], jenis: 'reguler', dt: 'D02' }, PUSAT).ok, true);   // pusat boleh, dengan dt
  assert.equal(get(ctx, { code: SRG, view: 'poidm' }).jenis[nos[1]], 'reguler');
  assert.equal(tj({ items: ['TIDAKADA1'], jenis: 'cmo' }).error, 'forbidden');
  assert.equal(tj({ items: [nos[0]], jenis: 'promo' }).error, 'bad_request');
  assert.equal(tj({ items: [], jenis: 'cmo' }).error, 'bad_request');
  assert.equal(tj({ items: [''], jenis: 'cmo' }).error, 'bad_request');
  assert.equal(tj({ items: [nos[0]], jenis: 'cmo' }, TMK).error, 'forbidden');
  noCodes(tab(ds, 'PO_IDM_JENIS'));
});

test('barkosHist: urut waktu unggah (W52 lalu W1), maks 12 minggu, PLU per minggu', () => {
  const ds = buildDummy(), ctx = server(ds);
  let t = 0; ctx.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(Date.now() + 2 * 86400000 + (++t) * 60000); } };
  const row = plu => ({ cab: 'SON', plu, desc: 'D', barcode: '', stock_oh: 0, stock_it: 0, remarks_cf: 'In-transit', lama: 1 });
  assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 52, rows: [row('20000001'), row('20000002')] }).ok, true);
  assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 1, rows: [row('20000001')] }).ok, true);
  let h = get(ctx, { code: SRG, view: 'poidm' }).barkosHist;
  assert.deepEqual(h.map(x => x.minggu), [47, 52, 1]);
  assert.deepEqual(h[1].plu, ['20000001', '20000002']);
  for (let m = 2; m <= 12; m++) assert.equal(post(ctx, { action: 'simpanBarkos', code: SRG, minggu: m, rows: [row('20000001')] }).ok, true);
  h = get(ctx, { code: SRG, view: 'poidm' }).barkosHist;
  assert.equal(h.length, 12); assert.equal(h[0].minggu, 1); assert.equal(h[11].minggu, 12);
});

test('simpanItemAktif: hanya pusat, ganti total; view=poidm mengirim itemAktif dan jualMgg', () => {
  const ds = buildDummy(), ctx = server(ds);
  const it = (plu, o = {}) => Object.assign({ plu, deskripsi: 'BARANG ' + plu, status: 'Y', frac: '12/CTN', supplier: '', barcode: '8990000000011' }, o);
  assert.equal(post(ctx, { action: 'simpanItemAktif', code: SRG, rows: [it('20000001')] }).error, 'forbidden');
  assert.equal(post(ctx, { action: 'simpanItemAktif', code: PUSAT, rows: [it('123')] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanItemAktif', code: PUSAT, rows: [] }).error, 'bad_request');
  assert.equal(get(ctx, { code: SRG, view: 'poidm' }).itemAktif.length, 0);
  assert.deepEqual(post(ctx, { action: 'simpanItemAktif', code: PUSAT, rows: [it('20000001'), it('20000002', { status: 'n' }), it('20000003', { status: '' })] }), { ok: true, rows: 3 });
  assert.deepEqual(post(ctx, { action: 'simpanItemAktif', code: PUSAT, rows: [it('20000001'), it('20000002', { status: 'n' })] }), { ok: true, rows: 2 });
  const r = get(ctx, { code: SRG, view: 'poidm' });
  assert.deepEqual(r.itemAktif, [['20000001', 'BARANG 20000001', 'Y', '12/CTN', '', '8990000000011'], ['20000002', 'BARANG 20000002', 'N', '12/CTN', '', '8990000000011']]);
  const skus = Object.keys(r.jualMgg);
  assert.ok(skus.length > 0, 'jualMgg terisi');
  assert.ok(skus.every(k => typeof r.jualMgg[k] === 'number' && r.jualMgg[k] > 0));
  // Januari tahun berjalan s.d. bulan tertutup terakhir (bulan sebelum today), dipotong ke bulan terakhir JUAL_SKU dummy (2026-10)
  const y = +r.today.slice(0, 4), m = +r.today.slice(5, 7), tutup = m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0');
  assert.equal(r.jualPeriode.tutup, tutup); assert.equal(r.jualPeriode.dari, tutup.slice(0, 4) + '-01');
  assert.ok(r.jualPeriode.sampai <= tutup && r.jualPeriode.sampai <= '2026-10');
  assert.ok(!('hierList' in r), 'hierarki hanya untuk halaman stok');
  const st = get(ctx, { code: SRG, view: 'poidm', hal: 'stok' });
  assert.ok(Array.isArray(st.hierList) && typeof st.hierSku === 'object', 'hal=stok: hierarki');
  assert.ok(!st.ringkasError, st.ringkasError);
  if (st.idmOmzet) { assert.ok(Array.isArray(st.idmOmzet.rows)); assert.equal(st.idmOmzet.tutup, tutup); }
  noCodes(st);
  noCodes(r);
});

test('hal=stok: omzet toko IDM per brand Januari s.d. bulan penuh terakhir, hierarki dari GS_KAT_PRODUK', () => {
  const ds = buildDummy(), P = ds.pusat;
  P.GS_TOKO.push(['2026-11-01', 'D02', 'Dummy Sorong', '9990001', 'DC IDM DUMMY', 'LOCAL MINIS', '', '', 'aktif']);
  P.GS_KAT_BULAN.push(['2026-01', 'D02', '9990001', 'FOODS', 'SAUS', 'MEREK A', 1000], ['2026-02', 'D02', '9990001', 'FOODS', 'SAUS', 'MEREK A', 500],
    ['2026-02', 'D02', '9990001', 'HOME CARE', 'FABRIC', 'MEREK B', 500], ['2025-12', 'D02', '9990001', 'FOODS', 'SAUS', 'MEREK A', 9999]);
  P.GS_KAT_PRODUK.push(['SKUX1', 'SAUS', 'MEREK A', 'FOODS']);
  const ctx = server(ds);
  assert.equal(post(ctx, { action: 'simpanItemAktif', code: PUSAT, rows: [{ plu: '20000001', deskripsi: 'X', status: 'Y', frac: '', supplier: '', barcode: '' }] }).ok, true);
  const r = get(ctx, { code: SRG, view: 'poidm', hal: 'stok' });
  assert.ok(!r.ringkasError, r.ringkasError);
  assert.deepEqual(r.hierList[r.hierSku.SKUX1], ['FOODS', 'SAUS', 'MEREK A']);
  const o = r.idmOmzet;
  assert.deepEqual(o.toko, ['DC IDM DUMMY']); assert.equal(o.dari.slice(5), '01');
  const a = o.rows.find(x => x[2] === 'MEREK A'), b = o.rows.find(x => x[2] === 'MEREK B');
  assert.equal(a[3], 1500, 'Des tahun lalu tidak dihitung'); assert.equal(b[3], 500);
});

test('intransit: simpan per DT, centang sudah masuk bersama, unggah ulang membersihkan centang lama', () => {
  const ds = buildDummy(), ctx = server(ds);
  const row = (shipment, material, qty_ctn, o = {}) => Object.assign({ shipment, status: 'In-Transit', tgl_kirim: '2026-11-20', eta: '2026-12-10', rencana: 'Plan Unload 10/12', material, deskripsi: 'BARANG DUMMY', qty_ctn }, o);
  assert.equal(get(ctx, { code: SRG, view: 'poidm' }).intransit, null);
  assert.equal(post(ctx, { action: 'simpanIntransit', code: TMK, rows: [row('4500000001', '700001', 3)] }).error, 'forbidden');
  assert.deepEqual(post(ctx, { action: 'simpanIntransit', code: SRG, rows: [row('4500000001', '700001', 3), row('4500000001', '700011', 2), row('4500000002', '700001', 5, { status: 'Detention at Port' })] }), { ok: true, rows: 3, shipments: 2 });
  let it = get(ctx, { code: SRG, view: 'poidm' }).intransit;
  assert.deepEqual(it.shipments.map(s => [s[0], s[1], s[5], s[6]]), [['4500000001', 'In-Transit', 5, false], ['4500000002', 'Detention at Port', 5, false]]);
  assert.equal(it.shipments[0][3], '2026-12-10'); assert.equal(it.rows.length, 3);
  assert.deepEqual(post(ctx, { action: 'tandaiIntransit', code: SRG, shipment: '4500000002', masuk: true }), { ok: true });
  assert.deepEqual(post(ctx, { action: 'tandaiIntransit', code: SRG, shipment: '4500000002', masuk: true }), { ok: true });
  assert.equal(tab(ds, 'INTRANSIT_MASUK').filter(r => r[0] === 'D02').length, 1, 'tidak dobel');
  assert.equal(get(ctx, { code: SRG, view: 'poidm' }).intransit.shipments[1][6], true);
  assert.equal(post(ctx, { action: 'tandaiIntransit', code: SRG, shipment: '4599999999', masuk: true }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'tandaiIntransit', code: SRG, shipment: '4500000001', masuk: 'ya' }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'tandaiIntransit', code: SRG, shipment: '4500000002', masuk: false }).ok, true);
  assert.equal(get(ctx, { code: SRG, view: 'poidm' }).intransit.shipments[1][6], false);
  post(ctx, { action: 'tandaiIntransit', code: SRG, shipment: '4500000002', masuk: true });
  assert.equal(post(ctx, { action: 'simpanIntransit', code: PUSAT, dt: 'D02', rows: [row('4500000003', '700001', 1)] }).ok, true);
  it = get(ctx, { code: SRG, view: 'poidm' }).intransit;
  assert.deepEqual(it.shipments.map(s => s[0]), ['4500000003']);
  assert.equal(tab(ds, 'INTRANSIT_MASUK').filter(r => r[0] === 'D02').length, 0, 'centang shipment lama terhapus');
  assert.equal(post(ctx, { action: 'simpanIntransit', code: SRG, rows: [row('x', '700001', 1)] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanIntransit', code: SRG, rows: [row('4500000001', '700001', -1)] }).error, 'bad_request');
  assert.equal(post(ctx, { action: 'simpanIntransit', code: SRG, rows: Array.from({ length: 5001 }, () => row('4500000001', '700001', 1)) }).error, 'bad_request');
  noCodes(tab(ds, 'INTRANSIT')); noCodes(tab(ds, 'INTRANSIT_MASUK'));
});

test('PO revisi: revisi_dari tersimpan dan terbaca; PO lama tidak bisa dikonfirmasi, pengganti bisa; unggah ulang melengkapi penanda', () => {
  const ds = buildDummy(), ctx = server(ds);
  post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: [poRec('RHBQ90030')] });   // tersimpan dulu tanpa penanda
  const r = post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: [poRec('RHBQ90030', { revisi_dari: 'rhbq90001' })] });
  assert.deepEqual([r.baru, r.sudahAda], [0, 1]);
  assert.equal(get(ctx, { code: SRG, view: 'poidm' }).po.find(p => p.no_po === 'RHBQ90030').revisi_dari, 'RHBQ90001');
  const k = post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90001', mode: 'lengkap' });
  assert.equal(k.error, 'bad_request'); assert.match(k.message, /sudah diganti PO RHBQ90030/);
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: PUSAT, dt: 'D02', no_po: 'RHBQ90001', mode: 'batal' }).ok, true);
  assert.equal(post(ctx, { action: 'konfirmasiKirimPo', code: SRG, no_po: 'RHBQ90030', mode: 'lengkap' }).ok, true);
  post(ctx, { action: 'simpanPoIdm', code: SRG, kodeZip: 'Z', po: [poRec('RHBQ90031', { revisi_dari: 'RHBQ90031' }), poRec('RHBQ90032', { revisi_dari: '=1+1' })] });
  const g = get(ctx, { code: SRG, view: 'poidm' });
  assert.deepEqual(['RHBQ90031', 'RHBQ90032'].map(n => g.po.find(p => p.no_po === n).revisi_dari), ['', '']);
});

test('IDM: baca parent dan LEVEL-9 hanya untuk SKU relevan, abaikan kode kosong', () => {
  const ctx = server();
  const result = ctx.idmKeluargaSku_([
    ['SKUCode', 'LEVEL-9', 'parent_sku', 'barcode', 'parent_desc', 'nama_basepack'],
    [123, 'BP1', 77, '00123', '', 'NAMA BP'], [124, '0', '-', '00124', '', ''], [125, 'BP1', 77, '00125', '', '']
  ], new Set(['123', '124']));
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { '123': ['77', 'BP1', '00123', 'NAMA BP'] });
});

test('petakanPlu: mapping manual bisa diedit dan dihapus, baris file master tidak', () => {
  const ds = buildDummy(), ctx = server(ds);
  const pm = b => post(ctx, Object.assign({ action: 'petakanPlu', code: SRG }, b));
  const baris = () => get(ctx, { code: SRG, view: 'poidm' }).pluMap.filter(r => r[0] === '30000001').map(r => [r[1], r[4]]);
  assert.equal(pm({ plu: '30000001', jenis: 'uli', barcode: '8990000000301', sku: 'A' }).ok, true);
  assert.equal(pm({ plu: '30000001', jenis: 'uli', barcode: '8990000000302', sku: 'B', lama: '8990000000301' }).ok, true);
  assert.deepEqual(baris(), [['8990000000302', 'B']]);
  assert.equal(pm({ plu: '30000001', jenis: 'hapus' }).error, 'bad_request');
  assert.equal(pm({ plu: '30000001', jenis: 'hapus', barcode: '8990000000302' }).ok, true);
  assert.deepEqual(baris(), []);
  post(ctx, { action: 'simpanPluMap', code: PUSAT, rows: [['30000001', '8990000000999', 'M2', 'Dari file']] });
  assert.equal(pm({ plu: '30000001', jenis: 'hapus', barcode: '8990000000999' }).error, 'bad_request');
  assert.deepEqual(baris(), [['8990000000999', 'M2']]);
});

test('Barkos dua versi: IDM dan CF ULI minggu sama tidak saling menimpa; baris lama tanpa sumber ditebak', () => {
  const ds = buildDummy(), ctx = server(ds);
  const row = (plu, o) => Object.assign({ cab: 'SON', plu, desc: 'D', barcode: '', stock_oh: 0, stock_it: 0, remarks_cf: '', lama: null }, o);
  const simpan = (sumber, rows) => post(ctx, { action: 'simpanBarkos', code: SRG, minggu: 47, sumber, rows });
  const v = () => get(ctx, { code: SRG, view: 'poidm' }).barkosVersi;
  assert.deepEqual(Object.keys(v()), ['cf'], 'data dummy lama punya Remarks CF');
  const nCf = v().cf.barkos.rows.length;
  assert.equal(simpan('idm', [row('20000001', { lama: 6 }), row('20000002', { lama: 9 })]).ok, true);
  assert.equal(v().idm.barkos.rows.length, 2); assert.equal(v().cf.barkos.rows.length, nCf);
  assert.equal(simpan('cf', [row('20000003')]).ok, true);
  assert.equal(v().idm.barkos.rows.length, 2); assert.deepEqual(v().cf.barkos.rows.map(r => r.plu), ['20000003']);
  assert.equal(simpan('lain', [row('20000003')]).error, 'bad_request');
  assert.deepEqual([...ctx.barkosSumber_([{ minggu: 51, lama: '', remarks_cf: '' }, { minggu: 52, lama: '6', remarks_cf: '' }, { minggu: 52, lama: '', remarks_cf: '' }])], ['cf', 'idm', 'idm']);
});
