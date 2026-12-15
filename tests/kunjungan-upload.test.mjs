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
    ['90000001 - A', 'ALFAMART', '2001 - ALFA X', 'MINIMARKET', '62678441 - R', 2025, 12, 1000],
    ['90000001 - A', '', '900000000000000001 - TOKO CONTOH', 'LOCAL MINIS BIG', '62678441 - R', 2026, 12, 777777]];   // bulan berjalan
  const f = new Function('XLSX', 'xstr', 'xnum', 'aoa', 'TODAY', src + '; return parseTrend;')({ utils: { sheet_to_json: () => rows } }, v => v == null ? '' : String(v), v => +v || 0, () => [], '2026-12-12');
  const p = f({ Sheets: { Sheet1: {} }, SheetNames: ['Sheet1'] });
  assert.deepEqual(plain(p.outRows).sort(), [['90000001', '2001', '2025-12', '62678441'], ['90000001', '900000000000000001', '2026-09', '62678441']]);
  assert.deepEqual(plain(p.subs.map(s => s.sub)), ['LOCAL MINIS BIG']);
  assert.deepEqual(plain(p.berjalan), ['2026-12'], 'Desember (bulan berjalan) dilewati dari semua penyimpanan');
  assert.ok(!JSON.stringify(p.rows).includes('777') && !JSON.stringify(p.outRows).includes('2026-12'));
  assert.throws(() => new Function('XLSX', 'xstr', 'xnum', 'aoa', 'TODAY', src + '; return parseTrend;')({ utils: { sheet_to_json: () => [['x'], [], rows[2], rows[7]] } }, v => v == null ? '' : String(v), v => +v || 0, () => [], '2026-12-12')({ Sheets: { Sheet1: {} }, SheetNames: ['Sheet1'] }), /hanya berisi bulan berjalan/);
  assert.deepEqual(plain(p.katRows).sort(), [['90000001', '2001', '2025-12', '62678441', 1000, 'ALFA X', 'MINIMARKET'], ['90000001', '900000000000000001', '2026-09', '62678441', 60000, 'TOKO CONTOH', 'LOCAL MINIS BIG']],
    'GSV rupiah per toko x SKU x bulan; SKU yang nettonya nol dibuang; nama dan subchannel ikut');
});

