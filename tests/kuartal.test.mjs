// Ringkasan penyetaraan kuartal SS (MonitoringHarian.kuartalRingkas): selisih, yang harus dikejar ke 95 persen, insentif batas bawah per bulan. Angka dihitung tangan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const win = {};
const load = f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} });
['util.js', 'kunjungan-calc.js', 'app.js'].forEach(load);
const M = win.MonitoringHarian;
const plain = x => JSON.parse(JSON.stringify(x));
const bln = (t, a) => ({ target: t, aktual: a });
const kt = (a1, a2, a3, lengkap = true) => ({ bulan: [bln(1000, a1), bln(1000, a2), bln(1000, a3)], totalTarget: 3000, totalAktual: lengkap ? a1 + a2 + a3 : null, lengkap });
const rules = (extra = {}) => ({ comps: [{ id: 'ss', tipe: 'ss_total', dsr: [], tiers: { juara: 1.1, achieve: 1, bawah: 0.8 }, jasper: { juara: 300000, achieve: 200000, bawah: 100000 } }].concat(extra.comps || []) });

test('belum 95 persen: selisih per bulan dan total, perlu dikejar dan per hari, insentif hanya potensi', () => {
  const r = plain(M.kuartalRingkas(kt(600, 1100, 400), rules(), 5, 'D1'));
  assert.deepEqual(r.selisih, [-400, 100, -600]); assert.equal(r.selisihTotal, -900);
  assert.equal(r.lolos, false); assert.equal(r.perlu, 750); assert.equal(r.perHari, 150);
  assert.deepEqual(r.bulanBawah, [0, 2], 'Okt 60 persen dan Des 40 persen di bawah batas bawah 80 persen');
  assert.equal(r.insentif, 0, 'belum lolos 95 persen: belum dibayar'); assert.equal(r.potensi, 200000);
});

test('lolos 95 persen: hanya bulan di bawah batas bawah dibayar batas bawah SS total', () => {
  const r = plain(M.kuartalRingkas(kt(700, 1300, 1000), rules(), 0, 'D1'));
  assert.equal(r.lolos, true); assert.equal(r.perlu, 0); assert.equal(r.perHari, null, 'tanpa hari kerja tersisa');
  assert.deepEqual(r.bulanBawah, [0]); assert.equal(r.insentif, 100000);
  const semua = plain(M.kuartalRingkas(kt(900, 1100, 950), rules(), 0, 'D1'));
  assert.deepEqual(semua.bulanBawah, []); assert.equal(semua.insentif, 0, 'semua bulan di atas batas bawah: tidak ada yang disetarakan');
});

test('bulan belum disimpan: tanpa perlu dikejar dan insentif; hanya SS total milik DSR itu; tanpa batas bawah', () => {
  const k = kt(600, null, 400, false); k.bulan[1].aktual = null;
  const r = plain(M.kuartalRingkas(k, rules(), 5, 'D1'));
  assert.deepEqual([r.perlu, r.lolos, r.insentif, r.potensi], [null, null, null, null]); assert.deepEqual(r.selisih, [-400, null, -600]); assert.equal(r.selisihTotal, null);
  const lain = plain(M.kuartalRingkas(kt(700, 1300, 1000), { comps: [{ id: 'x', tipe: 'ss_total', dsr: ['D9'], tiers: { bawah: 0.8 }, jasper: { bawah: 5 } }] }, 0, 'D1'));
  assert.equal(lain.insentif, null, 'komponen khusus DSR lain tidak berlaku');
  const nol = plain(M.kuartalRingkas(kt(700, 1300, 1000), { comps: [{ id: 'x', tipe: 'ss_total', dsr: [], tiers: { juara: 1.1, achieve: 1, bawah: 0 }, jasper: { bawah: 0 } }] }, 0, 'D1'));
  assert.equal(nol.insentif, null, 'brief tanpa batas bawah: tidak ada yang dihitung');
});
