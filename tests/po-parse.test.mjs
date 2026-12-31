// Pembaca zip PO IDM (TXT per PO + mcg-indo.txt). Fixture sintetis dengan tata letak cetak asli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../assets/po-parse.js', import.meta.url), 'utf8'), ctx);
const P = ctx.window.MHPoParse;
const plain = v => JSON.parse(JSON.stringify(v));
const fx = n => fs.readFileSync(new URL('./fixtures/poidm/' + n, import.meta.url), 'latin1');
const zip = names => names.map(n => ({ name: n, text: fx(n) }));

test('parseTxt membaca kepala, baris, diskon, expired', () => {
  const p = P.parseTxt(fx('RHBQ00001.TXT'));
  assert.equal(p.no_po, 'RHBQ00001'); assert.equal(p.tgl_po, '2026-11-27'); assert.equal(p.tgl_expired, '2026-12-04');
  assert.equal(p.top, 30); assert.equal(p.krm_ke, 'DC SORONG'); assert.equal(p.div, 'k'); assert.equal(p.total, 4251300);
  assert.equal(p.lines.length, 2);
  assert.deepEqual(plain(p.lines[0]), { plu: '20000001', nama: 'SABUN CONTOH CAIR REFILL PCH 800g/725g', satuan: 'CTN', isi: 24, qty_ctn: 4, fr: 0,
    hrg_sat: 500000, diskon: 60000, disc_rinci: '01:1%;04:1.5%;06:0.5%', ppn: 213400, jumlah: 2153400 });
  assert.equal(p.lines[1].plu, '20000099'); assert.equal(p.lines[1].isi, 20); assert.equal(p.lines[1].qty_ctn, 6);
  assert.equal(p.lines[1].disc_rinci, '');
});
test('parseTxt tanpa total: null', () => {
  const t = fx('RHBQ00001.TXT').split('\r\n').filter(l => !l.includes('TOTAL SELURUHNYA')).join('\r\n');
  assert.equal(P.parseTxt(t).total, null);
});
test('parseMcg memotong kolom tetap', () => {
  const m = P.parseMcg(fx('mcg-indo.txt'));
  assert.equal(m.RHBQ00001.tgl_po, '2026-11-27'); assert.equal(m.RHBQ00001.tgl_expired, '2026-12-04');
  assert.deepEqual(plain(m.RHBQ00001.lines[0]), { barcode: '8999999000011', qty_ctn: 4, isi: 24, hrg_ctn: 500000, plu: '20000001', nama: 'SABUN CONTOH' });
  assert.equal(m.RHBQ00002.lines.length, 1); assert.equal(m.RHBQ00002.lines[0].qty_ctn, 3);
});
test('mergeZip: barcode_po dari mcg, selisih qty jadi peringatan, nilai TXT menang', () => {
  const r = P.mergeZip(zip(['RHBQ00001.TXT', 'RHBQ00002.TXT', 'mcg-indo.txt']), 'F00000RBQ');
  assert.equal(r.po.length, 2); assert.equal(r.po[1].kode_zip, 'F00000RBQ');
  const l = r.po.find(p => p.no_po === 'RHBQ00002').lines[0];
  assert.equal(l.qty_ctn, 2); assert.equal(l.barcode_po, '8999999000011');
  assert.ok(r.warnings.some(w => w.includes('RHBQ00002') && w.includes('20000001')));
  assert.equal(r.warnings.filter(w => w.includes('RHBQ00001')).length, 0);
  assert.equal(r.po[0].lines[1].barcode_po, '8999999000028');
});
test('mergeZip tanpa mcg-indo.txt tetap jalan, barcode_po kosong', () => {
  const r = P.mergeZip(zip(['RHBQ00001.TXT']), 'K');
  assert.equal(r.po.length, 1); assert.equal(r.po[0].lines[0].barcode_po, '');
});
test('mergeZip: file asing diabaikan dengan peringatan, .txt huruf kecil dibaca', () => {
  const r = P.mergeZip([...zip(['RHBQ00001.TXT']), { name: 'catatan.pdf', text: 'x' }, { name: 'sub/RHBQ00002.txt', text: fx('RHBQ00002.TXT') }], 'K');
  assert.equal(r.po.length, 2);
  assert.ok(r.warnings.some(w => w.includes('catatan.pdf')));
});
test('parseIdDate', () => { assert.equal(P.parseIdDate('04-DEC-26'), '2026-12-04'); assert.equal(P.parseIdDate('xx'), ''); });

