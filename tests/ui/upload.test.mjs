// Tool upload (upload-tool/Index.html) dengan google.script.run palsu: status, alur pilih-konfirmasi-hasil, dan tiap pembaca file memakai file contohnya sendiri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const skip = !fs.existsSync(CHROME) && 'Chrome tidak ada';
const SRC = new URL('../../upload-tool/Index.html', import.meta.url);
const box = (key, level, text, bk) => ({ key, level, text, hasBackup: !!bk, backupRows: 9 });
const spec = (key, group, o) => Object.assign({ key, label: key, group, desc: 'Deskripsi ' + key, accept: '.xlsx,.csv', replaceWarn: '', needsDate: false, dateOptional: false, dateLabel: '' }, o);
const DATA = {
  getInit: { today: '2026-12-02', dts: [{ kode: 'D01', nama: 'Timika' }, { kode: 'D02', nama: 'Sorong' }], specs: [spec('DMS_EXTRACT', 'daily', { replaceWarn: 'x' }), spec('TARGET', 'monthly'), spec('DSR', 'ref', { replaceWarn: 'x' }), spec('SKU_KPI', 'ref')] },
  getStokStatus: { harga: { level: 'green', text: '9 SKU' }, jual: { level: 'amber', text: 'Data sampai Sep 2026, closing Nov 2026 belum masuk' }, flag: { level: 'green', text: 'SAT 1' }, hadir: { level: 'green', text: 'Timika: data s.d. 1 Des', dts: [] }, stok: [{ nama: 'Timika', level: 'green', text: 'a' }, { nama: 'Sorong', level: 'amber', text: 'stok per 29 Nov 2026' }] },
  getGreatSalesStatus: { level: 'green', text: 'Rank 9' }, getPsStatus: { level: 'red', text: 'Belum pernah diupload', targets: [{ dist_nama: 'Timika', target_full: 1, target_lite: 2 }] },
  getGsRefStatus: { level: 'green', text: 'ok', cfg: { remark_spm: 'A' }, rekap: [] }, getAsrtTargets: [{ dist_nama: 'Timika', channel: 'LOCAL MINIS', target_lines: 5 }],
  getJualRingkas: { dts: { "15168386": { nama: "Timika", bln: {} }, '18078740': { nama: 'Sorong', bln: { '2026-09': 3000, '2026-10': 90000000 } } } },
  getProdukHierStatus: { level: 'green', text: '20.479 SKU terpetakan' },
  getBriefStatus: { level: 'green', text: 'Q4 2026: Salesman 1 halaman, DSS 1 halaman, OM 1 halaman', label: 'Q4 2026' },
  getSalesAkun: { level: 'green', text: '1 akun salesman aktif', dts: [{ kode: 'D01', nama: 'Timika', pasangan: '21-22', dsr: [{ kode: '21', nama: 'Sales A', akun: 'aktif' }, { kode: '22', nama: 'Sales B', akun: '' }] }] },
  getStatus: null,
};
const STATUS = k => ({ expected: '2026-12-01', global: k === 'D01' ? [{ level: 'red', text: 'CONFIG periode masih Nov 2026' }] : [], boxes: [box('DMS_EXTRACT', k === 'D01' ? 'amber' : 'green', k === 'D01' ? 'data baru s.d. 29 Nov 2026' : 'Sudah update', true), box('TARGET', 'green', 'ada'), box('DSR', 'green', 'Terisi (3 baris)'), Object.assign(box('SKU_KPI', 'amber', 'Terisi 3 dari 5 flag (399 baris SKU KPI). Belum ada: Banded, SKU Fokus. NPD Thematic tidak ada (opsional)'), { flags: [{ key: 'COTC', label: 'COTC', rows: 200, ts: Date.UTC(2026, 11, 12, 6, 30), ada: true, via: '', opsional: false }, { key: 'MM', label: 'Market Maker', rows: 199, ts: null, ada: true, via: '', opsional: false }, { key: 'BANDED', label: 'Banded', rows: 0, ts: null, ada: false, via: '', opsional: false }, { key: 'FOKUS', label: 'SKU Fokus', rows: 0, ts: null, ada: false, via: '', opsional: false }, { key: 'NPD', label: 'NPD insentif Jasper', rows: 30, ts: Date.UTC(2026, 11, 10, 1, 5), ada: true, via: 'SKU_NPD', opsional: false }, { key: 'THEMATIC', label: 'NPD Thematic', rows: 0, ts: null, ada: false, via: 'SKU_NPD', opsional: true }] })] });
const stub = after => `<script>window.__errs=[];window.addEventListener('error',e=>__errs.push(e.message));window.addEventListener('unhandledrejection',e=>__errs.push('p:'+(e.reason&&e.reason.message)));window.__calls=[];
const __D=${JSON.stringify(DATA)},__ST=${STATUS.toString()};function box(key,level,text,bk){return{key,level,text,hasBackup:!!bk,backupRows:9}}
const __RET={kosongkanFlagKpi:a=>({ok:true,dibuang:{kpi:a[1]==='COTC'?200:0,npd:0},sisaFokus:a[1]==='FOKUS'?7:0}),buatKodeSales:a=>({ok:true,kode:'KODEUJI'+a[1]+(a[2]||''),nama:a[1]==='22'?'Sales B':'Sales A',dt:'Timika'}),matikanKodeSales:()=>({ok:true,n:1}),simpanPasangan:a=>({ok:true,nilai:a[1],dt:'Timika'}),saveJualSku:a=>({rows:a[0].length,dropped:2,dts:{Sorong:a[0].length}}),saveStokGudang:a=>({dt:'Sorong',rows:a[2].length}),saveHargaPL:a=>({rows:a[0].length,naik:3}),saveSkuFlag:a=>({flag:a[0],rows:a[1].length}),saveKehadiran:a=>({rows:a[0].length,dropped:0,dts:['Timika 5'],dari:'2026-10-01',sampai:'2026-10-03',baru:1}),processUpload:a=>{if(a[0]==='D02')throw new Error('Exception: File ini untuk DT lain');return{rowsWritten:1234,info:'Data s.d. 1 Des 2026',cacheCleared:true,warnings:['Jumlah baris TURUN DRASTIS'],snapshot:null}}};
const __mk=(ok,no)=>new Proxy({},{get:(t,p)=>p==='withSuccessHandler'?f=>__mk(f,no):p==='withFailureHandler'?f=>__mk(ok,f):(...a)=>{__calls.push(p+':'+JSON.stringify(a).slice(0,160));setTimeout(()=>{try{ok(p==="getStatus"?__ST(a[0]):__RET[p]?__RET[p](a):__D[p])}catch(e){no(e)}},20)}});
window.google={script:{run:__mk(()=>{},()=>{})}};
window.addEventListener('load',()=>setTimeout(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms*4)),$=s=>document.querySelector(s);const real=ms=>{const t=Date.now();return new Promise(r=>{(function f(){Date.now()-t>=ms?r():setTimeout(f,20)})()})};const until=async s=>{for(let i=0;i<400&&!$(s);i++)await new Promise(r=>setTimeout(r,50))};
const put=async(sel,key,kind)=>{const o=sampleBooks(key,kind||'SAT'),f=new File([XLSX.write(o.wb,{type:'array',bookType:'xlsx'})],o.name),dt=new DataTransfer();dt.items.add(f);const i=$(sel);i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));await wait(50)};
try{${after || ''}}catch(e){__errs.push('uji:'+e.message)}const o=document.createElement('pre');o.id='__out';o.textContent=JSON.stringify({errs:__errs,calls:__calls});document.body.appendChild(o)},400));</script>`;
async function run(port, after) {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(fs.readFileSync(SRC, 'utf8').replace('<base target="_top">', '').replace('<head>', '<head>' + stub(after))); });
  await new Promise(ok => srv.listen(port, ok));
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'up-prof-'));
  try {
    const { stdout } = await promisify(execFile)(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + prof, '--window-size=600,1200', '--virtual-time-budget=60000', '--dump-dom', `http://localhost:${port}/`], { timeout: 90000, maxBuffer: 30e6 });
    const m = /<pre id="__out">([\s\S]*?)<\/pre>/.exec(stdout); assert.ok(m, 'halaman selesai');
    const o = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    return Object.assign(o, { h: stdout.replace(/<script[\s\S]*?<\/script>/g, '').replace(m[0], '') });
  } finally { srv.close(); fs.rmSync(prof, { recursive: true, force: true }); }
}
const text = h => h.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

