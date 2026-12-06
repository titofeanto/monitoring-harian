// Pemeriksa aturan flat UI per halaman (satu tombol terisi, link bergaris bawah, tab aktif bertanda). Jalankan manual: node tests/ui/unslop-audit.mjs [--only awalan] [--w 390]
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from './serve.mjs';
import { PAGES } from './layout-audit.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : ''; };
const only = opt('--only'), W = +(opt('--w') || 390), H = 844;
const srv = await startServer(8790, 'light');
const res = [];
for (const p of PAGES) {
  if (only && !p.id.startsWith(only)) continue;
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'unslop-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--user-data-dir=' + prof, `--window-size=${Math.max(W, 500)},900`, '--virtual-time-budget=12000', '--dump-dom', `http://localhost:8790/tests/ui/unslop-frame.html?w=${W}&h=${H}&u=${encodeURIComponent(p.url)}`], { timeout: 90000, maxBuffer: 30e6 });
    const m = stdout.match(/<script type="application\/json" id="unslop">([\s\S]*?)<\/script>/);
    res.push({ page: p.id, ...(m ? JSON.parse(m[1]) : { fail: true }) });
  } catch (e) { res.push({ page: p.id, fail: String(e.message).slice(0, 100) }); }
  fs.rmSync(prof, { recursive: true, force: true });
}
srv.close();
for (const r of res) {
  if (r.fail) { console.log(r.page, 'GAGAL'); continue; }
  console.log(`\n## ${r.page}  terisi=${r.filled.length} linkTanpaGaris=${r.links.length} tab=${r.tabs.length}`);
  if (r.filled.length > 1) console.log('  terisi:', r.filled.map(x => `${x.sel}«${x.t}»`).join(' | '));
  if (r.pressedFill.length) console.log('  pressed-terisi:', r.pressedFill.map(x => `${x.sel}«${x.t}»`).join(' | '));
  if (r.text.length) console.log('  tombol-teks:', r.text.map(x => `${x.sel}«${x.t}»`).join(' | '));
  if (r.links.length) console.log('  link:', r.links.map(x => `${x.sel}«${x.t}»`).join(' | '));
  if (r.tabs.length) console.log('  tab:', r.tabs.filter(x => x.sel_ === 'true').map(x => `${x.t} bb=${x.bb} td=${x.td} bs=${x.bs} bg=${x.bg}`).join(' | '));
}