// ---- File master ----
test('parsePluMap lewati PLAN NPD, jaga PLU sama barcode beda', () => {
  const r = P.parsePluMap([['judul'], ['PLU', 'BARCODE', 'MATERIAL', 'DESCRIPTION'],
    ['20000001', 8990000000011, 111, 'A'], ['20000001', '8990000000028', 112, 'A2'], ['PLAN NPD', null, null, 'x'], [null, null, null, null]]);
  assert.equal(r.dilewati, 1); assert.equal(r.rows.length, 2);
  assert.deepEqual(plain(r.rows[0]), ['20000001', '8990000000011', '111', 'A']);
  assert.equal(r.rows[1][1], '8990000000028');
  assert.throws(() => P.parsePluMap([['a', 'b']]), /PLU/);
});

const plHdr = ['Pricelist', 'Tanggal Pricelist', 'Area Harga', 'SKU', 'Barcode', 'Jumlah per Fib', 'Mulai Berlaku', 'Harga Toko Tanpa PPN per Fib'];
test('parsePricelist filter area, serial ke ISO', () => {
  const r = P.parsePricelist([plHdr,
    ['x', 46170, 'Papua Maluku (Papua ikut)', 6000001, 8990000000011, 12, 46181, 480000],
    ['x', 46170, 'Jawa', 6000002, '8990000000028', 6, 46181, 100]]);
  assert.equal(r.tanggal, '2026-05-28');
  assert.deepEqual(plain(r.rows), [['6000001', '8990000000011', 12, '2026-06-08', 480000]]);
  assert.equal(typeof r.rows[0][4], 'number');
});
test('parsePricelist kolom harga hilang melempar', () => {
  const h = plHdr.filter(x => x !== 'Harga Toko Tanpa PPN per Fib');
  assert.throws(() => P.parsePricelist([h, ['x', 1, 'Papua Maluku', 1, 1, 1, 1]]), /Kolom "Harga Toko Tanpa PPN per Fib" tidak ditemukan\./);
});

const bkHdr = ['CAB', 'PLU', 'DESC', 'SKU', 'Barcode', 'STOCK OH', 'STOCK IT', 'REMARKS CF', 'REMARKS\nKUPANG'];
const bk = (hdr, extra) => [['Diisi oleh CF'], hdr,
  ['SON', '20000001', 'A', '1', 8990000000011, 5.5, 0, 'Check stock DT', ...(extra || [])],
  ['KPG', '20000002', 'B', '2', '8990000000028', 1, 0, 'x', ...(extra ? [null, '9'] : [])]];
test('parseBarkos pilih minggu terbesar, hanya SON', () => {
  const r = P.parseBarkos({ 'Feedback Barkos W46': bk(bkHdr), 'Feedback Barkos W47': bk(bkHdr), 'Feedback Barkos W44 (2)': bk(bkHdr), 'SON Berulang': [] });
  assert.equal(r.minggu, 47); assert.equal(r.sheet, 'Feedback Barkos W47');
  assert.deepEqual(plain(r.sheets), ['Feedback Barkos W47', 'Feedback Barkos W46']);
  assert.equal(r.rows.length, 1);
  assert.deepEqual(plain(r.rows[0]), { cab: 'SON', plu: '20000001', desc: 'A', barcode: '8990000000011', stock_oh: 5.5, stock_it: 0, remarks_cf: 'Check stock DT', lama: null });
  assert.equal(P.parseBarkos({ 'Feedback Barkos W46': bk(bkHdr), 'Feedback Barkos W47': bk(bkHdr) }, 'Feedback Barkos W46').minggu, 46);
  assert.throws(() => P.parseBarkos({ 'SON Berulang': [] }), /Feedback Barkos/);
});
test('parseBarkos isi lama dari kolom LAMA TIDAK KIRIM (HARI)', () => {
  const r = P.parseBarkos({ 'Feedback Barkos W47': bk(bkHdr.concat(['LAMA TIDAK KIRIM (HARI)']), [null, 14]) });
  assert.equal(r.rows[0].lama, 14);
});

