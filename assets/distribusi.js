/* Halaman Distribusi SKU (distribusi.html): distribusi tiap SKU per toko, stok DT dan intransit, brief taktis (pusat menambah dan mengubah).
   Data dari Apps Script ?view=taktis; hitungan di assets/distribusi-calc.js. Brief ditulis lewat foto-server (simpanTaktis, hapusTaktis).
   Semua teks dari Sheet lewat esc(). Daftar toko per SKU digambar saat dibuka supaya halaman tetap ringan. */
(function () {
  const LS_CODE = 'mh_code', $ = id => document.getElementById(id), esc = window.MHUtil.esc, C = window.MHDist, KC = window.MHKunjCalc;
  const BL = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? (+m[3]) + ' ' + BL[+m[2]] + ' ' + m[1] : ''; };
  const tglP = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? (+m[3]) + ' ' + BL[+m[2]] : ''; };
  const nf = new Intl.NumberFormat('id-ID'), nf1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  const HARI = { Monday: 'Senin', Tuesday: 'Selasa', Wednesday: 'Rabu', Thursday: 'Kamis', Friday: 'Jumat', Saturday: 'Sabtu', Sunday: 'Minggu' };
  const S = { brief: '', f: { dt: new Set(), g: new Set(), sm: new Set() }, sl: {}, slq: {}, edit: null, hapus: false, buka: new Set(), simpan: false };
  let D = null, CODE = '', VIEW = null;

  const base = () => (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
  async function ambil(code) {
    const url = base() + (base().includes('?') ? '&' : '?') + 'view=taktis&code=' + encodeURIComponent(code);
    let last;
    for (let i = 0; i < 4; i++) {   // Apps Script kadang membalas 404 sesaat
      try { const res = await fetch(url); if (res.ok) return (window.MHWho ? window.MHWho.set(await res.json()) : await res.json()); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
    throw last;
  }
  const banner = txt => { const b = $('dsBanner'); b.hidden = !txt; b.textContent = txt || ''; };
  const note = kind => { const F = window.MHFresh; if (kind === 'wait') F.set({ fetch: 'wait', text: 'Memperbarui…' }); else if (kind === 'off') F.set({ fetch: 'off' }); else F.set({ fetch: 'ok', at: kind === 'done' ? Date.now() : 0 }); };
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600); };
  const loginErr = msg => { $('loginErr').textContent = msg; $('loginBtn').disabled = false; $('loginBtn').textContent = 'Masuk'; };
  function problem(msg, silent, badCode) {
    if (!silent) { loginErr(msg); return; }
    if (badCode) { $('appScreen').hidden = true; $('loginScreen').hidden = false; window.MHBoot.invalid(msg); } else window.MHBoot.fail(msg);
  }
  const pusat = () => !!D && D.peran === 'pusat';

  /* ---------- hitungan tampilan ---------- */
  const briefAktif = () => (D.briefs.find(b => b.id === S.brief) || D.briefs[0] || null);
  function hitung() {
    const b = briefAktif(); if (!b) return null;
    const hasil = D.hasil[b.id] || {}, nama = {}; D.dts.forEach(x => { nama[x.kode] = x.nama; });
    const kode = D.dts.map(x => x.kode).filter(k => hasil[k] && !hasil[k].error && (!S.f.dt.size || S.f.dt.has(k)));
    const saring = { g: [...S.f.g], sm: [...S.f.sm] }, perDt = {};
    kode.forEach(k => { perDt[k] = C.ringkas(hasil[k], b, saring); });
    return { b, hasil, nama, kode, perDt, total: C.gabungDt(perDt, nama, b), pil: C.pilihan(hasil) };
  }
  function stokItem(v, it) {
    let ctn = 0, itCtn = 0, eta = '', ada = false, lapor = false;
    v.kode.forEach(k => {
      const st = D.stok[k]; if (!st || !KC) return; lapor = true;
      const kd = v.perDt[k] && v.perDt[k].item.find(x => x.kode === it.kode); if (!kd) return;
      const r = KC.stokBp(st, { x: kd.sku || [] }); if (!r || !r.x) return;
      if (r.x.ada) ada = true; ctn += r.x.skus.reduce((a, z) => a + z.ctn, 0); itCtn += r.x.itCtn; if (r.x.itEta && (!eta || r.x.itEta < eta)) eta = r.x.itEta;
    });
    return { ada, lapor, ctn, itCtn, eta };
  }

  /* ---------- tampilan ---------- */
  function headHtml(v) {
    if (!D.briefs.length) return '<h2>Belum ada brief</h2><p class="hint">' + (pusat() ? 'Tambahkan brief taktis: nama, periode, dan daftar kode SKU.' : 'Pusat belum menambahkan brief.') + '</p>' + (pusat() ? '<button type="button" class="btn main" data-ed="baru">Brief baru</button>' : '');
    const b = v.b, cat = v.total ? C.catatanSumber(v.total.sumber) : '';
    const sd = v.kode.map(k => ({ n: v.nama[k] || k, t: (v.hasil[k] || {}).sampai })).filter(x => x.t), sama = sd.every(x => x.t === sd[0].t);
    const data = !sd.length ? '' : 'Data extract s.d. ' + (sama ? tgl(sd[0].t) : sd.map(x => x.n + ' ' + tgl(x.t)).join(', '));
    return '<div class="ds-top"><label class="ds-sel"><span>Brief</span><select id="dsBrief" aria-label="Pilih brief">' + D.briefs.map(x => '<option value="' + esc(x.id) + '"' + (x.id === b.id ? ' selected' : '') + '>' + esc(x.nama) + '</option>').join('') + '</select></label>' +
      (pusat() ? '<div class="ds-act"><button type="button" class="btn plain sm" data-ed="baru">Brief baru</button><button type="button" class="btn plain sm" data-ed="ubah">Ubah</button></div>' : '') + '</div>' +
      '<p class="ds-per">' + esc(tgl(b.mulai)) + ' sampai ' + esc(tgl(b.selesai)) + ' · target distribusi ' + nf.format(b.target_pct) + '% toko' + (b.catatan ? ' · ' + esc(b.catatan) : '') + '</p>' +
      (data ? '<p class="hint ds-sd">' + esc(data) + '</p>' : '') + (cat ? '<p class="hint">' + esc(cat) + '</p>' : '') +
      (v.total && v.total.tidakCocok.length ? '<p class="td-warn">Kode tidak ditemukan di Master Produk: ' + v.total.tidakCocok.map(esc).join(', ') + '. Kode itu tidak dihitung.</p>' : '');
  }
  function filterHtml(v) {
    const sl = window.MHSlicer.html, its = { dt: D.dts.map(x => ({ v: x.kode, t: x.nama })), g: v.pil.g.map(x => ({ v: x, t: C.LBL_GRUP[x] || x })), sm: v.pil.sm.map(x => ({ v: x, t: x })) };
    const LBL = { dt: 'Distributor', g: 'Channel', sm: 'Salesman' }, ks = ['dt', 'g', 'sm'].filter(k => its[k].length > (k === 'dt' ? 1 : 0));
    return '<div class="po-fbar">' + ks.map(k => sl({ id: k, label: LBL[k], items: its[k], sel: S.f[k], open: S.sl[k], q: S.slq[k] })).join('') + '</div>' + (ks.some(k => S.f[k].size) ? '<button type="button" class="btn plain sm" data-freset>Hapus filter</button>' : '');
  }
  const tokoLi = (t, dt) => '<li><b>' + esc(t.nama) + '</b><small>' + esc([dt ? t.dt : '', HARI[t.pjp] || t.pjp, t.ch, t.bulan ? t.bulan.map(b => BL[+b.slice(5, 7)]).join(' dan ') : ''].filter(Boolean).join(' · ')) + '</small></li>';
  function daftarHtml(list, banyakDt) {
    const by = new Map(); list.forEach(t => { const k = t.sm || 'Tanpa salesman'; if (!by.has(k)) by.set(k, []); by.get(k).push(t); });
    return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([k, l]) => '<h4>' + esc(k) + ' <span>' + nf.format(l.length) + '</span></h4><ul class="ds-ls">' + l.map(t => tokoLi(t, banyakDt)).join('') + '</ul>').join('') || '<p class="hint">Tidak ada.</p>';
  }
  function kartuHtml(v, it) {
    const b = v.b, tg = b.target_pct, ok = it.kurang === 0 && it.pct !== null, st = stokItem(v, it), banyak = v.kode.length > 1, bulan = v.total.bulan;
    const perDtHtml = banyak ? '<details class="ds-d" data-j="dt"><summary>Per DT</summary><div class="ds-pd">' + v.kode.map(k => { const y = v.perDt[k] && v.perDt[k].item.find(x => x.kode === it.kode); return y ? '<p><b>' + esc(v.nama[k] || k) + '</b><span>' + nf.format(y.gabung) + ' dari ' + nf.format(v.perDt[k].target) + ' toko (' + (y.pct === null ? '-' : y.pct + '%') + ')' + (y.kurang ? ', kurang ' + nf.format(y.kurang) : '') + '</span></p>' : ''; }).join('') + '</div></details>' : '';
    return '<article class="card ds-sku" data-k="' + esc(it.kode) + '"><div class="ds-h"><div><b>' + esc(it.nama) + '</b><small>' + esc(it.kode) + (it.barcode && it.barcode !== it.kode ? ' · barcode ' + esc(it.barcode) : '') + '</small></div><span class="ds-p ' + (ok ? 'ok' : 'warn') + '">' + (it.pct === null ? '-' : it.pct + '%') + '</span></div>' +
      '<div class="ds-bar" role="img" aria-label="Distribusi ' + (it.pct || 0) + ' persen dari target ' + tg + ' persen"><i style="width:' + Math.min(100, it.pct || 0) + '%"></i><u style="left:' + Math.min(100, tg) + '%"></u></div>' +
      '<p class="ds-n"><b>' + nf.format(it.gabung) + '</b> dari ' + nf.format(v.total.target) + ' toko' + (bulan.length > 1 ? ' (' + bulan.map((m, j) => C.namaBulan(m).slice(0, 3) + ' ' + nf.format(it.beli[j])).join(' · ') + ')' : '') + '</p>' +
      '<p class="ds-k' + (ok ? ' ok' : '') + '">' + (ok ? 'Target ' + tg + '% tercapai' : 'Kurang <b>' + nf.format(it.kurang) + '</b> toko ke target ' + tg + '% (' + nf.format(it.perlu) + ' toko)') + '</p>' +
      '<p class="ds-s">' + (!st.lapor ? 'Stok DT belum diunggah' : st.ada ? 'Stok DT ' + nf1.format(st.ctn) + ' karton' : 'Stok DT kosong') + (st.itCtn > 0 ? ' · Intransit ' + nf1.format(st.itCtn) + ' karton, ETA ' + esc(st.eta ? tglP(st.eta) : 'belum ada') : '') + '</p>' + perDtHtml +
      '<details class="ds-d" data-j="belum"' + (S.buka.has(it.kode + '|belum') ? ' open' : '') + '><summary>Belum beli (' + nf.format(it.belum.length) + ')</summary><div class="ds-lb"></div></details>' +
      '<details class="ds-d" data-j="sudah"' + (S.buka.has(it.kode + '|sudah') ? ' open' : '') + '><summary>Sudah beli (' + nf.format(it.sudah.length) + ')</summary><div class="ds-lb"></div></details></article>';
  }
  function editorHtml() {
    const e = S.edit, kode = (e.kode || []).join('\n');
    return '<form class="card ds-ed" id="dsForm" novalidate><h2>' + (e.id ? 'Ubah brief' : 'Brief baru') + '</h2>' +
      '<label class="ds-f"><span>Nama brief</span><input id="edNama" maxlength="80" value="' + esc(e.nama || '') + '" autocomplete="off"></label>' +
      '<div class="ds-2"><label class="ds-f"><span>Mulai</span><input type="date" id="edMulai" value="' + esc(e.mulai || '') + '"></label><label class="ds-f"><span>Berakhir</span><input type="date" id="edSelesai" value="' + esc(e.selesai || '') + '"></label></div>' +
      '<label class="ds-f"><span>Target distribusi (% toko)</span><input type="number" id="edPct" min="1" max="100" step="1" inputmode="numeric" value="' + esc(String(e.target_pct || 90)) + '"></label>' +
      '<label class="ds-f"><span>Catatan (opsional)</span><input id="edCat" maxlength="300" value="' + esc(e.catatan || '') + '" autocomplete="off"></label>' +
      '<label class="ds-f"><span>Kode SKU (satu per baris: SKUCode, parent SKU, barcode, parent barcode, atau LEVEL-9)</span><textarea id="edKode" rows="6" spellcheck="false" autocapitalize="off">' + esc(kode) + '</textarea></label>' +
      '<label class="btn plain ds-up"><span>Unggah berkas CSV atau TXT</span><input type="file" id="edFile" accept=".csv,.txt,text/csv,text/plain"></label>' +
      '<p class="hint" id="edInfo"></p><p class="lg-err" id="edErr" role="alert"></p>' +
      '<div class="ds-ea"><button type="submit" class="btn main" id="edSimpan">Simpan</button><button type="button" class="btn plain" data-ed="batal">Batal</button>' + (e.id ? '<button type="button" class="btn plain ds-hps" data-ed="hapus">Hapus brief</button>' : '') + '</div>' +
      (S.hapus ? '<div class="kj-hps kj-hps2" role="alertdialog"><p><b>Hapus brief ini?</b> Brief dan daftar kodenya hilang dan tidak bisa dibatalkan.</p><div><button type="button" class="btn kj-del" data-ed="hapusya">Ya, hapus</button><button type="button" class="btn plain" data-ed="hapusbatal">Batal</button></div></div>' : '') + '</form>';
  }

  function render() {
    if (!D) return;
    const v = hitung(); VIEW = v;
    $('dsHead').innerHTML = headHtml(v);
    $('dsFilters').hidden = !v || !D.briefs.length;
    if (v) $('dsFilters').innerHTML = filterHtml(v);
    $('dsEditor').hidden = !S.edit; if (S.edit) $('dsEditor').innerHTML = editorHtml(); else $('dsEditor').innerHTML = '';
    if (!v) { $('dsList').innerHTML = ''; return; }
    const gal = Object.keys(D.galat || {}).map(k => '<p class="td-warn">' + esc(v.nama[k] || k) + ': gagal dibaca (' + esc(D.galat[k]) + ').</p>').join('');
    const tanpa = D.dts.filter(x => !v.hasil[x.kode] && !D.galat[x.kode]).length;
    $('dsList').innerHTML = gal + (!v.total ? '<section class="card"><div class="empty">Belum ada data untuk brief ini.</div></section>' : !v.total.item.length ? '<section class="card"><div class="empty">Tidak ada kode SKU yang cocok dengan Master Produk.</div></section>'
      : !v.total.target ? '<section class="card"><div class="empty">Tidak ada toko pada saringan ini.</div></section>' : v.total.item.map(it => kartuHtml(v, it)).join('')) + (tanpa ? '' : '');
    S.buka.forEach(k => { const [kd, j] = k.split('|'), el = document.querySelector('.ds-sku[data-k="' + (window.CSS && CSS.escape ? CSS.escape(kd) : kd) + '"] details[data-j="' + j + '"]'); if (el) isiDaftar(el); });
  }
  function isiDaftar(det) {
    const kd = det.closest('.ds-sku').dataset.k, j = det.dataset.j, it = VIEW && VIEW.total && VIEW.total.item.find(x => x.kode === kd), box = det.querySelector('.ds-lb');
    if (!it || !box || j === 'dt') return;
    box.innerHTML = daftarHtml(j === 'belum' ? it.belum : it.sudah, VIEW.kode.length > 1);
  }

  /* ---------- masuk ---------- */
  function enter(d, code) {
    D = d; CODE = code;
    try { localStorage.setItem(LS_CODE, code); } catch (e) { /* mode privat */ }
    if (!d.briefs.some(b => b.id === S.brief)) S.brief = d.briefs[0] ? d.briefs[0].id : '';
    ['dt', 'g', 'sm'].forEach(k => S.f[k].clear());
    $('dsSub').textContent = d.dts.length === 1 ? d.dts[0].nama : '';
    window.MHFresh.set({ info: null });
    window.MHBoot.done(); $('loginScreen').hidden = true; $('appScreen').hidden = false;
    render();
  }
  async function login(code, silent) {
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    note('wait');
    try {
      const d = window.MHUtil.needObj(await ambil(code));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error === 'forbidden') { problem(d.message || 'Halaman ini tidak tersedia untuk akun Anda.', silent, true); return false; }
      if (d.error) { problem('Server Apps Script bermasalah: ' + (d.message || d.error), silent, false); return false; }
      if (d.mode !== 'taktis') { problem('API belum diperbarui. Deploy ulang Apps Script.', silent, false); return false; }
      enter(d, code); banner(''); note('done'); return true;
    } catch (err) {
      if (D) { note('off'); banner('Gagal memperbarui, ini data sebelumnya. Ketuk muat ulang untuk coba lagi.'); return false; }
      problem(err.bad ? err.message : 'Tidak bisa terhubung ke Apps Script (' + err.message + ').', silent, false);
      return false;
    }
  }

  /* ---------- simpan brief ---------- */
  const kodeDari = teks => { const out = [], seen = {}; String(teks || '').split(/[\s,;]+/).forEach(x => { x = x.replace(/^["']+|["']+$/g, ''); if (x && /\d/.test(x) && /^[A-Za-z0-9._-]{3,40}$/.test(x) && !seen[x]) { seen[x] = true; out.push(x); } }); return out; };
  async function kirim(aksi, body) {
    const url = (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
    if (!url) throw new Error('Alamat server foto belum diatur.');
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: aksi, code: CODE }, body)) });
    return res.json();
  }
  async function simpan() {
    if (S.simpan) return; const e = S.edit, err = $('edErr'); err.textContent = '';
    const kode = kodeDari($('edKode').value), body = { id: e.id || '', nama: $('edNama').value, mulai: $('edMulai').value, selesai: $('edSelesai').value, target_pct: $('edPct').value, catatan: $('edCat').value, kode };
    if (!body.nama.trim()) { err.textContent = 'Isi nama brief.'; return; }
    if (!body.mulai || !body.selesai) { err.textContent = 'Pilih tanggal mulai dan berakhir.'; return; }
    if (!kode.length) { err.textContent = 'Tambahkan minimal satu kode SKU.'; return; }
    S.simpan = true; $('edSimpan').disabled = true; $('edSimpan').textContent = 'Menyimpan…';
    try {
      const r = await kirim('simpanTaktis', body);
      if (r.error) { err.textContent = r.message || 'Gagal menyimpan (' + r.error + ').'; return; }
      S.brief = r.id; S.edit = null; S.hapus = false; toast('Brief disimpan (' + r.kode + ' kode)');
      await login(CODE, true);
    } catch (x) { err.textContent = 'Gagal menyimpan: ' + x.message; }
    finally { S.simpan = false; const b = $('edSimpan'); if (b) { b.disabled = false; b.textContent = 'Simpan'; } }
  }
  async function hapus() {
    try {
      const r = await kirim('hapusTaktis', { id: S.edit.id });
      if (r.error) { $('edErr').textContent = r.message || 'Gagal menghapus.'; return; }
      S.edit = null; S.hapus = false; S.brief = ''; toast('Brief dihapus'); await login(CODE, true);
    } catch (x) { $('edErr').textContent = 'Gagal menghapus: ' + x.message; }
  }

  /* ---------- peristiwa ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const ed = t.closest('[data-ed]');
    if (ed) {
      const a = ed.dataset.ed, b = briefAktif();
      if (a === 'baru') S.edit = { target_pct: 90, kode: [] };
      else if (a === 'ubah' && b) S.edit = { id: b.id, nama: b.nama, mulai: b.mulai, selesai: b.selesai, target_pct: b.target_pct, catatan: b.catatan, kode: b.kode.slice() };
      else if (a === 'batal') S.edit = null;
      else if (a === 'hapus') S.hapus = true;
      else if (a === 'hapusbatal') S.hapus = false;
      else if (a === 'hapusya') { hapus(); return; }
      if (a === 'baru' || a === 'ubah' || a === 'batal') S.hapus = false;
      render(); if (S.edit && (a === 'baru' || a === 'ubah')) { const n = $('edNama'); if (n) n.focus(); }
      return;
    }
    if (t.closest('[data-freset]')) { ['dt', 'g', 'sm'].forEach(k => S.f[k].clear()); render(); return; }
    $('syncPop').hidden = true;
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'dsBrief') { S.brief = e.target.value; S.buka.clear(); render(); return; }
    if (e.target.id === 'edFile') {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      if (f.size > 1024 * 1024) { $('edErr').textContent = 'Berkas lebih dari 1 MB.'; return; }
      const rd = new FileReader(); rd.onload = () => { const baru = kodeDari(String(rd.result)), ada = kodeDari($('edKode').value), gab = ada.concat(baru.filter(x => ada.indexOf(x) < 0)); $('edKode').value = gab.join('\n'); $('edInfo').textContent = baru.length + ' kode terbaca dari berkas. Total ' + gab.length + ' kode.'; $('edErr').textContent = ''; };
      rd.readAsText(f); e.target.value = '';
    }
  });
  document.addEventListener('submit', e => { if (e.target.id === 'dsForm') { e.preventDefault(); simpan(); } });
  document.addEventListener('toggle', e => {
    const d = e.target; if (!d.classList || !d.classList.contains('ds-d')) return;
    const k = d.closest('.ds-sku').dataset.k + '|' + d.dataset.j;
    if (d.open) { S.buka.add(k); isiDaftar(d); } else S.buka.delete(k);
  }, true);
  window.MHSlicer.bind(document.body, { sel: k => S.f[k], items: k => k === 'dt' ? D.dts.map(x => ({ v: x.kode, t: x.nama })) : k === 'g' ? VIEW.pil.g.map(x => ({ v: x, t: x })) : VIEW.pil.sm.map(x => ({ v: x, t: x })), open: S.sl, q: S.slq, change: () => render() });
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code, false); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;
  $('refreshBtn').addEventListener('click', () => {
    if (refreshing) return; refreshing = true;
    const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
    banner(''); login(CODE, true).then(ok => { if (ok) toast('Data diperbarui'); }).finally(() => { refreshing = false; });
  });
  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
