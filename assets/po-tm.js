/* PO Toko Modern (tim): PO yang diunggah pembeli lewat link, stok DT, konfirmasi qty per barang, tanggal kirim, link pembeli.
   Akses pemilik, Supervisor, dan akun DT. Server: foto-server/POTM.gs (APP_CONFIG.FOTO_URL). Hitungan: assets/po-tm-calc.js. */
(function () {
  const LS_CODE = 'mh_code', CACHE_KEY = 'mh_potm_cache';
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHPoTmCalc;
  const nf = n => (+n || 0).toLocaleString('id-ID');
  const S = { f: 'aktif', buka: {} };
  let DATA = null, CODE = '', toastT, ALOK = {}, cabutSiap = false;
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const url = p => FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + p;
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3000); };
  const banner = txt => { const b = $('csBanner'); b.hidden = !txt; b.textContent = txt || ''; };
  const note = kind => { const F = window.MHFresh; if (kind === 'wait') F.set({ fetch: 'wait', text: 'Memperbarui…' }); else if (kind === 'off') F.set({ fetch: 'off' }); else F.set({ fetch: 'ok', at: Date.now() }); };
  const loginErr = msg => { $('loginErr').textContent = msg; $('loginBtn').disabled = false; $('loginBtn').textContent = 'Masuk'; };
  function problem(msg, silent, badCode) {
    if (!silent) { loginErr(msg); return; }
    if (badCode) { $('appScreen').hidden = true; $('loginScreen').hidden = false; window.MHBoot.invalid(msg); } else window.MHBoot.fail(msg);
  }

  async function ambil(p) {
    let last;
    for (let i = 0; i < 3; i++) {
      try { const res = await fetch(url(p)); if (res.ok) return window.MHWho.set(await res.json()); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
    }
    throw last;
  }
  async function kirim(body) {
    const res = await fetch(FOTO_URL(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ code: CODE, dt: DATA && DATA.dt ? DATA.dt.kode : '' }, body)) });
    if (!res.ok) throw new Error('http_' + res.status);
    return res.json();
  }

  /* ---- gambar ---- */
  const linkUrl = t => location.origin + location.pathname.replace(/po-tm\.html$/, '') + 'po-toko.html?t=' + t;
  function renderPembeli() {
    const l = DATA.pembeli;
    const was = $('pmPembeli').querySelector('details.pm-all'), aktif = l.filter(p => p.link).length;
    let h = '<details class="pm-all"' + (was && was.open ? ' open' : '') + '><summary><span class="pm-s1">Pembeli</span><span class="pm-s2">' + l.length + ' pembeli · ' + aktif + ' link aktif</span></summary><p class="fo-hint">Link unggah dan review PO untuk tiap pembeli. Pembeli hanya melihat PO miliknya.</p>';
    h += l.length ? '<ul class="fo-list">' + l.map(p => '<li class="pm-pb"><div class="fo-n"><b>' + esc(p.nama) + '</b><small>' + esc(p.pembeli_id) + ' · ' + esc(DATA.dt.nama) + ' · ' + (p.link ? 'link aktif' : 'belum ada link aktif') + '</small></div>' +
      (DATA.bolehLink ? '<div class="pm-act">' + (p.link ? '<input type="text" readonly class="pm-link" id="pmL-' + esc(p.pembeli_id) + '" value="' + esc(linkUrl(p.token)) + '" aria-label="Link ' + esc(p.nama) + '"><button type="button" class="btn plain" data-a="salin" data-id="' + esc(p.pembeli_id) + '">Salin</button>' +
        '<button type="button" class="btn plain" data-a="link" data-id="' + esc(p.pembeli_id) + '">Buat link baru</button><button type="button" class="btn plain" data-a="cabut" data-id="' + esc(p.pembeli_id) + '">Cabut</button>' :
        '<button type="button" class="btn main" data-a="link" data-id="' + esc(p.pembeli_id) + '">Buat link</button>') + '</div>' : '') + '</li>').join('') + '</ul>' : '<p class="fo-hint">Belum ada pembeli.</p>';
    if (DATA.bolehLink) h += '<details class="how"><summary>Tambah pembeli</summary><div class="pm-baru"><p class="fo-hint">Pembeli baru terikat ke <b>' + esc(DATA.dt.nama) + '</b> (' + esc(DATA.dt.kode) + '): stok, harga, dan intransit mengikuti DT ini, dan PO-nya hanya muncul di DT ini. Salah DT? Ganti DT dulu.</p><label class="pm-lbl" for="pmId">Kode pembeli (huruf atau angka, mis. TMJS)<input class="pm-cat" id="pmId" maxlength="10" autocomplete="off" autocapitalize="characters"></label><label class="pm-lbl" for="pmNama">Nama pembeli<input class="pm-cat" id="pmNama" maxlength="80" autocomplete="off"></label><button type="button" class="btn main" data-a="pembeli">Simpan pembeli</button></div></details>';
    $('pmPembeli').innerHTML = h + '</details>';
  }
  const tglInput = (id, v) => '<input type="date" class="pm-tgl" id="' + id + '" value="' + esc(v || '') + '">';
  const hargaMap = () => { const m = {}; (DATA.produk || []).forEach(r => { if (r[4]) m[r[0]] = r[4]; }); return m; };
  const nilaiFn = () => C.nilaiKarton(null, hargaMap());
  const rp = n => 'Rp ' + Math.round(+n || 0).toLocaleString('id-ID');
  /** Info stok dan intransit satu barang untuk membantu menentukan estimasi. */
  function infoSku(b, a) {
    const sku = (C.peta(DATA.produk)[b.barcode] || {}).sku, it = sku ? C.intransitDekat(DATA.intransit, sku, DATA.hariIni) : null;
    return it ? 'Intransit ' + nf(it.total) + ' karton, terdekat ' + nf(it.qty) + ' ETA ' + C.tglPendek(it.eta) + (it.lewat ? ' (lewat, cek shipment)' : '') + ' · shipment ' + it.shipment : (sku ? 'Tidak ada intransit' : 'Barcode belum dipetakan');
  }
  /** Harga berlaku per karton (dengan PPN) dari HARGA_PL, per barcode. */
  const hargaPpn = (bc, b) => (b && +b.harga > 0) ? +b.harga : (hargaMap()[bc] || 0);
  const nilaiTeks = (q, h) => h ? rp((+q || 0) * h) : '–';
  const nilaiPo = po => po.baris.reduce((t, b) => t + (b.qty_konfirm != null ? b.qty_konfirm : po.status === 'diterima' ? ((ALOK[po.no_po] || { baris: {} }).baris[b.no] || { alok: 0 }).alok : 0) * C.exPpn(hargaPpn(b.barcode, b)), 0);
  /** Harga, nilai, dan peluang intransit satu barang, dibaca seperti PO IDM: shipment mana, ETA kapan, apakah menutup kekurangan. */
  function skuDetail(b, kurang) {
    const sku = (C.peta(DATA.produk)[b.barcode] || {}).sku, h = C.exPpn(hargaPpn(b.barcode, b));
    let o = '<small class="pm-hrg">' + (h ? 'Harga ' + rp(h) + '/karton tanpa PPN' + (b.harga ? ' (dikunci saat konfirmasi)' : '') : 'Harga belum ada di daftar harga') + '</small>';
    if (!sku) return o;
    const pl = C.peluangIntransit(DATA.intransit, sku, DATA.hariIni, kurang);
    if (!pl.list.length) return o + (kurang > 0 ? '<small class="pm-it0">Kurang ' + nf(kurang) + ' karton, tidak ada intransit: perlu PO tambahan atau Barkos.</small>' : '');
    const ket = kurang > 0 ? (pl.cukup ? 'menutup kekurangan, ETA ' + C.tglPendek(pl.tutup) : 'menutup sebagian (' + nf(pl.total) + ' dari ' + nf(kurang) + ')') : 'ada intransit';
    return o + '<details class="pm-it"' + (kurang > 0 ? ' open' : '') + '><summary>Intransit ' + nf(pl.total) + ' karton · ' + esc(ket) + '</summary><ul>' + pl.list.map(e => '<li><b>' + esc(e.shipment) + '</b> ' + nf(e.qty) + ' karton · ETA ' + esc(C.tglPendek(e.eta)) + (e.lewat ? ' <em>(lewat, cek sudah masuk stok)</em>' : '') + (kurang > 0 ? ' · kumulatif ' + nf(e.kum) : '') + '</li>').join('') + '</ul></details>';
  }
  function kartu(po) {
    const st = C.STATUS[po.status] || { tim: [po.status, ''] }, a = ALOK[po.no_po] || { baris: {}, qty: 0, alok: 0, sl: null }, tot = C.total(po), pb = DATA.pembeli.find(p => p.pembeli_id === po.pembeli_id);
    const confirm = po.status === 'diterima' || po.status === 'dikonfirmasi', jalan = po.status === 'dikonfirmasi' || po.status === 'tanggal_dipilih' || po.status === 'sebagian';
    const kirimTot = po.baris.reduce((s, b) => s + C.barisInfo(b).terkirim, 0);
    const baris = po.baris.map(b => {
      const x = a.baris[b.no] || { alok: 0, status: 'kosong' }, i = C.barisInfo(b), saran = b.qty_konfirm != null ? b.qty_konfirm : x.alok;
      const lbl = { lengkap: 'Stok cukup', sebagian: 'Stok kurang', kosong: 'Stok kosong', tanpa_sku: 'Barcode belum dipetakan' }[x.status];
      const kurang = confirm ? Math.max(0, b.qty - x.alok) : (b.tutup ? 0 : i.sisa), detail = skuDetail(b, kurang);
      const kir = b.kirim && b.kirim.length ? '<small>Terkirim ' + nf(i.terkirim) + ': ' + b.kirim.map(k => nf(k.qty) + ' pada ' + esc(C.tglPendek(k.tanggal))).join(', ') + '</small>' : '';
      const sisa = jalan && i.sisa > 0 && !b.tutup ? '<small class="pm-sisa">Sisa ' + nf(i.sisa) + ' karton' + (b.rencana_tgl ? ', estimasi ' + esc(C.tglPendek(b.rencana_tgl)) : ', belum ada estimasi') + '</small>' : b.tutup ? '<small class="pm-sisa tutup">Ditutup, tidak dipenuhi' + (i.sisa ? ' (' + nf(i.sisa) + ')' : '') + ': ' + esc(b.alasan_tutup || '-') + '</small>' : '';
      return '<li class="pm-b ' + esc(x.status) + '"><div class="pm-bn"><b>' + esc(b.nama) + '</b><small>' + esc(b.barcode) + (b.ket ? ' · ' + esc(b.ket) : '') + '</small><small>Pesan ' + nf(b.qty) + ' karton' + (po.status === 'diterima' ? ' · tersedia ' + nf(x.alok) + ' <span class="pm-st ' + esc(x.status) + '">' + esc(lbl) + '</span>' : (b.qty_konfirm != null ? ' · dikonfirmasi ' + nf(b.qty_konfirm) : '')) + '</small>' + kir + sisa + detail + '</div><div class="pm-bq">' +
        (confirm ? '<div class="pm-ql"><span>Konfirmasi</span><div class="pm-st2"><button type="button" class="pm-sb" data-a="kurang" aria-label="Kurangi ' + esc(b.nama) + '">−</button><input type="number" min="0" max="' + b.qty + '" step="1" inputmode="numeric" class="pm-q" data-no="' + b.no + '" value="' + saran + '" data-h="' + C.exPpn(hargaPpn(b.barcode, b)) + '" aria-label="Qty konfirmasi ' + esc(b.nama) + '"><button type="button" class="pm-sb" data-a="tambah" aria-label="Tambah ' + esc(b.nama) + '">+</button></div><b class="pm-nl">' + nilaiTeks(saran, C.exPpn(hargaPpn(b.barcode, b))) + '</b></div>' : (b.qty_konfirm != null && C.exPpn(hargaPpn(b.barcode, b)) ? '<div class="pm-ql"><span>Nilai</span><b class="pm-nl">' + rp(b.qty_konfirm * C.exPpn(hargaPpn(b.barcode, b))) + '</b></div>' : '')) + '</div></li>';
    }).join('');
    let aksi = '';
    if (confirm) aksi += '<p class="pm-tot">Nilai konfirmasi: <b class="pm-nt">' + rp(nilaiPo(po)) + '</b> <small>tanpa PPN, mengikuti jumlah konfirmasi</small></p><label class="pm-lbl" for="pmCat-' + esc(po.no_po) + '">Catatan untuk tim (internal)<input class="pm-cat" id="pmCat-' + esc(po.no_po) + '" maxlength="200" value="' + esc(po.catatan_tim || '') + '"></label><button type="button" class="btn main" data-a="konfirmasi" data-po="' + esc(po.no_po) + '">' + (po.status === 'diterima' ? 'Konfirmasi dan tawarkan tanggal' : 'Simpan konfirmasi baru') + '</button> ';
    if (jalan) {
      const awal = !kirimTot, bisa = po.baris.filter(b => C.barisInfo(b).sisa > 0 && !b.tutup);
      if (bisa.length) {
        aksi += '<div class="pm-sec"><h3>Catat pengiriman</h3><p class="fo-hint">Isi tanggal dan berapa karton yang benar-benar dikirim. Boleh dicatat beberapa kali untuk PO yang sama.</p><label class="pm-lbl" for="pmKt-' + esc(po.no_po) + '">Tanggal kirim' + tglInput('pmKt-' + esc(po.no_po), po.tanggal_pilih || DATA.hariIni) + '</label><ul class="pm-bl">' + bisa.map(b => {
          const i = C.barisInfo(b), def = awal ? Math.min(i.sisa, b.qty_konfirm == null ? 0 : b.qty_konfirm) : 0;
          return '<li class="pm-b"><div class="pm-bn"><b>' + esc(b.nama) + '</b><small>Sisa ' + nf(i.sisa) + ' karton</small></div><label class="pm-ql"><span>Kirim</span><input type="number" min="0" max="' + i.sisa + '" step="1" inputmode="numeric" class="pm-k" data-no="' + b.no + '" value="' + def + '" aria-label="Qty dikirim ' + esc(b.nama) + '"></label></li>';
        }).join('') + '</ul><button type="button" class="btn main" data-a="kirimcatat" data-po="' + esc(po.no_po) + '">Simpan pengiriman</button></div>';
        aksi += '<div class="pm-sec"><h3>Rencana sisa</h3><p class="fo-hint">Untuk barang yang belum terkirim penuh: isi estimasi tanggal pemenuhan (pembeli ikut melihat), atau tutup sebagai tidak dipenuhi (masuk rekap loss).</p><ul class="pm-bl">' + bisa.map(b => {
          const i = C.barisInfo(b), it = (C.peta(DATA.produk)[b.barcode] || {}).sku ? C.intransitDekat(DATA.intransit, C.peta(DATA.produk)[b.barcode].sku, DATA.hariIni) : null, tg = b.rencana_tgl || (it && !it.lewat ? it.eta : '');
          return '<li class="pm-b pm-rn" data-no="' + b.no + '"><div class="pm-bn"><b>' + esc(b.nama) + '</b><small>Sisa ' + nf(i.sisa) + ' karton · ' + esc(infoSku(b)) + '</small>' +
            '<label class="pm-lbl">Estimasi dipenuhi' + tglInput('', tg).replace('class="pm-tgl"', 'class="pm-tgl pm-rt"') + '</label><label class="pm-lbl">Keterangan (dilihat pembeli)<input class="pm-cat pm-rk" maxlength="80" value="' + esc(b.rencana_ket || '') + '"></label>' +
            '<label class="pm-cek"><input type="checkbox" class="pm-tt"> Tidak dipenuhi (tutup sisa ini)</label><input class="pm-cat pm-ra" maxlength="80" placeholder="Alasan tidak dipenuhi (dilihat pembeli)"></div></li>';
        }).join('') + '</ul><button type="button" class="btn main" data-a="rencana" data-po="' + esc(po.no_po) + '">Simpan rencana sisa</button></div>';
      }
    }
    if (po.status !== 'selesai' && po.status !== 'batal' && po.status !== 'sebagian') aksi += '<div class="pm-batal"><input id="pmAl-' + esc(po.no_po) + '" maxlength="160" placeholder="Alasan batal (dilihat pembeli)" aria-label="Alasan batal"><button type="button" class="btn plain" data-a="batal" data-po="' + esc(po.no_po) + '">Batalkan PO</button></div>';
    const tgl = po.status === 'dikonfirmasi' ? 'Pilihan tanggal untuk pembeli: ' + po.tanggal_opsi.map(C.tglPendek).join(', ') : po.status === 'tanggal_dipilih' ? 'Pembeli memilih ' + C.tglPendek(po.tanggal_pilih) : po.status === 'batal' ? 'Alasan: ' + (po.alasan_batal || '-') : '';
    return '<details class="card pm-po" data-po="' + esc(po.no_po) + '"' + (S.buka[po.no_po] !== undefined ? (S.buka[po.no_po] ? ' open' : '') : (po.status === 'diterima' ? ' open' : '')) + '><summary><span class="pm-sum"><b>' + esc(po.no_po) + '</b><small>' + esc(pb ? pb.nama : po.pembeli_id) + ' · ' + esc(C.jam(po.dibuat_pada)) + ' · ' + nf(tot) + ' karton' + (nilaiPo(po) ? ' · ' + rp(nilaiPo(po)) : '') +
      (kirimTot ? ' · terkirim ' + nf(kirimTot) : '') + (po.status === 'diterima' && a.sl != null ? ' · stok cukup ' + Math.round(a.sl * 100) + '%' : '') + '</small></span><span class="tag ' + esc(st.tim[1]) + '">' + esc(st.tim[0]) + '</span></summary>' +
      (po.catatan_pembeli ? '<p class="fo-hint">Catatan pembeli: ' + esc(po.catatan_pembeli) + '</p>' : '') + (tgl ? '<p class="fo-hint">' + esc(tgl) + '</p>' : '') + '<ul class="pm-bl">' + baris + '</ul>' + aksi + '</details>';
  }
  function renderLoss() {
    const r = C.rekapLoss(DATA.po, nilaiFn()), t = r.total, pc = x => x == null ? '–' : Math.round(x * 100) + '%';
    if (!t.pesan) return '<section class="card"><div class="empty">Belum ada PO yang bisa direkap.</div></section>';
    const kpi = (l, v, sub) => '<div class="kpi"><div class="l">' + l + '</div><div class="v">' + v + '</div><div class="s">' + sub + '</div></div>';
    let h = '<section class="card"><div class="st-h"><div><h2>Rekap loss</h2><p>Loss = barang yang tidak jadi dikirim ke pembeli (ditutup tim, atau PO dibatalkan tim). PO yang dibatalkan pembeli tidak dihitung.</p></div></div><div class="kpis">' +
      kpi('Fill rate', pc(r.fillRate), nf(t.terkirim) + ' dari ' + nf(t.pesan) + ' karton terkirim') + kpi('Service level', pc(r.sl), 'terkirim / yang sudah selesai diurus') + kpi('Loss', nf(t.loss) + ' karton', t.nilaiLoss ? 'perkiraan ' + rp(t.nilaiLoss) + ' tanpa PPN' : 'nilai belum ada harga') + kpi('Masih terbuka', nf(t.open) + ' karton', nf(t.tanpaRencana) + ' belum punya estimasi') + '</div></section>';
    if (t.tanpaRencana) h += '<div class="banner" role="status">' + nf(t.tanpaRencana) + ' karton sisa belum punya estimasi tanggal. Isi Rencana sisa di PO terkait supaya pembeli tahu kapan dipenuhi, atau tutup bila memang tidak bisa.</div>';
    h += '<section class="card"><div class="st-h"><div><h2>Barang dengan loss dan sisa terbesar</h2><p>Dahulukan yang punya intransit; yang tanpa intransit perlu PO tambahan atau Barkos.</p></div></div><ul class="pm-bl">' + r.barang.slice(0, 20).map(x => {
      const sku = (C.peta(DATA.produk)[x.barcode] || {}).sku, it = sku ? C.intransitDekat(DATA.intransit, sku, DATA.hariIni) : null;
      return '<li class="pm-b"><div class="pm-bn"><b>' + esc(x.nama) + '</b><small>' + esc(x.barcode) + '</small><small>Loss ' + nf(x.loss) + ' · terbuka ' + nf(x.open) + ' · dipesan ' + nf(x.pesan) + ' · terkirim ' + nf(x.terkirim) + '</small><small>' + esc(it ? 'Intransit ' + nf(it.total) + ' karton, terdekat ETA ' + C.tglPendek(it.eta) : sku ? 'Tidak ada intransit' : 'Barcode belum dipetakan') + '</small></div></li>';
    }).join('') + '</ul></section>';
    h += '<section class="card"><div class="st-h"><div><h2>Per bulan</h2></div></div><div class="scroll"><table><thead><tr><th>Bulan</th><th class="n">PO</th><th class="n">Pesan</th><th class="n">Terkirim</th><th class="n">Loss</th><th class="n">Terbuka</th></tr></thead><tbody>' +
      r.bulan.map(b => '<tr><td>' + esc(b.bulan) + '</td><td class="n">' + b.po + '</td><td class="n">' + nf(b.pesan) + '</td><td class="n">' + nf(b.terkirim) + '</td><td class="n">' + nf(b.loss) + '</td><td class="n">' + nf(b.open) + '</td></tr>').join('') + '</tbody></table></div></section>';
    if (r.alasan.length) h += '<section class="card"><div class="st-h"><div><h2>Alasan loss</h2></div></div><ul class="fo-list">' + r.alasan.map(x => '<li class="pm-pb"><div class="fo-n"><b>' + esc(x.alasan) + '</b><small>' + nf(x.qty) + ' karton</small></div></li>').join('') + '</ul></section>';
    return h;
  }
  function renderList() {
    if (S.f === 'loss') { $('pmList').innerHTML = renderLoss(); return; }
    const l = DATA.po.filter(p => S.f === 'semua' || (p.status !== 'selesai' && p.status !== 'dikirim' && p.status !== 'batal'));
    const urut = { diterima: 0, sebagian: 1, tanggal_dipilih: 2, dikonfirmasi: 3, selesai: 4, dikirim: 4, batal: 5 };
    l.sort((x, y) => (urut[x.status] - urut[y.status]) || (x.dibuat_pada < y.dibuat_pada ? 1 : -1));
    $('pmList').innerHTML = l.length ? l.map(kartu).join('') : '<section class="card"><div class="empty">' + (S.f === 'aktif' ? 'Tidak ada PO yang perlu diurus.' : 'Belum ada PO.') + '</div></section>';
  }
  function render() {
    ALOK = C.alokasi(DATA.po, C.stokMap(DATA.stok), C.peta(DATA.produk));
    $('pmDt').textContent = DATA.dt.nama;
    $('pmStokInfo').textContent = DATA.tglStok ? 'Stok DT per ' + C.tglPendek(DATA.tglStok) + '. PO yang masuk lebih dulu mendapat stok lebih dulu; PO yang sudah dikonfirmasi menahan stoknya.' : 'Stok DT belum ada. Kolom stok akan kosong.';
    document.querySelectorAll('#pmSeg [data-f]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === S.f)));
    renderPembeli(); renderList();
  }

  /* ---- muat dan login ---- */
  function enter(d, code) {
    DATA = d; CODE = code;
    window.MHBoot.done();
    $('loginScreen').hidden = true; $('appScreen').hidden = false;
    render();
  }
  const valid = d => d && d.mode === 'potm' && Array.isArray(d.po) && Array.isArray(d.pembeli);
  async function muat(diam) {
    if (!diam) note('wait');
    try {
      const d = window.MHUtil.needObj(await ambil('view=potm&code=' + encodeURIComponent(CODE) + (DATA && DATA.dt ? '&dt=' + encodeURIComponent(DATA.dt.kode) : '')));
      if (d.error || !valid(d)) throw new Error(d.message || d.error || 'balasan tidak dikenal');
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code: CODE, data: d })); } catch (e) { /* penuh */ }
      enter(d, CODE); banner(''); note('done');
    } catch (err) { note('off'); banner('Gagal memperbarui (' + err.message + '). Ini data tersimpan.'); }
  }
  async function login(code, silent) {
    if (!FOTO_URL()) { problem('PO Toko Modern belum diaktifkan.', silent, false); return false; }
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    CODE = code;
    let c = null; try { c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { /* rusak */ }
    if (silent && c && c.code === code && valid(c.data)) { try { enter(c.data, code); note('wait'); } catch (e) { DATA = null; } }
    try {
      const d = window.MHUtil.needObj(await ambil('view=potm&code=' + encodeURIComponent(code)));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error === 'forbidden' || d.error === 'unknown_dt') { try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } DATA = null; problem(d.message || 'Akun ini tidak bisa membuka halaman ini.', silent, false); return false; }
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

  /* ---- aksi ---- */
  async function aksi(btn, body, ok) {
    btn.disabled = true;
    try { const r = await kirim(body); if (r.error) { toast(r.message || 'Gagal.'); btn.disabled = false; return; } toast(ok); await muat(true); }
    catch (e) { toast('Tidak bisa terhubung. Coba lagi.'); btn.disabled = false; }
  }
  document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.po) S.buka[d.dataset.po] = d.open; }, true);
  $('pmSeg').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { S.f = b.dataset.f; render(); } });
  let pembeliSiap = false;
  $('pmPembeli').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, id = b.dataset.id;
    if (a === 'salin') { const v = $('pmL-' + id).value; try { await navigator.clipboard.writeText(v); toast('Link disalin.'); } catch (er) { $('pmL-' + id).select(); toast('Tekan lama lalu salin.'); } }
    else if (a === 'link') aksi(b, { action: 'potmLink', pembeli_id: id }, 'Link dibuat. Link lama tidak berlaku lagi.');
    else if (a === 'cabut') { if (!cabutSiap) { cabutSiap = true; b.textContent = 'Ketuk lagi untuk mencabut'; return; } cabutSiap = false; aksi(b, { action: 'potmLink', pembeli_id: id, cabut: true }, 'Link dicabut.'); }
    else if (a === 'pembeli') { if (!pembeliSiap) { pembeliSiap = true; b.textContent = 'Ketuk lagi: simpan untuk ' + DATA.dt.nama; return; } pembeliSiap = false; aksi(b, { action: 'potmPembeli', pembeli_id: ($('pmId').value || '').trim(), nama: ($('pmNama').value || '').trim() }, 'Pembeli disimpan.'); }
  });
  function hitungNilai(po) {
    let t = 0;
    po.querySelectorAll('.pm-q').forEach(i => { const h = +i.dataset.h || 0, q = Math.max(0, Math.min(+i.max || 0, Math.floor(+i.value || 0))), o = i.closest('.pm-ql').querySelector('.pm-nl'); t += q * h; if (o) o.textContent = nilaiTeks(q, h); });
    const nt = po.querySelector('.pm-nt'); if (nt) nt.textContent = rp(t);
  }
  $('pmList').addEventListener('input', e => { if (e.target.classList.contains('pm-q')) hitungNilai(e.target.closest('.pm-po')); });
  $('pmList').addEventListener('click', e => {
    const sb = e.target.closest('.pm-sb');
    if (sb) { const i = sb.parentNode.querySelector('.pm-q'), v = Math.floor(+i.value || 0) + (sb.dataset.a === 'tambah' ? 1 : -1); i.value = Math.max(0, Math.min(+i.max, v)); hitungNilai(i.closest('.pm-po')); return; }
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, no = b.dataset.po, card = b.closest('.pm-po');
    if (a === 'konfirmasi') {
      const baris = [...card.querySelectorAll('.pm-q')].map(i => ({ no: +i.dataset.no, qty_konfirm: i.value === '' ? NaN : +i.value }));
      aksi(b, { action: 'potmKonfirmasi', no_po: no, baris: baris, catatan_tim: ($('pmCat-' + no) || {}).value || '' }, 'PO dikonfirmasi. Pembeli bisa memilih tanggal kirim.');
    } else if (a === 'kirimcatat') {
      const baris = [...card.querySelectorAll('.pm-k')].map(i => ({ no: +i.dataset.no, qty: i.value === '' ? 0 : +i.value }));
      aksi(b, { action: 'potmKirimCatat', no_po: no, tanggal: ($('pmKt-' + no) || {}).value || '', baris: baris }, 'Pengiriman dicatat. Pembeli ikut melihatnya.');
    } else if (a === 'rencana') {
      const baris = [...card.querySelectorAll('.pm-rn')].map(li => ({ no: +li.dataset.no, rencana_tgl: li.querySelector('.pm-rt').value, rencana_ket: li.querySelector('.pm-rk').value, tutup: li.querySelector('.pm-tt').checked, alasan_tutup: li.querySelector('.pm-ra').value }));
      aksi(b, { action: 'potmRencana', no_po: no, baris: baris }, 'Rencana sisa disimpan. Pembeli ikut melihatnya.');
    } else if (a === 'batal') {
      const al = ($('pmAl-' + no) || {}).value || '';
      if (!al.trim()) { toast('Tulis alasan batal dulu.'); return; }
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Ketuk lagi untuk membatalkan'; return; }
      aksi(b, { action: 'potmBatal', no_po: no, alasan: al }, 'PO dibatalkan.');
    }
  });
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code, false); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;
  $('refreshBtn').addEventListener('click', () => { if (refreshing) return; refreshing = true; const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); banner(''); muat().finally(() => { refreshing = false; }); });
  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
