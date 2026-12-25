/* Ranking sales bersama: gabungan semua DT atau per DT, terbuka untuk akun mana pun. Data dari Apps Script ?view=rank.
   Angka dan urutan dari server; di sini hanya ditampilkan. Server hanya mengirim bidang aman (rankPublicRow_), tanpa toko/SKU/omzet. */
(function () {
  const LS_CODE = 'mh_code'; // sama dengan Monitoring Harian, jadi tidak perlu login ulang
  const CACHE_KEY = 'mh_rank_cache';
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc;
  const BLS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m && BLS[+m[2]] ? (+m[3]) + ' ' + BLS[+m[2]] + ' ' + m[1] : String(iso || ''); };
  const nf = v => Math.round(v).toLocaleString('id-ID');
  const nf1 = v => (Math.round(v * 10) / 10).toLocaleString('id-ID');
  let DATA = null, CODE = '';
  const BAND = { open: false, dt: '', st: '', data: null, msg: '' };   // banding JJ dengan data HO (hanya pembanding)
  const S = { scope: '', bu: '', grup: 'total', kpi: { jasper: 'ss', non: 'ps' }, q: '', limit: 60, sel: '', open: false, rd: {} };   // scope '' = Semua DT, bu '' = Semua BU

  async function fetchRank(code) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    const url = base + (base.includes('?') ? '&' : '?') + 'view=rank&code=' + encodeURIComponent(code) + window.MHToko.param(DATA && DATA.peran);
    let last;
    for (let i = 0; i < 4; i++) { // Apps Script kadang membalas 404 sesaat
      try { const res = await fetch(url); if (res.ok) return (window.MHWho ? window.MHWho.set(await res.json()) : await res.json()); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
    throw last;
  }
  async function muatBand(dt) {
    BAND.dt = dt; BAND.st = 'muat'; BAND.data = null; BAND.msg = ''; render();
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    try {
      const res = await fetch(base + (base.includes('?') ? '&' : '?') + 'view=banding&code=' + encodeURIComponent(CODE) + '&dt=' + encodeURIComponent(dt));
      const d = res.ok ? await res.json() : null;
      if (BAND.dt !== dt) return;
      if (d && d.mode === 'banding') { BAND.data = d; BAND.st = 'ok'; } else { BAND.st = 'gagal'; BAND.msg = (d && d.message) || ''; }
    } catch (e) { if (BAND.dt === dt) BAND.st = 'gagal'; }
    render();
  }
  const bandDt = () => DATA.peran === 'dt' ? DATA.me.dt_kode : S.scope;
  function bandHtml() {
    if (DATA.peran !== 'pusat' && DATA.peran !== 'dt') return '';
    const dt = bandDt(); let b;
    if (!dt) b = '<p class="hint">Pilih satu DT di atas untuk membandingkan dengan data HO.</p>';
    else if (BAND.dt !== dt || !BAND.st) b = '<p class="hint">Buka untuk memuat.</p>';
    else if (BAND.st === 'muat') b = '<p class="hint">Memuat…</p>';
    else if (BAND.st === 'gagal' || !BAND.data) b = '<p class="hint">Gagal memuat' + (BAND.msg ? ': ' + esc(BAND.msg) : '') + '.</p>';
    else {
      const d = BAND.data;
      b = '<p class="hint">Angka JJ dari extract DMS (toko pilihan HO) ' + esc(tgl(d.tanggalData)) + '. HO dari scorecard' + (d.adaHo ? '' : ' (belum diupload)') + '. Selisih = JJ dikurangi HO, dalam poin persen.</p><div class="rk-list">' + d.rows.map(r => '<div class="rk"><div class="nm">' + esc(r.label) + '</div><div class="hint">JJ ' + (r.jj.n ? nf(r.jj.hit) + ' dari ' + nf(r.jj.n) + ' (' + p0(r.jj.pct) + ')' : 'belum ada') + ' · HO ' + (r.ho ? p0(r.ho.pct) : 'belum ada') + (r.selisih == null ? '' : ' · selisih <b' + (r.perhatian ? ' class="neg"' : '') + '>' + (r.selisih > 0 ? '+' : '') + nf1(r.selisih) + '</b>') + '</div></div>').join('') + '</div><div class="row"><button type="button" class="btn plain ic" id="rkBandCopy">Salin selisih untuk HO</button></div>';
    }
    return '<details class="box" id="rkBandBox"' + (BAND.open ? ' open' : '') + '><summary><span>Banding dengan data HO</span></summary>' + b + '</details>';
  }
  function banner(txt) { const b = $('csBanner'); b.hidden = !txt; b.textContent = txt || ''; }
  function note(kind) {
    const F = window.MHFresh;
    if (kind === 'wait') F.set({ fetch: 'wait', text: 'Memperbarui…' });
    else if (kind === 'off') F.set({ fetch: 'off' });
    else F.set({ fetch: 'ok', at: kind === 'done' ? Date.now() : 0 });
  }
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2200); }
  function loginErr(msg) { $('loginErr').textContent = msg; $('loginBtn').disabled = false; $('loginBtn').textContent = 'Masuk'; }
  function problem(msg, silent, badCode) {
    if (!silent) { loginErr(msg); return; }
    if (badCode) { $('appScreen').hidden = true; $('loginScreen').hidden = false; window.MHBoot.invalid(msg); } else window.MHBoot.fail(msg);
  }
  function readCache(code) { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (c && c.code === code && c.data && c.data.toko === window.MHToko.get()) return c; } catch (e) { /* salinan rusak */ } return null; }
  function writeCache(code, data) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code, data, at: Date.now() })); } catch (e) { /* penuh / mode privat */ } }

  /* ---- papan ----
     Grup: total (skor total dari server), jasper (SSV, Pasti Untung Pasti Laku, Red to Green, Kehadiran), non (KPI Great Sales).
     Total dan papan per BU memakai peringkat server. KPI lain diurutkan di sini dari persen yang dikirim server; nilai sama berbagi peringkat. */
  const U = window.MHUtil, J = window.MHJasper;
  const ICON_SEARCH = '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', ICON_X = '<path d="M6 6l12 12M18 6L6 18"/>';
  const svg = p => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
  const TK = [['ps', 'Perfect Store', 'PS'], ['fop', 'Weekly FOP', 'FOP'], ['asrt', 'Assortment', 'Asrt'], ['banded', 'Banded', 'Banded'], ['r2g', 'R2G', 'R2G']];
  const JAS = [['ss', 'SSV'], ['pupl', 'Pasti Untung Pasti Laku'], ['fokus', 'SKU Fokus'], ['r2g', 'Red to Green'], ['hadir', 'Kehadiran']];
  const NON = [['ps', 'Perfect Store'], ['banded', 'Banded'], ['fop', 'Weekly FOP'], ['asrt', 'Assortment']];
  const BUKPI = ['fop', 'banded', 'asrt'];
  const nama = k => (JAS.concat(NON).find(x => x[0] === k) || ['', 'Skor total'])[1];
  const hasTotal = () => !!(DATA && DATA.total && Array.isArray(DATA.total.rows));
  const wide = () => !!(window.matchMedia && window.matchMedia('(min-width:1000px)').matches);
  const p0 = v => v == null || !isFinite(v) ? '–' : Math.round(v * 100) + '%';
  const sc1 = v => (Math.round(v * 10) / 10).toLocaleString('id-ID', { minimumFractionDigits: 1 });
  const noData = k => !k || k.tanpaData || typeof k.pct !== 'number' || !isFinite(k.pct);
  const poin = k => k.skor * k.bobot / 100;   // tampilan saja: skor 0-100 x bobot
  const mine = r => !!DATA.me.dt_kode && r.dt_kode === DATA.me.dt_kode;
  const bolehBuka = r => DATA.peran === 'pusat' || mine(r);   // halaman rincian hanya berisi DT akun itu
  const keepDt = r => !S.scope || r.dt_kode === S.scope;
  const bus = () => (DATA && DATA.bu) || {};
  const rankOf = r => S.scope ? r.rankDt : r.rank;
  /* Kode di extract yang bukan DSR aktif tidak punya KPI sama sekali: tidak ditampilkan. */
  const adaKpi = r => TK.some(c => r.kpi && r.kpi[c[0]] && !noData(r.kpi[c[0]]));
  const lemah = () => DATA.total.belumCukup.filter(adaKpi);
  const semuaDsr = () => hasTotal() ? DATA.total.rows.concat(lemah()) : [];

  /** Nilai satu KPI satu salesman: { v (pecahan untuk urutan), t (teks besar), m (keterangan), bar, target } atau null bila tanpa data. */
  function nilai(r, key) {
    const k = r.kpi || {}, km = k.r2g && k.r2g.komponen;
    if (key === 'ss') return km && km.ss && km.ss.pct != null ? { v: km.ss.pct, t: p0(km.ss.pct), m: 'SS terhadap target bulan ini' } : null;
    if (key === 'pupl') {
      if (!km) return null; const a = km.pastiUntung.a + km.pastiLaku.a, t = km.pastiUntung.t + km.pastiLaku.t;
      return t ? { v: a / t, t: p0(a / t), m: nf(a) + ' dari ' + nf(t) + ' SKU norms' } : null;
    }
    if (key === 'fokus') { const f = km && km.fokus; return f && f.t ? { v: f.a / f.t, t: p0(f.a / f.t), m: nf(f.a) + ' dari ' + nf(f.t) + ' SKU' } : null; }
    if (key === 'hadir') {
      const h = J.hadirOf(HADIR, r.dt_kode, r, DATA.bulan);
      return h && h.pct != null ? { v: h.pct, t: p0(h.pct), m: nf(h.ok) + ' dari ' + nf(h.tot) + ' hari kerja' } : null;
    }
    const x = k[key]; if (noData(x)) return null;
    const o = { v: x.pct, t: p0(x.pct), target: x.target };
    if (key === 'r2g') o.m = x.n + ' komponen';
    else if (key === 'ps') o.m = nf(x.full) + ' Full, ' + nf(x.lite) + ' Lite dari ' + nf(x.n) + ' toko';
    else if (key === 'fop') o.m = nf(x.weekly) + ' dari ' + nf(x.n) + ' toko, target ' + p0(x.target);
    else if (key === 'banded') o.m = nf(x.hit) + ' dari ' + nf(x.n) + ' toko, target ' + p0(x.target);
    else { o.m = nf(x.lines) + ' dari target ' + nf1(x.target) + ' lines'; o.target = null; }
    return o;
  }
  /** Papan satu KPI: { rows:[{ r, rank, nl }], low:[r] }. Salesman tanpa data masuk low. */
  function papan(key) {
    if (key === 'total') {
      const a = DATA.total.rows.filter(keepDt); if (S.scope) a.sort((x, y) => x.rankDt - y.rankDt);
      return { rows: a.map(r => ({ r, rank: rankOf(r), nl: { v: r.skor / 100, t: sc1(r.skor), m: nf(r.n) + ' toko' } })), low: lemah().filter(keepDt) };
    }
    if (S.grup === 'non' && S.bu && bus()[S.bu] && BUKPI.includes(key)) {
      const b = bus()[S.bu], isi = r => key === 'asrt' ? { v: r.nilai, t: nf1(r.nilai), m: 'lines per toko, ' + nf(r.toko) + ' dari ' + nf(r.n) + ' toko aktif' } : { v: r.nilai, t: p0(r.nilai), m: (key === 'fop' ? nf(r.weekly) + '/' + nf(r.n) + ' toko · SPM ' + nf(r.spm.weekly) + '/' + nf(r.spm.n) : nf(r.hit) + ' dari ' + nf(r.n) + ' toko') };
      return { rows: b[key].filter(keepDt).map(r => ({ r, rank: rankOf(r), nl: isi(r) })), low: b.belumCukup[key].filter(keepDt), belumTransaksi: b.belumTransaksi };
    }
    const dasar = NON.some(x => x[0] === key) ? DATA.total.rows : semuaDsr(), low = [];
    const isi = dasar.filter(keepDt).map(r => ({ r, nl: nilai(r, key) })).filter(x => x.nl || (low.push(x.r), false));
    if (dasar === DATA.total.rows) lemah().filter(keepDt).forEach(r => low.push(r));
    isi.sort((a, b) => (Math.abs(a.nl.v - b.nl.v) < 1e-9 ? 0 : b.nl.v - a.nl.v) || b.r.n - a.r.n || (a.r.nama < b.r.nama ? -1 : 1));
    let prev = null; isi.forEach((x, i) => { x.rank = prev && Math.abs(prev.nl.v - x.nl.v) < 1e-9 ? prev.rank : i + 1; prev = x; });
    return { rows: isi, low };
  }
  const kunci = () => S.grup === 'total' ? 'total' : S.kpi[S.grup];
  const kode = r => r.dt_kode + '~' + r.kode;

  /* ---- daftar peringkat ---- */
  const dots = r => r.kpi ? '<div class="kdots" role="img" aria-label="' + esc(TK.map(c => { const k = r.kpi[c[0]]; return c[1] + ' ' + (noData(k) ? 'belum ada data' : p0(k.pct)); }).join(', ')) + '">' +
    TK.filter(c => r.kpi[c[0]]).map(c => { const k = r.kpi[c[0]]; return '<span class="kd" data-tone="' + (noData(k) ? '' : U.kpiTone(k.pct)) + '">' + c[2] + ' <b>' + (noData(k) ? '–' : p0(k.pct)) + '</b></span>'; }).join('') + '</div>' : '';
  const punyaRinci = r => semuaDsr().some(x => kode(x) === kode(r));
  function trow(x, top, sel) {
    const r = x.r, tap = punyaRinci(r), w = x.nl && top > 0 ? Math.max(0, Math.min(100, x.nl.v / top * 100)) : 0;
    return '<div class="rk' + (tap ? ' tap' : '') + ' rk-total' + (x.rank && x.rank <= 2 ? ' juara' : '') + (mine(r) ? ' mine' : '') + (sel ? ' sel' : '') + '"' + (tap ? ' role="button" tabindex="0" data-sel="' + esc(kode(r)) + '"' + (wide() ? ' aria-pressed="' + !!sel + '"' : ' aria-haspopup="dialog"') : '') + '><div class="rk-h">' +
      (x.rank ? '<span class="si rkn off" aria-label="Peringkat ' + x.rank + '">' + x.rank + '</span>' : '<span class="si rkn off" aria-hidden="true">–</span>') +
      '<div class="it-i"><div class="nm">' + esc(r.nama) + (mine(r) ? ' <span class="tag b">DT Anda</span>' : '') + '</div><div class="sk">' + esc(r.dt_nama) + (x.nl && x.nl.m && kunci() !== 'ss' ? ' · ' + x.nl.m : '') + '</div></div><span class="rk-val">' + (x.nl ? x.nl.t : '–') + '</span></div>' +
      (x.nl ? '<div class="bar" aria-hidden="true"><i style="width:' + w.toFixed(0) + '%"></i></div>' : '') + (S.grup === 'total' ? dots(r) : '') + '</div>';
  }
  const chips = (id, label, list, on) => '<div class="chips rkx-c" id="' + id + '" role="group" aria-label="' + label + '">' + list.map(c => '<button type="button" data-kpi="' + c[0] + '" aria-pressed="' + (c[0] === on) + '">' + c[1] + '</button>').join('') + '</div>';
  function listHtml(key, P) {
    const q = S.q.trim().toLowerCase(), hit = r => !q || (r.nama + ' ' + r.kode + ' ' + r.dt_nama).toLowerCase().includes(q);
    const low = P.low.filter(hit);
    const list = P.rows.filter(x => hit(x.r)), show = list.slice(0, S.limit), top = key === 'total' ? 1 : Math.max(1e-9, ...P.rows.map(x => x.nl.v), key === 'asrt' && S.bu ? 0 : 1e-9);
    const total = hasTotal(), bisaBu = S.grup === 'non' && BUKPI.includes(key) && Object.keys(bus()).length;
    const tk = window.MHToko.bolehPilih(DATA.peran) ? '<div class="st-seg rkx-tk" id="rkToko" role="group" aria-label="Toko yang dihitung">' + ['pilihan', 'semua'].map(v => '<button type="button" data-toko="' + v + '" aria-pressed="' + (window.MHToko.get() === v) + '">' + window.MHToko.label(v) + '</button>').join('') + '</div>' : '';
    const al = DATA.dts.filter(d => (d.alasan || []).indexOf('daftar_banded_kosong') >= 0).map(d => d.nama), kr = DATA.dts.filter(d => d.status === 'ok' && d.riwayatLengkap === false).map(d => d.nama);
    const catat = (['banded', 'total'].includes(key) && al.length ? '<p class="hint">Daftar SKU Banded belum diupload untuk ' + esc(al.join(', ')) + ', jadi Banded DT itu belum dihitung.</p>' : '') + (['banded', 'total'].includes(key) && kr.length ? '<p class="hint">Riwayat kuartal ' + esc(kr.join(', ')) + ' belum lengkap, jadi Banded bisa lebih rendah dari sebenarnya.</p>' : '') + (DATA.toko === 'pilihan' && DATA.dts.some(d => (d.alasan || []).indexOf('tanpa_toko_pilihan') >= 0) ? '<p class="hint">Belum ada toko ditandai remark di Outlet Master untuk sebagian DT. Pilih Semua outlet untuk melihat semuanya.</p>' : '');
    const seg = total ? '<div class="st-seg" id="rkGrup" role="group" aria-label="Kelompok KPI">' + [['total', 'Total'], ['jasper', 'Jasper'], ['non', 'Non Jasper']].map(g => '<button type="button" data-grup="' + g[0] + '" aria-pressed="' + (S.grup === g[0]) + '">' + g[1] + '</button>').join('') + '</div>' : '';
    const pil = S.grup === 'jasper' ? chips('rkKpi', 'Pilih KPI Jasper', JAS, key) : S.grup === 'non' ? chips('rkKpi', 'Pilih KPI non Jasper', total ? NON : NON.filter(c => BUKPI.includes(c[0])), key) : '';
    const bu = bisaBu ? '<label class="rkx-bu"><span>BU</span><select id="rkBu">' + (total ? [['', 'Semua BU']] : []).concat(Object.keys(bus()).map(k => [k, bus()[k].label])).map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === S.bu ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>' : '';
    const tunggu = key === 'hadir' && !HADIR && HST !== 'gagal' && HST !== 'ok';
    const kosong = tunggu ? 'Memuat kehadiran…' : key === 'hadir' ? 'Data kehadiran belum ada' : key === 'total' ? 'Belum ada data cukup untuk peringkat total. Minimal 3 KPI dan ' + nf(DATA.minToko) + ' toko. Upload Toko monitoring dan Perfect Stores di tool upload.' : S.scope ? 'Belum ada salesman di DT ini yang cukup data. Pilih Semua DT.' : S.grup === 'non' ? 'Belum ada salesman yang cukup data di KPI ini. Upload Toko monitoring dan Perfect Stores di tool upload.' : 'Belum ada salesman yang cukup data di KPI ini.';
    const failed = DATA.dts.filter(d => d.status === 'error').map(d => d.nama);
    const bob = total ? TK.filter(c => DATA.total.bobot && DATA.total.bobot[c[0]] != null).map(c => c[2] + ' ' + DATA.total.bobot[c[0]]).join(', ') : '';
    const cara = key === 'total' ? 'Skor 0-100 dari lima KPI berbobot (' + esc(bob) + '). Angka merah: di bawah 70%. Minimal ' + nf(DATA.minToko) + ' toko untuk dapat peringkat.'
      : key === 'ss' ? 'SS dibanding target bulan ini.' : key === 'pupl' ? 'Norms SKU tercapai: Pasti Untung (Width, NPD) dan Pasti Laku (Everbilled, Redlines).' : key === 'fokus' ? 'SKU Fokus yang terjual di tiap toko, dari SKU yang pernah dibeli toko itu bulan ini.' : key === 'r2g' ? 'Rata-rata SS, E2E, E2S, Pasti Untung, dan Pasti Laku, masing-masing dibatasi 100%.'
      : key === 'hadir' ? 'Hari dengan kunjungan geo 1 pertama jam 09.00 atau lebih awal.' + (DATA.peran === 'pusat' ? '' : ' Hanya DT Anda.') : key === 'fop' ? 'Toko yang order di 3 minggu atau lebih bulan ini. "16/20 toko" = toko WEEKLY dari total toko; "SPM 7/8" = SPM WEEKLY dari jumlah SPM.' : key === 'banded' ? 'Toko yang tercapai Banded kuartal ini.' : key === 'asrt' ? (S.bu ? 'Rata-rata lines per toko aktif di BU ini.' : 'Lines dibanding target, naik 15% dari Q4 2025.') : 'Toko Full dihitung penuh, Lite setengah.';
    return '<section class="card rkx-l" aria-label="Peringkat"><div class="st-h"><h2>' + (key === 'total' ? 'Ranking salesman' : 'Ranking ' + nama(key)) + '</h2><p>Data DMS s.d. ' + esc(tgl(DATA.tanggalData)) + '</p></div>' + tk + seg + pil + '<div class="rkx-bs">' + bu +
      (P.rows.length + P.low.length > 6 || q ? '<label class="sbox">' + svg(ICON_SEARCH) + '<input type="search" id="rkQ" placeholder="Cari salesman" autocomplete="off" value="' + esc(S.q) + '"><button type="button" class="clr" id="rkClr" aria-label="Hapus pencarian"' + (S.q ? '' : ' hidden') + '>' + svg(ICON_X) + '</button></label>' : '') + '</div>' +
      (q && low.length && !list.length ? '' : !P.rows.length ? '<div class="empty">' + kosong + '</div>' : !list.length ? '<div class="empty">Tidak ada salesman yang cocok. <button type="button" class="lnk" id="rkReset">Hapus pencarian</button></div>'
        : '<div class="rk-list rkn-list" id="rkList">' + show.map(x => trow(x, top, kode(x.r) === S.sel && (S.open || wide()))).join('') + '</div>' + (list.length > S.limit ? '<button type="button" class="btn plain more" id="rkMore">Tampilkan lebih banyak (' + nf(list.length - S.limit) + ' lagi)</button>' : '')) +
      (low.length ? '<details class="box"' + (q ? ' open' : '') + '><summary><span>' + (key === 'total' ? 'Belum diperingkat (kurang dari ' + nf(DATA.minToko) + ' toko)' : NON.some(c => c[0] === key) ? 'Belum cukup data atau toko' : 'Belum ada data') + ' · ' + nf(low.length) + '</span></summary><div class="rk-list">' + low.map(r => trow({ r, rank: null, nl: null }, 0, kode(r) === S.sel && (S.open || wide()))).join('') + '</div></details>' : '') +
      (P.belumTransaksi > 0 && !S.scope ? '<p class="hint">' + nf(P.belumTransaksi) + ' toko monitoring belum bertransaksi di BU ini, jadi belum ikut peringkat.</p>' : '') + (failed.length ? '<p class="hint">Ranking belum bisa dihitung untuk ' + esc(failed.join(', ')) + '.</p>' : '') + catat + bandHtml() +
      '<details class="how"><summary>Cara baca</summary><p class="hint">' + cara + '</p></details><div class="row rkx-a"><button type="button" class="btn main ic" id="rkWa">Kirim ke WhatsApp</button><button type="button" class="btn plain ic" id="rkCopy">Salin teks</button></div></section>';
  }

  /* ---- bedah satu salesman ---- */
  const poinTxt = (a, b) => nf1(Math.abs(a - b) * 100) + ' poin';
  const kurang = (t, n, a) => Math.max(0, Math.ceil(t * n - a - 1e-9));
  const LINK = { ss: ['index.html#jas', 'Buka Jasper Saya'], pupl: ['index.html#sim', 'Buka Simulator Insentif'], fokus: ['index.html#sim', 'Buka Simulator Insentif'], r2g: ['index.html', 'Buka Ringkasan'], hadir: ['kehadiran.html', 'Buka Kehadiran'],
    ps: ['great-sales.html#ps', 'Buka Perfect Store'], banded: ['great-sales.html#banded', 'Buka Banded'], fop: ['great-sales.html#fop', 'Buka Weekly FOP'], asrt: ['great-sales.html#asrt', 'Buka Assortment'] };
  function rinci(r, key, nl) {
    const k = r.kpi || {}, x = k[key], km = k.r2g && k.r2g.komponen, L = [], ln = (a, b, p) => L.push('<li><span>' + a + '</span><b>' + b + '</b>' + (p != null && isFinite(p) ? '<div class="bar" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, p * 100)).toFixed(0) + '%"></i></div>' : '') + '</li>');
    if (key === 'pupl' && km) [['Pasti Untung', km.pastiUntung], ['Pasti Laku', km.pastiLaku]].forEach(c => ln(c[0], nf(c[1].a) + ' dari ' + nf(c[1].t), c[1].pct));
    if (key === 'r2g' && km) [['ss', 'SS'], ['e2e', 'E2E'], ['e2s', 'E2S'], ['pastiUntung', 'Pasti Untung'], ['pastiLaku', 'Pasti Laku']].forEach(c => { const z = km[c[0]]; if (z) ln(c[1], z.pct == null ? '–' : p0(z.pct), z.pct); });
    if (key === 'ps' && nl) { const n = Math.max(0, x.n - x.full - x.lite); ln('Full', nf(x.full) + ' toko', x.full / x.n); ln('Lite', nf(x.lite) + ' toko', x.lite / x.n); ln('Belum', nf(n) + ' toko', n / x.n); }
    if ((key === 'fop' || key === 'banded') && nl && x.target) { const a = key === 'fop' ? x.weekly : x.hit, g = kurang(x.target, x.n, a); ln('Ke target ' + p0(x.target), g ? 'kurang ' + nf(g) + ' toko' : 'tercapai'); ln('Belum ' + (key === 'fop' ? 'weekly' : 'tercapai'), nf(x.n - a) + ' toko'); }
    if (key === 'asrt' && nl) { const g = Math.ceil(x.target - x.lines); ln('Ke target', g > 0 ? 'kurang ' + nf(g) + ' lines' : 'tercapai'); ln('Toko naik dari baseline', nf(x.tokoNaik) + ' dari ' + nf(x.n)); ln('Toko tanpa baseline', nf(x.tanpaBaseline || 0) + ' toko tanpa baseline'); }
    if (nl && x && x.bobot != null) ln('Poin skor total', nf1(poin(x)) + ' dari ' + nf(x.bobot));
    return L.length ? '<ul class="rd-l">' + L.join('') + '</ul>' : '';
  }
  function kpiRow(r, c) {
    const key = c[0], tfk = key === 'banded' ? U.tfKuartal() : U.tf(), nl = nilai(r, key), P = papanKpi(key), i = P.findIndex(x => kode(x.r) === kode(r)), me = i >= 0 ? P[i] : null, top = P[0];
    const buka = key in S.rd ? S.rd[key] : wide() || key === kunci();
    const pos = me ? '#' + me.rank + ' dari ' + P.length : '';
    const jarak = me && top && nl ? (me.rank === 1 ? (P.length < 2 ? 'Peringkat teratas' : P[1].rank > 1 ? 'Unggul ' + poinTxt(nl.v, P[1].nl.v) + ' dari ' + esc(P[1].r.nama) : 'Sama dengan ' + esc((P[0] === me ? P[1] : P[0]).r.nama)) : 'Kurang ' + poinTxt(top.nl.v, nl.v) + ' dari ' + esc(top.r.nama)) : '';
    return '<details class="rd-k kpi-row' + (key === kunci() ? ' on' : '') + '" data-rd="' + key + '"' + (buka ? ' open' : '') + '><summary><span class="rd-n"><b>' + c[1] + '</b><small>' + (nl ? nl.m : key === 'hadir' && HST === 'muat' ? 'Memuat…' : '') + '</small></span><span class="rd-v' + (nl && nl.v < 0.7 ? ' neg' : '') + '">' + (nl ? nl.t : '<span class="nodata">Belum ada data</span>') + '</span>' +
      (nl ? '<span class="tg-bar" data-tf="1" data-tone="' + U.toneTF(nl.v, tfk) + '" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, nl.v * 100)).toFixed(0) + '%"></i>' + U.tfMark(tfk) + '</span><span class="rd-p"><span>' + pos + '</span><span>' + jarak + '</span></span>' : '') + '</summary>' +
      (nl ? rinci(r, key, nl) : '') + (U.JALUR[key] && key !== 'hadir' ? '<p class="rd-j">' + U.jalur(key) + '</p>' : '') + (bolehBuka(r) ? '<a class="js-l" href="' + LINK[key][0] + '" data-ke="' + esc(kode(r)) + '">' + LINK[key][1] + '</a>' : '') + '</details>';
  }
  let PK = {};   // papan per KPI (semua BU) untuk posisi di bedah, dihitung sekali per render
  function papanKpi(key) { if (!PK[key]) { const b = S.bu; S.bu = ''; PK[key] = papan(key).rows; S.bu = b; } return PK[key]; }
  function detHtml(r, P, open) {
    const T = DATA.total.rows.filter(keepDt), N = T.length, rk = r.rank == null ? null : rankOf(r);
    const urut = P.rows.map(x => x.r).concat(semuaDsr().filter(keepDt).filter(x => !P.rows.some(y => kode(y.r) === kode(x))));
    let gap = 'Belum diperingkat: kurang dari ' + nf(DATA.minToko) + ' toko.';
    if (r.rank != null) { const prev = T.filter(x => rankOf(x) < rk).sort((a, b) => rankOf(b) - rankOf(a))[0]; gap = prev ? '+' + nf1(prev.skor - r.skor) + ' poin' : 'Sudah peringkat teratas'; }
    const live = TK.filter(c => r.kpi[c[0]] && !noData(r.kpi[c[0]])); let weak = null, kuat = null;
    live.forEach(c => { const k = r.kpi[c[0]], lost = k.bobot - poin(k); if (!weak || lost > weak.lost) weak = { name: c[1], lost }; if (!kuat || k.pct > kuat.p) kuat = { name: c[1], p: k.pct }; });
    const f = (t, b, e) => '<div><small>' + t + '</small><b>' + b + '</b>' + (e ? '<em>' + e + '</em>' : '') + '</div>';
    return '<aside class="sheet card' + (open ? ' open' : '') + '" id="rkSheet"' + (wide() ? ' aria-labelledby="shT"' : ' role="dialog" aria-labelledby="shT"') + '><div class="rd-h"><div class="rd-t"><h2 id="shT">' + esc(r.nama) + '</h2><p>' + esc(r.dt_nama) + ' · ' + (rk ? '#' + rk + ' dari ' + nf(N) : 'belum diperingkat') + ' · ' + nf(r.n) + ' toko</p></div>' +
      '<button type="button" class="sh-x" id="shX" data-shclose aria-label="Tutup rincian">' + svg(ICON_X) + '</button></div>' +
      '<div class="rd-s"><button type="button" class="rd-b" data-geser="-1" aria-label="Salesman sebelumnya">' + svg('<path d="M15 6l-6 6 6 6"/>') + '</button><label><span class="sr-only">Pilih salesman</span><select id="rdSel">' + urut.map(x => '<option value="' + esc(kode(x)) + '"' + (kode(x) === kode(r) ? ' selected' : '') + '>' + esc(x.nama) + '</option>').join('') + '</select></label><button type="button" class="rd-b" data-geser="1" aria-label="Salesman berikutnya">' + svg('<path d="M9 6l6 6-6 6"/>') + '</button></div>' +
      '<div class="rd-top"><p class="st-big"><b>' + (r.skor == null ? '–' : sc1(r.skor)) + '</b><span>skor total<small>dari 100</small></span></p><div class="rd-f">' + f('Selisih ke peringkat di atas', gap) + (weak ? f('Poin paling menentukan', esc(weak.name), 'kurang ' + nf1(weak.lost) + ' poin') : '') + (kuat ? f('Paling kuat', esc(kuat.name), p0(kuat.p)) : '') + '</div></div>' +
      '<div class="rd-g"><section><h3>Jasper</h3>' + JAS.map(c => kpiRow(r, c)).join('') + (bolehBuka(r) ? '<p class="hint">Insentif dan penyetaraan kuartal ada di Jasper Saya</p>' : '') + '</section><section><h3>Non Jasper</h3>' + NON.map(c => kpiRow(r, c)).join('') + '</section></div></aside>';
  }

  /* ---- tampil ---- */
  function closeSheet() { const k = S.sel; S.open = false; render(); const el = [...document.querySelectorAll('[data-sel]')].find(x => x.dataset.sel === k); if (el) el.focus(); }
  function pick(k) { S.sel = k; S.pilih = true; S.open = true; render(); const el = wide() ? [...document.querySelectorAll('[data-sel]')].find(x => x.dataset.sel === k) : $('shX'); if (el) el.focus({ preventScroll: true }); }
  function render() {
    const el = $('rkCard'), dtName = k => { const d = DATA.dts.find(x => x.kode === k); return d ? d.nama : k; };
    $('csUpdated').textContent = DATA.tanggalData ? 'Data s.d. ' + tgl(DATA.tanggalData) : '';
    $('csSub').textContent = S.scope ? dtName(S.scope) : 'Semua DT';
    window.MHFresh.set({ info: DATA.tanggalData ? window.MHFresh.status(DATA.tanggalData, { label: 'Ranking', stale: 2 }) : null });
    $('dtChips').innerHTML = [['', 'Semua DT']].concat(DATA.dts.map(d => [d.kode, d.nama || d.kode])).map(c => '<button type="button" data-dt="' + esc(c[0]) + '" aria-pressed="' + (c[0] === S.scope) + '">' + esc(c[1]) + '</button>').join('');
    if (!hasTotal()) { S.grup = 'non'; if (!BUKPI.includes(S.kpi.non)) S.kpi.non = 'fop'; if (!bus()[S.bu]) S.bu = Object.keys(bus())[0] || ''; }
    if (!hasTotal() && !S.bu) { el.innerHTML = '<section class="card"><div class="empty">Belum ada data ranking. Upload Extract DMS dan daftar toko monitoring di tool upload, lalu ketuk muat ulang.</div></section>'; return; }
    PK = {};
    const key = kunci(), P = papan(key);
    if (hasTotal()) {
      if (wide() && !S.pilih) S.sel = '';   // belum memilih: jendela kiri mengikuti peringkat teratas
      const ada = semuaDsr().filter(keepDt); let cur = ada.find(r => kode(r) === S.sel);
      if (!cur) { S.open = false; S.sel = ''; S.pilih = false; if (wide() && ada.length) { cur = (P.rows.find(x => mine(x.r)) || P.rows[0] || { r: ada[0] }).r; cur = ada.find(r => kode(r) === kode(cur)) || ada[0]; S.sel = kode(cur); } }
      const open = !!(S.open && cur), gul = document.querySelector('#rkSheet'), sc = gul && gul.scrollTop;
      document.body.classList.toggle('sheet-open', open && !wide());
      el.innerHTML = listHtml(key, P) + (cur ? detHtml(cur, P, open) + '<div class="sheet-scrim' + (open ? ' open' : '') + '" data-shclose></div>' : '');
      if (sc && $('rkSheet')) $('rkSheet').scrollTop = sc;
    } else { document.body.classList.remove('sheet-open'); el.innerHTML = listHtml(key, P); }
  }
  /* Render ulang tanpa kehilangan fokus kolom cari. */
  function renderKeepQ() {
    const had = document.activeElement && document.activeElement.id === 'rkQ';
    render();
    if (had) { const i = $('rkQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  }
  /** Teks papan yang sedang dibuka, untuk grup WhatsApp. */
  function text() {
    const key = kunci(), P = papan(key), L = [], dn = S.scope ? (DATA.dts.find(x => x.kode === S.scope) || {}).nama : 'Semua DT', bu = S.grup === 'non' && BUKPI.includes(key) && bus()[S.bu];
    L.push('*RANKING ' + (key === 'total' ? 'TOTAL SALES' : nama(key).toUpperCase() + (bu ? ' ' + bu.label.toUpperCase() : '')) + '* (' + dn + ')');
    L.push((key === 'total' ? 'Skor 0-100 dari 5 KPI berbobot · ' : '') + 'data DMS s.d. ' + tgl(DATA.tanggalData), '');
    P.rows.slice(0, key === 'total' ? 10 : 5).forEach(x => {
      const low = key === 'total' ? TK.filter(c => !noData(x.r.kpi[c[0]])).sort((a, b) => x.r.kpi[a[0]].pct - x.r.kpi[b[0]].pct).slice(0, 3).map(c => c[1] + ' ' + p0(x.r.kpi[c[0]].pct)).join(', ') : '';
      L.push(x.rank + '. ' + x.r.nama + ' (' + x.r.dt_nama + ') ' + x.nl.t + (low ? ' · terendah: ' + low : x.nl.m && key !== 'total' ? ' · ' + x.nl.m : ''));
    });
    if (!P.rows.length) L.push('Belum ada salesman yang cukup data.');
    L.push('', 'Detail: ' + location.href.split('?')[0].split('#')[0]);
    return L.join('\n');
  }
  let HADIR = null, HST = '';
  function muatHadir() { J.muat(CODE, 'hadir', () => { HADIR = J.data('hadir'); HST = J.status('hadir'); if (DATA) renderKeepQ(); }); HADIR = J.data('hadir'); HST = J.status('hadir'); }

  function enter(d, code) {
    DATA = d; CODE = code;
    try { localStorage.setItem(LS_CODE, code); } catch (e) { /* mode privat */ }
    if (S.scope && !d.dts.some(x => x.kode === S.scope)) S.scope = '';
    window.MHBoot.done();
    $('loginScreen').hidden = true; $('appScreen').hidden = false;
    if (!enter.siap && hasTotal()) { enter.siap = true; if (!d.total.rows.length && lemah().length) S.grup = 'jasper'; }   // skor total belum ada: mulai dari Jasper
    muatHadir(); render();
  }
  async function login(code, silent, noCache) {
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    let c = silent && !noCache ? readCache(code) : null;
    /* Salinan dari versi lama / bentuk lain bisa membuat enter() melempar. Jangan macet di "Memuat": buang salinan dan ambil dari jaringan. */
    const dropBad = () => { c = null; DATA = null; try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } $('appScreen').hidden = true; $('loginScreen').hidden = false; };
    if (c && c.data && c.data.mode === 'rank') { try { enter(c.data, code); note('wait'); } catch (e) { dropBad(); } }
    try {
      const d = window.MHUtil.needObj(await fetchRank(code));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error) { if (c) { note('off'); banner('Gagal memperbarui (' + (d.message || d.error) + '), ini data tersimpan.'); } else problem('Server Apps Script bermasalah: ' + (d.message || d.error), silent, false); return false; }
      if (d.mode !== 'rank') { problem('API belum diperbarui. Deploy ulang Apps Script.', silent, false); return false; }
      writeCache(code, d); enter(d, code); banner(''); note('done');
      return true;
    } catch (err) {
      if (c || DATA) { note('off'); banner('Gagal memperbarui, ini data tersimpan. Ketuk muat ulang untuk coba lagi.'); return false; }
      problem(err.bad ? err.message : 'Tidak bisa terhubung ke Apps Script (' + err.message + ').', silent, false);
      return false;
    }
  }

  document.addEventListener('click', e => {
    if (e.target.closest('#rkBandCopy') && BAND.data) { navigator.clipboard.writeText(window.MHToko.bandingTeks(BAND.data)).then(() => toast('Selisih disalin. Tempel untuk HO.'), () => toast('Browser tidak mengizinkan salin otomatis.')); return; }
    const tkb = e.target.closest('[data-toko]'); if (tkb) { if (window.MHToko.get() !== tkb.dataset.toko) { window.MHToko.set(tkb.dataset.toko); render(); note('wait'); login(CODE, true, true); } return; }
    const g = e.target.closest('[data-grup]'); if (g) { S.grup = g.dataset.grup; S.limit = 60; render(); const n = document.querySelector('[data-grup="' + S.grup + '"]'); if (n) n.focus({ preventScroll: true }); return; }
    const ke = e.target.closest('[data-ke]'); if (ke) { const k = ke.dataset.ke.split('~'); if (/^index\.html/.test(ke.getAttribute('href'))) try { sessionStorage.setItem('mh_dsr', JSON.stringify({ dt: k[0], kode: k[1], nama: (semuaDsr().find(x => kode(x) === ke.dataset.ke) || {}).dt_nama || '' })); } catch (err) { /* mode privat */ } return; }
    const gs = e.target.closest('[data-geser]'); if (gs) { const o = [...$('rdSel').options], i = $('rdSel').selectedIndex; S.sel = o[(i + +gs.dataset.geser + o.length) % o.length].value; S.pilih = true; render(); const n = document.querySelector('[data-geser="' + gs.dataset.geser + '"]'); if (n) n.focus({ preventScroll: true }); return; }
    const rd = e.target.closest('.rd-k>summary'); if (rd) { const d = rd.parentNode; S.rd[d.dataset.rd] = !d.open; return; }
    if (e.target.closest('[data-shclose]')) { closeSheet(); return; }
    const sl = e.target.closest('[data-sel]'); if (sl) { pick(sl.dataset.sel); return; }
    const dt = e.target.closest('[data-dt]'); if (dt) { S.scope = dt.dataset.dt; S.limit = 60; render(); return; }
    const kp = e.target.closest('[data-kpi]'); if (kp) { S.kpi[S.grup] = kp.dataset.kpi; S.limit = 60; render(); const n = document.querySelector('[data-kpi="' + kp.dataset.kpi + '"]'); if (n) { n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } return; }
    if (e.target.closest('#rkMore')) { S.limit += 60; render(); return; }
    if (e.target.closest('#rkClr') || e.target.closest('#rkReset')) { S.q = ''; S.limit = 60; render(); return; }
    if (e.target.closest('#rkWa')) { window.open('https://wa.me/?text=' + encodeURIComponent(text()), '_blank'); return; }
    if (e.target.closest('#rkCopy')) { navigator.clipboard.writeText(text()).then(() => toast('Teks ranking disalin. Tempel di grup WhatsApp.'), () => toast('Browser tidak mengizinkan salin otomatis. Pakai tombol WhatsApp.')); return; }
    $('syncPop').hidden = true;
  });
  document.addEventListener('toggle', e => {
    if (!e.target || e.target.id !== 'rkBandBox') return;
    BAND.open = e.target.open;
    const dt = bandDt(); if (BAND.open && dt && (BAND.dt !== dt || !BAND.st || BAND.st === 'gagal')) muatBand(dt);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && S.open && !wide()) { e.preventDefault(); closeSheet(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-sel]')) { e.preventDefault(); pick(e.target.dataset.sel); }
  });
  if (window.matchMedia) window.matchMedia('(min-width:1000px)').addEventListener('change', () => { if (DATA) { S.open = false; render(); } });
  document.addEventListener('change', e => { if (e.target.id === 'rkBu') { S.bu = e.target.value; render(); const n = $('rkBu'); if (n) n.focus({ preventScroll: true }); } else if (e.target.id === 'rdSel') { S.sel = e.target.value; S.pilih = true; render(); const n = $('rdSel'); if (n) n.focus({ preventScroll: true }); } });
  document.addEventListener('input', e => { if (e.target.id === 'rkQ') { S.q = e.target.value; S.limit = 60; renderKeepQ(); } });
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;   // satu permintaan segarkan sekaligus: klik berulang tidak menumpuk permintaan ke Apps Script
  $('refreshBtn').addEventListener('click', () => {
    if (refreshing) return; refreshing = true;
    const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
    banner(''); note('wait'); login(CODE, true, true).then(ok => { if (ok) toast('Data diperbarui'); }).finally(() => { refreshing = false; });
  });

  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
