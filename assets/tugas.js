/* Halaman tugas perombakan (tugas.html?t=<token>): dibuka salesman atau SBA dari link WA, tanpa login dan tanpa menu.
   Hanya menampilkan tugas pemilik token. Foto before dulu, lalu after. Server: foto-server/P6.gs (view=tugas, unggahTugas). */
(function () {
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHP6Calc;
  const TOKEN = new URLSearchParams(location.search).get('t') || '';
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const url = p => FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + p;
  const now = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19);
  let T = null, toastT;
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); };
  const gagal = msg => { $('tgInfo').innerHTML = '<h1 class="tg-h">Tugas tidak bisa dibuka</h1><p class="fo-hint">' + esc(msg) + '</p>'; $('tgBefore').hidden = $('tgAfter').hidden = true; };

  async function ambil(p) {
    let last;
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(url(p)); if (r.ok) return r.json(); last = new Error('http_' + r.status); } catch (e) { last = e; }
      await new Promise(ok => setTimeout(ok, 1200 * (i + 1)));
    }
    throw last;
  }
  function info() {
    const telat = !T.after && now() > T.batas;
    $('tgInfo').innerHTML = '<h1 class="tg-h">Tugas perombakan pajangan</h1><dl class="tg-info">' +
      '<div><dt>Toko</dt><dd><b>' + esc(T.toko) + '</b></dd></div><div><dt>Kategori</dt><dd><b>' + esc(T.kategori) + '</b></dd></div>' +
      '<div><dt>Untuk</dt><dd>' + esc(T.penerima_nama) + (T.penerima_jenis === 'sba' ? ' (SBA)' : ' (salesman)') + '</dd></div>' +
      '<div><dt>Batas</dt><dd class="' + (telat ? 'p6-bad' : '') + '">' + esc(C.waktu(T.batas)) + ' WIT' + (telat ? ', sudah lewat' : '') + '</dd></div>' +
      '<div><dt>Status</dt><dd>' + (T.after ? 'Selesai' : T.before ? 'Foto before sudah ada' : 'Belum dikerjakan') + '</dd></div></dl>';
  }
  function slot(jenis) {
    const el = $(jenis === 'before' ? 'tgBefore' : 'tgAfter'), ada = T[jenis], kunci = jenis === 'after' && !T.before;
    el.hidden = false;
    el.innerHTML = '<h2>' + (jenis === 'before' ? '1. Foto before perombakan' : '2. Foto after perombakan') + '</h2><p class="fo-hint">' +
      (jenis === 'before' ? 'Rak sebelum dirombak.' : kunci ? 'Kirim foto before dulu.' : 'Rak setelah dirombak, dari posisi yang sama.') + '</p>' +
      '<div class="fo-prev" data-prev="' + jenis + '"' + (ada ? '' : ' hidden') + '><p class="fo-hint">Memuat foto…</p></div>' +
      (kunci ? '' : '<label class="btn' + (ada ? ' plain' : '') + '">' + (ada ? 'Ganti foto ' + jenis : 'Ambil foto ' + jenis) +
      '<input type="file" accept="image/*" capture="environment" data-up="' + jenis + '" class="sr-only"></label><p class="lg-err" data-err="' + jenis + '" role="alert"></p>');
    if (ada) gambarFoto(el, jenis, 'Foto ' + jenis + ' ' + T.kategori);
  }
  /** Apa yang harus dikerjakan: arahan Supervisor, lalu tiap P yang belum capai dengan cara memperbaikinya. */
  function arah() {
    const el = $('tgArah'), n = T.nilai, keys = T.p_gagal_k || [];
    el.hidden = false;
    const baris = T.sstd ? T.sstd.items.map(i => '<li><b>' + esc(i.judul) + '</b><p>' + esc(i.detail) + '</p></li>').join('') : keys.map(k => {
      const p = C.PANDUAN[k] || { apa: '', perbaiki: '' }, lab = C.LABEL[k] || k;
      let det = p.perbaiki;
      if (k === 'placement' && n && n.target != null) {
        const kurang = C.facingKurang(n.facing_ul, n.facing_total, n.target);
        det = 'Sekarang ' + n.facing_ul + ' dari ' + n.facing_total + ' facing (SOS ' + String(n.sos).replace('.', ',') + ' %), target ' + String(n.target).replace('.', ',') + ' %. ' +
          (kurang ? 'Tambah ' + kurang + ' facing Unilever, menggantikan facing lain.' : p.perbaiki);
      }
      const cp = n && n.catatan_p && n.catatan_p[k];
      return '<li><b>' + esc(lab) + '</b><span class="fo-hint">' + esc(p.apa) + '</span><p>' + esc(det) + '</p>' + (cp ? '<p class="tg-cat"><b>Catatan Supervisor:</b> ' + esc(cp) + '</p>' : '') + '</li>';
    }).join('');
    el.innerHTML = '<h2>Yang harus dikerjakan</h2>' +
      (T.arahan ? '<p class="tg-arahan"><b>Arahan Supervisor:</b> ' + esc(T.arahan) + '</p>' : '') +
      '<ol class="tg-do">' + baris + '</ol>' +
      (n && n.skor != null ? '<p class="fo-hint">Skor saat dinilai ' + n.skor + ' dari 6' + (n.kendala ? '. Kendala: ' + esc(n.kendala) : '') + (n.catatan ? '. Catatan: ' + esc(n.catatan) : '') + '</p>' : '');
    const sp = $('tgSpv');
    sp.hidden = !(n && n.foto);
    if (sp.hidden) return;
    sp.innerHTML = '<h2>Kondisi saat dinilai</h2><p class="fo-hint">Foto rak dari Supervisor' + (n.dinilai_pada ? ', ' + esc(C.waktu(n.dinilai_pada)) : '') + '.</p><div class="fo-prev" data-prev="spv"><p class="fo-hint">Memuat foto…</p></div>';
    gambarFoto(sp, 'spv', 'Foto rak saat dinilai');
  }
  function gambarFoto(el, jenis, alt) {
    ambil('view=tugasimg&t=' + encodeURIComponent(TOKEN) + '&jenis=' + jenis).then(r => {
      const box = el.querySelector('[data-prev]');
      box.innerHTML = r && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(String(r.data)) ? '<img alt="' + esc(alt) + '" src="' + r.data + '">' : '<p class="fo-hint">Foto tidak bisa dimuat.</p>';
    }).catch(() => { el.querySelector('[data-prev]').innerHTML = '<p class="fo-hint">Tidak ada sinyal untuk memuat foto.</p>'; });
  }
  function render() { info(); arah(); slot('before'); slot('after'); }
  async function muat() {
    if (!TOKEN) { gagal('Link tidak lengkap. Minta link baru ke Supervisor.'); return; }
    if (!FOTO_URL()) { gagal('Fitur belum diaktifkan.'); return; }
    try {
      const d = await ambil('view=tugas&t=' + encodeURIComponent(TOKEN));
      if (!d || d.mode !== 'tugas') { gagal((d && d.message) || 'Link tugas tidak valid.'); return; }
      T = d; render();
    } catch (e) { gagal('Tidak ada sinyal. Buka lagi link ini nanti.'); }
  }
  document.addEventListener('change', async e => {
    const inp = e.target.closest('[data-up]'); if (!inp || !inp.files[0]) return;
    const jenis = inp.dataset.up, err = document.querySelector('[data-err="' + jenis + '"]'), lbl = inp.closest('label');
    err.textContent = ''; lbl.classList.add('is-off'); lbl.firstChild.textContent = 'Mengirim…';
    try {
      const foto = await window.MHKecil.kecilkan(inp.files[0]);
      const res = await fetch(FOTO_URL(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'unggahTugas', t: TOKEN, jenis, foto }) });
      const r = await res.json();
      if (r.error) { err.textContent = r.message || 'Gagal mengirim.'; lbl.classList.remove('is-off'); lbl.firstChild.textContent = 'Coba lagi'; return; }
      toast(jenis === 'before' ? 'Foto before terkirim. Setelah rak dirombak, kirim foto after.' : 'Foto after terkirim. Tugas selesai.');
      await muat();
    } catch (x) { err.textContent = x.message && !/fetch|http_/i.test(x.message) ? x.message : 'Tidak ada sinyal. Coba lagi.'; lbl.classList.remove('is-off'); lbl.firstChild.textContent = 'Coba lagi'; }
  });
  muat();
})();
