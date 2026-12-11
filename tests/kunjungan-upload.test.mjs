// Tool upload untuk Kunjungan Toko: trend per outlet dari file Trend Sales, gabung per bulan (13 bulan), Daftar SKU KPI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const plain = v => JSON.parse(JSON.stringify(v));

const gs = (() => {
  const ctx = { SpreadsheetApp: {}, Utilities: {}, Session: {}, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8'), ctx); return ctx;
})();

test('trendOutletGabung_: bulan di file mengganti, bulan lain tetap, simpan 13 bulan terakhir', () => {
  const lama = [['A1', '2026-10', 'S1'], ['A2', '2026-10', 'S2'], ['A1', '2026-09', 'S9']];
  assert.deepEqual(plain(gs.trendOutletGabung_(lama, [['A1', '2026-10', 'S3,S4'], ['B1', '2026-11', 'S5']])),
    [['A1', '2026-09', 'S9'], ['A1', '2026-10', 'S3,S4'], ['B1', '2026-11', 'S5']]);
  const banyak = Array.from({ length: 15 }, (_, i) => ['A1', `2025-${String(i % 12 + 1).padStart(2, '0')}`.replace(/^2025-(0[1-3])$/, i >= 12 ? '2026-$1' : '2025-$1'), 'S']);
  const g = gs.trendOutletGabung_(banyak, []);
  assert.equal(g.length, 13); assert.equal(g[0][1], '2025-03'); assert.equal(g[12][1], '2026-03');
  assert.deepEqual(plain(gs.trendOutletGabung_([['A1', vm.runInContext('new Date(2026, 9, 1)', gs), 'S1']], [])), [['A1', '2026-10', 'S1']], 'sel tanggal dari Sheet');
  assert.deepEqual(plain(gs.trendOutletGabung_([['', '2026-10', 'S1'], ['A1', 'x', 'S1'], ['A1', '2026-10', '']], [])), []);
});

test('adaptSkuKpi_: jenis dibakukan, baris kosong dibuang, jenis tak dikenal menolak upload', () => {
  const r = gs.adaptSkuKpi_([['jenis', 'channel', 'LEVEL-9', 'nama'], ['Market Maker', ' LOCAL MINIS ', 'B1', 'x'], ['sku fokus', 'LOCAL SPM', 'B2', ''], ['COTC', '', 'B3', ''], ['banded', 'LOCAL MINIS', '', '']]);
  assert.deepEqual(plain(r), [['jenis', 'channel', 'LEVEL-9', 'nama'], ['MM', 'LOCAL MINIS', 'B1', 'x'], ['FOKUS', 'LOCAL SPM', 'B2', '']]);
  assert.throws(() => gs.adaptSkuKpi_([['jenis', 'channel', 'Basepack'], ['Promo', 'LOCAL MINIS', 'B1']]), /Kolom jenis tidak dikenal: Promo/);
  const SPECS = vm.runInContext('SPECS', gs), spec = SPECS.find(s => s.key === 'SKU_KPI');
  assert.equal(spec.mode, 'upsert'); assert.deepEqual(plain(spec.upsertCol), ['jenis']);
  assert.ok(SPECS.find(s => s.key === 'OUTLET_MASTER').required.some(a => a.includes('Outlet sub-Type Description')), 'sub-type wajib di Outlet Master');
});

test('parseTrend (Index.html): trend per outlet memakai kode outlet utuh, SKU dengan nilai bersih > 0', () => {
  const h = fs.readFileSync(new URL('../upload-tool/Index.html', import.meta.url), 'utf8');
  const src = h.slice(h.indexOf('function parseTrend'), h.indexOf('/* Pemeriksaan sebelum simpan'));
  const H = ['DT Code&Name Mapping v2', 'Store Banner', 'Outlet Code & Name', 'Subchannel Mapp', 'Parent SKU Code & Name', 'Year', 'Month', 'Sum of GSV'];
  const rows = [['Applied filters:'], [], H,
    ['90000001 - A', '', '900000000000000001 - TOKO CONTOH', 'LOCAL MINIS BIG', '62678441 - R', 2026, 9, 60000],
    ['90000001 - A', '', '900000000000000001 - TOKO CONTOH', 'LOCAL MINIS BIG', '62678442 - S', 2026, 9, 5000],
    ['90000001 - A', '', '900000000000000001 - TOKO CONTOH', 'LOCAL MINIS BIG', '62678442 - S', 2026, 9, -5000],
    ['90000001 - A', 'ALFAMART', '2001 - ALFA X', 'MINIMARKET', '62678441 - R', 2025, 12, 1000]];
  const f = new Function('XLSX', 'xstr', 'xnum', 'aoa', src + '; return parseTrend;')({ utils: { sheet_to_json: () => rows } }, v => v == null ? '' : String(v), v => +v || 0, () => []);
  const p = f({ Sheets: { Sheet1: {} }, SheetNames: ['Sheet1'] });
  assert.deepEqual(plain(p.outRows).sort(), [['90000001', '2001', '2025-12', '62678441'], ['90000001', '900000000000000001', '2026-09', '62678441']]);
  assert.deepEqual(plain(p.subs.map(s => s.sub)), ['LOCAL MINIS BIG']);
});

test('akun salesman: pasangan divalidasi terhadap tab DSR, kode otomatis mudah diingat, kode sendiri divalidasi', () => {
  assert.equal(gs.pasanganValid_(' 21 - 22 ,31:32', ['21', '22', '31', '32']), '21-22, 31-32');
  assert.equal(gs.pasanganValid_('', ['21']), '');
  assert.throws(() => gs.pasanganValid_('21', ['21']), /seperti 21-22/);
  assert.throws(() => gs.pasanganValid_('21-21', ['21']), /seperti 21-22/);
  assert.throws(() => gs.pasanganValid_('21-99', ['21', '22']), /tidak ada di tab DSR: 99/);
  let n = 0; gs.Utilities = { getUuid: () => 'u' + (++n), computeDigest: (_a, s) => [...Buffer.from(s.padEnd(32, 'x'))].map(b => b > 127 ? b - 256 : b), DigestAlgorithm: { SHA_256: 1 } };
  const k = gs.kodeAcak_();
  assert.match(k, /^[a-z]+-\d{4}$/, 'dua kata dan empat angka: ' + k);
  assert.equal(gs.kodeSendiriValid_(''), '');
  assert.equal(gs.kodeSendiriValid_(' sagu-resta-21 '), 'sagu-resta-21');
  assert.throws(() => gs.kodeSendiriValid_('abc12'), /minimal 8/);
  assert.throws(() => gs.kodeSendiriValid_('12345678'), /huruf dan angka/);
  assert.throws(() => gs.kodeSendiriValid_('abcdefgh'), /huruf dan angka/);
  assert.throws(() => gs.kodeSendiriValid_('sagu resta 21'), /spasi/);
});