test('parsePH: header di baris 4, kolom SKU CODE, BRAND, CATEGORY, DIVISION; SKU non-angka dilewati', () => {
  const h = fs.readFileSync(new URL('../upload-tool/Index.html', import.meta.url), 'utf8');
  const src = h.slice(h.indexOf('function parsePH'), h.indexOf('function parseTrend'));
  const hdr = ['SKU CODE', 'SKU Description', 'LEVEL-9', 'BASEPACK', 'SUB BRAND', 'BRAND', 'MARKET', 'CATEGORY', 'SUB DIVISION2', 'DIVISION'];
  const data = Array.from({ length: 1200 }, (_, i) => [String(20000000 + i), 'x', 'L' + i, 'bp', 'sb', i % 2 ? 'ROYCO' : 'BANGO', 'm', i % 3 ? 'COOKING AIDS' : 'SKIN CARE', 'FOODS', 'FOODS & ICE CREAM']);
  const rows = [['ULI Product Hierarchy'], ['Last updated: 24-November-2026'], [], hdr, ...data, ['TOTAL', '', ''], [' ', 'x']];
  const f = new Function('XLSX', 'xstr', src + '; return parsePH;')({ utils: { sheet_to_json: () => rows } }, v => v == null ? '' : String(v));
  const p = f({ Sheets: { 'ID PH': {} }, SheetNames: ['ID PH'] });
  assert.equal(p.rows.length, 1200); assert.deepEqual(plain(p.rows[0]), ['20000000', 'BANGO', 'SKIN CARE', 'FOODS & ICE CREAM', 'L0', 'bp', 'FOODS', '', '', '', '']); assert.equal(p.kategori, 2); assert.equal(p.brand, 2); assert.equal(p.tanggal, '2026-11-24');
  const tanpa = new Function('XLSX', 'xstr', src + '; return parsePH;')({ utils: { sheet_to_json: () => [['ULI Product Hierarchy'], ['tanpa tanggal'], [], hdr, ...data] } }, v => v == null ? '' : String(v))({ Sheets: { 'ID PH': {} }, SheetNames: ['ID PH'] });
  assert.equal(tanpa.tanggal, '', 'tanggal tidak terbaca = kosong, upload tetap jalan');
  const hdrP = hdr.concat(['Parent SKU', 'Parent SKU Description']), dataP = data.map((r, i) => r.concat([String(65000000 + i), 'PARENT ' + i]));
  const pp = new Function('XLSX', 'xstr', src + '; return parsePH;')({ utils: { sheet_to_json: () => [['ULI Product Hierarchy'], [], [], hdrP, ...dataP] } }, v => v == null ? '' : String(v))({ Sheets: { 'ID PH': {} }, SheetNames: ['ID PH'] });
  assert.deepEqual(plain(pp.rows[3]).slice(7, 9), ['65000003', 'PARENT 3'], 'Parent SKU dan Parent SKU Description terbaca');
  const hdrB = hdrP.concat(['Product (PC)', 'Parent Product Barcode']), dataB = dataP.map((r, i) => r.concat(['89900' + i, '89911' + i]));
  const pb = new Function('XLSX', 'xstr', src + '; return parsePH;')({ utils: { sheet_to_json: () => [['ULI Product Hierarchy'], [], [], hdrB, ...dataB] } }, v => v == null ? '' : String(v))({ Sheets: { 'ID PH': {} }, SheetNames: ['ID PH'] });
  assert.deepEqual(plain(pb.rows[3]).slice(9, 11), ['899003', '899113'], 'barcode produk dan barcode parent terbaca');
  assert.throws(() => new Function('XLSX', 'xstr', src + '; return parsePH;')({ utils: { sheet_to_json: () => [['A'], ['B']] } }, v => String(v))({ Sheets: {}, SheetNames: ['x'] }), /bukan file ULI/);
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

test('arsip bulanan: SS per salesman per BU dari extract, kolom dipilih, tanggal jadi teks dd/MM/yyyy', () => {
  const aoa = [['DistID', 'Salesman', 'SalesmaneNama', 'Sub_division', 'Category', 'GSV', 'Outlet', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate', 'Net'],
    [1, '01', 'A', 'FOODS', 'X', 1000, 'O1', 'S1', 5, '30/11/2026', 9],
    [1, '01', 'A', 'HOME CARE', 'X', 500.5, 'O1', 'S2', 1, '01/12/2026', 9],
    [1, 1, 'A', 'PERSONAL CARE', 'X', -200, 'O2', 'S3', -1, '2026-11-02', 9],
    [1, '02', 'B', 'BEAUTY & WELLBEING', 'X', 70, 'O3', 'S4', 1, vm.runInContext('new Date(2026, 10, 3)', gs), 9],
    [1, '', 'Z', 'FOODS', 'X', 99, 'O4', 'S5', 1, '05/11/2026', 9]];
  assert.equal(gs.bulanExtract_(aoa), '2026-12');
  const r = plain(gs.ssBulananRows_(aoa, '2026-11', 't'));
  assert.deepEqual(r, [['2026-11', '1', 0, -200, 0, 1000, 800, 't'], ['2026-11', '2', 70, 0, 0, 0, 70, 't']], 'baris Des dan tanpa kode dilewati; "01" dan 1 sama');
  const a = plain(gs.arsipKolom_(aoa));
  assert.deepEqual(a[0], ['Salesman', 'SalesmaneNama', 'Sub_division', 'Category', 'GSV', 'Outlet', 'Outlet Name', 'SKUCode', 'TotalQuantity(PCS)', 'INVDate']);
  assert.deepEqual(a[1], ['01', 'A', 'FOODS', 'X', 1000, 'O1', '', 'S1', 5, '30/11/2026']);
  assert.equal(a[3][9], '02/11/2026'); assert.equal(a[4][9], '03/11/2026'); assert.equal(a.length, 6);
  assert.equal(gs.bulanExtract_([['A'], [1]]), '');
});

test('simpanArsipBulan_: tab arsip tersembunyi, SS_BULANAN periode sama diganti, periode lain tetap', () => {
  const tabs = {}, hidden = {};
  const sheet = name => { const g = (tabs[name] = tabs[name] || []); return {
    clearContents() { g.length = 0; }, hideSheet() { hidden[name] = true; }, getMaxRows: () => 5000, getMaxColumns: () => 30, insertRowsAfter() {}, insertColumnsAfter() {},
    getLastRow: () => g.length, getLastColumn: () => g.reduce((m, r) => Math.max(m, r.length), 0),
    getRange: (r, c, nr = 1, nc = 1) => ({ setNumberFormat() { return this; }, setValues(v) { v.forEach((row, i) => { g[r - 1 + i] = g[r - 1 + i] || []; row.forEach((x, j) => { g[r - 1 + i][c - 1 + j] = x; }); }); }, getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (g[r - 1 + i] || [])[c - 1 + j] ?? '')) }),
  }; };
  const ss = { getSheetByName: n => tabs[n] ? sheet(n) : null, insertSheet: n => { tabs[n] = []; return sheet(n); } };
  vm.runInContext("Utilities.formatDate = () => '2026-12-12T08:00:00'; Session.getScriptTimeZone = () => 'x';", gs);
  const aoa = n => [['Salesman', 'Sub_division', 'GSV', 'INVDate'], ['01', 'FOODS', n, '10/11/2026']];
  gs.simpanArsipBulan_(ss, '2026-10', [['Salesman', 'Sub_division', 'GSV', 'INVDate'], ['01', 'HOME CARE', 7, '10/10/2026']]);
  const r = plain(gs.simpanArsipBulan_(ss, '2026-11', aoa(100)));
  assert.deepEqual(r, { rows: 1, dsr: 1 });
  gs.simpanArsipBulan_(ss, '2026-11', aoa(250));
  assert.ok(hidden['(Arsip) DMS_2026-11'] && hidden['(Arsip) DMS_2026-10']);
  assert.deepEqual(tabs['(Arsip) DMS_2026-11'][1].slice(0, 5), ['01', '', 'FOODS', '', 250]);
  assert.deepEqual(tabs['SS_BULANAN'].map(r => r.slice(0, 7)), [gs.SS_BULANAN_HEADER_X || ['periode', 'kode_dsr', 'ss_bw', 'ss_pc', 'ss_hc', 'ss_fo', 'ss_total'], ['2026-10', '1', '0', '0', '7', '0', '7'], ['2026-11', '1', '0', '0', '0', '250', '250']]);
});

test('data kategori dari trend: SKU dipetakan lewat Product Hierarchy, bulan berjalan dilewati, bulan DT yang sama diganti', () => {
  const produk = { S1: ['PERSONAL CARE', 'ORAL CARE', 'PEPSODENT'], S2: ['FOODS & ICE CREAM', 'COOKING AIDS', 'BANGO'] };
  const rows = [['D1', 'O1', '2026-11', 'S1', 1000.4, 'TOKO A', 'LOCAL MINIS BIG'], ['D1', 'O1', '2026-11', 'S1', 500, 'TOKO A', 'LOCAL MINIS BIG'], ['D1', 'O1', '2026-11', 'S2', 200, 'TOKO A', 'X'],
    ['D1', 'O1', '2026-11', 'SX', 50, 'TOKO A', 'X'], ['D1', 'O2', '2026-10', 'S1', -300, 'TOKO B', 'LOCAL SPM'], ['D1', 'O2', '2026-10', 'S2', 0, 'TOKO B', 'LOCAL SPM'], ['D1', 'O1', '2026-12', 'S1', 999, 'TOKO A', 'X'], ['D2', 'O9', '2026-11', 'S2', 70, 'TOKO Z', 'Y']];
  const a = plain(gs.katAgregasi_(rows, produk, '2026-11'));
  assert.deepEqual(a.rows, [
    ['2026-10', 'D1', 'O2', 'PERSONAL CARE', 'ORAL CARE', 'PEPSODENT', -300, 'TOKO B', 'LOCAL SPM'],
    ['2026-11', 'D1', 'O1', '', '', '', 50, 'TOKO A', 'LOCAL MINIS BIG'],
    ['2026-11', 'D1', 'O1', 'FOODS & ICE CREAM', 'COOKING AIDS', 'BANGO', 200, 'TOKO A', 'LOCAL MINIS BIG'],
    ['2026-11', 'D1', 'O1', 'PERSONAL CARE', 'ORAL CARE', 'PEPSODENT', 1500, 'TOKO A', 'LOCAL MINIS BIG'],
    ['2026-11', 'D2', 'O9', 'FOODS & ICE CREAM', 'COOKING AIDS', 'BANGO', 70, 'TOKO Z', 'Y'],
  ].map(r => r), 'jumlah per toko x brand x bulan, nol dibuang, bulan Des dilewati');
  assert.deepEqual(a.bulanDt, { D1: ['2026-10', '2026-11'], D2: ['2026-11'] }); assert.deepEqual(a.skuTanpa, ['SX']); assert.deepEqual(a.bulanLewat, ['2026-12']);
  const lama = [['2026-09', 'D1', 'O1', 'F', 'C', 'B', 5, '', ''], ['2026-11', 'D1', 'OLD', 'F', 'C', 'B', 7, '', ''], ['2026-11', 'D3', 'O3', 'F', 'C', 'B', 9, '', '']];
  const g = plain(gs.katGabung_(lama, a.rows, a.bulanDt));
  assert.equal(g.length, 2 + 5, 'baris D1 bulan 11 lama diganti; D3 dan bulan 09 tetap');
  assert.ok(g.some(r => r[1] === 'D3') && g.some(r => r[0] === '2026-09') && !g.some(r => r[2] === 'OLD'));
});

test('Product Hierarchy: satu file jadi GS_KAT_PRODUK dan MASTER_PRODUK (BU = SUB DIVISION2), SKU dobel dibuang', () => {
  const h = gs.produkHierBaris_([['100', 'ROYCO', 'COOKING AIDS', 'FOODS & ICE CREAM', 'L1', 'ROYCO BOUILLON 6X9G', 'FOODS'], ['100', 'X', 'X', 'X', 'LX', 'X', 'X'], ['200', 'SUNLIGHT', 'HOME & HYGIENE', 'HOME CARE', '', 'TANPA L9', 'HOME CARE'], ['', 'A', 'B', 'C', 'L', 'p', 's'],
    [300, 'POND', 'SKIN CARE', 'BEAUTY & WELLBEING', 'L3', "POND'S", 'BEAUTY & WELLBEING']]);
  assert.deepEqual(plain(h.kat), [['100', 'COOKING AIDS', 'ROYCO', 'FOODS & ICE CREAM'], ['200', 'HOME & HYGIENE', 'SUNLIGHT', 'HOME CARE'], ['300', 'SKIN CARE', 'POND', 'BEAUTY & WELLBEING']]);
  assert.deepEqual(plain(h.master), [['100', 'L1', 'FOODS', 'ROYCO BOUILLON 6X9G', '', '', '', '', 'COOKING AIDS', 'FOODS & ICE CREAM'], ['300', 'L3', 'BEAUTY & WELLBEING', "POND'S", '', '', '', '', 'SKIN CARE', 'BEAUTY & WELLBEING']], 'urutan kolom MASTER_PRODUK: SKUCode, LEVEL-9, BU, nama_basepack, parent_sku, parent_desc, barcode, parent_barcode, category, division (kosong bila file tanpa kolom itu)');
  const p = gs.produkHierBaris_([['100', 'ROYCO', 'COOKING AIDS', 'FOODS & ICE CREAM', 'L1', 'ROYCO BOUILLON 6X9G', 'FOODS', 65740061, 'ROYCO FDS CHICKEN MP NEW 40X(6X7.5G)']]);
  assert.deepEqual(plain(p.master), [['100', 'L1', 'FOODS', 'ROYCO BOUILLON 6X9G', '65740061', 'ROYCO FDS CHICKEN MP NEW 40X(6X7.5G)', '', '', 'COOKING AIDS', 'FOODS & ICE CREAM']], 'parent SKU dan deskripsinya ikut ke master');
  const SPECS = vm.runInContext('SPECS', gs);
  assert.ok(!SPECS.some(x => x.key === 'MASTER_PRODUK'), 'kotak Master Produk terpisah sudah dihapus');
});

test('skuKpiHitung_ dan skuKpiStatus_: flag yang sudah dan belum ada, waktu per flag, SKU Fokus lama, NPD Jasper dan Thematic dari SKU_NPD', () => {
  const aoa = [['jenis', 'channel', 'LEVEL-9'], ['COTC', 'A', '1'], ['cotc', 'A', '2'], ['Market Maker', 'A', '3'], ['NPD', 'A', '3b'], ['SKU Fokus', 'A', '4'], ['aneh', 'A', '5'], ['', 'A', '6']];
  const c = plain(gs.skuKpiHitung_(aoa)); assert.deepEqual(c, { COTC: 2, MM: 2, FOKUS: 1 }, 'NPD lama dihitung Market Maker');
  assert.deepEqual(plain(gs.skuKpiHitung_([])), {}); assert.deepEqual(plain(gs.skuKpiHitung_([['x'], ['COTC']])), {}, 'tanpa kolom jenis');
  const ts = vm.runInContext('new Date(Date.UTC(2026, 11, 12, 6, 30))', gs);
  const st = plain(gs.skuKpiStatus_(c, { 'SKU_KPI:COTC': { ts: ts } }, 0, { NPD: 0, THEMATIC: 0 }));
  assert.deepEqual(st.flags.map(f => [f.key, f.rows, f.ada, f.opsional]), [['COTC', 2, true, false], ['MM', 2, true, false], ['BANDED', 0, false, false], ['FOKUS', 1, true, false], ['NPD', 0, false, false], ['THEMATIC', 0, false, true]]);
  assert.equal(st.flags[0].ts, Date.UTC(2026, 11, 12, 6, 30));
  assert.equal(st.level, 'amber'); assert.deepEqual(st.belum, ['Banded', 'NPD insentif Jasper']);
  assert.equal(st.text, 'Terisi 3 dari 5 flag (5 baris SKU KPI). Belum ada: Banded, NPD insentif Jasper. NPD Thematic tidak ada (opsional)');
  const lengkap = plain(gs.skuKpiStatus_({ COTC: 1, MM: 1, BANDED: 1, FOKUS: 1 }, { SKU_NPD: { ts: ts } }, 0, { NPD: 30, THEMATIC: 4 }));
  assert.equal(lengkap.level, 'green'); assert.equal(lengkap.text, 'Terisi 5 dari 5 flag (4 baris SKU KPI). NPD Thematic ada');
  assert.equal(lengkap.flags[4].ts, Date.UTC(2026, 11, 12, 6, 30), 'waktu NPD Jasper dari log kotak Daftar NPD Jasper'); assert.equal(lengkap.flags[5].rows, 4);
  assert.equal(plain(gs.skuKpiStatus_({ COTC: 1, MM: 1, BANDED: 1, FOKUS: 1 }, {}, 0, { NPD: 3, THEMATIC: 0 })).level, 'green', 'thematic opsional: tidak ada bukan masalah');
  const lama = plain(gs.skuKpiStatus_({ COTC: 1 }, {}, 12, null)); assert.equal(lama.flags[3].ada, true); assert.equal(lama.flags[3].via, 'SKU_FOKUS'); assert.deepEqual(lama.belum, ['Market Maker', 'Banded', 'NPD insentif Jasper']);
  assert.equal(plain(gs.skuKpiStatus_({}, {}, 0, null)).level, 'red');
  assert.equal(plain(gs.skuKpiStatus_({ THEMATIC: 2 }, {}, 0, null)).level, 'amber', 'hanya thematic dari SKU_KPI: bukan merah');
  assert.match(fs.readFileSync(new URL('../upload-tool/Code.gs', import.meta.url), 'utf8'), /recordLog_\(ss, 'SKU_KPI:' \+ j,/, 'waktu upload dicatat per flag');
});

test('skuNpdHitung_: NPD dan thematic (BIG BETS) per periode aktif', () => {
  const aoa = [['bulan', 'jenis', 'subtype', 'LEVEL-9'], ['2026-12', 'NPD', 'A', '1'], ['2026-12', 'NPD', 'B', '2'], ['2026-12', 'BIG BETS', 'A', '3'], ['2026-11', 'BIG BETS', 'A', '4'], ['2026-12', 'LAIN', 'A', '5']];
  assert.deepEqual(plain(gs.skuNpdHitung_(aoa, '2026-12')), { NPD: 2, THEMATIC: 1 });
  assert.deepEqual(plain(gs.skuNpdHitung_(aoa, '2026-11')), { NPD: 0, THEMATIC: 1 }); assert.deepEqual(plain(gs.skuNpdHitung_([], '2026-12')), { NPD: 0, THEMATIC: 0 });
});

test('katStatus_: bulan terakhir Dashboard Performa per DT, kuning bila bulan tutup terakhir belum masuk', () => {
  const dts = [{ kode: 'A', nama: 'Timika' }, { kode: 'B', nama: 'Sorong' }];
  const r = (pairs, tutup) => plain(gs.katStatus_(pairs, dts, tutup));
  assert.deepEqual(r([['2026-09', 'A'], ['2026-10', 'A'], ['2026-10', 'B']], '2026-11'),
    { level: 'amber', text: 'Dashboard Performa: Timika sampai Okt 2026, Sorong sampai Okt 2026. Bulan tutup Nov 2026 belum masuk, upload ulang Trend penjualan.' });
  assert.deepEqual(r([['2026-11', 'A'], ['2026-11', 'B'], ['2026-10', 'A']], '2026-11'), { level: 'green', text: 'Dashboard Performa: Timika sampai Nov 2026, Sorong sampai Nov 2026.' });
  assert.equal(r([['2026-11', 'A']], '2026-11').level, 'amber', 'DT tanpa baris dianggap belum masuk');
  assert.match(r([['2026-11', 'A']], '2026-11').text, /Sorong belum ada/);
  assert.deepEqual(r([], '2026-11'), { level: 'red', text: 'Dashboard Performa: belum ada data. Upload Product Hierarchy lalu Trend penjualan.' });
  assert.equal(r([[vm.runInContext('new Date(2026, 10, 1)', gs), 'A'], ['2026-11', 'B']], '2026-11').level, 'green', 'sel tanggal dari Sheet dibaca');
});
