/* Jasper Saya (tab di Monitoring Harian): menjawab "apa gunanya untuk saya" bagi salesman.
   Atas: insentif sekarang dan langkah terdekat. Tengah: komponen Jasper. Bawah: KPI Great Sales (non Jasper) dan komponen Jasper yang dibantunya.
   Sumber: model Monitoring Harian (app.js), ?view=rank (5 KPI per salesman), ?view=hadir (kehadiran). Dua yang terakhir dimuat saat tab dibuka dan
   memakai salinan yang sama dengan halaman Ranking dan Kehadiran. Data yang belum ada ditulis belum ada, tidak ditaksir. */
(function () {
  const U = window.MHUtil, esc = U.esc, nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const BATAS = '09:00';
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=\d)/, '');   // 022 = 22
  const p0 = v => v == null || !isFinite(v) ? '–' : nf.format(Math.round(v * 100)) + '%';

  const BL = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tglData = m => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(m.lastUploadDate || m.tanggalData || ''); return x ? (+x[3]) + ' ' + BL[+x[2]] : 'terakhir'; };
  /** Kehadiran satu salesman pada satu bulan: aturan sama dengan halaman Kehadiran. null bila salesman tidak ada di data. */
  function hadirOf(data, dt, d, periode, dtNama) {
    if (!data || !Array.isArray(data.rows)) return null;
    const D = data.dts || [], ada = D.find(z => z.kode === dt) || D.find(z => dtNama && norm(z.nama) === norm(dtNama)) || (D.length === 1 ? D[0] : null);
    if (ada) dt = ada.kode;
    const rows = data.rows.filter(r => r[0] === dt && String(r[2]).slice(0, 7) === periode);
    if (!rows.length) return null;
    const ids = new Set((data.sales || []).filter(s => s[0] === dt && (norm(s[1]) === norm(d.kode) || (norm(s[2]) && norm(s[2]) === norm(d.nama)))).map(s => s[1]));
    if (rows.some(r => norm(r[1]) === norm(d.kode))) ids.add(rows.find(r => norm(r[1]) === norm(d.kode))[1]);
    if (!ids.size) return null;
    const hari = new Set(rows.map(r => r[2])), punya = new Set([...ids].map(norm));
    let tot = 0, ok = 0;
    hari.forEach(iso => {
      if (new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).getDay() === 0) return;
      tot++;
      const r = rows.find(x => x[2] === iso && punya.has(norm(x[1])));
      if (r && r[3] <= BATAS && r[4]) ok++;
    });
    return { ok, tot, pct: tot ? ok / tot : null };
  }
  const rankOf = (data, kode, periode) => {
    const t = data && data.total; if (!t) return null;
    if (periode && data.bulan && data.bulan !== periode) return null;
    return (t.rows || []).concat(t.belumCukup || []).find(r => String(r.kode) === String(kode)) || null;
  };

  /** Pemilih toko yang dihitung untuk Banded dan Weekly FOP (Supervisor, DT, Pusat). Salesman tidak melihatnya: server memakai semua outlet. */
  const tokoBar = () => '<div class="st-seg rkx-tk" role="group" aria-label="Toko yang dihitung">' + ['pilihan', 'semua'].map(v => '<button type="button" data-toko="' + v + '" aria-pressed="' + (window.MHToko.get() === v) + '">' + window.MHToko.label(v) + '</button>').join('') + '</div>';
  const ikatToko = (el, ulang) => el.querySelectorAll('[data-toko]').forEach(b => { b.onclick = () => { if (window.MHToko.get() === b.dataset.toko) return; window.MHToko.set(b.dataset.toko); ST.at.rank = 0; ST.rank = ''; ulang(); }; });

  /** Semua angka halaman, murni. x = { M, model, d, rank, hadir } */
  function hitung(x) {
    const { M, model, d } = x, c = M.calc(d, model.rules, M.zeroSim());
    const bagian = model.rules.comps.filter(k => !k.dsr.length || k.dsr.includes(d.kode));
    const maks = bagian.reduce((n, k) => n + Math.max(k.jasper.juara || 0, k.jasper.achieve || 0, k.jasper.bawah || 0), 0) + (model.rules.addInc.reward || 0) + c.sku;
    const pakai = new Set(), langkah = M.stepsOf(d, model.rules, model.hkLeft).filter(s => !pakai.has(s.comp) && pakai.add(s.comp)).slice(0, 3);
    const q = d.sku.iq, sisaSs = Math.max(0, d.ss.target - d.ss.aktual), tx = d.toko.filter(o => o.omset > 0), belum = Math.max(0, d.eco.pjp - d.eco.tx);
    const rata = tx.length ? tx.reduce((n, o) => n + o.omset, 0) / tx.length : 0;
    return { c, maks, langkah, q, sisaSs, belum, rata, hadir: hadirOf(x.hadir, model.dt.kode, d, model.periode, model.dt.nama), k: (rankOf(x.rank, d.kode, model.periode) || {}).kpi || null };
  }

  /* pita: bar netral (insentif lawan batas atas, bukan KPI). pitaKpi: bar KPI dengan warna dan garis menurut timegone (aturan semua bar). */
  const pita = p => '<div class="tg-bar js-bar" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, (isFinite(p) ? p : 0) * 100)).toFixed(1) + '%"></i>' + '</div>';
  const pitaKpi = (p, t) => U.tgBar(p, 'js-bar', t);
  const MUAT = 'Memuat…', NIHIL = 'Data belum ada';
  function baris(o) {
    return '<li><div class="js-r' + (o.mati ? ' off' : '') + '"><span class="js-n"><b>' + o.n + '</b>' + (o.m ? '<small>' + o.m + '</small>' : '') + '</span><span class="js-p' + (o.p != null && isFinite(o.p) ? ' t-' + U.toneTF(o.p, o.t === undefined ? U.tf() : o.t) : (o.neg ? ' neg' : '')) + '">' + o.v + '</span>' +
      (o.p != null && isFinite(o.p) ? pitaKpi(o.p, o.t) : '') + (o.a ? '<span class="js-a">' + o.a + '</span>' : '') + (o.ke ? '<button type="button" class="js-l" data-ke="' + o.ke + '">' + o.hl + '</button>' : o.h ? '<a class="js-l" href="' + o.h + '">' + o.hl + '</a>' : '') + '</div></li>';
  }

  function html(x, st) {
    const { M, model, d } = x, v = hitung(x), rf = M.rpFull, rp = M.rp;
    const tunggu = k => st[k] === 'muat' ? MUAT : NIHIL;
    /* ---- kepala ---- */
    const kalimat = s => s.id === 'eco' ? s.text + ' lagi bertransaksi' : s.id === 'asrt' ? s.text + ' lagi' : 'SS ' + s.text + ' lagi';
    let h = '<section class="card st-top js-top"><p class="st-big col"><b>' + rf(v.c.total) + '</b><span>insentif ' + esc(d.nama) + ' sampai data ' + tglData(model) + '<small>Bisa sampai ' + rf(v.maks) + ' kalau semua JUARA. Sisa ' + nf.format(model.hkLeft) + ' hari kerja.</small></span></p>' + pita(v.maks ? v.c.total / v.maks : 0) + '</section>';
    h += '<div class="js-k"><section class="card st-top"><div class="st-h"><h2>Kerjakan dulu</h2><p>Urut dari yang paling ringan</p></div>' + (v.langkah.length ? '<ol class="js-do">' + v.langkah.map(s =>
      '<li><span class="js-n"><b>' + esc(kalimat(s)) + '</b><small>' + esc(s.comp) + ' naik ke ' + s.name + (s.perDay ? ', sekitar ' + rp(s.perDay) + ' per hari' : s.id === 'asrt' && model.hkLeft ? ', sekitar ' + nf.format(Math.ceil(s.need / model.hkLeft)) + ' lines per hari' : '') + '</small></span><span class="js-g">+' + rf(s.gain) + '</span></li>').join('') + '</ol><button type="button" class="btn plain js-go" data-ke="sim">Coba di Simulator</button>' : '<p class="kt-empty">Semua tier sudah tercapai</p>') + '</section>';
    if (v.belum > 0) h += '<section class="card st-top"><p class="st-big"><b>' + nf.format(v.belum) + '</b><span>toko PJP belum transaksi<small>' + (v.rata > 0 ? 'Rata-rata toko Anda yang sudah order ' + rp(v.rata) + ' bulan ini' : '') + '</small></span></p><button type="button" class="btn plain js-go" data-ke="fruit">Lihat toko</button></section>';
    /* ---- Jasper ---- */
    const ssA = v.c.ach.ss, pl = v.q.pastiLaku, pu = v.q.pastiUntung, pupl = pl.tot + pu.tot, pa = pl.ach + pu.ach, fk = v.q.fokus, kw = d.kuartal, rkw = window.MonitoringHarian && window.MonitoringHarian.kuartalRingkas ? window.MonitoringHarian.kuartalRingkas(kw, model.rules, model.hkLeft, d.kode) : null, kA = kw.lengkap && kw.totalTarget ? kw.totalAktual / kw.totalTarget : null;
    h += '<section class="card st-top"><div class="st-h"><h2>Jasper</h2><p>Yang langsung menjadi insentif</p></div><ul class="js-list">' +
      baris({ n: 'Kehadiran', m: v.hadir ? v.hadir.ok + ' dari ' + v.hadir.tot + ' hari, kunjungan pertama jam 09.00 atau lebih awal' : st.hadir === 'muat' ? '' : 'Kode salesman belum ada di data kehadiran', v: v.hadir ? p0(v.hadir.pct) : tunggu('hadir'), p: v.hadir ? v.hadir.pct : null, mati: !v.hadir, a: 'Syarat dasar, dijaga tiap hari', h: 'kehadiran.html', hl: 'Buka Kehadiran' }) +
      baris({ n: 'SSV', m: rp(d.ss.aktual) + ' dari ' + rp(d.ss.target) + (v.sisaSs > 0 ? ', kurang ' + rp(v.sisaSs) : ''), v: p0(ssA), p: ssA, neg: ssA < 0.8, a: v.sisaSs > 0 && model.hkLeft ? rp(v.sisaSs / model.hkLeft) + ' per hari untuk 100%' : 'Dibantu Weekly FOP, Banded, dan BU Partnership' }) +
      baris({ n: 'Pasti Untung Pasti Laku', m: 'Pasti Laku ' + pl.ach + ' dari ' + pl.tot + ', Pasti Untung ' + pu.ach + ' dari ' + pu.tot, v: pupl ? p0(pa / pupl) : NIHIL, p: pupl ? pa / pupl : null, mati: !pupl, a: pupl ? 'Dibantu Assortment' : '' }) +
      baris({ n: 'SKU Fokus', m: fk.tot ? fk.ach + ' dari ' + fk.tot + ' SKU tercapai' : 'Daftar SKU Fokus belum cocok dengan toko Anda', v: fk.tot ? p0(fk.ach / fk.tot) : NIHIL, p: fk.tot ? fk.ach / fk.tot : null, mati: !fk.tot, a: fk.tot ? 'Dibantu Assortment' : '' }) +
      baris({ n: 'Penyetaraan kuartal', m: kA != null ? rp(kw.totalAktual) + ' dari ' + rp(kw.totalTarget) + ', 3 bulan' : 'Menunggu hasil bulan sebelumnya disimpan', v: kA != null ? p0(kA) : NIHIL, p: kA, mati: kA == null, a: rkw && rkw.perlu != null ? (rkw.lolos ? 'Sudah di atas 95%' : 'Kurang ' + rp(rkw.perlu) + ' ke 95%') + (rkw.insentif != null ? '. Insentif penyetaraan ' + rp(rkw.insentif) + (!rkw.lolos && rkw.potensi ? ' (' + rp(rkw.potensi) + ' bila lolos 95%)' : '') : '') + '. Hanya batas bawah, hygiene harus lolos tiap bulan' : 'Hanya batas bawah, syarat 95% dan hygiene lolos tiap bulan' }) + '</ul></section>';
    h += '</div>';
    /* ---- Non Jasper ---- */
    const k = v.k, g = (id, f) => { const z = k && k[id]; return z && !z.tanpaData && isFinite(z.pct) && z.pct != null ? f(z) : null; };
    /* FOP, Banded, Assortment dihitung dari extract harian + Outlet Master + daftar SKU + trend per toko (sesuai kewajiban salesman ini).
       Perfect Store butuh status dari HO, jadi tetap dari data upload Perfect Store. */
    const gs = window.MHKunjCalc && d.kunj && d.kunj.length ? window.MHKunjCalc.gsRingkas(d.kunj, model.gsCfg) : null, need = (model.gsCfg && model.gsCfg.fop) || 3;
    const KOSONG = { fop: 'Belum ada toko atas nama salesman ini di Outlet Master', banded: 'Daftar SKU Banded belum diupload di tool upload', asrt: 'Menunggu trend penjualan per toko (3 bulan terakhir)', ps: 'Menunggu status Perfect Store dari HO (upload di tool, kotak Perfect Store)' };
    const NJ = [
      ['ps', 'Perfect Store', () => { const z = g('ps', y => y); return z ? { pct: z.pct, m: z.full + ' Full, ' + z.lite + ' Lite dari ' + z.n + ' toko. AVA: Availability, Visibility, Activity' } : null; }],
      ['banded', 'Banded', () => { const z = gs && gs.banded; return z && z.n ? { pct: z.skuPct != null ? z.skuPct : z.pct, m: 'SKU Banded terbeli ' + nf.format(z.skuAda) + ' dari ' + nf.format(z.sku) + ' SKU x toko, kuartal ini. ' + z.hit + ' dari ' + z.n + ' toko tercapai penuh' } : g('banded', y => ({ pct: y.pct, m: y.hit + ' dari ' + y.n + ' toko tercapai' })); }],
      ['fop', 'Weekly FOP', () => { const z = gs && gs.fop; return z && z.n ? { pct: z.pct, m: z.weekly + ' dari ' + z.n + ' toko order minimal ' + need + ' minggu bulan ini' + (z.n > z.weekly ? ', ' + (z.n - z.weekly) + ' belum' : '') } : g('fop', y => ({ pct: y.pct, m: y.weekly + ' dari ' + y.n + ' toko order tiap minggu' })); }],
      ['asrt', 'Assortment', () => { const z = gs && gs.asrt; return z && z.tokoTarget ? { pct: z.pct, m: nf.format(z.aktual) + ' SKU berbeda dari target ' + nf.format(Math.round(z.target)) + ' (rata-rata 3 bulan + 15%), ' + z.tokoNaik + ' dari ' + z.tokoTarget + ' toko sudah naik' } : g('asrt', y => ({ pct: y.pct, m: nf.format(y.lines) + ' lines, target ' + nf.format(y.target) })); }],
    ];
    h += '<section class="card st-top"><div class="st-h"><h2>Great Sales</h2><p>Bukan Jasper, tetapi membuat Jasper lebih mudah</p></div>' + (x.model.sales ? '' : tokoBar()) + '<ul class="js-list">' + NJ.map(n => {
      const z = n[2](), muat = st.rank === 'muat' && !gs;
      // Akun salesman hanya membuka Monitoring Harian (server menolak halaman Great Sales): rincian per toko ada di Kunjungan Toko, Perfect Store (status dari HO) tanpa tautan.
      const sales = !!x.model.sales, tautan = sales ? (n[0] === 'ps' ? {} : { ke: 'kunj', hl: 'Lihat per toko di Kunjungan Toko' }) : { h: 'great-sales.html#' + n[0], hl: 'Buka ' + n[1] };
      return baris(Object.assign({ n: n[1], m: z ? z.m : muat ? '' : KOSONG[n[0]], v: z ? p0(z.pct) : muat ? MUAT : '–', p: z ? z.pct : null, neg: z && z.pct < 0.7, mati: !z, a: U.jalur(n[0]) }, n[0] === 'banded' ? { t: U.tfKuartal(model.libur) } : {}, tautan));
    }).join('') +
      baris({ n: 'BU Partnership', m: 'Sewa pajangan (AOE) dan target OT', v: '–', mati: true, a: U.jalur('bup') + '. Dibantu <b>Perfect Store</b>. Data belum dimasukkan' }) +
      baris({ n: 'Aktivitas tematik', m: 'NPD Thematic ' + v.q.bigBets.ach + ' dari ' + v.q.bigBets.tot, v: v.q.bigBets.tot ? p0(v.q.bigBets.ach / v.q.bigBets.tot) : '–', p: v.q.bigBets.tot ? v.q.bigBets.ach / v.q.bigBets.tot : null, mati: !v.q.bigBets.tot, a: U.jalur('tema') }) + '</ul></section>';
    h += '<div class="js-act"><button type="button" class="btn main" data-jswa>Kirim ke WhatsApp</button><button type="button" class="btn plain" data-jscp>Salin teks</button></div>';
    return h;
  }

  function teks(x) {
    const { M, model, d } = x, v = hitung(x), rf = M.rpFull, L = ['*JASPER SAYA* ' + d.nama, 'Insentif sampai data ' + tglData(model) + ' ' + rf(v.c.total) + ', sisa ' + model.hkLeft + ' hari kerja', ''];
    if (v.langkah.length) { L.push('Kerjakan dulu:'); v.langkah.forEach((s, i) => L.push((i + 1) + '. ' + s.comp + ': ' + s.text + ' lagi ke ' + s.name + ' (+' + rf(s.gain) + ')')); L.push(''); }
    L.push('SSV ' + p0(v.c.ach.ss) + (v.hadir ? ', kehadiran ' + p0(v.hadir.pct) : ''));
    const gs = window.MHKunjCalc && d.kunj && d.kunj.length ? window.MHKunjCalc.gsRingkas(d.kunj, model.gsCfg) : null;
    [['fop', 'Weekly FOP', gs && gs.fop.n ? gs.fop.pct : null], ['banded', 'Banded', gs && gs.banded.n ? gs.banded.pct : null], ['asrt', 'Assortment', gs && gs.asrt.tokoTarget ? gs.asrt.pct : null], ['ps', 'Perfect Store', null]].forEach(n => {
      const z = v.k && v.k[n[0]], pct = n[2] != null ? n[2] : (z && !z.tanpaData ? z.pct : null);
      if (pct != null && isFinite(pct)) L.push(n[1] + ' ' + p0(pct) + ', membantu ' + U.JALUR[n[0]][1]);
    });
    return L.join('\n');
  }

  /* ---- muat Ranking dan Kehadiran (malas) ---- */
  const ST = { rank: '', hadir: '', data: {}, at: {}, code: '' };
  const KEY = { rank: 'mh_rank_cache', hadir: 'mh_hadir_cache' };
  /* Apps Script kadang membalas 404 sesaat */
  const ambil = (url, n) => fetch(url).then(r => { if (!r.ok) throw new Error('http_' + r.status); return r.json(); }).then(d => window.MHWho ? window.MHWho.set(d) : d).catch(e => { if (n <= 1) throw e; return new Promise(ok => setTimeout(ok, 1500)).then(() => ambil(url, n - 1)); });
  function muat(code, view, selesai) {
    if (ST.code !== code) { ST.code = code; ST.rank = ST.hadir = ''; ST.data = {}; ST.at = {}; }
    if (ST[view] === 'muat' || Date.now() - (ST.at[view] || 0) < (ST[view] === 'gagal' ? 15e3 : 3e5)) return;   // gagal dicoba lagi, data lebih dari 5 menit diambil ulang
    ST[view] = 'muat'; ST.at[view] = Date.now();
    try { const c = JSON.parse(localStorage.getItem(KEY[view]) || 'null'); if (c && c.code === code && c.data && c.data.mode === view && (view !== 'rank' || c.data.toko === window.MHToko.get())) ST.data[view] = c.data; } catch (e) { /* salinan rusak */ }
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    ambil(base + (base.includes('?') ? '&' : '?') + 'view=' + view + '&code=' + encodeURIComponent(code) + (view === 'rank' ? window.MHToko.param('') : ''), 3).then(d => {
      if (ST.code !== code) return;
      if (d && d.mode === view) { ST.data[view] = d; try { localStorage.setItem(KEY[view], JSON.stringify({ code, data: d, at: Date.now() })); } catch (e) { /* penuh */ } }
      ST[view] = 'ok'; selesai();
    }).catch(() => { if (ST.code === code) { ST[view] = 'gagal'; selesai(); } });
  }

  /** ctx = { M, model, d, code, buka(id), toast } */
  function render(el, ctx) {
    const gambar = () => {
      const x = { M: ctx.M, model: ctx.model, d: ctx.d(), rank: ST.data.rank, hadir: ST.data.hadir };
      if (el.hidden) return;
      if (!x.d) { el.innerHTML = '<section class="card"><div class="empty">Belum ada salesman aktif di DT ini</div></section>'; return; }
      el.innerHTML = html(x, { rank: ST.data.rank ? 'ok' : ST.rank, hadir: ST.data.hadir ? 'ok' : ST.hadir });
      el.querySelectorAll('[data-ke]').forEach(b => { b.onclick = () => ctx.buka(b.dataset.ke); });
      ikatToko(el, () => { gambar(); muat(ctx.code, 'rank', gambar); });
      el.querySelector('[data-jswa]').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(teks(x)), '_blank');
      el.querySelector('[data-jscp]').onclick = () => navigator.clipboard.writeText(teks(x)).then(() => ctx.toast('Teks disalin'), () => ctx.toast('Browser tidak mengizinkan salin otomatis'));
    };
    gambar();
    if (ctx.code) { muat(ctx.code, 'rank', gambar); muat(ctx.code, 'hadir', gambar); }
  }
  window.MHJasper = { tokoBar, ikatToko, muat, data: v => ST.data[v] || null, status: v => ST[v], render, hitung, hadirOf, rankOf, html, teks };
})();
