// Uji browser: Trading Term (fixture sintetis dummy-tt / dummy-tt-spv / dummy-tt-toko / dummy-tt-mati).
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
async function dom(port, page, query, width = 390) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${width},1400`, '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}/${page}?probe=1${query}`], { timeout: 60000, maxBuffer: 20e6 });
    return stdout;
  } finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const noScroll = h => { const sw = /data-sw="(\d+)\/(\d+)"/.exec(h); assert.ok(sw && +sw[1] <= +sw[2], 'gulir mendatar: ' + (sw && sw[0])); };
const click = s => '&click=' + encodeURIComponent(s);

test('Trading Term pusat: grup melebihi budget di atas, promo, pembayaran, link', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(8880, 'light');
  try {
    const h = await dom(8880, 'tt.html', '&fx=dummy-tt');
    const names = [...h.matchAll(/data-g="([^"]*)"><span class="fo-n"><b>([^<]*)<\/b>/g)].map(m => m[2]);
    assert.deepEqual(names, ['Grup Uji Sorong', 'Grup Uji Timika']);
    assert.match(h, /Promo melebihi budget/);
    assert.match(h, /id="navTT"(?![^>]*hidden)/);
    noScroll(h);
    const p = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G1"]|[data-tab="promo"]'));
    assert.match(p, /Budget promo konsumen/);
    assert.match(p, /data-bln="2026-10"/);
    assert.doesNotMatch(p, /data-bln="2026-08"/);   // bulan kosong sebelum data pertama tidak ditampilkan
    assert.match(p, /Best Deal · TOKO UJI A1/);
    assert.match(p, /1 perlu dicek/);
    const n = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G1"]|[data-tab="promo"]|[data-bln="2026-11"]'));
    assert.match(n, /Retur penuh, tidak dihitung \(2 faktur\)/);
    assert.doesNotMatch(n.split('Retur penuh, tidak dihitung')[0], /UJI-RP-/);
    noScroll(p);
    const s = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G2"]|[data-tab="promo"]'));
    assert.match(s, /Melebihi budget/);
    const b = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G1"]|[data-tab="bayar"]'));
    assert.match(b, /id="ttAddBayar"/);
    assert.match(b, /Sewa gondola HC Q3/);
    assert.match(b, /Di luar plan/);
    const f = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G1"]|[data-tab="bayar"]|#ttAddBayar'));
    assert.match(f, /<dialog[^>]*id="ttDlg"[^>]*open/);
    assert.match(f, /<option value="ADD">Di luar plan/);
    assert.doesNotMatch(f, /<option value="2.1a">/);   // komponen lewat faktur tidak dibayar manual
    const l = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G1"]|[data-tab="link"]'));
    assert.match(l, /tt-toko\.html\?t=a{64}/);
    const u = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G1"]|[data-tab="upload"]|[data-up="klaim"]'));
    assert.match(u, /<select id="ttKOutlet"><option value="">Pilih toko<\/option>/);
    assert.match(u, /Template_Klaim_Promo_TT\.xlsx/);
    noScroll(u);
    const r = await dom(8880, 'tt.html', '&fx=dummy-tt' + click('[data-g="G1"]'));
    assert.match(r, /Margin untuk kegiatan internal toko/);   // catatan internal tampil untuk pusat
    assert.match(r, /Dalam bentuk tenaga/);
    assert.match(r, /Data belum lengkap: Kode outlet TOKO UJI C belum ada/);
    assert.match(h, /Data belum lengkap/);   // juga tampil di daftar grup
    noScroll(r);
  } finally { srv.close(); }
});

test('Trading Term Supervisor: tanpa tab link, tanpa tombol tambah pembayaran', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(8881, 'light');
  try {
    const h = await dom(8881, 'tt.html', '&fx=dummy-tt-spv' + click('[data-g="G1"]|[data-tab="bayar"]'));
    assert.match(h, /id="ttTabLink"[^>]*hidden/);
    assert.doesNotMatch(h, /id="ttAddBayar"/);
    assert.match(h, /Sewa gondola HC Q3/);
  } finally { srv.close(); }
});

test('Link toko: tanpa catatan internal dan bukti; link mati menampilkan pesan', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(8882, 'light');
  try {
    const h = await dom(8882, 'tt-toko.html', '&fx=dummy-tt-toko&t=' + 'a'.repeat(64));
    assert.match(h, /Grup Uji Timika/);
    assert.match(h, /Budget promo konsumen/);
    assert.doesNotMatch(h, /Margin untuk kegiatan internal/);
    assert.doesNotMatch(h, /EOTTS/);
    assert.doesNotMatch(h, /bukti/i);
    noScroll(h);
    // daftar nota: bulan terakhir terpilih, pasangan retur penuh dipisah, nama toko tampil
    assert.match(h, /<h2>Daftar nota<\/h2>/);
    assert.match(h, /<option value="2026-11">November 2026<\/option>/);
    assert.match(h, /UJI-11-1<\/b><small class="tt-sm">TOKO UJI A1/);
    assert.match(h, /Retur penuh, tidak dihitung \(2 faktur\)<\/summary>[\s\S]*UJI-RP-1[\s\S]*UJI-RP-2/);
    assert.doesNotMatch(h.split('Retur penuh, tidak dihitung')[0], /UJI-RP-/);
    const x = await dom(8882, 'tt-toko.html', '&fx=dummy-tt-toko&t=' + 'a'.repeat(64) + click('#tkUnduh'));
    assert.match(x, /id="tkUnduh">Sudah diunduh</);
    const m = await dom(8882, 'tt-toko.html', '&fx=dummy-tt-mati&t=' + 'b'.repeat(64));
    assert.match(m, /Link tidak berlaku/);
  } finally { srv.close(); }
});

test('Trading Term: teks dari server tidak pernah jadi HTML (nama, komponen, brief, klaim)', { skip: !has && 'Chrome tidak ada' }, async () => {
  const srv = await startServer(8883, 'light');
  const aman = h => { assert.doesNotMatch(h, /<b id="__fzb">/); assert.doesNotMatch(h, /<img src="x"/); };
  try {
    aman(await dom(8883, 'tt.html', '&fx=dummy-tt-xss'));
    for (const t of ['ringkas', 'promo', 'bayar', 'link']) aman(await dom(8883, 'tt.html', '&fx=dummy-tt-xss' + click('[data-g="G1"]|[data-tab="' + t + '"]')));
    aman(await dom(8883, 'tt.html', '&fx=dummy-tt-xss' + click('[data-g="G1"]|[data-tab="promo"]|[data-batch]')));
    aman(await dom(8883, 'tt.html', '&fx=dummy-tt-xss' + click('[data-g="G1"]|[data-tab="promo"]|[data-bln="2026-10"]')));
    aman(await dom(8883, 'tt.html', '&fx=dummy-tt-xss' + click('[data-g="G1"]|[data-tab="bayar"]|[data-bayar="b01"]')));
    aman(await dom(8883, 'tt-toko.html', '&fx=dummy-tt-toko-xss&t=' + 'a'.repeat(64)));
  } finally { srv.close(); }
});
