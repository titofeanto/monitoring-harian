// Halaman link tugas (tugas.html?t=): isi tugas, After terkunci sebelum Before, token salah dan kosong, tanpa gulir mendatar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from './serve.mjs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', skip = !fs.existsSync(CHROME);
const PORT = 8938;
async function dom(url, w = 1200) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},1200`, '--virtual-time-budget=6000', '--dump-dom', 'http://localhost:' + PORT + url], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const main = h => h.slice(h.indexOf('<main'));
test('tugas: isi, After terkunci, token salah, link kosong', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = main(await dom('/tugas.html?fx=dummy-tugas&t=' + 'a'.repeat(64)));
    assert.match(h, /SUPER ANGGREK/); assert.match(h, /Rina \(SBA\)/);
    assert.match(h, /Arahan Supervisor:<\/b> Geser rak kompetitor ke kanan/);
    assert.match(h, /<b>Placement<\/b>[\s\S]*Sekarang 40 dari 100 facing \(SOS 40 %\), target 45 %\. Tambah 5 facing Unilever/);
    assert.match(h, /<b>Promo<\/b>[\s\S]*Jalankan promo yang berlaku/);
    assert.match(h, /Skor saat dinilai 4 dari 6\. Kendala: Perlu nego dengan PIC toko\. Catatan: Janjian hari Senin/);
    assert.match(h, /Catatan Supervisor:<\/b> Geser rak kompetitor ke kanan/); assert.match(h, /Catatan Supervisor:<\/b> Pasang wobbler promo Desember/);
    assert.match(h, /Kondisi saat dinilai/);
    assert.match(h, /Ambil foto before<input[^>]*data-up="before"(?![^>]*disabled)/);
    assert.match(h, /Kirim foto before dulu/); assert.ok(!/data-up="after"/.test(h));
    assert.ok(!/NaN|undefined|tabsNav/.test(h));
    assert.match(main(await dom('/tugas.html?fx=dummy-tugas-salah&t=' + 'f'.repeat(64))), /Tugas tidak bisa dibuka[\s\S]*Link tugas tidak valid/);
    assert.match(main(await dom('/tugas.html?fx=dummy-tugas')), /Link tidak lengkap/);
  } finally { srv.close(); }
});
test('tanpa gulir mendatar di 820', { skip }, async () => {
  const srv = await startServer(PORT, 'dark');
  try { const r = /data-sw="(\d+)\/(\d+)"/.exec(await dom('/tugas.html?fx=dummy-tugas&probe=1&t=' + 'a'.repeat(64), 820)).slice(1).map(Number); assert.ok(r[0] <= r[1], String(r)); } finally { srv.close(); }
});