test('status: satu angka, per DT digabung, yang beres disembunyikan, catatan CONFIG menyebut DT', { skip }, async () => {
  const r = await run(8891), t = text(r.h);
  assert.deepEqual(r.errs, []);
  assert.match(t, /5 data perlu diurus/); assert.match(t, /Patokan data sampai 1 Des 2026/); assert.match(t, /Timika: CONFIG periode masih Nov 2026/);
  assert.match(t, /Timika: data baru s\.d\. 29 Nov 2026 Sorong: Sudah update/); assert.match(t, /closing Nov 2026 belum masuk/);
  assert.match(r.h, /id="r-DSR" hidden/); assert.match(r.h, /id="r-JUL"(?! hidden)/);
});

test('semua pembaca file browser jalan dengan file contoh, termasuk trend penjualan', { skip }, async () => {
  const r = await run(8892, `$('[data-mode="semua"]').click();
    for (const id of ['JUL','STK','HPL','FLG','HDR']) { $('[data-open="'+id+'"]').click(); await put('[data-file="'+id+'"]',id); $('[data-go="'+id+'"]').click(); await (id==='JUL'?until('[data-yes="JUL"]'):wait(150)); const y=$('[data-yes="'+id+'"]'); if(y)y.click(); if(id==='JUL'){await real(350);$('[data-yes="JUL"]').click();} await wait(900); }`);
  const t = text(r.h); assert.deepEqual(r.errs, []);
  ['saveJualSku', 'saveStokGudang', 'saveHargaPL', 'saveSkuFlag', 'saveKehadiran'].forEach(f => assert.ok(r.calls.some(c => c.startsWith(f + ':')), f + ' terpanggil'));
  assert.match(t, /Trend penjualan tersimpan/); assert.match(t, /3 bulan mulai 2026-08/); assert.match(t, /2 baris dari DT yang tidak terdaftar dilewati/); assert.match(t, /Sorong tersimpan \d+ SKU, stok per 31 Okt 2026/); assert.match(t, /Daftar SKU SAT tersimpan/);
});

