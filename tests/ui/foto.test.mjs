// Uji browser: halaman Foto Toko (fixture dummy-foto): daftar toko, tab Cek hanya untuk spv/pusat, dialog kirim, tanpa gulir mendatar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startServer } from './serve.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const has = fs.existsSync(CHROME);
async function dom(port, query, width = 600) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'foto-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${width},1400`, '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}/foto.html?fx=dummy-foto&probe=1${query}`], { timeout: 60000, maxBuffer: 20e6 });
    return stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}

test('Foto Toko: toko urut perlu diulang dulu, status per jenis, tab Cek untuk Supervisor, tanpa gulir mendatar', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(8791, 'light');
  try {
    const h = await dom(8791, '');
    const names = [...h.matchAll(/<li><button type="button" class="fo-i" data-toko="[^"]*"><span class="fo-n"><b>([^<]*)<\/b>/g)].map(m => m[1]);
    assert.equal(names.length, 6);
    assert.equal(names[0], 'TOKO ANGGREK');   // ada yang perlu diulang
    assert.match(h, /fo-s ulang">Perlu diulang/);
    assert.match(h, /fo-s lama">Foto minggu lalu/);
    assert.match(h, /id="foTabCek"(?![^>]*hidden)/);
    const sw = /data-sw="(\d+)\/(\d+)"/.exec(h); assert.ok(sw && +sw[1] <= +sw[2], 'gulir mendatar: ' + (sw && sw[0]));
    const d = await dom(8791, '&click=' + encodeURIComponent('[data-toko="T01"]'));
    assert.match(d, /<dialog[^>]*id="foDlg"[^>]*open/);
    assert.match(d, /Alasan:<\/b> Rak terpotong/);
    assert.match(d, /id="foSend"[^>]*disabled/);   // belum ada foto: tombol kirim mati
    const c = await dom(8791, '&click=' + encodeURIComponent('[data-tab="cek"]'));
    assert.match(c, /2 foto, yang paling lama menunggu di atas/);
  } finally { srv.close(); }
});
