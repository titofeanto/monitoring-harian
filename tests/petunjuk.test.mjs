// Setiap tombol, tautan, dan pilihan di semua halaman punya keterangan hover, dan balonnya berperilaku benar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startServer } from './ui/serve.mjs';
import { TIP_PAGES, tipOne } from './ui/tip-audit.mjs';
const PORT = 8794; let srv;
before(async () => { srv = await startServer(PORT, 'light'); }); after(() => srv.close());

test('semua halaman HTML memuat petunjuk.js', () => {
  const akar = new URL('../', import.meta.url);
  fs.readdirSync(akar).filter(f => f.endsWith('.html')).forEach(f => assert.match(fs.readFileSync(new URL(f, akar), 'utf8'), /assets\/petunjuk\.js\?v=\d+/, f));
});
test('semua tombol di tiap halaman punya keterangan', { timeout: 180000 }, async () => {
  const q = TIP_PAGES.slice(), hasil = [];
  await Promise.all([1, 2, 3].map(async () => { while (q.length) { const p = q.shift(); let r = await tipOne(PORT, p); if (!r.items.length) r = await tipOne(PORT, p); hasil.push(r); } }));   // halaman kosong = belum selesai dimuat saat komputer sibuk; dicoba sekali lagi
  hasil.forEach(r => { assert.deepEqual(r.errs, [], r.page); assert.ok(r.items.length, r.page + ' tanpa tombol'); });
  assert.deepEqual(hasil.flatMap(r => r.items.filter(x => !x.tip).map(x => r.page + ': ' + x.tag + '#' + x.id + '.' + x.cls + ' ' + x.t)), []);
});
test('perilaku balon: jeda, isi, sentuh, klik, Esc, dan title', { timeout: 60000 }, async () => {
  const r = await tipOne(PORT, { id: 'laku', url: '/po-idm.html?fx=dummy-poidm' }, 1440, 900, 'laku');
  assert.deepEqual(r.errs, []);
  assert.deepEqual(r.items, { sentuh: false, sebelumJeda: false, muncul: 'Buka PO RHBQ90001 dan tinjau jumlahnya. Belum menyimpan apa pun.', dijelaskan: true, diLayar: true, esc: false, setelahKlik: false, title: false, dialog: true });
});