test('trend penjualan: periksa bulan terbaca, dua konfirmasi, baru simpan; Batal tidak menyimpan', { skip }, async () => {
  const r = await run(8894, `$('[data-open="JUL"]').click(); await put('[data-file="JUL"]','JUL'); $('[data-go="JUL"]').click(); await until('[data-yes="JUL"]');
    window.__t1=$('#p-JUL').textContent; __calls.push('SIMPAN-SEBELUM:'+__calls.filter(c=>c.startsWith('saveJualSku')).length);
    $('[data-yes="JUL"]').click(); await wait(50); window.__t2=$('#p-JUL').textContent; __calls.push('SIMPAN-STEP2:'+__calls.filter(c=>c.startsWith('saveJualSku')).length);
    $('[data-no="JUL"]').click(); await wait(50); __calls.push('SIMPAN-BATAL:'+__calls.filter(c=>c.startsWith('saveJualSku')).length+':'+($('[data-go="JUL"]')?'tombolperiksa':'x'));
    $('[data-go="JUL"]').click(); await until('[data-yes="JUL"]'); $('[data-yes="JUL"]').click(); await real(350); $('[data-yes="JUL"]').click(); await wait(900); window.__t3=$('#p-JUL').textContent;
    const o=document.createElement('pre');o.id='__x';o.textContent=JSON.stringify({t1:__t1,t2:__t2,t3:__t3});document.body.appendChild(o);`);
  assert.deepEqual(r.errs, []);
  assert.ok(r.calls.includes('SIMPAN-SEBELUM:0') && r.calls.includes('SIMPAN-STEP2:0'), 'belum menyimpan sebelum konfirmasi kedua');
  assert.ok(r.calls.includes('SIMPAN-BATAL:0:tombolperiksa'), 'Batal tidak menyimpan');
  assert.ok(r.calls.some(c => c.startsWith('getJualRingkas')) && r.calls.filter(c => c.startsWith('saveJualSku')).length === 1);
  const m = /<pre id="__x">([\s\S]*?)<\/pre>/.exec(r.h); assert.ok(m, 'teks panel');
  const x = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  assert.match(x.t1, /File memuat 3 bulan, Agu 2026 sampai Okt 2026/); assert.match(x.t1, /tanpa tanggal/);
  assert.match(x.t1, /Okt 2026: Sorong [\d.]+ juta \(ganti 90\.000 juta\)/); assert.match(x.t1, /Agu 2026: Sorong [\d.]+ juta \(baru\)/);
  assert.match(x.t1, /lebih kecil dari data lama/); assert.match(x.t1, /Bulan tertutup terakhir \(Nov 2026\) belum ada di file/); assert.match(x.t1, /Timika tidak ada di file/);
  assert.match(x.t2, /Bulan (Sep 2026, )?Okt 2026 sudah ada/); assert.match(x.t2, /Bulan lain tidak diubah\..*Yakin disimpan\?/);
  assert.match(x.t3, /Trend penjualan tersimpan/);
});

