/* Antrean HP dan sinkron to-do kunjungan. Centang tersimpan di HP dulu (jalan tanpa sinyal), lalu dikirim ke server utama.
   Tidak ada kode akses di sini: pemanggil memberi fungsi kirim dan ambil. Bergantung pada window.MHTodoCalc (todo-calc.js). */
(function () {
  const PREFIX = 'mh_todo_', BATCH = 40;
  const C = () => window.MHTodoCalc;
  function muat(kunci) { try { const v = JSON.parse(window.localStorage.getItem(PREFIX + kunci) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
  function simpan(kunci, state) { try { window.localStorage.setItem(PREFIX + kunci, JSON.stringify(state)); } catch (e) { /* mode privat atau penuh: centang tetap hidup di layar */ } }

  /**
   * Kirim semua baris belum terkirim per BATCH, tandai terkirim, lalu gabung hasil server.
   * o = { state, kirim(rows), ambil() -> rows, sekarang() -> state terkini (opsional) }.
   * Baris yang berubah saat pengiriman berjalan (pada berbeda) tetap belum terkirim.
   * Balikan { state, terkirim, gagal }.
   */
  async function sinkron(o) {
    let state = Object.assign({}, o.state), terkirim = 0, gagal = 0;
    const ack = {};   // { 'tanggal|toko': pada } yang sudah diterima server
    const pending = C().belumKirim(state);
    for (let i = 0; i < pending.length; i += BATCH) {
      const grup = pending.slice(i, i + BATCH);
      try {
        await o.kirim(grup.map(b => ({ tanggal: b.tanggal, toko: b.toko, tugas: b.tugas.slice(), sku: b.sku.slice() })));
        grup.forEach(b => { ack[b.tanggal + '|' + b.toko] = b.pada; });
        const kini = o.sekarang ? Object.assign({}, o.sekarang()) : state;
        state = Object.assign({}, kini);
        grup.forEach(b => { const k = b.tanggal + '|' + b.toko, x = state[k]; if (x && x.pada === b.pada) { state[k] = Object.assign({}, x, { terkirim: true }); terkirim++; } });
      } catch (e) { gagal += grup.length; }
    }
    let rows = null;
    try { rows = await o.ambil(); } catch (e) { /* tanpa sinyal: pakai salinan HP */ }
    // Ambil dari server memakan waktu: centang yang diketuk selama itu ada di state terkini, bukan di salinan awal. Ambil state terkini
    // dan tandai terkirim hanya baris yang tidak berubah sejak dikirim, lalu gabung dengan server (baris belum terkirim di HP menang).
    if (o.sekarang) {
      state = Object.assign({}, o.sekarang());
      Object.keys(ack).forEach(k => { const x = state[k]; if (x && x.pada === ack[k] && !x.terkirim) state[k] = Object.assign({}, x, { terkirim: true }); });
    }
    if (rows) state = C().gabung(state, rows);
    return { state, terkirim, gagal };
  }

  /* Foto pajangan sebelum dan sesudah. meta = { 'tanggal|toko|tipe': { pada, terkirim } } (apa yang sudah ada, untuk membuka tombol "Sudah dikerjakan");
     q = antrean foto yang belum terkirim, [{ tanggal, toko, tipe, foto }], maksimal MAX_FOTO supaya penyimpanan HP tidak penuh. */
  const FP = 'mh_todofoto_', MAX_FOTO = 4;
  const fk = (t, k, tipe) => t + '|' + k + '|' + tipe;
  function muatFoto(kunci) {
    try { const v = JSON.parse(window.localStorage.getItem(FP + kunci) || 'null'); if (v && typeof v.meta === 'object' && Array.isArray(v.q)) return v; } catch (e) { /* salinan rusak */ }
    return { meta: {}, q: [] };
  }
  function simpanFoto(kunci, f) { try { window.localStorage.setItem(FP + kunci, JSON.stringify(f)); return true; } catch (e) { return false; } }
  /** Tambah foto ke antrean (foto baru untuk tanggal|toko|tipe yang sama menggantikan). Balikan { fo } atau { error:'penuh' }. */
  function tambahFoto(f, rec, pada) {
    const k = fk(rec.tanggal, rec.toko, rec.tipe), q = f.q.filter(x => fk(x.tanggal, x.toko, x.tipe) !== k);
    if (q.length >= MAX_FOTO) return { error: 'penuh' };
    return { fo: { meta: Object.assign({}, f.meta, { [k]: { pada, terkirim: false } }), q: q.concat([rec]) } };
  }
  /** Kirim antrean satu per satu, lalu tandai yang sudah ada di server. o = { fo, kirim(rec), ambil() -> [{tanggal,toko,tipe,pada}] }. Balikan { fo, gagal }. */
  async function sinkronFoto(o) {
    let fo = { meta: Object.assign({}, o.fo.meta), q: o.fo.q.slice() }, gagal = 0;
    for (const rec of o.fo.q.slice()) {
      try {
        await o.kirim(rec);
        const k = fk(rec.tanggal, rec.toko, rec.tipe);
        fo = { meta: Object.assign({}, fo.meta, { [k]: { pada: (fo.meta[k] || {}).pada, terkirim: true } }), q: fo.q.filter(x => fk(x.tanggal, x.toko, x.tipe) !== k) };
      } catch (e) { gagal++; }
    }
    try { (await o.ambil()).forEach(r => { const k = fk(r.tanggal, r.toko, r.tipe); if (!fo.meta[k]) fo.meta = Object.assign({}, fo.meta, { [k]: { pada: r.pada, terkirim: true } }); }); } catch (e) { /* tanpa sinyal */ }
    return { fo, gagal };
  }
  window.MHTodoStore = { muat, simpan, sinkron, muatFoto, simpanFoto, tambahFoto, sinkronFoto, MAX_FOTO };
})();
