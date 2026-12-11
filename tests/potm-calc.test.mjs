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
  assert.deepEqual(Object.keys(C.STATUS), ['diterima', 'dikonfirmasi', 'tanggal_dipilih', 'dikirim', 'batal']);
});
