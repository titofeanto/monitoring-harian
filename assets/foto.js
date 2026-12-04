/* Foto Toko: salesman mengirim foto Pajangan (Visibility), Banded, Promo per toko dari daftar SBA App; Supervisor menilai lolos atau ulang.
   Server: proyek Apps Script foto (APP_CONFIG.FOTO_URL), terpisah dari server data. Satu foto terbaru per toko per jenis. */
(function () {
  const LS_CODE = 'mh_code', LS_NAMA = 'mh_foto_nama', LS_Q = 'mh_foto_q', CACHE_KEY = 'mh_foto_cache';
  const MAX_SISI = 1280, MAX_Q = 4;
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHFotoCalc;
  const BLS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const S = { tab: 'kirim', q: '' };
  let DATA = null, CODE = '', DT = '', toastT, sedangKirim = false;
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const url = p => FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + p;
  const waktu = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || '')); return m ? (+m[3]) + ' ' + BLS[+m[2]] + ' ' + m[4] + '.' + m[5] : ''; };
  const jenisList = () => (DATA && DATA.jenis) || [];
  const tokoOf = id => DATA.toko.find(t => t.id === id);
  const labelJ = k => (jenisList().find(j => j.k === k) || { label: k }).label;
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); };
  const banner = txt => { const b = $('csBanner'); b.hidden = !txt; b.textContent = txt || ''; };
  const note = kind => { const F = window.MHFresh; if (kind === 'wait') F.set({ fetch: 'wait', text: 'Memperbarui…' }); else if (kind === 'off') F.set({ fetch: 'off' }); else F.set({ fetch: 'ok', at: kind === 'done' ? Date.now() : 0 }); };
  const loginErr = msg => { $('loginErr').textContent = msg; $('loginBtn').disabled = false; $('loginBtn').textContent = 'Masuk'; };
  function problem(msg, silent, badCode) {
    if (!silent) { loginErr(msg); return; }
    if (badCode) { $('appScreen').hidden = true; $('loginScreen').hidden = false; window.MHBoot.invalid(msg); } else window.MHBoot.fail(msg);
  }

  /* ---- jaringan ---- */
  async function ambil(p) {
    let last;
    for (let i = 0; i < 3; i++) {   // Apps Script kadang membalas 404 sesaat
      try { const res = await fetch(url(p)); if (res.ok) return window.MHWho.set(await res.json()); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
    }
    throw last;
  }
  async function kirim(body) {
    const res = await fetch(FOTO_URL(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ code: CODE }, DATA && DATA.dts ? { dt: DT } : {}, body)) });
    if (!res.ok) throw new Error('http_' + res.status);
    return res.json();
  }

  /* ---- antrean kirim di HP (foto yang belum terkirim karena sinyal) ---- */
  const qBaca = () => { try { const a = JSON.parse(localStorage.getItem(LS_Q) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const qTulis = a => { try { localStorage.setItem(LS_Q, JSON.stringify(a)); return true; } catch (e) { return false; } };
  async function qKirim() {
    if (sedangKirim || !DATA || !navigator.onLine) return;
    sedangKirim = true;
    try {
      let a = qBaca().filter(x => x.code === CODE), sisa = qBaca().filter(x => x.code !== CODE), n = 0;
      for (const it of a) {
        try {
          const r = await kirim({ action: 'unggahFoto', toko: it.toko, jenis: it.jenis, salesman: it.salesman, foto: it.foto });
          if (r.ok) n++; else if (r.error === 'bad_toko' || r.error === 'bad_request') { toast(r.message || 'Satu foto ditolak server.'); } else sisa.push(it);
        } catch (e) { sisa.push(it); }
      }
      qTulis(sisa);
      if (n) { toast(n + ' foto tertunda terkirim.'); await muat(true); }
    } finally { sedangKirim = false; render(); }
  }

  /* ---- foto: kecilkan di HP ---- */
  async function kecilkan(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { bmp = await new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('Foto tidak terbaca.')); }; im.src = u; }); }
    const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight, d = C.fitSize(w0, h0, MAX_SISI);
    if (!d.w) throw new Error('Foto tidak terbaca.');
    const cv = document.createElement('canvas'); cv.width = d.w; cv.height = d.h;
    cv.getContext('2d').drawImage(bmp, 0, 0, d.w, d.h);
    if (bmp.close) bmp.close();
    for (const q of [0.72, 0.55, 0.4]) {
      const url = cv.toDataURL('image/jpeg', q);
      if (url.length * 0.75 < 600 * 1024) return url;
    }
    throw new Error('Foto terlalu besar. Ambil ulang dari jarak yang sama.');
  }

  /* ---- tampilan ---- */
  const chipState = s => '<span class="fo-s ' + s + '">' + esc(C.LABEL[s]) + '</span>';
  function renderKirim() {
    const rows = C.urutToko(DATA.toko, DATA.foto, jenisList(), DATA.senin, S.q), tertunda = qBaca().filter(x => x.code === CODE);
    $('foSub').textContent = DATA.toko.length + ' toko di daftar SBA App' + (DATA.dt && DATA.dt.nama ? ' · ' + DATA.dt.nama : '') + (tertunda.length ? ' · ' + tertunda.length + ' foto menunggu sinyal' : '');
    $('foList').innerHTML = rows.length ? rows.map(r => '<li><button type="button" class="fo-i" data-toko="' + esc(r.t.id) + '"><span class="fo-n"><b>' + esc(r.t.nama) + '</b><small>' + esc(r.t.area + (r.t.channel ? ' · ' + r.t.channel : '')) + '</small></span>' +
      '<span class="fo-st">' + jenisList().map((j, i) => '<span><em>' + esc(j.label) + '</em>' + chipState(r.st[i]) + '</span>').join('') + '</span></button></li>').join('')
      : '<li class="fo-kosong">' + (DATA.toko.length ? 'Tidak ada toko yang cocok.' : 'Belum ada toko SBA App untuk DT ini.') + '</li>';
  }
  function renderCek() {
    const a = C.antrean(DATA.toko, DATA.foto, jenisList(), DATA.senin);
    $('foCekSub').textContent = a.length ? a.length + ' foto, yang paling lama menunggu di atas' : '';
    $('foCekList').innerHTML = a.length ? a.map(x => '<li><button type="button" class="fo-i" data-cek="' + esc(x.t.id) + '|' + esc(x.j.k) + '"><span class="fo-n"><b>' + esc(x.t.nama) + '</b><small>' + esc(x.j.label + ' · ' + x.f.salesman + ' · ' + waktu(x.f.pada)) + '</small></span></button></li>').join('')
      : '<li class="fo-kosong">Tidak ada foto yang menunggu dicek.</li>';
  }
  function renderRekap() {
    $('foRekapSub').textContent = 'Sejak Senin ' + waktu(DATA.senin + 'T00:00').replace(/ 00\.00$/, '');
    $('foRekapList').innerHTML = jenisList().map(j => {
      const r0 = DATA.rekap[j.k] || {}, r = { toko: +r0.toko || 0, ada: +r0.ada || 0, menunggu: +r0.menunggu || 0, lolos: +r0.lolos || 0, ulang: +r0.ulang || 0 }, pct = r.toko ? Math.round(r.lolos / r.toko * 100) : 0;
      return '<li><div class="js-r"><span class="js-n"><b>' + esc(j.label) + '</b><small>' + r.ada + ' difoto · ' + r.menunggu + ' menunggu · ' + r.ulang + ' diulang</small></span><span class="js-p">' + r.lolos + ' dari ' + r.toko + ' lolos</span><div class="tg-bar js-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div></div></li>';
    }).join('');
  }
  function render() {
    if (!DATA) return;
    $('foTabCek').hidden = !DATA.boleh_nilai;
    if (S.tab === 'cek' && !DATA.boleh_nilai) S.tab = 'kirim';
    document.querySelectorAll('#foTabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === S.tab)));
    $('foKirim').hidden = S.tab !== 'kirim'; $('foCek').hidden = S.tab !== 'cek'; $('foRekap').hidden = S.tab !== 'rekap';
    if (S.tab === 'kirim') renderKirim(); else if (S.tab === 'cek') renderCek(); else renderRekap();
    $('csSub').textContent = '';
  }

  /* ---- dialog kirim ---- */
  function dlgKirim(tokoId, jenis) {
    const t = tokoOf(tokoId); if (!t) return;
    const dlg = $('foDlg'), st = k => C.stateOf(DATA.foto[t.id + '|' + k], DATA.senin);
    let pilih = jenis || (jenisList().find(j => st(j.k) === 'ulang') || jenisList().find(j => st(j.k) === 'belum') || jenisList()[0]).k, hasil = null;
    const paint = () => {
      const f = DATA.foto[t.id + '|' + pilih], s = st(pilih);
      dlg.innerHTML = '<div class="fo-dh"><div><h2 id="foDlgT">' + esc(t.nama) + '</h2><p>' + esc(t.area + (t.channel ? ' · ' + t.channel : '')) + '</p></div><button type="button" class="fo-x" data-x aria-label="Tutup">×</button></div>' +
        '<div class="st-seg" role="group" aria-label="Jenis foto">' + jenisList().map(j => '<button type="button" data-j="' + esc(j.k) + '" aria-pressed="' + (j.k === pilih) + '">' + esc(j.label) + '</button>').join('') + '</div>' +
        '<p class="fo-info">' + chipState(s) + (f && f.pada ? ' <span>' + esc((f.salesman || '') + ' · ' + waktu(f.pada)) + '</span>' : '') + '</p>' +
        (s === 'ulang' && f.alasan ? '<p class="fo-alasan"><b>Alasan:</b> ' + esc(f.alasan) + '</p>' : '') +
        (f && s !== 'belum' ? '<p class="fo-hint">Foto baru akan menggantikan foto ini.</p>' : '') +
        '<div class="fo-prev" id="foPrev"' + (hasil ? '' : ' hidden') + '><img alt="Foto yang akan dikirim"' + (hasil ? ' src="' + hasil + '"' : '') + '></div>' +
        '<label class="btn" for="foFile">' + (hasil ? 'Ambil foto lain' : 'Ambil foto') + '</label><input type="file" id="foFile" accept="image/*" capture="environment" hidden>' +
        '<p class="lg-err" id="foErr" role="alert"></p>' +
        '<div class="fo-act"><button type="button" class="btn plain" data-x>Batal</button><button type="button" class="btn" id="foSend"' + (hasil ? '' : ' disabled') + '>Kirim foto</button></div>';
    };
    paint();
    dlg.onclick = async e => {
      if (e.target === dlg || e.target.closest('[data-x]')) { dlg.close(); return; }
      const b = e.target.closest('[data-j]'); if (b) { pilih = b.dataset.j; hasil = null; paint(); return; }
      if (!e.target.closest('#foSend') || !hasil) return;
      const nama = $('foNama').value.trim();
      if (!nama) { $('foErr').textContent = 'Isi nama salesman dulu (di atas daftar toko).'; return; }
      const send = $('foSend'); send.disabled = true; send.textContent = 'Mengirim…';
      try {
        const r = await kirim({ action: 'unggahFoto', toko: t.id, jenis: pilih, salesman: nama, foto: hasil });
        if (r.error) { $('foErr').textContent = r.message || ('Gagal: ' + r.error); send.disabled = false; send.textContent = 'Kirim foto'; return; }
        dlg.close(); toast(labelJ(pilih) + ' terkirim. Menunggu dicek Supervisor.'); await muat(true);
      } catch (err) {
        const q = C.qTambah(qBaca(), { code: CODE, dt: DT, toko: t.id, jenis: pilih, salesman: nama, foto: hasil }, MAX_Q);
        if (q.penuh || !qTulis(q.list)) { $('foErr').textContent = 'Tidak ada sinyal dan antrean di HP penuh. Kirim dulu foto yang tertunda.'; send.disabled = false; send.textContent = 'Kirim foto'; return; }
        dlg.close(); toast('Belum ada sinyal. Foto tersimpan di HP dan dikirim otomatis nanti.'); render();
      }
    };
    dlg.onchange = async e => {
      if (e.target.id !== 'foFile' || !e.target.files[0]) return;
      $('foErr').textContent = '';
      try { hasil = await kecilkan(e.target.files[0]); paint(); } catch (err) { $('foErr').textContent = err.message || 'Foto tidak terbaca.'; }
    };
    if (!dlg.open) dlg.showModal();
  }

  /* ---- dialog cek (Supervisor) ---- */
  async function dlgCek(tokoId, jenis) {
    const t = tokoOf(tokoId), f = DATA.foto[tokoId + '|' + jenis]; if (!t || !f) return;
    const dlg = $('foDlg');
    dlg.innerHTML = '<div class="fo-dh"><div><h2 id="foDlgT">' + esc(t.nama) + '</h2><p>' + esc(labelJ(jenis) + ' · ' + f.salesman + ' · ' + waktu(f.pada)) + '</p></div><button type="button" class="fo-x" data-x aria-label="Tutup">×</button></div>' +
      '<div class="fo-prev" id="foPrev"><p class="fo-hint">Memuat foto…</p></div><p class="lg-err" id="foErr" role="alert"></p><div id="foNilai"></div>';
    dlg.onclick = null; dlg.onchange = null;
    dlg.onclick = async e => {
      if (e.target === dlg || e.target.closest('[data-x]')) { dlg.close(); return; }
      const nilai = async (hasil, alasan) => {
        const btns = dlg.querySelectorAll('button'); btns.forEach(b => { b.disabled = true; });
        try {
          const r = await kirim({ action: 'nilaiFoto', toko: tokoId, jenis: jenis, file_id: f.file_id, hasil: hasil, alasan: alasan });
          if (r.error) { $('foErr').textContent = r.message || r.error; btns.forEach(b => { b.disabled = false; }); if (r.error === 'changed') muat(true); return; }
          dlg.close(); toast(hasil === 'lolos' ? 'Foto lolos.' : 'Diminta diulang.'); await muat(true);
        } catch (err) { $('foErr').textContent = 'Tidak ada sinyal. Coba lagi.'; btns.forEach(b => { b.disabled = false; }); }
      };
      if (e.target.closest('#foLolos')) nilai('lolos', '');
      else if (e.target.closest('#foUlang')) { $('foAlasanBox').hidden = false; $('foAlasan').focus(); }
      else if (e.target.closest('#foUlangKirim')) { const a = $('foAlasan').value.trim(); if (!a) { $('foErr').textContent = 'Tulis alasan agar salesman tahu apa yang diperbaiki.'; return; } nilai('ulang', a); }
    };
    if (!dlg.open) dlg.showModal();
    try {
      const r = await ambil('view=fotoimg&code=' + encodeURIComponent(CODE) + (DATA.dts ? '&dt=' + encodeURIComponent(DT) : '') + '&toko=' + encodeURIComponent(tokoId) + '&jenis=' + encodeURIComponent(jenis));
      if (r.error) { $('foPrev').innerHTML = '<p class="fo-hint">' + esc(r.message || 'Foto tidak bisa dimuat.') + '</p>'; return; }
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(String(r.data))) { $('foPrev').innerHTML = '<p class="fo-hint">Foto tidak valid.</p>'; return; }
      $('foPrev').innerHTML = '<img alt="Foto ' + esc(labelJ(jenis)) + ' ' + esc(t.nama) + '" src="' + r.data + '">';
      $('foNilai').innerHTML = '<div class="fo-act"><button type="button" class="btn plain" id="foUlang">Ulang</button><button type="button" class="btn" id="foLolos">Lolos</button></div>' +
        '<div id="foAlasanBox" hidden><label for="foAlasan">Alasan diulang</label><textarea id="foAlasan" rows="2" maxlength="140" placeholder="Mis. terlalu gelap, rak tidak terlihat penuh"></textarea><button type="button" class="btn" id="foUlangKirim">Kirim permintaan ulang</button></div>';
    } catch (err) { $('foPrev').innerHTML = '<p class="fo-hint">Tidak ada sinyal. Tutup lalu buka lagi.</p>'; }
  }

  /* ---- muat dan login ---- */
  function enter(d, code) {
    DATA = d; CODE = code;
    if (d.dts && d.dts.length) { if (!DT || !d.dts.some(x => x.kode === DT)) DT = d.dt.kode; $('dtSec').hidden = d.dts.length < 2; $('dtChips').innerHTML = d.dts.map(x => '<button type="button" data-dt="' + esc(x.kode) + '" aria-pressed="' + (x.kode === DT) + '">' + esc(x.nama || x.kode) + '</button>').join(''); }
    else { DT = d.dt.kode; $('dtSec').hidden = true; }
    window.MHBoot.done();
    $('loginScreen').hidden = true; $('appScreen').hidden = false;
    render();
  }
  async function muat(diam) {
    if (!diam) note('wait');
    try {
      const d = window.MHUtil.needObj(await ambil('view=foto&code=' + encodeURIComponent(CODE) + (DT && DATA && DATA.dts ? '&dt=' + encodeURIComponent(DT) : '')));
      if (d.error || d.mode !== 'foto') throw Object.assign(new Error(d.message || d.error || 'balasan tidak dikenal'), { server: true });
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code: CODE, data: d })); } catch (e) { /* penuh / mode privat */ }
      enter(d, CODE); banner(''); note('done');
    } catch (err) { note('off'); banner('Gagal memperbarui (' + err.message + '). Ini data tersimpan.'); }
  }
  async function login(code, silent) {
    if (!FOTO_URL()) { problem('Foto Toko belum diaktifkan. Hubungi Deputy Account Manager.', silent, false); return false; }
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    CODE = code;
    let c = null; try { c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { /* rusak */ }
    if (silent && c && c.code === code && c.data && c.data.mode === 'foto') { try { enter(c.data, code); note('wait'); } catch (e) { DATA = null; } }
    try {
      const d = window.MHUtil.needObj(await ambil('view=foto&code=' + encodeURIComponent(code)));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error || d.mode !== 'foto') { if (DATA) { note('off'); banner('Gagal memperbarui (' + (d.message || d.error) + '), ini data tersimpan.'); return false; } problem('Server foto bermasalah: ' + (d.message || d.error || 'balasan tidak dikenal'), silent, false); return false; }
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code, data: d })); localStorage.setItem(LS_CODE, code); } catch (e) { /* mode privat */ }
      enter(d, code); banner(''); note('done'); qKirim();
      return true;
    } catch (err) {
      if (DATA) { note('off'); banner('Gagal memperbarui, ini data tersimpan. Ketuk muat ulang untuk coba lagi.'); return false; }
      problem(err.bad ? err.message : 'Tidak bisa terhubung ke server foto (' + err.message + ').', silent, false);
      return false;
    }
  }

  $('foTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; render(); } });
  $('foCari').addEventListener('input', e => { S.q = e.target.value; if (DATA) renderKirim(); });
  $('foNama').value = (() => { try { return localStorage.getItem(LS_NAMA) || ''; } catch (e) { return ''; } })();
  $('foNama').addEventListener('input', e => { try { localStorage.setItem(LS_NAMA, e.target.value.trim()); } catch (er) { /* mode privat */ } });
  $('foList').addEventListener('click', e => { const b = e.target.closest('[data-toko]'); if (b) dlgKirim(b.dataset.toko); });
  $('foCekList').addEventListener('click', e => { const b = e.target.closest('[data-cek]'); if (b) { const [t, j] = b.dataset.cek.split('|'); dlgCek(t, j); } });
  $('dtChips').addEventListener('click', e => { const b = e.target.closest('[data-dt]'); if (!b) return; DT = b.dataset.dt; muat(); });
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code, false); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); localStorage.removeItem(CACHE_KEY); localStorage.removeItem(LS_Q); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;
  $('refreshBtn').addEventListener('click', () => { if (refreshing) return; refreshing = true; const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); banner(''); muat().then(qKirim).finally(() => { refreshing = false; }); });
  window.addEventListener('online', qKirim);

  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
