// Hitungan PO toko modern (assets/po-tm-calc.js) dan kesamaannya dengan pembersih baris di server (foto-server/POTM.gs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const win = {};
new Function('window', fs.readFileSync(new URL('../assets/po-tm-calc.js', import.meta.url), 'utf8'))(win);
const C = win.MhPoTmCalc || win.MHPoTmCalc;
const plain = v => JSON.parse(JSON.stringify(v));

test('stok karton dihitung tangan', () => {
  // 6 lusin = 72 pcs; isi 24 -> 3 karton. 3 + 3 = 6. Baris 2: 24 pcs -> 1 karton, +1 = 2. Total A = 8.
  assert.equal(C.stokMap([['A', 3, 6, 0, 24], ['A', 1, 0, 24, 24]]).A, 8);
  assert.equal(C.stokMap([['C', 0, 1, 11, 24]]).C, 0, '23 pcs belum satu karton');
});

test('alokasi: PO dikonfirmasi menahan stok, PO baru dibagi urut waktu unggah, barcode tanpa SKU ditandai', () => {
  const peta = C.peta([['111', 'S1', 24, 'x'], ['222', 'S2', 24, 'y']]);
  const stok = { S1: 10, S2: 2 };
  const b = (no, bc, qty, kq = null) => ({ no, barcode: bc, qty, qty_konfirm: kq });
  const po = [
    { no_po: 'P3', dibuat_pada: '2026-12-12T10:00:00', status: 'diterima', baris: [b(1, '111', 5), b(2, '999', 1)] },
    { no_po: 'P1', dibuat_pada: '2026-12-10T08:00:00', status: 'dikonfirmasi', baris: [b(1, '111', 6, 4)] },
    { no_po: 'P2', dibuat_pada: '2026-12-11T08:00:00', status: 'diterima', baris: [b(1, '111', 3), b(2, '222', 5)] },
    { no_po: 'P0', dibuat_pada: '2026-12-01T08:00:00', status: 'batal', baris: [b(1, '111', 100)] },
  ];
  const a = plain(C.alokasi(po, stok, peta));
  assert.deepEqual(a.P1.baris[1], { alok: 4, sku: 'S1', status: 'sebagian' }, 'konfirmasi 4 dari 6');
  // sisa S1 = 10 - 4 = 6; P2 (lebih dulu) ambil 3 -> sisa 3; P3 ambil 3 dari 5
  assert.deepEqual(a.P2.baris[1], { alok: 3, sku: 'S1', status: 'lengkap' }); assert.deepEqual(a.P2.baris[2], { alok: 2, sku: 'S2', status: 'sebagian' });
  assert.deepEqual(a.P3.baris[1], { alok: 3, sku: 'S1', status: 'sebagian' }); assert.deepEqual(a.P3.baris[2], { alok: 0, sku: '', status: 'tanpa_sku' });
  assert.equal(a.P2.sl, 5 / 8); assert.equal(a.P0, undefined, 'PO batal tidak menahan stok');
});

test('baca tabel Excel: header di mana saja dalam 10 baris, nama kolom longgar, kolom opsional', () => {
  const t = C.bacaTabel([['PO DIANA'], [], ['No', 'Kode Barcode', 'Nama Barang', 'Jumlah', 'Unit'], [1, '899', 'X', 2, 'CTN']]);
  assert.equal(t.ok, true); assert.deepEqual(plain(t.baris), [{ barcode: '899', nama: 'X', qty: 2, satuan: 'CTN' }]);
  assert.equal(C.bacaTabel([['A', 'B'], [1, 2]]).ok, false);
  assert.equal(C.bacaTabel([['BARCODE', 'QTY'], ['8999999002503', 3]]).baris[0].satuan, 'CTN', 'satuan kosong dianggap CTN');
});

