// Server uji tampilan: menyajikan akar repo di http://localhost:8780 tanpa dependensi.
// Untuk halaman HTML, skrip di awal <head> mengalihkan SEMUA panggilan fetch ke script.google.com ke berkas
// fixture lokal (?fx=nama, bawaan gs-live), jadi uji tidak pernah menyentuh Apps Script produksi.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 8780;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

const STUB = `<script>
// Waktu tetap khusus skenario Jasper dengan data 17 November.
if (new URLSearchParams(location.search).has('jasNow')) {
  const Base = Date;
  window.Date = class extends Base {
    constructor(...a) { super(...(a.length ? a : [Base.UTC(2026,10,18,0)])); }
    static now() { return Base.UTC(2026,10,18,0); }
  };
}
Object.defineProperty(window, 'APP_CONFIG', { configurable: true, get() { return this.__cfg; }, set(v) { this.__cfg = Object.assign(v, { FOTO_URL: v.FOTO_URL || 'https://script.google.com/macros/s/TEST/exec' }); } });
window.__errs = []; window.addEventListener('error', e => window.__errs.push(String(e.message))); window.addEventListener('unhandledrejection', e => window.__errs.push('promise: ' + (e.reason && e.reason.message || e.reason))); { const ce = console.error; console.error = function () { window.__errs.push(Array.prototype.join.call(arguments, ' ')); return ce.apply(console, arguments); }; }
localStorage.setItem('mh_code', 'demo'); localStorage.removeItem('mh_gs_cache'); localStorage.removeItem('mh_gs_tab');
const FX = '/tests/ui/fixtures/' + (new URLSearchParams(location.search).get('fx') || 'gs-live') + '.json';
const of = window.fetch;
// ?mhpusat=1: balasan tanpa &dt= jadi mode pusat dengan dua DT; dengan &dt= memakai fixture DT (uji tampilan Semua DT).
const MHP = new URLSearchParams(location.search).get('mhpusat');
// ?multi=hadir: hanya view=hadir. ?multi=1: view=rank dan view=hadir memakai fixture dummy-rank / dummy-hadir (tab Jasper Saya memanggil tiga view).
const MULTI = new URLSearchParams(location.search).get('multi');
// Daftar SKU SBA App (sku-lmt-spm.json di github.io) selalu memakai fixture sintetis dummy-sku.json.
// ?p6=1: view=p6 dan view=p6img dari server foto memakai fixture dummy-p6 / dummy-p6img (bagian 6P di tab Laporan).
const P6X = new URLSearchParams(location.search).get('p6');
// ?sd=<fixture>: view=sstd (Checklist SSTD di halaman Penilaian 6P) memakai fixture itu; tanpa ?sd= balasannya galat, jadi bagian SSTD tersembunyi dan fixture lain tidak ikut terbaca.
const SDX = new URLSearchParams(location.search).get('sd');
// ?br=<fixture>: balasan POST muatBrief (dialog Brief Jasper) memakai fixture itu; tanpa ?br= balasannya galat.
const BRX = new URLSearchParams(location.search).get('br');
const P6F = (u, o) => P6X && o && o.method === 'POST' && typeof o.body === 'string' && o.body.indexOf('"muatP6"') >= 0 ? of('/tests/ui/fixtures/' + (P6X === 'kunj' ? 'dummy-p6-kunj' : 'dummy-p6') + '.json') : null;
const BRF = (u, o) => o && o.method === 'POST' && typeof o.body === 'string' && o.body.indexOf('"muatBrief"') >= 0 ? (BRX ? of('/tests/ui/fixtures/' + BRX + '.json') : Promise.resolve(new Response(JSON.stringify({ error: 'unknown_action' })))) : null;
const SDF = u => /[?&]view=sstd(&|$)/.test(String(u)) ? (SDX ? of('/tests/ui/fixtures/' + SDX + '.json') : Promise.resolve(new Response(JSON.stringify({ error: 'unknown_view' })))) : null;
const FETCH0 = (u, o) => String(u).includes('sku-lmt-spm.json') ? of('/tests/ui/fixtures/dummy-sku.json') : !String(u).includes('script.google.com') ? of(u, o) : P6X && /[?&]view=p6img/.test(String(u)) ? of('/tests/ui/fixtures/dummy-p6img.json') : P6X && /[?&]view=p6&/.test(String(u)) ? of('/tests/ui/fixtures/' + (P6X === 'kunj' ? 'dummy-p6-kunj' : 'dummy-p6') + '.json') : MULTI && (MULTI === 'hadir' ? /[?&]view=hadir/ : /[?&]view=(rank|hadir)/).test(String(u)) ? of('/tests/ui/fixtures/dummy-' + /view=(rank|hadir)/.exec(String(u))[1] + '.json') : MHP && !/[?&]dt=/.test(String(u)) ? Promise.resolve(new Response(JSON.stringify({ mode: 'pusat', dts: [{ kode: 'D01', nama: 'DT Uji A' }, { kode: 'D02', nama: 'DT Uji B' }] }))) : of(FX);
// Tulis brief taktis (Distribusi SKU): simpanTaktis dan hapusTaktis dijawab sukses tanpa menyentuh server.
const TKF = (u, o) => o && o.method === 'POST' && typeof o.body === 'string' && (o.body.indexOf('"simpanTaktis"') >= 0 || o.body.indexOf('"hapusTaktis"') >= 0) ? Promise.resolve(new Response(JSON.stringify({ ok: true, id: 'T1', kode: 3 }))) : null;
// Arsip sintetis hanya untuk pengujian Agenda.
function agendaFixture(u) {
  if (!new URLSearchParams(location.search).has('agDemo') || !String(u).includes('script.google.com') || String(u).includes('view=')) return null;
  return of('/tests/ui/fixtures/dummy-mh.json').then(r=>r.json()).then(p=>{
    if(new URLSearchParams(location.search).has('buyDemo')){
      p.arsip=Array.from({length:22},(_,i)=>new Date(Date.UTC(2025,i,1)).toISOString().slice(0,7));
      const per=new URL(String(u)).searchParams.get('periode');
      if(p.arsip.includes(per)){
        p.periodeLihat=p.config.periode=per;
        const a=p.tabs.DMS_EXTRACT;
        p.tabs.DMS_EXTRACT=[a[0],...['A1011','A1005'].map((id,i)=>{
          const r=a[1].slice();r[4]=id;r[9]=per+'-04';
          r[3]=(i+1)*(1000000+100000*p.arsip.indexOf(per));return r;
        })];
      }
      return new Response(JSON.stringify(p));
    }
    p.arsip=['2026-10'];
    if (new URL(String(u)).searchParams.get('periode')==='2026-10') {
      p.periodeLihat=p.config.periode='2026-10';
      p.tabs.DMS_EXTRACT.slice(1).forEach((r,i)=>{
        r[9]=r[9].replace('2026-11','2026-10');
        r[3]=Math.round(r[3]*1.15);
        if(i%29===0)r[7]='SKU-DEMO';
      });
    }
    return new Response(JSON.stringify(p));
  });
}
window.fetch = (u, o) => agendaFixture(u) || TKF(u, o) || P6F(u, o) || BRF(u, o) || SDF(u) || FETCH0(u, o);
// ?click=<selector>[|<selector>|key:Escape...]: ketuk elemen itu (berurutan) setelah halaman terisi, untuk memotret modal, laci menu dsb.
// Langkah "key:Nama" mengirim tombol itu ke elemen yang sedang fokus ("key:ctrl+k" atau "key:meta+k" dengan pengubah). Langkah "type:teks" mengisi kolom yang sedang fokus. Langkah "swipe:x0,x1" menggeser jari mendatar dari x0 ke x1 (y 400).
const CLICK = new URLSearchParams(location.search).get('click');
if (CLICK) { const steps = CLICK.split('|'); let i = 0, n = 0; const t = setInterval(() => {
  const st = steps[i]; if (st === undefined) { clearInterval(t); return; }
  if (st.indexOf('swipe:') === 0) { const mb = document.getElementById('menuBtn'); if (!mb || !mb.getClientRects().length) { if (++n > 40) clearInterval(t); return; } const [a, b] = st.slice(6).split(',').map(Number), y = 400, tgt = document.elementFromPoint(a, y) || document.body;
    const tc = x => new Touch({ identifier: 1, target: tgt, clientX: x, clientY: y });
    const fire = (ty, x) => tgt.dispatchEvent(new TouchEvent(ty, { bubbles: true, cancelable: true, touches: ty === 'touchend' ? [] : [tc(x)], changedTouches: [tc(x)] }));
    fire('touchstart', a); for (let k = 1; k <= 6; k++) fire('touchmove', a + (b - a) * k / 6); fire('touchend', b); i++; n = 0; return; }
  if (st.indexOf('key:') === 0) { const p = st.slice(4).split('+'), k = p.pop(); (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: p.includes('ctrl'), metaKey: p.includes('meta'), bubbles: true })); i++; n = 0; return; }
  if (st.indexOf('type:') === 0) { const a = document.activeElement; if (a && a.tagName === 'INPUT') { a.value = st.slice(5); a.dispatchEvent(new Event('input', { bubbles: true })); i++; n = 0; } else if (++n > 40) clearInterval(t); return; }
  if(st.startsWith('select:')) {
    const [,id,value]=st.split(':'), sel=document.getElementById(id);
    if(sel && sel.getClientRects().length){sel.value=value;sel.dispatchEvent(new Event('change',{bubbles:true}));i++;n=0;}
    else if(++n>40)clearInterval(t);
    return;
  }
  if(st.startsWith('scroll:')){
    const target=document.querySelector(st.slice(7));
    if(target && target.getClientRects().length){target.scrollIntoView({block:'center',behavior:'instant'});i++;n=0;}
    else if(++n>40)clearInterval(t);
    return;
  }
  const el = document.querySelector(st);
  if (el && el.getClientRects().length) { if (el.tagName === 'INPUT' && el.focus) el.focus(); el.click(); i++; n = 0; } else if (++n > 40) clearInterval(t);
}, 200); }
// ?set=<id>=<nilai>|<id>=<nilai>: isi <select> itu (berurutan) dan kirim peristiwa change, untuk menguji filter.
const SET = new URLSearchParams(location.search).get('set');
if (SET) { const steps = SET.split('|'); let i = 0, n = 0; const t = setInterval(() => {
  const st = steps[i]; if (st === undefined) { clearInterval(t); return; }
  const k = st.indexOf('='), el = document.getElementById(st.slice(0, k));
  if (el && el.getClientRects().length) { el.value = st.slice(k + 1); el.dispatchEvent(new Event('change', { bubbles: true })); i++; n = 0; } else if (++n > 40) clearInterval(t);
}, 250); }
// ?probe=1: tulis lebar gulir halaman ke atribut data-sw pada <html> ("scrollWidth/innerWidth") untuk uji gulir mendatar.
if (new URLSearchParams(location.search).get('probe')) setTimeout(() => document.documentElement.setAttribute('data-sw', document.documentElement.scrollWidth + '/' + innerWidth), 2500);
</script>`;

