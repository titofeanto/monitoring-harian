// Banded: ringkasan per kategori, hanya kategori terpilih yang tampil, satu baris terbuka.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from './serve.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const has = fs.existsSync(CHROME), PORT = 8797;

async function dom(clicks) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-prof-'));
  const srv = await startServer(PORT, 'light');
  try {
    const url = `http://localhost:${PORT}/great-sales.html?fx=dummy-gs-pusat${clicks ? '&click=' + encodeURIComponent(clicks) : ''}#banded`;
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=600,900', '--virtual-time-budget=6000', '--dump-dom', url], { timeout: 60000, maxBuffer: 32e6 });
    return stdout.slice(stdout.indexOf('id="secBanded"'), stdout.indexOf('id="tab-toko"'));
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
}
const baris = h => (h.match(/data-bdr="/g) || []).length;

test('bawaan: Supermarket per toko, hanya kategori pertama yang berisi', { skip: !has && 'Chrome tidak ada' }, async () => {
  const h = await dom('');
  assert.match(h, /data-bch="SPM" aria-pressed="true"/);
  assert.match(h, /data-bdk="dekat" aria-pressed="true"/);
  assert.match(h, /Tinggal 1-2 SKU · 2</);
  assert.equal(baris(h), 2);
});

test('pilih Tercapai: 5 baris dulu, lalu tambah 5', { skip: !has && 'Chrome tidak ada' }, async () => {
  assert.equal(baris(await dom('[data-bdk="hit"]')), 5);
  assert.equal(baris(await dom('[data-bdk="hit"]|[data-bdmore]')), 10);
});

test('satu baris terbuka, tombolnya jadi Tutup dan bisa menutup', { skip: !has && 'Chrome tidak ada' }, async () => {
  const h = await dom('#secBanded .po-r-a');
  assert.equal((h.match(/po-card open/g) || []).length, 1);
  assert.match(h, />Tutup<\/button>/);
  assert.match(h, /Belum dibeli \(\d+ SKU\)/);
  assert.equal((await dom('#secBanded .po-r-a|#secBanded .po-r-a')).includes('po-card open'), false);
});

test('Per SKU dan Local Minis', { skip: !has && 'Chrome tidak ada' }, async () => {
  assert.match(await dom('[data-bv="sku"]'), /data-bdk="rendah"/);
  assert.match(await dom('[data-bch="MINIS"]'), /data-bch="MINIS" aria-pressed="true"/);
});
