import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Pemilih varian toko (pilihan HO atau semua outlet), dipakai Ranking, Jasper Saya, dan Laporan.
const store = {};
const win = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
new Function('window', 'localStorage', 'document', fs.readFileSync(new URL('../assets/util.js', import.meta.url), 'utf8'))(win, win.localStorage, undefined);
const T = win.MHToko;

test('bawaan pilihan; set semua tersimpan; nilai aneh jadi pilihan', () => {
  assert.equal(T.get(), 'pilihan');
  T.set('semua'); assert.equal(T.get(), 'semua');
  T.set('apa-saja'); assert.equal(T.get(), 'pilihan');
});
test('hanya peran non-salesman boleh memilih', () => {
  assert.equal(T.bolehPilih('sales'), false);
  ['spv', 'dt', 'pusat'].forEach(p => assert.equal(T.bolehPilih(p), true));
});
test('label dan param URL', () => {
  assert.equal(T.label('pilihan'), 'Toko pilihan HO'); assert.equal(T.label('semua'), 'Semua outlet');
  T.set('semua'); assert.equal(T.param('sales'), ''); assert.equal(T.param('pusat'), '&toko=semua');
});
test('localStorage rusak tidak melempar galat', () => {
  const w = { localStorage: { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } } };
  new Function('window', 'localStorage', 'document', fs.readFileSync(new URL('../assets/util.js', import.meta.url), 'utf8'))(w, w.localStorage, undefined);
  assert.equal(w.MHToko.get(), 'pilihan'); w.MHToko.set('semua');
});

test('bandingTeks: teks selisih JJ dan HO untuk feedback', () => {
  const b = { dt: { kode: 'D1', nama: 'Timika' }, bulan: '2026-10', tanggalData: '2026-10-23', rows: [
    { kpi: 'FOP_SPM', label: 'Weekly FOP SPM', jj: { hit: 12, n: 20, pct: 0.6 }, ho: { pct: 0.55, tanggal: '2026-10-23' }, selisih: 5, perhatian: true },
    { kpi: 'BANDED_SPM', label: 'Banded SPM', jj: { hit: 0, n: 0, pct: null }, ho: null, selisih: null, perhatian: false } ] };
  const t = T.bandingTeks(b);
  assert.match(t, /Timika/); assert.match(t, /Weekly FOP SPM: JJ 12 dari 20 \(60%\), HO 55%, selisih \+5 poin/);
  assert.match(t, /Banded SPM: JJ belum ada, HO belum ada/); assert.ok(!/NaN|undefined|null/.test(t), t);
});
