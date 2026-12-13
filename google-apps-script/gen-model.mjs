// Membuat google-apps-script/Model.gs dari Bagian 1 assets/app.js (fungsi murni buildModel), supaya server menghitung
// total DT dengan mesin yang sama dengan halaman. Jalankan: node google-apps-script/gen-model.mjs
import fs from 'node:fs';
const app = fs.readFileSync(new URL('../assets/app.js', import.meta.url), 'utf8');
const a = app.indexOf('const idn = new Intl.NumberFormat'), b = app.indexOf("if (typeof window !== 'undefined') {\n  window.MonitoringHarian");
if (a < 0 || b < 0 || b < a) throw new Error('Penanda Bagian 1 di assets/app.js tidak ditemukan');
const out = `/* DIHASILKAN dari assets/app.js (Bagian 1) oleh google-apps-script/gen-model.mjs. Jangan ubah tangan: ubah app.js lalu jalankan ulang generator. */
const MODEL_ENGINE_ = (function () {
  const window = { MHUtil: { esc: s => String(s) } };
  const Intl = { NumberFormat: function () { return { format: n => String(n) }; } };
${app.slice(a, b)}
  return { buildModel };
})();

/** Total seluruh DSR di DT, hanya angka (tanpa nama atau baris salesman lain). Dipakai akun salesman untuk membandingkan posisinya. */
function dtTotal_(payload) {
  try {
    const m = MODEL_ENGINE_.buildModel(payload), L = m.dsrList;
    if (!L.length) return null;
    const sum = f => L.reduce((n, d) => n + f(d), 0), bu = {};
    Object.keys(L[0].ss.bu).forEach(k => { bu[k] = { t: sum(d => d.ss.bu[k].t), a: sum(d => d.ss.bu[k].a) }; });
    return { n: L.length, ss: { target: sum(d => d.ss.target), aktual: sum(d => d.ss.aktual), kemarin: sum(d => d.ss.omsetKemarin), hariIni: sum(d => d.ss.omsetHariIni), bu: bu }, asrt: { target: sum(d => d.asrt.target), aktual: sum(d => d.asrt.aktual) }, eco: { pjp: sum(d => d.eco.pjp), tx: sum(d => d.eco.tx) } };
  } catch (e) { return null; }
}
`;
fs.writeFileSync(new URL('./Model.gs', import.meta.url), out);
console.log('Model.gs', out.length, 'byte');
