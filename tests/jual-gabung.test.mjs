// Tool upload (upload-tool/Code.gs): trend penjualan digabung per bulan, bulan yang sama diganti, bulan lain dan DT lain tidak diubah.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8');
function load(lama) {
  const ctx = { SpreadsheetApp: { getActiveSpreadsheet: () => ({}) }, Utilities: { formatDate: d => d.toISOString().slice(0, 7) }, Session: { getScriptTimeZone: () => 'x' }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } };
  vm.createContext(ctx);
  vm.runInContext(src + ';var __ditulis=null;readRegistry_=()=>[{peran:"dt",sheet_id:"s",dt_kode:"D1",nama_dt:"Timika"},{peran:"dt",sheet_id:"s",dt_kode:"D2",nama_dt:"Sorong"}];readTextTab_=()=>__lama;writeTextTab_=(ss,n,h,r)=>{__ditulis=r};', ctx);
  ctx.__lama = lama; return ctx;
}
const banyak = (dt, mulai, v, n = 60) => Array.from({ length: n }, (_, i) => [dt, String(100 + i), 'GT', mulai, v]);

test('jualGabung_: bulan yang sama diganti, bulan lain tetap, deret diperpanjang', () => {
  const c = load([]);
  const g = c.jualGabung_([['D1', '1', 'GT', '2026-08', '10,20,30']], [['D1', '1', 'GT', '2026-10', '99,40']]);
  assert.deepEqual(JSON.parse(JSON.stringify(g)), [['D1', '1', 'GT', '2026-08', '10,20,99,40']]);
});

test('jualGabung_: DT yang tidak ada di file tidak berubah; kunci lama di bulan yang diganti dan tidak ada di file dikosongkan', () => {
  const c = load([]);
  const lama = [['D1', '1', 'GT', '2026-09', '5,6'], ['D1', '2', 'GT', '2026-09', '7,8'], ['D2', '1', 'GT', '2026-09', '1,2']];
  const g = JSON.parse(JSON.stringify(c.jualGabung_(lama, [['D1', '1', 'GT', '2026-10', '60']])));
  assert.deepEqual(g.find(r => r[0] === 'D1' && r[1] === '1'), ['D1', '1', 'GT', '2026-09', '5,60']);
  assert.deepEqual(g.find(r => r[0] === 'D1' && r[1] === '2'), ['D1', '2', 'GT', '2026-09', '7,0']);
  assert.deepEqual(g.find(r => r[0] === 'D2'), ['D2', '1', 'GT', '2026-09', '1,2']);
});

test('jualGabung_: rentang ganti = bulan pertama sampai terakhir yang punya angka di file; semua nol dibuang', () => {
  const c = load([]);
  const g = JSON.parse(JSON.stringify(c.jualGabung_([['D1', '1', 'GT', '2026-10', '4'], ['D1', '9', 'GT', '2026-10', '3']], [['D1', '1', 'GT', '2026-09', '8'], ['D1', '9', 'GT', '2026-10', '0']])));
  assert.deepEqual(g, [['D1', '1', 'GT', '2026-09', '8,4'], ['D1', '9', 'GT', '2026-09', '0,3']]);
  const h = JSON.parse(JSON.stringify(c.jualGabung_([['D1', '1', 'GT', '2026-10', '4'], ['D1', '9', 'GT', '2026-10', '3']], [['D1', '1', 'GT', '2026-09', '8,1'], ['D1', '9', 'GT', '2026-10', '0']])));
  assert.deepEqual(h, [['D1', '1', 'GT', '2026-09', '8,1']]);
});

test('saveJualSku: tulis hasil gabungan, laporkan bulan ditimpa dan ditambah, DT tak terdaftar dilewati', () => {
  const c = load(banyak('D1', '2026-08', '1,1,1'));
  const r = JSON.parse(JSON.stringify(c.saveJualSku(banyak('D1', '2026-10', '5,5').concat(banyak('X9', '2026-10', '5,5', 3)))));
  assert.equal(r.dropped, 3); assert.deepEqual(r.ganti, ['2026-10']); assert.deepEqual(r.baru, ['2026-11']);
  assert.equal(r.dari, '2026-08'); assert.equal(r.sampai, '2026-11'); assert.equal(r.total, 60);
  assert.deepEqual(JSON.parse(JSON.stringify(c.__ditulis[0])), ['D1', '100', 'GT', '2026-08', '1,1,5,5']);
});

test('getJualRingkas: total per DT terdaftar per bulan', () => {
  const c = load(banyak('D1', '2026-09', '2,3', 10));
  const r = JSON.parse(JSON.stringify(c.getJualRingkas()));
  assert.deepEqual(r.dts.D1, { nama: 'Timika', bln: { '2026-09': 20, '2026-10': 30 } }); assert.deepEqual(r.dts.D2, { nama: 'Sorong', bln: {} });
});

test('saveJualSku: terlalu sedikit baris ditolak', () => { assert.throws(() => load([]).saveJualSku(banyak('D1', '2026-10', '1', 10)), /terlalu sedikit/); });

test('jualGabung_: mulai berupa Date dibaca, mulai rusak dilewati (tidak mengosongkan semua data)', () => {
  const c = load([]);
  const lama = [['D1', '1', 'GT', new Date(Date.UTC(2026, 7, 1)), '10,20'], ['D2', '1', 'GT', '', '5'], ['D2', '2', 'GT', '2026-09', '7']];
  const g = JSON.parse(JSON.stringify(c.jualGabung_(lama, [['D1', '1', 'GT', '2026-10', '99']])));
  assert.deepEqual(g.find(r => r[0] === 'D1'), ['D1', '1', 'GT', '2026-08', '10,20,99']);
  assert.deepEqual(g.find(r => r[0] === 'D2'), ['D2', '2', 'GT', '2026-08', '0,7,0']);
});

test('jualGabung_: rentang ganti per DT; DT yang hanya punya satu bulan tidak menimpa bulan lain dengan nol', () => {
  const c = load([]);
  const lama = [['D1', '1', 'GT', '2026-08', '9,9,9'], ['D2', '1', 'GT', '2026-08', '9,9,9']];
  const baru = [['D1', '1', 'GT', '2026-08', '1,2,3'], ['D2', '1', 'GT', '2026-08', '0,0,4']];
  const g = JSON.parse(JSON.stringify(c.jualGabung_(lama, baru)));
  assert.deepEqual(g.find(r => r[0] === 'D1')[4], '1,2,3'); assert.deepEqual(g.find(r => r[0] === 'D2')[4], '9,9,4');
});

test('saveJualSku: hasil gabungan jauh lebih kecil dari data lama ditolak', () => {
  const lama = Array.from({ length: 200 }, (_, i) => ['D2', String(i), 'GT', '', '1']);
  assert.throws(() => load(lama).saveJualSku(banyak('D1', '2026-10', '5', 60)), /Upload dibatalkan/);
});
