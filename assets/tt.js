/* Trading Term toko modern: daftar grup, ringkasan, budget promo konsumen, pembayaran, upload UID dan klaim, link toko.
   Hanya pemilik (pusat) dan Supervisor (spv). Server: foto-server/TT.gs (APP_CONFIG.FOTO_URL). Hitungan: assets/tt-calc.js. */
(function () {
  const LS_CODE = 'mh_code', CACHE_KEY = 'mh_tt_cache';
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHTTCalc;
  const BLN = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const PROGRAM = ['Best Deal', 'NED', 'Rafaksi', 'Sembako'];
  const S = { g: '', tab: 'ringkas', up: 'uid', uid: null, klaim: null };
  let DATA = null, CODE = '', toastT, cabutSiap = false;
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const url = p => FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + p;

  /* ---- format ---- */
  const rp = n => (n < 0 ? '−' : '') + 'Rp ' + Math.round(Math.abs(+n || 0)).toLocaleString('id-ID');
  const jt = n => { const a = Math.abs(+n || 0), s = n < 0 ? '−' : ''; return a >= 1e9 ? s + (a / 1e9).toFixed(2).replace('.', ',') + ' M' : a >= 1e6 ? s + (a / 1e6).toFixed(1).replace('.', ',') + ' jt' : s + Math.round(a).toLocaleString('id-ID'); };
  const pct = x => x == null ? '–' : Math.round(x * 100) + '%';
  const blnNama = b => BLN[+String(b).slice(5, 7)] + ' ' + String(b).slice(0, 4);
  const blnPendek = b => BLS[+String(b).slice(5, 7)];
  const tglId = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (+m[3]) + ' ' + BLS[+m[2]] + ' ' + m[1] : ''; };
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2800); };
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
    for (let i = 0; i < 3; i++) {
      try { const res = await fetch(url(p)); if (res.ok) return window.MHWho.set(await res.json()); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
    }
    throw last;
  }
  async function kirim(body) {
    const res = await fetch(FOTO_URL(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ code: CODE }, body)) });
    if (!res.ok) throw new Error('http_' + res.status);
    return res.json();
  }

  /* ---- data ---- */
  const grupOf = id => DATA.grup.find(g => g.grup_id === id);
  const ringkas = g => C.ringkasGrup(DATA.data[g.grup_id] || {}, g.tahun);
  const outletNama = (g, kode) => ((g.outlet || []).find(o => o.kode === kode) || { nama: kode }).nama;
  const planOf = g => (DATA.data[g.grup_id] || {}).plan || [];

  /* ---- daftar grup ---- */
  function renderList() {
    const rows = DATA.grup.map(g => ({ g: g, r: ringkas(g) }))
      .sort((a, b) => ((b.r.total.saldo < 0) - (a.r.total.saldo < 0)) || (b.r.total.diajukan - a.r.total.diajukan) || a.g.nama.localeCompare(b.g.nama));   // butuh perhatian dulu
    $('ttListSub').textContent = rows.length ? rows.length + ' grup dengan Trading Term ' + (rows[0].g.tahun || '') : '';
    $('ttGrupList').innerHTML = rows.length ? rows.map(x => {
      const t = x.r.total, p = t.target ? t.gross / t.target : null;
      return '<li><button type="button" class="fo-i tt-gi" data-g="' + esc(x.g.grup_id) + '"><span class="fo-n"><b>' + esc(x.g.nama) + '</b>' +
        '<small>Pencapaian ' + pct(p) + ' dari target ' + jt(t.target) + '</small>' + (x.g.catatan_data ? '<small class="tt-warn">Data belum lengkap</small>' : '') + '</span><span class="tt-gm">' +
        (t.saldo < 0 ? '<span class="tt-neg">Promo melebihi budget ' + jt(t.saldo) + '</span>' : '<span>Sisa promo ' + jt(t.saldo) + '</span>') +
        (t.diajukan ? '<span>Pembayaran diajukan ' + jt(t.diajukan) + '</span>' : '') + '</span></button></li>';
    }).join('') : '<li class="fo-kosong">Belum ada grup Trading Term untuk akun ini.</li>';
  }

  /* ---- panel grup ---- */
  function panelRingkas(g, r) {
    const kq = r.kuartal.map(q => '<tr><td>Q' + q.q + '</td><td class="n">' + jt(q.target) + '</td><td class="n">' + jt(q.gross) + '</td><td class="n' + (q.pct != null && q.pct < 1 ? ' tt-warn' : '') + '">' + pct(q.pct) + '</td></tr>').join('');
    const realisasi = k => {
      if (k.cara_bayar === 'tenaga') return 'Dalam bentuk tenaga';
      if (k.kode === '2.1a') return jt(r.total.masuk) + ' masuk di faktur';
      if (k.kode === '3.1') return jt(r.kuartal.reduce((s, q) => s + q.diskon, 0)) + ' di faktur (3.1 + 3.2)';
      if (k.kode === '3.2') return 'Ikut 3.1';
      return jt(k.dipotong) + ' dipotong' + (k.diajukan ? ', ' + jt(k.diajukan) + ' diajukan' : '');
    };
    const kom = r.komponen.map(k => '<tr><td class="wrap-cell"><b>' + esc(k.kode + ' ' + k.komponen) + '</b>' + (k.mekanisme ? '<small class="tt-sm">' + esc(k.mekanisme) + '</small>' : '') +
      (k.catatan_internal ? '<small class="tt-sm tt-int">Internal: ' + esc(k.catatan_internal) + '</small>' : '') + '</td><td class="n">' + jt(k.plan_fy) + '</td><td class="wrap-cell">' + esc(realisasi(k)) + '</td></tr>').join('');
    const addSum = r.add.reduce((s, x) => s + (+x.nominal || 0), 0);
    return '<section class="card"><div class="st-h"><div><h2>Target vs pencapaian</h2><p>Gross sales dari faktur UID, termasuk retur. Target per BU hanya acuan.</p></div></div>' +
      '<div class="scroll"><table><thead><tr><th>Kuartal</th><th class="n">Target</th><th class="n">Pencapaian</th><th class="n">%</th></tr></thead><tbody>' + kq +
      '<tr class="tot"><td>Tahun</td><td class="n">' + jt(r.total.target) + '</td><td class="n">' + jt(r.total.gross) + '</td><td class="n">' + pct(r.total.target ? r.total.gross / r.total.target : null) + '</td></tr></tbody></table></div></section>' +
      '<section class="card"><div class="st-h"><div><h2>Komponen Trading Term</h2><p>Plan setahun dan realisasinya.' + (addSum ? ' Di luar plan: ' + jt(addSum) + '.' : '') + '</p></div></div>' +
      '<div class="scroll"><table class="gs"><thead><tr><th>Komponen</th><th class="n">Plan</th><th>Realisasi</th></tr></thead><tbody>' + (kom || '<tr><td colspan="3" class="wrap-cell">Plan belum diisi. Isi tab TT_PLAN di Sheet Trading Term.</td></tr>') + '</tbody></table></div></section>';
  }
  function panelPromo(g, r) {
    const d = DATA.data[g.grup_id] || {}, now = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
    const mulai = (r.bulan.find(b => b.ada || b.terpakai) || {}).b || now, bl = r.bulan.filter(b => b.b >= mulai && (b.ada || b.terpakai || b.b <= now));   // mulai bulan pertama yang ada datanya
    const plan = r.kuartal.reduce((s, q) => s + q.plan21a, 0);
    const rows = bl.map(b => '<tr><td><button type="button" class="tt-lnk" data-bln="' + esc(b.b) + '">' + esc(blnPendek(b.b)) + '</button></td><td class="n">' + jt(b.masuk) + '</td><td class="n' + (b.sisa < 0 ? ' tt-neg' : '') + '">' + jt(b.terpakai) + '</td>' +
      '<td class="n' + (b.saldo < 0 ? ' tt-neg' : '') + '">' + jt(b.saldo) + (b.saldo < 0 ? '<small class="tt-sm">Melebihi budget</small>' : '') + '</td></tr>').join('');
    const batch = {};
    (d.klaim || []).forEach(k => { const x = batch[k.batch_id] = batch[k.batch_id] || { id: k.batch_id, program: k.program, outlet: k.outlet_kode, aw: k.periode_awal, ak: k.periode_akhir, total: 0, n: 0, cek: 0 }; x.total += +k.total_promo || 0; x.n++; if (k.dicek === 'Y') x.cek++; });
    const bs = Object.keys(batch).map(k => batch[k]).sort((a, b) => b.aw.localeCompare(a.aw));
    return '<section class="card"><div class="st-h"><div><h2>Budget promo konsumen (2.1a)</h2><p>Masuk = Promosi Uang di faktur + PPN 11%. Terpakai = klaim toko, dihitung di bulan tanggal mulai promo.</p></div></div>' +
      '<dl class="tt-kv"><div><dt>Plan setahun</dt><dd>' + jt(plan) + '</dd></div><div><dt>Masuk</dt><dd>' + jt(r.total.masuk) + '</dd></div><div><dt>Terpakai</dt><dd>' + jt(r.total.terpakai) + '</dd></div>' +
      '<div><dt>Saldo</dt><dd class="' + (r.total.saldo < 0 ? 'tt-neg' : '') + '">' + jt(r.total.saldo) + '</dd></div></dl>' +
      '<div class="scroll"><table><thead><tr><th>Bulan</th><th class="n">Masuk</th><th class="n">Terpakai</th><th class="n">Saldo</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4" class="wrap-cell">Belum ada faktur. Upload UID bulan berjalan di tab Upload.</td></tr>') + '</tbody></table></div>' +
      '<p class="fo-hint">Terpakai merah = klaim bulan itu lebih besar dari budget yang masuk. Ketuk bulan untuk melihat nota dengan promo.</p></section>' +
      '<section class="card"><div class="st-h"><div><h2>Klaim promo toko</h2><p>' + (bs.length ? bs.length + ' klaim, terbaru di atas' : 'Belum ada klaim. Upload file klaim toko di tab Upload, pilihan Klaim promo.') + '</p></div></div>' +
      '<ul class="fo-list">' + bs.map(b => '<li><button type="button" class="fo-i" data-batch="' + esc(b.id) + '"><span class="fo-n"><b>' + esc(b.program) + ' · ' + esc(outletNama(g, b.outlet)) + '</b><small>' + esc(tglId(b.aw) + ' sampai ' + tglId(b.ak) + ' · ' + b.n + ' SKU' + (b.cek ? ' · ' + b.cek + ' perlu dicek' : '')) + '</small></span><span class="tt-gm"><span>' + esc(rp(b.total)) + '</span></span></button></li>').join('') + '</ul></section>';
  }
  function panelBayar(g) {
    const d = DATA.data[g.grup_id] || {}, plan = planOf(g), nama = k => k === 'ADD' ? 'Di luar plan' : ((plan.find(p => p.kode === k) || {}).komponen || k);
    const by = (d.bayar || []).slice().sort((a, b) => (+a.kuartal - +b.kuartal) || String(a.tgl_tanda_terima).localeCompare(String(b.tgl_tanda_terima)));
    const isi = [1, 2, 3, 4].map(q => {
      const xs = by.filter(b => +b.kuartal === q);
      if (!xs.length) return '';
      return '<h3 class="tt-q">Kuartal ' + q + '</h3><ul class="fo-list">' + xs.map(b => '<li><button type="button" class="fo-i" data-bayar="' + esc(b.id) + '"><span class="fo-n"><b>' + esc(b.brief) + '</b>' +
        '<small>' + esc(b.kode + ' · ' + nama(b.kode) + (b.tgl_tanda_terima ? ' · tanda terima ' + tglId(b.tgl_tanda_terima) : '')) + '</small></span><span class="tt-gm"><span>' + esc(rp(b.nominal)) + '</span>' +
        '<span class="tg ' + (b.status === 'sudah dipotong' ? 'ok' : 'wait') + '">' + (b.status === 'sudah dipotong' ? 'Sudah dipotong' + (b.tgl_potong ? ' ' + esc(tglId(b.tgl_potong)) : '') : 'Diajukan') + '</span>' +
        (b.bukti_file_id ? '<span class="tt-sm">Ada bukti</span>' : '') + '</span></button></li>').join('') + '</ul>';
    }).join('');
    return '<section class="card"><div class="st-h"><div><h2>Pembayaran</h2><p>Tanda terima per komponen dan aktivitas di luar plan.</p></div>' +
      (DATA.boleh_bayar ? '<button type="button" class="btn main" id="ttAddBayar">Tambah pembayaran</button>' : '') + '</div>' + (isi || '<p class="fo-hint">' + (DATA.boleh_bayar ? 'Belum ada pembayaran. Ketuk Tambah pembayaran saat tanda terima dibuat.' : 'Belum ada pembayaran yang dicatat pemilik.') + '</p>') + '</section>';
  }
  function panelUpload(g) {
    const seg = '<div class="st-seg two tt-up" role="group" aria-label="Jenis upload"><button type="button" data-up="uid" aria-pressed="' + (S.up === 'uid') + '">Faktur UID</button><button type="button" data-up="klaim" aria-pressed="' + (S.up === 'klaim') + '">Klaim promo</button></div>';
    if (S.up === 'uid') {
      const u = S.uid;
      return '<section class="card">' + seg + '<div class="tt-f"><p class="fo-hint">UID Summary Invoice and Sales Return Report, satu DT satu bulan. Hanya faktur outlet Trading Term yang disimpan. Upload ulang bulan yang sama menggantikan data lama.</p>' +
        '<label class="btn plain" for="ttUidF">' + (u ? 'Pilih file lain' : 'Pilih file UID') + '</label><input type="file" id="ttUidF" accept=".xlsx,.xls" class="sr-only">' +
        (u && u.error ? '<p class="lg-err" role="alert">' + esc(u.message || u.error) + '</p>' : '') +
        (u && !u.error ? '<dl class="tt-kv"><div><dt>File</dt><dd>' + esc(u.nama) + '</dd></div><div><dt>Bulan</dt><dd>' + esc(blnNama(u.bulan)) + '</dd></div><div><dt>DT</dt><dd>' + esc(u.dt) + '</dd></div>' +
          '<div><dt>Faktur outlet TT</dt><dd>' + u.faktur.length + '</dd></div><div><dt>Promo + PPN</dt><dd>' + esc(rp(u.masuk)) + '</dd></div><div><dt>Faktur outlet lain</dt><dd>' + u.dilewati + ' dilewati</dd></div></dl>' +
          '<button type="button" class="btn main" id="ttUidSave">Simpan faktur</button>' : '') + '</div></section>';
    }
    const k = S.klaim, o = g.outlet || [];
    return '<section class="card">' + seg + '<div class="tt-f"><p class="fo-hint">Pakai template klaim. Toko mengisi qty yang terjual saat promo saja.</p><a class="btn plain" href="assets/Template_Klaim_Promo_TT.xlsx" download>Unduh template klaim</a>' +
      '<div class="f"><label for="ttKOutlet">Toko</label><select id="ttKOutlet">' + (o.length > 1 ? '<option value="">Pilih toko</option>' : '') + o.map(x => '<option value="' + esc(x.kode) + '">' + esc(x.nama) + '</option>').join('') + '</select></div>' +
      '<div class="f"><label for="ttKProg">Program</label><select id="ttKProg">' + PROGRAM.map(p => '<option>' + esc(p) + '</option>').join('') + '<option value="">Lainnya</option></select></div>' +
      '<div class="f" id="ttKProgLainBox" hidden><label for="ttKProgLain">Nama program</label><input type="text" id="ttKProgLain" maxlength="40"></div>' +
      '<div class="tt-2"><div class="f"><label for="ttKAw">Mulai</label><input type="date" id="ttKAw"></div><div class="f"><label for="ttKAk">Selesai</label><input type="date" id="ttKAk"></div></div>' +
      '<label class="btn plain" for="ttKF">' + (k ? 'Pilih file lain' : 'Pilih file klaim') + '</label><input type="file" id="ttKF" accept=".xlsx,.xls" class="sr-only">' +
      (k && k.error ? '<p class="lg-err" role="alert">' + esc(k.message || k.error) + '</p>' : '') +
      (k && !k.error ? '<dl class="tt-kv"><div><dt>File</dt><dd>' + esc(k.nama) + '</dd></div><div><dt>SKU</dt><dd>' + k.baris.length + '</dd></div><div><dt>Total promo</dt><dd>' + esc(rp(k.total)) + '</dd></div>' +
        '<div><dt>Perlu dicek</dt><dd>' + k.dicek + (k.dicek ? ' (total beda dari qty × nilai, total yang dipakai)' : '') + '</dd></div></dl>' +
        (k.ditolak.length ? '<p class="lg-err">Ditolak: ' + k.ditolak.slice(0, 8).map(x => 'baris ' + x.baris + ' (' + esc(x.alasan) + ')').join(', ') + (k.ditolak.length > 8 ? ', dan ' + (k.ditolak.length - 8) + ' lagi' : '') + '</p>' : '') +
        '<p class="fo-hint">Cocokkan total dengan surat klaim toko sebelum menyimpan.</p><p class="lg-err" id="ttKErr" role="alert"></p><button type="button" class="btn main" id="ttKSave">Simpan klaim</button>' : '') + '</div></section>';
  }
  function panelLink(g) {
    const tok = (DATA.link || {})[g.grup_id] || '', href = tok ? new URL('tt-toko.html?t=' + tok, location.href).href : '';
    return '<section class="card"><div class="st-h"><div><h2>Link untuk toko</h2><p>Toko melihat target, pembayaran, dan budget promo tanpa login. Catatan internal dan bukti bayar tidak ikut.</p></div></div><div class="tt-f">' +
      (tok ? '<div class="f"><label for="ttLinkV">Link aktif</label><input type="text" id="ttLinkV" readonly value="' + esc(href) + '"></div>' +
        '<button type="button" class="btn main" id="ttLinkCopy">Salin link</button><div class="fo-act"><button type="button" class="btn plain" id="ttLinkNew">Buat link baru</button><button type="button" class="btn plain" id="ttLinkOff">Cabut link</button></div>' +
        '<p class="fo-hint">Link baru otomatis mematikan link lama.</p>'
        : '<p class="fo-hint">Belum ada link aktif.</p><button type="button" class="btn main" id="ttLinkNew">Buat link</button>') + '</div></section>';
  }
  function renderGrup() {
    const g = grupOf(S.g);
    if (!g) { S.g = ''; return render(); }
    const r = ringkas(g);
    $('ttNama').textContent = g.nama;
    $('ttNamaSub').innerHTML = esc('Trading Term ' + g.tahun + ' · ' + (g.outlet || []).length + ' outlet') + (g.catatan_data ? '<small class="tt-sm tt-warn">Data belum lengkap: ' + esc(g.catatan_data) + '</small>' : '');
    $('ttTabLink').hidden = !DATA.link;
    if (S.tab === 'link' && !DATA.link) S.tab = 'ringkas';
    document.querySelectorAll('#ttTabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === S.tab)));
    $('ttPanel').innerHTML = S.tab === 'promo' ? panelPromo(g, r) : S.tab === 'bayar' ? panelBayar(g) : S.tab === 'upload' ? panelUpload(g) : S.tab === 'link' ? panelLink(g) : panelRingkas(g, r);
  }
  function render() {
    if (!DATA) return;
    $('ttList').hidden = !!S.g; $('ttGrup').hidden = !S.g;
    if (S.g) renderGrup(); else renderList();
    $('csSub').textContent = '';
  }
  function go(g, tab) { S.g = g || ''; S.tab = tab || 'ringkas'; S.uid = S.klaim = null; cabutSiap = false; try { history.replaceState(null, '', S.g ? '#g=' + encodeURIComponent(S.g) + '&t=' + S.tab : location.pathname + location.search); } catch (e) { /* file:// */ } render(); window.scrollTo(0, 0); }

  /* ---- dialog ---- */
  const dlg = () => $('ttDlg');
  function bukaDlg(judul, sub, isi) {
    const d = dlg();
    d.innerHTML = '<div class="fo-dh"><div><h2 id="ttDlgT">' + esc(judul) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div><button type="button" class="fo-x" data-x aria-label="Tutup">×</button></div>' + isi;
    if (!d.open) d.showModal();
    return d;
  }
  function dlgBulan(g, b) {
    const m = C.pisahNota(((DATA.data[g.grup_id] || {}).faktur || []).filter(f => f.bulan === b))[b] || { nota: [], retur_penuh: [] };
    const fk = m.nota.filter(f => +f.promosi_uang);
    const tabel = rows => '<div class="scroll"><table><thead><tr><th>Tanggal</th><th>No faktur</th><th>Toko</th><th class="n">Promo</th><th class="n">+ PPN</th></tr></thead><tbody>' +
      rows.map(f => '<tr><td>' + esc(tglId(f.tgl)) + '</td><td>' + esc(f.no_faktur) + '</td><td>' + esc(outletNama(g, f.outlet_kode)) + '</td><td class="n">' + jt(+f.promosi_uang) + '</td><td class="n">' + jt(+f.promosi_uang * C.PPN) + '</td></tr>').join('') + '</tbody></table></div>';
    bukaDlg('Nota dengan promo, ' + blnNama(b), fk.length + ' nota', (fk.length ? tabel(fk) : '<p class="fo-hint">Tidak ada nota dengan promo di bulan ini.</p>') +
      (m.retur_penuh.length ? '<details class="how"><summary>Retur penuh, tidak dihitung (' + m.retur_penuh.length + ' faktur)</summary><p class="fo-hint">Faktur dan returnya bernilai sama persis di bulan yang sama, jadi notanya tidak sampai ke toko.</p>' + tabel(m.retur_penuh) + '</details>' : '')
    ).onclick = e => { if (e.target === dlg() || e.target.closest('[data-x]')) dlg().close(); };
  }
  function dlgBatch(g, id) {
    const ks = ((DATA.data[g.grup_id] || {}).klaim || []).filter(k => k.batch_id === id);
    if (!ks.length) return;
    const k0 = ks[0];
    bukaDlg(k0.program + ' · ' + outletNama(g, k0.outlet_kode), tglId(k0.periode_awal) + ' sampai ' + tglId(k0.periode_akhir), '<div class="scroll"><table><thead><tr><th>Barcode</th><th>Barang</th><th class="n">Qty</th><th class="n">Nilai</th><th class="n">Total</th></tr></thead><tbody>' +
      ks.map(k => '<tr' + (k.dicek === 'Y' ? ' class="tt-cek"' : '') + '><td>' + esc(k.barcode) + '</td><td class="wrap-cell">' + esc(k.nama_barang) + (k.dicek === 'Y' ? ' <small class="tt-warn">Perlu dicek</small>' : '') + '</td><td class="n">' + esc(String(+k.qty_promo)) + '</td><td class="n">' + jt(+k.nilai_promo) + '</td><td class="n">' + jt(+k.total_promo) + '</td></tr>').join('') +
      '</tbody></table></div>').onclick = e => { if (e.target === dlg() || e.target.closest('[data-x]')) dlg().close(); };
  }
  function dlgBayar(g, id) {
    const plan = planOf(g), lama = id ? ((DATA.data[g.grup_id] || {}).bayar || []).find(b => b.id === id) : null;
    if (!DATA.boleh_bayar) { if (lama && lama.bukti_file_id) lihatBukti(lama); return; }
    const v = lama || { kode: '', kuartal: String(Math.floor(new Date().getMonth() / 3) + 1), brief: '', mekanisme: '', nominal: '', tgl_tanda_terima: '', status: 'diajukan', tgl_potong: '' };
    let bukti = null, hapusSiap = false;
    const opsi = plan.filter(p => p.cara_bayar !== 'faktur').map(p => '<option value="' + esc(p.kode) + '"' + (p.kode === v.kode ? ' selected' : '') + '>' + esc(p.kode + ' ' + p.komponen) + '</option>').join('') +
      '<option value="ADD"' + (v.kode === 'ADD' ? ' selected' : '') + '>Di luar plan (aktivitas tambahan)</option>';
    const d = bukaDlg(lama ? 'Ubah pembayaran' : 'Tambah pembayaran', g.nama, '<div class="tt-f">' +
      '<div class="f"><label for="bKode">Komponen</label><select id="bKode">' + (lama ? '' : '<option value="">Pilih komponen</option>') + opsi + '</select></div>' +
      '<div class="tt-2"><div class="f"><label for="bQ">Kuartal</label><select id="bQ">' + [1, 2, 3, 4].map(q => '<option' + (String(q) === String(v.kuartal) ? ' selected' : '') + '>' + q + '</option>').join('') + '</select></div>' +
      '<div class="f"><label for="bNom">Nominal (Rp)</label><input type="text" id="bNom" inputmode="numeric" value="' + esc(v.nominal ? Math.round(+v.nominal).toLocaleString('id-ID') : '') + '"></div></div>' +
      '<div class="f"><label for="bBrief">Keterangan</label><input type="text" id="bBrief" maxlength="200" value="' + esc(v.brief) + '" placeholder="Contoh: Sewa gondola HC Q1"></div>' +
      '<div class="f"><label for="bMek">Mekanisme</label><textarea id="bMek" maxlength="300" placeholder="Contoh: dipotong di tagihan terdekat">' + esc(v.mekanisme) + '</textarea></div>' +
      '<div class="tt-2"><div class="f"><label for="bTT">Tanggal tanda terima</label><input type="date" id="bTT" value="' + esc(v.tgl_tanda_terima) + '"></div>' +
      '<div class="f"><label for="bSt">Status</label><select id="bSt"><option value="diajukan"' + (v.status === 'diajukan' ? ' selected' : '') + '>Diajukan</option><option value="sudah dipotong"' + (v.status === 'sudah dipotong' ? ' selected' : '') + '>Sudah dipotong</option></select></div></div>' +
      '<div class="f" id="bTPBox"' + (v.status === 'sudah dipotong' ? '' : ' hidden') + '><label for="bTP">Tanggal dipotong</label><input type="date" id="bTP" value="' + esc(v.tgl_potong) + '"></div>' +
      '<label class="btn plain" for="bFile">' + (lama && lama.bukti_file_id ? 'Ganti bukti (foto atau PDF)' : 'Lampirkan bukti (foto atau PDF)') + '</label><input type="file" id="bFile" accept="image/*,application/pdf" class="sr-only"><p class="fo-hint" id="bFileInfo">' + (lama && lama.bukti_file_id ? 'Bukti sudah ada. <button type="button" class="tt-lnk" id="bLihat">Lihat bukti</button>' : '') + '</p>' +
      '<p class="lg-err" id="bErr" role="alert"></p>' +
      '<div class="fo-act"><button type="button" class="btn plain" data-x>Batal</button><button type="button" class="btn main" id="bSave">Simpan</button></div>' +
      (lama ? '<button type="button" class="btn plain tt-del" id="bDel">Hapus pembayaran</button>' : '') + '</div>');
    d.onchange = async e => {
      if (e.target.id === 'bSt') $('bTPBox').hidden = e.target.value !== 'sudah dipotong';
      if (e.target.id !== 'bFile' || !e.target.files[0]) return;
      const f = e.target.files[0]; $('bErr').textContent = '';
      try {
        if (f.type === 'application/pdf') { if (f.size > 2 * 1024 * 1024) throw new Error('PDF lebih dari 2 MB.'); bukti = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('File tidak terbaca.')); r.readAsDataURL(f); }); }
        else bukti = await window.MHKecil.kecilkan(f);
        $('bFileInfo').textContent = 'Bukti siap: ' + f.name;
      } catch (err) { bukti = null; $('bErr').textContent = err.message || 'File tidak terbaca.'; }
    };
    d.onclick = async e => {
      if (e.target === d || e.target.closest('[data-x]')) { d.close(); return; }
      if (e.target.closest('#bLihat')) { lihatBukti(lama); return; }
      const del = e.target.closest('#bDel');
      if (del) {
        if (!hapusSiap) { hapusSiap = true; del.textContent = 'Ketuk lagi untuk menghapus'; return; }
        del.disabled = true;
        try { const r = await kirim({ action: 'simpanBayarTT', grup_id: g.grup_id, id: lama.id, hapus: true }); if (r.error) { $('bErr').textContent = r.message || r.error; del.disabled = false; return; } d.close(); toast('Pembayaran dihapus.'); await muat(true); }
        catch (err) { $('bErr').textContent = 'Gagal terhubung. Coba lagi.'; del.disabled = false; }
        return;
      }
      const sv = e.target.closest('#bSave'); if (!sv) return;
      const nominal = C.angka($('bNom').value.replace(/\./g, '').replace(/,/g, '.'));
      const body = { action: 'simpanBayarTT', grup_id: g.grup_id, kode: $('bKode').value, kuartal: +$('bQ').value, nominal: nominal, brief: $('bBrief').value.trim(), mekanisme: $('bMek').value.trim(),
        tgl_tanda_terima: $('bTT').value, status: $('bSt').value, tgl_potong: $('bSt').value === 'sudah dipotong' ? $('bTP').value : '' };
      if (lama) body.id = lama.id;
      if (bukti) body.bukti = bukti;
      if (!body.kode) { $('bErr').textContent = 'Pilih komponen.'; return; }
      if (!(nominal > 0)) { $('bErr').textContent = 'Isi nominal lebih dari 0.'; return; }
      if (!body.brief) { $('bErr').textContent = 'Isi keterangan.'; return; }
      sv.disabled = true; sv.textContent = 'Menyimpan…';
      try {
        const r = await kirim(body);
        if (r.error) { $('bErr').textContent = r.message || r.error; sv.disabled = false; sv.textContent = 'Simpan'; return; }
        d.close(); toast('Pembayaran tersimpan.'); await muat(true);
      } catch (err) { $('bErr').textContent = 'Gagal terhubung. Coba lagi.'; sv.disabled = false; sv.textContent = 'Simpan'; }
    };
  }
  async function lihatBukti(b) {
    const d = bukaDlg('Bukti pembayaran', b.brief, '<p class="fo-hint" id="bkInfo">Memuat bukti…</p><div id="bkIsi"></div>');
    d.onclick = e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); };
    try {
      const r = await ambil('view=ttbukti&code=' + encodeURIComponent(CODE) + '&id=' + encodeURIComponent(b.id));
      if (r.error || !/^data:(image\/(jpeg|png)|application\/pdf);base64,/.test(r.data || '')) { $('bkInfo').textContent = r.message || 'Bukti tidak bisa dibuka.'; return; }
      $('bkInfo').textContent = '';
      if (/^data:image/.test(r.data)) { const img = document.createElement('img'); img.alt = 'Bukti pembayaran'; img.src = r.data; img.className = 'tt-bukti'; $('bkIsi').appendChild(img); }
      else { const a = document.createElement('a'); a.className = 'btn main'; a.href = r.data; a.download = 'bukti-' + b.id + '.pdf'; a.textContent = 'Unduh PDF bukti'; $('bkIsi').appendChild(a); }
    } catch (err) { $('bkInfo').textContent = 'Gagal terhubung. Coba lagi.'; }
  }

  /* ---- upload ---- */
  const bacaExcel = f => new Promise((ok, no) => {
    if (!window.XLSX) { no(new Error('Pembaca Excel belum termuat. Periksa sinyal lalu muat ulang.')); return; }
    const r = new FileReader();
    r.onload = () => { try { ok(window.XLSX.read(r.result, { type: 'array', cellDates: true })); } catch (e) { no(new Error('File bukan Excel yang bisa dibaca.')); } };
    r.onerror = () => no(new Error('File tidak terbaca.'));
    r.readAsArrayBuffer(f);
  });
  const rowsOf = (wb, name) => window.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
  async function pilihUid(f) {
    try {
      const wb = await bacaExcel(f), par = wb.SheetNames.find(n => /selected parameters/i.test(n));
      const dt = par ? C.dtDariParam(rowsOf(wb, par)) : '';
      if (!dt) { S.uid = { error: 'no_dt', message: 'Kode DT tidak ditemukan di sheet "Selected Parameters". Pakai file UID asli dari DMS.' }; return; }
      const grupDt = DATA.grup.filter(g => g.dt_kode === dt);
      if (!grupDt.length) { S.uid = { error: 'dt', message: 'DT ' + dt + ' tidak punya grup Trading Term yang bisa Anda buka.' }; return; }
      const r = C.parseUid(rowsOf(wb, wb.SheetNames[0]), [].concat.apply([], grupDt.map(g => (g.outlet || []).map(o => o.kode))));
      if (r.error) { S.uid = r; return; }
      if (!r.faktur.length) { S.uid = { error: 'kosong', message: 'Tidak ada faktur outlet Trading Term di file ini.' }; return; }
      S.uid = Object.assign(r, { nama: f.name, dt: dt, masuk: r.faktur.reduce((s, x) => s + x.promosi_uang, 0) * C.PPN });
    } catch (err) { S.uid = { error: 'baca', message: err.message }; }
  }
  async function pilihKlaim(f) {
    try { const wb = await bacaExcel(f), r = C.parseKlaim(rowsOf(wb, wb.SheetNames[0])); S.klaim = r.error ? r : Object.assign(r, { nama: f.name }); if (!r.error && !r.baris.length) S.klaim = { error: 'kosong', message: 'Tidak ada baris klaim yang terbaca.' }; }
    catch (err) { S.klaim = { error: 'baca', message: err.message }; }
  }
  async function simpanUid(btn) {
    const u = S.uid; btn.disabled = true; btn.textContent = 'Menyimpan…';
    try {
      const r = await kirim({ action: 'simpanFakturTT', dt: u.dt, bulan: u.bulan, faktur: u.faktur });
      if (r.error) { toast(r.message || r.error); btn.disabled = false; btn.textContent = 'Simpan faktur'; return; }
      toast(r.disimpan + ' faktur ' + blnNama(u.bulan) + ' tersimpan.'); S.uid = null; await muat(true);
    } catch (err) { toast('Gagal terhubung. Coba lagi.'); btn.disabled = false; btn.textContent = 'Simpan faktur'; }
  }
  async function simpanKlaim(btn, g) {
    const k = S.klaim, outlet = $('ttKOutlet').value, prog = $('ttKProg').value || $('ttKProgLain').value.trim(), aw = $('ttKAw').value, ak = $('ttKAk').value, err = m => { $('ttKErr').textContent = m; };
    if (!outlet) return err('Pilih toko.');
    if (!prog) return err('Isi nama program.');
    if (!aw || !ak || ak < aw) return err('Isi tanggal mulai dan selesai promo.');
    btn.disabled = true; btn.textContent = 'Menyimpan…';
    try {
      const r = await kirim({ action: 'simpanKlaimTT', grup_id: g.grup_id, outlet_kode: outlet, program: prog, periode_awal: aw, periode_akhir: ak, baris: k.baris });
      if (r.error) { err(r.message || r.error); btn.disabled = false; btn.textContent = 'Simpan klaim'; return; }
      toast('Klaim ' + prog + ' tersimpan, masuk bulan ' + blnNama(aw.slice(0, 7)) + '.'); S.klaim = null; await muat(true);
    } catch (e) { err('Gagal terhubung. Coba lagi.'); btn.disabled = false; btn.textContent = 'Simpan klaim'; }
  }

  /* ---- link toko ---- */
  async function aturLink(g, cabut) {
    try {
      const r = await kirim({ action: 'linkTT', grup_id: g.grup_id, cabut: !!cabut });
      if (r.error) { toast(r.message || r.error); return; }
      toast(cabut ? 'Link dicabut. Link lama tidak bisa dibuka lagi.' : 'Link baru dibuat.'); await muat(true);
    } catch (e) { toast('Gagal terhubung. Coba lagi.'); }
  }

  /* ---- muat dan login ---- */
  function enter(d, code) {
    DATA = d; CODE = code;
    window.MHBoot.done();
    $('loginScreen').hidden = true; $('appScreen').hidden = false;
    if (S.g && !grupOf(S.g)) S.g = '';
    render();
  }
  const valid = d => d && d.mode === 'tt' && Array.isArray(d.grup) && d.data && typeof d.data === 'object';
  async function muat(diam) {
    if (!diam) note('wait');
    try {
      const d = window.MHUtil.needObj(await ambil('view=tt&code=' + encodeURIComponent(CODE)));
      if (d.error || !valid(d)) throw new Error(d.message || d.error || 'balasan tidak dikenal');
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code: CODE, data: d })); } catch (e) { /* penuh / mode privat */ }
      enter(d, CODE); banner(''); note('done');
    } catch (err) { note('off'); banner('Gagal memperbarui (' + err.message + '). Ini data tersimpan.'); }
  }
  async function login(code, silent) {
    if (!FOTO_URL()) { problem('Trading Term belum diaktifkan.', silent, false); return false; }
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    CODE = code;
    let c = null; try { c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { /* rusak */ }
    if (silent && c && c.code === code && valid(c.data)) { try { enter(c.data, code); note('wait'); } catch (e) { DATA = null; } }
    try {
      const d = window.MHUtil.needObj(await ambil('view=tt&code=' + encodeURIComponent(code)));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error === 'forbidden') { try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } DATA = null; problem(d.message || 'Halaman ini hanya untuk pemilik dan Supervisor.', silent, false); return false; }
      if (d.error || !valid(d)) { if (DATA) { note('off'); banner('Gagal memperbarui (' + (d.message || d.error) + '), ini data tersimpan.'); return false; } problem('Server bermasalah: ' + (d.message || d.error || 'balasan tidak dikenal'), silent, false); return false; }
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code, data: d })); localStorage.setItem(LS_CODE, code); } catch (e) { /* mode privat */ }
      enter(d, code); banner(''); note('done');
      return true;
    } catch (err) {
      if (DATA) { note('off'); banner('Gagal memperbarui, ini data tersimpan. Ketuk muat ulang untuk coba lagi.'); return false; }
      problem('Tidak bisa terhubung ke server (' + err.message + ').', silent, false);
      return false;
    }
  }

  /* ---- peristiwa ---- */
  $('ttGrupList').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) go(b.dataset.g); });
  $('ttBack').addEventListener('click', () => go(''));
  $('ttTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(S.g, b.dataset.tab); });
  $('ttPanel').addEventListener('click', async e => {
    const g = grupOf(S.g); if (!g) return;
    let b;
    if ((b = e.target.closest('[data-up]'))) { S.up = b.dataset.up; renderGrup(); return; }
    if ((b = e.target.closest('[data-bln]'))) { dlgBulan(g, b.dataset.bln); return; }
    if ((b = e.target.closest('[data-batch]'))) { dlgBatch(g, b.dataset.batch); return; }
    if ((b = e.target.closest('[data-bayar]'))) { dlgBayar(g, b.dataset.bayar); return; }
    if (e.target.closest('#ttAddBayar')) { dlgBayar(g, ''); return; }
    if ((b = e.target.closest('#ttUidSave'))) { simpanUid(b); return; }
    if ((b = e.target.closest('#ttKSave'))) { simpanKlaim(b, g); return; }
    if (e.target.closest('#ttLinkCopy')) { const v = $('ttLinkV').value; try { await navigator.clipboard.writeText(v); toast('Link disalin.'); } catch (er) { $('ttLinkV').select(); toast('Tekan lama lalu salin.'); } return; }
    if (e.target.closest('#ttLinkNew')) { aturLink(g, false); return; }
    if ((b = e.target.closest('#ttLinkOff'))) { if (!cabutSiap) { cabutSiap = true; b.textContent = 'Ketuk lagi untuk mencabut'; return; } cabutSiap = false; aturLink(g, true); }
  });
  $('ttPanel').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (e.target.id === 'ttKProg') { $('ttKProgLainBox').hidden = e.target.value !== ''; return; }
    if (!f) return;
    // isian klaim dipertahankan saat pratinjau digambar ulang
    const keep = ['ttKOutlet', 'ttKProg', 'ttKProgLain', 'ttKAw', 'ttKAk'].reduce((o, id) => { if ($(id)) o[id] = $(id).value; return o; }, {});
    if (e.target.id === 'ttUidF') await pilihUid(f);
    else if (e.target.id === 'ttKF') await pilihKlaim(f);
    else return;
    renderGrup();
    Object.keys(keep).forEach(id => { if ($(id)) $(id).value = keep[id]; });
    if ($('ttKProgLainBox')) $('ttKProgLainBox').hidden = !$('ttKProg') || $('ttKProg').value !== '';
  });
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code, false); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;
  $('refreshBtn').addEventListener('click', () => { if (refreshing) return; refreshing = true; const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); banner(''); muat().finally(() => { refreshing = false; }); });

  const h = /#g=([^&]+)(?:&t=(\w+))?/.exec(location.hash);
  if (h) { S.g = decodeURIComponent(h[1]); S.tab = h[2] || 'ringkas'; }
  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
