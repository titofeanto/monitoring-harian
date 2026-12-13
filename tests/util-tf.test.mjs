// Aturan warna semua bar menurut timegone (assets/util.js: tf, tfSet, toneTF, tfMark, tgBar, barThin). Data sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../assets/util.js', import.meta.url), 'utf8');
function muat(mem = {}) {
  const ctx = { window: {}, localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } } };
  vm.runInNewContext(src, ctx); return { U: ctx.window.MHUtil, mem };
}

test('toneTF: >= TF hijau, >= 90% TF kuning, sisanya merah; tanpa TF memakai 100%', () => {
  const { U } = muat();
  assert.equal(U.toneTF(0.5, 0.5), 'ok'); assert.equal(U.toneTF(0.7, 0.5), 'ok');
  assert.equal(U.toneTF(0.45, 0.5), 'mid', '90% dari TF tepat'); assert.equal(U.toneTF(0.449, 0.5), 'bad');
  assert.equal(U.toneTF(0.2, 0.5), 'bad'); assert.equal(U.toneTF(0, 0.5), 'bad');
  assert.equal(U.toneTF(0.95, NaN), 'mid', 'tanpa TF = patokan 100%'); assert.equal(U.toneTF(1, NaN), 'ok'); assert.equal(U.toneTF(0.5, 0), 'bad');
  assert.equal(U.toneTF(NaN, 0.5), ''); assert.equal(U.toneTF(null, 0.5), ''); assert.equal(U.toneTF(2, 5), 'ok', 'TF di atas 100% dibatasi 100%');
});

test('tfSet dan tf: nilai dari Monitoring Harian diingat untuk bulan ini; nilai tak sah diabaikan', () => {
  const a = muat(); a.U.tfSet(0.42); assert.equal(a.U.tf(), 0.42); assert.match(a.mem.mh_tf, /"v":0.42/);
  const b = muat(a.mem); assert.equal(b.U.tf(), 0.42, 'halaman lain membaca nilai yang diingat');
  const c = muat(); c.U.tfSet(NaN); c.U.tfSet(0); c.U.tfSet(-1); assert.ok(c.U.tf() > 0 && c.U.tf() <= 1, 'jatuh ke hitungan kalender');
  const lama = muat({ mh_tf: JSON.stringify({ m: '2020-01', v: 0.9 }) }); assert.notEqual(lama.U.tf(), 0.9, 'bulan lain tidak dipakai');
  const rusak = muat({ mh_tf: '{x' }); assert.ok(rusak.U.tf() > 0, 'salinan rusak tidak melempar galat');
  const d = muat(); d.U.tfSet(3); assert.equal(d.U.tf(), 1, 'dibatasi 1');
});

test('tgBar dan barThin: warna menurut TF, garis TF di posisi TF, aria-hidden', () => {
  const { U } = muat();
  const h = U.tgBar(0.6, 'js-bar', 0.5);
  assert.match(h, /class="tg-bar js-bar" data-tf="1" data-tone="ok" aria-hidden="true"/); assert.match(h, /<i style="width:60\.0%"><\/i>/); assert.match(h, /<u class="tf-m" style="left:50\.0%"/);
  assert.match(U.tgBar(0.46, '', 0.5), /data-tone="mid"/); assert.match(U.tgBar(0.1, '', 0.5), /data-tone="bad"/); assert.match(U.tgBar(NaN, '', 0.5), /data-tone="" aria-hidden="true"><i style="width:0\.0%"/);
  const t = U.barThin(0.3, 'ok', 0.5);
  assert.match(t, /class="bar-thin" data-tf="1" data-tone="bad"/, 'tone dari pemanggil diabaikan: aturan TF berlaku untuk semua bar'); assert.match(t, /<u class="tf-m" style="left:50\.0%"/);
  assert.equal(U.tfMark(NaN), ''); assert.match(U.tfMark(1.5), /left:100\.0%/);
});

test('kpiRow: cincin, persen, dan bar mengikuti aturan TF dan punya garis TF', () => {
  const { U } = muat(); U.tfSet(0.5);
  const h = U.kpiRow({ id: 'x', name: 'FOP', p: 0.62, tone: 'bad', big: '62%', target: '', sisa: '' });
  assert.match(h, /class="kpi-row" data-tone="ok"/, 'tone server diganti aturan TF'); assert.match(h, /<span class="kr-bar" data-tf="1"[^>]*><i[^>]*><\/i><u class="tf-m" style="left:50\.0%"/);
  assert.match(U.kpiRow({ id: 'y', name: 'FOP', p: 0.2, tone: 'ok', big: '20%' }), /data-tone="bad"/);
  assert.doesNotMatch(U.kpiRow({ id: 'z', name: 'tanpa target', p: NaN, big: '-' }), /tf-m/, 'tanpa target tidak ada bar');
});

test('tfKuartal: hari kerja kuartal berjalan (Senin sampai Sabtu, tanpa libur) sampai kemarin dibagi total hari kerja kuartal', () => {
  const { U } = muat();
  assert.equal(U.tfKuartal([], new Date(Date.UTC(2026, 9, 8, 3))), 6 / 79, 'Q4 2026: 79 hari kerja, 1 sampai 7 Okt = 6');
  assert.equal(U.tfKuartal(['2026-10-05'], new Date(Date.UTC(2026, 9, 8, 3))), 5 / 78, 'libur 5 Okt dikeluarkan');
  assert.ok(U.tfKuartal([], new Date(Date.UTC(2026, 9, 1, 3))) > 0, 'hari pertama kuartal tidak 0 (toneTF memakai 100% bila TF 0)');
  assert.equal(U.tfKuartal(null, new Date(Date.UTC(2026, 11, 31, 3))), 78 / 79, 'hari terakhir kuartal: sampai kemarin');
});