test('per DT: konfirmasi ganti data, hasil per DT, gagal satu DT tidak menutupi yang lain; ekstensi salah ditolak', { skip }, async () => {
  let r = await run(8893, `$('[data-open="DMS_EXTRACT"]').click(); await put('[data-file="DMS_EXTRACT"][data-k="D01"]','JUL'); await put('[data-file="DMS_EXTRACT"][data-k="D02"]','JUL'); $('[data-go="DMS_EXTRACT"]').click(); await wait(100); window.__ask=$('.ask').textContent; __calls.push('ASK:'+__ask); $('[data-yes="DMS_EXTRACT"]').click(); await wait(1200);`);
  let t = text(r.h); assert.deepEqual(r.errs, []);
  assert.ok(r.calls.some(c => /^ASK:Timika, Sorong: data Extract DMS yang sekarang diganti seluruhnya/.test(c)));
  assert.match(t, /Timika tersimpan 1\.234 baris, data s\.d\. 1 Des 2026/); assert.match(t, /Sorong gagal disimpan File ini untuk DT lain/); assert.match(t, /Batalkan upload terakhir Timika/);
  r = await run(8894, `$('[data-open="DMS_EXTRACT"]').click(); const dt=new DataTransfer(); dt.items.add(new File(['x'],'salah.pdf')); const i=$('[data-file="DMS_EXTRACT"][data-k="D01"]'); i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true})); await wait(50); $('[data-go="DMS_EXTRACT"]').click(); await wait(100);`);
  assert.match(text(r.h), /salah\.pdf bukan \.xlsx atau \.csv/); assert.ok(!r.calls.some(c => c.startsWith('processUpload')));
});

test('isian: target, aturan, nama salesman; upload ulang dibatalkan lewat dua ketukan', { skip }, async () => {
  const r = await run(8895, `$('[data-mode="semua"]').click(); for (const id of ['PS','AT','REF','HDR','DMS_EXTRACT']) $('[data-open="'+id+'"]').click();
    $('[data-save="ps"]').click(); $('[data-save="cfg"]').click(); $('[data-save="at"]').click(); await wait(400); $('#hdrNmTxt').value='021-RESTA'; $('[data-save="nama"]').click();
    const b=$('[data-back="DMS_EXTRACT"]'); b.click(); __calls.push('SATU:'+__calls.filter(c=>c.startsWith('restore')).length); $('[data-back="DMS_EXTRACT"]').click(); await wait(300);`);
  ['savePsTargets', 'saveGsConfig', 'saveAsrtTargets', 'saveSalesNama', 'restoreFromBackup'].forEach(f => assert.ok(r.calls.some(c => c.startsWith(f + ':')), f));
  assert.ok(r.calls.includes('SATU:0'));
});

test('Code.gs tool upload: trend kuning bila closing bulan lalu belum masuk', () => {
  const src = fs.readFileSync(new URL('../../upload-tool/Code.gs', import.meta.url), 'utf8');
  const mk = (today, mulai, n) => { const ctx = { SpreadsheetApp: { getActiveSpreadsheet: () => ({}) }, Utilities: { formatDate: () => '' }, Session: { getScriptTimeZone: () => 'x' } }; vm.createContext(ctx); vm.runInContext(src + ';todayIso_=()=>"' + today + '";readRegistry_=()=>[];readTextTab_=(s,n)=>n===JUAL_TAB?[["D","1","IDM","' + mulai + '",Array(' + n + ').fill(1).join(",")]]:[];', ctx); return ctx.getStokStatus().jual; };
  assert.deepEqual({ ...mk('2026-12-02', '2025-01', 21) }, { level: 'amber', text: 'Data sampai Sep 2026, closing Nov 2026 belum masuk' });
  assert.equal(mk('2026-12-02', '2025-01', 23).level, 'green'); assert.equal(mk('2027-01-05', '2025-01', 23).level, 'amber');
});

test('akun salesman: buat kode tampil sekali, matikan butuh dua ketukan, pasangan disimpan', { skip }, async () => {
  const r = await run(8897, `$('[data-mode="semua"]').click(); $('[data-open="SAL"]').click(); await wait(100);
    $('#ks-0-22').value='sagu-sales-22'; $('[data-sal="buat"][data-k="22"]').click(); await wait(300); __calls.push('HASIL:'+$('#res-SAL').textContent);
    const m=$('[data-sal="mati"][data-k="21"]'); m.click(); __calls.push('SATU:'+__calls.filter(c=>c.startsWith('matikanKodeSales')).length); $('[data-sal="mati"][data-k="21"]').click(); await wait(300);
    $('#pas-0').value='21-22'; $('[data-sal="pas"]').click(); await wait(300);`);
  assert.deepEqual(r.errs, []);
  assert.ok(r.calls.some(c => c.startsWith('buatKodeSales:["D01","22","sagu-sales-22"]')), 'kode sendiri ikut dikirim');
  assert.ok(r.calls.some(c => /^HASIL:.*KODEUJI22sagu-sales-22.*tidak bisa ditampilkan lagi/.test(c)), 'kode tampil setelah dibuat');
  assert.ok(r.calls.includes('SATU:0'), 'matikan pertama hanya minta konfirmasi');
  assert.ok(r.calls.some(c => c.startsWith('matikanKodeSales:["D01","21"]')));
  assert.ok(r.calls.some(c => c.startsWith('simpanPasangan:["D01","21-22"]')));
  assert.match(text(r.h), /Pasangan tersimpan Timika: 21-22/);
});

