/* Menu Dashboard Performa (dulu Kategori): analisa toko per Category Key, tampilan dan rumus mengikuti By Category v3 di Power BI.
   Data dari Apps Script ?view=kategori (pra-agregat per toko x category x brand); hitungan di assets/kat-calc.js.
   Semua teks dari Sheet lewat esc(); tidak ada innerHTML mentah dari data. Peta berkunci teks memakai Object.create(null). */
(function () {
  const LS_CODE = 'mh_code';   // sama dengan halaman lain, tanpa login ulang
  const CACHE_KEY = 'mh_kat_cache';
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, K = window.MHKat;
  const TABS = ['bycat', 'byout', 'insight', 'logika'];
  const FK = ['dt', 'sm', 'ch', 'div', 'cat', 'br'];
  const S = { basis: 'weekly', f: {}, sl: {}, slq: {}, fo: null, view: '', tab: 'bycat', open: new Set(), closed: new Set(), ro: new Set(), icat: '', store: '' };
  FK.forEach(k => { S.f[k] = new Set(); });
  let DATA = null, ROWS = [], BYTOKO = [], CODE = '', KK = null;

  async function fetchKat(code) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    const url = base + (base.includes('?') ? '&' : '?') + 'view=kategori&code=' + encodeURIComponent(code);
    let last;
    for (let i = 0; i < 4; i++) {   // Apps Script kadang membalas 404 sesaat
      try { const res = await fetch(url); if (res.ok) return (window.MHWho ? window.MHWho.set(await res.json()) : await res.json()); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
    throw last;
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
  function readCache(code) { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (c && c.code === code) return c; } catch (e) { /* salinan rusak */ } return null; }
  function writeCache(code, data) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code, data, at: Date.now() })); } catch (e) { /* penuh / mode privat */ } }

  /* ---------- filter (slicer centang, kosong = semua) ---------- */
  const has = (k, v) => !S.f[k].size || S.f[k].has(String(v));
  const tokoOk = tk => has('dt', tk.dt) && has('sm', tk.sm) && has('ch', tk.ch);
  const brOk = br => has('div', br.division) && has('cat', br.category) && has('br', br.brand);
  const items = () => ROWS.filter(p => tokoOk(p.tk) && brOk(p.br));
  const storesOn = () => { const o = []; DATA.tokos.forEach((tk, i) => { if (tokoOk(tk)) o.push(i); }); return o; };
  const itemsOf = ti => BYTOKO[ti].filter(p => brOk(p.br));
  const uniq = a => [...new Set(a)];
  const tc = v => String(v || '').replace(/[A-Za-z][A-Za-z'’]*/g, w => w === w.toUpperCase() && w.length > 2 ? w.charAt(0) + w.slice(1).toLowerCase() : w);
  const LBL = { dt: 'Distributor', sm: 'Salesman', ch: 'Channel', div: 'Division', cat: 'Category', br: 'Brand' };
  const grp = (list, key, name, unit) => { const m = new Map(); list.forEach(x => { const k = String(key(x)); m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].filter(x => x[0] !== '').map(x => ({ v: x[0], t: name(x[0]), s: x[1] + ' ' + unit })).sort((a, b) => a.t < b.t ? -1 : 1); };
  const slItems = {
    dt: () => DATA.dts.length < 2 ? [] : grp(DATA.tokos, t => t.dt, k => (DATA.dts.find(d => d.kode === k) || { nama: k }).nama, 'toko'),
    sm: () => !DATA.salesmen.length ? [] : grp(DATA.tokos.filter(t => has('dt', t.dt)), t => t.sm, k => +k < 0 ? K.NO_SM : DATA.salesmen[+k].nama + (DATA.dts.length > 1 ? ' (' + DATA.salesmen[+k].dt + ')' : ''), 'toko'),
    ch: () => grp(DATA.tokos, t => t.ch, k => k, 'toko'),
    div: () => grp(DATA.brands, b => b.division, tc, 'brand'),
    cat: () => grp(DATA.brands.filter(b => has('div', b.division)), b => b.category, tc, 'brand'),
    br: () => grp(DATA.brands.filter(b => has('div', b.division) && has('cat', b.category)), b => b.brand, tc, 'kategori'),
  };
  const CHILD = { dt: ['sm'], div: ['cat', 'br'], cat: ['br'] };
  function pangkas(k) { (CHILD[k] || []).forEach(c => { const ok = new Set(slItems[c]().map(x => x.v)); [...S.f[c]].forEach(v => { if (!ok.has(v)) S.f[c].delete(v); }); }); }
  function filtersHtml() {
    const on = FK.filter(k => S.f[k].size), open = S.fo == null ? lebar() : S.fo;
    const txt = on.length ? on.map(k => { const it = slItems[k](), one = S.f[k].size === 1 && it.find(x => S.f[k].has(x.v)); return one ? one.t : S.f[k].size + ' ' + LBL[k].toLowerCase(); }).join(', ') : 'Semua toko dan produk';
    return '<details class="kt-fd"' + (open ? ' open' : '') + '><summary><span>Filter</span><b>' + esc(txt) + '</b></summary><div class="kt-fg">' +
      FK.map(k => { const it = slItems[k](); return it.length ? window.MHSlicer.html({ id: k, label: LBL[k], items: it, sel: S.f[k], open: S.sl[k], q: S.slq[k] }) : ''; }).join('') +
      (on.length ? '<button type="button" class="btn plain sm" data-freset>Hapus filter</button>' : '') + '</div></details>';
  }
  const lebar = () => !!(window.matchMedia && window.matchMedia('(min-width:900px)').matches);
  const viewOf = () => S.view || (lebar() ? 'tabel' : 'ringkas');

  /* ---------- tabel pivot ---------- */
  function pivot(title, rowHead, rows, tot, noteTxt, stock) {
    const C = K.cols(S.basis, DATA.bulanan, stock);
    const th = C.map(c => c.sp ? '<th class="kt-sp" aria-hidden="true"></th>' : '<th scope="col">' + c.h + '</th>').join('');
    const cell = (c, m) => c.sp ? '<td class="kt-sp"></td>' : c.bar
      ? '<td class="kt-c kt-db"><i style="width:' + Math.max(0, Math.min(100, c.bar(m, tot) * 220)).toFixed(0) + '%"></i><span>' + c.v(m, tot) + '</span></td>'
      : '<td' + (c.c ? ' class="kt-c"' : '') + '>' + c.v(m, tot) + '</td>';
    const tr = r => '<tr class="kt-l' + r.lv + '"><th scope="row" class="kt-rh" style="padding-left:' + (8 + (r.lv - 1) * 16) + 'px">' +
      (r.kids ? '<button type="button" class="kt-ex" data-k="' + esc(r.key) + '" aria-expanded="' + r.open + '"><span class="kt-ar" aria-hidden="true">' + (r.open ? '▾' : '▸') + '</span><span class="kt-lbl">' + esc(r.label) + '</span></button>'
        : '<span class="kt-lbl kt-leaf">' + esc(r.label) + '</span>') + '</th>' + C.map(c => cell(c, r.m)).join('') + '</tr>';
    const total = '<tr class="kt-tot"><th scope="row" class="kt-rh"><span class="kt-lbl kt-leaf">Total</span></th>' +
      C.map(c => c.sp ? '<td class="kt-sp"></td>' : '<td' + (c.c ? ' class="kt-c"' : '') + '>' + (c.bar ? c.tot : c.v(tot, tot)) + '</td>').join('') + '</tr>';
    const tabel = viewOf() === 'tabel';
    return '<section class="card kt-card"><div class="st-h kt-ph"><h2>' + esc(title) + '</h2><div class="st-seg two" role="group" aria-label="Bentuk tampilan"><button type="button" data-view="ringkas" aria-pressed="' + !tabel + '">Ringkas</button><button type="button" data-view="tabel" aria-pressed="' + tabel + '">Tabel</button></div></div>' +
      (tabel ? '<div class="kt-pv" tabindex="0" role="region" aria-label="' + esc(title) + ', tabel dapat digeser"><table class="kt-pivot"><thead><tr><th class="kt-rh" scope="col">' + esc(rowHead) + '</th>' + th + '</tr></thead><tbody>' + rows.map(tr).join('') + total + '</tbody></table></div>'
        : '<ul class="rk-tree kt-tree">' + rows.map(x => rkRow(x, tot, C)).join('') + '</ul>') +
      (noteTxt ? '<details class="how"><summary>Cara baca</summary><p class="hint">' + esc(noteTxt) + '</p></details>' : '') + '</section>';
  }
  /* Baris ringkas: nama, growth periode sama, porsi omzet, GSV, weeks cover. Daun diketuk membuka semua angka yang ada di tabel. */
  const gTxt = v => v == null || !isFinite(v) ? '–' : (v > 0.00049 ? '+' : v < -0.00049 ? '−' : '') + K.fP(Math.abs(v));
  function rkRow(x, tot, C) {
    const p = tot.ty ? x.m.ty / tot.ty : 0, leaf = !x.kids, op = leaf ? S.ro.has('x:' + x.key) : x.open, wc = x.m.soh == null || !x.m.cs7 ? '' : x.m.soh / x.m.cs7;
    const det = leaf && op ? '<dl class="kt-dl">' + C.filter(c => !c.sp && !c.bar).map(c => '<div><dt>' + c.h + '</dt><dd>' + c.v(x.m, tot) + '</dd></div>').join('') + '</dl>' : '';
    return '<li><button type="button" class="rk-n l' + (x.lv - 1) + '" ' + (leaf ? 'data-x="' : 'data-rk="') + esc(x.key) + '" aria-expanded="' + op + '"><svg class="rk-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span class="rk-nm">' + esc(tc(x.label)) + '</span><span class="rk-pc' + (x.m.sp < -0.00049 ? ' neg' : '') + '">' + gTxt(x.m.sp) + '</span>' +
      '<span class="rk-bar" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, p * 100)).toFixed(1) + '%"></i></span><span class="rk-m">Rp ' + K.rp(x.m.ty) + ' · porsi ' + K.fP(p) + '</span><span class="rk-j">' + (wc === '' ? '' : 'stok ' + wc.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' mgg') + '</span></button>' + det + '</li>';
  }
  const unit = () => S.basis === 'weekly' ? 'minggu' : 'bulan';
  const note1 = () => 'GSV rupiah. AVG dan RR dalam rata-rata per ' + unit() + '. ' + (S.basis === 'weekly' ? 'L3W, L2W, LW' : 'L3M, L2M, LM') + ' dalam jutaan. ' +
    (DATA.bulanan ? 'Data masih bulanan: RR 13, RR 5, L3W, L2W, LW tampil "–" sampai data mingguan dimuat. ' : '') + 'Ketuk nama baris untuk membuka atau menutup.';

  /* ---------- grafik area GSV per bulan (TY vs LY) ---------- */
  function areaChart(m) {
    const el = $('ktHead'), W = Math.max(260, Math.round((el.clientWidth || 340) - 42)), H = lebar() ? 220 : 190, L = 50, Bt = 26, T = 10, R = 16;
    const cm = +DATA.cutoff.slice(5, 7) - 1, yr = DATA.cutoff.slice(0, 4);
    const mx = Math.max(...m.mty.slice(0, cm + 1), ...m.mly, 1) * 1.1;
    const x = i => L + i * (W - L - R) / 11, y = v => T + (H - T - Bt) * (1 - v / mx);
    const pts = (a, upto) => a.slice(0, upto + 1).map((v, i) => x(i).toFixed(1) + ' ' + Math.max(T, y(v)).toFixed(1));
    const line = (a, upto) => 'M' + pts(a, upto).join('L'), area = (a, upto) => line(a, upto) + 'L' + x(upto).toFixed(1) + ' ' + y(0).toFixed(1) + 'L' + x(0).toFixed(1) + ' ' + y(0).toFixed(1) + 'Z';
    const baru = +DATA.cutoff.slice(8, 10) < new Date(+yr, cm + 1, 0).getDate();
    let g = '';
    for (let k = 0; k <= 2; k++) { const v = mx * k / 2; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="kt-gl"/><text x="' + (L - 6) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end" class="kt-ax">' + (v ? K.rp(v).replace(/,\d+/, '') : '0') + '</text>'; }
    const step = (W - L - R) / 11 < 30 ? 2 : 1;
    const labels = K.BULAN.map((b, i) => i % step ? '' : '<text x="' + x(i).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle" class="kt-ax">' + b + '</text>').join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Tren GSV per bulan, ' + yr + ' dibanding ' + (yr - 1) + '">' + g + labels +
      '<path d="' + area(m.mly, 11) + '" class="kt-ar-ly"/><path d="' + line(m.mly, 11) + '" class="kt-ln-ly"/>' +
      '<path d="' + area(m.mty, cm) + '" class="kt-ar-ty"/>' + (baru && cm ? '<path d="' + line(m.mty, cm - 1) + '" class="kt-ln-ty"/><path d="M' + pts(m.mty, cm).slice(-2).join('L') + '" class="kt-ln-ty kt-jl"/>' : '<path d="' + line(m.mty, cm) + '" class="kt-ln-ty"/>') + '<circle cx="' + x(cm).toFixed(1) + '" cy="' + Math.max(T, y(m.mty[cm])).toFixed(1) + '" r="4" class="kt-dot"/></svg>' +
      '<div class="kt-legend"><span><i class="kt-sw-ty"></i>' + yr + '</span><span><i class="kt-sw-ly"></i>' + (yr - 1) + '</span>' + (DATA.bulanan || !baru ? '' : '<span>' + esc(K.BULAN[cm]) + ' ' + yr + ' baru sampai ' + (+DATA.cutoff.slice(8, 10)) + '</span>') + '</div>';
  }


  /* ---------- panel ---------- */
  function noToko() { return '<section class="card kt-card"><p class="kt-empty">Tidak ada toko pada filter ini. Ubah distributor, salesman, atau channel.</p></section>'; }
  /** SOH karton dari stok gudang DT (filter distributor dan Division/Category/Brand), p = jalur baris [div, cat, brand]. null bila stok belum ada. */
  function soh(p) {
    const st = DATA.stok; if (!st || !st.rows.length) return null;
    const want = ['div', 'cat', 'br'];
    return st.rows.reduce((n, r) => {
      if (!has('dt', r[0])) return n;
      for (let i = 0; i < 3; i++) { if (!has(want[i], r[i + 1])) return n; if (p && p[i] !== undefined && r[i + 1] !== p[i]) return n; }
      return n + r[4];
    }, 0);
  }
  function stokNote() {
    const st = DATA.stok; if (!st || !st.rows.length) return 'Stok gudang belum ada (upload stok harian di aplikasi SBA). ';
    const tgl = DATA.dts.filter(d => st.tanggal[d.kode] && has('dt', d.kode)).map(d => d.nama + ' ' + K.dateLabel(st.tanggal[d.kode])).join(', ');
    return 'SOH = stok gudang DT dalam karton (' + tgl + '), tidak ikut filter salesman dan channel. RR in CS dari 3 bulan terakhir. W.C dalam minggu, dihitung dari penjualan toko LMT saja. ';
  }
  function pBycat() {
    const its = items(), tot = K.M(its, S.basis, KK), rows = K.rowsCategory(its, S.basis, KK, viewOf() === 'tabel' ? S.open : S.ro);
    rows.forEach(r => { r.m.soh = soh(r.p); }); tot.soh = soh(null);
    return pivot('Per kategori', 'Division / Category / Brand', rows, tot, 'Persen = growth terhadap periode sama tahun lalu. Garis = porsi omzet. ' + stokNote() + note1(), true);
  }
  function pByout() {
    const its = items(), tot = K.M(its, S.basis, KK);
    const tutup = viewOf() === 'tabel' ? S.closed : new Set(uniq(its.map(p => 's:' + p.tk.sm)).filter(k => !S.ro.has(k)));
    return pivot('Per toko', 'Salesman / Outlet', K.rowsOutlet(its, DATA.salesmen, S.basis, KK, tutup), tot, 'Persen = growth terhadap periode sama tahun lalu. Pilih Division, Category, atau Brand di Filter untuk melihat toko pada kategori itu. ' + note1());
  }
  const smName = tk => tk.sm >= 0 ? DATA.salesmen[tk.sm].nama : K.NO_SM;
  function pInsight() {
    const st = storesOn(); if (!st.length) return noToko();
    const cats = uniq(DATA.brands.filter(brOk).map(b => b.category)).sort();
    if (!cats.length) return noToko();
    if (cats.indexOf(S.icat) < 0) S.icat = cats[0];
    const r = K.insight(st, itemsOf, S.icat, S.basis, KK, DATA.tokos);
    const li = (x, right) => '<li class="bk-row"><div><span class="bk-i"><b>' + esc(x.tk.nama) + '</b><small>' + esc(smName(x.tk)) + ' · ' + esc(tc(x.tk.ch)) + '</small></span><span class="bk-s">' + right + '</span></div></li>';
    const list = (arr, fn, kosong) => arr.length ? '<ul class="bk-list">' + arr.map(fn).join('') + '</ul>' : '<p class="kt-empty">' + kosong + '</p>';
    const pen = Math.round(r.penetrasi * 100), jdl = (t, p) => '<div class="st-h"><h2>' + t + '</h2><p>' + p + '</p></div>';
    return '<section class="card kt-card"><div class="chips kt-cs" role="group" aria-label="Kategori">' + cats.map(c => '<button type="button" data-pc="' + esc(c) + '" aria-pressed="' + (c === S.icat) + '">' + esc(tc(c)) + '</button>').join('') + '</div>' +
      '<p class="st-big"><b>' + pen + '%</b><span>toko aktif membeli ' + esc(tc(S.icat)) + '<small >' + r.buyers + ' dari ' + r.aktif + ' toko, 3 bulan terakhir. Growth rata-rata tahun lalu ' + gTxt(r.tot.a2a) + '.</small></span></p><div class="tg-bar" aria-hidden="true"><i style="width:' + pen + '%"></i></div></section>' +
      '<div class="kt-row2"><section class="card kt-card">' + jdl('Perlu dikejar', 'Berhenti beli 3 bulan terakhir, atau turun lebih dari 20%') + list(r.turun, x => li(x, x.m.l3 === 0 ? '<em class="neg">Berhenti beli</em>' : '<em class="neg">' + gTxt(x.m.sp) + '</em>'), 'Tidak ada') + '</section>' +
      '<section class="card kt-card">' + jdl('Peluang tambah toko', 'Belum pernah beli. Angka = perkiraan per ' + unit() + ' dari toko sejenis') + list(r.pel, x => li(x, 'Rp ' + K.rp(x.pot)), 'Semua toko aktif sudah pernah beli') + '</section></div>' +
      (r.naik.length ? '<section class="card kt-card">' + jdl('Toko yang naik', 'Naik lebih dari 20%') + list(r.naik, x => li(x, gTxt(x.m.sp)), '') + '</section>' : '') + pToko(st, cats);
  }
  function pToko(st, cats) {
    if (st.indexOf(+S.store) < 0 || S.store === '') S.store = String(st[0]);
    const ti = +S.store, tk = DATA.tokos[ti], c = K.composition(st, itemsOf, ti, cats, S.basis, KK, DATA.tokos);
    const tag = { aktif: ['kt-tup', 'Aktif'], bawah: ['kt-twarn', 'Di bawah rata-rata'], berhenti: ['kt-tdown', 'Berhenti'], belum: ['', 'Belum pernah'] };
    return '<section class="card kt-card"><div class="st-h"><h2>Komposisi satu toko</h2><p>' + esc(smName(tk)) + ', dibanding rata-rata ' + c.peers + ' toko ' + esc(tc(tk.ch)) + ' lain</p></div><label class="kt-f kt-wide" for="ktStore"><span class="sr-only">Pilih toko</span><select id="ktStore">' +
      st.map(i => '<option value="' + i + '"' + (i === ti ? ' selected' : '') + '>' + esc(DATA.tokos[i].nama) + (DATA.dts.length > 1 ? ' (' + esc(DATA.tokos[i].dt) + ')' : '') + '</option>').join('') + '</select></label>' +
      '<ul class="rk-tree">' + c.rows.map(r => '<li><div class="rk-n l1 kt-nc"><span class="rk-nm">' + esc(tc(r.cat)) + '</span><span class="rk-pc">' + K.fP(r.mix) + '</span><span class="rk-bar kt-cmp" aria-hidden="true"><i style="width:' + Math.min(100, r.mix * 100).toFixed(1) + '%"></i><u style="left:' + Math.min(100, r.pm * 100).toFixed(1) + '%"></u></span><span class="rk-m">Rp ' + K.rp(r.m.ty) + ' · toko lain ' + K.fP(r.pm) + '</span><span class="rk-j' + (r.status === 'berhenti' ? ' ada' : '') + '">' + tag[r.status][1] + '</span></div></li>').join('') + '</ul><p class="tg-l">Garis tegak = rata-rata toko sejenis</p></section>';
  }
  function pLogika() {
    const dl = [
      ['ABS YTD TY', DATA.bulanan ? 'GSV 1 Jan sampai cutoff. Data masih bulanan: cutoff = akhir bulan penuh terakhir yang dimuat.' : 'GSV 1 Jan sampai cutoff. Cutoff = hari Minggu terakhir pada atau sebelum tanggal data terakhir.'],
      ['ABS YTD LY, ABS FY LY', 'GSV tahun lalu pada rentang hari yang sama (cutoff dikurangi 364 hari), dan GSV satu tahun penuh tahun lalu.'],
      ['Contr TY, Contr LY', 'Nilai baris dibagi total semua baris, jadi porsi terhadap total filter.'],
      ['AVG YTD TY, AVG SP LY, AVG FY LY', 'GSV dibagi jumlah hari, dikali hari basis: 7 untuk Weekly, 365/12 untuk Monthly.'],
      ['Growth SP, Growth A2A', 'AVG YTD TY dibagi AVG SP LY, dan dibagi AVG FY LY, masing-masing dikurangi 1. Kosong bila pembanding 0.'],
      ['RR 13, RR 5', 'GSV 91 hari (35 hari untuk RR 5) terakhir dibagi 13 (5), dibagi 7, dikali hari basis.'],
      ['L3W, L2W, LW / L3M, L2M, LM', 'GSV per minggu penuh terakhir, atau per bulan penuh terakhir, dalam jutaan.'],
      ['Toko aktif, penetrasi', 'Toko dengan GSV lebih dari 0 sejak awal bulan ke-3 terakhir (Active Outlet L3M). Penetrasi kategori = toko aktif yang beli kategori itu dibagi toko aktif.'],
      ['Perlu dikejar, Peluang', 'Aturan tambahan, belum ada di Power BI. Berhenti beli: pernah beli, GSV 3 bulan terakhir 0. Peluang: toko aktif yang belum pernah beli kategori itu; perkiraan = median RR 13 toko sejenis yang sudah beli.'],
    ];
    const c = DATA.catatan || {}, cat = [];
    if (c.tanggalRusak) cat.push(c.tanggalRusak + ' baris dengan tanggal atau periode rusak dibuang');
    if (c.gsvRusak) cat.push(c.gsvRusak + ' baris dengan GSV bukan angka dibuang');
    if (c.tokoTakDikenal) cat.push(c.tokoTakDikenal + ' baris dengan toko yang tidak ada di GS_TOKO dibuang');
    if (c.mingguLintasBulan) cat.push(c.mingguLintasBulan + ' baris minggu melintasi bulan atau cutoff dibuang');
    if (c.lewatCutoff) cat.push(c.lewatCutoff + ' baris minggu setelah cutoff diabaikan');
    if (c.skuTanpaKategori) cat.push(c.skuTanpaKategori + ' SKU stok belum dipetakan ke kategori (dijumlah ke Tanpa kategori)');
    if (c.salesmanTidakTersedia && c.salesmanTidakTersedia.length) cat.push('Salesman tidak tersedia untuk DT ' + c.salesmanTidakTersedia.map(esc).join(', '));
    return '<section class="card kt-card kt-logic"><h2>Rumus, sama dengan Power BI</h2><p class="hint">Nama kolom mengikuti tabel Formula di Dashboard Banupa 2026.</p><dl>' +
      dl.map(x => '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>').join('') + '</dl></section>' +
      '<section class="card kt-card kt-logic"><h2>Data yang dibutuhkan</h2><p class="hint">Tiga tab di Sheet pusat, diisi tiap minggu dari ekspor Power BI: GS_KAT_BULAN, GS_KAT_MINGGU, GS_KAT_PRODUK. Format lengkap ada di berkas docs/format-data-kategori.md di repositori.</p>' +
      (DATA.bulanan ? '<p class="hint">Saat ini hanya data bulanan yang dimuat. RR 13, RR 5, L3W, L2W, dan LW butuh tab GS_KAT_MINGGU.</p>' : '') +
      '<p class="hint">Data sampai ' + esc(K.dateLabel(DATA.dataUntil)) + ', cutoff ' + esc(K.dateLabel(DATA.cutoff)) + ', pembanding tahun lalu sampai ' + esc(K.dateLabel(DATA.lyEnd)) + '.</p>' +
      (cat.length ? '<h3>Catatan data</h3><ul class="kt-notes">' + cat.map(t => '<li>' + t + '</li>').join('') + '</ul>' : '<p class="hint">Tidak ada catatan data.</p>') + '</section>';
  }

  /* ---------- kepala dan render ---------- */
  function headHtml() {
    const w = S.basis === 'weekly', st = storesOn(), tot = K.M(items(), S.basis, KK), rr = tot.rr13 == null ? tot.rr3m : tot.rr13;
    return '<p class="st-big"><b' + (tot.sp < -0.00049 ? ' class="neg"' : '') + '>' + gTxt(tot.sp) + '</b><span>dibanding periode sama tahun lalu<small>Rp ' + K.rp(tot.ty) + ' dari Rp ' + K.rp(tot.ly) + '</small></span></p><p class="kt-note">' + st.length + ' toko, sampai ' + esc(K.dateLabel(DATA.cutoff)) + '. Rata-rata per ' + unit() + ' Rp ' + K.rp(tot.avgTY) + ', ' + (DATA.bulanan ? '3 bulan' : '13 minggu') + ' terakhir Rp ' + K.rp(rr) + '.</p>' + areaChart(tot) +
      '<div class="st-seg two" role="group" aria-label="Basis perhitungan"><button type="button" data-basis="weekly" aria-pressed="' + w + '">Per minggu</button><button type="button" data-basis="monthly" aria-pressed="' + !w + '">Per bulan</button></div>';
  }
  function setTabs() { TABS.forEach(t => { const b = $('kt-t-' + t); b.setAttribute('aria-selected', String(t === S.tab)); b.tabIndex = t === S.tab ? 0 : -1; }); $('ktPanel').setAttribute('aria-labelledby', 'kt-t-' + S.tab); }
  function render() {
    if (!DATA) return;
    const p = $('ktPanel'), sc = p.querySelector('.kt-pv'), keep = sc ? [sc.scrollLeft, sc.scrollTop] : null;
    $('ktHead').hidden = $('ktFilters').hidden = S.tab === 'logika';
    if (S.tab !== 'logika') $('ktHead').innerHTML = headHtml();
    $('ktFilters').innerHTML = filtersHtml();
    setTabs();
    if (!storesOn().length && S.tab !== 'logika') p.innerHTML = noToko();
    else p.innerHTML = S.tab === 'bycat' ? pBycat() : S.tab === 'byout' ? pByout() : S.tab === 'insight' ? pInsight() : pLogika();
    const nsc = p.querySelector('.kt-pv'); if (keep && nsc) { nsc.scrollLeft = keep[0]; nsc.scrollTop = keep[1]; }
  }
  function go(t, focus) {
    S.tab = TABS.includes(t) ? t : 'bycat';
    try { history.replaceState(null, '', '#' + S.tab); } catch (e) { /* tanpa riwayat */ }
    render(); if (focus) $('kt-t-' + S.tab).focus();
  }
  function empty(d) {
    DATA = null;
    $('ktHead').hidden = false;
    $('ktHead').innerHTML = '<p class="kt-empty">Belum ada data kategori</p>';
    $('ktFilters').innerHTML = ''; $('ktTabs').hidden = true;
    $('ktPanel').innerHTML = '<section class="card kt-card"><h2>Data Kategori belum diisi</h2><p class="hint">' + esc(d.message || 'Isi tab GS_KAT_BULAN, GS_KAT_MINGGU, dan GS_KAT_PRODUK di Sheet pusat.') + '</p>' +
      '<p class="hint">Tab yang harus diisi: ' + esc((d.tab || ['GS_KAT_BULAN', 'GS_KAT_MINGGU']).join(', ')) + '. Format kolom ada di berkas docs/format-data-kategori.md di repositori. Isi lewat ekspor Power BI tiap minggu.</p></section>';
    $('ktFilters').hidden = true;
    window.MHFresh.set({ info: null });
  }

  function enter(d, code) {
    DATA = d; CODE = code;
    try { localStorage.setItem(LS_CODE, code); } catch (e) { /* mode privat */ }
    KK = { hkTy: d.hkTy, hkLy: d.hkLy, bulanan: !!d.bulanan, d3: K.days3(d.cutoff) };
    if (d.bulanan && !enter.done) S.basis = 'monthly';   // data bulanan: kolom L3M, L2M, LM terisi
    enter.done = true;
    ROWS = K.expand(d); BYTOKO = d.tokos.map(() => []); ROWS.forEach(p => { BYTOKO[p.t].push(p); });
    // data baru: nomor salesman bisa bergeser dan pilihan bisa hilang, jadi buang pilihan yang tidak ada lagi
    const sj = JSON.stringify(d.salesmen); if (enter.sj && enter.sj !== sj) S.f.sm.clear(); enter.sj = sj;
    FK.forEach(k => { const ok = new Set(slItems[k]().map(x => x.v)); [...S.f[k]].forEach(v => { if (!ok.has(v)) S.f[k].delete(v); }); });
    S.open = new Set(uniq(d.brands.map(b => 'd:' + b.division)));
    $('ktTabs').hidden = false; $('ktFilters').hidden = false;
    window.MHFresh.set({ info: window.MHFresh.status(d.dataUntil, { label: 'Data Dashboard Performa', stale: d.bulanan ? 38 : 8 }) });   // data bulanan wajar tertinggal sampai sekitar seminggu setelah akhir bulan (bulan tutup terakhir harus sudah masuk)
    $('csSub').textContent = d.dts.length === 1 ? d.dts[0].nama : '';
    window.MHBoot.done();
    $('loginScreen').hidden = true; $('appScreen').hidden = false;
    const h = (location.hash || '').slice(1); S.tab = TABS.includes(h) ? h : S.tab;
    render();
  }
  async function login(code, silent, noCache) {
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    let c = silent && !noCache ? readCache(code) : null;
    const dropBad = () => { c = null; DATA = null; try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } $('appScreen').hidden = true; $('loginScreen').hidden = false; };
    if (c && c.data && c.data.mode === 'kategori') { try { enter(c.data, code); note('wait'); } catch (e) { dropBad(); } }
    try {
      const d = window.MHUtil.needObj(await fetchKat(code));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error === 'no_data') {
        try { localStorage.setItem(LS_CODE, code); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ }
        CODE = code; empty(d); window.MHBoot.done(); $('loginScreen').hidden = true; $('appScreen').hidden = false; banner(''); note('done'); return true;
      }
      if (d.error) { if (c) { note('off'); banner('Gagal memperbarui (' + (d.message || d.error) + '), ini data tersimpan.'); } else problem('Server Apps Script bermasalah: ' + (d.message || d.error), silent, false); return false; }
      if (d.mode !== 'kategori') { problem('API belum diperbarui. Deploy ulang Apps Script.', silent, false); return false; }
      writeCache(code, d); enter(d, code); banner(''); note('done');
      return true;
    } catch (err) {
      if (c || DATA) { note('off'); banner('Gagal memperbarui, ini data tersimpan. Ketuk muat ulang untuk coba lagi.'); return false; }
      problem(err.bad ? err.message : 'Tidak bisa terhubung ke Apps Script (' + err.message + ').', silent, false);
      return false;
    }
  }

  /* ---------- peristiwa ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const tab = t.closest('[data-tab]'); if (tab && tab.closest('#ktTabs')) { go(tab.dataset.tab); return; }
    const bs = t.closest('[data-basis]'); if (bs) { S.basis = bs.dataset.basis; render(); return; }
    const vw = t.closest('[data-view]'); if (vw) { S.view = vw.dataset.view; render(); const n = document.querySelector('[data-view="' + S.view + '"]'); if (n) n.focus({ preventScroll: true }); return; }
    const rk = t.closest('#ktPanel [data-rk],#ktPanel [data-x]'); if (rk) { const k = rk.dataset.rk || 'x:' + rk.dataset.x; S.ro.has(k) ? S.ro.delete(k) : S.ro.add(k); $('ktPanel').innerHTML = S.tab === 'byout' ? pByout() : pBycat(); const n = [...document.querySelectorAll('#ktPanel .rk-n')].find(x => (x.dataset.rk || 'x:' + x.dataset.x) === k); if (n) n.focus({ preventScroll: true }); return; }
    if (t.closest('[data-freset]')) { FK.forEach(k => S.f[k].clear()); render(); return; }
    if (t.closest('.kt-fd>summary')) { S.fo = !t.closest('.kt-fd').open; return; }
    const ex = t.closest('.kt-ex');
    if (ex) { const k = ex.dataset.k, set = S.tab === 'bycat' ? S.open : S.closed; set.has(k) ? set.delete(k) : set.add(k); render(); const n = [...document.querySelectorAll('.kt-ex')].find(x => x.dataset.k === k); if (n) n.focus(); return; }
    const pc = t.closest('[data-pc]'); if (pc) { S.icat = pc.dataset.pc; render(); const n = [...document.querySelectorAll('[data-pc]')].find(x => x.dataset.pc === S.icat); if (n) n.focus(); return; }
    $('syncPop').hidden = true;
  });
  document.addEventListener('change', e => {
    const id = e.target.id;
    if (id === 'ktStore') { S.store = e.target.value; render(); const n = $('ktStore'); if (n) n.focus(); }
  });
  $('ktTabs').addEventListener('keydown', e => {   // panah kiri/kanan antar tab (pola tablist)
    const i = TABS.indexOf(S.tab); let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % TABS.length; else if (e.key === 'ArrowLeft') n = (i + TABS.length - 1) % TABS.length; else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = TABS.length - 1;
    if (n >= 0) { e.preventDefault(); go(TABS[n], true); }
  });
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (DATA && TABS.includes(h) && h !== S.tab) go(h); });
  let rz = 0, rw = innerWidth; window.addEventListener('resize', () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(rz); rz = setTimeout(() => { if (DATA) render(); }, 200); });
  window.MHSlicer.bind($('ktFilters'), { sel: k => S.f[k], items: k => slItems[k](), open: S.sl, q: S.slq, change: k => { pangkas(k); render(); } });

  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;   // satu permintaan segarkan sekaligus
  $('refreshBtn').addEventListener('click', () => {
    if (refreshing) return; refreshing = true;
    const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
    banner(''); note('wait'); login(CODE, true, true).then(ok => { if (ok) toast('Data diperbarui'); }).finally(() => { refreshing = false; });
  });

  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
