// Daftar tombol tiap halaman dan keterangan hover-nya. Pakai: node tests/ui/tip-audit.mjs [--semua] [--only idm]
// Tanpa --semua hanya menampilkan yang belum punya keterangan. Keluar 1 bila ada yang kosong.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { PAGES } from './layout-audit.mjs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const k = s => '&click=' + encodeURIComponent(s);
/* Halaman audit tata letak ditambah keadaan yang membuka tombol lain. */
export const TIP_PAGES = PAGES.concat([
  { id: 'idm-belum', url: '/po-idm.html?fx=dummy-poidm#belum' },
  { id: 'idm-po-buka', url: '/po-idm.html?fx=dummy-poidm' + k('.po-card .po-tg') },
  { id: 'idm-barkos-email', url: '/idm-barkos.html?fx=dummy-poidm' + k('[data-bk="email"]') },
  { id: 'cmdk', url: '/ranking.html?fx=dummy-rank' + k('.top-cari') },
]);
export async function tipOne(port, page, w = 1440, h = 1000, mode = '') {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'tip-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},${h}`, '--virtual-time-budget=12000', '--dump-dom',
      `http://localhost:${port}/__auditframe?p=tip&m=${mode}&w=${w}&h=${h}&u=${encodeURIComponent(page.url)}`], { maxBuffer: 64e6, timeout: 60000 });
    const m = stdout.match(/<script type="application\/json" id="audit">([\s\S]*?)<\/script>/);
    return { page: page.id, ...(m ? JSON.parse(m[1]) : { items: [], errs: ['tanpa hasil'] }) };
  } catch (e) { return { page: page.id, items: [], errs: [String(e.message).slice(0, 200)] }; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const semua = process.argv.includes('--semua'), oi = process.argv.indexOf('--only'), only = oi >= 0 ? process.argv[oi + 1] : '';
  const srv = await startServer(8790, 'light'), q = TIP_PAGES.filter(p => p.id.includes(only)), hasil = []; let kosong = 0;
  await Promise.all([1, 2, 3, 4].map(async () => { while (q.length) hasil.push(await tipOne(8790, q.shift())); }));
  srv.close();
  const lihat = new Set();
  hasil.sort((a, b) => a.page < b.page ? -1 : 1).forEach(r => {
    if (r.errs.length) console.log('GALAT', r.page, r.errs.join(' | '));
    r.items.forEach(x => { if (!x.tip) kosong++; if (x.tip && !semua) return; const s = [x.tag, x.id && '#' + x.id, x.cls && '.' + x.cls, x.data && '[' + x.data + ']', x.aria && 'aria:' + x.aria, '"' + x.t + '"', x.tip && '=> ' + x.tip].filter(Boolean).join(' '); if (!lihat.has(s)) { lihat.add(s); console.log(r.page + ': ' + s); } });
  });
  console.log(hasil.length + ' halaman, ' + hasil.reduce((a, r) => a + r.items.length, 0) + ' jenis tombol, ' + kosong + ' tanpa keterangan');
  process.exitCode = kosong ? 1 : 0;
}
