// Intransit (file Detention Dry): pembaca file dan hitungan stok + intransit. Data sintetis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../assets/po-parse.js', import.meta.url), 'utf8'), ctx);
vm.runInNewContext(fs.readFileSync(new URL('../assets/po-calc.js', import.meta.url), 'utf8'), ctx);
const P = ctx.window.MHPoParse, C = ctx.window.MHPoCalc;
const plain = v => JSON.parse(JSON.stringify(v));

const H = ['Plant', 'New Area', 'Ship-to party', 'Ship-to party Name', 'Shipment Number', 'Status Shipment', 'Act. Gds Mvmnt Date', 'PO', 'Week', 'Material', 'Material Description', 'Total'];
const sku = (dt, no, mat, q, st = 'In-Transit') => ['9105', 'ASM X', dt, 'DT', no, st, 46345, 'AGR', '48', mat, 'BARANG ' + mat, q];
const det = [['Week', 'Shipment', 'ETA', 'Feedback CFS'], ['Week 48', 4500000001, 46365, 'Plan Unload 10/12']];

test('parseIntransit: hanya baris DT, ETA dan rencana dari DET & IT, tanggal seri Excel', () => {
  const r = plain(P.parseIntransit({ 'SKU DET & IT': [H, sku('18078740', 4500000001, '700001', 3), sku('10000999', 4500000009, '700001', 9), sku('18078740', 4500000002, '700011', 2, 'Detention at Port')], 'DET & IT': det }, '18078740'));
  assert.equal(r.total, 3); assert.equal(r.dtLain, 1); assert.equal(r.rows.length, 2);
  assert.deepEqual(r.rows[0], { shipment: '4500000001', status: 'In-Transit', tgl_kirim: '2026-11-19', eta: '2026-12-09', rencana: 'Plan Unload 10/12', material: '700001', deskripsi: 'BARANG 700001', qty_ctn: 3 });
  assert.equal(r.rows[1].eta, '');
});

test('parseIntransit: sheet atau kolom hilang -> pesan jelas; DT tanpa baris -> rows kosong', () => {
  assert.throws(() => P.parseIntransit({ Sheet1: [] }, '1'), /SKU DET & IT/);
  assert.throws(() => P.parseIntransit({ 'SKU DET & IT': [['Shipment Number', 'Material']] }, '1'), /ship-to party/);
  assert.equal(P.parseIntransit({ 'SKU DET & IT': [H, sku('10000999', 4500000009, '700001', 9)] }, '18078740').rows.length, 0);
});

const base = (o = {}) => Object.assign({
  today: '2026-12-04', stokTanggal: '2026-12-03', po: [], kirim: {},
  stok: [['S1', 0, 0, 0, 10], ['S2', 2, 0, 0, 10]], skuBc: { S1: 'B1', S2: 'B2', S3: 'B3' },
  harga: [['S1', 'B1', 10, '2026-01-01', 1000], ['S2', 'B2', 10, '2026-01-01', 1000]], pluMap: [['10000001', 'B1'], ['10000002', 'B2'], ['10000003', 'B3']], barkos: null,
  intransit: { pada: '2026-12-04', shipments: [['4500000001', 'In-Transit', '2026-11-20', '2026-12-10', '', 6, false], ['4500000002', 'Detention at Port', '2026-11-10', '2026-12-01', '', 4, true]],
    rows: [['4500000001', 'S1', 4], ['4500000001', 'S3', 2], ['4500000002', 'S1', 4], ['4500000002', 'S2', 9]] },
}, o);

test('itPeta: shipment yang di-uncheck (masuk) tidak dihitung; itCocok menghitung material dikenal', () => {
  assert.deepEqual(plain(C.itPeta(base())), { S1: 4, S3: 2 });
  assert.deepEqual(plain(C.itCocok(base())), { cocok: 3, tidak: 0 });
  assert.deepEqual(plain(C.itPeta(base({ intransit: null }))), {});
});

