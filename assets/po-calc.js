/* Hitungan menu PO IDM. Murni, tanpa DOM: dipakai halaman di browser dan tests/po-calc.test.mjs di Node.
   Menentukan per PO: apakah stok DT cukup (stok dialokasikan ke PO yang paling cepat expired lebih dulu), apakah harga PO
   sama dengan harga DT (beda = tidak bisa ditagih), dan kecocokan laporan Barkos mingguan dengan PO aktif.
   Hari ini selalu string ISO YYYY-MM-DD (WIT, dari server); semua perbandingan tanggal memakai string, bukan Date lokal. */
(function () {
  const TOL = 1;                                   // toleransi harga (Rupiah)
  const DAY = 86400000;
  const utc = iso => { const p = String(iso).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); };

  function addDays(iso, n) {
    const d = new Date(utc(iso) + n * DAY);
    const p = x => (x < 10 ? '0' : '') + x;
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }

  /* Jenis PO dari umur = tgl_expired - tgl_po (hari). Reguler: file IDM memberi 7 hari (terbit 1, berlaku s.d. 8; H+6 batas aman),
     pemilik menyebutnya "6 hari", jadi 6 dan 7 sama-sama reguler. CMO: umur 1 hari (2 bila dihitung dengan cara yang sama).
     Umur lain: 'cek' (diparkir sampai DT/pusat menandai). Tanda manual (data.jenis) selalu menang. */
  const JENIS_UMUR = { 6: 'reguler', 7: 'reguler', 1: 'cmo', 2: 'cmo' };
  const JENIS = ['reguler', 'cmo', 'lain'];
  const umurPo = po => po.tgl_po && po.tgl_expired ? Math.round((utc(po.tgl_expired) - utc(po.tgl_po)) / DAY) : null;
  function jenisPo(po, manual) {
    const umur = umurPo(po), m = manual && manual[po.no_po];
    if (JENIS.indexOf(m) >= 0) return { jenis: m, umur, manual: true };
    return { jenis: JENIS_UMUR[umur] || 'cek', umur, manual: false };
  }

  function dateFlags(po, today) {
    const expired = today > po.tgl_expired;
    const tglH6 = addDays(po.tgl_po, 6);
    return { expired, h6: today >= tglH6 && !expired, sisa: Math.round((utc(po.tgl_expired) - utc(today)) / DAY), tglH6 };
  }

  function buildMap(data) {
    const pluBc = {}, stokBc = {}, hargaBc = {}, nonUli = {};
    (data.pluMap || []).forEach(r => {
      const plu = String(r[0]), bc = String(r[1]);
      if (r[2] === 'non_uli') { nonUli[plu] = true; return; }   // PLU ditandai bukan barang Unilever: dikeluarkan dari semua hitungan
      if (!bc) return;
      (pluBc[plu] = pluBc[plu] || []);
      if (pluBc[plu].indexOf(bc) < 0) pluBc[plu].push(bc);
    });
    const skuBc = data.skuBc || {};
    (data.stok || []).forEach(r => {
      const bc = skuBc[r[0]];
      if (!bc) return;
      stokBc[bc] = (stokBc[bc] || 0) + (+r[1] || 0) * (+r[4] || 0) + (+r[2] || 0) * 12 + (+r[3] || 0);
    });
    (data.harga || []).forEach(r => {
      const bc = String(r[1]);
      (hargaBc[bc] = hargaBc[bc] || []).push({ sku: r[0], isi: r[2], mulai: r[3], harga: +r[4] });
    });
    return { pluBc, stokBc, hargaBc, nonUli, adaStok: (data.stok || []).length > 0 };
  }

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  /** Baris barang Unilever yang terpetakan (ikut hitungan stok, harga, dan loss). */
  const uli = l => l.res.sumber === 'map' || l.res.sumber === 'po';

  function resolveLine(line, map) {
    const plu = String(line.plu), bp = line.barcode_po ? String(line.barcode_po) : '';
    if (map.nonUli && has(map.nonUli, plu)) return { barcodes: [], sumber: 'non_uli', bedaPo: false };
    if (has(map.pluBc, plu) && map.pluBc[plu].length) {
      const bcs = map.pluBc[plu];
      return { barcodes: bcs.slice(), sumber: 'map', bedaPo: !!bp && bcs.indexOf(bp) < 0 };
    }
    if (bp && (has(map.stokBc, bp) || has(map.hargaBc, bp))) return { barcodes: [bp], sumber: 'po', bedaPo: false };
    return { barcodes: [], sumber: 'none', bedaPo: false };
  }

  /** tglAcuan = tanggal harga DT yang dipakai pembanding: harga DT yang berlaku pada tanggal itu (baris mulai terbaru yang sudah berlaku). */
  function priceCheck(line, barcodes, map, tglAcuan) {
    const cands = [];
    barcodes.forEach(bc => {
      const best = {};                              // per SKU: baris mulai terbaru yang sudah berlaku pada tglPo
      (map.hargaBc[bc] || []).forEach(h => {
        if (h.mulai <= tglAcuan && (!best[h.sku] || h.mulai > best[h.sku].mulai)) best[h.sku] = h;
      });
      Object.keys(best).forEach(k => cands.push(best[k]));
    });
    if (!cands.length) return { status: 'tidak_ada', harga: null, sku: null, selisih: null };
    let pick = null, pd = Infinity;
    cands.forEach(c => { const ad = Math.abs(line.hrg_sat - c.harga); if (ad < pd) { pd = ad; pick = c; } });
    if (!pick) return { status: 'tidak_ada', harga: null, sku: null, selisih: null };   // harga PO kosong atau bukan angka
    const selisih = line.hrg_sat - pick.harga;
    const status = pd <= TOL ? 'sesuai' : selisih < 0 ? 'po_rendah' : 'po_tinggi';
    return { status, harga: pick.harga, sku: pick.sku, selisih, mulai: pick.mulai };
  }

  /* Konfirmasi yang berlaku: lengkap/sebagian = terkirim; kosong = PO Mati dikonfirmasi tidak terpenuhi; batal = dianggap belum ada. */
  const modeOf = (data, no) => { const k = (data.kirim || {})[no]; return k && k.mode !== 'batal' ? k.mode : ''; };
  const confirmed = (data, no) => { const m = modeOf(data, no); return m === 'lengkap' || m === 'sebagian'; };
  /** Nilai baris PO dalam Rupiah: karton x HRG SAT (per karton), sebelum diskon dan PPN. */
  const nilaiLn = (l, ctn) => (ctn == null ? +l.qty_ctn || 0 : ctn) * (+l.hrg_sat || 0);
  const totalCtn = po => (po.lines || []).reduce((s, l) => s + (+l.qty_ctn || 0), 0);
  /** Urutan pembagian stok: expired paling dekat, lalu terbit paling lama (umur), lalu karton terbanyak, lalu nomor PO. */
  const cmpAlloc = (a, b) => a.tgl_expired < b.tgl_expired ? -1 : a.tgl_expired > b.tgl_expired ? 1
    : a.tgl_po < b.tgl_po ? -1 : a.tgl_po > b.tgl_po ? 1 : totalCtn(b) - totalCtn(a) || (a.no_po < b.no_po ? -1 : a.no_po > b.no_po ? 1 : 0);

  /* PO revisi menunjuk PO lama lewat revisi_dari. Hasil: { NOLAMA: NO pengganti terakhir } (rantai A <- B <- C: A dan B diganti C). */
  function penggantiMap(po) {
    const next = Object.create(null);
    (po || []).slice().sort((a, b) => String(a.no_po) < String(b.no_po) ? -1 : 1).forEach(p => {
      const lama = String(p.revisi_dari || '').toUpperCase();
      if (lama && lama !== String(p.no_po).toUpperCase()) next[lama] = String(p.no_po);
    });
    const out = Object.create(null);
    Object.keys(next).forEach(lama => {
      const lihat = Object.create(null); lihat[lama] = true;
      let no = next[lama];
      while (next[no.toUpperCase()] && !lihat[no.toUpperCase()]) { lihat[no.toUpperCase()] = true; no = next[no.toUpperCase()]; }
      if (no.toUpperCase() !== lama) out[lama] = no;
    });
    return out;
  }

  // Jadwal pemajuan yang dikonfirmasi IDM. Jangan menebak penggantian dari kemiripan PO rutin.
  const jadwalCmo = [['2027-01-05', '2026-12-26']];
  function tautCmo(data) {
    const rows = data.po || [], refs = new Set(rows.map(p => String(p.revisi_dari || '').toUpperCase()));
    const links = new Map();
    for (const [awal, maju] of jadwalCmo) {
      const index = new Map();
      for (const p of rows) {
        if (![awal, maju].includes(p.tgl_po) || !p.dt_kode || !p.krm_ke || jenisPo(p, data.jenis).jenis !== 'cmo') continue;
        if (!p.lines?.length || p.lines.some(l => !l.plu || !(+l.qty_ctn > 0))) continue;
        const key = JSON.stringify([p.dt_kode, p.krm_ke, p.lines.map(l => [String(l.plu), +l.qty_ctn]).sort()]);
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(p);
      }
      for (const pair of index.values()) {
        if (pair.length !== 2 || pair.some(p => p.revisi_dari || refs.has(p.no_po.toUpperCase()))) continue;
        const old = pair.find(p => p.tgl_po === awal), newer = pair.find(p => p.tgl_po === maju);
        if (!old || !newer || modeOf(data, old.no_po) || !confirmed(data, newer.no_po)) continue;
        if (!old.diunggah_pada || !(newer.diunggah_pada > old.diunggah_pada)) continue;
        links.set(newer, old.no_po);
      }
    }
    return rows.map(p => links.has(p) ? { ...p, revisi_dari:links.get(p), majuCmo:true } : p);
  }

  function allocate(data, today) {
    const map = buildMap(data);                     // stokBc ini salinan kerja; data tidak diubah
    const rows = tautCmo(data), ganti = penggantiMap(rows);
    // Gunakan tanggal terbit pengganti langsung, bukan hari halaman dibuka atau revisi terakhir.
    const direct = new Map();
    for (const p of rows) if (p.revisi_dari) {
      const key = p.revisi_dari.toUpperCase();
      direct.set(key, direct.has(key) ? null : p);
    }
    const items = rows.map(po => {
      const flags = dateFlags(po, today);
      const kirim = (data.kirim || {})[po.no_po] || null;
      const terkirim = confirmed(data, po.no_po), kosong = modeOf(data, po.no_po) === 'kosong';
      const lines = (po.lines || []).map(l => {
        const res = resolveLine(l, map);
        // PO terkonfirmasi (terkirim atau dikonfirmasi kosong) sudah selesai: harga tidak dibandingkan. PO terbuka dibandingkan dengan harga DT yang berlaku HARI INI, karena akan ditagih dengan harga itu.
        const harga = terkirim || kosong ? { status: 'sesuai', harga: null, sku: null, selisih: null, mulai: null, dilewati: true } : priceCheck(l, res.barcodes, map, today);
        const hargaCek = res.barcodes.length ? priceCheck(l, res.barcodes, map, today) : null;   // untuk ekspor: harga dicek juga pada PO yang sudah dikonfirmasi
        return Object.assign({}, l, { res, harga, hargaCek, butuhPcs: (+l.qty_ctn || 0) * (+l.isi || 0), dapatPcs: 0, kurangCtn: 0 });
      });
      const nonUli = lines.length > 0 && lines.every(l => l.res.sumber === 'non_uli');   // PO tanpa barang Unilever: tidak aktif, tidak jadi PO Mati
      const digantiOleh = ganti[String(po.no_po).toUpperCase()] || '';   // PO mati karena sudah ada penggantinya
      const aktif = !digantiOleh && !nonUli && !terkirim && !kosong && !flags.expired;
      return { po, flags, kirim, terkirim, kosong, nonUli, digantiOleh, aktif, lines };
    });

    items.filter(x => x.aktif).sort((a, b) => cmpAlloc(a.po, b.po)).forEach((x, i) => {
      x.urutan = i + 1;
      x.lines.forEach(l => {
        if (!uli(l)) return;
        let need = l.butuhPcs;
        l.res.barcodes.forEach(bc => {
          if (need <= 0) return;
          const take = Math.min(need, map.stokBc[bc] || 0);
          if (take > 0) { map.stokBc[bc] -= take; need -= take; l.dapatPcs += take; }
        });
        l.kurangCtn = l.isi > 0 ? Math.ceil((l.butuhPcs - l.dapatPcs) / l.isi) : 0;
      });
    });

    /* Intransit hanya keterangan untuk baris yang kurang: tidak mengubah kelengkapan, SL, atau nilai hilang (barang belum di gudang).
       Dibagi dengan urutan PO yang sama (paling cepat expired dulu), shipment ETA paling awal dulu, supaya tidak terhitung dua kali. */
    if (map.adaStok && data.intransit) {
      const pool = itPool(data);
      items.filter(x => x.aktif).sort((a, b) => cmpAlloc(a.po, b.po)).forEach(x => {
        x.lines.forEach(l => {
          if (!uli(l) || !(l.kurangCtn > 0)) return;
          let need = l.butuhPcs - l.dapatPcs;
          l.it = []; l.itPcs = 0;
          const antre = [];
          l.res.barcodes.forEach(bc => (pool[bc] || []).forEach(e => antre.push(e)));
          antre.sort(cmpEta).forEach(e => {
            const take = Math.min(need, e.sisa);
            if (take <= 0) return;
            e.sisa -= take; need -= take; l.itPcs += take;
            const ada = l.it.find(y => y.no === e.no);
            if (ada) ada.pcs += take; else l.it.push({ no: e.no, status: e.status, tgl: e.tgl, eta: e.eta, rencana: e.rencana, pcs: take });
          });
        });
      });
    }

    const out = items.map(x => {
      const mapped = x.lines.filter(uli);
      let status, sl = null, nilaiHilang = 0, nilaiKirim = 0;
      const nilaiPo = mapped.reduce((s, l) => s + nilaiLn(l), 0);
      const next = direct.get(x.po.no_po.toUpperCase());
      const telat = !!(x.digantiOleh && next && x.po.tgl_expired && next.tgl_po > x.po.tgl_expired && !x.nonUli);
      let ctnKirim = 0;
      if (x.digantiOleh && !telat) status = 'digantikan';
      else if (x.nonUli) status = 'non_uli';
      else if (x.terkirim) {
        status = 'terkirim';
        let kirimQty = 0, poQty = 0;
        const perPlu = {};                          // server menyimpan qty kirim per PLU, jadi dihitung sekali per PLU
        mapped.forEach(l => { perPlu[l.plu] = (perPlu[l.plu] || 0) + (+l.qty_ctn || 0); });
        const hrgPlu = {};                          // HRG SAT rata-rata tertimbang per PLU (satu PLU bisa beberapa baris)
        mapped.forEach(l => { hrgPlu[l.plu] = (hrgPlu[l.plu] || 0) + nilaiLn(l); });
        Object.keys(perPlu).forEach(plu => {
          const q = x.kirim.lines && x.kirim.lines[plu];
          const k = Math.min(perPlu[plu], q != null ? +q : (x.kirim.mode === 'lengkap' ? perPlu[plu] : 0));
          kirimQty += k; poQty += perPlu[plu];
          const per = perPlu[plu] > 0 ? hrgPlu[plu] / perPlu[plu] : 0;
          nilaiKirim += k * per; nilaiHilang += (perPlu[plu] - k) * per;
        });
        ctnKirim = kirimQty;
        sl = poQty > 0 ? kirimQty / poQty : null;
      } else if (telat || x.kosong) { status = 'mati_kosong'; sl = 0; nilaiHilang = nilaiPo; }
      else if (x.flags.expired) status = 'expired_belum';
      else if (!map.adaStok) status = 'stok_kosong_data';
      else if (!mapped.length) status = 'belum_map';
      else {
        const dapat = mapped.reduce((s, l) => s + l.dapatPcs, 0), butuh = mapped.reduce((s, l) => s + l.butuhPcs, 0);
        status = mapped.every(l => l.kurangCtn === 0) ? 'lengkap' : 'kurang';
        sl = butuh > 0 ? dapat / butuh : null;
        nilaiHilang = mapped.reduce((s, l) => s + l.kurangCtn * (+l.hrg_sat || 0), 0);
      }
      const statusSL = status;
      if (telat) status = 'digantikan';
      const final = statusSL === 'terkirim' || statusSL === 'mati_kosong';
      const ctnFinal = final ? mapped.reduce((s,l) => s + Number(l.qty_ctn || 0), 0) : 0;
      const hargaBeda = x.lines.filter(l => uli(l) && l.harga.status !== 'sesuai').length;
      const j = jenisPo(x.po, data.jenis);
      const itLn = x.lines.filter(l => l.itPcs > 0), itEta = itLn.reduce((a, l) => l.it.reduce((b, e) => e.eta && (!b || e.eta < b) ? e.eta : b, a), '');
      return Object.assign({}, x.po, { telat, statusSL, ctnFinal, ctnKirim, dropCmo: !!next?.majuCmo, flags: x.flags, aktif: x.aktif, kirim: x.kirim, status, sl, nilaiHilang, nilaiKirim, nilaiPo, hargaBeda, urutan: x.urutan || null, itBaris: itLn.length, itEta, jenis: j.jenis, umur: j.umur, jenisManual: j.manual, lines: x.lines, digantiOleh: x.digantiOleh, dikirimLama: !!x.digantiOleh && x.terkirim });
    });
    // Daftar PO mati karena revisi, termasuk PO lama yang belum pernah diunggah (diketahui dari catatan PO penggantinya).
    const diganti = Object.keys(ganti).map(lama => {
      const o = out.find(p => String(p.no_po).toUpperCase() === lama), b = out.find(p => p.no_po === ganti[lama]);
      return { lama: o ? o.no_po : lama, baru: ganti[lama], tgl: b ? b.tgl_po : '', adaLama: !!o, dikirimLama: !!(o && o.dikirimLama), dikirimBaru: !!(b && b.status === 'terkirim') };
    }).sort((a, b) => a.tgl > b.tgl ? -1 : a.tgl < b.tgl ? 1 : a.lama < b.lama ? -1 : 1);
    return { po: out, stokTanggal: data.stokTanggal, diganti };
  }

  /* ---------- Intransit ---------- */
  // Shipment dihitung = belum di-uncheck (masuk=false). Material file = kode SKU DT; qty dalam karton.
  function itHitung(data) {
    const it = data.intransit; if (!it) return { ctn: {}, ship: {} };
    const ok = {}, eta = {};
    (it.shipments || []).forEach(s => { if (!s[6]) { ok[s[0]] = true; eta[s[0]] = s[3] || ''; } });
    const ctn = {}, ship = {};
    (it.rows || []).forEach(r => {
      const no = String(r[0]), k = String(r[1]), q = +r[2] || 0;
      if (!ok[no] || !(q > 0)) return;
      ctn[k] = (ctn[k] || 0) + q;
      const l = ship[k] = ship[k] || [];
      const e = l.find(x => x.no === no); if (e) e.ctn += q; else l.push({ no, eta: eta[no], ctn: q });
    });
    return { ctn, ship };
  }
  const itPeta = data => itHitung(data).ctn;
  const cmpEta = (a, b) => (a.eta || '9') < (b.eta || '9') ? -1 : (a.eta || '9') > (b.eta || '9') ? 1 : a.no < b.no ? -1 : a.no > b.no ? 1 : 0;
  /* Intransit dihitung per barcode dalam pcs: { barcode: [{no, status, tgl, eta, rencana, sisa}] }. */
  function itPool(data) {
    const it = data.intransit || {}, skuBc = data.skuBc || {}, isi = isiPerSku(data), info = {}, pool = {};
    (it.shipments || []).forEach(s => { if (!s[6]) info[s[0]] = s; });
    (it.rows || []).forEach(r => {
      const s = info[r[0]], sku = String(r[1]), bc = skuBc[sku], pcs = (+r[2] || 0) * (isi[sku] || 0);
      if (!s || !bc || !(pcs > 0)) return;
      (pool[bc] = pool[bc] || []).push({ no: s[0], status: s[1], tgl: s[2], eta: s[3] || '', rencana: s[4] || '', sisa: pcs });
    });
    return pool;
  }
  /* Berapa material intransit yang dikenal sebagai SKU DT (ada di stok atau pricelist). */
  function itCocok(data) {
    const kenal = {}; (data.stok || []).forEach(r => { kenal[String(r[0])] = true; }); (data.harga || []).forEach(r => { kenal[String(r[0])] = true; });
    Object.keys(data.skuBc || {}).forEach(k => { kenal[k] = true; });
    const mat = {}; ((data.intransit && data.intransit.rows) || []).forEach(r => { mat[String(r[1])] = true; });
    const all = Object.keys(mat), cocok = all.filter(k => kenal[k]).length;
    return { cocok, tidak: all.length - cocok };
  }
  /* Isi pcs per karton per SKU: stok DT dulu, lalu pricelist. */
  function isiPerSku(data) {
    const m = {};
    (data.harga || []).forEach(r => { if (+r[2] > 0) m[String(r[0])] = +r[2]; });
    (data.stok || []).forEach(r => { if (+r[4] > 0) m[String(r[0])] = +r[4]; });
    return m;
  }

  function barkosMatch(data, view) {
    const map = buildMap(data);
    const skuBc = data.skuBc || {};
    const isiBc = {};
    (data.stok || []).forEach(r => { const bc = skuBc[r[0]]; if (bc && !isiBc[bc]) isiBc[bc] = +r[4] || 0; });
    const IT = itHitung(data), bcSkuB = {};
    Object.keys(skuBc).forEach(k => { (bcSkuB[String(skuBc[k])] = bcSkuB[String(skuBc[k])] || []).push(k); });
    const stokSku = {};
    (data.stok || []).forEach(r => { const k = String(r[0]); stokSku[k] = (stokSku[k] || 0) + (+r[1] || 0) * (+r[4] || 0) + (+r[2] || 0) * 12 + (+r[3] || 0); });
    const alternatif = buatAlternatif(data, bcSkuB, stokSku, itPeta(data), isiPerSku(data));
    const akhir = {}, src = (data.barkos && data.barkos.rows) || [];
    src.forEach((r, i) => { akhir[String(r.plu)] = i; });
    const awal = {}; src.forEach((r, i) => { if (!has(awal, String(r.plu))) awal[String(r.plu)] = i; });
    const rows = src.filter((r, i) => awal[String(r.plu)] === i).map(r => src[akhir[String(r.plu)]]);   // PLU kembar: urutan di posisi pertama, isi dari baris paling bawah (paling baru)
    return rows.map(row => {
      if (has(map.nonUli, String(row.plu))) return Object.assign({}, row, { kategori: 'non_uli', po: [], poLalu: null, stokCtn: 0 });
      let bcs = has(map.pluBc, String(row.plu)) ? map.pluBc[String(row.plu)] : null;
      if (!bcs && row.barcode && (has(map.stokBc, row.barcode) || has(map.hargaBc, row.barcode))) bcs = [String(row.barcode)];
      /* PO cocok lewat PLU, atau lewat barcode yang sama. dapat/butuh dalam karton (stok sudah dibagi ke PO yang paling cepat expired). */
      const cocok = l => String(l.plu) === String(row.plu) || !!(bcs && l.res && l.res.barcodes.some(b => bcs.indexOf(b) >= 0));
      const po = [];
      let poLalu = null;
      view.po.forEach(p => {
        const ls = p.lines.filter(cocok);
        if (!ls.length) return;
        if (p.aktif) {
          const sum = f => ls.reduce((s, l) => s + f(l), 0);
          po.push({ no_po: p.no_po, sisa: p.flags.sisa, cukup: ls.every(l => l.dapatPcs >= l.butuhPcs), dapat: sum(l => l.isi > 0 ? Math.floor(l.dapatPcs / l.isi) : 0), butuh: sum(l => +l.qty_ctn || 0) });
        } else if (p.status !== 'digantikan' && (!poLalu || p.tgl_po > poLalu.tgl_po)) {
          const q = p.kirim && p.kirim.lines, kirimNol = p.status === 'terkirim' && q && p.kirim.mode !== 'lengkap' && ls.every(l => !(+q[l.plu] > 0));
          const terkirim = p.status === 'terkirim' && !kirimNol, poCtn = ls.reduce((s, l) => s + (+l.qty_ctn || 0), 0);
          const kirimCtn = !terkirim ? 0 : ls.reduce((s, l) => { const v = q && q[l.plu]; return s + Math.min(+l.qty_ctn || 0, v != null ? +v : (p.kirim.mode === 'lengkap' ? +l.qty_ctn || 0 : 0)); }, 0);
          poLalu = { no_po: p.no_po, tgl_po: p.tgl_po, pada: p.kirim ? p.kirim.pada : '', status: terkirim ? 'terkirim' : p.status === 'expired_belum' ? 'mati' : 'kosong', poCtn, kirimCtn };
        }
      });
      po.sort((x, y) => x.sisa - y.sisa);
      if (!bcs) return Object.assign({}, row, { kategori: 'belum_map', po, poLalu, stokCtn: 0 });
      let pcs = 0, ctn = 0, isiAda = false;
      bcs.forEach(bc => { const s = map.stokBc[bc] || 0; pcs += s; if (isiBc[bc] > 0) { isiAda = true; ctn += Math.floor(s / isiBc[bc]); } });
      const ready = ctn >= 1 || (pcs > 0 && !isiAda);
      // PO ada + stok kebagian = penuhi; PO ada tanpa stok = po_kosong; tanpa PO + stok >= 1 karton = email (ajukan PO); sisanya stok_kosong
      let kategori = po.length ? (po.some(x => x.dapat > 0) ? 'penuhi' : 'po_kosong') : ready ? 'email' : 'stok_kosong';
      // Intransit: barang di jalan untuk SKU barkos yang stoknya kosong atau terpakai PO lain -> tunggu intransit
      let itCtn = 0; const itShip = [];
      bcs.forEach(bc => (bcSkuB[bc] || []).forEach(k => { itCtn += IT.ctn[k] || 0; (IT.ship[k] || []).forEach(x => { const y = itShip.find(z => z.no === x.no); if (y) y.ctn += x.ctn; else itShip.push({ no: x.no, eta: x.eta, ctn: x.ctn }); }); }));
      itShip.sort((a, b) => (a.eta || '9') < (b.eta || '9') ? -1 : 1);
      if (itCtn > 0 && (kategori === 'stok_kosong' || kategori === 'po_kosong')) kategori = 'tunggu_it';
      // Pengganti hanya disarankan bila stok SKU aslinya tidak cukup; yang ada stoknya didahulukan
      const kurang = ['po_kosong', 'stok_kosong', 'tunggu_it'].indexOf(kategori) >= 0 || (kategori === 'penuhi' && po.some(x => !x.cukup));
      const skus = []; bcs.forEach(bc => (bcSkuB[bc] || []).forEach(k => { if (skus.indexOf(k) < 0) skus.push(k); }));
      const alt = [];   // barcode sama (kode SKU lama dan baru) digabung jadi satu saran
      if (kurang) alternatif(skus, bcs, String(row.plu)).sort((a, b) => b.stokPcs - a.stokPcs || b.itCtn - a.itCtn).forEach(a => {
        const y = alt.find(z => z.barcode === a.barcode && (!a.isi || z.isi === a.isi));
        if (y) { y.stokPcs += a.stokPcs; y.itCtn += a.itCtn; y.sku += ', ' + a.sku; } else alt.push(a);
      });
      return Object.assign({}, row, { kategori, po, poLalu, stokCtn: ctn, itCtn, itShip, alternatif: alt });
    });
  }

  function ringkas(view) {
    const all = view.po;
    const akt = all.filter(p => p.aktif);
    let dapat = 0, butuh = 0;
    akt.filter(p => p.status !== 'stok_kosong_data' && p.status !== 'belum_map').forEach(p => p.lines.forEach(l => { if (uli(l)) { dapat += l.dapatPcs; butuh += l.butuhPcs; } }));
    return {
      aktif: akt.length,
      lengkap: akt.filter(p => p.status === 'lengkap').length,
      kurang: akt.filter(p => p.status === 'kurang').length,
      belumMap: akt.filter(p => p.status === 'belum_map').length,
      hargaBeda: all.filter(p => p.status !== 'terkirim' && p.status !== 'digantikan' && p.hargaBeda > 0).length,
      h6: akt.filter(p => p.flags.h6).length,
      expiredBelum: all.filter(p => p.status === 'expired_belum').length,
      hampir: akt.filter(p => p.flags.sisa <= 3).length,
      slMinggu: butuh > 0 ? dapat / butuh : null,
    };
  }


  /** PO aktif yang expired dalam 3 hari (H-3 sampai hari terakhir), paling mendesak dulu. */
  function hampirExpired(view) {
    return view.po.filter(p => p.aktif && p.flags.sisa <= 3)
      .sort((a, b) => a.flags.sisa - b.flags.sisa || (a.no_po < b.no_po ? -1 : 1));
  }

  /** Rekap loss dari semua PO yang diunggah (nilai barang Unilever terpetakan, karton x HRG SAT).
      PO Mati yang belum dijawab DT dihitung terpisah, belum masuk loss. */
  function rekap(view) {
    const g = () => ({ n: 0, nilai: 0 }), r = { upload: g(), terkirim: g(), lossSebagian: g(), lossMati: g(), berjalan: g(), matiBelum: g() };
    view.po.forEach(p => {
      const st = p.statusSL || p.status;
      if (st === 'non_uli' || st === 'digantikan') return;   // PO tanpa barang Unilever atau sudah diganti tidak ikut rekap
      r.upload.n++; r.upload.nilai += p.nilaiPo;
      if (st === 'terkirim') {
        r.terkirim.n++; r.terkirim.nilai += p.nilaiKirim;
        if (p.nilaiHilang > 0) { r.lossSebagian.n++; r.lossSebagian.nilai += p.nilaiHilang; }
      } else if (st === 'mati_kosong') { r.lossMati.n++; r.lossMati.nilai += p.nilaiHilang; }
      else if (st === 'expired_belum') { r.matiBelum.n++; r.matiBelum.nilai += p.nilaiPo; }
      else { r.berjalan.n++; r.berjalan.nilai += p.nilaiPo; }
    });
    r.ctnFinal = view.po.reduce((s,p) => s + (p.ctnFinal || 0), 0);
    r.ctnKirim = view.po.reduce((s,p) => s + (p.ctnKirim || 0), 0);
    r.slCtn = r.ctnFinal ? r.ctnKirim / r.ctnFinal : null;
    r.totalLoss = r.lossSebagian.nilai + r.lossMati.nilai;
    r.pctLoss = r.upload.nilai > 0 ? r.totalLoss / r.upload.nilai : null;
    return r;
  }

  /** Pemenuhan per jenis PO (reguler, CMO, lain, cek): rekap() per kelompok + pemenuhan = nilai dikirim / nilai PO final
      (terkirim + loss sebagian + loss PO Mati). PO yang masih berjalan atau PO Mati belum dijawab belum final. Kelompok kosong dilewati. */
  function rekapJenis(view) {
    return ['reguler', 'cmo', 'lain', 'cek'].map(jenis => {
      const r = rekap({ po: view.po.filter(p => p.jenis === jenis) });
      const fin = r.terkirim.nilai + r.totalLoss;
      return { jenis, r, pemenuhan: fin > 0 ? r.terkirim.nilai / fin : null };
    }).filter(x => x.r.upload.n > 0);
  }

  /** Ekspor Daftar PO: satu baris per barang dari PO yang diberikan (urutan list, biasanya hasil filter halaman). Harga DT = harga yang berlaku pada tanggal tarik data
   *  (allocate today), dicek juga untuk PO yang sudah dikonfirmasi supaya selisih yang tidak muncul di halaman Beda harga tetap kelihatan. Stok terpenuhi hanya
   *  untuk PO aktif (yang ikut pembagian stok), dalam karton. ket_harga: sesuai, po_rendah, po_tinggi, tidak_ada, non_uli, belum_map. */
  function daftarBaris(list) {
    const out = [], r2 = v => Math.round(v * 100) / 100;
    (list || []).forEach(p => p.lines.forEach(l => {
      const h = l.hargaCek, sumber = l.res.sumber, aktif = !!p.aktif;
      const ket = sumber === 'non_uli' ? 'non_uli' : !uli(l) ? 'belum_map' : h ? h.status : 'belum_map';
      const sel = h && h.selisih != null ? h.selisih : null, qty = +l.qty_ctn || 0;
      out.push({ no_po: p.no_po, jenis: p.jenis, tgl_po: p.tgl_po, tgl_expired: p.tgl_expired, status: p.status, plu: String(l.plu), nama: l.nama, barcode: l.res.barcodes.join(', '), sku: h && h.sku || '',
        isi: +l.isi || 0, qty_ctn: qty, hrg_po: +l.hrg_sat || 0, hrg_dt: h ? h.harga : null, mulai: h && h.mulai ? h.mulai : '', selisih: sel, total_selisih: sel == null ? null : sel * qty, ket_harga: ket,
        dapat_ctn: aktif && uli(l) && l.isi > 0 ? r2(l.dapatPcs / l.isi) : null, kurang_ctn: aktif && uli(l) ? l.kurangCtn : null, urutan: aktif ? p.urutan : null });
    }));
    return out;
  }

  /** Baris PO yang harganya beda dengan harga DT (atau harga DT tidak ada), untuk ekspor dan tabel. */
  function bedaHarga(view) {
    const out = [];
    view.po.forEach(p => p.lines.forEach(l => {
      if (p.status === 'digantikan' || !uli(l) || l.harga.status === 'sesuai') return;
      const sel = l.harga.selisih;
      out.push({ no_po: p.no_po, tgl_po: p.tgl_po, tgl_expired: p.tgl_expired, statusPo: p.status, plu: String(l.plu), nama: l.nama,
        barcode: l.res.barcodes.join(', '), sku: l.harga.sku || '', isi: +l.isi || 0, qty_ctn: +l.qty_ctn || 0,
        hrg_po: +l.hrg_sat || 0, hrg_dt: l.harga.harga, mulai: l.harga.mulai || '', selisih: sel, total: sel == null ? null : sel * (+l.qty_ctn || 0), jenis: l.harga.status });
    }));
    return out;
  }

  /** Loss per SKU (per PLU) dari PO yang sudah final: terkirim sebagian (karton kurang) dan PO Mati stok kosong (semua karton).
      detail = satu baris per PO per PLU yang loss; rekap = per PLU: berapa kali loss (jumlah PO), total karton, total nilai. */
  function lossSku(view) {
    const detail = [];
    view.po.forEach(p => {
      const st = p.statusSL || p.status;
      if (st !== 'terkirim' && st !== 'mati_kosong') return;
      const per = {};
      p.lines.filter(uli).forEach(l => {
        const x = per[l.plu] || (per[l.plu] = { plu: String(l.plu), nama: l.nama, barcode: l.res.barcodes.join(', '), sku: l.harga.sku || '', ctn: 0, nilai: 0 });
        x.ctn += +l.qty_ctn || 0; x.nilai += nilaiLn(l);
      });
      Object.keys(per).forEach(plu => {
        const x = per[plu];
        let kirim = 0;
        if (st === 'terkirim') { const q = p.kirim.lines && p.kirim.lines[plu]; kirim = Math.min(x.ctn, q != null ? +q : (p.kirim.mode === 'lengkap' ? x.ctn : 0)); }
        const loss = x.ctn - kirim;
        if (loss <= 0) return;
        const hrg = x.ctn > 0 ? x.nilai / x.ctn : 0;
        detail.push({ no_po: p.no_po, tgl_po: p.tgl_po, tgl_expired: p.tgl_expired, statusPo: p.status, jenisPo: p.jenis, plu: x.plu, nama: x.nama, barcode: x.barcode, sku: x.sku,
          qty_po: x.ctn, qty_kirim: kirim, qty_loss: loss, hrg: hrg, nilai: loss * hrg });
      });
    });
    const m = new Map();
    detail.forEach(d => {
      const r = m.get(d.plu) || { plu: d.plu, nama: d.nama, barcode: d.barcode, sku: d.sku, kali: 0, qty_loss: 0, nilai: 0, po: [] };
      r.kali++; r.qty_loss += d.qty_loss; r.nilai += d.nilai; r.po.push(d.no_po); m.set(d.plu, r);
    });
    const rekap = [...m.values()].sort((a, b) => b.kali - a.kali || b.nilai - a.nilai);
    return { detail, rekap };
  }

  /* ---- Stock SKU aktif IDM: weeks cover (WC) per PLU = stok DT (pcs) / rata-rata jual DT per minggu (pcs, sepanjang tahun lalu;
     SKU tanpa jual tahun lalu memakai 3 bulan terakhir, ditandai baru).
     PLU -> barcode (PLU_MAP, cadangan kolom BARCODE item aktif) -> SKU DT (skuBc). Satu barcode bisa beberapa SKU: dijumlah.
     Ambang = target WC Papua (Power BI): kritis < 3, waspada 3 s.d. < 5, aman 5 s.d. 13, kelebihan > 13 minggu. */
  const WC_BATAS = { kritis: 3, aman: 5, lebih: 13 };
  const KAT_STOK = ['kosong', 'kritis', 'waspada', 'aman', 'lebih', 'cek'];
  function katWc(wc) { return wc < WC_BATAS.kritis ? 'kritis' : wc < WC_BATAS.aman ? 'waspada' : wc <= WC_BATAS.lebih ? 'aman' : 'lebih'; }
  /* Hierarki satu PLU. 1) hierarki terbanyak di antara SKU-nya ('master'); 2) brand pricelist atau brand di nama barang: bila brand
     hanya punya satu kategori dipakai langsung, bila banyak dipilih lewat kata di nama barang dan hanya di antara kategori brand itu
     ('nama'); 3) BU saja bila semua kategori brand itu satu BU; 4) belum terpetakan. Tidak pernah mengambil kategori pertama begitu saja. */
  const TANPA = 'Belum terpetakan';
  const KATA = [[/PASTA GIGI|SIKAT GIGI|MOUTHWASH/, 'ORAL CARE'], [/DEODORAN|ROLL ON|BODY SPRAY|\bDEO\b|COLOGNE/, 'DEODORANTS & FRAGRANCES'], [/PENCUCI PIRING|KARBOL|PEMBERSIH LANTAI/, 'HOME & HYGIENE'],
    [/PELEMBUT|PEWANGI/, 'FABRIC ENHANCERS'], [/DETERJEN/, 'FABRIC CLEANING'], [/SABUN|BODY WASH|BABY BATH|HAND ?WASH|FACIAL WASH/, 'SKIN CLEANSING'],
    [/SHAMPOO|CONDITIONER|HAIR/, 'HAIR CARE'], [/LOTION|CREAM|\bCRM\b|PELEMBAB|SERUM|POWDER|PEMBERSIH W/, 'SKIN CARE']];
  const KAT_KHUSUS = /^(PROFESSIONAL CLEANING|NON CORPORATE)/i;     // bukan barang toko: tidak dipakai menebak
  const rata = v => String(v == null ? '' : v).toUpperCase().replace(/['’.]/g, '').replace(/\s+/g, ' ').trim();
  function hierBaca(data) {
    const hl = data.hierList || [], hs = data.hierSku || {}, sb = data.skuBrand || {}, per = {};
    (data.brandKat || hl).forEach(b => { if (!KAT_KHUSUS.test(b[1])) (per[rata(b[2])] = per[rata(b[2])] || []).push(b); });
    const nama = Object.keys(per).sort((a, b) => b.length - a.length);   // terpanjang dulu: REXONA MEN sebelum REXONA
    return (skus, deskripsi) => {
      const suara = {};
      skus.forEach(k => { if (has(hs, k)) suara[hs[k]] = (suara[hs[k]] || 0) + 1; });
      const top = Object.keys(suara).sort((a, b) => suara[b] - suara[a] || a - b)[0];
      if (top !== undefined) return { h: hl[top], dari: 'master' };
      const d = ' ' + rata(deskripsi) + ' ', dariPl = skus.map(k => rata(sb[k])).find(b => per[b]);
      const b = dariPl || nama.find(n => d.indexOf(' ' + n + ' ') >= 0);
      if (!b) return { h: [TANPA, TANPA, TANPA], dari: '' };
      const c = per[b];
      if (c.length === 1) return { h: c[0], dari: 'nama' };
      const kt = KATA.find(k => k[0].test(d) && c.some(x => x[1].toUpperCase() === k[1])), kena = kt && c.find(x => x[1].toUpperCase() === kt[1]);
      if (kena) return { h: kena, dari: 'nama' };
      return c.every(x => x[0] === c[0][0]) ? { h: [c[0][0], TANPA, c[0][2]], dari: 'nama' } : { h: [TANPA, TANPA, c[0][2]], dari: '' };
    };
  }
  /* SKU pengganti: kode lain dengan parent SKU atau basepack sama yang punya stok atau intransit. Hanya untuk ditinjau; satu SKU bisa terkait beberapa PLU. */
  function buatAlternatif(data, bcSku, stokSku, IT, isiK) {
    const skuBc = data.skuBc || {}, merek = n => String(n || '').split(' ')[0].replace(/[^a-z]/gi, '').toUpperCase();
    const keluarga = data.keluargaSku || {};
    const tersedia = Object.keys(keluarga).filter(k => stokSku[k] > 0 || IT[k] > 0);
    return function (skus, bcs, plu) {
      const asal = skus.map(k => keluarga[k]).filter(Boolean);
      // Referensi gudang Bango 920 g untuk ditinjau, tanpa mengubah mapping IDM 950 g.
      const cekBango = plu === '20117107' && bcs.includes('8999999578282');
      const kandidat = new Set(asal.length ? tersedia : []);
      if (cekBango) {
        for (const sku of bcSku['8999999638054'] || []) {
          if (stokSku[sku] > 0 || IT[sku] > 0) kandidat.add(sku);
        }
      }
      const hasil = [];
      for (const sku of kandidat) {
        const [parent, pack, masterBc] = keluarga[sku] || [];
        const barcode = String(skuBc[sku] || masterBc || '');
        if (!barcode || bcs.includes(barcode) || skus.includes(sku)) continue;
        const samaParent = parent && asal.some(a => a[0] === parent);
        const mrk = merek((keluarga[sku] || [])[3]);
        const samaPack = pack && asal.some(a => a[1] === pack && (!mrk || !merek(a[3]) || merek(a[3]) === mrk));   // master kadang memakai satu kode basepack untuk dua merek
        const manual = cekBango && barcode === '8999999638054';
        if (!samaParent && !samaPack && !manual) continue;
        hasil.push({ sku, barcode, dasar: samaParent ? 'Parent SKU ' + parent : samaPack ? 'Basepack ' + pack : 'Bango 920 g · konfirmasi ke IDM',
          nama: (keluarga[sku] || [])[3] || '', stokPcs: stokSku[sku] || 0, isi: isiK[sku] || 0, itCtn: IT[sku] || 0 });
      }
      return hasil;
    };
  }
  function stokAktif(data) {
    const map = buildMap(data), skuBc = data.skuBc || {}, jual = data.jualMgg || {};
    const bcSku = {};
    Object.keys(skuBc).forEach(sku => { const bc = String(skuBc[sku]); (bcSku[bc] = bcSku[bc] || []).push(sku); });
    const stokSku = {}, isiSku = {};
    (data.stok || []).forEach(r => { const k = String(r[0]); stokSku[k] = (stokSku[k] || 0) + (+r[1] || 0) * (+r[4] || 0) + (+r[2] || 0) * 12 + (+r[3] || 0); if (+r[4] > 0) isiSku[k] = +r[4]; });
    const hier = hierBaca(data), IT = itPeta(data), isiK = isiPerSku(data);
    const alternatif = buatAlternatif(data, bcSku, stokSku, IT, isiK);
    const out = (data.itemAktif || []).map(it => {
      const [plu, deskripsi, status, frac, supplier, barcode] = it.map(x => x == null ? '' : String(x));
      // Barcode file IDM rancu (pcs atau karton): PLU_MAP jadi acuan; barcode file hanya cadangan bila mapping tidak cocok ke SKU DT
      const mapBc = has(map.pluBc, plu) ? map.pluBc[plu] : [];
      const bcs = mapBc.some(bc => bcSku[bc]) ? mapBc : (barcode ? [barcode] : []).concat(mapBc.filter(x => x !== barcode));
      const skus = [];
      bcs.forEach(bc => (bcSku[bc] || []).forEach(k => { if (skus.indexOf(k) < 0) skus.push(k); }));
      let stokPcs = 0, jualMgg = 0, isi = 0;
      const h = hier(skus, deskripsi);
      let itCtn = 0, itPcs = 0;
      skus.forEach(k => { stokPcs += stokSku[k] || 0; jualMgg += +jual[k] || 0; if (!isi && isiSku[k]) isi = isiSku[k]; if (IT[k] && isiK[k]) { itCtn += IT[k]; itPcs += IT[k] * isiK[k]; } });
      if (!isi) bcs.forEach(bc => (map.hargaBc[bc] || []).forEach(h => { if (!isi && +h.isi > 0) isi = +h.isi; }));
      const bcCocok = bcs.find(bc => bcSku[bc]) || bcs[0] || '';
      const r = { plu, deskripsi, status, frac, supplier, barcode: bcCocok, skus, isi, stokPcs, stokCtn: isi ? Math.floor(stokPcs / isi) : null,
        jualMgg: Math.round(jualMgg * 10) / 10, jualCtnMgg: isi ? Math.round(jualMgg / isi * 10) / 10 : null, wc: null, kat: 'cek', alasan: '',
        bu: h.h[0], cat: h.h[1], brand: h.h[2], hierDari: h.dari, itCtn, itPcs, wcStok: null };
      r.alternatif = alternatif(skus, bcs, plu);
      if (!bcs.length) r.alasan = 'Barcode kosong';
      else if (!skus.length) r.alasan = 'Barcode tidak cocok ke SKU DT';
      else if (!(jualMgg > 0)) r.alasan = stokPcs + itPcs > 0 ? 'Belum ada data jual' : 'Belum ada data jual dan stok';
      else {
        // WC dan kondisi dari stok DT + intransit dihitung; wcStok = stok DT saja
        r.wcStok = Math.round(Math.max(0, stokPcs) / jualMgg * 10) / 10;
        const tot = stokPcs + itPcs;
        if (tot <= 0) { r.wc = 0; r.kat = 'kosong'; } else { r.wc = Math.round(tot / jualMgg * 10) / 10; r.kat = katWc(tot / jualMgg); }
      }
      return r;
    });
    const ki = k => KAT_STOK.indexOf(k);
    return out.sort((a, b) => ki(a.kat) - ki(b.kat) || (a.wc == null ? 0 : a.wc) - (b.wc == null ? 0 : b.wc) || (a.plu < b.plu ? -1 : a.plu > b.plu ? 1 : 0));
  }

  /* ---- Ringkasan Stock SKU Aktif per BU > kategori > brand (seperti Dashboard Performa).
     Jumlah PLU per kondisi dari baris stokAktif; omzet IDM per brand dari data.idmOmzet.rows [division, category, brand, gsv].
     Kontribusi = omzet simpul / total omzet IDM semua brand (bukan hanya yang tersaring). */
  function stokRingkas(rows, omzet, data, tampil) {
    const per = {}, punya = tampil || (() => true);
    ((data && data.brandKat) || []).forEach(b => { if (!KAT_KHUSUS.test(b[1])) (per[rata(b[2])] = per[rata(b[2])] || []).push(b); });
    // Omzet LAINNYA: brand berkategori tunggal dikembalikan ke kategorinya, sisanya Belum terpetakan
    const rapi = o => { if (!/^(LAINNYA|TANPA KATEGORI)$/i.test(String(o[0]).trim())) return o; const c = per[rata(o[2])]; return c && c.length === 1 ? [c[0][0], c[0][1], c[0][2], o[3]] : [TANPA, TANPA, o[2], o[3]]; };
    omzet = (omzet || []).map(rapi);
    const nodes = {}, top = [], tot = omzet.reduce((t, r) => t + (+r[3] || 0), 0);
    const node = (path, lvl) => {
      const key = path.join('\u0001');
      if (!nodes[key]) {
        nodes[key] = { nama: path[path.length - 1], lvl, key, n: 0, kat: { kosong: 0, kritis: 0, waspada: 0, aman: 0, lebih: 0, cek: 0 }, omzet: 0, anak: [] };
        if (lvl === 0) top.push(nodes[key]); else node(path.slice(0, -1), lvl - 1).anak.push(nodes[key]);
      }
      return nodes[key];
    };
    const up = v => v == null ? '' : String(v).trim().toUpperCase();
    rows.forEach(r => { const p = [up(r.bu) || TANPA.toUpperCase(), up(r.cat) || TANPA.toUpperCase(), up(r.brand) || TANPA.toUpperCase()];
      [0, 1, 2].forEach(l => { const x = node(p.slice(0, l + 1), l); x.n++; x.kat[r.kat]++; }); });
    omzet.filter(punya).forEach(o => { const p = [up(o[0]), up(o[1]), up(o[2])], v = +o[3] || 0;
      // BU dan kategori: omzet semua brandnya; baris brand hanya untuk brand yang punya PLU aktif
      [0, 1, 2].forEach(l => { const k = p.slice(0, l + 1).join('\u0001'); if (l < 2) node(p.slice(0, l + 1), l).omzet += v; else if (nodes[k]) nodes[k].omzet += v; }); });
    const fin = list => { list.forEach(x => { x.kontribusi = tot > 0 ? x.omzet / tot : null; fin(x.anak); }); list.sort((a, b) => (a.nama === TANPA.toUpperCase()) - (b.nama === TANPA.toUpperCase()) || b.omzet - a.omzet || (b.kat.kosong + b.kat.kritis) - (a.kat.kosong + a.kat.kritis) || (a.nama < b.nama ? -1 : 1)); };
    fin(top);
    return { tree: top, total: tot };
  }

  /* ---- Tren Barkos: jumlah barkos ULI per minggu (riwayat server, urut unggah, maks 12) dan berapa minggu tiap PLU muncul.
     Target pemilik: paling banyak 5 barkos per minggu. Berulang = muncul >= 3 minggu (lebih dari 2 kali) dalam riwayat itu. */
  const BARKOS_TARGET = 5, BARKOS_ULANG = 3, BARKOS_MINGGU = 12;
  function barkosTren(data) {
    const map = buildMap(data), hist = (data.barkosHist || []).slice(-BARKOS_MINGGU), ulang = {};
    const minggu = hist.map(h => {
      const u = [];
      (h.plu || []).forEach(p => { p = String(p); if (!has(map.nonUli, p) && u.indexOf(p) < 0) u.push(p); });
      u.forEach(p => { ulang[p] = (ulang[p] || 0) + 1; });
      return { minggu: h.minggu, pada: h.pada, n: u.length, lebih: u.length > BARKOS_TARGET };
    });
    return { minggu, ulang, target: BARKOS_TARGET, batasUlang: BARKOS_ULANG };
  }

  window.MHPoCalc = { daftarBaris, itPeta, itHitung, itCocok, WC_BATAS, KAT_STOK, stokAktif, stokRingkas, barkosTren, uli, umurPo, jenisPo, rekapJenis, lossSku, addDays, dateFlags, buildMap, resolveLine, priceCheck, allocate, barkosMatch, ringkas, hampirExpired, rekap, bedaHarga };
})();