test('Daftar SKU KPI: panel menampilkan flag yang sudah dan belum diupload, jumlah baris, dan waktu upload terakhir', { skip }, async () => {
  const r = await run(8893, `$('[data-mode="semua"]').click(); await wait(100); $('[data-open="SKU_KPI"]').click(); await wait(100);`), t = text(r.h);
  assert.deepEqual(r.errs, []);
  const kf = /<details class="set kf-box" id="kf-SKU_KPI"[\s\S]*?<\/details>/.exec(r.h);
  assert.ok(kf, 'daftar flag tampil di panel'); const k = text(kf[0]);
  assert.doesNotMatch(kf[0], /^<details[^>]* open/, 'terlipat bawaan');
  assert.match(k, /^ ?Status per flag Terisi 3 dari 5 flag\. Belum ada: Banded, SKU Fokus\. NPD Thematic tidak ada \(opsional\)/, 'ringkasan terlihat walau terlipat');
  assert.equal((kf[0].match(/<span class="kf-dot (ok|no|op)"/g) || []).length, 6, 'enam titik status di ringkasan');
  assert.match(k, /Semua DT/, 'dua DT sama: satu daftar');
  assert.match(k, /COTC 200 baris Upload terakhir 12 Des 2026 15\.30 WIT/, 'jumlah baris dan waktu upload (WIT)');
  assert.match(k, /Market Maker 199 baris Waktu upload tidak tercatat/);
  assert.match(k, /Banded belum diupload Upload file yang berisi flag ini/); assert.match(k, /SKU Fokus belum diupload/);
  assert.match(k, /NPD insentif Jasper 30 SKU Upload terakhir 10 Des 2026 10\.05 WIT \(kotak Daftar NPD Jasper\)/, 'NPD Jasper dari Daftar NPD Jasper');
  assert.match(k, /NPD Thematic tidak ada bulan ini Opsional, tidak setiap bulan ada/, 'thematic opsional, bukan belum diupload');
  assert.equal((kf[0].match(/class="kf-r ok"/g) || []).length, 3); assert.equal((kf[0].match(/class="kf-r no"/g) || []).length, 2); assert.equal((kf[0].match(/class="kf-r op"/g) || []).length, 1);
  assert.match(t, /Terisi 3 dari 5 flag \(399 baris SKU KPI\)\. Belum ada: Banded, SKU Fokus\. NPD Thematic tidak ada \(opsional\)/, 'ringkasan di baris kotak');
});

test('Daftar SKU KPI: Kosongkan satu flag minta konfirmasi, memanggil server untuk semua DT, dan Batal tidak memanggil', { skip }, async () => {
  const r = await run(8894, `$('[data-mode="semua"]').click(); await wait(100); $('[data-open="SKU_KPI"]').click(); await wait(100);
    $('[data-kfgo="COTC"]').click(); await wait(100); window.__ask1 = ($('.kf-ask') || {}).textContent || '';
    $('[data-kfno]').click(); await wait(100); window.__after = !!$('.kf-ask');
    $('[data-kfgo="MM"]').click(); await wait(100); $('[data-kfyes]').click(); await wait(400);
    window.__res = ($('#res-SKU_KPI') || {}).textContent || '';`);
  assert.deepEqual(r.errs, []);
  const out = /"calls":\[(.*)\]/.exec(JSON.stringify(r)); assert.ok(out);
  const kosong = r.calls.filter(c => /^kosongkanFlagKpi:/.test(c));
  assert.deepEqual(kosong, ['kosongkanFlagKpi:["D01","MM"]', 'kosongkanFlagKpi:["D02","MM"]'], 'Batal tidak memanggil; Ya memanggil tiap DT');
  assert.match(r.h, /Flag Market Maker dikosongkan/); assert.match(r.h, /Timika: sudah kosong/);
});
