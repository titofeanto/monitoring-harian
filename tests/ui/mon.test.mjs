// Monitoring Harian: menu Simulator dan Low Hanging Fruit tetap ada di tampilan Semua DT (kode pusat); Great Sales memakai baris rata.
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
async function dom(port, url) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'mon-prof-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=1200,900', '--virtual-time-budget=9000', '--dump-dom', `http://localhost:${port}${url}`], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const tagOf = (h, id) => (new RegExp('<[^>]*\\sid="' + id + '"[^>]*>').exec(h) || [''])[0];
const hid = (h, id) => / hidden(=|>|\s)/.test(tagOf(h, id));
const click = s => '&click=' + encodeURIComponent(s);

test('Semua DT: Simulator Insentif di menu, minta pilih DT, lalu terbuka', { skip }, async () => {
  const srv = await startServer(8865, 'light');
  try {
    const U = '/index.html?fx=dummy-mh&mhpusat=1';
    let h = await dom(8865, U);
    assert.ok(!hid(h, 'tab-jas') && !h.includes('id="tab-fruit"'), 'menu tidak hilang'); assert.ok(!hid(h, 'p-ring') && hid(h, 'pilihDt'));
    h = await dom(8865, U + click('#tab-jas')); assert.ok(!hid(h, 'pilihDt') && hid(h, 'p-sim') && hid(h, 'p-ring')); assert.match(h, /data-pd="0"/); assert.match(tagOf(h, 'tab-jas'), /aria-current="page"/);
    h = await dom(8865, U + click('[data-pd="0"]') + '#sim'); assert.ok(hid(h, 'pilihDt') && !hid(h, 'p-sim')); assert.match(h, /Estimasi insentif ·/);
    h = await dom(8865, U + '#fruit'); assert.ok(!hid(h, 'pilihDt'), 'tautan dari halaman lain'); assert.ok(!hid(h, 'tab-jas'));
    h = await dom(8865, U + click('#tab-jas|#tab-ring')); assert.ok(!hid(h, 'p-ring') && hid(h, 'pilihDt'));
  } finally { srv.close(); }
});

test('melipat kelompok menu tidak menyembunyikan isi halaman atau kelompok lain', { skip }, async () => {
  const srv = await startServer(8867, 'light');
  try {
    let h = await dom(8867, '/index.html?fx=dummy-mh' + click('#sg3')); assert.ok(!hid(h, 'p-ring')); assert.ok(!hid(h, 'sgl2') && !hid(h, 'sgl3') && !hid(h, 'sgl0'));
    h = await dom(8867, '/index.html?fx=dummy-mh' + click('#sg2')); assert.ok(!hid(h, 'p-ring') && hid(h, 'sgl2'));
    h = await dom(8867, '/index.html?fx=dummy-mh' + click('#sg2|#sg2|#tab-jas')); assert.ok(!hid(h, 'p-jas') && hid(h, 'p-ring') && !hid(h, 'sgl2'));
  } finally { srv.close(); }
});

test('satu DT: Ringkasan, Simulator, tautan lama tanpa galat; rincian lipat', { skip }, async () => {
  const srv = await startServer(8866, 'light');
  try {
    for (const t of ['ring', 'sim', 'fruit']) { const h = await dom(8866, '/index.html?fx=dummy-mh#' + t); assert.ok(!hid(h, 'p-' + (t === 'fruit' ? 'sim' : t)), t); assert.ok(!/id="__errs"/.test(h)); if (t === 'ring') { assert.match(h, /Penjualan SS/); assert.match(h, /<details class="card lipat" data-lk="Omset Harian" open/); } }
  } finally { srv.close(); }
});

test('Isu data: tombol kecil di baris keterangan header, bukan di tengah halaman, dan popup tetap membuka detail', { skip }, async () => {
  const srv = await startServer(8866, 'light');
  try {
    const h = await dom(8866, '/index.html?fx=dummy-mh' + click('#ringIssuesBtn'));
    assert.ok(/<div class="top-s">[\s\S]*?<button[^>]*id="ringIssuesBtn"/.test(h), 'tombol ada di .top-s header');
    assert.ok(!hid(h, 'ringIssuesBtn'), 'tampil bila ada isu'); assert.match(tagOf(h, 'ringIssuesBtn'), /class="top-isu"/);
    assert.doesNotMatch(/<section class="tab" id="p-ring"[\s\S]*?<\/section>/.exec(h)[0], /ringIssuesBtn/, 'tidak lagi di tengah halaman');
    assert.match(h, /id="ringIssuesBtn"[^>]*>[\s\S]*?\d+ isu data<\/button>/); assert.match(tagOf(h, 'ringIssuesBtn'), /aria-label="\d+ isu data, ketuk untuk lihat"/);
    assert.ok(!hid(h, 'dataModal'), 'popup terbuka saat tombol diketuk'); assert.match(h, /Perlu dicek:|Catatan:/);
  } finally { srv.close(); }
});

test('Rekap penyetaraan kuartal: kolom Selisih, Perlu dikejar ke 95 persen, Insentif penyetaraan, syarat batas bawah', { skip }, async () => {
  const srv = await startServer(8866, 'light');
  try {
    const h = await dom(8866, '/index.html?fx=dummy-mh');
    assert.match(h, /Rekap SS 3 Bulan \(Penyetaraan Kuartal\)/);
    assert.match(h, /data-srt="3">Selisih</);
    assert.match(h, /<div class="l">Perlu dikejar<\/div>/); assert.match(h, /<div class="l">Insentif penyetaraan<\/div>/);
    assert.match(h, /hanya membayar batas bawah SS/); assert.match(h, /minimal 95 %/);
  } finally { srv.close(); }
});

test('belanja per toko membedakan libur, kosong, berjalan, dan minggu mendatang', {skip},async()=>{
  const srv=await startServer(8865,'light');
  try {
    const h=await dom(8865,'/index.html?fx=dummy-mh&multi=1&jasNow=1'+click('[data-lk="Toko"] summary|.shopweek details:nth-of-type(2) summary')+'#ring');
    const rows=h.split('class="shopweek-axis"')[1].split('</details>');
    assert.ok(rows[0].includes('W1 Libur') && rows[0].includes('W4 Belum order'));
    assert.ok(rows[1].includes('<details open') && rows[1].includes('W2 Tidak order') && rows[1].includes('W4 Rp') && rows[1].includes('W5 Belum tiba'));
  }finally{srv.close();}
});