test('pembersih baris di browser sama dengan di server', () => {
  const src = ['Code.gs', 'P6.gs', 'TT.gs', 'POTM.gs'].map(f => fs.readFileSync(new URL('../foto-server/' + f, import.meta.url), 'utf8')).join('\n');
  const ctx = { Utilities: {}, LockService: {}, PropertiesService: {}, SpreadsheetApp: {}, ContentService: {} }; vm.createContext(ctx); vm.runInContext(src, ctx);
  const masuk = [{ barcode: '8999999612573', nama: 'A', qty: 5, satuan: 'CTN' }, { barcode: '8999999618032', nama: 'B', qty: '1', satuan: 'ctn' }, { barcode: '8999999612573', nama: 'A', qty: 5, satuan: 'CTN' },
    { barcode: '12', qty: 1 }, { barcode: '8999999612573', qty: 1.5 }, { barcode: '8999999612573', qty: 2, satuan: 'PCS' }, { barcode: '', nama: '', qty: '' }, { barcode: '899999990250.0', nama: 'C', qty: '2,0' }, null];
  assert.deepEqual(plain(C.bersih(masuk)), plain(ctx.poBarisBersih_(masuk)));
});

test('label status dan format tanggal', () => {
  assert.equal(C.tglPendek('2026-12-14'), 'Senin 14 Des'); assert.equal(C.tglPendek('2026-12-18'), 'Jumat 18 Des'); assert.equal(C.jam('2026-12-12T14:30:55'), '12 Des 14.30');
  assert.deepEqual(Object.keys(C.STATUS), ['diterima', 'dikonfirmasi', 'tanggal_dipilih', 'sebagian', 'selesai', 'dikirim', 'batal']);
});

test('baris, loss, dan rekap: terkirim, sisa terbuka, ditutup sebagai loss, batal pembeli tidak dihitung, batal tim loss penuh', () => {
  const b = (no, bc, qty, o = {}) => Object.assign({ no, barcode: bc, nama: 'N' + bc, qty, kirim: [], tutup: false, rencana_tgl: '', alasan_tutup: '' }, o);
  const po = [
    { no_po: 'A', dibuat_pada: '2026-12-10T08:00:00', status: 'sebagian', alasan_batal: '', baris: [b(1, '111', 10, { kirim: [{ tanggal: '2026-12-12', qty: 6 }] }), b(2, '222', 4, { kirim: [{ tanggal: '2026-12-12', qty: 1 }], tutup: true, alasan_tutup: 'Stok pabrik kosong' }), b(3, '333', 5, { rencana_tgl: '2026-12-20' })] },
    { no_po: 'B', dibuat_pada: '2026-12-11T08:00:00', status: 'batal', alasan_batal: 'Dibatalkan pembeli', baris: [b(1, '111', 50)] },
    { no_po: 'C', dibuat_pada: '2026-11-30T08:00:00', status: 'batal', alasan_batal: 'Stok kosong semua', baris: [b(1, '111', 3)] },
    { no_po: 'D', dibuat_pada: '2026-12-12T08:00:00', status: 'selesai', alasan_batal: '', baris: [b(1, '444', 2, { kirim: [{ tanggal: '2026-12-14', qty: 2 }] })] },
  ];
  assert.deepEqual(plain(C.barisInfo(po[0].baris[0])), { terkirim: 6, sisa: 4, keadaan: 'sebagian' }); assert.equal(C.barisInfo(po[0].baris[1]).keadaan, 'ditutup'); assert.equal(C.barisInfo(po[3].baris[0]).keadaan, 'terkirim'); assert.equal(C.barisInfo(po[0].baris[2]).keadaan, 'menunggu');
  assert.deepEqual(plain(C.lossPo(po[0])), { pesan: 19, terkirim: 7, loss: 3, open: 9, tanpaRencana: 4 }, 'sisa baris 1 (4) belum punya rencana; baris 3 punya');
  assert.deepEqual(plain(C.lossPo(po[1])), { pesan: 0, terkirim: 0, loss: 0, open: 0, tanpaRencana: 0 });
  assert.equal(C.lossPo(po[2]).loss, 3);
  const r = plain(C.rekapLoss(po, (bc, q) => bc === '222' ? q * 1000 : null));
  assert.deepEqual(r.total, { pesan: 24, terkirim: 9, loss: 6, open: 9, tanpaRencana: 4, nilaiLoss: 3000 });
  assert.equal(r.fillRate, 9 / 24); assert.equal(r.sl, 9 / 15, 'service level = terkirim / (pesan - masih terbuka)');
  assert.deepEqual(r.bulan.map(x => [x.bulan, x.pesan, x.loss]), [['2026-12', 21, 3], ['2026-11', 3, 3]]);
  assert.deepEqual(r.barang.map(x => [x.barcode, x.loss, x.open]), [['111', 3, 4], ['333', 0, 5], ['222', 3, 0]].sort((a, b) => (b[1] + b[2]) - (a[1] + a[2])));
  assert.deepEqual(r.alasan, [{ alasan: 'Stok pabrik kosong', qty: 3 }, { alasan: 'Stok kosong semua', qty: 3 }]);
});

