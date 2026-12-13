/* Hitungan Penilaian 6P dan tugas. Murni, tanpa DOM: dipakai assets/p6.js, assets/tugas.js, assets/lap.js dan tests/p6-calc.test.mjs.
   Aturan sama dengan server (foto-server/P6.gs): SOS = facing Unilever / total facing; Placement lolos bila SOS >= target; skor 0 sampai 6. */
(function () {
  const P6 = [['product', 'Product'], ['pack', 'Pack'], ['price', 'Price'], ['placement', 'Placement'], ['preposition', 'Preposition'], ['promo', 'Promo']];
  const LABEL = Object.fromEntries(P6);
  /** Panduan per P: kapan dijawab Ya, dan apa yang diperbaiki bila Tidak. Contoh foto pajangan sempurna menyusul dari pemilik. */
  const PANDUAN = {
    product: { apa: 'OSA SKU COTC', ya: 'Semua SKU COTC kategori ini ada di rak dan bisa dibeli.', perbaiki: 'Isi SKU COTC yang kosong. Bila stok DT kosong, catat sebagai kendala.' },
    pack: { apa: 'OSA NPD dan market making', ya: 'SKU NPD dan SKU market making kategori ini terpajang.', perbaiki: 'Pajang SKU NPD dan SKU market making yang belum ada.' },
    price: { apa: 'Price tag di rak', ya: 'Setiap SKU Unilever di rak punya price tag yang benar.', perbaiki: 'Pasang atau betulkan price tag yang hilang atau salah harga.' },
    placement: { apa: 'Fair share', ya: 'Share of space (SOS) sama atau di atas target: facing Unilever dibagi total facing kategori.', perbaiki: 'Tambah facing Unilever sampai SOS mencapai target.' },
    preposition: { apa: 'Komunikasi di rak', ya: 'Ada CTA, wobbler, atau materi komunikasi ke pembeli di rak.', perbaiki: 'Pasang wobbler, shelf talker, atau CTA di rak kategori ini.' },
    promo: { apa: 'Promo berjalan', ya: 'Promo potong harga atau aktivitas yang berlaku sedang berjalan dan terlihat pembeli.', perbaiki: 'Jalankan promo yang berlaku dan pasang materinya di rak.' },
  };
  /** Facing Unilever yang perlu ditambah (menggantikan facing lain, total tetap) agar SOS >= target. */
  function facingKurang(ul, total, target) {
    ul = +ul; total = +total;
    if (!(total > 0) || target == null || ul > total) return null;
    return Math.max(0, Math.ceil(Math.round(target * total * 100) / 10000 - ul));
  }
  const ST = { baru: 'Belum dikerjakan', before: 'Sudah foto before', selesai: 'Selesai', terlambat: 'Terlambat' };
  const BL = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  /** SOS persen satu desimal, null bila facing tidak sah. */
  function sos(ul, total) {
    ul = +ul; total = +total;
    if (!isFinite(ul) || !isFinite(total) || total <= 0 || ul < 0 || ul > total) return null;
    return Math.round(ul / total * 1000) / 10;
  }
  /** nilai = {product, pack, price, preposition, promo: bool|undefined, facing_ul, facing_total}; target persen. */
  function skorOf(nilai, target) {
    const s = sos(nilai.facing_ul, nilai.facing_total), placement = s != null && target != null && s >= target;
    const ok = Object.assign({}, nilai, { placement });
    const gagal = P6.map(p => p[0]).filter(k => ok[k] !== true);
    return { skor: 6 - gagal.length, sos: s, placement, gagal };
  }
  function statusTugas(t, now) {
    if (t.after) return 'selesai';
    if (String(now) > String(t.batas)) return 'terlambat';
    return t.before ? 'before' : 'baru';
  }
  const waktu = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || '')); return m ? (+m[3]) + ' ' + BL[+m[2]] + ' ' + m[4] + '.' + m[5] : ''; };
  /** Pesan WA saat tugas dibuat. o = {toko, kategori, gagal:[label], batas, penerima}. */
  const teksTugas = (o, url) => 'Tugas perombakan pajangan\nToko: ' + o.toko + '\nKategori: ' + o.kategori + '\nPerlu diperbaiki: ' + o.gagal.join(', ') +
    '\nBatas: ' + waktu(o.batas) + ' WIT\nKirim foto before lalu after lewat link ini:\n' + url;
  const teksPengingat = (o, url) => 'Pengingat: tugas perombakan ' + o.kategori + ' di ' + o.toko + ' sudah lewat batas (' + waktu(o.batas) + ' WIT).' +
    (o.before ? ' Foto before sudah ada, tinggal foto after.' : ' Foto before dan after belum ada.') + '\n' + url;
  /** Ringkas penilaian satu hari per toko: rata-rata skor, kategori urut skor terendah dulu. */
  function ringkasHari(penilaian, kategori) {
    const lab = Object.fromEntries((kategori || []).map(k => [k.k, k.label])), per = {};
    (penilaian || []).forEach(o => { (per[o.toko_id] = per[o.toko_id] || []).push(o); });
    return Object.keys(per).map(id => {
      const l = per[id].map(o => ({ k: o.kategori, label: lab[o.kategori] || o.kategori, skor: +o.skor || 0, gagal: P6.map(p => p[0]).filter(p => !o[p]).map(p => LABEL[p]), kendala: o.kendala || '',
        catatan: P6.map(p => p[0]).filter(p => !o[p] && o.catatan_p && o.catatan_p[p]).map(p => LABEL[p] + ': ' + o.catatan_p[p]) }))
        .sort((a, b) => a.skor - b.skor || a.label.localeCompare(b.label));
      return { id, skor_rata: Math.round(l.reduce((n, x) => n + x.skor, 0) / l.length * 10) / 10, kategori: l };
    });
  }
  /** SKU KPI toko -> daftar silang per kategori 6P. items = [{jenis, bp, nama}] (todo-calc.skuSemua). COTC = Product; NPD, NPD Thematic, Market Maker, Banded = Pack.
   *  peta = {parentSku: kunciKategori6} (server, tab PETA_6P), bpKunci = {bp: [kunci, ...]} (parent SKU lalu kode SKU anak; kunci pertama yang ada di peta menentukan kategori). Satu bp dihitung sekali per P. SKU tanpa kategori masuk tanpa. */
  const PRODUCT = { COTC: 1 }, PACK = { NPD: 1, THEMATIC: 1, MM: 1, BANDED: 1 };
  function kelompokSku(items, peta, bpKunci) {
    const kategori = {}, tanpa = [], seen = {};
    (items || []).forEach(x => {
      const p = PRODUCT[x.jenis] ? 'product' : PACK[x.jenis] ? 'pack' : '';
      if (!p) return;
      const ks = ((bpKunci || {})[x.bp] || []).find(k => (peta || {})[k] !== undefined), kunci = ks === undefined ? undefined : peta[ks];
      const id = (kunci || '_') + '|' + p + '|' + x.bp; if (seen[id]) return; seen[id] = 1;
      const sku = { bp: x.bp, nama: x.nama, jenis: x.jenis };
      if (!kunci) { if (!tanpa.some(y => y.bp === x.bp)) tanpa.push(sku); return; }
      (kategori[kunci] = kategori[kunci] || { product: [], pack: [] })[p].push(sku);
    });
    return { kategori, tanpa };
  }
  /** daftar = [{bp}], ada = Set atau array kode bp yang tersilang. lolos null bila daftar kosong. */
  function skuLolos(daftar, ada) {
    const s = ada instanceof Set ? ada : new Set(ada || []), n = (daftar || []).filter(x => s.has(x.bp)).length, total = (daftar || []).length;
    return { total, ada: n, lolos: total ? n === total : null };
  }
  /** Isian draft menang bila sudah diisi (termasuk string kosong atau false); kalau belum, nilai yang tersimpan di server. */
  const nilaiDraft = (draft, tersimpan) => draft !== undefined ? draft : tersimpan;
  window.MHP6Calc = { nilaiDraft, kelompokSku, skuLolos, P6, LABEL, PANDUAN, facingKurang, ST, sos, skorOf, statusTugas, waktu, teksTugas, teksPengingat, ringkasHari };
})();
