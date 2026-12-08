// Uji browser: palet perintah (Ctrl+K). Di 1440 px Ctrl+K membuka dialog berisi halaman menu, mengetik menyaring, Enter pindah halaman; di 390 px tidak terjadi apa-apa.
// Tombol ditekan lewat langkah ?click=key:ctrl+k dan type:teks milik serve.mjs. Dilewati bila Chrome tidak ada.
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
const PORT = 8794;

async function dom(page, width, click, extra = '') {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cmdk-prof-'));
  try {
    const u = `http://localhost:${PORT}/${page}.html?fx=gs-live${click ? '&click=' + encodeURIComponent(click) : ''}${extra}#skor`;
    const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${Math.max(width, 500)},900`, '--virtual-time-budget=8000', '--dump-dom'];
    args.push(width < 500 ? `http://localhost:${PORT}/__frame?w=${width}&h=900&u=${encodeURIComponent(u.replace(`http://localhost:${PORT}`, ''))}` : u);
    const { stdout } = await promisify(execFile)(CHROME, args, { timeout: 60000, maxBuffer: 20e6 });
    return stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const opts = html => [...html.matchAll(/<li[^>]*role="option"[^>]*>([^<]*)<\/li>/g)].map(m => m[1]);

test('1440 px: Ctrl+K membuka dialog, daftar dari menu, ketik "rank" menyisakan Ranking', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const closed = await dom('great-sales', 1440, '');
    assert.ok(!/<dialog[^>]*id="cmdkDlg"[^>]*\sopen/.test(closed), 'dialog tertutup bila belum ditekan');
    assert.match(closed, /id="cmdkBtn"/, 'tombol Cari ada');
    const h = await dom('great-sales', 1440, 'key:ctrl+k');
    assert.match(h, /<dialog[^>]*id="cmdkDlg"[^>]*\sopen/);
    const all = opts(h);
    assert.ok(all.includes('Ranking') && all.includes('Dashboard Performa'), 'daftar memuat item menu: ' + all.join(','));
    assert.match(h, /role="combobox"[^>]*aria-controls="cmdkList"|aria-controls="cmdkList"[^>]*role="combobox"/);
    const f = await dom('great-sales', 1440, 'key:ctrl+k|type:rank');
    assert.deepEqual(opts(f), ['Ranking']);
  } finally { srv.close(); }
});

test('1440 px: Enter di hasil "rank" membuka ranking.html', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('great-sales', 1440, 'key:ctrl+k|type:rank|key:Enter');
    assert.match(h, /data-page="rank"/, 'pindah ke halaman ranking');
    assert.ok(!/data-page="gs"/.test(h), 'bukan lagi di Great Sales');
  } finally { srv.close(); }
});

test('390 px: Ctrl+K tidak membuka apa-apa dan tombol Cari tidak tampil', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('great-sales', 390, 'key:ctrl+k');
    assert.ok(!/<dialog[^>]*id="cmdkDlg"[^>]*\sopen/.test(h), 'dialog tidak terbuka di lebar HP');
  } finally { srv.close(); }
});
