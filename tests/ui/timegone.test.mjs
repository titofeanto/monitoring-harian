// Semua DT: garis timegone tampil di bar atas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from './serve.mjs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', skip = !fs.existsSync(CHROME);
async function dom(url) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=1200,900', '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:8941' + url], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
test('Semua DT: bar capaian SS punya garis timegone', { skip }, async () => {
  const srv = await startServer(8941, 'light');
  try {
    const h = await dom('/index.html?fx=dummy-mh&multi=1');
    assert.match(h, /Garis = timegone \d+(,\d)? ?%/);
    assert.match(h, /<u class="tf-m" style="left:[\d.]+%"/);
  } finally { srv.close(); }
});
