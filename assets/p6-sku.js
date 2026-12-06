/* Daftar SKU per kategori 6P untuk form Penilaian 6P, diambil langsung dari SBA App yang sedang aktif (data/sku-lmt-spm.json).
   Daftar SKU tidak disalin ke repo ini: dibaca saat halaman dibuka dari alamat publik SBA App, jadi selalu sama dengan yang dipakai tim SBA.
   Hanya SKU dengan minimal satu kode berstatus Active yang tampil. Product = SKU COTC; Pack = SKU NPD dan market making.
   Pemetaan kategori 6P ke kategori SBA App ada di bawah (nama kategori saja, bukan data). Murni, tanpa DOM, diuji tests/p6-sku.test.mjs. */
(function () {
  const URL_SKU = 'https://titofeanto.github.io/Perfect-Stores/data/sku-lmt-spm.json';
  const TB = /\bTB\b|SIKAT/i;
  /** kunci kategori 6P -> fungsi yang menerima SKU SBA App ({name, brand, category, flag}). Kategori tanpa fungsi (Leaf & Instant Tea) tidak punya daftar. */
  const PETA = {
    seasonings: s => s.category === 'COOKING AIDS' && !(s.brand === 'ROYCO' && /\b(FDS|CHICKEN|BEEF)\b/i.test(s.name)),
    bouillons: s => s.category === 'COOKING AIDS' && s.brand === 'ROYCO' && /\b(FDS|CHICKEN|BEEF)\b/i.test(s.name),
    beverages: s => s.category === 'BEVERAGES',
    skin_cleansing: s => s.category === 'SKIN CLEANSING' && s.brand !== 'ZWITSAL',
    toothbrush: s => s.category === 'ORAL CARE' && TB.test(s.name),
    toothpaste: s => s.category === 'ORAL CARE' && !TB.test(s.name),
    deodorants: s => s.category === 'DEODORANTS & FRAGRANCES',
    baby_care: s => s.brand === 'ZWITSAL' || s.category === 'BABY CARE',
    body_care: s => s.category === 'HAND & BODY CARE',
    face_care: s => s.category === 'FACE',
    hair_care: s => s.category === 'HAIR CARE',
    fabric_enhancers: s => s.category === 'FABRIC ENHANCERS',
    fabric_cleaning: s => s.category === 'FABRIC CLEANING',
    dishwash: s => s.category === 'DISHWASH' || (!s.category && /^SUNLIGHT\b/i.test(s.name)),
    cleaners: s => s.category === 'HOUSEHOLD CLEANING',
  };
  const aktif = s => Array.isArray(s.codes) && s.codes.some(c => c && c.status === 'Active');
  /** list = isi sku-lmt-spm.json; hasil {product:[nama], pack:[nama]} urut abjad, atau null bila kategori tidak punya pemetaan. */
  function untuk(kunci, list) {
    const cocok = PETA[kunci];
    if (!cocok || !Array.isArray(list)) return null;
    const pilih = flags => list.filter(s => s && s.name && aktif(s) && flags.includes(s.flag) && cocok(s)).map(s => ({ name: String(s.name), barcode: String(s.barcode || '') }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { product: pilih(['COTC']), pack: pilih(['NPD', 'MARKET MAKING']) };
  }
  let janji = null;
  /** Ambil daftar sekali per muat halaman; gagal -> null (form tetap jalan tanpa daftar). */
  function muat(ambil) {
    if (!janji) janji = (ambil || (u => fetch(u).then(r => { if (!r.ok) throw new Error('http_' + r.status); return r.json(); })))(URL_SKU).then(d => { if (Array.isArray(d)) return d; janji = null; return null; }).catch(() => { janji = null; return null; });
    return janji;
  }
  window.MHP6Sku = { URL: URL_SKU, PETA, aktif, untuk, muat };
})();
