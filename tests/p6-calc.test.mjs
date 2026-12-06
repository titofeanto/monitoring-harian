// Hitungan 6P di browser (assets/p6-calc.js). Angka dihitung tangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
new Function('window', fs.readFileSync(new URL('../assets/p6-calc.js', import.meta.url), 'utf8'))(win);
const C = win.MHP6Calc;

test('SOS dan placement terhadap target', () => {
  assert.equal(C.sos(12, 40), 30); assert.equal(C.sos(14, 40), 35); assert.equal(C.sos(1, 3), 33.3);
  assert.equal(C.sos(5, 0), null); assert.equal(C.sos(41, 40), null); assert.equal(C.sos(-1, 40), null);
  const n = { product: true, pack: true, price: false, preposition: true, promo: false, facing_ul: 12, facing_total: 40 };
  assert.deepEqual(C.skorOf(n, 33), { skor: 3, sos: 30, placement: false, gagal: ['price', 'placement', 'promo'] });
  assert.equal(C.skorOf(Object.assign({}, n, { facing_ul: 14 }), 33).skor, 4);
  assert.equal(C.skorOf(Object.assign({}, n, { facing_ul: 14 }), null).placement, false, 'tanpa target tidak lolos');
  assert.equal(C.skorOf({}, 30).skor, 0, 'belum diisi');
});

test('facing yang perlu ditambah dan panduan per P', () => {
  assert.equal(C.facingKurang(40, 100, 45), 5);
  assert.equal(C.facingKurang(12, 40, 33), 2);   // 13,2 -> 14 facing, kurang 2
  assert.equal(C.facingKurang(50, 100, 45), 0);
  assert.equal(C.facingKurang(5, 0, 45), null);
  assert.deepEqual(Object.keys(C.PANDUAN), C.P6.map(p => p[0]));
  Object.values(C.PANDUAN).forEach(p => { assert.ok(p.ya && p.perbaiki && p.apa); });
});

test('status tugas dan teks WA', () => {
  const t = { batas: '2026-12-03T09:00:00', before: '', after: '' };
  assert.equal(C.statusTugas(t, '2026-12-03T09:00:00'), 'baru');
  assert.equal(C.statusTugas(t, '2026-12-03T09:00:01'), 'terlambat');
  assert.equal(C.statusTugas(Object.assign({}, t, { before: 'F1' }), '2026-12-02T10:00:00'), 'before');
  assert.equal(C.statusTugas(Object.assign({}, t, { before: 'F1', after: 'F2' }), '2027-01-01T00:00:00'), 'selesai');
  const o = { toko: 'SUPER SATU', kategori: 'Sabun', gagal: ['Price', 'Promo'], batas: '2026-12-03T09:00:00', before: false };
  const w = C.teksTugas(o, 'https://x/tugas.html?t=abc');
  assert.match(w, /SUPER SATU/); assert.match(w, /Price, Promo/); assert.match(w, /3 Des 09\.00 WIT/); assert.match(w, /tugas\.html\?t=abc$/);
  assert.match(C.teksPengingat(o, 'L'), /Sabun di SUPER SATU sudah lewat batas \(3 Des 09\.00 WIT\)\. Foto before dan after belum ada\.\nL$/);
});

test('ringkasan hari per toko: rata-rata, kategori terendah dulu', () => {
  const r = C.ringkasHari([
    { toko_id: 'T1', kategori: 'a', skor: 6, product: true, pack: true, price: true, placement: true, preposition: true, promo: true },
    { toko_id: 'T1', kategori: 'b', skor: 3, product: true, pack: true, price: false, placement: false, preposition: true, promo: false, kendala: 'stok_kosong' },
  ], [{ k: 'a', label: 'Odol' }, { k: 'b', label: 'Sabun' }]);
  assert.equal(r.length, 1); assert.equal(r[0].skor_rata, 4.5);
  assert.deepEqual(r[0].kategori.map(k => k.label), ['Sabun', 'Odol']);
  assert.deepEqual(r[0].kategori[0].gagal, ['Price', 'Placement', 'Promo']);
});

test('ringkasHari memuat catatan per P hanya untuk P yang gagal', () => {
  const kat = [{ k: 'a', label: 'Kat A' }];
  const o = { toko_id: 'T', kategori: 'a', product: true, pack: true, price: false, placement: true, preposition: true, promo: false, skor: 4, catatan_p: { price: 'Tag hilang', product: 'tidak ikut karena Ya' } };
  const r = C.ringkasHari([o], kat)[0].kategori[0];
  assert.deepEqual(r.gagal, ['Price', 'Promo']); assert.deepEqual(r.catatan, ['Price: Tag hilang']);
  assert.deepEqual(C.ringkasHari([Object.assign({}, o, { catatan_p: undefined })], kat)[0].kategori[0].catatan, []);
});
