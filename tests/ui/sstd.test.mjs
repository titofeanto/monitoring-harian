// Checklist SSTD di dalam halaman Penilaian 6P (penilaian.html?fx=dummy-p6&sd=dummy-sstd*): panel per toko, form SOS dan ketentuan SSTD, tugas hanya untuk panel belum sesuai,
// tidak tampil untuk akun salesman, rekap per kategori dan per DT, tanpa gulir mendatar, XSS, 6P tidak terganggu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from './serve.mjs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', skip = !fs.existsSync(CHROME);
const PORT = 8942;
async function dom(url, w = 1200) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},1400`, '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:' + PORT + url], { maxBuffer: 16e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const k = s => '&click=' + encodeURIComponent(s);
const sw = h => /data-sw="(\d+)\/(\d+)"/.exec(h).slice(1).map(Number);

test('Supervisor: rekap per kategori, toko, panel dengan status, form SOS dan SSTD, tombol tugas', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/penilaian.html?fx=dummy-p6&sd=dummy-sstd' + k('[data-toko="T01"]'));
    assert.ok(!/id="__errs"/.test(h));
    assert.match(h, /Rekap per kategori, Desember 2026/); assert.match(h, /Panel Satu<\/b><small>1 dari 2 toko dinilai sesuai · 1 belum dinilai<\/small><\/span><span class="p6-skor kurang">50 %/);
    assert.match(h, /Panel Dua<\/b><small>1 dari 1 toko dinilai sesuai/); assert.match(h, /0 dari 2 toko lolos/);
    assert.match(h, /Skin Cleansing<\/b>/); assert.match(h, /id="sdPanel"(?![^>]*hidden)[\s\S]*SUPER ANGGREK/); assert.ok(!/id="sdDlg"[^>]*open/.test(h));
    assert.match(h, /Panel Satu<\/b><small>Dinilai hari ini · tugas belum dikerjakan<\/small><\/span><span class="p6-skor kurang">Belum/);
    assert.match(h, /Panel Dua<\/b><small>Dinilai hari ini<\/small><\/span><span class="p6-skor">Sesuai/);
    assert.match(h, /Tugas perombakan SSTD[\s\S]*Rina \(SBA\)/); assert.match(h, /data-pesan="b{64}"/);
    assert.ok(!/NaN|undefined/.test(h.slice(h.indexOf('<main>'))));
    const d = await dom('/penilaian.html?fx=dummy-p6&sd=dummy-sstd' + k('[data-toko="T01"]|[data-panel="ps"]'));
    assert.match(d, /<dialog[^>]*id="sdDlg"[^>]*open/);
    assert.match(d, /SOS 30 %, target 40 %: <b class="p6-bad">tidak lolos, tambah 4 facing/); assert.match(d, /Ketentuan SSTD: 1 dari 2 Ya, <b>cukup/); assert.match(d, /Panel Satu: <b class="p6-bad">belum sesuai/);
    assert.match(d, /Ketentuan A uji/); assert.match(d, /Contoh: 20 facing: minimal 5 besar/);
    assert.match(d, /Buat tugas perombakan/); assert.match(d, /id="sdSimpan"/); assert.match(d, /Foto rak \(wajib\)/); assert.match(d, /Ganti foto<input/);
    const dua = await dom('/penilaian.html?fx=dummy-p6&sd=dummy-sstd' + k('[data-toko="T01"]|[data-panel="pd"]'));
    assert.match(dua, /Bagian A · target SOS 30 %/); assert.match(dua, /Bagian B · target SOS 50 %/);
    assert.match(dua, /Bagian A: <b class="">sesuai/); assert.ok(!/Buat tugas perombakan/.test(dua), 'panel sesuai tanpa tugas');
    const live = await dom('/penilaian.html?fx=dummy-p6&sd=dummy-sstd' + k('[data-toko="T02"]|[data-panel="pd"]|[data-cek="a:0"][data-v="ya"]'));
    assert.match(live, /Isi facing untuk menghitung SOS/); assert.match(live, /data-cek="a:0" data-v="ya" aria-pressed="true"/); assert.match(live, /Ambil foto rak<input/);
  } finally { srv.close(); }
});

test('akun salesman: lihat saja; pusat: rekap per DT', { skip }, async () => {
  const srv = await startServer(PORT, 'dark');
  try {
    const h = await dom('/penilaian.html?fx=dummy-p6-dt&sd=dummy-sstd-dt' + k('[data-toko="T01"]|[data-panel="ps"]'));
    assert.match(h, /Hanya Supervisor yang menilai/); assert.ok(!/id="sdSimpan"|data-pesan|Buat tugas|data-panel=/.test(h)); assert.match(h, /id="sdPanel"[^>]*hidden/); assert.match(h, /id="sdRekap"[^>]*hidden/);
    const p = await dom('/penilaian.html?fx=dummy-p6-pusat&sd=dummy-sstd-pusat');
    assert.match(p, /Per DT/); assert.match(p, /DT Uji A<\/b><small>0 dari 2 toko lolos visibility SPM/); assert.match(p, /DT Uji B<\/b><small>1 dari 1 toko lolos/);
  } finally { srv.close(); }
});

test('tanpa gulir mendatar 820 dan 1280', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try { for (const w of [820, 1280]) { const r = sw(await dom('/penilaian.html?fx=dummy-p6&sd=dummy-sstd&probe=1' + k('[data-toko="T01"]'), w)); assert.ok(r[0] <= r[1], w + ': ' + r); } } finally { srv.close(); }
});

test('XSS: nama toko, panel, dan ketentuan dari server tidak menjadi HTML', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/penilaian.html?fx=dummy-p6&sd=dummy-sstd-xss' + k('[data-toko="T01"]|[data-panel="ps"]')), m = h.slice(h.indexOf('<main'));
    assert.ok(!/<img src="x"/.test(m)); assert.match(m, /&lt;img src=x onerror=alert\(1\)&gt;/);
  } finally { srv.close(); }
});

test('halaman tugas SSTD: bagian yang gagal dari server, tanpa skor 6P', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/tugas.html?fx=dummy-tugas-sstd&t=' + 'a'.repeat(64)), m = h.slice(h.indexOf('<main'));
    assert.ok(!/id="__errs"/.test(h));
    assert.match(m, /SSTD · Panel Satu/); assert.match(m, /<b>Panel Satu: SOS<\/b><p>Sekarang 12 dari 40 facing/); assert.match(m, /Arahan Supervisor:<\/b> Tambah facing/);
    assert.ok(!/Skor saat dinilai|NaN|undefined/.test(m));
  } finally { srv.close(); }
});

test('akun DT biasa (bukan supervisor) menilai 6P tetapi tidak melihat bagian SSTD', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = await dom('/penilaian.html?fx=dummy-p6-dtnon&sd=dummy-sstd' + k('[data-toko="T01"]'));
    assert.match(h, /Pilih toko supermarket, lalu nilai 6P per kategori/, '6P boleh dinilai');
    assert.doesNotMatch(h, /Rekap per kategori, Desember 2026/, 'rekap SSTD tersembunyi');
    assert.doesNotMatch(h, /Panel Satu/, 'panel SSTD tersembunyi');
  } finally { srv.close(); }
});
