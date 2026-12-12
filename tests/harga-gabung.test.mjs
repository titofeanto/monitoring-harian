// Satu daftar harga untuk seluruh JJ (tool upload, hargaGabung_): baseline = harga berlaku hari upload, perubahan ke depan dipakai pada tanggalnya, riwayat tidak hilang.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8'), ctx);
const G = (lama, baru, hari) => JSON.parse(JSON.stringify(ctx.hargaGabung_(lama, baru, hari, '2026-12-12', hari)));
const F = (sku, mulai, h, o = {}) => Object.assign({ sku, barcode: 'B' + sku, brand: 'X', nama: 'N' + sku, kemasan: '12X1', isi: 12, mulai, h_new: h, h_new_t: Math.round(h / 1.11), s_new: h / 12, h_old: '', h_old_t: '', s_old: '', o_mulai: '' }, o);
const pl = (g, sku) => { const r = g.pl.find(x => x[0] === sku); return { mulai: r[6], h_new: r[7], h_old: r[8] }; };

test('upload pertama: harga sudah berlaku jadi dasar; perubahan ke depan memakai HARGA LAMA sebagai dasar hari ini', () => {
  const g = G([], [F('1', '2026-12-07', 110), F('2', '2027-01-04', 130, { h_old: 100, h_old_t: 90, s_old: 8, o_mulai: '2026-09-28' }), F('3', '2025-01-02', 50)], '2026-12-12');
  assert.deepEqual(pl(g, '1'), { mulai: '2026-12-07', h_new: 110, h_old: 110 }, 'naik 7 Des sudah berlaku: tidak dihitung naik lagi');
  assert.deepEqual(pl(g, '2'), { mulai: '2027-01-04', h_new: 130, h_old: 100 });
  assert.equal(g.basisLama, 1);
  assert.deepEqual(g.maju, [{ mulai: '2027-01-04', naik: 1, turun: 0 }]);
  assert.deepEqual(g.idm.filter(r => r[0] === '2').map(r => [r[3], r[4]]), [['2026-09-28', 90], ['2027-01-04', 117]], 'PO IDM memilih menurut tanggal PO');
});

test('upload Senin berikutnya: dasar dari riwayat JJ, bukan HARGA LAMA lama; riwayat lama tetap', () => {
  const g1 = G([], [F('1', '2026-12-07', 110)], '2026-12-12');
  // file minggu depan hanya memuat harga terbaru SKU 1 (naik 4 Jan), HARGA LAMA masih Oktober (95)
  const g2 = G(g1.riwayat, [F('1', '2027-01-04', 120, { h_old: 95, o_mulai: '2026-09-28' })], '2026-12-14');
  assert.deepEqual(pl(g2, '1'), { mulai: '2027-01-04', h_new: 120, h_old: 110 }, 'dasar = harga 7 Des dari riwayat, bukan Oktober');
  assert.equal(g2.basisLama, 0);
  assert.deepEqual(g2.riwayat.map(r => [r.mulai, r.h_ppn]), [['2026-12-07', 110], ['2027-01-04', 120]]);
});

test('perubahan ke depan yang dibatalkan di file terbaru dibuang; koreksi tanggal lewat menimpa', () => {
  const g1 = G([], [F('1', '2026-12-21', 200, { h_old: 150, o_mulai: '2026-09-28' })], '2026-12-12');
  assert.deepEqual(pl(g1, '1'), { mulai: '2026-12-21', h_new: 200, h_old: 150 });
  const g2 = G(g1.riwayat, [F('1', '2026-12-22', 150, { h_old: 150, o_mulai: '2026-09-28' })], '2026-12-14');
  assert.deepEqual(g2.riwayat.map(r => [r.mulai, r.h_ppn]), [['2026-09-28', 150], ['2026-12-22', 150]], 'naik 21 Des yang dikembalikan tidak tersisa');
  assert.deepEqual(g2.maju, [{ mulai: '2026-12-22', naik: 0, turun: 0 }]);
});

test('SKU yang hilang dari file tetap disimpan; SKU baru berlaku ke depan tanpa harga hari ini', () => {
  const g1 = G([], [F('9', '2026-11-02', 70)], '2026-12-12');
  const g2 = G(g1.riwayat, [F('5', '2026-12-21', 40)], '2026-12-14');
  assert.ok(g2.pl.some(r => r[0] === '9'), 'SKU lama tetap ada');
  assert.deepEqual(pl(g2, '5'), { mulai: '2026-12-21', h_new: 40, h_old: '' });
  assert.deepEqual(g2.maju, [{ mulai: '2026-12-21', naik: 0, turun: 0, baru: 1 }]);
});
