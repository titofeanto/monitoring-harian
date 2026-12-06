// Pemetaan kategori 6P ke daftar SKU SBA App (assets/p6-sku.js). Daftar SKU sintetis; yang diuji aturan pemilihan, bukan data nyata.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const win = {};
new Function('window', 'fetch', fs.readFileSync(new URL('../assets/p6-sku.js', import.meta.url), 'utf8'))(win, () => { throw new Error('tanpa jaringan'); });
const K = win.MHP6Sku;
const sku = (name, flag, category, brand, status = 'Active') => ({ barcode: 'B' + name.length, name, flag, category, brand, codes: [{ code: '1', status }] });

test('hanya SKU dengan kode Active; Product = COTC, Pack = NPD dan market making', () => {
  const l = [sku('B', 'COTC', 'FACE', 'X'), sku('A', 'COTC', 'FACE', 'X'), sku('N', 'NPD', 'FACE', 'X'), sku('M', 'MARKET MAKING', 'FACE', 'X'),
    sku('Mati', 'COTC', 'FACE', 'X', 'Delisted'), sku('NoProd', 'COTC', 'FACE', 'X', 'Active No Production'), sku('Lain', 'COTC', 'HAIR CARE', 'X')];
  const r = K.untuk('face_care', l);
  assert.deepEqual(r.product.map(x => x.name), ['A', 'B']);
  assert.deepEqual(r.pack.map(x => x.name), ['M', 'N']);
  assert.equal(r.product.length + r.pack.length, 4);
});
test('satu SKU dengan beberapa kode: tampil bila salah satu Active', () => {
  const s = sku('Campur', 'COTC', 'FACE', 'X'); s.codes = [{ status: 'Delisted' }, { status: 'Active' }];
  assert.equal(K.untuk('face_care', [s]).product.length, 1);
});
test('Royco: kaldu (FDS, chicken, beef) = bouillons, bumbu dan saus = seasonings; Bango = seasonings', () => {
  const l = [sku('ROYCO FDS CHICKEN RL3 24X220G', 'COTC', 'COOKING AIDS', 'ROYCO'), sku('ROYCO BEEF RL2 24X220G', 'COTC', 'COOKING AIDS', 'ROYCO'),
    sku('ROYCO BUMBU SOTO 12X40G', 'MARKET MAKING', 'COOKING AIDS', 'ROYCO'), sku('ROYCO SAUS TIRAM 24X275ML', 'COTC', 'COOKING AIDS', 'ROYCO'), sku('BANGO MANIS RL2 24X385G', 'COTC', 'COOKING AIDS', 'BANGO')];
  assert.deepEqual(K.untuk('bouillons', l).product.map(x => x.name).sort(), ['ROYCO BEEF RL2 24X220G', 'ROYCO FDS CHICKEN RL3 24X220G']);
  assert.deepEqual(K.untuk('seasonings', l).product.map(x => x.name).sort(), ['BANGO MANIS RL2 24X385G', 'ROYCO SAUS TIRAM 24X275ML']);
  assert.deepEqual(K.untuk('seasonings', l).pack.map(x => x.name), ['ROYCO BUMBU SOTO 12X40G']);
});
test('sikat gigi dipisah dari pasta gigi lewat nama; Zwitsal masuk baby care bukan skin cleansing; Sunlight tanpa kategori masuk dishwash', () => {
  const l = [sku('PEPSODENT TB BRILIAN MP3 24X3PC', 'COTC', 'ORAL CARE', 'PEPSODENT'), sku('PEPSODENT WHITE 48X190G', 'COTC', 'ORAL CARE', 'PEPSODENT'),
    sku('ZWITSAL H&B 12X600ML', 'COTC', 'SKIN CLEANSING', 'ZWITSAL'), sku('LIFEBUOY BAR 72X75G', 'COTC', 'SKIN CLEANSING', 'LIFEBUOY'), sku('SUNLIGHT BIOCARE 12X600G', 'COTC', null, null)];
  assert.deepEqual(K.untuk('toothbrush', l).product.map(x => x.name), ['PEPSODENT TB BRILIAN MP3 24X3PC']);
  assert.deepEqual(K.untuk('toothpaste', l).product.map(x => x.name), ['PEPSODENT WHITE 48X190G']);
  assert.deepEqual(K.untuk('baby_care', l).product.map(x => x.name), ['ZWITSAL H&B 12X600ML']);
  assert.deepEqual(K.untuk('skin_cleansing', l).product.map(x => x.name), ['LIFEBUOY BAR 72X75G']);
  assert.deepEqual(K.untuk('dishwash', l).product.map(x => x.name), ['SUNLIGHT BIOCARE 12X600G']);
});
test('kategori tanpa pemetaan (Leaf) atau daftar rusak: null, tidak melempar', () => {
  assert.equal(K.untuk('leaf', [sku('A', 'COTC', 'FACE', 'X')]), null);
  assert.equal(K.untuk('face_care', null), null);
  assert.deepEqual(K.untuk('face_care', [null, {}, { name: 'X' }]), { product: [], pack: [] });
});
test('semua 15 kategori aktif punya pemetaan; Leaf tidak', () => {
  const aktif = ['seasonings', 'bouillons', 'beverages', 'skin_cleansing', 'toothbrush', 'toothpaste', 'deodorants', 'baby_care', 'body_care', 'face_care', 'hair_care', 'fabric_enhancers', 'fabric_cleaning', 'dishwash', 'cleaners'];
  aktif.forEach(k => assert.equal(typeof K.PETA[k], 'function', k));
  assert.equal(K.PETA.leaf, undefined);
});
test('muat: gagal jaringan atau bukan array -> null dan bisa dicoba lagi', async () => {
  assert.equal(await K.muat(() => Promise.reject(new Error('x'))), null);
  assert.equal(await K.muat(() => Promise.resolve({ a: 1 })), null);
  assert.deepEqual(await K.muat(() => Promise.resolve([{ name: 'A' }])), [{ name: 'A' }]);
  assert.equal(K.URL, 'https://titofeanto.github.io/Perfect-Stores/data/sku-lmt-spm.json');
});