test('stokAktif: WC dari stok + intransit, wcStok dari stok saja; SKU tanpa isi tidak dihitung', () => {
  const d = base({ itemAktif: [['10000001', 'A', 'Y', '', '', 'B1'], ['10000002', 'B', 'Y', '', '', 'B2'], ['10000003', 'C', 'Y', '', '', 'B3']], jualMgg: { S1: 20, S2: 10, S3: 5 } });
  const r = Object.fromEntries(C.stokAktif(d).map(x => [x.plu, x]));
  assert.equal(r['10000001'].itCtn, 4); assert.equal(r['10000001'].wc, 2); assert.equal(r['10000001'].wcStok, 0); assert.equal(r['10000001'].kat, 'kritis');
  assert.equal(r['10000002'].itCtn, 0, 'shipment S2 sudah masuk'); assert.equal(r['10000002'].wc, 2);
  assert.equal(r['10000003'].itCtn, 0, 'S3 tanpa isi karton'); assert.equal(r['10000003'].kat, 'kosong');
});

test('barkosMatch: stok kosong + intransit = tunggu_it dengan shipment dan ETA; stok ready tetap email', () => {
  const d = base({ barkos: { minggu: 48, rows: [{ plu: '10000001', desc: 'A', barcode: 'B1' }, { plu: '10000002', desc: 'B', barcode: 'B2' }] } });
  const view = { po: [] }, r = Object.fromEntries(C.barkosMatch(d, view).map(x => [x.plu, x]));
  assert.equal(r['10000001'].kategori, 'tunggu_it'); assert.equal(r['10000001'].itCtn, 4);
  assert.deepEqual(plain(r['10000001'].itShip), [{ no: '4500000001', eta: '2026-12-10', ctn: 4 }]);
  assert.equal(r['10000002'].kategori, 'email');
});

test('allocate: intransit hanya keterangan baris kurang, dibagi ke PO paling cepat expired, ETA paling awal dulu', () => {
  const line = { plu: '10000001', barcode_po: 'B1', nama: 'A', isi: 10, qty_ctn: 3, hrg_sat: 1000, diskon: 0, ppn: 0, jumlah: 0 };
  const po = (no, exp) => ({ no_po: no, tgl_po: '2026-12-01', tgl_expired: exp, lines: [Object.assign({}, line)] });
  const d = base({ stok: [['S1', 1, 0, 0, 10]], po: [po('PO2', '2026-12-20'), po('PO1', '2026-12-10')],
    intransit: { shipments: [['4500000001', 'In-Transit', '2026-11-20', '2026-12-15', '', 3, false], ['4500000002', 'Port', '2026-11-10', '2026-12-08', 'Plan', 1, false], ['4500000003', 'In-Transit', '', '', '', 9, true]],
      rows: [['4500000001', 'S1', 3], ['4500000002', 'S1', 1], ['4500000003', 'S1', 9]] } });
  const v = C.allocate(d, d.today), p = n => v.po.find(x => x.no_po === n);
  assert.equal(p('PO1').status, 'kurang'); assert.equal(p('PO1').nilaiHilang, 2000, 'intransit tidak mengurangi nilai hilang');
  assert.deepEqual(plain(p('PO1').lines[0].it.map(e => [e.no, e.pcs])), [['4500000002', 10], ['4500000001', 10]]);
  assert.deepEqual(plain(p('PO2').lines[0].it.map(e => [e.no, e.pcs])), [['4500000001', 20]]);
  assert.equal(p('PO2').lines[0].itPcs, 20, 'sisa pool, tidak dobel; shipment sudah masuk tidak ikut');
  assert.equal(p('PO1').itBaris, 1); assert.equal(p('PO1').itEta, '2026-12-08');
  assert.equal(C.allocate(Object.assign({}, d, { intransit: null }), d.today).po[0].itBaris, 0);
});
test('itHitung dan barkosMatch: jumlah karton per shipment per SKU', () => {
  const d = { intransit: { shipments: [['S1', '', '', '2026-12-20', '', '', ''], ['S2', '', '', '2026-12-22', '', '', '']], rows: [['S1', 'SKUX', 4], ['S1', 'SKUX', 2], ['S2', 'SKUX', 3]] } };
  assert.deepEqual(plain(C.itHitung(d).ship.SKUX), [{ no: 'S1', eta: '2026-12-20', ctn: 6 }, { no: 'S2', eta: '2026-12-22', ctn: 3 }]);
});