// theme 'light' | 'dark' memaksa tema lewat penulisan ulang CSS (Chrome headless mengikuti tema sistem, bukan pengaturan blink).
export function startServer(port = PORT, theme = '') {
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    // Chrome headless tidak mau lebih sempit dari ~500 px; halaman lebar HP dibungkus iframe supaya media query memakai lebar sebenarnya.
    if (url.pathname === '/__frame') {
      const w = +url.searchParams.get('w') || 390, h = +url.searchParams.get('h') || 1800, u = url.searchParams.get('u') || '/';
      res.writeHead(200, { 'content-type': TYPES['.html'] });
      res.end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#888"><iframe src="' + u.replace(/"/g, '') + '" width="' + w + '" height="' + h + '" style="border:0;display:block"></iframe><script>setTimeout(function(){var f=document.querySelector("iframe");document.documentElement.setAttribute("data-sw",f.contentDocument.documentElement.scrollWidth+"/"+f.width)},3500)</scr' + 'ipt>');
      return;
    }
    // Bungkus untuk pemeriksa tata letak (layout-audit.mjs): iframe selebar target + probe yang menulis hasil ke <script id="audit">.
    if (url.pathname === '/__auditframe') {
      const w = +url.searchParams.get('w') || 390, h = +url.searchParams.get('h') || 900, u = url.searchParams.get('u') || '/';
      res.writeHead(200, { 'content-type': TYPES['.html'] });
      res.end('<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe src="' + u.replace(/"/g, '') + '" width="' + w + '" height="' + h + '" style="border:0;display:block"></iframe><script src="/tests/ui/' + (url.searchParams.get('p') === 'tip' ? 'tip-probe.js' : 'audit-probe.js') + '"></scr' + 'ipt>');
      return;
    }
    let rel = decodeURIComponent(url.pathname); if (rel === '/') rel = '/index.html';
    const file = path.resolve(ROOT, '.' + rel);
    if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('tidak ada'); return; }
    let body = fs.readFileSync(file);
    const ext = path.extname(file);
    if (ext === '.html') body = Buffer.from(body.toString('utf8').replace(/<head>/i, '<head>' + STUB));
    if (ext === '.css' && theme) body = Buffer.from(body.toString('utf8').split('@media (prefers-color-scheme:dark)').join(theme === 'dark' ? '@media all' : '@media not all'));
    res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  });
  return new Promise(ok => srv.listen(port, () => ok(srv)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().then(() => console.log('http://localhost:' + PORT));
}
