/* To-do kunjungan toko untuk DSR. Murni, tanpa DOM: dipakai assets/kunjungan.js dan tests/todo-calc.test.mjs.
   Centang DSR hanya rekap sementara. Hasil resmi tetap dari extract DMS: centang SKU dibandingkan dengan daftar "sudah masuk" toko.
   Status SKU yang dicentang pada tanggal T:
   - terbaca  : SKU itu sudah ada di daftar "sudah masuk" bulan ini;
   - menunggu : belum terbaca, dan tanggal extract terbaru belum melewati T (jangan memberi peringatan dulu);
   - tidak    : belum terbaca padahal extract sudah melewati T;
   - lewat    : T bukan bulan data, jadi tidak dibandingkan. */
(function () {
  const TUGAS = [['pajangan', 'Rapikan pajangan'], ['stok', 'Cek stok toko'], ['harga', 'Cek harga di rak'], ['promo', 'Komunikasikan promo']];
  const JENIS = ['COTC', 'NPD', 'THEMATIC', 'MM', 'BANDED', 'FOKUS'];
  const kunci = (t, toko) => t + '|' + toko;

  /** SKU KPI toko yang belum masuk bulan ini, urut jenis. key = JENIS:kode produk dasar. */
  function skuItems(t) {
    const out = [];
    JENIS.forEach(j => { (((t && t.kpi) || {})[j] || { kurang: [] }).kurang.forEach(x => out.push({ key: j + ':' + x.bp, jenis: j, bp: x.bp, nama: x.nama })); });
    return out;
  }

  /** Semua SKU KPI toko (belum dan sudah dibeli bulan ini), urut jenis. sudah = sudah masuk bulan ini; bu = kategori BU bila ada.
      flags = semua jenis (flag) yang memuat SKU itu di toko ini; jp = daftar NPD Jasper {rp, moq, jenis}; rp = insentif per toko untuk SKU Fokus. */
  function skuSemua(t) {
    const out = [], flags = {};
    JENIS.forEach(j => {
      const k = ((t && t.kpi) || {})[j]; if (!k) return;
      k.kurang.concat(k.ada).forEach(x => { (flags[x.bp] = flags[x.bp] || []).push(j); });
    });
    const tambah = (j, x, sudah) => out.push({ key: j + ':' + x.bp, jenis: j, bp: x.bp, nama: x.nama, bu: x.bu || '', sudah, flags: flags[x.bp].slice(), jp: x.jp || null, rp: x.rp || 0, soq: x.soq || 0, sisa: x.sisa === undefined ? null : x.sisa, qty: x.qty || 0, got: !!x.got });
    JENIS.forEach(j => {
      const k = ((t && t.kpi) || {})[j]; if (!k) return;
      k.kurang.forEach(x => tambah(j, x, false));
      k.ada.forEach(x => tambah(j, x, true));
    });
    return out;
  }
  /**
   * Perkiraan TAMBAHAN insentif dari centang bulan data (SKU yang SOQ atau MOQ-nya sudah tercapai di data sistem tidak dihitung lagi). recs = baris state, tokoByKode = { kode: baris d.kunj }, tanggalData = tanggal extract terbaru
   * (centang bulan lain tidak dihitung). Insentif per toko per SKU sekali sebulan: SKU yang dicentang di beberapa hari atau beberapa flag dihitung sekali.
   * SKU Fokus: rp per toko. SKU Jasper (jp): rp per toko. Hanya perkiraan, hasil resmi dari data sistem. Balikan { total, fokus, jasper, sku }.
   */
  function insentif(recs, tokoByKode, tanggalData) {
    const r = { total: 0, fokus: 0, jasper: 0, sku: 0 }, fok = {}, jp = {}, ada = {};
    (recs || []).forEach(rec => {
      if (tanggalData && String(rec.tanggal).slice(0, 7) !== String(tanggalData).slice(0, 7)) return;
      const t = tokoByKode[rec.toko]; if (!t) return;
      const semua = skuSemua(t);
      (rec.sku || []).forEach(key => {
        const i = semua.find(z => z.key === key); if (!i) return;
        const k = rec.toko + '|' + i.bp;
        if (i.jenis === 'FOKUS' && i.rp > 0 && !i.got && !fok[k]) { fok[k] = 1; r.fokus += i.rp; ada[k] = 1; }
        if (i.jp && i.jp.rp > 0 && !i.jp.got && !jp[k]) { jp[k] = 1; r.jasper += i.jp.rp; ada[k] = 1; }
      });
    });
    r.sku = Object.keys(ada).length; r.total = r.fokus + r.jasper;
    return r;
  }

  /** Foto pajangan lengkap bila ada sebelum dan sesudah. meta = { 'tanggal|toko|tipe': {...} }. */
  const fotoLengkap = (meta, tanggal, toko) => !!(meta && meta[tanggal + '|' + toko + '|sebelum'] && meta[tanggal + '|' + toko + '|sesudah']);

  /** { key: status } untuk SKU yang dicentang pada rec.tanggal. tanggalData = tanggal extract terbaru. */
  function statusSku(rec, t, tanggalData) {
    const out = {};
    (rec.sku || []).forEach(k => {
      const j = k.split(':')[0], bp = k.slice(j.length + 1), kpi = ((t && t.kpi) || {})[j];
      const ada = !!kpi && kpi.ada.some(x => String(x.bp) === bp);
      out[k] = ada ? 'terbaca' : String(rec.tanggal).slice(0, 7) !== String(tanggalData).slice(0, 7) ? 'lewat' : tanggalData <= rec.tanggal ? 'menunggu' : 'tidak';
    });
    return out;
  }

  /** Ubah satu centang. state = { 'tanggal|toko': { tanggal, toko, tugas:[], sku:[], pada, terkirim } }. Balikan salinan baru. */
  function ubah(state, tanggal, toko, jenis, key, ts) {
    const s = Object.assign({}, state), k = kunci(tanggal, toko), b = s[k] || { tanggal, toko, tugas: [], sku: [] };
    const f = jenis === 'sku' ? 'sku' : 'tugas', l = b[f].slice(), i = l.indexOf(key);
    if (i >= 0) l.splice(i, 1); else l.push(key);
    s[k] = Object.assign({}, b, { [f]: l, pada: ts, terkirim: false });
    return s;
  }
  const belumKirim = state => Object.values(state).filter(b => !b.terkirim);

  /** Gabung baris dari server ke state HP. Baris yang belum terkirim dari HP menang. */
  function gabung(state, rows) {
    const s = Object.assign({}, state);
    (rows || []).forEach(r => {
      const k = kunci(r.tanggal, r.toko);
      if (s[k] && !s[k].terkirim) return;
      s[k] = { tanggal: r.tanggal, toko: r.toko, tugas: (r.tugas || []).slice(), sku: (r.sku || []).slice(), pada: r.pada || '', terkirim: true };
    });
    return s;
  }

  /** Rekap: recs = daftar baris state; tokoByKode = { kode: baris d.kunj }. */
  function ringkas(recs, tokoByKode, tanggalData) {
    const r = { tugas: 0, sku: 0, terbaca: 0, menunggu: 0, tidak: 0, lewat: 0, tidakList: [] };
    (recs || []).forEach(rec => {
      r.tugas += (rec.tugas || []).filter(k => TUGAS.some(t => t[0] === k)).length;
      const t = tokoByKode[rec.toko], st = statusSku(rec, t, tanggalData);
      Object.keys(st).forEach(k => {
        r.sku++; r[st[k]]++;
        if (st[k] === 'tidak') {
          const j = k.split(':')[0], bp = k.slice(j.length + 1), x = (((t && t.kpi) || {})[j] || { kurang: [] }).kurang.find(z => String(z.bp) === bp);
          r.tidakList.push({ toko: t ? t.nama : rec.toko, nama: x ? x.nama : k, tanggal: rec.tanggal });
        }
      });
    });
    return r;
  }

  window.MHTodoCalc = { TUGAS, skuItems, skuSemua, insentif, fotoLengkap, statusSku, ubah, belumKirim, gabung, ringkas };
})();