test('parseItemAktif: header ganda dilewati, STATUS kosong jadi kosong, supplier dari kolom SUPPLIER CABANG', () => {
  const aoa = [
    ['PLU', 'DESKRIPSI', 'TAG', 'DEP', 'STATUS', 'FRAC', 'PRINCIPAL', 'SUPPLIER CABANG SORONG', 'BARCODE'],
    ['PLU', 'DESKRIPSI', null, 'DEP', null, 'FRAC', 'PRINCIPAL', 'SUPPLIER CABANG X', 'ITEM BULKY'],
    [20000001, 'BARANG  SATU', null, '7', 'Y', '36/CTN', 'PRINCIPAL DUMMY', 'SUPPLIER DUMMY', 8990000000011],
    ['20000002', 'BARANG DUA', null, '7', 'n', '#N/A', 'PRINCIPAL DUMMY', null, '8990000000028'],
    ['20000003', 'BARANG TIGA', null, '7', null, '12', null, null, ''],
    [null, null, null, null, null, null, null, null, null],
  ];
  const r = plain(P.parseItemAktif(aoa));
  assert.equal(r.dilewati, 1);
  assert.deepEqual(r.rows, [
    { plu: '20000001', deskripsi: 'BARANG SATU', status: 'Y', frac: '36/CTN', supplier: 'SUPPLIER DUMMY', barcode: '8990000000011' },
    { plu: '20000002', deskripsi: 'BARANG DUA', status: 'N', frac: '#N/A', supplier: '', barcode: '8990000000028' },
    { plu: '20000003', deskripsi: 'BARANG TIGA', status: '', frac: '12', supplier: '', barcode: '' },
  ]);
  assert.throws(() => P.parseItemAktif([['A', 'B']]), /Header PLU/);
});
test('parseBarkos: PLU kembar, isi dari baris paling bawah, urutan di posisi pertama, dilaporkan', () => {
  const a = bk(bkHdr);
  a.push(['SON', '20000003', 'C', '3', '8990000000033', 11, 20, 'Check stock DT'], ['SON', '20000001', 'A baru', '1', '8990000000011', 0.1, 9, 'In-transit']);
  const r = P.parseBarkos({ 'Feedback Barkos W49': a });
  assert.deepEqual(plain(r.rows.map(x => [x.plu, x.desc, x.stock_oh])), [['20000001', 'A baru', 0.1], ['20000003', 'C', 11]]);
  assert.deepEqual(plain(r.kembar), [{ plu: '20000001', desc: 'A baru', n: 2 }]);
  assert.deepEqual(plain(P.parseBarkos({ 'Feedback Barkos W49': bk(bkHdr) }).kembar), []);
});

test('parseBarkos versi IDM: sheet BARKOS bertanggal, PLU MCG, barcode tanpa judul, minggu sama dengan penomoran CF', () => {
  const a = [[null, null, null, null, null, 500], ['CAB', null, 'PLU MCG', 'DESKRIPSI', 'FRAC', 'LAMA TIDAK ADA BPB (HARI)', 'stok dt'], [],
    ['SON', 8990000000011, 20000001, 'A', 12, 6, 3], ['SON', 8990000000028, 20000002, 'B', 12, 'NO BPB', null], ['KPG', 8990000000035, 20000003, 'C', 12, 1, 1]];
  const r = plain(P.parseBarkos({ 'BARKOS 28 DEC 26': a }));
  assert.deepEqual([r.minggu, r.sumber, r.rows.length], [52, 'idm', 2]);
  assert.deepEqual(r.rows[0], { cab: 'SON', plu: '20000001', desc: 'A', barcode: '8990000000011', stock_oh: 3, stock_it: null, remarks_cf: '', lama: 6 });
  assert.equal(r.rows[1].lama, null);
  assert.equal(P.parseBarkos({ 'BARKOS 4 JAN 27': a }).minggu, 1); assert.equal(P.parseBarkos({ 'BARKOS 14 DEC 26': a }).minggu, 50);
  assert.equal(P.parseBarkos({ 'Feedback Barkos W47': bk(bkHdr) }).sumber, 'cf');
});

test('parseBarkos versi IDM tanpa kolom barcode dan stok DT: PLU tidak terbaca sebagai barcode', () => {
  const r = plain(P.parseBarkos({ 'BARKOS 28 DEC 26': [[null], ['CAB', 'PLU MCG', 'DESKRIPSI', 'FRAC', 'LAMA TIDAK ADA BPB (HARI)', 'Barkos minggu ini'], [], ['SON', '20000001', 'A', 12, 6, 'Y']] }));
  assert.deepEqual(r.rows, [{ cab: 'SON', plu: '20000001', desc: 'A', barcode: '', stock_oh: null, stock_it: null, remarks_cf: '', lama: 6 }]);
});
