/* Checklist SSTD di dalam Penilaian 6P (penilaian.html): saat Supervisor menilai 6P satu toko supermarket, 10 panel kategori Perfect Store (SOS per bagian dan
   ketentuan SSTD Ya/Tidak) dinilai di halaman yang sama. Bukan alat terpisah dan tidak tampil untuk akun salesman. Rekap per kategori untuk Supervisor dan pusat.
   Server: foto-server/SSTD.gs (view=sstd, simpanSstd, buatTugasSstd). Hitungan di assets/sstd-calc.js. p6.js memberi tahu lewat peristiwa 'p6:state'. */
(function () {
  const LS_NAMA = 'mh_p6_penerima';
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHSSTDCalc, C6 = window.MHP6Calc;
  let CTX = null, DATA = null, VER = -1, KEY = '', toastT;   // CTX: {code, dt, dts, boleh, toko, ver} dari p6.js
  const S = { get toko() { return CTX ? CTX.toko : ''; } };
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const url = p => FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + p;
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); };
  const salin = (txt, ok) => navigator.clipboard.writeText(txt).then(() => toast(ok), () => toast('Browser tidak mengizinkan salin otomatis'));
  const linkTugas = token => new URL('tugas.html?t=' + encodeURIComponent(token), location.href).href;
  const now = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19);   // WIT
  const pct = v => v == null ? '–' : String(v).replace('.', ',') + ' %';
  const dtQ = () => CTX && CTX.dts ? '&dt=' + encodeURIComponent(CTX.dt) : '';
  const tokoOf = id => DATA.toko.find(t => t.id === id) || { id, nama: id, area: '' };
  const panelOf = k => DATA.panel.find(p => p.k === k) || { k, label: k, subs: [] };
  const nilaiOf = (toko, k) => DATA.penilaian.find(o => o.toko_id === toko && o.panel === k) || null;
  const rekapToko = id => (DATA.rekap.toko.find(t => t.id === id) || { id, dinilai: 0, sesuai: 0, lolos: false, status: {} });
  const tugasOf = (toko, k) => DATA.tugas.filter(t => t.toko_id === toko && t.kategori === 'sstd_' + k).sort((a, b) => String(b.dibuat_pada).localeCompare(String(a.dibuat_pada)))[0] || null;
  const penerima = t => t.penerima_nama + (t.penerima_jenis === 'sba' ? ' (SBA)' : ' (salesman)');
  const gagalTeks = (panel, n) => panel.subs.flatMap(s => { const d = n[s.k] || {}; return [d.sos != null && !d.sosOk ? s.label + ': SOS' : '', d.cekOk === false ? s.label + ': ketentuan SSTD' : ''].filter(Boolean); });

  async function ambil(p) {
    let last;
    for (let i = 0; i < 3; i++) {   // Apps Script kadang membalas 404 sesaat
      try { const res = await fetch(url(p)); if (res.ok) return await res.json(); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
    }
    throw last;
  }
  async function kirim(body) {
    const res = await fetch(FOTO_URL(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ code: CTX.code }, CTX.dts ? { dt: CTX.dt } : {}, body)) });
    if (!res.ok) throw new Error('http_' + res.status);
    return res.json();
  }

  /* ---- tampilan ---- */
  const bln = iso => { const m = /^(\d{4})-(\d{2})/.exec(iso || ''); return m ? ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][+m[2]] + ' ' + m[1] : ''; };
  function renderRekap() {
    const r = DATA.rekap, el = $('sdRekap');
    const baris = r.panel.map(p => '<li><div class="p6-row"><span class="fo-n"><b>' + esc(p.label) + '</b><small>' + p.sesuai + ' dari ' + p.dinilai + ' toko dinilai sesuai' + (p.dinilai < p.toko ? ' · ' + (p.toko - p.dinilai) + ' belum dinilai' : '') + '</small></span>' +
      '<span class="p6-skor' + (p.dinilai && p.sesuai < p.dinilai ? ' kurang' : '') + '">' + (p.dinilai ? pct(C.persen(p.sesuai, p.dinilai)) : '–') + '</span></div></li>').join('');
    const dts = DATA.rekap_dt ? '<h3 class="p6-h3">Per DT</h3><ul class="fo-list">' + DATA.rekap_dt.map(d => '<li><div class="p6-row"><span class="fo-n"><b>' + esc(d.nama || d.dt_kode) + '</b><small>' + d.rekap.lolos + ' dari ' + d.rekap.toko.length + ' toko lolos visibility SPM</small></span></div></li>').join('') + '</ul>' : '';
    el.innerHTML = '<div class="st-h"><h2>Rekap per kategori, ' + esc(bln(r.bulan)) + '</h2><p>Penilaian terbaru tiap toko bulan ini. Lolos visibility SPM bila minimal ' + DATA.aturan_lolos + ' dari ' + r.panel.length + ' panel sesuai: ' + r.lolos + ' dari ' + r.toko.length + ' toko lolos.</p></div>' +
      (r.panel.length ? '<ul class="fo-list">' + baris + '</ul>' : '<p class="fo-kosong">Belum ada panel di KONFIG_SSTD.</p>') + dts;
  }
  function renderPanel() {
    const el = $('sdPanel'); el.hidden = !S.toko;
    if (!S.toko) return;
    const t = tokoOf(S.toko), r = rekapToko(S.toko);
    el.innerHTML = '<div class="st-h"><h2>' + esc(t.nama) + '</h2><p>' + DATA.panel.length + ' panel. Ketuk untuk ' + (DATA.boleh_nilai ? 'menilai' : 'melihat') + '.</p></div><ul class="fo-list">' + DATA.panel.map(p => {
      const v = nilaiOf(S.toko, p.k), st = r.status[p.k], tg = tugasOf(S.toko, p.k), ada = v || st;
      const sesuai = v ? v.sesuai : st && st.sesuai;
      return '<li><button type="button" class="fo-i p6-kat" data-panel="' + esc(p.k) + '"' + (!ada && !DATA.boleh_nilai ? ' disabled' : '') + '><span class="fo-n"><b>' + esc(p.label) + '</b><small>' +
        (v ? 'Dinilai hari ini' : st ? 'Dinilai ' + esc(C.waktu(st.tanggal)) : 'Belum dinilai') + (tg ? ' · tugas ' + C6.ST[C6.statusTugas(tg, now())].toLowerCase() : '') + '</small></span>' +
        '<span class="p6-skor' + (ada && !sesuai ? ' kurang' : '') + '">' + (ada ? (sesuai ? 'Sesuai' : 'Belum') : '–') + '</span></button></li>';
    }).join('') + '</ul>';
  }
  function renderTugas() {
    const el = $('sdTugas'), list = DATA.tugas.slice().sort((a, b) => String(b.dibuat_pada).localeCompare(String(a.dibuat_pada)));
    el.hidden = !list.length;
    el.innerHTML = '<div class="st-h"><h2>Tugas perombakan SSTD</h2><p>14 hari terakhir dan yang belum selesai</p></div>' + (list.length ? '<ul class="fo-list">' + list.map(t => {
      const s = C6.statusTugas(t, now()), p = panelOf(t.kategori.replace(/^sstd_/, ''));
      return '<li><div class="p6-row"><span class="fo-n"><b>' + esc(tokoOf(t.toko_id).nama) + ' · ' + esc(p.label) + '</b><small>' + esc(penerima(t)) + ' · batas ' + esc(C6.waktu(t.batas)) + '</small></span>' +
        '<span class="p6-st ' + s + '">' + C6.ST[s] + '</span>' + (t.token && s !== 'selesai' ? '<button type="button" class="btn plain sm" data-pesan="' + esc(t.token) + '">Salin pesan</button>' : '') + '</div></li>';
    }).join('') + '</ul>' : '<p class="fo-kosong">Belum ada tugas.</p>');
  }
  function render() {
    const ada = !!(CTX && CTX.boleh && DATA);
    ['sdPanel', 'sdTugas', 'sdRekap'].forEach(id => { $(id).hidden = !ada; });
    if (!ada) return;
    renderRekap(); renderPanel(); renderTugas();
  }

  /* ---- dialog penilaian satu panel ---- */
  const FOTO = {};   // file_id -> dataURL
  function muatFotoRak(id, label) {
    const tulis = data => { const b = $('sdPrev'); if (b) b.innerHTML = data ? '<img alt="Foto rak ' + esc(label) + '" src="' + data + '">' : '<p class="fo-hint">Foto tidak bisa dimuat.</p>'; };
    if (FOTO[id]) { tulis(FOTO[id]); return; }
    ambil('view=p6img&code=' + encodeURIComponent(CTX.code) + dtQ() + '&file=' + encodeURIComponent(id)).then(r => {
      const ok = r && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(String(r.data));
      if (ok) FOTO[id] = r.data;
      tulis(ok ? r.data : '');
    }).catch(() => tulis(''));
  }
  function dlgPanel(k) {
    const panel = panelOf(k), t = tokoOf(S.toko), v = nilaiOf(S.toko, k), dlg = $('sdDlg'), boleh = DATA.boleh_nilai;
    const n = {};   // subKey -> {ul, total, cek:[]}
    panel.subs.forEach(s => { const d = v && v.detail.find(x => x.sub === s.k); n[s.k] = d ? { ul: String(d.facing_ul), total: String(d.facing_total), cek: d.cek.slice() } : { ul: '', total: '', cek: s.cek.map(() => undefined) }; });
    let kendala = v ? v.kendala : '', foto = null, tugasBaru = null;
    const hasilSub = s => {
      const h = C.hitungSub(s, n[s.k]), kurang = h.sos != null && !h.sosOk ? C.facingKurang(n[s.k].ul, n[s.k].total, s.target) : 0;
      return '<p class="p6-sos">' + (h.sos == null ? 'Isi facing untuk menghitung SOS' : 'SOS ' + String(h.sos).replace('.', ',') + ' %, target ' + String(s.target).replace('.', ',') + ' %: <b class="' + (h.sosOk ? '' : 'p6-bad') + '">' + (h.sosOk ? 'lolos' : 'tidak lolos, tambah ' + kurang + ' facing') + '</b>') + '</p>' +
        '<p class="p6-sos">Ketentuan SSTD: ' + h.cekYa + ' dari ' + s.cek.length + ' Ya, ' + (h.cekOk ? '<b>cukup</b>' : '<b class="p6-bad">minimal 1 Ya</b>') + '</p>' +
        '<p class="p6-total">' + esc(s.label) + ': <b class="' + (h.sesuai ? '' : 'p6-bad') + '">' + (h.sesuai ? 'sesuai' : 'belum sesuai') + '</b></p>';
    };
    const blok = s => '<div class="p6-blk" data-sub="' + esc(s.k) + '"><h3 class="p6-h3">' + esc(s.label) + ' · target SOS ' + String(s.target == null ? '–' : s.target).replace('.', ',') + ' %</h3>' +
      '<div class="p6-p p6-pl"><span class="p6-pl-t"><b>Placement (SOS)</b><small>Facing Unilever dibagi total facing bagian ini.' + (s.contoh ? ' Contoh: ' + esc(s.contoh) : '') + '</small></span><div class="p6-fc"><label>Facing Unilever<input type="number" inputmode="numeric" min="0" step="1" data-ul="' + esc(s.k) + '" value="' + esc(n[s.k].ul) + '"' + (boleh ? '' : ' disabled') + '></label>' +
      '<label>Total facing<input type="number" inputmode="numeric" min="1" step="1" data-tot="' + esc(s.k) + '" value="' + esc(n[s.k].total) + '"' + (boleh ? '' : ' disabled') + '></label></div></div>' +
      s.cek.map((c, i) => '<div class="p6-p"><span class="p6-pl-t"><b>SSTD ' + (i + 1) + '</b><small>' + esc(c) + '</small></span><div class="st-seg two" role="group" aria-label="SSTD ' + (i + 1) + ' ' + esc(s.label) + '">' +
        ['ya', 'tidak'].map(x => '<button type="button" data-cek="' + esc(s.k) + ':' + i + '" data-v="' + x + '" aria-pressed="' + (n[s.k].cek[i] === (x === 'ya')) + '"' + (boleh ? '' : ' disabled') + '>' + (x === 'ya' ? 'Ya' : 'Tidak') + '</button>').join('') + '</div></div>').join('') +
      '<div data-hasil="' + esc(s.k) + '">' + hasilSub(s) + '</div></div>';
    const tugasHtml = () => {
      if (!boleh || !v || v.sesuai) return '';
      if (tugasBaru) return '<div class="p6-tg"><h3>Tugas dibuat</h3><p class="fo-hint">Batas ' + esc(C6.waktu(tugasBaru.batas)) + ' WIT. Kirim link ke penerima.</p><div class="fo-act"><button type="button" class="btn plain" data-tsalin>Salin pesan</button><a class="btn" data-twa target="_blank" rel="noopener">Kirim ke WA</a></div></div>';
      let nama = ''; try { nama = localStorage.getItem(LS_NAMA) || ''; } catch (e) { /* mode privat */ }
      const daftar = [...new Set(DATA.tugas.map(x => x.penerima_nama).filter(Boolean))];
      return '<div class="p6-tg"><h3>Buat tugas perombakan</h3><div class="st-seg two" role="group" aria-label="Penerima"><button type="button" data-pj="salesman" aria-pressed="true">Salesman</button><button type="button" data-pj="sba" aria-pressed="false">SBA</button></div>' +
        '<label for="sdPn">Nama penerima</label><input type="text" id="sdPn" maxlength="40" list="sdPnL" autocomplete="off" value="' + esc(nama) + '"><datalist id="sdPnL">' + daftar.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
        '<button type="button" class="btn plain" data-tbuat>Buat tugas dan link</button></div>';
    };
    const pesanOf = () => ({ toko: t.nama, panel: panel.label, gagal: gagalTeks(panel, Object.fromEntries(panel.subs.map(s => [s.k, C.hitungSub(s, n[s.k])]))), batas: tugasBaru.batas });
    const paint = () => {
      dlg.innerHTML = '<div class="fo-dh"><div><h2 id="sdDlgT">' + esc(panel.label) + '</h2><p>' + esc(t.nama) + '</p></div><button type="button" class="fo-x" data-x aria-label="Tutup">×</button></div>' + panel.subs.map(blok).join('') +
        '<label for="sdKd">Kendala</label><select id="sdKd"' + (boleh ? '' : ' disabled') + '><option value="">Tidak ada</option>' + DATA.kendala.map(x => '<option value="' + esc(x.k) + '"' + (kendala === x.k ? ' selected' : '') + '>' + esc(x.label) + '</option>').join('') + '</select>' +
        '<div class="p6-fr"><span class="p6-pl-t"><b>Foto rak' + (boleh ? ' (wajib)' : '') + '</b><small>Seluruh rak panel ini, dari depan.</small></span>' +
        '<div class="fo-prev" id="sdPrev"' + (foto || (v && v.file_id) ? '' : ' hidden') + '>' + (foto ? '<img alt="Foto rak ' + esc(panel.label) + '" src="' + foto + '">' : '<p class="fo-hint">Memuat foto…</p>') + '</div>' +
        (boleh ? '<label class="btn plain p6-foto">' + (foto || (v && v.file_id) ? 'Ganti foto' : 'Ambil foto rak') + '<input type="file" accept="image/*" capture="environment" id="sdFile" class="sr-only"></label>' : '') + '</div>' +
        '<p class="lg-err" id="sdErr" role="alert"></p>' +
        (boleh ? '<div class="fo-act"><button type="button" class="btn plain" data-x>Tutup</button><button type="button" class="btn" id="sdSimpan">Simpan</button></div>' : '') + tugasHtml();
      if (tugasBaru) { const a = dlg.querySelector('[data-twa]'); if (a) a.href = 'https://wa.me/?text=' + encodeURIComponent(C.teksTugas(pesanOf(), linkTugas(tugasBaru.token))); }
      if (!foto && v && v.file_id) muatFotoRak(v.file_id, panel.label);
    };
    const segar = () => panel.subs.forEach(s => { const el = dlg.querySelector('[data-hasil="' + s.k + '"]'); if (el) el.innerHTML = hasilSub(s); });
    paint();
    dlg.onclick = async e => {
      if (e.target === dlg || e.target.closest('[data-x]')) { dlg.close(); return; }
      const b = e.target.closest('[data-cek]');
      if (b) { const [sk, i] = b.dataset.cek.split(':'); n[sk].cek[+i] = b.dataset.v === 'ya'; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); segar(); return; }
      const pj = e.target.closest('[data-pj]');
      if (pj) { pj.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === pj)); return; }
      if (e.target.closest('[data-tsalin]') && tugasBaru) { salin(C.teksTugas(pesanOf(), linkTugas(tugasBaru.token)), 'Pesan tugas disalin'); return; }
      if (e.target.closest('[data-tbuat]')) {
        const nama = $('sdPn').value.trim(), jenis = dlg.querySelector('[data-pj][aria-pressed="true"]').dataset.pj;
        if (!nama) { $('sdErr').textContent = 'Isi nama penerima.'; return; }
        try { localStorage.setItem(LS_NAMA, nama); } catch (er) { /* mode privat */ }
        const btn = e.target.closest('[data-tbuat]'); btn.disabled = true; btn.textContent = 'Membuat…';
        try {
          const r = await kirim({ action: 'buatTugasSstd', toko: S.toko, panel: k, penerima_jenis: jenis, penerima_nama: nama });
          if (r.error || !r.token) { $('sdErr').textContent = r.message || 'Gagal membuat tugas.'; btn.disabled = false; btn.textContent = 'Buat tugas dan link'; return; }
          tugasBaru = { token: r.token, batas: r.batas }; paint(); muat(true);
        } catch (er) { $('sdErr').textContent = 'Tidak ada sinyal. Coba lagi.'; btn.disabled = false; btn.textContent = 'Buat tugas dan link'; }
        return;
      }
      if (!e.target.closest('#sdSimpan')) return;
      kendala = $('sdKd').value;
      const items = [];
      for (const s of panel.subs) {
        const d = n[s.k];
        if (!/^\d+$/.test(d.ul) || !/^\d+$/.test(d.total) || C.sos(d.ul, d.total) == null) { $('sdErr').textContent = s.label + ': facing tidak sah. Total lebih dari 0 dan facing Unilever tidak lebih dari total.'; return; }
        if (!s.cek.every((_, i) => d.cek[i] === true || d.cek[i] === false)) { $('sdErr').textContent = s.label + ': pilih Ya atau Tidak untuk semua ketentuan SSTD.'; return; }
        items.push({ sub: s.k, facing_ul: +d.ul, facing_total: +d.total, cek: d.cek.slice() });
      }
      if (!foto && !(v && v.file_id)) { $('sdErr').textContent = 'Ambil foto rak dulu. Foto wajib untuk setiap penilaian.'; return; }
      const btn = $('sdSimpan'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        const r = await kirim(Object.assign({ action: 'simpanSstd', toko: S.toko, panel: k, items, kendala }, foto ? { foto } : {}));
        if (r.error) { $('sdErr').textContent = r.message || ('Gagal: ' + r.error); btn.disabled = false; btn.textContent = 'Simpan'; return; }
        toast(panel.label + ': ' + (r.sesuai ? 'sesuai' : 'belum sesuai') + ', tersimpan.');
        await muat(true);
        if (!r.sesuai) dlgPanel(k); else dlg.close();
      } catch (er) { $('sdErr').textContent = 'Tidak ada sinyal. Penilaian belum tersimpan, coba lagi.'; btn.disabled = false; btn.textContent = 'Simpan'; }
    };
    dlg.oninput = e => {
      const ul = e.target.dataset && e.target.dataset.ul, tot = e.target.dataset && e.target.dataset.tot;
      if (ul) n[ul].ul = e.target.value; else if (tot) n[tot].total = e.target.value; else return;
      segar();
    };
    dlg.onchange = async e => {
      if (e.target.id !== 'sdFile' || !e.target.files[0]) return;
      kendala = $('sdKd').value;
      const lb = dlg.querySelector('.p6-foto'), lama = lb && lb.firstChild ? lb.firstChild.textContent : '';
      if (lb && lb.firstChild) lb.firstChild.textContent = 'Memproses foto…';
      try { foto = await window.MHKecil.kecilkan(e.target.files[0]); paint(); } catch (er) { if (lb && lb.firstChild) lb.firstChild.textContent = lama; $('sdErr').textContent = er.message || 'Foto tidak terbaca.'; }
    };
    if (!dlg.open) dlg.showModal();
  }

  /* ---- muat dan sambung ke p6.js ---- */
  async function muat() {
    if (!CTX || !CTX.boleh || !FOTO_URL()) return;
    try {
      const d = await ambil('view=sstd&code=' + encodeURIComponent(CTX.code) + dtQ());
      DATA = d && d.mode === 'sstd' ? d : null;   // balasan lain (belum dipasang di server, galat): bagian SSTD disembunyikan, 6P tetap jalan
    } catch (err) { DATA = null; }
    render();
  }
  document.addEventListener('p6:state', e => {
    const baru = !CTX || e.detail.ver !== VER || e.detail.code + '|' + e.detail.dt !== KEY;
    CTX = e.detail; VER = CTX.ver; KEY = CTX.code + '|' + CTX.dt;
    if (!CTX.boleh) { DATA = null; render(); return; }
    if (baru) muat(); else render();
  });
  document.addEventListener('click', e => {
    if (!DATA || !CTX || !CTX.boleh) return;
    const pn = e.target.closest('[data-panel]'); if (pn && $('sdPanel').contains(pn)) { dlgPanel(pn.dataset.panel); return; }
    const ps = e.target.closest('[data-pesan]'); if (ps && $('sdTugas').contains(ps)) { const t = DATA.tugas.find(x => x.token === ps.dataset.pesan); if (t) { const p = panelOf(t.kategori.replace(/^sstd_/, '')); salin(C.teksTugas({ toko: tokoOf(t.toko_id).nama, panel: p.label, gagal: (t.p_gagal || []).map(x => { const [sk, j] = x.split('.'), sb = p.subs.find(z => z.k === sk); return (sb ? sb.label : sk) + (j === 'sos' ? ': SOS' : ': ketentuan SSTD'); }), batas: t.batas }, linkTugas(t.token)), 'Pesan tugas disalin'); } }
  });
})();
