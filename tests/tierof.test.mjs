// Tier insentif: batas 0 atau kosong berarti tier itu tidak ada (brief Jasper SSV hanya punya Achieve 97% dan Batas bawah 95%).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
['util.js', 'app.js'].forEach(f => new Function('window', 'module', fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'))(win, { exports: {} }));
const { tierOf } = win.MonitoringHarian;

test('tierOf: dua tier saja (Achieve 97%, Batas bawah 95%), Juara 0 tidak meloloskan semua orang', () => {
  const t = { juara: 0, achieve: 0.97, bawah: 0.95 };
  assert.equal(tierOf(1.3, t), 'achieve', 'tanpa Juara, capaian tinggi tetap Achieve');
  assert.equal(tierOf(0.97, t), 'achieve');
  assert.equal(tierOf(0.9699, t), 'bawah');
  assert.equal(tierOf(0.95, t), 'bawah');
  assert.equal(tierOf(0.9499, t), 'none');
  assert.equal(tierOf(0, t), 'none');
  assert.equal(tierOf(NaN, t), 'none');
});

test('tierOf: Batas bawah 0 tidak meloloskan capaian rendah; tiga tier tetap bekerja', () => {
  assert.equal(tierOf(0.5, { juara: 0.97, achieve: 0.95, bawah: 0 }), 'none', 'sebelumnya capaian 50% dianggap Batas bawah');
  const t3 = { juara: 1.02, achieve: 1, bawah: 0.95 };
  assert.deepEqual([1.05, 1.01, 0.96, 0.9].map(a => tierOf(a, t3)), ['juara', 'achieve', 'bawah', 'none']);
  assert.equal(tierOf(0.8, { juara: undefined, achieve: undefined, bawah: undefined }), 'none');
});
