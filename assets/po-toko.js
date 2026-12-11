/* Link PO untuk pembeli toko modern (po-toko.html?t=<token>): tanpa login. Unggah PO Excel, lihat status PO, pilih tanggal kirim.
   Server: foto-server/POTM.gs view=potoko dan aksi potoko*. Pembeli tidak pernah melihat stok, harga, atau catatan tim. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHPoTmCalc;
  const TOKEN = new URLSearchParams(location.search).get('t') || '';
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const nf = n => (+n || 0).toLocaleString('id-ID');
  const S = { tab: 'unggah', pratinjau: null, nama: '', kirim: false, hasil: null };
  let D = null;

  async function panggil(body) {
    const res = await fetch(FOTO_URL(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ t: TOKEN }, body)) });
    if (!res.ok) throw new Error('http_' + res.status);
    return res.json();
  }
  async function ambil() {
    let last;
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + 'view=potoko&t=' + encodeURIComponent(TOKEN)); if (r.ok) return r.json(); last = new Error('http_' + r.status); } catch (e) { last = e; }
      await new Promise(ok => setTimeout(ok, 1200 * (i + 1)));
    }
    throw last;
  }
  const gagal = msg => { $('pkInfo').innerHTML = '<h1 class="tg-h">Link tidak bisa dibuka</h1><p class="fo-hint">' + esc(msg) + '</p>'; $('pkIsi').innerHTML = ''; };

  /* ---- unggah ---- */
  function tabelBaris(baris, kolom) {
    return '<div class="scroll"><table><thead><tr><th>Barang</th><th class="n">Pesan</th>' + (kolom ? '<th class="n">Dikonfirmasi</th>' : '') + '</tr></thead><tbody>' +
      baris.map(b => '<tr><td class="wrap-cell"><b>' + esc(b.nama) + '</b><small class="tt-sm">' + esc(b.barcode) + (b.ket ? ' · ' + esc(b.ket) : '') + '</small></td><td class="n">' + nf(b.qty) + ' ' + esc(b.satuan || 'CTN') + '</td>' +
        (kolom ? '<td class="n' + (b.qty_konfirm != null && b.qty_konfirm < b.qty ? ' tt-warn' : '') + '">' + (b.qty_konfirm == null ? '–' : nf(b.qty_konfirm)) + '</td>' : '') + '</tr>').join('') + '</tbody></table></div>';
  }
  function panelUnggah() {
    const h = S.hasil;
    if (h) return '<section class="card"><div class="st-h"><div><h2>PO terkirim</h2><p>Nomor PO Anda <b>' + esc(h.no_po) + '</b></p></div></div><p class="fo-hint">' + nf(h.baris) + ' barang, ' + nf(h.total_qty) + ' karton' +
      (h.digabung ? ', ' + h.digabung + ' baris barcode kembar digabung' : '') + '. Tim Unilever akan mengecek stok lalu mengonfirmasi. Lihat statusnya di tab PO saya.</p>' +
      '<button type="button" class="btn main" data-aksi="lagi">Unggah PO lain</button> <button type="button" class="btn plain" data-tab="po">Lihat PO saya</button></section>';
    const p = S.pratinjau;
    let isi = '<section class="card"><div class="st-h"><div><h2>Unggah PO</h2><p>File Excel dengan kolom BARCODE, NAMA BARANG, QTY, SATUAN (CTN). Nomor PO dibuat otomatis dari tanggal dan jam unggah.</p></div></div>' +
      '<label class="btn plain pk-file">Pilih file PO (.xlsx)<input type="file" id="pkFile" accept=".xlsx,.xls,.csv" class="sr-only"></label>';
    if (p && p.pesan) isi += '<p class="fo-hint tt-warn" role="alert">' + esc(p.pesan) + '</p>';
    if (p && p.hasil) {
      const r = p.hasil;
      isi += '<p class="fo-hint"><b>' + esc(S.nama) + '</b>: ' + nf(r.baris.length) + ' barang, ' + nf(r.baris.reduce((s, b) => s + b.qty, 0)) + ' karton.' + (r.digabung ? ' ' + r.digabung + ' baris barcode kembar digabung.' : '') + '</p>';
      if (r.salah.length) isi += '<div class="banner" role="alert"><b>' + r.salah.length + ' baris tidak sah, PO belum bisa dikirim:</b><ul>' + r.salah.slice(0, 15).map(x => '<li>Baris ' + (x.no + 1) + ' di file: ' + esc(x.alasan) + '</li>').join('') + '</ul>Perbaiki file lalu pilih lagi.</div>';
      if (r.baris.length) isi += tabelBaris(r.baris.slice(0, 200), false) + (r.baris.length > 200 ? '<p class="fo-hint">Menampilkan 200 dari ' + nf(r.baris.length) + ' barang.</p>' : '');
      if (r.baris.length && !r.salah.length) isi += '<label class="f" for="pkCat">Catatan untuk tim (boleh kosong)<input type="text" id="pkCat" maxlength="200" autocomplete="off"></label><button type="button" class="btn main" data-aksi="kirim"' + (S.kirim ? ' disabled' : '') + '>' + (S.kirim ? 'Mengirim…' : 'Kirim PO') + '</button>';
    }
    return isi + '</section>';
  }
  async function pilihFile(f) {
    S.hasil = null; S.nama = f.name;
    try {
      if (!window.XLSX) throw new Error('Pustaka Excel belum termuat. Muat ulang halaman.');
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]];
      const t = C.bacaTabel(XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }));
      S.pratinjau = t.ok ? { hasil: C.bersih(t.baris), baris: t.baris } : { pesan: t.pesan };
    } catch (e) { S.pratinjau = { pesan: 'File tidak bisa dibaca: ' + e.message }; }
    render();
  }
  async function kirimPo() {
    const p = S.pratinjau; if (!p || !p.hasil || S.kirim) return;
    S.kirim = true; render();
    try {
      const r = await panggil({ action: 'potokoUnggah', file_nama: S.nama, catatan: ($('pkCat') || {}).value || '', baris: p.hasil.baris });
      if (r.error === 'dobel') { S.pratinjau = { pesan: r.message }; }
      else if (r.error) { S.pratinjau = { pesan: r.message || 'Gagal mengirim PO.', hasil: p.hasil }; }
      else { S.hasil = r; S.pratinjau = null; await muat(true); }
    } catch (e) { S.pratinjau = { pesan: 'Tidak bisa terhubung. Coba kirim lagi.', hasil: p.hasil }; }
    S.kirim = false; render();
  }

  /* ---- PO saya ---- */
  /** Satu barang: pesan, dikonfirmasi, terkirim per tanggal, sisa dan estimasi pemenuhannya. */
  function barisPo(po) {
    const mulai = po.status !== 'diterima' && po.status !== 'batal';
    return '<ul class="pk-bl">' + po.baris.map(b => {
      const i = C.barisInfo(b), baris = [];
      baris.push('Pesan ' + nf(b.qty) + ' karton' + (mulai && b.qty_konfirm != null && !i.terkirim && po.status === 'dikonfirmasi' ? ', dikonfirmasi ' + nf(b.qty_konfirm) : ''));
      if (b.kirim && b.kirim.length) baris.push('<b>Terkirim ' + nf(i.terkirim) + '</b>: ' + b.kirim.map(k => nf(k.qty) + ' pada ' + esc(C.tglPendek(k.tanggal))).join(', '));
      let sisa = '';
      if (b.tutup) sisa = '<span class="pk-s tutup">Tidak dapat dipenuhi' + (i.sisa ? ' (' + nf(i.sisa) + ' karton)' : '') + (b.alasan_tutup ? ': ' + esc(b.alasan_tutup) : '') + '</span>';
      else if (mulai && i.sisa > 0 && (i.terkirim > 0 || po.status === 'sebagian')) sisa = '<span class="pk-s sisa">Sisa ' + nf(i.sisa) + ' karton, ' + (b.rencana_tgl ? 'estimasi dipenuhi <b>' + esc(C.tglPendek(b.rencana_tgl)) + '</b>' + (b.rencana_ket ? ' (' + esc(b.rencana_ket) + ')' : '') : 'tanggal estimasi menyusul') + '</span>';
      else if (mulai && i.sisa === 0 && i.terkirim > 0) sisa = '<span class="pk-s ok">Terkirim lengkap</span>';
      else if (mulai && i.sisa > 0 && b.rencana_tgl) sisa = '<span class="pk-s sisa">Estimasi dipenuhi <b>' + esc(C.tglPendek(b.rencana_tgl)) + '</b>' + (b.rencana_ket ? ' (' + esc(b.rencana_ket) + ')' : '') + '</span>';
      return '<li class="pk-b"><b>' + esc(b.nama) + '</b><small class="tt-sm">' + esc(b.barcode) + (b.ket ? ' · ' + esc(b.ket) : '') + '</small><span>' + baris.join('<br>') + '</span>' + sisa + '</li>';
    }).join('') + '</ul>';
  }
  function kartuPo(po) {
    const st = C.STATUS[po.status] || { toko: po.status }, tot = po.baris.reduce((s, b) => s + b.qty, 0), kirim = po.baris.reduce((s, b) => s + C.barisInfo(b).terkirim, 0);
    let aksi = '';
    if (po.status === 'dikonfirmasi' || po.status === 'tanggal_dipilih') {
      aksi = '<p class="fo-hint"><b>' + (po.status === 'dikonfirmasi' ? 'Pilih tanggal pengiriman' : 'Tanggal pengiriman Anda') + '</b></p><div class="st-seg pk-tgl" role="group" aria-label="Tanggal pengiriman">' +
        po.tanggal_opsi.map(t => '<button type="button" data-aksi="pilih" data-po="' + esc(po.no_po) + '" data-t="' + esc(t) + '" aria-pressed="' + (po.tanggal_pilih === t) + '">' + esc(C.tglPendek(t)) + '</button>').join('') + '</div>';
    }
    if (po.status === 'diterima') aksi = '<p class="fo-hint">Setelah tim Unilever mengonfirmasi, tombol pilih tanggal pengiriman muncul di sini.</p><button type="button" class="btn plain" data-aksi="batal" data-po="' + esc(po.no_po) + '">Batalkan PO</button>';
    const buka = ['dikonfirmasi', 'diterima', 'sebagian', 'tanggal_dipilih'].indexOf(po.status) >= 0;
    return '<details class="card pk-po"' + (buka ? ' open' : '') + '><summary><span class="pk-sum"><b>' + esc(po.no_po) + '</b><small>' + esc(C.jam(po.dibuat_pada)) + ' · ' + nf(tot) + ' karton' +
      (kirim ? ' · terkirim ' + nf(kirim) : '') + '</small></span><span class="tag ' + esc((st.pendek || [])[1] || '') + '">' + esc((st.pendek || [po.status])[0]) + '</span></summary><p class="fo-hint pk-st pk-' + esc(po.status) + '">' + esc(st.toko) +
      (po.status === 'tanggal_dipilih' ? ': ' + esc(C.tglPendek(po.tanggal_pilih)) : '') + (po.status === 'batal' && po.alasan_batal ? '. ' + esc(po.alasan_batal) : '') + '</p>' + aksi + barisPo(po) + '</details>';
  }
  function panelPo() {
    const l = D.po;
    return l.length ? '<div class="pk-list">' + l.map(kartuPo).join('') + '</div>' : '<section class="card"><div class="empty">Belum ada PO. Unggah PO pertama di tab Unggah PO.</div></section>';
  }

  /* ---- gambar ---- */
  function render() {
    if (!D) return;
    $('pkInfo').innerHTML = '<h1 class="tg-h">PO ' + esc(D.pembeli.nama) + '</h1><p class="fo-hint">' + (D.dt && D.dt.nama ? 'Dilayani oleh ' + esc(D.dt.nama) + '. ' : '') + 'Unggah PO dan lihat statusnya. Pengiriman Senin, Rabu, atau Jumat.</p>' +
      '<div class="st-seg pk-tab" role="group" aria-label="Bagian"><button type="button" data-tab="unggah" aria-pressed="' + (S.tab === 'unggah') + '">Unggah PO</button><button type="button" data-tab="po" aria-pressed="' + (S.tab === 'po') + '">PO saya (' + D.po.length + ')</button></div><p class="fo-hint pk-ref"><button type="button" class="linkbtn" data-aksi="muat">Muat ulang</button> Status diperbarui otomatis tiap satu menit.</p>';
    $('pkIsi').innerHTML = S.tab === 'unggah' ? panelUnggah() : panelPo();
  }
  async function muat(diam) {
    try {
      const d = await ambil();
      if (d.error) { gagal(d.message || 'Link tidak berlaku.'); D = null; return; }
      D = d; render();
    } catch (e) { if (!diam) gagal('Tidak bisa terhubung ke server. Coba lagi nanti.'); }
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-tab],[data-aksi]'); if (!b) return;
    if (b.dataset.tab) { S.tab = b.dataset.tab; S.hasil = b.dataset.tab === 'po' ? null : S.hasil; render(); return; }
    const a = b.dataset.aksi;
    if (a === 'muat') { await muat(true); }
    else if (a === 'lagi') { S.hasil = null; S.pratinjau = null; render(); }
    else if (a === 'kirim') kirimPo();
    else if (a === 'pilih') { b.disabled = true; try { const r = await panggil({ action: 'potokoPilih', no_po: b.dataset.po, tanggal: b.dataset.t }); if (r.error) alertInline(r.message); await muat(true); } catch (er) { alertInline('Tidak bisa terhubung. Coba lagi.'); } render(); }
    else if (a === 'batal') {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Ketuk lagi untuk membatalkan'; return; }
      b.disabled = true; try { const r = await panggil({ action: 'potokoBatal', no_po: b.dataset.po }); if (r.error) alertInline(r.message); await muat(true); } catch (er) { alertInline('Tidak bisa terhubung. Coba lagi.'); } render();
    }
  });
  function alertInline(msg) { const el = $('pkInfo'); const p = document.createElement('p'); p.className = 'fo-hint tt-warn'; p.setAttribute('role', 'alert'); p.textContent = msg; el.appendChild(p); setTimeout(() => p.remove(), 6000); }
  document.addEventListener('change', e => { if (e.target.id === 'pkFile' && e.target.files[0]) pilihFile(e.target.files[0]); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && D) muat(true); });
  setInterval(() => { if (!document.hidden && D && !S.kirim && S.tab === 'po') muat(true); }, 60000);
  if (!TOKEN || !FOTO_URL()) gagal(!TOKEN ? 'Link ini tidak lengkap. Minta link baru ke tim Unilever.' : 'Halaman ini belum diaktifkan.'); else muat(false);
})();