test('intransit terdekat per SKU: ETA terdekat yang belum lewat, total semua shipment, lewat ditandai', () => {
  const rows = [['S1', '2026-12-20', 5, 'X2'], ['S1', '2026-12-14', 10, 'X1'], ['S1', '2026-12-01', 3, 'X0'], ['S2', '2026-12-01', 7, 'Y1']];
  assert.deepEqual(plain(C.intransitDekat(rows, 'S1', '2026-12-12')), { eta: '2026-12-14', qty: 10, shipment: 'X1', total: 18, lewat: false });
  assert.deepEqual(plain(C.intransitDekat(rows, 'S2', '2026-12-12')), { eta: '2026-12-01', qty: 7, shipment: 'Y1', total: 7, lewat: true });
  assert.equal(C.intransitDekat(rows, 'S9', '2026-12-12'), null);
  assert.equal(C.nilaiKarton({}, { '111': 111000 })('111', 2), 200000); assert.equal(C.nilaiKarton({}, {})('111', 2), null);
});

test('peluang intransit: kumulatif per shipment, ETA yang menutup kekurangan, ex PPN', () => {
  const rows = [['S1', '2026-12-20', 5, 'B'], ['S1', '2026-12-14', 10, 'A'], ['S2', '2026-12-14', 3, 'Z']];
  const p = C.peluangIntransit(rows, 'S1', '2026-12-15', 12);
  assert.deepEqual(plain(p.list.map(e => [e.shipment, e.kum, e.lewat])), [['A', 10, true], ['B', 15, false]]);
  assert.equal(p.cukup, true); assert.equal(p.tutup, '2026-12-20'); assert.equal(p.total, 15);
  assert.equal(C.peluangIntransit(rows, 'S1', '2026-12-15', 20).cukup, false);
  assert.equal(C.peluangIntransit(rows, 'S9', '2026-12-15', 5).list.length, 0);
  assert.equal(C.exPpn(111000), 100000); assert.equal(C.exPpn(0), 0);
});

test('nilai loss memakai harga terkunci baris bila ada, selain itu harga daftar', () => {
  const f = C.nilaiKarton(null, { '111': 111000 });
  assert.equal(f('111', 2, { harga: 222000 }), 400000);
  assert.equal(f('111', 2, {}), 200000);
  assert.equal(f('111', 2), 200000);
});

test('alokasi melepas baris ditutup dan mengurangi riwayat kirim', () => {
  const po = [
    { no_po:'A', status:'sebagian', baris:[
      { no:1, barcode:'111', qty:8, qty_konfirm:8, terkirim:2, tutup:true },
      { no:2, barcode:'111', qty:3, qty_konfirm:3, kirim:[{ qty:1 }] }
    ] },
    { no_po:'B', status:'diterima', baris:[{ no:1, barcode:'111', qty:10 }] }
  ];
  assert.equal(C.alokasi(po, { S:10 }, { '111':{ sku:'S' } }).B.alok, 8);
});
