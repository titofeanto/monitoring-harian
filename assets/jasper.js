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
    const sales = (data.sales || []).filter(s => s[0] === dt);
    let kode = norm(d.kode);
    if (!kode || !(sales.some(s => norm(s[1]) === kode) || rows.some(r => norm(r[1]) === kode))) {
      const cocok = new Set(sales.filter(s => norm(d.nama) && norm(s[2]) === norm(d.nama)).map(s => norm(s[1])).filter(Boolean));
      if (cocok.size !== 1) return null;
      kode = [...cocok][0];
    }
    const hari = new Set(rows.map(r => r[2]));
    let tot = 0, ok = 0;
    hari.forEach(iso => {
      if (new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)).getDay() === 0) return;
      tot++;
      const r = rows.find(x => x[2] === iso && norm(x[1]) === kode);
      if (r && r[3] && r[3] <= BATAS && r[4]) ok++;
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
  const ikatToko = (el, ulang) => el.querySelectorAll('[data-toko]').forEach(b => { b.onclick = () => { if (window.MHToko.get() === b.dataset.toko) return; window.MHToko.set(b.dataset.toko); ulang(); }; });

  /** Semua angka halaman, murni. x = { M, model, d, rank, hadir } */
  function hitung(x) {
    const { M, model, d } = x, c = M.calc(d, model.rules, M.zeroSim());
    const bagian = model.rules.comps.filter(k => !k.dsr.length || k.dsr.includes(d.kode));
    // Skenario batas atas memakai seluruh peluang SKU yang dikenali simulator.
    const semua = M.zeroSim();
    (d.lines || []).forEach((l, i) => semua.picks.add(i));
    const bonus = d.ss.target > 0 && d.ss.mid >= model.rules.addInc.midPct * d.ss.target ? model.rules.addInc.reward || 0 : 0;
    const maks = bagian.reduce((n, k) => n + Math.max(0, ...['juara', 'achieve', 'bawah'].map(t => k.tiers[t] > 0 ? k.jasper[t] || 0 : 0)), 0) + bonus + M.calc(d, model.rules, semua).sku;
    const sisa = model.periodeLihat ? 0 : model.hkLeft;
    const laju = model.hkRun > 0 ? sisa / model.hkRun : null;
    const sim = M.zeroSim();
    if (laju !== null) {
      sim.ss = Math.round(Math.max(0, d.ss.aktual) * laju);
      sim.asrt = Math.max(0, Math.floor(d.asrt.aktual * laju));
      sim.eco = Math.min(Math.max(0, d.eco.pjp - d.eco.tx), Math.floor(d.eco.tx * laju));
    }
    const proyeksi = laju === null || !sisa ? null : M.calc(d, model.rules, sim);
    // Satu saran per jenis tindakan. ECO dan BP menggunakan transaksi yang sama.
    const pakai = new Set();
    const langkah = !sisa ? [] : M.stepsOf(d, model.rules, sisa)
      .map(s => ({ ...s, sesuai: !!proyeksi && s.need <= sim[s.id] }))
      .sort((a,b) => Number(b.sesuai) - Number(a.sesuai) || b.per - a.per)
      .filter(s => !pakai.has(s.id) && pakai.add(s.id)).slice(0, 3);
    const kosong = !sisa ? 'Periode selesai.' : c.parts.length && c.parts.every(p => p.tier === 'juara')
      ? 'Semua komponen sudah JUARA.' : 'Belum ada langkah tambahan yang menghasilkan insentif di simulator.';
    const q = d.sku.iq, sisaSs = Math.max(0, d.ss.target - d.ss.aktual), tx = d.toko.filter(o => o.omset > 0), belum = Math.max(0, d.eco.pjp - d.eco.tx);
    const rata = tx.length ? tx.reduce((n, o) => n + o.omset, 0) / tx.length : 0;
    return { c, maks, proyeksi, kosong, sisa, langkah, q, sisaSs, belum, rata, hadir: hadirOf(x.hadir, model.dt.kode, d, model.periode, model.dt.nama), k: (rankOf(x.rank, d.kode, model.periode) || {}).kpi || null };
  }

  /* pita: bar netral (insentif lawan batas atas, bukan KPI). pitaKpi: bar KPI dengan warna dan garis menurut timegone (aturan semua bar). */
  const pita = p => '<div class="tg-bar js-bar" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, (isFinite(p) ? p : 0) * 100)).toFixed(1) + '%"></i>' + '</div>';
  const pitaKpi = (p, t) => U.tgBar(p, 'js-bar', t);
  const MUAT = 'Memuat…', NIHIL = 'Data belum ada';
  function baris(o) {
    const tone = U.toneTF(o.p, o.t === undefined ? U.tf() : o.t);
    const risiko = tone && !o.mati && o.n !== 'Kehadiran' && o.n !== 'Penyetaraan kuartal'
      ? '<small class="js-risk">' + ({ok:'Aman',mid:'Tertinggal',bad:'Kritis'})[tone] + '</small>' : '';
    return '<li><div class="js-r' + (o.mati ? ' off' : '') + '"><span class="js-n"><b>' + o.n + '</b>' + (o.m ? '<small>' + o.m + '</small>' : '') + '</span><span class="js-p' + (o.p != null && isFinite(o.p) ? ' t-' + U.toneTF(o.p, o.t === undefined ? U.tf() : o.t) : (o.neg ? ' neg' : '')) + '">' + o.v + risiko + '</span>' +
      (o.p != null && isFinite(o.p) ? pitaKpi(o.p, o.t) : '') + (o.a ? '<details class="js-a"><summary>Info ' + o.n + '</summary>' + o.a + '</details>' : '') + (o.ke ? '<button type="button" class="js-l" data-ke="' + o.ke + '">' + o.hl + '</button>' : o.h ? '<a class="js-l" href="' + o.h + '">' + o.hl + '</a>' : '') + '</div></li>';
  }

  function skenario(M, langkah) {
    const sim = M.zeroSim();
    for (const s of langkah) sim[s.id] = Math.max(sim[s.id], s.need);
    return sim;
  }

  function tim(model) {
    if (model.sales) return [];
    const tf = model.periodeLihat ? 1 : model.hkTotal ? Math.min(1, model.hkRun / model.hkTotal) : 0;
    return model.dsrList.map((d, i) => {
      const pct = d.ss.target > 0 ? d.ss.aktual / d.ss.target : null;
      const gap = pct == null ? null : Math.max(0, Math.round(tf * d.ss.target - d.ss.aktual));
      return { d, i, pct, gap, tone: tf && pct != null ? U.toneTF(pct, tf) : '' };
    }).sort((a,b) => (b.gap ?? -1) - (a.gap ?? -1));
  }

  function prioritas(d, hari) {
    const sku = new Map();
    for (const l of d.lines || []) {
      if (!l.outlet || !(l.need > 0)) continue;
      const prev = sku.get(l.outlet);
      if (!prev || l.need < prev.need) sku.set(l.outlet, l);
    }
    return d.toko.map(o => ({
      o, jadwal: norm(o.pjp) === norm(hari), belum: o.omset <= 0, l: sku.get(o.kode)
    })).filter(r => r.belum || r.l)
      .sort((a,b) => b.jadwal - a.jadwal || b.belum - a.belum ||
        (a.l?.need ?? Infinity) - (b.l?.need ?? Infinity) || String(a.o.nama).localeCompare(String(b.o.nama)))
      .slice(0, 5);
  }

  // Hanya simpan omzet per toko, bukan seluruh isi arsip DMS.
  const belanja = new WeakMap();
  function pasangBelanja(el, ctx, d) {
    const btn = el.querySelector('[data-belanja]');
    if (!btn) return;
    const m = ctx.model, year = +m.periode.slice(0,4), month = +m.periode.slice(5);
    const ranges = [[year-1,12,month-1],[year,month-1,0],['3 bln',3,0]].map(([label,n,offset]) =>
      ({label, months:Array.from({length:n},(_,i)=>ctx.M.shiftPeriode(m.periode,-offset-i-1))}));
    const periods = [...new Set(ranges.flatMap(r=>r.months))].filter(p=>m.arsip.includes(p)).sort().reverse();
    if (!periods.length) { btn.replaceWith('Arsip belanja belum tersedia.'); return; }
    const cache = belanja.get(m) || new Map();
    belanja.set(m,cache);
    const rows = [...el.querySelectorAll('[data-belanja-toko]')];
    const draw = () => {
      for (const row of rows) {
        const key = d.kode + '|' + row.dataset.belanjaToko;
        row.innerHTML = ranges.map(({label,months})=>{
          const vals = months.map(p=>cache.get(p)?.get(key)).filter(Number.isFinite);
          const avg = vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : null;
          const partial = vals.length && vals.length < months.length;
          return `<span>${label}<strong title="${avg == null ? '' : ctx.M.rpFull(avg)}">${avg == null ? '—' : ctx.M.rp(avg)}</strong>${partial ? vals.length+' dari '+months.length+' bln' : ''}</span>`;
        }).join('');
        row.hidden = false;
      }
    };
    const load = async () => {
      btn.disabled = true;
      for (const p of periods) {
        if (!el.contains(btn) || el.hidden) return;
        if (cache.has(p)) continue;
        btn.textContent = 'Memuat belanja ' + p + '…';
        try {
          const old = await ctx.arsip(p);
          if (old.periode !== p || old.dt.kode !== m.dt.kode) continue;
          const totals = new Map();
          for (const s of old.dsrList) {
            if (!s.transaksi.some(t=>t.iso.startsWith(p+'-'))) continue;
            for (const o of s.toko) totals.set(s.kode+'|'+o.kode,o.omset);
          }
          cache.set(p,totals);
        } catch { /* Bulan gagal tidak dianggap nol. */ }
      }
      draw();
      btn.disabled = false;
      if (periods.every(p=>cache.has(p))) btn.hidden = true;
      else btn.textContent = 'Coba lagi untuk arsip yang gagal';
    };
    btn.onclick = load;
    if (periods.every(p=>cache.has(p))) load();
  }

  function aktivitas(d, model, rp, aktif) {
    const h = "";
    if (!aktif) return h;
    const hari = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][new Date(Date.now()+9*3600e3).getUTCDay()];
    const toko = prioritas(d, hari);
    if (!toko.length) return h;
    return h + `<section class="card st-top"><div class="st-h"><h2>Toko prioritas</h2><p>Rata-rata belanja per bulan · di luar bulan berjalan</p></div>
      <div class="jp-load"><button type="button" class="btn plain" data-belanja>Lihat rata-rata belanja</button></div>
      <ol class="js-do">${toko.map(({o,belum,l}) => `<li><span class="js-n"><b>${esc(o.nama || o.kode)}</b>
        <small>${esc(o.pjp || 'Tanpa jadwal')} · ${belum ? 'Kejar transaksi' : 'Lengkapi SKU'}</small>
        ${l ? '<small>' + esc(l.sku) + ' · kurang ' + nf.format(l.need) + ' pcs</small>' : ''}
        <span hidden class="jp-buy" data-belanja-toko="${esc(o.kode)}"></span></span></li>`).join('')}</ol>
      <button class="btn plain js-go" type="button" data-ke="fruit">Lihat daftar toko</button></section>`;
  }

  function html(x, st, v = hitung(x)) {
    const { M, model, d } = x, rf = M.rpFull, rp = M.rp;
    const tunggu = k => st[k] === 'muat' ? MUAT : NIHIL;
    /* ---- kepala ---- */
    const rencana = skenario(M, v.langkah);
    const hasil = M.calc(d, model.rules, rencana);
    const kalimat = s => s.id === 'eco' ? s.text + ' lagi bertransaksi' : s.id === 'asrt' ? s.text + ' lagi' : 'SS ' + s.text + ' lagi';
    let h = `<section class="card st-top js-top">
      <div class="jp-head"><div><span>Insentif saat ini · ${esc(d.nama)}</span><strong>${rf(v.c.total)}</strong></div>
      <span>Data ${tglData(model)} · ${v.sisa} hari kerja tersisa</span></div>
      ${pita(v.maks ? v.c.total / v.maks : 0)}
      <div class="jp-stats"><div>Proyeksi akhir bulan<b>${v.proyeksi ? rf(v.proyeksi.total) : '–'}</b></div>
      <div>Potensi tambahan<b>${v.proyeksi ? rf(v.proyeksi.total - v.c.total) : '–'}</b></div>
      <div>Batas teoritis<b>${rf(v.maks)}</b></div></div>
      <details class="jp-note"><summary>Dasar perhitungan</summary>
      <p>Proyeksi mengikuti rata-rata omzet, lines dan toko transaksi selama ${model.hkRun} hari kerja. Insentif SKU tetap. Proyeksi tersedia setelah hari kerja pertama dan sebelum periode berakhir.</p>
      <p>Batas teoritis memakai tarif tertinggi setiap komponen, semua peluang SKU di simulator dan syarat bonus saat ini. Angka ini belum tentu bisa dicapai.</p>
      <p>Aman bila capaian minimal sama dengan persentase waktu berjalan, tertinggal jika mencapai 90% hingga kurang dari 100% patokan itu, kritis jika di bawah 90%. Banded memakai waktu kuartal.</p></details></section>`;
    h += '<div class="js-k"><section class="card st-top"><div class="st-h"><h2>Prioritas hari ini</h2></div>' + (v.langkah.length ? '<ol class="js-do">' + v.langkah.map(s =>
      '<li><span class="js-n"><b>' + esc(kalimat(s)) + '</b><small>' + (v.proyeksi ? (s.sesuai ? 'Sesuai laju · ' : 'Perlu percepatan · ') : '') + esc(s.comp) + ' naik ke ' + s.name + (s.perDay ? ', sekitar ' + rp(s.perDay) + ' per hari' : model.hkLeft ? ', sekitar ' + nf.format(Math.ceil(s.need / model.hkLeft)) + (s.id === 'eco' ? ' toko per hari' : ' lines per hari') : '') + '</small></span><span class="js-g">+' + rf(s.gain) + '</span></li>').join('') + '</ol>' : '<p class="kt-empty">' + v.kosong + '</p>') + '<button type="button" class="btn plain js-go" data-ke="manual">Simulator insentif →</button>' +
      (v.langkah.length ? '<button type="button" class="btn plain js-go" data-ke="sim">Coba semua prioritas</button>' : '') +
      (v.langkah.length ? '<p class="js-a">Jika semua prioritas tercapai, estimasi insentif <b>' + rf(hasil.total) + '</b> (+' + rf(hasil.total - v.c.total) + '). Tanpa SKU tambahan.</p>' : '') + '</section>';
    h += aktivitas(d, model, rp, v.sisa);
    if (v.sisa && v.belum > 0) h += '<section class="card st-top"><p class="st-big"><b>' + nf.format(v.belum) + '</b><span>toko PJP belum transaksi<small>' + (v.rata > 0 ? 'Rata-rata toko Anda yang sudah order ' + rp(v.rata) + ' bulan ini' : '') + '</small></span></p><button type="button" class="btn plain js-go" data-ke="fruit">Lihat toko</button></section>';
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
    const { M, model, d } = x, v = hitung(x), rf = M.rpFull, L = ['*JASPER SAYA* ' + d.nama, 'Insentif sampai data ' + tglData(model) + ' ' + rf(v.c.total) + ', sisa ' + v.sisa + ' hari kerja', ''];
    if (v.proyeksi) L.push('Proyeksi akhir bulan sesuai laju saat ini: ' + rf(v.proyeksi.total), '');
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
  const ambil = (url, n) => fetch(url).then(r => { if (!r.ok) throw new Error('http_' + r.status); return r.json(); }).catch(e => { if (n <= 1) throw e; return new Promise(ok => setTimeout(ok, 1500)).then(() => ambil(url, n - 1)); });
  function muat(code, view, selesai) {
    // Satu permintaan per sumber. Tab aktif terakhir menerima hasilnya.
    if (ST.code !== code) {
      ST.code = code; ST.rank = ST.hadir = ''; ST.data = {}; ST.at = {}; ST.pending = {};
    }
    if (view === 'rank' && ST.toko !== window.MHToko.get()) {
      ST.toko = window.MHToko.get();
      delete ST.data.rank; delete ST.pending.rank; delete ST.at.rank; ST.rank = '';
    }
    if (ST.pending[view]) { ST.pending[view].done = selesai; return; }
    if (Date.now() - (ST.at[view] || 0) < (ST[view] === 'gagal' ? 15e3 : 3e5)) return;
    const request = ST.pending[view] = { done: selesai };
    ST[view] = 'muat';
    try { const c = JSON.parse(localStorage.getItem(KEY[view]) || 'null'); if (c && c.code === code && c.data && c.data.mode === view && (view !== 'rank' || c.data.toko === window.MHToko.get())) ST.data[view] = c.data; } catch (e) { /* salinan rusak */ }
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    ambil(base + (base.includes('?') ? '&' : '?') + 'view=' + view + '&code=' + encodeURIComponent(code) + (view === 'rank' ? window.MHToko.param('') : ''), 3).then(d => {
      if (ST.pending[view] !== request) return;
      if (window.MHWho) window.MHWho.set(d);
      if (!d || d.mode !== view) throw new Error('invalid_view');
      ST.data[view] = d; try { localStorage.setItem(KEY[view], JSON.stringify({ code, data: d, at: Date.now() })); } catch (e) { /* penuh */ }
      ST[view] = 'ok';
    }).catch(() => {
      if (ST.pending[view] === request) ST[view] = 'gagal';
    }).finally(() => {
      if (ST.pending[view] !== request) return;
      delete ST.pending[view]; ST.at[view] = Date.now(); request.done();
    });
  }

  /** ctx = { M, model, d, code, buka(id), toast } */
  function render(el, ctx) {
    const gambar = () => {
      const x = { M: ctx.M, model: ctx.model, d: ctx.d(), rank: ST.data.rank, hadir: ST.data.hadir };
      if (el.hidden) return;
      if (!x.d) { el.innerHTML = '<section class="card"><div class="empty">Belum ada salesman aktif di DT ini</div></section>'; return; }
      const v = hitung(x);
      el.innerHTML = html(x, { rank: ST.data.rank ? 'ok' : ST.rank, hadir: ST.data.hadir ? 'ok' : ST.hadir }, v);
      pasangBelanja(el,ctx,x.d);
      window.MHAgenda?.mount(el, ctx, x, v);
      el.querySelectorAll('[data-ke]').forEach(b => { b.onclick = () => {
        if (b.dataset.ke === 'sim' && v.langkah.length) ctx.coba(skenario(ctx.M, v.langkah));
        ctx.buka(b.dataset.ke);
      }; });
      ikatToko(el, () => { muat(ctx.code, 'rank', gambar); gambar(); });
      el.querySelector('[data-jswa]').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(teks(x)), '_blank');
      el.querySelector('[data-jscp]').onclick = () => navigator.clipboard.writeText(teks(x)).then(() => ctx.toast('Teks disalin'), () => ctx.toast('Browser tidak mengizinkan salin otomatis'));
    };
    if (ctx.code) { muat(ctx.code, 'rank', gambar); muat(ctx.code, 'hadir', gambar); }
    gambar();
  }
  window.MHJasper = { skenario, tim, prioritas, tokoBar, ikatToko, muat, data: v => ST.data[v] || null, status: v => ST[v], render, hitung, hadirOf, rankOf, html, teks };
})();
