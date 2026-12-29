// PO revisi: PO baru menyebut PO lama di catatan bawah; PO lama jadi mati. Semua nomor dan angka sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
for (const f of ['po-parse.js', 'po-calc.js']) vm.runInNewContext(fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'), ctx);
const P = ctx.window.MHPoParse, C = ctx.window.MHPoCalc;
const plain = v => JSON.parse(JSON.stringify(v));
const asli = fs.readFileSync(new URL('./fixtures/poidm/RHBQ00001.TXT', import.meta.url), 'latin1');
const revisi = catatan => asli.replace('NO.PO : RHBQ00001', 'NO.PO : 1XXQ00009').replace(/- PO TIDAK BERLAKU[^\r\n]*/, '- BARANG DIKIRIM TGL 04-12-2026.     Tgl&Penerima :\r\n' + catatan);

test('parseTxt: "- Revisi: X" memberi revisi_dari, tanggal kirim terbaca, PO biasa tanpa revisi_dari', () => {
  const p = P.parseTxt(revisi('- Rev Harga RHBQ00001 /els\r\n- Revisi: RHBQ00001\r\n-'));
  assert.equal(p.no_po, '1XXQ00009'); assert.equal(p.revisi_dari, 'RHBQ00001'); assert.equal(p.tgl_kirim, '2026-12-04'); assert.equal(p.tgl_expired, '');
  assert.equal(p.lines.length, 2);
  assert.equal(P.parseTxt(revisi('- Rev Harga rhbq00001 /els')).revisi_dari, 'RHBQ00001', 'cadangan baris Rev Harga');
  assert.equal(P.parseTxt(asli).revisi_dari, undefined);
  assert.equal(P.parseTxt(revisi('- Revisi: 1XXQ00009')).revisi_dari, undefined, 'menunjuk diri sendiri diabaikan');
});
test('mergeZip: PO revisi tanpa batas berlaku memakai tanggal kirim, dengan peringatan', () => {
  const r = P.mergeZip([{ name: '1XXQ00009.TXT', text: revisi('- Revisi: RHBQ00001') }], 'Z');
  assert.equal(r.po[0].tgl_expired, '2026-12-04'); assert.equal(r.po[0].revisi_dari, 'RHBQ00001');
  assert.ok(r.warnings.some(w => /dipakai tanggal kirim 2026-12-04/.test(w)));
});

const line = { plu: '1', barcode_po: 'B1', nama: 'X', isi: 10, qty_ctn: 2, fr: 0, hrg_sat: 1000, diskon: 0, disc_rinci: '', ppn: 0, jumlah: 0 };
const po = (no, o = {}) => Object.assign({ no_po: no, tgl_po: '2026-11-27', tgl_expired: '2026-12-04', lines: [Object.assign({}, line)] }, o);
const data = (list, o = {}) => Object.assign({ today: '2026-12-01', stokTanggal: '2026-11-30', po: list, kirim: {}, stok: [['S1', 2, 0, 0, 10]], skuBc: { S1: 'B1' },
  harga: [['S1', 'B1', 10, '2026-01-01', 900]], pluMap: [['1', 'B1']], barkos: null }, o);
const by = (v, no) => v.po.find(p => p.no_po === no);

test('PO lama: status digantikan, tidak aktif, tidak makan stok, tidak masuk rekap, harga beda, atau loss', () => {
  const v = C.allocate(data([po('LAMA01'), po('BARU01', { tgl_expired: '2026-12-05', revisi_dari: 'LAMA01' })]), '2026-12-01');
  assert.equal(by(v, 'LAMA01').status, 'digantikan'); assert.equal(by(v, 'LAMA01').aktif, false); assert.equal(by(v, 'LAMA01').digantiOleh, 'BARU01');
  assert.equal(by(v, 'BARU01').status, 'lengkap', 'stok 2 karton jatuh ke pengganti, bukan PO lama yang expired lebih dulu');
  assert.equal(C.ringkas(v).aktif, 1); assert.equal(C.ringkas(v).hargaBeda, 1);
  assert.equal(C.rekap(v).upload.n, 1); assert.deepEqual(plain(C.bedaHarga(v)).map(x => x.no_po), ['BARU01']);
  assert.equal(by(v, 'LAMA01').nilaiHilang, 0);
  assert.deepEqual(plain(v.diganti), [{ lama: 'LAMA01', baru: 'BARU01', tgl: '2026-11-27', adaLama: true, dikirimLama: false, dikirimBaru: false }]);
});
test('PO lama expired tidak jadi PO Mati; PO lama yang belum diunggah tetap masuk daftar jangan diproses', () => {
  const v = C.allocate(data([po('LAMA01', { tgl_expired: '2026-11-28' }), po('BARU01', { revisi_dari: 'LAMA01' }), po('BARU02', { revisi_dari: 'TAKADA9' })]), '2026-12-01');
  assert.equal(C.ringkas(v).expiredBelum, 0);
  assert.deepEqual(plain(v.diganti).map(x => [x.lama, x.baru, x.adaLama]).sort(), [['LAMA01', 'BARU01', true], ['TAKADA9', 'BARU02', false]]);
});
test('dobel proses: PO lama dan pengganti sama-sama terkirim ditandai', () => {
  const kirim = { LAMA01: { mode: 'lengkap', oleh: 'dt:X', pada: '2026-12-01', lines: {} }, BARU01: { mode: 'lengkap', oleh: 'dt:X', pada: '2026-12-01', lines: {} } };
  const v = C.allocate(data([po('LAMA01'), po('BARU01', { revisi_dari: 'LAMA01' })], { kirim }), '2026-12-01');
  assert.equal(by(v, 'LAMA01').dikirimLama, true);
  assert.deepEqual([v.diganti[0].dikirimLama, v.diganti[0].dikirimBaru], [true, true]);
  assert.equal(C.rekap(v).terkirim.n, 1, 'dihitung sekali');
});
test('rantai revisi menunjuk pengganti terakhir; lingkaran tidak menggantung', () => {
  const v = C.allocate(data([po('PO0001'), po('PO0002', { revisi_dari: 'PO0001' }), po('PO0003', { revisi_dari: 'PO0002' })]), '2026-12-01');
  assert.equal(by(v, 'PO0001').digantiOleh, 'PO0003'); assert.equal(by(v, 'PO0002').digantiOleh, 'PO0003'); assert.equal(by(v, 'PO0003').status, 'lengkap');
  assert.doesNotThrow(() => C.allocate(data([po('PO0001', { revisi_dari: 'PO0002' }), po('PO0002', { revisi_dari: 'PO0001' })]), '2026-12-01'));
});

// Potongan teks seperti keluaran pdf.js: tiap potongan punya posisi x/y, huruf lebar tetap 4,2pt per karakter, margin kiri 30pt.
const pdfItems = text => text.split(/\r\n|\n|\r/).flatMap((l, i) => [...l.matchAll(/\S+(?: \S+)*/g)].map(m => ({ str: m[0], width: m[0].length * 4.2, transform: [1, 0, 0, 1, 30 + m.index * 4.2, 800 - i * 9] })));

test('teksPdf: potongan teks PDF disusun kembali jadi baris yang terbaca parser TXT', () => {
  const src = revisi('- Revisi: RHBQ00001');
  const got = P.parseTxt(P.teksPdf([pdfItems(src).reverse()]));
  assert.deepEqual(plain(got), plain(P.parseTxt(src)));
});
test('mergeZip: file .pdf dibaca seperti TXT', () => {
  const r = P.mergeZip([{ name: 'Rev Harga RHBQ00001.pdf', text: P.teksPdf([pdfItems(revisi('- Revisi: RHBQ00001'))]) }], 'Z');
  assert.equal(r.po.length, 1); assert.equal(r.po[0].revisi_dari, 'RHBQ00001');
});
test('mergeZip: PDF yang jumlah barisnya tidak sama dengan total ditolak, supaya PO tidak tersimpan setengah', () => {
  const r = P.mergeZip([{ name: 'x.pdf', text: revisi('- Revisi: RHBQ00001').replace(/TOTAL SELURUHNYA\s+[\d,.]+/, 'TOTAL SELURUHNYA 999,999,999.00') }], 'Z');
  assert.equal(r.po.length, 0); assert.ok(r.warnings.some(w => /tidak sama dengan total/.test(w)));
});

test('CMO maju lintas tahun: pasang PLU dan karton unik, PO lama tidak menahan stok atau masuk SL', () => {
  const meta = { dt_kode:'DT', krm_ke:'DC' };
  const old = po('JAN001',{ ...meta,tgl_po:'2027-01-05',tgl_expired:'2027-01-06',diunggah_pada:'2026-12-04' });
  const next = po('DES001',{ ...meta,tgl_po:'2026-12-26',tgl_expired:'2026-12-27',diunggah_pada:'2026-12-18' });
  const run = (list,kirim={DES001:{mode:'sebagian',lines:{1:1}}}) => C.allocate(data(list,{kirim}),'2026-12-30');
  const v = run([old,next]);
  assert.equal(by(v,'JAN001').dropCmo,true);
  assert.equal(by(v,'JAN001').aktif,false);
  assert.equal(C.rekap(v).upload.n,1);
  assert.equal(C.rekap(v).slCtn,0.5);
  assert.equal(next.revisi_dari,undefined);
  assert.equal(by(run([old,next,{...old,no_po:'JAN002'}]),'JAN001').aktif,true);
  assert.equal(by(run([old,next],{}),'JAN001').aktif,true);
  assert.equal(by(run([old,{...next,krm_ke:'DC lain'}]),'JAN001').aktif,true);
  assert.equal(by(run([old,{...next,lines:[{...line,qty_ctn:3}]}]),'JAN001').aktif,true);
});

test('revisi setelah expired: 30 dari 50 + 50 karton = 30%, loss per PLU konsisten', () => {
  const old = po('LAMA01',{lines:[{...line,qty_ctn:50}]});
  const next = po('BARU01',{tgl_po:'2026-12-05',tgl_expired:'2026-12-12',revisi_dari:'LAMA01',lines:[{...line,qty_ctn:50,hrg_sat:2000}]});
  const v = C.allocate(data([old,next],{kirim:{BARU01:{mode:'sebagian',lines:{1:30}}}}),'2026-12-10');
  assert.equal(by(v,'LAMA01').aktif,false);
  const r = C.rekap(v);
  assert.equal(r.upload.n,2);
  assert.equal(r.ctnFinal,100);
  assert.equal(r.slCtn,0.3);
  assert.equal(C.rekapJenis(v)[0].pemenuhan,0.4);
  assert.equal(C.lossSku(v).rekap[0].qty_loss,70);
  assert.equal(r.totalLoss,90000);
});
