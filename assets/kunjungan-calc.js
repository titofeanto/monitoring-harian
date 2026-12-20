/* Hitungan Kunjungan Toko. Murni, tanpa DOM: dipakai assets/app.js (halaman Kunjungan) dan tests/kunjungan-calc.test.mjs.
   Aturan (disepakati pemilik 11 Des 2026):
   - Belanja dihitung per minggu ISO, sama dengan Weekly FOP: satu minggu terhitung bila nilai bersih minggu itu > 0. Target 3 minggu sebulan.
   - "Belum belanja minggu ini" = minggu ISO tanggal data terakhir belum ada belanja dari salesman ini.
   - Assortment toko = jumlah SKU berbeda dengan qty bersih > 0 di bulan itu. Bulan ini dari extract, bulan lalu dari trend per outlet.
   - Daftar SKU KPI per jenis: baris yang channel-nya sama dengan sub-type toko dipakai; kalau tidak ada baris sub-type
     untuk jenis itu, baris yang channel-nya sama dengan type toko berlaku untuk semua sub-type.
   - Dua salesman yang berbagi toko (CONFIG dsr_berbagi_toko, mis. "21-22"): toko salah satunya juga milik yang lain,
     hari kunjungannya digeser 3 hari (Senin dengan Kamis). */
(function () {
  const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  // Flag: NPD dan NPD Thematic = daftar insentif Jasper (SKU_NPD); COTC, Market Maker, Banded = Perfect Store (SKU_KPI); SKU Fokus = SKU_KPI atau SKU_FOKUS.
  const JENIS = [['COTC', 'COTC'], ['NPD', 'NPD'], ['THEMATIC', 'NPD Thematic'], ['MM', 'Market Maker'], ['BANDED', 'Banded'], ['FOKUS', 'SKU Fokus']];
  const JENIS_LBL = Object.fromEntries(JENIS);
  const up = v => String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase();

  /** Jenis dari teks bebas file SKU_KPI: "Market Maker", "MM", "sku fokus", "Banded", "NPD Thematic" ...; tidak dikenal = ''.
      NPD di Perfect Store dinamai Market Maker (keputusan pemilik 2026-12-14), jadi "NPD" dibaca MM. Flag NPD (insentif Jasper) hanya datang dari SKU_NPD. */
  function jenisOf(v) {
    const t = up(v).replace(/^SKU\s+/, '');
    if (t === 'COTC') return 'COTC';
    if (t === 'MM' || t === 'NPD' || t === 'MARKET MAKER' || t === 'MARKET MAKING') return 'MM';
    if (t === 'BANDED' || t === 'BANDED PACK') return 'BANDED';
    if (t === 'FOKUS' || t === 'FOCUS') return 'FOKUS';
    if (t === 'THEMATIC' || t === 'NPD THEMATIC' || t === 'BIG BETS' || t === 'BIG BET') return 'THEMATIC';
    return '';
  }

  /** Minggu ISO dari 'YYYY-MM-DD'. */
  function isoWeek(iso) {
    const [y, m, d] = iso.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d)), dow = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dow);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 864e5 + 1) / 7);
  }
  /** Minggu ISO yang menyentuh bulan 'YYYY-MM', berurutan, dengan jumlah hari kerja (bukan Minggu) di dalam bulan. */
  function weeksOfMonth(ym) {
    const y = +ym.slice(0, 4), m = +ym.slice(5, 7), last = new Date(Date.UTC(y, m, 0)).getUTCDate(), res = [], idx = {};
    for (let d = 1; d <= last; d++) {
      const iso = ym + '-' + String(d).padStart(2, '0'), w = isoWeek(iso);
      if (!(w in idx)) { idx[w] = res.length; res.push({ w, from: iso, to: iso, kerja: 0 }); }
      const e = res[idx[w]]; e.to = iso; if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() !== 0) e.kerja++;
    }
    return res;
  }
  /** Bulan-bulan sebelum ym di kuartal yang sama, urut naik. */
  function kuartalSebelum(ym) { const res = []; for (let i = (+ym.slice(5, 7) - 1) % 3; i > 0; i--) res.push(geserBulan(ym, -i)); return res; }
  /** 'YYYY-MM' digeser n bulan. */
  function geserBulan(ym, n) { const i = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + n; return Math.floor(i / 12) + '-' + String(i % 12 + 1).padStart(2, '0'); }
  /** Hari kunjungan digeser n hari kerja (Senin-Sabtu). Bukan nama hari = apa adanya. */
  function geserHari(h, n) { const i = HARI.indexOf(String(h || '').trim()); return i < 0 ? h : HARI[(i + n + 6 * 4) % 6]; }

  /** Nama hari (Senin..Minggu) pada waktu Papua (WIT, UTC+9) untuk waktu ms. Dipakai untuk "Rute hari ini". */
  function hariWit(ms) { return ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][new Date(ms + 9 * 36e5).getUTCDay()]; }
  /** Toko yang PJP-nya jatuh pada hari itu, yang paling berisiko dulu (urutan perluDihubungi), lalu nama. */
  function ruteHari(list, hari) {
    const rank = new Map(perluDihubungi(list).map((x, i) => [x, i]));
    return list.filter(x => String(x.pjp || '').trim() === hari)
      .sort((a, b) => (rank.has(a) ? rank.get(a) : 1e6) - (rank.has(b) ? rank.get(b) : 1e6) || String(a.nama).localeCompare(String(b.nama)));
  }

  /** "21-22", "21:22, 31-32" -> [['21','22'], ...]. */
  function pasanganOf(v) {
    return String(v || '').split(/[,;]/).map(s => s.split(/[-:/]/).map(x => { const n = parseInt(x, 10); return isFinite(n) ? String(n) : ''; }))
      .filter(p => p.length === 2 && p[0] && p[1] && p[0] !== p[1]);
  }

  /**
   * Tambah toko bersama. pjp = { kodeToko: [{sm, pjp, ...}] }, pasangan = [['21','22']], namaOf = kode -> nama salesman.
   * Toko milik A tanpa B mendapat B dengan hari +3, dan sebaliknya. Mengubah pjp di tempat; balikan jumlah yang ditambah.
   */
  function terapkanPasangan(pjp, pasangan, namaOf) {
    let n = 0;
    pasangan.forEach(([a, b]) => {
      const na = up(namaOf(a)), nb = up(namaOf(b)); if (!na || !nb) return;
      Object.keys(pjp).forEach(k => {
        const own = pjp[k], ra = own.find(x => up(x.sm) === na), rb = own.find(x => up(x.sm) === nb);
        if (ra && !rb) { ra.bersama = true; own.push(Object.assign({}, ra, { sm: namaOf(b), pjp: geserHari(ra.pjp, 3) })); n++; }
        else if (rb && !ra) { rb.bersama = true; own.push(Object.assign({}, rb, { sm: namaOf(a), pjp: geserHari(rb.pjp, 3) })); n++; }
        else if (ra && rb) { ra.bersama = true; rb.bersama = true; }
      });
    });
    return n;
  }

  /**
   * Daftar SKU KPI yang berlaku untuk satu toko. rows = [{jenis, ch, bp, nama, sd}] (sd = 'YYYY-MM-DD' atau '').
   * Baris dengan sd lebih awal dari tanggal dilewati. Hasil { JENIS: [{bp, nama}] }.
   */
  function daftarUntuk(rows, toko, tanggal) {
    const t = up(toko.ch), s = up(toko.sub), out = {};
    JENIS.forEach(([j]) => {
      const aktif = rows.filter(r => r.jenis === j && (!r.sd || !tanggal || r.sd >= tanggal));
      const sub = s ? aktif.filter(r => up(r.ch) === s) : [];
      const pakai = sub.length ? sub : aktif.filter(r => up(r.ch) === t);
      const seen = {};
      out[j] = pakai.filter(r => !seen[r.bp] && (seen[r.bp] = true)).map(r => ({ bp: r.bp, nama: r.nama || r.bp }));
    });
    return out;
  }

  /**
   * Hitung per toko untuk satu salesman.
   * o.toko   = [{kode, nama, pjp, ch, sub, bersama}]  toko kewajiban salesman ini
   * o.tx     = [{o, iso, sku, bp, g, q}]               baris extract salesman ini (bulan data)
   * o.kpi    = [{jenis, ch, bp, nama, sd}]
   * o.trend  = { kodeToko: { 'YYYY-MM': ['sku', ...] } }  bulan-bulan tertutup
   * o.skuOk  = sku -> bool (kategori milik salesman ini; dipakai untuk trend toko bersama)
   * o.bpOk   = bp -> bool
   * o.tanggal = 'YYYY-MM-DD' tanggal data terakhir; o.target = minggu belanja per bulan (bawaan 3)
   * o.jasper = toko -> { bp: {rp, moq, jenis} } daftar NPD insentif Jasper untuk tipe toko itu (kosong bila tidak ada daftar bulan ini)
   * o.fokusRate = rupiah insentif per SKU Fokus yang SOQ-nya tercapai di satu toko (0 = tidak ditampilkan)
   * o.trendBp = kode SKU di trend -> [LEVEL-9]; Banded (KPI kuartalan) mendapat item.lalu = bulan sebelumnya di kuartal yang sama saat basepack itu dibeli
   * o.soq = (kodeToko, bp) -> SOQ norms dalam pcs (0 = tidak ada, dipakai aturan lama qty > 0)
   */
  function hitung(o) {
    const tanggal = o.tanggal, ym = tanggal.slice(0, 7), target = o.target || 3;
    const weeks = weeksOfMonth(ym), wNow = isoWeek(tanggal), pos = weeks.findIndex(x => x.w === wNow);
    const skuOk = o.skuOk || (() => true), bpOk = o.bpOk || (() => true);
    const per = {};
    (o.tx || []).forEach(x => {
      if (!x.o || !x.iso || x.iso.slice(0, 7) !== ym) return;
      const p = per[x.o] = per[x.o] || { wk: {}, sku: {}, bp: {}, hari: {}, last: '' };
      const w = isoWeek(x.iso); p.wk[w] = (p.wk[w] || 0) + (+x.g || 0);
      if (x.sku) p.sku[x.sku] = (p.sku[x.sku] || 0) + (+x.q || 0);
      if (x.bp) { p.bp[x.bp] = (p.bp[x.bp] || 0) + (+x.q || 0); const h = p.hari[x.bp] = p.hari[x.bp] || {}; h[x.iso] = (h[x.iso] || 0) + (+x.q || 0); }
      if ((+x.g || 0) > 0 && x.iso > p.last) p.last = x.iso;
    });
    const bln3 = [geserBulan(ym, -1), geserBulan(ym, -2), geserBulan(ym, -3)], ly = geserBulan(ym, -12), blnQ = kuartalSebelum(ym), trendBp = o.trendBp || (() => []);
    const hitTrend = (kode, b) => { const l = ((o.trend || {})[kode] || {})[b]; return l ? l.filter(skuOk).length : null; };
    return (o.toko || []).map(t => {
      const p = per[t.kode] || { wk: {}, sku: {}, bp: {}, hari: {}, last: '' };
      const beli = weeks.filter(x => p.wk[x.w] > 0).map(x => x.w);
      let sisa = 0; for (let i = Math.max(pos, 0); i < weeks.length; i++) if (weeks[i].kerja && !(weeks[i].w in p.wk && p.wk[weeks[i].w] > 0)) sisa++;
      const n = beli.length, kurang = Math.max(0, target - n);
      const status = n >= target ? 'aman' : sisa < kurang ? 'gagal' : sisa === kurang ? 'kritis' : 'kejar';
      const asNow = Object.keys(p.sku).filter(k => p.sku[k] > 0).length;
      const h3 = bln3.map(b => hitTrend(t.kode, b)).filter(v => v !== null);
      const avg3 = h3.length ? h3.reduce((s, v) => s + v, 0) / h3.length : null, asLy = hitTrend(t.kode, ly);
      const daftar = daftarUntuk(o.kpi || [], t, tanggal), kpi = {}, jasper = o.jasper ? o.jasper(t) || {} : {};
      const lalu = {};
      blnQ.forEach(b => (((o.trend || {})[t.kode] || {})[b] || []).forEach(s => trendBp(s).forEach(bp => { const l = lalu[bp] = lalu[bp] || []; if (l.indexOf(b) < 0) l.push(b); })));
      JENIS.forEach(([j]) => {
        const l = daftar[j].filter(x => bpOk(x.bp)).map(x => {
          const y = o.buOf ? Object.assign({}, x, { bu: o.buOf(x.bp) || '', cat: o.catOf ? o.catOf(x.bp) || '' : '' }) : Object.assign({}, x), jp = jasper[x.bp], qty = Math.max(0, p.bp[x.bp] || 0);
          y.qty = qty;
          if (j === 'BANDED' && lalu[x.bp]) y.lalu = lalu[x.bp];
          if (jp) { y.jp = { rp: jp.rp, moq: jp.moq, jenis: jp.jenis }; y.jp.best = Math.max(0, ...Object.values(p.hari[x.bp] || {})); y.jp.got = y.jp.best >= jp.moq; }
          if (j === 'FOKUS') {
            const soq = o.soq ? o.soq(t.kode, x.bp) || 0 : 0;
            // Fokus dapat insentif bila qty bulan ini >= SOQ norms; tanpa SOQ dipakai aturan lama (qty > 0)
            if (o.fokusRate > 0) { y.rp = o.fokusRate; y.soq = soq; y.sisa = soq > 0 ? Math.max(0, soq - qty) : null; y.got = soq > 0 ? qty >= soq : qty > 0; }
          }
          return y;
        });
        // Banded dihitung per kuartal: yang sudah dibeli di bulan sebelumnya (x.lalu) tidak dikejar lagi.
        const sudah = x => (p.bp[x.bp] || 0) > 0 || !!x.lalu;
        kpi[j] = { total: l.length, ada: l.filter(sudah), kurang: l.filter(x => !sudah(x)) };
      });
      // Insentif yang sudah didapat di toko ini bulan ini (dari data sistem): Fokus yang SOQ-nya tercapai, Jasper yang MOQ-nya tercapai (satu kali per basepack)
      const ins = { fokusN: 0, fokusRp: 0, jasperN: 0, jasperRp: 0, total: 0 }, jpSudah = {};
      JENIS.forEach(([j]) => kpi[j].ada.concat(kpi[j].kurang).forEach(i => {
        if (j === 'FOKUS' && i.got && i.rp > 0) { ins.fokusN++; ins.fokusRp += i.rp; }
        if (i.jp && i.jp.got && !jpSudah[i.bp]) { jpSudah[i.bp] = 1; ins.jasperN++; ins.jasperRp += i.jp.rp; }
      }));
      ins.total = ins.fokusRp + ins.jasperRp;
      return {
        ins, kode: t.kode, nama: t.nama || t.kode, pjp: t.pjp || '', ch: t.ch || '', sub: t.sub || '', bersama: !!t.bersama,
        minggu: n, target, mingguIni: beli.indexOf(wNow) >= 0, sisa, status, terakhir: p.last,
        asrt: { now: asNow, avg3, n3: h3.length, ly: asLy, naik3: avg3 === null ? null : asNow > avg3, naikLy: asLy === null ? null : asNow > asLy },
        kpi,
      };
    });
  }

  /**
   * KPI Great Sales per salesman dari hasil hitung() atas toko kewajibannya (Outlet Master + extract), tanpa data HO:
   * - FOP: toko yang order di minimal cfg.fop minggu berbeda bulan ini / semua toko.
   * - Banded: toko yang punya daftar SKU Banded dan sudah membeli sedikitnya ambang (SPM 0,8; Minis 0,7) dari daftar itu / toko berdaftar.
   * - Assortment: SKU berbeda bulan ini lawan target = rata-rata 3 bulan terakhir x (1 + growth), hanya toko yang punya pembanding.
   * Perfect Store butuh status dari HO, tidak dihitung di sini.
   */
  function gsRingkas(list, cfg) {
    const c = Object.assign({ fop: 3, bandedSpm: 0.8, bandedMinis: 0.7, growth: 0.15 }, cfg || {}), L = list || [];
    const spm = x => /SPM|SUPERMARKET/i.test((x.sub || '') + ' ' + (x.ch || ''));
    const fop = { n: L.length, weekly: L.filter(x => x.minggu >= c.fop).length };
    const bs = L.filter(x => x.kpi && x.kpi.BANDED && x.kpi.BANDED.total > 0);
    const banded = { n: bs.length, sku: bs.reduce((a, x) => a + x.kpi.BANDED.total, 0), skuAda: bs.reduce((a, x) => a + x.kpi.BANDED.ada.length, 0), hit: bs.filter(x => Math.round(x.kpi.BANDED.ada.length / x.kpi.BANDED.total * 1000) / 1000 >= (spm(x) ? c.bandedSpm : c.bandedMinis)).length };
    const at = L.filter(x => x.asrt && x.asrt.avg3 !== null && x.asrt.avg3 > 0);
    const target = at.reduce((s, x) => s + x.asrt.avg3 * (1 + c.growth), 0), aktual = at.reduce((s, x) => s + x.asrt.now, 0);
    const asrt = { tokoTarget: at.length, tokoNaik: at.filter(x => x.asrt.now >= x.asrt.avg3 * (1 + c.growth)).length, aktual: aktual, target: target, tanpaPembanding: L.length - at.length };
    return {
      fop: Object.assign(fop, { pct: fop.n ? fop.weekly / fop.n : null }),
      banded: Object.assign(banded, { pct: banded.n ? banded.hit / banded.n : null, skuPct: banded.sku ? banded.skuAda / banded.sku : null }),
      asrt: Object.assign(asrt, { pct: target > 0 ? aktual / target : null }),
    };
  }

  /**
   * Stok DT dan intransit per basepack (LEVEL-9) untuk halaman Kunjungan Toko. Murni.
   * stokDt = { tanggal, stok: [[sku, karton, lusin, pcs, isi]], intransit: { shipments: [[no, status, tgl, eta, rencana, ctn, masuk]], rows: [[no, material, ctn]] } | null } atau null.
   * base2skus = { bp: [kode SKU] }, sku2par = { kode SKU: Parent SKU Description } (opsional). Satu lusin = 12 pcs. Hasil { bp: { ada, pcs, skus: [{sku, ctn, pcs, par}], itCtn, itEta, itShip: [{no, eta, ctn}] } }.
   * rinci = semua kode SKU basepack itu dengan stoknya (boleh 0) dan intransit per nomor shipment, untuk Matriks SKU KPI. Basepack tanpa baris stok = ada false, pcs 0. Shipment yang sudah masuk (masuk = true) tidak dihitung. Tanpa laporan stok balikan null.
   */
  function stokBp(stokDt, base2skus, sku2par) {
    if (!stokDt || !Array.isArray(stokDt.stok) || !stokDt.tanggal) return null;
    const pcsOf = r => (+r[1] || 0) * (+r[4] || 1) + (+r[2] || 0) * 12 + (+r[3] || 0), isi = {}, st = {};
    stokDt.stok.forEach(r => { const k = String(r[0]); st[k] = (st[k] || 0) + pcsOf(r); isi[k] = +r[4] || 1; });
    const it = stokDt.intransit, eta = {};
    ((it && it.shipments) || []).forEach(s => { if (!s[6]) eta[String(s[0])] = s[3] || ''; });
    const itSku = {};
    ((it && it.rows) || []).forEach(r => {
      const no = String(r[0]), k = String(r[1]), q = +r[2] || 0; if (!(no in eta) || !(q > 0)) return;
      const l = itSku[k] = itSku[k] || {}; l[no] = (l[no] || 0) + q;
    });
    const out = {};
    Object.keys(base2skus || {}).forEach(bp => {
      const skus = [], rinci = [], ship = {}; let pcs = 0, itCtn = 0;
      base2skus[bp].forEach(k => {
        const n = st[k] || 0; if (n > 0) { skus.push({ sku: k, ctn: n / (isi[k] || 1), pcs: n, par: (sku2par && sku2par[k]) || '' }); pcs += n; }
        rinci.push({ sku: k, ctn: n > 0 ? n / (isi[k] || 1) : 0, it: itSku[k] || {} });
        Object.keys(itSku[k] || {}).forEach(no => { ship[no] = (ship[no] || 0) + itSku[k][no]; itCtn += itSku[k][no]; });
      });
      const itShip = Object.keys(ship).map(no => ({ no, eta: eta[no], ctn: ship[no] })).sort((a, b) => (a.eta || '9').localeCompare(b.eta || '9') || a.no.localeCompare(b.no));
      out[bp] = { ada: pcs > 0, pcs, skus: skus.sort((a, b) => b.pcs - a.pcs || a.sku.localeCompare(b.sku)), itCtn, itEta: itShip.length ? itShip[0].eta : '', itShip, rinci };
    });
    return out;
  }

  /**
   * Barcode, stok DT, dan intransit satu basepack sebagai teks. Murni. barcode = [{sku, bc}]; stok = satu entri stokBp atau undefined.
   * Barcode SKU yang stoknya ada atau sedang dikirim didahulukan; kalau tidak ada, semua barcode basepack. Paling banyak 3 ditampilkan.
   */
  function infoSku(barcode, stok, adaStok) {
    const jalan = {};
    ((stok && stok.rinci) || []).forEach(r => { if (r.ctn > 0 || Object.keys(r.it || {}).length) jalan[r.sku] = true; });
    const semua = barcode || [], pakai = semua.filter(x => jalan[x.sku]), uniq = Array.from(new Set((pakai.length ? pakai : semua).map(x => x.bc)));
    const n = v => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
    const bc = uniq.length ? uniq.slice(0, 3).join(', ') + (uniq.length > 3 ? ' (+' + (uniq.length - 3) + ' lain)' : '') : '';
    if (!adaStok) return { bc, stok: '', it: '', eta: '' };
    const ctn = ((stok && stok.skus) || []).reduce((a, z) => a + z.ctn, 0);
    return { bc, stok: stok && stok.ada ? n(ctn) + ' karton' : 'kosong', it: stok && stok.itCtn > 0 ? n(stok.itCtn) + ' karton' : 'tidak ada', eta: stok && stok.itCtn > 0 ? stok.itEta : '' };
  }

  const URUT = { gagal: 0, kritis: 1, kejar: 2, aman: 3 };
  /** Toko yang perlu dihubungi minggu ini: belum belanja minggu ini, paling berisiko gagal target dulu, lalu yang paling lama tidak belanja. */
  function perluDihubungi(list) {
    return list.filter(x => !x.mingguIni).sort((a, b) => URUT[a.status] - URUT[b.status] || (a.terakhir || '').localeCompare(b.terakhir || '') || a.nama.localeCompare(b.nama));
  }
  function ringkas(list) {
    const r = { toko: list.length, mingguIni: 0, aman: 0, kritis: 0, gagal: 0, kejar: 0, belumBulanIni: 0 };
    list.forEach(x => { if (x.mingguIni) r.mingguIni++; r[x.status]++; if (!x.minggu) r.belumBulanIni++; });
    return r;
  }

  window.MHKunjCalc = { kuartalSebelum, gsRingkas, HARI, JENIS, JENIS_LBL, jenisOf, isoWeek, weeksOfMonth, geserBulan, geserHari, pasanganOf, terapkanPasangan, daftarUntuk, hitung, perluDihubungi, ringkas, hariWit, ruteHari, stokBp, infoSku };
})();
