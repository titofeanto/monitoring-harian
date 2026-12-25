// Tab Laporan Sore: gambar dibuat, isi salesman dan Supervisor, ganti salesman, tanpa gulir mendatar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from './serve.mjs';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', skip = !fs.existsSync(CHROME);
const PORT = 8933;
async function dom(url, w = 1200) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'lap-'));
  try { return (await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, `--window-size=${w},900`, '--virtual-time-budget=9000', '--dump-dom', 'http://localhost:' + PORT + url], { timeout: 90000, maxBuffer: 30e6 })).stdout; }
  finally { fs.rmSync(prof, { recursive: true, force: true }); }
}
const panel = h => { const i = h.indexOf('id="p-lap"'); return h.slice(i, h.indexOf('<!-- SIMULATOR -->', i)); };
const U = '/index.html?fx=dummy-mh&multi=1';
const klik = s => '&click=' + encodeURIComponent(s);
test('laporan salesman, ganti nama, rekap Supervisor, gambar jadi', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const all = await dom(U + '#lap'), h = panel(all);
    assert.ok(!/id="__errs"/.test(all));
    assert.match(h, /Laporan · Salesman Timika 1/); assert.match(h, /Toko belanja 17 Nov 2026: \d+/);
    assert.match(h, /Banded: \d+ % \(10 dari 10 toko|Banded: 100 %/); assert.match(h, /SKU Fokus terdistribusi 17 Nov 2026/);
    assert.ok(+/data-tinggi="(\d+)"/.exec(h)[1] > 600);
    assert.ok(!/NaN|undefined|Infinity/.test(h));
    const b = panel(await dom(U + klik('#dsrPicker summary|#dsrChips [data-i="2"]') + '#lap'));
    assert.match(b, /Laporan · Salesman Timika 3/);
    const s = panel(await dom(U + klik('select:lapScope:semua') + '#lap'));
    const f = panel(await dom(U + klik('.lap-isi summary|[data-lisi="jual"]|[data-lisi="toko"]') + '#lap'));
    assert.match(f, /<b>3 dari 5 bagian<\/b>/); const txt = /<pre class="lap-txt">([\s\S]*?)<\/pre>/.exec(f)[1];
    assert.ok(!/Penjualan|Toko belanja/.test(txt), txt); assert.match(txt, /SKU Fokus terdistribusi/);
    assert.match(all, /id="akunCard"[^>]*hidden/); assert.ok(!/id="akunCard"[^>]*hidden/.test(await dom('/index.html?fx=dummy-mh')));
    assert.match(s, /Laporan Supervisor/); assert.match(s, /Salesman Timika 1[\s\S]*Salesman Timika 3/); assert.ok(!/NaN|undefined/.test(s));
  } finally { srv.close(); }
});
test('tanpa Ranking: ditulis belum ada; pusat minta pilih DT; tanpa gulir mendatar', { skip }, async () => {
  const srv = await startServer(PORT, 'dark');
  try {
    assert.match(panel(await dom('/index.html?fx=dummy-mh#lap')), /Banded: belum ada/);
    assert.match(await dom(U + '&mhpusat=1#lap'), /Pilih DT/);
    for (const w of [820, 1280]) { const r = /data-sw="(\d+)\/(\d+)"/.exec(await dom(U + '&probe=1#lap', w)).slice(1).map(Number); assert.ok(r[0] <= r[1], w + ': ' + r); }
  } finally { srv.close(); }
});
test('Supervisor: bagian 6P dan tugas dengan foto rak dan before/after', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const h = panel(await dom(U + '&p6=1' + klik('select:lapScope:semua') + '#lap'));
    const txt = /<pre class="lap-txt">([\s\S]*?)<\/pre>/.exec(h)[1];
    assert.match(txt, /Penilaian 6P (?:hari ini|\d+ \w+ \d{4}): 1 toko/); assert.match(txt, /Tugas perombakan: 1 selesai/);
    assert.ok(+/data-tinggi="(\d+)"/.exec(h)[1] > 2000, 'foto grid dan before/after menambah tinggi');
  } finally { srv.close(); }
});

test('Laporan: jenis Harian grup menyembunyikan pilihan salesman; Supervisor juga; akun salesman tanpa pilihan jenis', { skip }, async () => {
  const srv = await startServer(PORT, 'light');
  try {
    const hr = await dom(U + klik('select:lapScope:harian') + '#lap'), h = panel(hr);
    assert.match(h, /Monitoring Harian · Secondary Sales/); assert.match(h, /Per salesman/); assert.match(h, /Per business unit/);
    assert.match(hr, /id="dsrSec"[^>]*hidden/, 'pilihan salesman hilang di laporan harian');
    const sp = await dom(U + klik('select:lapScope:semua') + '#lap');
    assert.match(sp, /id="dsrSec"[^>]*hidden/, 'pilihan salesman hilang di laporan supervisor');
    const sa = await dom(U + klik('select:lapScope:saya') + '#lap');
    assert.ok(!/id="dsrSec"[^>]*hidden/.test(sa), 'pilihan salesman ada di laporan salesman');
    assert.ok(!/NaN|undefined|Infinity/.test(h));
    const ak = panel(await dom('/index.html?fx=dummy-kunj-sales#lap'));
    assert.ok(!/id="lapScope"/.test(ak), 'akun salesman tidak memilih jenis laporan');
    assert.match(ak, /Laporan · /);
  } finally { srv.close(); }
});

test('pagi dan mingguan memakai satu pratinjau Laporan tanpa mengirim pesan', {skip}, async()=>{
  const srv=await startServer(PORT,'light');
  try{
    for(const [id,label] of [['pagi','Target per hari'],['pekan','Rekap mingguan']]){
      const h=panel(await dom(U+'&jasNow=1'+klik('select:lapFormat:'+id)+'#lap'));
      assert.ok(h.includes(label)); assert.equal((h.match(/data-lwa/g)||[]).length,1);
      assert.equal((h.match(/<canvas class="lap-img"/g)||[]).length,1);
      assert.doesNotMatch(h,/NaN|undefined|Infinity/);
    }
  }finally{srv.close();}
});

test('Ringkas menampilkan teks tanpa daftar toko dan mempertahankan tombol berbagi', {skip}, async () => {
  const srv = await startServer(PORT,'light');
  try {
    const h = panel(await dom(U + klik('select:lapLength:ringkas|[data-preview="teks"]') + '#lap'));
    assert.match(h,/data-preview="teks" aria-pressed="true"/);
    assert.match(h,/Rata-rata per toko positif/);
    assert.doesNotMatch(h,/Swalayan Cahaya/);
    assert.equal((h.match(/data-lwa/g)||[]).length,1);
  } finally { srv.close(); }
});
