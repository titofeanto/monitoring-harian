// Dialog Brief Jasper (assets/brief.js), dibuka dari menu samping. Fixture sintetis dummy-brief*.json (gambar 1x1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { startServer } from './serve.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const skip = !fs.existsSync(CHROME) && 'Chrome tidak ada';
const click = s => '&click=' + encodeURIComponent(s);
async function dom(port, q, theme = 'light', w = 390) {
  const srv = await startServer(port, theme), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'br-prof-'));
  try {
    return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},1400`, '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}/index.html?probe=1&fx=dummy-kunj-sales${q}`], { timeout: 90000, maxBuffer: 64 * 1024 * 1024 })).stdout;
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
}
const dlg = h => (/<dialog class="brf"[\s\S]*?<\/dialog>/.exec(h) || [''])[0];

test('Brief Jasper: tombol di menu membuka dialog, salesman hanya melihat halaman miliknya tanpa pilihan peran', { skip }, async () => {
  const d = dlg(await dom(8911, '&br=dummy-brief' + click('.side-i[data-brief]')));
  assert.match(d, /^<dialog class="brf"[^>]* open/, 'dialog terbuka');
  assert.equal((d.match(/<figure class="brf-p">/g) || []).length, 2, 'dua halaman');
  assert.match(d, /Q4 2026 · diupload 14 Des · untuk Salesman/); assert.match(d, /<figcaption>Halaman 19<\/figcaption>/); assert.match(d, /<figcaption>Halaman 20<\/figcaption>/);
  assert.match(d, /id="brfTabs"[^>]*hidden/, 'satu peran: tanpa pilihan');
  assert.match(d, /alt="Halaman 19 Jasper Brief untuk Salesman"/);
});

test('Brief Jasper: akun yang boleh banyak peran melihat pilihan peran, pilih DSS atau OM, OM yang belum diupload diredupkan', { skip }, async () => {
  const d = dlg(await dom(8912, '&br=dummy-brief-pusat' + click('.side-i[data-brief]')));
  assert.doesNotMatch(d, /id="brfTabs"[^>]*hidden/);
  assert.match(d, /data-brp="dss" aria-pressed="true">DSS</); assert.match(d, /data-brp="om" aria-pressed="false" class="z">OM</); assert.doesNotMatch(d, /data-brp="sr"/, 'akun DT tidak melihat pilihan salesman');
  assert.equal((d.match(/<figure class="brf-p">/g) || []).length, 1);
});

test('Brief Jasper: belum diupload menjelaskan langkahnya, dan galat server tidak merusak halaman', { skip }, async () => {
  const k = dlg(await dom(8913, '&br=dummy-brief-kosong' + click('.side-i[data-brief]')));
  assert.match(k, /Brief untuk Salesman belum diupload\. Minta Deputy Account Manager mengunggahnya lewat tool upload\./); assert.doesNotMatch(k, /<figure/);
  const g = dlg(await dom(8914, click('.side-i[data-brief]')));
  assert.match(g, /Brief belum bisa dimuat/); assert.match(g, /id="brfRetry"/);
});

test('Brief Jasper: teks dari server tidak dieksekusi, gambar selain JPEG data URL dibuang', { skip }, async () => {
  const h = await dom(8915, '&br=dummy-brief-xss' + click('.side-i[data-brief]')), d = dlg(h);
  assert.equal((d.match(/<figure class="brf-p">/g) || []).length, 1, 'hanya gambar JPEG yang sah');
  assert.doesNotMatch(d, /<img src=x|javascript:|<b>x<\/b>/); assert.doesNotMatch(h, /window\.__errs=\[[^\]]+\]/);
});
