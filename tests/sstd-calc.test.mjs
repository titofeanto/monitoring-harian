// Hitungan checklist SSTD di browser (assets/sstd-calc.js). Angka dihitung tangan, konfigurasi sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const win = {}; vm.runInNewContext(fs.readFileSync(new URL('../assets/sstd-calc.js', import.meta.url), 'utf8'), { window: win });
const C = win.MHSSTDCalc, j = x => JSON.parse(JSON.stringify(x));
const SUB = { k: 'a', target: 40, cek: ['x', 'y'] };

test('SOS dan facing kurang', () => {
  assert.equal(C.sos(12, 40), 30); assert.equal(C.sos(0, 40), 0); assert.equal(C.sos(41, 40), null); assert.equal(C.sos(1, 0), null); assert.equal(C.sos('', ''), null);
  assert.equal(C.facingKurang(12, 40, 40), 4, '40 % dari 40 = 16 facing, kurang 4'); assert.equal(C.facingKurang(20, 40, 40), 0); assert.equal(C.facingKurang(1, 0, 40), null);
});

test('bagian sesuai: SOS >= target dan minimal satu ketentuan Ya; lengkap bila semua ketentuan terisi', () => {
  assert.deepEqual(j(C.hitungSub(SUB, { ul: 16, total: 40, cek: [false, true] })), { sos: 40, sosOk: true, cekYa: 1, cekOk: true, sesuai: true, lengkap: true });
  const h = C.hitungSub(SUB, { ul: 15, total: 40, cek: [true, true] });
  assert.deepEqual([h.sos, h.sosOk, h.sesuai], [37.5, false, false]);
  assert.equal(C.hitungSub(SUB, { ul: 16, total: 40, cek: [false, false] }).sesuai, false);
  const k = C.hitungSub(SUB, { ul: 16, total: 40, cek: [true] });
  assert.deepEqual([k.lengkap, k.sesuai], [false, true], 'satu ketentuan belum dijawab tidak membatalkan hasil sementara');
  assert.deepEqual([C.hitungSub(SUB, {}).sos, C.hitungSub(SUB, {}).lengkap], [null, false]);
});

test('panel sesuai bila semua bagian sesuai', () => {
  const panel = { subs: [SUB, { k: 'b', target: 30, cek: ['z'] }] };
  const ok = C.hitungPanel(panel, { a: { ul: 16, total: 40, cek: [true, false] }, b: { ul: 12, total: 40, cek: [true] } });
  assert.deepEqual([ok.sesuai, ok.lengkap, ok.subs.a.sesuai, ok.subs.b.sesuai], [true, true, true, true]);
  const g = C.hitungPanel(panel, { a: { ul: 16, total: 40, cek: [true, false] }, b: { ul: 11, total: 40, cek: [true] } });
  assert.deepEqual([g.sesuai, g.subs.b.sosOk], [false, false]);
  assert.equal(C.hitungPanel(panel, { a: { ul: 16, total: 40, cek: [true, false] } }).lengkap, false);
});

test('persen, tanggal, aturan lolos, pesan tugas', () => {
  assert.equal(C.ATURAN_LOLOS, 6); assert.equal(C.persen(3, 8), 37.5); assert.equal(C.persen(0, 0), null); assert.equal(C.waktu('2026-12-09T10:00:00'), '9/12');
  const t = C.teksTugas({ toko: 'SUPER SATU', panel: 'Panel Satu', gagal: ['Panel Satu: SOS'], batas: '2026-12-13T09:00:00' }, 'https://x/y?t=1');
  assert.match(t, /Toko: SUPER SATU\nPanel: Panel Satu\nPerlu diperbaiki: Panel Satu: SOS\nBatas: 2026-12-13 09:00 WIT/); assert.match(t, /https:\/\/x\/y\?t=1$/);
});
