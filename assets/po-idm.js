/* Halaman PO IDM: unggah zip PO Indomaret, status kelengkapan dan harga per PO, konfirmasi kirim, Barkos, master PLU dan harga.
   Data dari Apps Script ?view=poidm (Code.gs hanya menyimpan dan membaca); hitungan di assets/po-calc.js, pembaca file di assets/po-parse.js.
   "Hari ini" selalu data.today dari server (WIT), tidak pernah dari jam HP. Semua teks dari file atau Sheet lewat esc(). */
(function () {
  const LS_CODE = 'mh_code', CACHE_KEY = 'mh_po_cache';   // kode sama dengan halaman lain, tanpa login ulang
  const $ = id => document.getElementById(id);
  const U = window.MHUtil, esc = U.esc, P = window.MHPoParse, C = window.MHPoCalc;
  // Tiga halaman IDM berbagi skrip dan data ini: <body data-hal="po|stok|barkos">
  const HAL = ['stok', 'barkos'].indexOf(document.body.dataset.hal) >= 0 ? document.body.dataset.hal : 'po';
  const S = { bkv: '', tab: HAL, st: 'Y', altOnly: false, sk: '', sq: '', item: null, sbu: new Set(), scat: new Set(), sbr: new Set(), rk: new Set(), go: {}, itemUp: false, em: {}, emk: 'aam', emp: false, f: 'semua', q: '', open: new Set(), more: 60, conf: '', busy: '', msg: {}, up: null, bk: null, map: null, hrg: null, dt: '', tg: new Set(), pick: new Set(), sl: { tg: false, po: false, jn: false, bl: false, sbu: false, scat: false, sbr: false }, slq: { tg: '', po: '', jn: '', bl: '', sbu: '', scat: '', sbr: '' }, um: new Set(), kat: '', nk: 5, bk_k: '', nb: 8, ns: 8, fp: false, nm: 4, jn: new Set(), bl: new Set(), hideNu: true, it: null, itOpen: false };
  let DATA = null, VIEW = null, SUM = null, BK = [], BKFULL = [], POBY = {}, STK = [], BKP = {}, TREN = null, CODE = '', REKAP = null, BEDA = [], LS = { detail: [], rekap: [] }, RJ = [];

  /* ---------- format ---------- */
  const BLN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = (iso, yr) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (+m[3]) + ' ' + BLN[+m[2]] + (yr ? ' ' + m[1] : '') : '–'; };
  const jam = iso => { const m = /T(\d{2}):(\d{2})/.exec(String(iso || '')); return tgl(iso) + (m ? ' ' + m[1] + '.' + m[2] : ''); };
  const nf = v => Math.round(+v || 0).toLocaleString('id-ID');
  const rp = v => v == null || !isFinite(v) ? '–' : 'Rp ' + nf(v);
  const pct = p => p == null || !isFinite(p) ? '–' : (p >= 1 ? 100 : Math.max(0, Math.floor(p * 100))) + '%';
  const oleh = o => { const m = /^(dt|pusat):(.*)$/.exec(String(o || '')); return m ? (m[1] === 'pusat' ? 'pusat' : 'DT ' + m[2]) : String(o || ''); };
  const ICO = {
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"/>',
    down: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>', l: '<path d="M15 6l-6 6 6 6"/>', r: '<path d="M9 6l6 6-6 6"/>',
    warn: '<path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
    ok: '<path d="M5 12l5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  };
  const svg = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICO[k] + '</svg>';
  /* Bagian lipat: judul + ringkasan satu baris selalu tampil; isi dibuka/tutup. Status buka disimpan di perangkat ini. */
  const FOLD_KEY = 'mh_po_fold';
  let FOLD = {}; try { FOLD = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {}; } catch (e) { FOLD = {}; }
  const isOpen = (k, def) => k in FOLD ? !!FOLD[k] : !!def;
  function fold(k, title, sub, body, def, cls) {
    const o = isOpen(k, def), id = 'fd-' + k;
    return '<section class="card po-fold' + (cls ? ' ' + cls : '') + '"><button type="button" class="po-fh" data-fold="' + esc(k) + '" aria-expanded="' + o + '" aria-controls="' + id + '">' +
      '<span class="ch-t"><span class="po-fh-t">' + title + '</span>' + (sub ? '<span class="ch-s">' + sub + '</span>' : '') + '</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' +
      '<div class="po-fb" id="' + id + '"' + (o ? '' : ' hidden') + '>' + body + '</div></section>';
  }
  const head = (t, sub, right) => '<div class="card-head"><span class="ci">' + svg('box') + '</span><div class="ch-t"><h2>' + t + '</h2>' + (sub ? '<p class="ch-s">' + sub + '</p>' : '') + '</div>' + (right || '') + '</div>';
  const msgHtml = k => { const m = S.msg[k]; return m ? '<p class="po-msg' + (m.bad ? ' bad' : '') + '" role="' + (m.bad ? 'alert' : 'status') + '">' + esc(m.text) + '</p>' : ''; };

  /* ---------- jaringan ---------- */
  const base = () => (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
  async function fetchView(code, dt) {
    const b = base(), url = b + (b.includes('?') ? '&' : '?') + 'view=poidm&code=' + encodeURIComponent(code) + (dt ? '&dt=' + encodeURIComponent(dt) : '') + (HAL === 'stok' || HAL === 'barkos' ? '&hal=' + HAL : '');
    let last;
    for (let i = 0; i < 4; i++) {   // Apps Script kadang membalas 404 sesaat
      try { const res = await fetch(url); if (res.ok) return (window.MHWho ? window.MHWho.set(await res.json()) : await res.json()); last = new Error('http_' + res.status); } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
    throw last;
  }
  /* text/plain menghindari CORS preflight ke Apps Script (pola assets/app.js). */
  async function post(action, body) {
    const res = await fetch(base(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, code: CODE, dt: DATA && DATA.dt ? DATA.dt.kode : '' }, body)) });
    if (!res.ok) throw new Error('http_' + res.status);
    const d = U.needObj(await res.json());
    if (d.error) throw new Error(d.message || d.error);
    return d;
  }

  const savedNote = () => 'Data tersimpan dari ' + tgl(DATA.today, 1) + '; status expired/H+6 dihitung per tanggal itu.';
  function banner(txt) { const b = $('csBanner'); b.hidden = !txt; b.textContent = txt || ''; }
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2200); }
  function loginErr(msg) { $('loginErr').textContent = msg; $('loginBtn').disabled = false; $('loginBtn').textContent = 'Masuk'; }
  function problem(msg, silent, badCode) {
    if (!silent) { loginErr(msg); return; }
    if (badCode) { $('appScreen').hidden = true; $('loginScreen').hidden = false; window.MHBoot.invalid(msg); } else window.MHBoot.fail(msg);
  }
  function readCache(code) { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); if (c && c.code === code && c.data && c.data.mode === 'poidm') return c; } catch (e) { /* salinan rusak */ } return null; }
  function writeCache(code, data) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code, data, at: Date.now() })); } catch (e) { /* penuh / mode privat */ } }

  /* Status stok di header: dihitung dari data.today server, bukan jam HP. */
  function freshInfo(d) {
    const F = window.MHFresh;
    if (!d.stokTanggal) return { lvl: 'late', short: 'Stok belum ada', long: 'Stok gudang DT belum pernah diunggah. Status kelengkapan PO belum bisa dihitung.' };
    const exp = F.expected(d.today), lag = Math.round((Date.parse(exp) - Date.parse(d.stokTanggal)) / 86400000), late = lag > 2;
    return { lvl: late ? 'late' : 'ok', short: late ? 'Stok telat ' + lag + ' hari' : 'Sudah update', long: 'Stok gudang per ' + tgl(d.stokTanggal, 1) + '. Seharusnya sudah s.d. ' + tgl(exp, 1) + (late ? ', jadi telat ' + lag + ' hari.' : '. Sudah update.') };
  }

  /* ---------- hitungan dan urutan ---------- */
  const RANK = { terkirim: 2, mati_kosong: 2, expired_belum: 1, digantikan: 3 };
  const VER = { idm: 'Versi IDM', cf: 'Versi CF ULI' };
  /* Barkos punya dua versi report; semua hitungan barkos memakai versi yang dipilih (bawaan: yang terakhir diunggah). */
  function pakaiVersi() { const v = DATA.barkosVersi && DATA.barkosVersi[S.bkv]; if (v) { DATA.barkos = v.barkos; DATA.barkosHist = v.hist; } }
  const verNow = () => (DATA.barkos && VER[DATA.barkos.sumber]) || '';
  function compute() {
    pakaiVersi();
    VIEW = C.allocate(DATA, DATA.today); SUM = C.ringkas(VIEW);
    REKAP = C.rekap(VIEW); BEDA = C.bedaHarga(VIEW); LS = C.lossSku(VIEW); RJ = C.rekapJenis(VIEW);
    BKFULL = DATA.barkos ? C.barkosMatch(DATA, VIEW) : []; BK = BKFULL; POBY = {}; VIEW.po.forEach(p => { POBY[p.no_po] = p; });
    STK = HAL === 'stok' ? C.stokAktif(DATA) : [];
    TREN = HAL === 'stok' ? null : C.barkosTren(DATA);
    BKP = {}; BKFULL.filter(r => r.kategori === 'penuhi').forEach(r => r.po.forEach(x => { if (x.dapat > 0) (BKP[x.no_po] = BKP[x.no_po] || {})[r.plu] = true; }));
    VIEW.po.sort((a, b) => (RANK[a.status] || 0) - (RANK[b.status] || 0) || (a.aktif ? (a.tgl_expired < b.tgl_expired ? -1 : a.tgl_expired > b.tgl_expired ? 1 : a.tgl_po < b.tgl_po ? -1 : 1) : (a.tgl_expired > b.tgl_expired ? -1 : 1)));
  }
  const FILTERS = [
    ['semua', 'Semua', () => true], ['lengkap', 'Lengkap', p => p.status === 'lengkap'], ['kurang', 'Kurang', p => p.status === 'kurang'],
    ['harga', 'Harga beda', p => p.status !== 'terkirim' && p.status !== 'digantikan' && p.hargaBeda > 0], ['h6', 'H+6', p => p.aktif && p.flags.h6], ['barkos', 'Barkos', p => !!BKP[p.no_po]],
    ['expired', 'PO Mati', p => p.status === 'expired_belum'], ['kosong', 'Tidak terpenuhi', p => p.status === 'mati_kosong'], ['kirim', 'Sudah kirim', p => p.status === 'terkirim'], ['diganti', 'Diganti', p => p.status === 'digantikan'],
  ];
  const fOf = k => (FILTERS.find(f => f[0] === k) || FILTERS[0])[2];
  /* Filter tanggal terbit PO dan pilihan NO PO (salesman mengerjakan satu per satu).
     Pilihan NO PO disimpan di perangkat ini per DT; kosong = semua PO. */
  const poDay = p => String(p.tgl_po || '').slice(0, 10);   // filter tanggal = tanggal terbit PO (bukan tanggal unggah)
  const tgOk = p => !S.tg.size || S.tg.has(poDay(p));
  const jnOk = p => !S.jn.size || S.jn.has(p.jenis);
  const blOk = p => !S.bl.size || S.bl.has(poDay(p).slice(0, 7));          // bulan terbit PO (YYYY-MM)
  const nuOk = p => !S.hideNu || p.status !== 'non_uli';                    // PO yang seluruh barangnya bukan Unilever
  /* Rekap loss, pemenuhan per jenis, dan SKU follow up ikut filter Bulan, Tanggal, Jenis, dan NO PO (bukan chip status/cari). */
  const rkOk = p => blOk(p) && tgOk(p) && jnOk(p) && pickOk(p);
  const rkFiltered = () => S.bl.size || S.tg.size || S.jn.size || S.pick.size;
  function recalcRekap() { const v = { po: VIEW.po.filter(rkOk) }; REKAP = C.rekap(v); LS = C.lossSku(v); RJ = C.rekapJenis(v); }
  const NU_KEY = 'mh_po_hidenu';
  try { const v = localStorage.getItem(NU_KEY); if (v != null) S.hideNu = v === '1'; } catch (e) { /* mode privat */ }
  /* Jenis PO: reguler (umur 6-7 hari), CMO (1-2 hari), lain = ditandai non reguler lain, cek = umur lain, diparkir menunggu tanda. */
  const JN = { reguler: 'Reguler', cmo: 'CMO', lain: 'Non reguler lain', cek: 'Jenis belum jelas' };
  const umurTxt = p => p.umur == null ? 'umur ?' : 'umur ' + p.umur + ' hari';
  const pickOk = p => !S.pick.size || S.pick.has(p.no_po);
  const pickKey = () => 'mh_po_pick_' + (DATA && DATA.dt ? DATA.dt.kode : '');
  function pickLoad() { S.pick = new Set(); try { const a = JSON.parse(localStorage.getItem(pickKey()) || '[]'); if (Array.isArray(a)) a.forEach(n => { if (VIEW.po.some(p => p.no_po === n)) S.pick.add(n); }); } catch (e) { /* penyimpanan tidak tersedia */ } }
  function pickSave() { try { localStorage.setItem(pickKey(), JSON.stringify([...S.pick])); } catch (e) { /* mode privat */ } }
  const qOk = p => { const q = S.q.trim().toLowerCase(); return !q || p.no_po.toLowerCase().includes(q) || p.lines.some(l => String(l.plu).includes(q) || String(l.nama).toLowerCase().includes(q)); };
  /** PLU unik yang belum dipetakan: dari PO aktif dan dari Barkos. */
  function unmapped() {
    const out = new Map();
    VIEW.po.filter(p => p.aktif).forEach(p => p.lines.forEach(l => {
      if (l.res.sumber !== 'none') return;
      const x = out.get(l.plu) || { plu: l.plu, nama: l.nama, bc: l.barcode_po, po: [], bk: false }; if (x.po.indexOf(p.no_po) < 0) x.po.push(p.no_po); out.set(l.plu, x);
    }));
    BK.filter(r => r.kategori === 'belum_map').forEach(r => { const x = out.get(r.plu) || { plu: r.plu, nama: r.desc, bc: r.barcode, po: [], bk: false }; x.bk = true; out.set(r.plu, x); });
    return [...out.values()];
  }

  /* Pratinjau unggah PO: belum ada yang dikirim ke server sampai "Simpan" ditekan. */
  const poSudah = no => !!POBY[no] || (DATA.po || []).some(p => p.no_po === no);
  function upPrevHtml(u) {
    const lama = u.po.filter(p => poSudah(p.no_po)).length, busy = S.busy === 'zip', ctn = p => p.lines.reduce((a, l) => a + (+l.qty_ctn || 0), 0);
    return '<p class="po-msg" role="status"><b>' + u.n + ' PO siap disimpan, belum tersimpan.</b> ' + u.lines + ' baris barang dari ' + u.zips + ' file.' + (lama ? ' ' + lama + ' PO sudah ada dan akan dilewati.' : '') + '</p>' +
      '<details class="how po-how"' + (u.n <= 8 ? ' open' : '') + '><summary>Daftar PO (' + u.n + ')</summary><ul class="po-ul">' + u.po.map(p => '<li><b>' + esc(p.no_po) + '</b> ' + (p.tgl_po ? esc(tgl(p.tgl_po)) + ' · ' : '') + p.lines.length + ' barang · ' + nf(ctn(p)) + ' ctn' + (poSudah(p.no_po) ? ' · sudah ada' : '') + '</li>').join('') + '</ul></details>' +
      '<div class="po-act"><button type="button" class="btn plain" data-act="zip-x"' + (busy ? ' disabled' : '') + '>Batal</button><button type="button" class="btn" data-act="zip-ok"' + (S.busy ? ' disabled' : '') + '>' + (busy ? 'Menyimpan…' : 'Simpan ' + u.n + ' PO') + '</button></div>';
  }

  /* ---------- kepala: tombol unggah di header, hasil unggah di kartu atas ---------- */
  function headHtml() {
    const u = S.up; if (!u) return '';
    return '<div class="po-res"' + (u.po ? ' id="poUpPrev" tabindex="-1" role="group" aria-label="Pratinjau unggah PO"' : '') + '>' + (u.err ? '<p class="po-msg bad" role="alert">' + esc(u.err) + '</p>' : '') + (u.po ? upPrevHtml(u) : u.err ? '' : '<p class="po-msg" role="status"><b>' + u.baru + ' PO baru, ' + u.sudah + ' sudah ada.</b> ' + u.n + ' PO dan ' + u.lines + ' baris terbaca dari ' + u.zips + ' file.' + (u.ditolak.length ? ' Ditolak server: ' + esc(u.ditolak.join(', ')) + '.' : '') + '</p>') +
      (u.unmapped.length ? '<details class="how po-how"><summary>PLU belum dipetakan (' + u.unmapped.length + ')</summary><ul class="po-ul">' + u.unmapped.map(x => '<li><b>' + esc(x.plu) + '</b> ' + esc(x.nama) + '</li>').join('') + '</ul></details>' : '') +
      (u.warnings.length ? '<details class="how po-how"><summary>Peringatan pembacaan (' + u.warnings.length + ')</summary><ul class="po-ul">' + u.warnings.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul></details>' : '') + '</div>';
  }
  function upBtn(show) {
    if (HAL === 'stok') return; // Ekspor mengikuti daftar dan filter PLU.
    const H = { po: ['poZipBtn', 'Unggah PO', 'Zip atau PDF PO, maks 20 MB per file. Boleh beberapa file sekaligus. Ada pratinjau sebelum disimpan.', 'zip', 'up'],
      barkos: ['poBkBtn', 'Update Barkos', 'File Barkos IDM atau Feedback Barkos CF ULI (.xlsx, maks 30 MB).', 'bk', 'up'] }[HAL];
    let b = $(H[0]);
    if (!b) {
      const top = document.querySelector('header.top'); if (!top || !show) return;
      b = document.createElement('button'); b.type = 'button'; b.id = H[0]; b.className = 'po-upb'; b.title = H[2];
      top.insertBefore(b, top.querySelector('.sync-wrap'));
    }
    const busy = !!H[3] && S.busy === H[3];
    b.hidden = !show; b.disabled = busy; b.innerHTML = svg(H[4]) + '<span>' + (busy ? (S.up && S.up.po || HAL !== 'po' ? 'Menyimpan…' : 'Membaca…') : H[1]) + '</span>';
  }

  /* ---------- ringkasan: angka besar, batang warna, kategori yang bisa diketuk. Daftar di bawah hanya kategori terpilih. ---------- */
  function ringkasKartu(angka, judul, ket, items, pilih, attr, bawah) {
    return '<section class="card st-top"><p class="st-big"><b>' + angka + '</b><span>' + judul + '<small>' + ket + '</small></span></p>' +
      (items.some(x => x.n) ? '<div class="st-bar" aria-hidden="true">' + items.map(x => x.n ? '<i class="k-' + (x.c || x.k) + '" style="flex-grow:' + x.n + '"></i>' : '').join('') + '</div>' : '') +
      '<div class="st-sum sc" role="group" aria-label="Pilih kategori yang ditampilkan">' + items.filter(x => x.n).concat(items.filter(x => !x.n)).map(x => '<button type="button" class="k-' + (x.c || x.k) + '" ' + attr + '="' + x.k + '" aria-pressed="' + (pilih === x.k) + '"><i class="st-dot"></i><span>' + x.l + '</span><b>' + x.n + '</b></button>').join('') + '</div>' + (bawah || '') + '</section>';
  }
  const lagiBtn = (id, n, per) => n > 0 ? '<button type="button" class="btn plain more" id="' + id + '">Tampilkan ' + Math.min(per, n) + ' lagi (sisa ' + n + ')</button>' : '';

  /* ---------- tab PO ---------- */
  function tile(l, v, s, cls) { return '<div class="kpi' + (cls ? ' ' + cls : '') + '"><span class="l">' + l + '</span><b class="v">' + v + '</b><span class="s">' + s + '</span></div>'; }
  function sumHtml() {
    const s = SUM;
    return '<div class="tiles po-sum" role="group" aria-label="Ringkasan PO">' +
      tile('PO aktif', s.aktif, s.slMinggu == null ? 'belum dikirim, belum expired' : 'stok cukup ' + pct(s.slMinggu) + ' dari kebutuhan') +
      tile('Lengkap', s.lengkap, 'stok cukup semua baris', s.lengkap ? 'good' : '') +
      tile('Kurang', s.kurang, 'stok tidak cukup', s.kurang ? 'bad' : '') +
      tile('Harga beda', s.hargaBeda, 'PO dengan harga beda', s.hargaBeda ? 'warn' : '') +
      tile('H+6', s.h6, 'batas aman kirim lewat', s.h6 ? 'warn' : '') +
      tile('PO Mati', s.expiredBelum, 'lewat expired, belum dijawab DT', s.expiredBelum ? 'bad' : '') + '</div>';
  }
  function chipsHtml() {
    return '<div class="chips po-chips" id="poFilter" role="group" aria-label="Filter PO">' + FILTERS.map(f => {
      const n = VIEW.po.filter(nuOk).filter(blOk).filter(tgOk).filter(jnOk).filter(f[2]).length;
      return '<button type="button" data-f="' + f[0] + '" aria-pressed="' + (S.f === f[0]) + '"' + (n ? '' : ' class="z"') + '>' + f[1] + '<b>' + n + '</b></button>';
    }).join('') + '</div>';
  }
  const editTag = p => p.kirim && p.kirim.edit > 0 ? ' <span class="tag a">Diedit ' + p.kirim.edit + 'x</span>' : '';
  function poTag(p) {
    const jt = p.jenis === 'reguler' ? '' : '<span class="tag ' + (p.jenis === 'cek' ? 'a' : 'b') + '">' + (p.jenis === 'cek' ? 'Cek jenis' : JN[p.jenis]) + '</span> ';
    const bn = BKP[p.no_po] ? Object.keys(BKP[p.no_po]).length : 0;
    return (bn ? '<span class="tag r">' + bn + ' barkos</span> ' : '') + jt + poTag0(p);
  }
  function poTag0(p) {
    if (p.status === 'digantikan') return '<span class="tag r">Jangan diproses</span>';
    if (p.status === 'terkirim') return '<span class="tag g">Terkirim</span>' + editTag(p);
    if (p.status === 'mati_kosong') return '<span class="tag r">Tidak terpenuhi</span>' + editTag(p);
    if (p.flags.expired) return '<span class="tag r">PO Mati</span>';
    if (p.flags.h6) return '<span class="tag a">H+6</span>';
    return '<span class="tag b lg">' + (p.flags.sisa <= 0 ? 'Hari terakhir' : 'Sisa ' + p.flags.sisa + ' hari') + '</span>';
  }
  const STAT = {
    lengkap: ['ok', 'okc', 'Lengkap'], kurang: ['bad', 'neg', 'Kurang'], expired_belum: ['bad', 'neg', 'PO Mati'], mati_kosong: ['bad', 'neg', 'Tidak terpenuhi'],
    stok_kosong_data: ['mid', 'amb', 'Stok belum ada'], belum_map: ['mid', 'amb', 'Belum dipetakan'], non_uli: ['mid', 'mid', 'Non ULI'], terkirim: ['ok', 'okc', 'Terkirim'],
    digantikan: ['bad', 'neg', 'Diganti'],
  };
  const ctn = (pcs, isi) => isi > 0 ? Math.floor(pcs / isi) : 0;
  function qtyKirim(p, l) {   // qty kirim tersimpan per PLU: isi baris pertama sampai penuh, sisanya ke baris berikut
    const q = p.kirim.lines && p.kirim.lines[l.plu];
    if (q == null) return p.kirim.mode === 'lengkap' ? +l.qty_ctn || 0 : 0;
    let sisa = +q; for (const o of p.lines) { if (o === l) break; if (o.plu === l.plu) sisa -= +o.qty_ctn || 0; }
    return Math.max(0, Math.min(sisa, +l.qty_ctn || 0));
  }
  const dikenal = l => l.res.sumber !== 'none' && l.res.sumber !== 'non_uli';
  /* Satu baris barang: nama dan PLU di kiri, jumlah di kanan. Yang normal tidak diberi tanda; harga dan diskon ada di lipatan bawah. */
  function lineHtml(p, l) {
    const nu = l.res.sumber === 'non_uli', none = !dikenal(l);
    const bk = BKP[p.no_po] && BKP[p.no_po][l.plu] ? '<span class="tag r">Barkos W' + DATA.barkos.minggu + ', stok ready' + (ulangTxt(l.plu) ? ', ' + ulangTxt(l.plu).toLowerCase() : '') + '</span>' : '';
    const lain = nu ? '<span class="tag">Non ULI</span> <span class="po-k">bukan barang Unilever; tidak ikut hitungan</span>' : none ? '<span class="tag r">Belum dipetakan</span> <span class="po-k">non-Unilever atau PLU belum ada di mapping; tidak ikut hitungan stok</span>' : '';
    const terkirim = !none && p.status === 'terkirim', hitung = !none && p.aktif && p.status !== 'stok_kosong_data';
    const dapat = terkirim ? qtyKirim(p, l) : hitung ? ctn(l.dapatPcs, l.isi) : null;
    const kurang = hitung && l.kurangCtn > 0;
    const h = l.harga, beda = none || h.status === 'sesuai' ? '' : '<p class="po-ln-w">Harga beda: ' + (h.status === 'tidak_ada' ? 'harga DT tidak ada' : (h.status === 'po_rendah' ? 'PO lebih rendah ' : 'PO lebih tinggi ') + rp(Math.abs(h.selisih)) + ' (PO ' + rp(l.hrg_sat) + ', DT ' + rp(h.harga) + (h.mulai ? ' sejak ' + tgl(h.mulai, 1) : '') + ')') + '</p>';
    return '<li class="po-ln' + (none ? ' none' : '') + '"><div class="po-ln-r"><div class="po-ln-h"><b>' + esc(l.nama) + '</b><span class="po-k">PLU ' + esc(l.plu) + ' · isi ' + nf(l.isi) + '</span></div>' +
      '<div class="po-ln-q"><b>' + (dapat == null ? nf(l.qty_ctn) : nf(dapat) + ' / ' + nf(l.qty_ctn)) + ' ctn</b>' + (kurang ? '<small class="neg">kurang ' + nf(l.kurangCtn) + '</small>' : terkirim ? '<small>dikirim</small>' : '') + '</div></div>' +
      (bk || lain ? '<div class="po-tags">' + bk + lain + '</div>' : '') + beda + itLineHtml(p, l) + '</li>';
  }
  function hargaHtml(p) {
    return '<details class="how po-hrg"><summary>Harga, diskon, PPN, barcode</summary><ul class="po-ul">' + p.lines.map(l => {
      const bcs = l.res.barcodes.length ? l.res.barcodes.join(', ') : (l.barcode_po || '–'), h = l.harga;
      return '<li><b>' + esc(l.nama) + '</b><span class="po-k">HRG SAT ' + rp(l.hrg_sat) + ' per karton · harga DT ' + (dikenal(l) && h.harga != null ? rp(h.harga) + ' tanpa PPN' : '–') + (dikenal(l) && h.sku ? ' · SKU ' + esc(h.sku) : '') + ' · Barcode ' + esc(bcs) + (l.res.sumber === 'po' ? ' (dari PO, belum ada di mapping)' : l.res.bedaPo ? ' (beda dengan PO: ' + esc(l.barcode_po) + ')' : '') + '</span>' +
        '<span class="po-k">Diskon ' + (l.disc_rinci ? esc(l.disc_rinci.split(';').join(' · ')) + ' = ' : '') + rp(l.diskon) + ' · PPN ' + rp(l.ppn) + ' · Jumlah ' + rp(l.jumlah) + '</span></li>';
    }).join('') + '</ul></details>';
  }
  /* Baris kurang yang barangnya ada di intransit: ringkas, bisa dibuka per shipment. Keterangan saja, tidak menambah Terpenuhi. */
  function etaCat(p, eta) {
    if (!eta) return 'ETA belum ada';
    if (eta > p.tgl_expired) return 'ETA setelah PO expired';
    return eta < DATA.today ? 'ETA terlewat, cek apakah sudah masuk stok' : '';
  }
  function itLineHtml(p, l) {
    if (!p.aktif || !(l.itPcs > 0)) return '';
    const kar = pcs => f1(pcs / l.isi), etas = l.it.map(e => e.eta).filter(Boolean).sort(), tutup = l.itPcs >= l.butuhPcs - l.dapatPcs;
    return '<details class="po-it"><summary><span><b>Intransit ' + kar(l.itPcs) + ' ctn</b><small>' + (tutup ? 'menutup kekurangan' : 'menutup sebagian') + ' · ' + (etas.length ? 'ETA ' + tgl(etas[0]) : 'ETA belum ada') + ' · ' + l.it.length + ' shipment</small></span>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><ul>' +
      l.it.map(e => { const c = etaCat(p, e.eta); return '<li><div><b>' + esc(e.no) + '</b><b>' + kar(e.pcs) + ' ctn</b></div><small>' + esc([e.status, e.tgl ? 'berangkat ' + tgl(e.tgl) : '', e.eta ? 'ETA ' + tgl(e.eta) : '', e.rencana].filter(Boolean).join(' · ')) + '</small>' + (c ? '<em>' + c + '</em>' : '') + '</li>'; }).join('') + '</ul></details>';
  }
  const itKartu = p => p.aktif && p.itBaris ? '<p class="po-itn">' + p.itBaris + ' baris kurang ada di intransit' + (p.itEta ? ', ETA paling awal ' + tgl(p.itEta) + (p.itEta > p.tgl_expired ? ' (setelah PO expired)' : p.itEta < DATA.today ? ' (sudah lewat, cek apakah sudah masuk stok)' : '') : '') + '</p>' : '';
  function actHtml(p) {
    const no = esc(p.no_po), busy = S.busy === p.no_po, dis = busy || S.busy ? ' disabled' : '';
    let h = msgHtml('po:' + p.no_po);
    if (p.status === 'digantikan') {   // PO mati: tidak ada tombol kirim; pusat bisa membatalkan konfirmasi yang terlanjur dibuat
      h += '<p class="po-k">' + (p.telat ? 'Revisi setelah expired. PO lama tetap masuk SL. ' : 'PO lama tidak masuk SL. ') + 'PO mati, sudah diganti PO ' + esc(p.digantiOleh) + '. Jangan diproses.' + (p.dikirimLama ? ' PO ini sudah dikonfirmasi kirim oleh ' + esc(oleh(p.kirim.oleh)) + ': cek apakah dobel dengan PO pengganti.' : '') + '</p>';
      h += '<div class="po-act"><button type="button" class="btn plain" data-act="ganti-salin">Salin untuk WA</button></div>';
      if (!p.dikirimLama || DATA.peran !== 'pusat') return h;
      if (S.conf === 'b:' + p.no_po) return h + '<div class="confirm"><span>Batalkan konfirmasi PO ' + no + '?</span><button type="button" class="btn plain" data-act="tutup">Tidak</button><button type="button" class="btn danger" data-act="batal-ok" data-no="' + no + '"' + dis + '>' + (busy ? 'Menyimpan…' : 'Ya, batalkan') + '</button></div>';
      return h + '<div class="po-act"><button type="button" class="btn danger" data-act="batal" data-no="' + no + '"' + dis + '>Batalkan konfirmasi</button></div>';
    }
    const lkConf = edit => { const n = p.lines.reduce((s, l) => s + (+l.qty_ctn || 0), 0);
      return '<div class="confirm po-ok"><span>' + (edit ? 'Ubah konfirmasi PO ' + no + ' menjadi terkirim lengkap?' : 'Tandai PO ' + no + ' terkirim lengkap?') + ' Semua baris dicatat sesuai qty PO (' + nf(n) + ' karton).</span><button type="button" class="btn plain" data-act="tutup">Batal</button><button type="button" class="btn" data-act="lengkap-ok" data-no="' + no + '"' + dis + '>' + (busy ? 'Menyimpan…' : 'Ya, kirim lengkap') + '</button></div>'; };
    if (p.status === 'terkirim' || p.status === 'mati_kosong') {
      h += (p.status === 'mati_kosong'
        ? '<p class="po-k">Dikonfirmasi tidak terpenuhi (stok kosong) oleh ' + esc(oleh(p.kirim.oleh)) + ', ' + esc(jam(p.kirim.pada)) + '. Loss ' + rp(p.nilaiHilang) + '.'
        : '<p class="po-k">Terkirim ' + (p.kirim.mode === 'lengkap' ? 'lengkap' : 'sebagian') + ' oleh ' + esc(oleh(p.kirim.oleh)) + ', ' + esc(jam(p.kirim.pada)) + '. Service level aktual ' + pct(p.sl) + (p.nilaiHilang > 0 ? ', loss ' + rp(p.nilaiHilang) : '') + '.') +
        (p.kirim.edit > 0 ? ' Konfirmasi sudah diedit ' + p.kirim.edit + ' kali.' : '') + '</p>';
      if (S.conf === 'l:' + p.no_po) return h + lkConf(true);
      if (S.conf === 'b:' + p.no_po) return h + '<div class="confirm"><span>Batalkan konfirmasi PO ' + no + '? PO kembali dihitung sebagai belum dikonfirmasi.</span><button type="button" class="btn plain" data-act="tutup">Tidak</button><button type="button" class="btn danger" data-act="batal-ok" data-no="' + no + '"' + dis + '>' + (busy ? 'Menyimpan…' : 'Ya, batalkan') + '</button></div>';
      // Edit konfirmasi: kalau salah pilih lengkap/sebagian/qty. Setiap edit tercatat dan dihitung.
      if (S.conf === 'e:' + p.no_po) return h + '<p class="po-k">Pilih konfirmasi yang benar. Edit ini dicatat dan PO ditandai sudah diedit.</p><div class="po-act">' +
        '<button type="button" class="btn" data-act="lengkap" data-no="' + no + '"' + dis + '>Terkirim lengkap</button><button type="button" class="btn plain" data-act="sebagian" data-no="' + no + '"' + dis + '>Terkirim sebagian (isi qty)</button>' +
        (p.status === 'terkirim' && p.flags.expired ? '<button type="button" class="btn plain" data-act="kosong-ok" data-no="' + no + '"' + dis + '>Tidak terpenuhi (stok kosong)</button>' : '') +
        '<button type="button" class="btn plain" data-act="tutup">Batal</button></div>';
      return h + '<div class="po-act"><button type="button" class="btn plain" data-act="edit" data-no="' + no + '"' + dis + '>Edit konfirmasi</button>' + (DATA.peran === 'pusat' ? '<button type="button" class="btn danger" data-act="batal" data-no="' + no + '"' + dis + '>Batalkan konfirmasi</button>' : '') + '</div>';
    }
    if (p.kirim && p.kirim.mode === 'batal') h += '<p class="po-k">Konfirmasi sebelumnya dibatalkan ' + esc(oleh(p.kirim.oleh)) + ', ' + esc(jam(p.kirim.pada)) + '.</p>';
    if (S.conf === 'l:' + p.no_po) return h + lkConf(false);
    if (S.conf === 'k:' + p.no_po) return h + '<div class="confirm"><span>Tandai PO ' + no + ' tidak terpenuhi karena stok kosong? Nilai ' + rp(p.nilaiPo) + ' dihitung sebagai loss.</span><button type="button" class="btn plain" data-act="tutup">Batal</button><button type="button" class="btn danger" data-act="kosong-ok" data-no="' + no + '"' + dis + '>' + (busy ? 'Menyimpan…' : 'Ya, tidak terpenuhi') + '</button></div>';
    if (p.status === 'expired_belum') return h + '<p class="po-k">PO Mati: lewat tanggal expired dan belum dikonfirmasi. Benar tidak diproses karena stok kosong? Kalau ternyata sudah dikirim, pilih kirim lengkap atau sebagian.</p>' +
      '<div class="po-act"><button type="button" class="btn" data-act="kosong" data-no="' + no + '"' + dis + '>Benar, stok kosong</button><button type="button" class="btn plain" data-act="lengkap" data-no="' + no + '"' + dis + '>Sudah kirim lengkap</button><button type="button" class="btn plain" data-act="sebagian" data-no="' + no + '"' + dis + '>Sudah kirim sebagian</button></div>';
    const btn = (act, label, cls) => '<button type="button" class="btn' + (cls || '') + '" data-act="' + act + '" data-no="' + no + '"' + dis + '>' + label + '</button>';
    const sedia = p.status === 'kurang' ? stokKirim(p) : 0;
    const utama = p.status === 'lengkap' ? btn('lengkap', 'Kirim lengkap') : sedia > 0 ? btn('isi-stok', 'Kirim ' + nf(sedia) + ' ctn') : btn('sebagian', 'Kirim sebagian');
    const lain = p.status === 'lengkap' ? btn('sebagian', 'Kirim sebagian', ' plain') : btn('lengkap', 'Kirim lengkap', ' plain') + (sedia > 0 ? btn('sebagian', 'Isi jumlah sendiri', ' plain') : '');
    const kosong = p.status === 'kurang' && !sedia;
    return h + (kosong ? '<p class="po-k">Stok kosong, belum ada yang bisa dikirim.</p>' : '<div class="po-act">' + utama + '</div>') +
      '<details class="how po-lain"><summary>' + (kosong ? 'Sudah dikirim? Konfirmasi di sini' : 'Pilihan lain') + '</summary><div class="po-act">' + (kosong ? btn('sebagian', 'Kirim sebagian', ' plain') : '') + lain + '</div></details>';
  }
  /* Jumlah yang bisa dikirim sekarang per PLU (karton): stok yang teralokasi; barang di luar hitungan stok tetap qty PO. */
  function stokPlu(p) {
    const q = {}; p.lines.forEach(l => { q[l.plu] = (q[l.plu] || 0) + (dikenal(l) ? Math.min(+l.qty_ctn || 0, ctn(l.dapatPcs, l.isi)) : +l.qty_ctn || 0); });
    return q;
  }
  const stokKirim = p => p.lines.some(l => dikenal(l) && ctn(l.dapatPcs, l.isi) > 0) ? Object.values(stokPlu(p)).reduce((s, n) => s + n, 0) : 0;
  const digantiAktif = x => (x.dikirimLama && x.dikirimBaru) || !!(VIEW.po.find(p => p.no_po === x.baru) || {}).aktif;
  /* Kategori PO untuk ringkasan. Selain "selesai", masih ada yang harus dikerjakan. */
  const KAT_PO = [['ganti', 'Diganti', 'lebih'], ['siap', 'Siap kirim', 'aman'], ['sebagian', 'Stok kurang', 'waspada'], ['mati', 'PO Mati', 'kosong'], ['kosong', 'Stok kosong', 'kritis'], ['cek', 'Cek data', 'cek'], ['selesai', 'Selesai', 'selesai']];
  function katPo(p) {
    if (p.status === 'digantikan') return VIEW.diganti.some(x => x.lama === p.no_po && digantiAktif(x)) ? 'ganti' : 'selesai';
    if (p.status === 'expired_belum') return 'mati';
    if (!p.aktif) return 'selesai';
    if (p.status === 'lengkap') return 'siap';
    if (p.status === 'kurang') return stokKirim(p) > 0 ? 'sebagian' : 'kosong';
    return 'cek';
  }
  const perlu = p => katPo(p) !== 'selesai';
  function kalimat(p) {
    if (p.dropCmo) return ['', 'CMO dimajukan ke ' + esc(p.digantiOleh) + ' · PO lama di luar SL'];
    if (p.telat) return ['bad', 'Revisi setelah expired · PO lama tetap masuk SL · pengganti ' + esc(p.digantiOleh)];
    if (p.status === 'digantikan') return ['bad', 'Diganti PO ' + esc(p.digantiOleh) + '. Jangan diproses.' + (p.dikirimLama ? ' Sudah terlanjur dikonfirmasi kirim.' : '')];
    if (p.status === 'expired_belum') return ['bad', 'PO Mati, lewat ' + tgl(p.tgl_expired) + ', belum dijawab'];
    if (p.status === 'terkirim') return ['', 'Terkirim ' + (p.kirim.mode === 'lengkap' ? 'lengkap' : 'sebagian, SL ' + pct(p.sl)) + (p.nilaiHilang > 0 ? ' · loss ' + rp(p.nilaiHilang) : '')];
    if (p.status === 'mati_kosong') return ['', 'Tidak terpenuhi, loss ' + rp(p.nilaiHilang)];
    if (p.status === 'lengkap') return ['', 'Stok cukup semua'];
    if (p.status === 'kurang') {
      let a = 0, b = 0; p.lines.filter(dikenal).forEach(l => { b += +l.qty_ctn || 0; a += Math.min(+l.qty_ctn || 0, ctn(l.dapatPcs, l.isi)); });
      return ['bad', a > 0 ? 'Stok cukup ' + nf(a) + ' dari ' + nf(b) + ' ctn' : 'Stok kosong, kurang ' + nf(b) + ' ctn'];
    }
    return ['warn', (STAT[p.status] || STAT.kurang)[2]];
  }
  function aksi(p) {
    const no = esc(p.no_po), b = (act, label, main) => '<button type="button" class="po-r-a' + (main ? ' main' : '') + '" data-act="' + act + '" data-no="' + no + '"' + (S.busy ? ' disabled' : '') + '>' + label + '</button>';
    if (S.open.has(p.no_po)) return b('tutup-row', 'Tutup');
    if (!perlu(p)) return '';
    if (p.status === 'digantikan') return b('ganti-salin', 'Salin WA');
    if (p.status === 'expired_belum') return b('buka-row', 'Jawab');
    if (p.status === 'lengkap') return b('kirim-row', 'Tinjau ' + nf(p.lines.reduce((s, l) => s + (+l.qty_ctn || 0), 0)) + ' ctn');
    const sedia = p.status === 'kurang' ? stokKirim(p) : 0;
    if (sedia > 0) return b('isi-stok', 'Tinjau ' + nf(sedia) + ' ctn');
    return p.jenis === 'cek' ? b('buka-row', 'Pilih jenis') : b('buka-row', 'Buka');
  }
  function jenisPilih(p) {
    if (p.jenis !== 'cek' && !p.jenisManual) return '';
    const btn = (j, l) => '<button type="button" class="btn plain sm" data-act="jn-set" data-no="' + esc(p.no_po) + '" data-j="' + j + '"' + (S.busy ? ' disabled' : '') + '>' + (S.busy === 'jn:' + p.no_po + ':' + j ? 'Menyimpan…' : l) + '</button>';
    const m = S.msg.jn && S.msg.jn.bad ? '<p class="po-msg bad" role="alert">' + esc(S.msg.jn.text) + '</p>' : '';
    return '<div class="po-jp">' + (p.jenis === 'cek' ? '<p class="po-k">Jenis PO? ' + umurTxt(p) + '; reguler 6-7 hari, CMO 1-2 hari.</p><div class="po-act">' + btn('reguler', 'Reguler') + btn('cmo', 'CMO') + btn('lain', 'Non reguler lain') + '</div>'
      : '<p class="po-k">Ditandai manual: ' + JN[p.jenis] + '</p><div class="po-act">' + btn('batal', 'Batalkan tanda') + '</div>') + m + '</div>';
  }
  function cardHtml(p) {
    const open = S.open.has(p.no_po), id = 'pd-' + esc(p.no_po), k = kalimat(p);
    const waktu = p.status === 'digantikan' ? '' : p.aktif ? (p.flags.sisa <= 0 ? 'hari terakhir' : 'sisa ' + p.flags.sisa + ' hari') + (p.flags.h6 ? ' · H+6' : '') : 'terbit ' + tgl(p.tgl_po) + ' · s.d. ' + tgl(p.tgl_expired);
    const bn = BKP[p.no_po] ? Object.keys(BKP[p.no_po]).length : 0;
    const x = [bn ? '<span class="tag r">' + bn + ' barkos</span>' : '', editTag(p),
      p.digantiOleh ? '<span class="tag">PO lama · ' + (p.telat ? 'Masuk SL' : 'Di luar SL') + '</span>' : '',
      p.revisi_dari ? '<span class="tag">Pengganti PO ' + esc(p.revisi_dari) + '</span>' : '',
      p.jenis === 'reguler' ? '' : '<span>' + JN[p.jenis] + ', ' + umurTxt(p) + '</span>'].filter(Boolean).join(' ');
    return '<article class="po-card po-row' + (open ? ' open' : '') + '" data-no="' + esc(p.no_po) + '">' +
      '<div class="po-r"><button type="button" class="po-tg" aria-expanded="' + open + '" aria-controls="' + id + '"><span class="po-r-no">' + esc(p.no_po) + (waktu ? ' <small>· ' + waktu + '</small>' : '') + '</span>' +
      '<span class="po-r-s ' + k[0] + '">' + k[1] + '</span>' + (x ? '<span class="po-r-x">' + x + '</span>' : '') + '</button>' + aksi(p) + '</div>' + (open ? '' : itKartu(p)) +
      '<div class="po-det" id="' + id + '"' + (open ? '' : ' hidden') + '>' + (open ? itKartu(p) + '<p class="po-k">Terbit ' + tgl(p.tgl_po, 1) + ' · berlaku s.d. ' + tgl(p.tgl_expired) + ' · TOP ' + nf(p.top) + ' hari · ' + esc(p.krm_ke || '') + (/[A-Za-z0-9]/.test(p.div || '') ? ' · DIV ' + esc(p.div) : '') + ' · ' + rp(p.total) + (p.nilaiHilang > 0 ? ' · nilai hilang ' + rp(p.nilaiHilang) : '') + '</p>' +
        jenisPilih(p) + '<ul class="po-lns">' + p.lines.map(l => lineHtml(p, l)).join('') + '</ul>' + hargaHtml(p) + actHtml(p) : '') + '</div></article>';
  }
  const grup = (t, isi) => '<section class="po-grp">' + (t ? '<h2>' + t + '</h2>' : '') + '<div class="po-list">' + isi + '</div></section>';
  /* PO lama yang belum pernah diunggah tidak punya kartu, tetapi tetap harus diketahui salesman. */
  const gantiRow = x => '<div class="po-row po-hilang"><div class="po-r"><div class="po-tg"><span class="po-r-no">' + esc(x.lama) + '</span><span class="po-r-s bad">Diganti PO ' + esc(x.baru) + '. Jangan diproses.</span></div><button type="button" class="po-r-a" data-act="ganti-salin">Salin WA</button></div></div>';
  const adaFilter = () => S.f !== 'semua' || !!S.q.trim() || !!rkFiltered();
  const dasar = () => VIEW.po.filter(nuOk);
  const perluHilang = () => VIEW.diganti.filter(x => !x.adaLama && digantiAktif(x));
  /** Daftar PO sesuai semua filter halaman (chip status, bulan, tanggal, jenis, NO PO, cari, sembunyikan Non ULI). Dipakai daftar dan ekspor Excel. */
  const daftarFiltered = () => dasar().filter(fOf(S.f)).filter(blOk).filter(tgOk).filter(jnOk).filter(pickOk).filter(qOk);
  // Satu baris per relasi langsung. Filter boleh cocok di salah satu sisi, termasuk lintas bulan.
  function pasanganPO() {
    const index = new Map(VIEW.po.map(p => [p.no_po.toUpperCase(), p]));
    const rows = [];
    for (const baru of VIEW.po) {
      if (!baru.revisi_dari) continue;
      const lama = index.get(baru.revisi_dari.toUpperCase());
      if (!rkOk(baru) && !(lama && rkOk(lama))) continue;
      const sl = !lama || !lama.digantiOleh ? 'Perlu cek' : lama.telat ? 'Masuk SL' : 'Di luar SL';
      const status = baru.status === 'terkirim' ? (baru.kirim.mode === 'lengkap' ? 'Lengkap' : 'Sebagian') : LBL[baru.status] || baru.status;
      rows.push([baru.revisi_dari, lama?.tgl_po || '', baru.no_po, baru.tgl_po, sl, status, baru.majuCmo ? 'CMO dimajukan' : lama?.telat ? 'Revisi setelah expired' : 'Revisi']);
    }
    return rows.sort((a,b) => b[3].localeCompare(a[3]) || a[0].localeCompare(b[0]));
  }
  const judulPasangan = ['PO lama','Tanggal lama','PO pengganti','Tanggal baru','SL PO lama','Status pengganti','Keterangan'];
  function rekapGanti() {
    const rows = pasanganPO();
    if (!rows.length) return '';
    const sum = ['Di luar SL','Masuk SL','Perlu cek'].map(k => {
      const n = rows.filter(r => r[4] === k).length;
      return n ? n + ' ' + k[0].toLowerCase() + k.slice(1) : '';
    }).filter(Boolean).join(' · ');
    const cell = (no,date) => '<td><b>' + esc(no) + '</b><br><small>' + (date ? tgl(date,1) : 'Belum ada data') + '</small></td>';
    return fold('revisi','PO lama dan pengganti', rows.length + ' pasangan · ' + sum,
      '<div class="po-fa"><span class="po-k">Status SL untuk PO lama</span><button type="button" class="btn sm" data-act="x-pasangan">Ekspor Excel</button></div>' +
      '<div class="scroll"><table class="po-tbl"><thead><tr><th>PO lama</th><th>PO pengganti</th><th>SL PO lama</th><th>Status pengganti</th></tr></thead><tbody>' +
      rows.map(r => '<tr>' + cell(r[0],r[1]) + cell(r[2],r[3]) + '<td>' + esc(r[4]) + '</td><td>' + esc(r[5]) + '</td></tr>').join('') +
      '</tbody></table></div>', false);
  }
  function listHtml() {
    if (!VIEW.po.length) return '<div class="card"><p class="empty">Belum ada PO. Unggah zip atau PDF PO dari web PO IDM.</p></div>';
    const all = daftarFiltered();
    const rekap = '<div class="po-sumline">' + rekapGanti() + rekapHtml() + '</div>';
    if (S.q.trim()) {
      if (!all.length) return '<div class="card"><p class="empty">Tidak ada PO untuk pencarian "' + esc(S.q) + '".</p></div>';
      return '<div class="tb-meta"><span>Hasil pencarian</span><span>' + all.length + ' PO</span></div>' + grup('', all.slice(0, S.more).map(cardHtml).join('')) + lagiBtn('poMore', all.length - Math.min(all.length, S.more), 60);
    }
    const hilang = adaFilter() ? [] : perluHilang(), n = {}; all.forEach(p => { const k = katPo(p); n[k] = (n[k] || 0) + 1; }); if (hilang.length) n.ganti = (n.ganti || 0) + hilang.length;
    const ada = KAT_PO.filter(k => n[k[0]]), pilih = n[S.kat] ? S.kat : ada.length ? ada[0][0] : '';
    const kirim = (n.siap || 0) + (n.sebagian || 0);
    const ket = ['dari ' + all.length + ' PO' + (adaFilter() ? ' sesuai filter' : ''), n.mati ? n.mati + ' PO Mati belum dijawab' : '', n.ganti ? n.ganti + ' PO diganti, jangan diproses' : ''].filter(Boolean).join('. ') + '.';
    const atas = ringkasKartu(kirim, 'PO bisa dikirim', ket, ['siap', 'sebagian', 'mati', 'kosong', 'ganti', 'cek', 'selesai'].map(x => KAT_PO.find(k => k[0] === x)).filter(k => k[0] !== 'cek' || n.cek).map(k => ({ k: k[0], c: k[2], l: k[1], n: n[k[0]] || 0 })), pilih, 'data-kp');
    if (!pilih) return atas + '<div class="card"><p class="empty">Tidak ada PO pada filter ini.</p></div>' + rekap;
    const rows = all.filter(p => katPo(p) === pilih).sort((a, b) => a.aktif && b.aktif ? a.flags.sisa - b.flags.sisa : 0);
    const shown = rows.filter((p, i) => i < S.nk || S.open.has(p.no_po));
    return atas + grup((KAT_PO.find(k => k[0] === pilih) || [])[1] + ' · ' + n[pilih], (pilih === 'ganti' ? hilang.map(gantiRow).join('') : '') + shown.map(cardHtml).join('')) +
      lagiBtn('poNormal', rows.length - shown.length, 5) + rekap;
  }
  function toolbarHtml() {
    const nf2 = (S.f !== 'semua' ? 1 : 0) + [S.bl, S.tg, S.jn, S.pick].filter(x => x.size).length;
    return '<div class="po-bar"><div class="sbox po-q"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="poQ" type="search" autocomplete="off" placeholder="Cari no PO, PLU, barang" aria-label="Cari PO" value="' + esc(S.q) + '"></div>' +
      '<button type="button" class="po-fbtn" data-act="fp" aria-expanded="' + S.fp + '" aria-controls="poFp">Filter' + (nf2 ? ' (' + nf2 + ')' : '') + '</button><button type="button" class="po-fbtn" data-act="x-daftar" aria-label="Unduh Excel sesuai filter">Excel</button></div>' +
      '<section class="card po-top" id="poFp"' + (S.fp ? '' : ' hidden') + '>' + chipsHtml() + pickBarHtml() + nuToggle() + '</section>';
  }
  /* ---------- banner H-3, rekap loss, beda harga, PO Mati ---------- */
  async function tandaiJenis(no, j) {
    S.busy = 'jn:' + no + ':' + j; S.msg.jn = null; render();
    try { await post('tandaiJenisPo', { items: [no], jenis: j }); toast(j === 'batal' ? 'Tanda jenis PO ' + no + ' dibatalkan' : 'PO ' + no + ' ditandai ' + JN[j]); await reload(); }
    catch (e) { S.msg.jn = { bad: true, text: 'Gagal menyimpan: ' + e.message }; }
    finally { S.busy = ''; render(); }
  }
  /* Pemenuhan per jenis PO: nilai dikirim dibanding nilai PO yang sudah final (terkirim + loss). */
  const pcF = v => v == null ? '–' : (Math.round(v * 1000) / 10).toLocaleString('id-ID') + '%';
  function jenisRkHtml() {
    if (!RJ.length) return '';
    return '<div class="po-jr"><div class="po-fu-h"><b>Pemenuhan per jenis PO</b><span class="po-k">SL berdasarkan karton PO final</span></div><div class="scroll"><table class="po-tbl"><thead><tr><th>Jenis</th><th class="n">PO</th><th class="n">SL karton</th><th class="n">Pemenuhan Rp</th><th class="n">Dikirim</th><th class="n">Loss</th><th class="n">Berjalan</th></tr></thead><tbody>' +
      RJ.map(x => '<tr><td><b>' + JN[x.jenis] + '</b></td><td class="n">' + x.r.upload.n + '</td><td class="n">' + pcF(x.r.slCtn) + '</td><td class="n ' + (x.pemenuhan != null && x.pemenuhan < 1 ? 'neg' : '') + '"><b>' + pcF(x.pemenuhan) + '</b></td><td class="n">' + rp(x.r.terkirim.nilai) + '</td><td class="n ' + (x.r.totalLoss > 0 ? 'neg' : '') + '">' + rp(x.r.totalLoss) + '</td><td class="n">' + (x.r.berjalan.n + x.r.matiBelum.n) + ' PO</td></tr>').join('') +
      '</tbody></table></div></div>';
  }
  function rekapHtml() {
    const r = REKAP; if (!r) return '';
    if (!r.upload.n) return rkFiltered() ? fold('rekap', 'Rekap loss', 'Tidak ada PO pada filter ini', '<p class="empty">Tidak ada PO barang Unilever pada filter ' + esc(filterTxt()) + '.</p>', false, 'po-rekap') : '';
    const seg = [['terkirim', r.terkirim.nilai, 'Terkirim'], ['sebagian', r.lossSebagian.nilai, 'Loss kirim sebagian'], ['mati', r.lossMati.nilai, 'Loss PO Mati'], ['belum', r.matiBelum.nilai, 'PO Mati belum dijawab'], ['jalan', r.berjalan.nilai, 'Masih berjalan']];
    const tot = r.upload.nilai || 1, pc = v => Math.round(v / tot * 1000) / 10;
    const row = (k, l, g, loss) => '<li><span class="po-dot ' + k + '" aria-hidden="true"></span><span>' + l + ' <span class="po-k">' + g.n + ' PO</span></span><b class="' + (loss && g.nilai > 0 ? 'neg' : '') + '">' + rp(g.nilai) + '</b></li>';
    const pcTxt = r.pctLoss == null ? '' : (Math.round(r.pctLoss * 1000) / 10).toLocaleString('id-ID') + '%';
    return fold('rekap', 'Rekap loss', 'Total loss <b' + (r.totalLoss > 0 ? ' class="neg"' : '') + '>' + rp(r.totalLoss) + '</b>' + (pcTxt ? ' · ' + pcTxt : '') + ' dari ' + r.upload.n + ' PO' + (rkFiltered() ? ' (sesuai filter)' : '') + RJ.filter(x => x.jenis !== 'cek' && x.r.slCtn != null).map(x => ' · SL ' + JN[x.jenis] + ' ' + pcF(x.r.slCtn)).join(''), (rkFiltered() ? '<p class="po-msg po-rkf" role="status">Mengikuti filter: ' + esc(filterTxt()) + '</p>' : '') + '<div class="po-fa"><span class="po-k">Nilai PO diunggah ' + rp(r.upload.nilai) + '</span><button type="button" class="btn sm ic" data-act="x-rekap">' + svg('down') + 'Ekspor Excel</button></div>' +
      '<div class="po-rk-big"><small>Total loss</small><b' + (r.totalLoss > 0 ? '' : ' class="nol"') + '>' + rp(r.totalLoss) + '</b><span class="po-k">' + (r.pctLoss == null ? '' : (Math.round(r.pctLoss * 1000) / 10).toLocaleString('id-ID') + '% dari nilai PO diunggah') + '</span></div>' +
      '<div class="po-stack" role="img" aria-label="' + seg.map(x => x[2] + ' ' + pc(x[1]) + ' persen').join(', ') + '">' + seg.filter(x => x[1] > 0).map(x => '<i class="' + x[0] + '" style="width:' + pc(x[1]) + '%"></i>').join('') + '</div>' +
      '<ul class="po-rk-l">' + row('terkirim', 'Terkirim', r.terkirim) + row('sebagian', 'Loss kirim sebagian', r.lossSebagian, 1) + row('mati', 'Loss PO Mati dan revisi terlambat', r.lossMati, 1) + row('belum', 'PO Mati belum dijawab', r.matiBelum) + row('jalan', 'Masih berjalan', r.berjalan) + '</ul>' +
      (r.ctnFinal ? '<p class="po-k">SL karton · ' + nf(r.ctnKirim) + ' / ' + nf(r.ctnFinal) + ' · ' + pcF(r.slCtn) + '</p>' : '') +
      jenisRkHtml() + lossFuHtml() +
      '<p class="hint">Nilai = karton x HRG SAT, sebelum diskon dan PPN. PO Mati belum dijawab belum dihitung.</p>', false, 'po-rekap');
  }
  /* SKU loss perlu follow up: poin ringkas (paling sering loss dulu) + teks siap kirim ke line manager. */
  const FU_N = 5;
  function lossFuHtml() {
    const xs = LS.rekap; if (!xs.length) return '';
    const top = xs.slice(0, FU_N);
    return '<div class="po-fu"><div class="po-fu-h"><b>SKU perlu follow up</b><span class="po-k">' + xs.length + ' SKU loss</span></div><ol class="po-fu-l">' +
      top.map(x => '<li><span class="po-fu-n">' + esc(x.nama) + '</span><span class="po-fu-m"><b class="' + (x.kali > 1 ? 'neg' : '') + '">' + x.kali + 'x loss</b> · ' + nf(x.qty_loss) + ' ctn · ' + rp(x.nilai) + '</span></li>').join('') + '</ol>' +
      (xs.length > FU_N ? '<p class="po-k">+' + (xs.length - FU_N) + ' SKU lain ada di Ekspor Excel (sheet Rekap SKU).</p>' : '') +
      '<button type="button" class="btn plain sm ic" data-act="x-salin">' + svg('copy') + 'Salin ringkasan untuk line manager</button></div>';
  }
  function lossFuTxt() {
    const r = REKAP, pc = r.pctLoss == null ? '' : ' (' + (Math.round(r.pctLoss * 1000) / 10).toLocaleString('id-ID') + '%)';
    const L = ['Loss PO IDM ' + (DATA.dt.nama || DATA.dt.kode) + ', per ' + tgl(DATA.today, 1) + (rkFiltered() ? ' (' + filterTxt() + ')' : ''), '- Total loss ' + rp(r.totalLoss) + pc + ' dari ' + rp(r.upload.nilai) + ', ' + r.upload.n + ' PO',
      '- Kirim sebagian: ' + r.lossSebagian.n + ' PO, ' + rp(r.lossSebagian.nilai), '- PO Mati stok kosong: ' + r.lossMati.n + ' PO, ' + rp(r.lossMati.nilai)];
    if (r.matiBelum.n) L.push('- PO Mati belum dijawab: ' + r.matiBelum.n + ' PO, ' + rp(r.matiBelum.nilai));
    const pj = RJ.filter(x => x.r.slCtn != null);
    if (pj.length) { L.push('', 'Pemenuhan per jenis PO:'); pj.forEach(x => L.push('- ' + JN[x.jenis] + ': SL karton ' + pcF(x.r.slCtn) + ', nilai ' + pcF(x.pemenuhan) + ' (' + x.r.upload.n + ' PO, loss ' + rp(x.r.totalLoss) + ')')); }
    if (LS.rekap.length) { L.push('', 'SKU perlu follow up:'); LS.rekap.slice(0, FU_N).forEach((x, i) => L.push((i + 1) + '. ' + x.nama + ': ' + x.kali + 'x loss, ' + nf(x.qty_loss) + ' ctn, ' + rp(x.nilai))); if (LS.rekap.length > FU_N) L.push('+' + (LS.rekap.length - FU_N) + ' SKU lain di file Excel'); }
    return L.join('\n');
  }
  const salinFu = () => salin(lossFuTxt());
  async function salin(txt) {
    try { await navigator.clipboard.writeText(txt); toast('Ringkasan disalin'); }
    catch (e) { const a = document.createElement('textarea'); a.value = txt; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (er) { ok = false; } a.remove(); toast(ok ? 'Ringkasan disalin' : 'Gagal menyalin. Salin manual dari Ekspor Excel.'); }
  }
  function pHarga() {
    const rows = BEDA, lo = rows.filter(x => x.jenis === 'po_rendah'), sum = lo.reduce((s, x) => s + (x.total || 0), 0);
    const jen = x => x.jenis === 'po_rendah' ? 'PO lebih rendah' : x.jenis === 'po_tinggi' ? 'PO lebih tinggi' : 'Harga DT tidak ada';
    const top = '<section class="card">' + head('Beda harga PO vs harga DT', rows.length + ' baris di ' + new Set(rows.map(x => x.no_po)).size + ' PO', rows.length ? '<button type="button" class="btn sm ic" data-act="x-harga">' + svg('down') + 'Ekspor Excel</button>' : '') +
      '<p class="hint">HRG SAT per karton dibanding harga DT yang berlaku hari ini (' + tgl(DATA.today, 1) + '), tanpa PPN area Papua Maluku (toleransi Rp 1). PO yang sudah dikonfirmasi tidak dibandingkan. PO lebih rendah = selisih perlu ditagih' + (lo.length ? ': total ' + rp(Math.abs(sum)) + ' dari ' + lo.length + ' baris' : '') + '.</p>';
    if (!rows.length) return top + '<p class="empty">Tidak ada baris dengan harga beda.</p></section>';
    return top + '<div class="scroll"><table class="po-tbl"><thead><tr><th>No PO</th><th>PLU · Barang</th><th class="n">Qty ctn</th><th class="n">Harga PO</th><th class="n">Harga DT</th><th class="n">Efektif sejak</th><th class="n">Selisih</th><th class="n">Total selisih</th><th>Keterangan</th></tr></thead><tbody>' +
      rows.map(x => '<tr><td>' + esc(x.no_po) + '</td><td><span class="po-k">' + esc(x.plu) + '</span>' + esc(x.nama) + '</td><td class="n">' + nf(x.qty_ctn) + '</td><td class="n">' + nf(x.hrg_po) + '</td><td class="n">' + (x.hrg_dt == null ? '–' : nf(x.hrg_dt)) + '</td><td class="n">' + (x.mulai ? esc(tgl(x.mulai, 1)) : '–') + '</td>' +
        '<td class="n ' + (x.jenis === 'po_rendah' ? 'neg' : '') + '">' + (x.selisih == null ? '–' : (x.selisih > 0 ? '+' : '') + nf(x.selisih)) + '</td><td class="n ' + (x.jenis === 'po_rendah' ? 'neg' : '') + '">' + (x.total == null ? '–' : (x.total > 0 ? '+' : '') + nf(x.total)) + '</td><td>' + jen(x) + '</td></tr>').join('') +
      '</tbody></table></div></section>';
  }
  function pMati() {
    const list = VIEW.po.filter(p => p.status === 'expired_belum'), done = VIEW.po.filter(p => p.status === 'mati_kosong');
    const top = '<section class="card">' + head('PO Mati', 'Lewat tanggal expired, belum dikonfirmasi DT') +
      '<p class="hint">Jawab setiap PO: benar tidak diproses karena stok kosong (masuk loss), atau ternyata sudah dikirim tapi lupa dikonfirmasi.' + (done.length ? ' ' + done.length + ' PO sudah dijawab tidak terpenuhi; lihat filter Tidak terpenuhi di Daftar PO.' : '') + '</p></section>';
    if (!list.length) return top + '<div class="card"><p class="empty">Tidak ada PO Mati yang menunggu jawaban.</p></div>';
    return top + '<div class="rk-list po-list">' + list.map(p => '<article class="rk po-mati" data-no="' + esc(p.no_po) + '"><div class="rk-h"><span class="si neg" role="img" aria-label="PO Mati">' + svg('warn') + '</span>' +
      '<div class="it-i"><b class="nm">' + esc(p.no_po) + '</b><span class="po-k">Terbit ' + tgl(p.tgl_po, 1) + ' · expired ' + tgl(p.tgl_expired) + ' · ' + p.lines.length + ' baris</span></div><span class="po-mati-v">' + rp(p.nilaiPo) + '</span></div>' + actHtml(p) + '</article>').join('') + '</div>';
  }

  /* ---------- ekspor Excel (SheetJS sudah dimuat halaman) ---------- */
  function unduh(nama, sheets) {
    if (!window.XLSX) { toast('Modul Excel belum termuat. Periksa koneksi lalu coba lagi.'); return; }
    const wb = XLSX.utils.book_new();
    sheets.forEach(([n, aoa, w]) => { const ws = XLSX.utils.aoa_to_sheet(aoa); if (w) ws['!cols'] = w.map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, n); });
    XLSX.writeFile(wb, nama + '-' + (DATA.dt.kode || 'DT') + '-' + DATA.today + '.xlsx');
    toast('File Excel diunduh');
  }
  const LBL = { lengkap: 'Aktif, stok lengkap', kurang: 'Aktif, stok kurang', stok_kosong_data: 'Aktif, stok belum ada', belum_map: 'Aktif, belum dipetakan', non_uli: 'Non ULI', terkirim: 'Terkirim', mati_kosong: 'Tidak terpenuhi (stok kosong)', expired_belum: 'PO Mati belum dijawab', digantikan: 'Diganti, jangan diproses' };
  function eksporHarga() {
    const jen = { po_rendah: 'PO lebih rendah (tagih)', po_tinggi: 'PO lebih tinggi', tidak_ada: 'Harga DT tidak ada' };
    unduh('PO-IDM-beda-harga', [['Beda harga', [['No PO', 'Tgl PO', 'Berlaku s.d.', 'Status PO', 'PLU', 'Nama barang', 'Barcode', 'SKU DT', 'Isi', 'Qty karton', 'Harga PO (HRG SAT/ctn)', 'Harga seharusnya (DT)', 'Harga DT efektif sejak', 'Selisih per karton', 'Total selisih', 'Keterangan']]
      .concat(BEDA.map(x => [x.no_po, x.tgl_po, x.tgl_expired, LBL[x.statusPo] || x.statusPo, x.plu, x.nama, x.barcode, x.sku, x.isi, x.qty_ctn, x.hrg_po, x.hrg_dt, x.mulai, x.selisih, x.total, jen[x.jenis]])),
      [12, 11, 11, 22, 10, 34, 16, 12, 6, 10, 14, 14, 14, 12, 14, 22]]]);
  }
  const KET_HARGA = { sesuai: 'Sesuai', po_rendah: 'PO lebih rendah (tagih)', po_tinggi: 'PO lebih tinggi', tidak_ada: 'Harga DT tidak ada', non_uli: 'Non ULI', belum_map: 'Belum dipetakan' };
  /** Excel Daftar PO mengikuti filter halaman: satu baris per barang, urut sesuai pembagian stok (PO aktif dulu menurut urutan pemenuhan). */
  function eksporDaftar() {
    const list = daftarFiltered().slice().sort((a, b) => (a.urutan || 1e9) - (b.urutan || 1e9) || (a.tgl_expired < b.tgl_expired ? 1 : a.tgl_expired > b.tgl_expired ? -1 : a.no_po < b.no_po ? -1 : 1));
    const rows = C.daftarBaris(list);
    if (!rows.length) { toast('Tidak ada PO pada filter ini'); return; }
    const f = FILTERS.find(x => x[0] === S.f), ket = [['Filter status', f ? f[1] : 'Semua'], ['Bulan terbit', S.bl.size ? [...S.bl].sort().join(', ') : 'Semua'], ['Tanggal terbit', S.tg.size ? [...S.tg].sort().join(', ') : 'Semua'],
      ['Jenis PO', S.jn.size ? [...S.jn].map(j => JN[j] || j).join(', ') : 'Semua'], ['NO PO dipilih', S.pick.size ? [...S.pick].sort().join(', ') : 'Semua'], ['Pencarian', S.q.trim() || '-'], ['PO tanpa barang Unilever', S.hideNu ? 'Disembunyikan' : 'Ikut']];
    unduh('PO-IDM-daftar', [['Daftar PO', [['No PO', 'Jenis PO', 'Tgl invoice (terbit PO)', 'Tgl mati (berlaku s.d.)', 'Status PO', 'PLU', 'Nama barang', 'Barcode', 'SKU DT', 'Isi', 'Qty order (karton)', 'Harga PO (HRG SAT/ctn)', 'Harga DT (tgl tarik)', 'Harga DT efektif sejak', 'Selisih per karton', 'Total selisih (Rp)', 'Keterangan harga', 'Stok terpenuhi (karton)', 'Kurang (karton)', 'Urutan pemenuhan']]
      .concat(rows.map(x => [x.no_po, JN[x.jenis] || '', x.tgl_po, x.tgl_expired, LBL[x.status] || x.status, x.plu, x.nama, x.barcode, x.sku, x.isi, x.qty_ctn, x.hrg_po, x.hrg_dt == null ? '' : x.hrg_dt, x.mulai, x.selisih == null ? '' : x.selisih, x.total_selisih == null ? '' : x.total_selisih,
        KET_HARGA[x.ket_harga] || x.ket_harga, x.dapat_ctn == null ? '' : x.dapat_ctn, x.kurang_ctn == null ? '' : x.kurang_ctn, x.urutan == null ? '' : x.urutan])), [12, 14, 12, 12, 24, 10, 34, 16, 12, 6, 10, 14, 14, 14, 12, 14, 22, 12, 10, 10]],
      ['Catatan', [['Tanggal tarik data (harga DT)', DATA.today], ['Stok gudang per', DATA.stokTanggal || '-']].concat(ket).concat([[], ['Harga DT = harga yang berlaku pada tanggal tarik data, tanpa PPN; kolom Harga DT efektif sejak = tanggal mulai berlaku baris harga itu di daftar harga. Harga dicek juga pada PO yang sudah dikonfirmasi, jadi selisih yang tidak tampil di halaman Beda harga tetap terlihat di sini.'],
        ['Urutan pemenuhan stok DT (PO aktif): berlaku s.d. paling dekat, lalu terbit paling lama, lalu karton terbanyak, lalu nomor PO. Stok terpenuhi hanya untuk PO aktif.']]), [34, 60]]]);
  }
  function eksporRekap() {
    const r = REKAP, g = (l, x) => [l, x.n, Math.round(x.nilai)];
    unduh('PO-IDM-rekap-loss', [
      ['Rekap', [['Kategori', 'Jumlah PO', 'Nilai (Rp)'], g('PO diunggah', r.upload), g('Terkirim (nilai dikirim)', r.terkirim), g('Loss kirim sebagian', r.lossSebagian), g('Loss PO Mati dan revisi terlambat', r.lossMati), g('PO Mati belum dijawab', r.matiBelum), g('Masih berjalan', r.berjalan), ['Total loss', r.lossSebagian.n + r.lossMati.n, Math.round(r.totalLoss)], ['Loss / nilai diunggah', '', r.pctLoss == null ? '' : Math.round(r.pctLoss * 10000) / 100 + '%'], [], ['Filter: ' + (rkFiltered() ? filterTxt() : 'semua PO')], ['Nilai = karton x HRG SAT barang Unilever terpetakan, sebelum diskon dan PPN.']], [30, 12, 16]],
      ['Per jenis PO', [['Jenis PO', 'Jumlah PO', 'Nilai PO (Rp)', 'Nilai dikirim (Rp)', 'Loss (Rp)', 'Pemenuhan Rp', 'PO berjalan / belum dijawab', 'Karton final', 'Karton dikirim', 'SL karton']]
        .concat(RJ.map(x => [JN[x.jenis], x.r.upload.n, Math.round(x.r.upload.nilai), Math.round(x.r.terkirim.nilai), Math.round(x.r.totalLoss), x.pemenuhan == null ? '' : Math.round(x.pemenuhan * 10000) / 100 + '%', x.r.berjalan.n + x.r.matiBelum.n, x.r.ctnFinal, x.r.ctnKirim, pcF(x.r.slCtn)]))
        .concat([[], ['Reguler = umur PO 6-7 hari, CMO = 1-2 hari (umur = berlaku s.d. - terbit), kecuali ditandai manual. Pemenuhan = nilai dikirim / (dikirim + loss).']]), [22, 10, 16, 16, 14, 15, 16, 15, 15, 13]],
      ['Per PO', [['No PO', 'Jenis PO', 'Umur (hari)', 'Tgl PO', 'Berlaku s.d.', 'Status', 'Nilai PO', 'Nilai dikirim', 'Loss', 'Service level']]
        .concat(VIEW.po.filter(rkOk).map(p => [p.no_po, JN[p.jenis] + (p.jenisManual ? ' (manual)' : ''), p.umur == null ? '' : p.umur, p.tgl_po, p.tgl_expired, p.telat ? 'Diganti setelah expired, masuk SL' : p.dropCmo ? 'CMO dimajukan, di luar SL' : LBL[p.status] || p.status, Math.round(p.nilaiPo), Math.round(p.nilaiKirim || 0), Math.round(p.nilaiHilang || 0), p.sl == null ? '' : Math.round(p.sl * 1000) / 10 + '%'])), [12, 18, 8, 11, 11, 28, 14, 14, 14, 12]],
      ['Rekap SKU', [['PLU', 'Nama barang', 'Barcode', 'SKU DT', 'Berapa kali loss (PO)', 'Total karton loss', 'Total nilai loss (Rp)', 'No PO yang loss']]
        .concat(LS.rekap.map(x => [x.plu, x.nama, x.barcode, x.sku, x.kali, x.qty_loss, Math.round(x.nilai), x.po.join(', ')])), [10, 40, 16, 12, 12, 12, 16, 40]],
      ['Detail SKU', [['No PO', 'Jenis PO', 'Tgl terbit', 'Berlaku s.d.', 'Status PO', 'PLU', 'Nama barang', 'Barcode', 'SKU DT', 'Qty PO (ctn)', 'Qty dikirim (ctn)', 'Qty loss (ctn)', 'HRG SAT per ctn', 'Nilai loss (Rp)']]
        .concat(LS.detail.map(d => [d.no_po, JN[d.jenisPo] || '', d.tgl_po, d.tgl_expired, LBL[d.statusPo] || d.statusPo, d.plu, d.nama, d.barcode, d.sku, d.qty_po, d.qty_kirim, d.qty_loss, Math.round(d.hrg), Math.round(d.nilai)])), [12, 16, 11, 11, 26, 10, 40, 16, 12, 10, 12, 10, 14, 14]],
    ]);
  }

  function tgOpts() {
    const n = new Map(); VIEW.po.filter(nuOk).filter(blOk).forEach(p => { const d = poDay(p); if (d) n.set(d, (n.get(d) || 0) + 1); });
    return [...n.entries()].sort((a, b) => a[0] < b[0] ? 1 : -1);
  }
  const pickBase = () => VIEW.po.filter(nuOk).filter(fOf(S.f)).filter(blOk).filter(tgOk).filter(jnOk).slice().sort((a, b) => a.no_po < b.no_po ? -1 : 1);
  /* Slicer: tombol dropdown sama ukuran, isi = kolom cari + daftar centang. Kosong = semua. */
  function slicer(k, label, items, sel, allTxt, unit) {
    const n = [...sel].filter(v => items.some(x => x.v === v)).length, q = S.slq[k];
    const sum = n ? n + (unit ? ' ' + unit : '') + ' dicentang' : allTxt;
    return '<details class="po-sl" id="sl-' + k + '" data-sl="' + k + '"' + (S.sl[k] ? ' open' : '') + '><summary><span class="po-sl-l">' + label + '</span><b id="slSum-' + k + '">' + esc(sum) + '</b></summary><div class="po-sl-b">' +
      '<div class="sbox po-sl-q"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" class="po-slq" data-sl="' + k + '" autocomplete="off" placeholder="' + (k === 'po' ? 'Cari NO PO' : k === 'jn' ? 'Cari jenis, mis. CMO' : k === 'bl' ? 'Cari bulan, mis. Desember' : k[0] === 's' ? 'Cari ' + label : 'Cari tanggal, mis. 1 Des') + '" aria-label="Cari ' + label + '" value="' + esc(q) + '"></div>' +
      '<div class="po-sl-a"><button type="button" class="btn plain sm" data-act="sl-all" data-no="' + k + '">Centang semua (' + items.length + ')</button><button type="button" class="btn plain sm" data-act="sl-none" data-no="' + k + '">Kosongkan</button></div>' +
      (items.length ? '<ul class="po-sl-list">' + items.map(x => '<li data-t="' + esc((x.t + ' ' + x.s).toLowerCase()) + '"' + (q && (x.t + ' ' + x.s).toLowerCase().indexOf(q.toLowerCase()) < 0 ? ' hidden' : '') + '><label><input type="checkbox" class="po-slc" data-sl="' + k + '" value="' + esc(x.v) + '"' + (sel.has(x.v) ? ' checked' : '') + '><span><b>' + esc(x.t) + '</b><small>' + esc(x.s) + '</small></span></label></li>').join('') + '</ul>'
        : '<p class="empty">Tidak ada pilihan pada filter ini.</p>') + '</div></details>';
  }
  const slItems = {
    sbu: () => hierItems('bu', () => true), scat: () => hierItems('cat', r => inSet(S.sbu, r.bu)), sbr: () => hierItems('brand', r => inSet(S.sbu, r.bu) && inSet(S.scat, r.cat)),
    bl: () => { const n = new Map(); VIEW.po.filter(nuOk).forEach(p => { const m = poDay(p).slice(0, 7); if (m) n.set(m, (n.get(m) || 0) + 1); });
      return [...n.entries()].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([m, c]) => ({ v: m, t: BULAN[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4), s: c + ' PO terbit' })); },
    tg: () => tgOpts().map((d, i) => ({ v: d[0], t: tgl(d[0], 1) + (i === 0 ? ' (terbaru)' : ''), s: d[1] + ' PO terbit' })),
    jn: () => ['reguler', 'cmo', 'lain', 'cek'].map(j => ({ v: j, t: JN[j], s: VIEW.po.filter(nuOk).filter(blOk).filter(tgOk).filter(p => p.jenis === j).length + ' PO' + (j === 'reguler' ? ' · umur 6-7 hari' : j === 'cmo' ? ' · umur 1-2 hari' : j === 'cek' ? ' · umur lain, perlu ditandai' : ' · ditandai manual') })),
    po: () => pickBase().map(p => ({ v: p.no_po, t: p.no_po, s: 'Terbit ' + tgl(p.tgl_po) + ' · s.d. ' + tgl(p.tgl_expired) + ' · ' + (STAT[p.status] || STAT.kurang)[2] })),
  };
  const slSet = k => k[0] === 's' ? S[k] : k === 'tg' ? S.tg : k === 'jn' ? S.jn : k === 'bl' ? S.bl : S.pick;
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  function pickBarHtml() {
    return '<div class="po-fbar">' + slicer('bl', 'Bulan PO', slItems.bl(), S.bl, 'Semua bulan', 'bulan') + slicer('tg', 'Tanggal PO', slItems.tg(), S.tg, 'Semua tanggal', 'tanggal') + slicer('jn', 'Jenis PO', slItems.jn(), S.jn, 'Semua jenis', 'jenis') + slicer('po', 'No PO', slItems.po(), S.pick, 'Semua NO PO', 'NO PO') + '</div>';
  }
  /* Teks filter aktif untuk rekap, salinan line manager, dan Excel. */
  function filterTxt() {
    const L = [];
    if (S.bl.size) L.push('bulan ' + [...S.bl].sort().map(m => BULAN[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4)).join(', '));
    if (S.tg.size) L.push('tanggal terbit ' + [...S.tg].sort().map(d => tgl(d)).join(', '));
    if (S.jn.size) L.push('jenis ' + [...S.jn].map(j => JN[j]).join(', '));
    if (S.pick.size) L.push(S.pick.size + ' NO PO dicentang');
    return L.join('; ');
  }
  function nuToggle() {
    const n = VIEW.po.filter(p => p.status === 'non_uli').length;
    return n ? '<label class="po-nu"><input type="checkbox" id="poHideNu"' + (S.hideNu ? ' checked' : '') + '><span>Sembunyikan PO Non ULI (' + n + ' PO tanpa barang Unilever). PO ini tidak dihitung di ringkasan dan rekap loss.</span></label>' : '';
  }
  function slChanged(k) {
    S.more = 60; S.nk = 5;
    if (k === 'po') pickSave();
    slPangkas(k);
    // filter mengubah rekap loss dan isi slicer lain: gambar ulang, fokus kembali ke centang yang sama
    const f = document.activeElement, fv = f && f.classList && f.classList.contains('po-slc') ? f.value : '';
    render();
    const back = fv ? document.querySelector('#sl-' + k + ' .po-slc[value="' + fv + '"]') : null; if (back) back.focus();
  }

  /* PO yang sudah ada penggantinya, untuk diteruskan ke salesman supaya tidak diproses dua kali. */
  function digantiTxt() {
    return ['JANGAN DIPROSES, PO sudah diganti (' + (DATA.dt.nama || DATA.dt.kode) + '):'].concat(VIEW.diganti.map(x => '- ' + x.lama + ' diganti ' + x.baru)).join('\n');
  }
  function pPo() {
    const nostok = DATA.stokTanggal ? '' : '<p class="notice">Stok gudang DT belum ada. Kelengkapan PO belum bisa dihitung sampai stok harian diunggah di aplikasi SBA.</p>';
    return nostok + toolbarHtml() + '<div id="poList" class="sec">' + listHtml() + '</div>';
  }

  /* ---------- tab Barkos ---------- */
  /* PLU kembar di file: baris paling bawah dipakai. Selalu diberitahu, jangan diam-diam berkurang. */
  function kembarHtml(k) {
    if (!k || !k.length) return '';
    return '<p class="notice" role="status"><b>' + k.length + ' PLU kembar di file</b>, dipakai baris paling bawah: ' + k.slice(0, 6).map(x => esc(x.plu) + ' ' + esc(String(x.desc).slice(0, 24)) + ' (' + x.n + 'x)').join(', ') + (k.length > 6 ? ', dan ' + (k.length - 6) + ' lagi' : '') + '.</p>';
  }
  function bkKembarTersimpan() {
    const c = {}; ((DATA.barkos && DATA.barkos.rows) || []).forEach(r => { c[r.plu] = (c[r.plu] || 0) + 1; });
    const k = Object.keys(c).filter(p => c[p] > 1); return k.length;
  }
  function bkUpHtml() {
    const b = S.bk, busy = S.busy === 'bk';
    let h = msgHtml('bk');
    if (b && b.res) {
      h += '<div class="po-res"><p class="po-msg" role="status">' + b.res.rows.length + ' baris SON dari sheet "' + esc(b.res.sheet) + '" (' + esc(b.name) + ').' + (b.drop ? ' ' + b.drop + ' baris tanpa PLU 8 digit dilewati.' : '') + '</p>' + kembarHtml(b.res.kembar) +
        (b.res.sheets.length > 1 ? '<label class="po-f" for="poBkSel"><span>Sheet</span><select id="poBkSel">' + b.res.sheets.map(n => '<option' + (n === b.res.sheet ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>' : '') +
        '<label class="po-f" for="poBkVer"><span>Versi</span><select id="poBkVer">' + Object.keys(VER).map(v => '<option value="' + v + '"' + (v === b.res.sumber ? ' selected' : '') + '>' + VER[v].replace('Versi ', '') + '</option>').join('') + '</select></label>' +
        '<div class="po-act"><button type="button" class="btn plain" data-act="bk-x">Batal</button><button type="button" class="btn" data-act="bk-ok"' + (S.busy || !b.res.rows.length ? ' disabled' : '') + '>' + (busy ? 'Menyimpan…' : 'Simpan minggu ' + b.res.minggu) + '</button></div></div>';
    }
    return h;
  }
  /* ---------- Barkos: tindakan, email, tren ---------- */
  // Tiap barkos masuk satu tindakan (C.barkosMatch): PO ada + stok ready = penuhi; tanpa PO + stok ready = email pengajuan PO.
  const BK_ACT = { penuhi: ['Segera penuhi', 'PO ada, stok DT ready'], email: ['Ajukan PO', 'stok DT ready, PO belum ada'], tunggu_it: ['Tunggu intransit', 'stok DT kosong, barang di jalan'], po_kosong: ['Stok belum cukup', 'PO ada, stok DT habis atau terpakai PO lain'],
    stok_kosong: ['Stok DT kosong', 'PO belum ada, perlu suplai'], belum_map: ['Belum dipetakan', 'PLU belum ada di PLU mapping'] };
  const BK_URUT = Object.keys(BK_ACT);
  /* Filter PO di Barkos sama dengan PO Monitoring (bulan, tanggal, jenis, NO PO). Barkos hanya mencocokkan PO aktif: PO yang sudah dikonfirmasi (terkirim atau dikonfirmasi kosong) tidak ikut.
     Dengan filter aktif, hanya barkos yang punya PO lolos filter yang tampil, dan hanya PO itu yang ditulis; barkos tanpa PO (ajukan PO, stok kosong) disembunyikan. */
  const poFilterAktif = () => !!(S.bl.size || S.tg.size || S.jn.size || S.pick.size);
  const poLolos = p => !!p && blOk(p) && tgOk(p) && jnOk(p) && pickOk(p);
  const poJenis = no => { const p = POBY[no]; return p && JN[p.jenis] ? JN[p.jenis] : ''; };
  function bkSaring() {
    BK = !poFilterAktif() ? BKFULL : BKFULL.map(r => { const po = r.po.filter(x => poLolos(POBY[x.no_po])); return po.length === r.po.length ? r : Object.assign({}, r, { po, kategori: r.kategori === 'penuhi' || r.kategori === 'po_kosong' ? (po.some(x => x.dapat > 0) ? 'penuhi' : 'po_kosong') : r.kategori }); }).filter(r => r.po.length);
  }
  const bkUli = () => BK.filter(r => r.kategori !== 'non_uli');
  const ulangOf = plu => (TREN && TREN.ulang[plu]) || 0;
  const ulangTxt = plu => TREN && ulangOf(plu) >= TREN.batasUlang ? 'Berulang ' + ulangOf(plu) + '×' : '';
  const minSisa = r => r.po.length ? Math.min(...r.po.map(x => x.sisa)) : 99;
  const bkSort = rows => rows.slice().sort((a, b) => ulangOf(b.plu) - ulangOf(a.plu) || minSisa(a) - minSisa(b) || b.stokCtn - a.stokCtn || (a.plu < b.plu ? -1 : 1));
  const bkOf = k => bkSort(BK.filter(r => r.kategori === k));
  const sisaPo = n => n <= 0 ? 'hari terakhir' : 'sisa ' + n + ' hari';
  const PO_LALU = { terkirim: 'terkirim', mati: 'mati tidak terkirim', kosong: 'tidak terpenuhi' };
  const laluTxt = r => r.poLalu ? tgl(r.poLalu.tgl_po) + ', ' + PO_LALU[r.poLalu.status] : 'tidak ada 60 hari terakhir';
  /* Satu baris barkos. cek = kotak centang email; tombol PO membuka kartu PO di PO Monitoring. */
  function bkRow(r, cek) {
    const k = esc(r.plu), u = ulangTxt(r.plu), sub = ['PLU ' + k, r.lama != null ? nf(r.lama) + ' hari tidak dikirim' : '', cek ? 'PO terakhir ' + laluTxt(r) : '', r.kategori === 'po_kosong' && r.stokCtn > 0 ? 'stok terpakai PO lain' : '', itTxt(r)].filter(Boolean).join(' · ');
    const isi = '<span class="bk-i"><b>' + esc(r.desc) + '</b><small>' + sub + (u ? ' · <em>' + u + '</em>' : '') + '</small></span><span class="bk-s">' + (r.kategori === 'belum_map' ? '–' : nf(r.stokCtn) + ' ctn') + '</span>';
    return '<li class="bk-row">' + (cek ? '<label><input type="checkbox" class="bk-ck" value="' + k + '"' + (emOk(r) ? ' checked' : '') + '>' + isi + '</label>' : '<div>' + isi + '</div>') +
      (r.po.length ? '<div class="bk-po">' + r.po.map(x => '<button type="button" data-act="' + (HAL === 'po' ? 'buka' : 'po-go') + '" data-no="' + esc(x.no_po) + '"><span><b>' + esc(x.no_po) + '</b><small>' + sisaPo(x.sisa) + '</small></span><span class="' + (x.cukup ? 'ok' : 'neg') + '">' + (x.cukup ? 'cukup ' + nf(x.butuh) + ' ctn' : nf(x.dapat) + ' dari ' + nf(x.butuh) + ' ctn') + '</span><svg class="rk-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>').join('') + '</div>' : '') + '</li>';
  }
  // Intransit SKU barkos: karton dihitung dan shipment dengan ETA paling awal
  const itTxt = r => r.itCtn > 0 ? 'intransit ' + nf(r.itCtn) + ' ctn, ' + (r.itShip.length > 1 ? r.itShip.length + ' shipment, ' : 'shipment ' + esc(r.itShip[0].no) + ', ') + 'ETA ' + tgl(r.itShip[0].eta) : '';
  const bkList = (rows, cek) => '<ul class="bk-list">' + rows.map(r => bkRow(r, cek)).join('') + '</ul>';

  function bkFuTxt() {
    const seg = bkOf('penuhi'), L = ['Segera penuhi, barkos W' + DATA.barkos.minggu + ' ' + (DATA.dt.nama || DATA.dt.kode) + ' (' + seg.length + ' SKU, stok per ' + tgl(DATA.stokTanggal, 1) + '):'];
    seg.forEach(r => L.push('- ' + r.desc + ' (PLU ' + r.plu + '): ' + r.po.map(x => 'PO ' + x.no_po + ' ' + sisaPo(x.sisa) + ', ' + (x.cukup ? 'stok cukup ' + nf(x.butuh) + ' ctn' : 'stok ' + nf(x.dapat) + ' dari ' + nf(x.butuh) + ' ctn')).join('; ') + (ulangTxt(r.plu) ? '. ' + ulangTxt(r.plu) : '')));
    return L.join('\n');
  }

  /* Email pengajuan PO. Bawaan: semua SKU kecuali yang PO-nya baru dikirim <= 7 hari (barang mungkin masih di jalan). Tidak ada yang dikirim otomatis. */
  const baruKirim = r => !!r.poLalu && r.poLalu.status === 'terkirim' && r.poLalu.pada && Math.round((Date.parse(DATA.today) - Date.parse(String(r.poLalu.pada).slice(0, 10))) / 86400000) <= 7;
  const emOk = r => r.plu in S.em ? S.em[r.plu] : !baruKirim(r);
  const emRows = () => bkOf('email').filter(emOk);
  function emSubj() { return 'Permohonan PO SKU barkos W' + DATA.barkos.minggu + ' ' + (DATA.dt.nama || DATA.dt.kode) + ', stok DT ready ' + emRows().length + ' SKU'; }
  const emBuka = () => S.emk === 'aam' ? ['Yth. Bapak/Ibu AAM,', 'mohon bantuan menindaklanjuti ke HO dan MD IDM agar PO diterbitkan.'] : ['Yth. Bapak/Ibu HO dan MD IDM,', 'mohon bantuan penerbitan PO untuk SKU tersebut.'];
  const emIntro = () => 'Berikut SKU barkos W' + DATA.barkos.minggu + ' cabang ' + ((DATA.barkos.rows[0] || {}).cab || 'SON') + ' yang stoknya tersedia di DT ' + (DATA.dt.nama || DATA.dt.kode) + ' (stok per ' + tgl(DATA.stokTanggal, 1) + '), tetapi belum ada PO aktif per ' + tgl(DATA.today, 1) + '. Untuk itu, ' + emBuka()[1];
  function emTxt() {
    return [emBuka()[0], '', emIntro(), ''].concat(emRows().map((r, i) => (i + 1) + '. ' + r.desc + ', PLU ' + r.plu + (r.barcode ? ', barcode ' + r.barcode : '') + '. Stok DT ' + nf(r.stokCtn) + ' karton' + (ulangOf(r.plu) > 1 ? ', barkos ' + ulangOf(r.plu) + ' minggu' : '') + ', PO terakhir ' + laluTxt(r) + '.')).concat(['', 'Terima kasih.']).join('\n');
  }
  function emHtml() {
    const td = (v, r) => '<td style="border:1px solid #999;padding:4px 8px' + (r ? ';text-align:right' : '') + '">' + esc(v) + '</td>', p = t => '<p>' + esc(t) + '</p>';
    return p(emBuka()[0]) + p(emIntro()) + '<table style="border-collapse:collapse;font-size:13px"><tr>' + ['No', 'PLU', 'Nama barang', 'Barcode', 'Stok DT (karton)', 'Barkos (minggu)', 'PO terakhir'].map(h => '<th style="border:1px solid #999;padding:4px 8px;text-align:left;background:#eee">' + h + '</th>').join('') + '</tr>' +
      emRows().map((r, i) => '<tr>' + td(i + 1, 1) + td(r.plu) + td(r.desc) + td(r.barcode || '') + td(nf(r.stokCtn), 1) + td(Math.max(1, ulangOf(r.plu)), 1) + td(laluTxt(r)) + '</tr>').join('') + '</table>' + p('Terima kasih.');
  }
  async function emSalin() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([emHtml()], { type: 'text/html' }), 'text/plain': new Blob([emTxt()], { type: 'text/plain' }) })]); toast('Isi email disalin, tempel di email'); }
    catch (e) { salin(emTxt()); }
  }
  const emMail = () => 'mailto:?subject=' + encodeURIComponent(emSubj()) + '&body=' + encodeURIComponent(emTxt());
  const emExcel = () => unduh('Pengajuan-PO-Barkos-W' + DATA.barkos.minggu, [['Pengajuan PO', [['No', 'PLU', 'Nama barang', 'Barcode', 'Stok DT (karton)', 'Barkos (minggu)', 'PO terakhir', 'Remarks CF']].concat(emRows().map((r, i) => [i + 1, r.plu, r.desc, r.barcode || '', r.stokCtn, Math.max(1, ulangOf(r.plu)), laluTxt(r), r.remarks_cf || ''])), [5, 10, 48, 16, 14, 14, 28, 30]]]);
  /* "PO belum ada" hanya benar bila PO terbaru sudah diunggah: ingatkan kalau belum ada unggahan hari ini/kemarin atau tidak ada PO aktif. */
  function poBaruHtml() {
    const up = VIEW.po.reduce((m, p) => p.diunggah_pada > m ? p.diunggah_pada : m, ''), tb = VIEW.po.reduce((m, p) => poDay(p) > m ? poDay(p) : m, ''), hari = up ? Math.round((Date.parse(DATA.today) - Date.parse(up.slice(0, 10))) / 86400000) : 99, akt = VIEW.po.filter(p => p.aktif).length;
    if (hari <= 1 && akt) return '';
    return '<p class="st-ingat" role="note">' + svg('clock') + '<span>' + (up ? 'PO terakhir diunggah ' + tgl(up) + ', terbit terbaru ' + tgl(tb) + (akt ? '' : ', dan tidak ada PO yang masih aktif') : 'Belum ada PO yang diunggah') + '. Unggah PO terbaru dulu sebelum mengirim email, supaya tidak meminta PO yang sebenarnya sudah terbit.</span></p>';
  }
  function emRender() { render(); }   // judul lipatan dan tombol cepat ikut berubah
  function emailHtml() {
    const all = bkOf('email'), n = emRows().length, dis = n ? '' : ' disabled';
    if (!all.length) return '<section class="card st-rk"><div class="st-h"><h2>Ajukan PO lewat email</h2><p>Tidak ada barkos yang stoknya ready tanpa PO</p></div></section>';
    return '<section class="card st-rk bk-em" id="bkEm"><div class="st-h"><h2>Ajukan PO lewat email</h2><p>' + all.length + ' SKU barkos stok DT ready, PO belum ada</p></div>' +
      poBaruHtml() + '<div class="st-seg two" role="group" aria-label="Tujuan email">' + [['aam', 'Ke AAM'], ['ho', 'Ke HO dan MD IDM']].map(x => '<button type="button" data-emk="' + x[0] + '" aria-pressed="' + (S.emk === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' +
      bkList(all, true) + (all.some(baruKirim) ? '<p class="st-now">SKU yang PO-nya terkirim 7 hari terakhir tidak dicentang, karena barang mungkin masih di jalan.</p>' : '') +
      '<details class="how bk-pv"' + (S.emp ? ' open' : '') + '><summary>Lihat isi email</summary><p class="bk-sb">' + esc(emSubj()) + '</p><p class="bk-bd">' + esc(emTxt()) + '</p></details>' +
      '<div class="bk-act"><button type="button" class="btn" data-act="em-salin"' + dis + '>Salin email (' + n + ' SKU)</button><a class="btn plain' + (n ? '' : ' off') + '" href="' + esc(n ? emMail() : '#') + '">Buka di email</a><button type="button" class="btn plain" data-act="em-x"' + dis + '>Excel</button></div></section>';
  }
  function trenHtml() {
    const w = TREN.minggu;
    if (!w.length) return '';
    const max = Math.max(TREN.target + 1, ...w.map(x => x.n)), last = w[w.length - 1], over = w.filter(x => x.lebih).length;
    const lbl = 'Jumlah barkos per minggu: ' + w.map(x => 'W' + x.minggu + ' ' + x.n).join(', ') + '. Target paling banyak ' + TREN.target + '.';
    return '<section class="card st-rk"><div class="st-h"><h2>Tren barkos</h2><p>' + over + ' dari ' + w.length + ' minggu di atas target ' + TREN.target + '</p></div>' +
      '<p class="bt-lg" aria-hidden="true"><i></i>Target ' + TREN.target + ' barkos per minggu</p><div class="bt" role="img" aria-label="' + esc(lbl) + '"><div class="bt-plot"><div class="bt-tgt" style="bottom:' + (TREN.target / max * 100) + '%"></div>' +
      w.map(x => '<div class="bt-c' + (x.lebih ? ' over' : '') + (x === last ? ' last' : '') + '"><span class="bt-v">' + x.n + '</span><i style="height:' + (x.n / max * 100) + '%"></i></div>').join('') + '</div>' +
      '<div class="bt-x" aria-hidden="true">' + w.map(x => '<span><i>W</i>' + x.minggu + '</span>').join('') + '</div></div></section>';
  }
  /* Excel penyelesaian barkos: sheet Ringkasan + satu sheet per tindakan (yang ada isinya). Non ULI tidak ikut. */
  function eksporBarkos() {
    const bk = DATA.barkos, uli = bkUli(), poTxt = r => r.po.map(x => x.no_po + ' (' + sisaPo(x.sisa) + ', ' + (x.cukup ? 'cukup ' + x.butuh : x.dapat + ' dari ' + x.butuh) + ' ctn)').join('; ');
    const itS = r => (r.itShip || []).map(x => x.no + (x.eta ? ' ETA ' + x.eta : '') + (x.ctn ? ': ' + x.ctn + ' ctn' : '')).join('; ');
    const head = ['PLU', 'Deskripsi', 'Barcode', 'Stok DT (ctn)', 'Hari tidak dikirim', 'Muncul (minggu, 12 mgg)', 'PO aktif', 'Intransit (ctn)', 'Shipment intransit', 'PO terakhir', 'Terkirim dari PO terakhir (ctn)', 'Remarks CF', 'SKU pengganti (konfirmasi ke IDM)'];
    const row = r => [r.plu, r.desc, r.barcode || '', r.kategori === 'belum_map' ? '' : r.stokCtn, r.lama == null ? '' : r.lama, ulangOf(r.plu) || '', poTxt(r), r.itCtn || '', itS(r), r.poLalu ? r.poLalu.no_po + ' ' + laluTxt(r) : '', r.poLalu && r.poLalu.status === 'terkirim' ? r.poLalu.kirimCtn + '/' + r.poLalu.poCtn : '', r.remarks_cf || '', (r.alternatif || []).map(a => 'SKU ' + a.sku + ' ' + altTxt(a)).join('; ')];
    const w = [10, 40, 15, 10, 10, 10, 40, 10, 40, 30, 18, 30, 60];
    const ring = [['Barkos ' + (verNow() ? verNow().replace('Versi ', '') + ' ' : '') + 'W' + bk.minggu + ' ' + (DATA.dt.nama || DATA.dt.kode)], ['Stok DT per ' + (DATA.stokTanggal || '-') + (DATA.intransit ? ', intransit update ' + String(DATA.intransit.pada).slice(0, 10) : '')],
      ['Target barkos per minggu', TREN.target], ['Barkos ULI minggu ini', uli.length], [], ['Tindakan', 'Keterangan', 'Jumlah SKU']].concat(BK_URUT.map(k => [BK_ACT[k][0], BK_ACT[k][1], bkOf(k).length]));
    /* Tabel detail di bawah ringkasan: semua SKU yang perlu follow up, satu tabel, kolom "Follow up" menyebut langkahnya. */
    const fu = r => ({ penuhi: () => 'Kirim ke PO ' + r.po.filter(x => x.dapat > 0).map(x => x.no_po).join(', '), email: () => 'Ajukan PO ke IDM lewat email, stok DT ready ' + r.stokCtn + ' ctn', tunggu_it: () => 'Tunggu intransit' + (itS(r) ? ': ' + itS(r) : '') + '. Pantau kedatangan',
      po_kosong: () => 'Stok belum cukup untuk PO ' + r.po.map(x => x.no_po).join(', ') + '. Cek stok DT atau minta suplai', stok_kosong: () => 'Stok DT kosong, belum ada PO. Minta suplai ke ULI', belum_map: () => 'Petakan PLU ke barcode di PLU mapping' }[r.kategori] || (() => ''))();
    const det = [[], ['Detail follow up', 'Semua SKU yang perlu ditindaklanjuti, urut per tindakan'], ['Tindakan', 'Follow up'].concat(head)];
    BK_URUT.forEach(k => bkOf(k).forEach(r => det.push([BK_ACT[k][0], fu(r)].concat(row(r)))));
    const sheets = [['Ringkasan', ring.concat(det), [22, 52, 12, 40, 15, 10, 10, 10, 40, 10, 40, 30, 18, 30, 60]]];
    BK_URUT.forEach(k => { const rows = bkOf(k); if (rows.length) sheets.push([BK_ACT[k][0].slice(0, 31), [head].concat(rows.map(row)), w]); });
    unduh('Barkos-' + (bk.sumber ? bk.sumber.toUpperCase() + '-' : '') + 'W' + bk.minggu, sheets);
  }
  /* Satu baris barkos: nama, satu kalimat, satu tindakan. */
  const altTxt = a => (a.nama ? a.nama + ' · ' : '') + 'barcode ' + a.barcode + ' · ' + (a.stokPcs > 0 ? 'stok ' : 'stok kosong, ') + stokLain(a);
  function altBk(r) {
    const xs = r.alternatif || []; if (!xs.length) return '';
    const p = a => '<span><b>SKU pengganti</b> ' + esc(altTxt(a)) + '</span>';
    return '<div class="po-r-x bk-alt">' + xs.slice(0, 2).map(p).join('') + (xs.length > 2 ? '<span>+' + (xs.length - 2) + ' SKU lain di Excel</span>' : '') + '<span>Konfirmasi ke IDM sebelum kirim</span></div>';
  }
  const brow = (nama, kal, cls, kecil, act, alt) => '<li class="po-row po-plain"><div class="po-r"><div class="po-tg"><span class="po-r-no">' + nama + '</span><span class="po-r-s ' + cls + '">' + kal + '</span>' + (kecil ? '<span class="po-r-x"><span>' + kecil + '</span></span>' : '') + (alt || '') + '</div>' + (act || '') + '</div></li>';
  const aksiBtn = (act, no, label, main) => '<button type="button" class="po-r-a' + (main ? ' main' : '') + '" data-act="' + act + '"' + (no ? ' data-no="' + esc(no) + '"' : '') + '>' + label + '</button>';
  const poTxtBk = r => { const x = r.po.slice().sort((a, b) => a.sisa - b.sisa)[0]; return { x, lain: r.po.length - 1 }; };
  const kecilBk = r => ['PLU ' + esc(r.plu), r.lama != null ? nf(r.lama) + ' hari tidak dikirim' : '', ulangTxt(r.plu) ? '<em class="neg">' + ulangTxt(r.plu) + '</em>' : '', itTxt(r)].filter(Boolean).join(' · ');
  function barisPenuhi(r) {
    const { x, lain } = poTxtBk(r);
    return brow(esc(r.desc), (x.cukup ? 'Stok cukup ' + nf(x.butuh) + ' ctn' : 'Stok cukup ' + nf(x.dapat) + ' dari ' + nf(x.butuh) + ' ctn') + ' · PO ' + esc(x.no_po) + (poJenis(x.no_po) ? ' (' + esc(poJenis(x.no_po)) + ')' : '') + ' ' + sisaPo(x.sisa) + (lain > 0 ? ' · ' + lain + ' PO lain' : ''), 'bad', kecilBk(r), aksiBtn('po-go', x.no_po, 'Buka PO', 1), altBk(r));
  }
  function barisTunggu(r) {
    if (r.kategori === 'tunggu_it') return brow(esc(r.desc), 'Datang ' + tgl(r.itShip[0].eta) + ', stok DT kosong', '', kecilBk(r), '', altBk(r));
    if (r.kategori === 'po_kosong') { const { x } = poTxtBk(r); return brow(esc(r.desc), 'PO ' + esc(x.no_po) + (poJenis(x.no_po) ? ' (' + esc(poJenis(x.no_po)) + ')' : '') + ' ada, stok DT belum cukup', '', kecilBk(r), aksiBtn('po-go', x.no_po, 'Buka PO'), altBk(r)); }
    return brow(esc(r.desc), 'Belum ada PO, stok DT kosong', '', kecilBk(r), '', altBk(r));
  }
  function versiHtml() {
    const V = DATA.barkosVersi || {}, ada = Object.keys(VER).filter(v => V[v]);
    if (!ada.length) return '';
    return '<div class="bk-ver"><span id="bkVerL">Pilih versi</span><div role="group" aria-labelledby="bkVerL">' + Object.keys(VER).map(v => {
      const x = V[v], n = x ? new Set(x.barkos.rows.map(r => r.plu)).size : 0;
      return '<button type="button" data-act="bk-ver" data-no="' + v + '" aria-pressed="' + (DATA.barkos.sumber === v) + '"' + (x ? '' : ' disabled') + '>' + VER[v].replace('Versi ', '') + ' <small>' + (x ? 'W' + x.barkos.minggu + ', ' + n + ' SKU' : 'belum ada') + '</small></button>';
    }).join('') + '</div></div>';
  }
  function pBarkos() {
    const bk = DATA.barkos, uli = bkUli(), nu = BK.length - uli.length;
    const tren = () => TREN.minggu.length ? fold('tren', 'Tren 12 minggu', TREN.minggu.filter(x => x.lebih).length + ' minggu di atas target ' + TREN.target, trenHtml(), false, 'po-flat') : '';
    const itf = () => fold('it-barkos', 'Intransit', itSub(), itHtml(), !!(S.it || S.msg.it), 'po-flat');
    const fbar = () => HAL === 'barkos' ? '<section class="card po-top" id="bkFp" aria-label="Filter PO">' + pickBarHtml() + '<p class="hint">' + (poFilterAktif() ? 'Filter PO: ' + esc(filterTxt()) + '. ' + BK.length + ' dari ' + BKFULL.length + ' barkos punya PO yang lolos filter. ' : '') + 'Hanya PO yang belum dikonfirmasi ikut; PO yang sudah dikonfirmasi tidak ditampilkan di Barkos.</p></section>' : '';
    if (!bk || !BKFULL.length) return versiHtml() + bkUpHtml() + '<section class="card st-top"><p class="empty">Belum ada report Barkos. Unggah file Barkos IDM atau Feedback Barkos CF ULI (.xlsx, maks 30 MB) tiap Senin.</p></section>' + tren();
    const nRep = uli.filter(r => ulangTxt(r.plu)).length, lebih = uli.length - TREN.target;
    const items = BK_URUT.map(k => ({ k, l: BK_ACT[k][0], n: uli.filter(r => r.kategori === k).length }));
    const pilih = items.some(x => x.k === S.bk_k && x.n) ? S.bk_k : (items.find(x => x.n) || {}).k || '';
    const atas = ringkasKartu(uli.length, 'barkos di minggu ' + bk.minggu, (lebih > 0 ? lebih + ' di atas target ' + TREN.target : 'Sesuai target ' + TREN.target) + (nRep ? ', ' + nRep + ' SKU berulang ' + TREN.batasUlang + ' minggu atau lebih' : '') + '.', items, pilih, 'data-bk',
      (bkKembarTersimpan() ? '<p class="notice" role="status">' + bkKembarTersimpan() + ' PLU kembar di data tersimpan, baris paling bawah dipakai. Unggah ulang file yang sudah dirapikan untuk membersihkan.</p>' : '') + '<div class="st-up"><span>Report ' + (verNow() ? verNow().replace('Versi ', '') + ' ' : '') + 'W' + bk.minggu + ', ' + BK.length + ' SKU SON' + (nu ? ', ' + nu + ' Non ULI' : '') + '</span><button type="button" data-act="bk-xl">' + svg('down') + 'Excel</button></div>') + bkUpHtml();
    let isi = '';
    if (pilih === 'email') isi = '<div id="bkIsi">' + emailHtml() + '</div>';
    else if (pilih) {
      const rows = bkOf(pilih), shown = rows.slice(0, S.nb);
      const baris = pilih === 'penuhi' ? barisPenuhi : pilih === 'belum_map' ? r => brow(esc(r.desc), 'PLU belum dipetakan', 'warn', kecilBk(r), aksiBtn('petakan-go', '', 'Petakan')) : barisTunggu;
      isi = '<section class="po-grp" id="bkIsi"><div class="po-grp-h"><h2>' + BK_ACT[pilih][0] + ' · ' + rows.length + '</h2>' + (pilih === 'penuhi' ? '<button type="button" class="po-link" data-act="bk-salin">Salin daftar</button>' : '') + '</div><ul class="po-list">' + shown.map(baris).join('') + '</ul>' + lagiBtn('bkLagi', rows.length - shown.length, 8) + '</section>';
    }
    if (!uli.length && poFilterAktif()) isi = '<section class="card st-top"><p class="empty">Tidak ada barkos dengan PO yang lolos filter ini.</p></section>';
    return versiHtml() + fbar() + atas + isi + tren() + itf();
  }

  /* ---------- Intransit (file Detention Dry) ----------
     Centang = shipment dihitung. Uncheck = barang sudah masuk stok DT (data stok dan intransit telat 1-2 hari); berlaku untuk semua pengguna. */
  const itSub = () => { const it = DATA.intransit, sh = it ? it.shipments : [], on = sh.filter(x => !x[6]);
    return it ? on.length + ' dari ' + sh.length + ' shipment dihitung, ' + nf(on.reduce((a, x) => a + x[5], 0)) + ' ctn. Update ' + tgl(it.pada, 1) + '.' : 'Belum ada data intransit.'; };
  function itHtml() {
    const it = DATA.intransit, sh = it ? it.shipments : [], on = sh.filter(x => !x[6]), busy = S.busy === 'it';
    const sub = itSub();
    let h = '<section class="card st-card it-card" aria-label="Intransit"><div class="st-h st-lh"><div><h2>Intransit</h2><p>' + esc(sub) + '</p></div>' +
      '<button type="button" class="btn plain sm ic" id="poItBtn"' + (S.busy ? ' disabled' : '') + '>' + svg('up') + 'Update Intransit</button></div>' + msgHtml('it');
    const m = S.it;
    if (m) {
      h += '<div class="po-res"><p class="po-msg" role="status">' + esc(m.info) + '</p><div class="po-act"><button type="button" class="btn plain" data-act="it-x">Batal</button>' +
        '<button type="button" class="btn" data-act="it-ok"' + (S.busy || !m.rows.length ? ' disabled' : '') + '>' + (busy ? 'Menyimpan…' : 'Ganti intransit') + '</button></div></div>';
    }
    if (sh.length) {
      const list = sh.slice().sort((a, b) => a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[0] < b[0] ? -1 : 1);
      h += '<details class="po-sl it-sl" id="itSl"' + (S.itOpen ? ' open' : '') + '><summary><span class="po-sl-l">Shipment</span><b>' + on.length + ' dari ' + sh.length + ' dihitung</b></summary><div class="po-sl-b">' +
        '<p class="st-now">Uncheck shipment yang barangnya sudah masuk stok DT. Berlaku untuk semua pengguna.</p><ul class="po-sl-list">' +
        list.map(x => '<li><label><input type="checkbox" class="it-ck" value="' + esc(x[0]) + '"' + (x[6] ? '' : ' checked') + (S.busy ? ' disabled' : '') + '><span><b>' + esc(x[0]) + '</b><small>' +
          esc([x[1], 'berangkat ' + tgl(x[2]), x[3] ? 'ETA ' + tgl(x[3]) : '', x[4], nf(x[5]) + ' ctn'].filter(Boolean).join(' · ')) + '</small></span></label></li>').join('') + '</ul></div></details>';
    }
    return h + '</section>';
  }
  async function onIntransit(file) {
    S.msg.it = null; S.it = null; FOLD['it-' + HAL] = true;
    try {
      const wb = await workbook(file), sheets = {};
      wb.SheetNames.filter(n => /^(SKU )?DET & IT$/i.test(n.trim())).forEach(n => { sheets[n] = aoaOf(wb.Sheets[n]); });
      const r = P.parseIntransit(sheets, DATA.dt.kode);
      if (!r.rows.length) throw new Error('Tidak ada baris untuk DT ' + (DATA.dt.nama || DATA.dt.kode) + ' (Ship-to party ' + DATA.dt.kode + ') di ' + file.name + '.');
      const ship = new Set(r.rows.map(x => x.shipment)).size, ck = C.itCocok(Object.assign({}, DATA, { intransit: { rows: r.rows.map(x => [x.shipment, x.material, x.qty_ctn]) } }));
      S.it = { rows: r.rows, info: file.name + ': ' + ship + ' shipment, ' + nf(r.rows.length) + ' baris, ' + nf(r.rows.reduce((a, x) => a + x.qty_ctn, 0)) + ' ctn. ' +
        ck.cocok + ' kode material cocok ke SKU DT' + (ck.tidak ? ', ' + ck.tidak + ' tidak cocok (tidak dihitung)' : '') + '. Data intransit sekarang diganti.' };
    } catch (e) { S.it = null; S.msg.it = { bad: true, text: e.message }; }
    render();
  }
  async function itTandai(no, hitung) {
    const s = (DATA.intransit.shipments || []).find(x => x[0] === no); if (!s) return;
    s[6] = !hitung; S.itOpen = true; S.busy = 'itc'; compute(); render();
    try { await post('tandaiIntransit', { shipment: no, masuk: !hitung }); S.msg.it = null; writeCache(CODE, DATA); }
    catch (e) { s[6] = hitung; compute(); S.msg.it = { bad: true, text: 'Gagal menyimpan centang ' + no + ': ' + e.message }; }
    S.busy = ''; render();
    const n = document.querySelector('.it-ck[value="' + no + '"]'); if (n) n.focus({ preventScroll: true });
  }

  /* ---------- halaman Stock SKU aktif ---------- */
  // WC = stok DT / rata-rata jual DT per minggu (DATA.jualPeriode). Ambang target WC Papua: kritis < 3, waspada 3-5, aman 5-13, kelebihan > 13.
  const KAT_ST = { kosong: 'Tidak ada stok', kritis: 'Kritis', waspada: 'Waspada', aman: 'Aman', lebih: 'Kelebihan', cek: 'Cek data' };
  const KAT_SUB = { kosong: 'ada penjualan, stok 0', kritis: 'di bawah 3 minggu', waspada: '3 sampai 5 minggu', aman: '5 sampai 13 minggu', lebih: 'di atas 13 minggu', cek: 'barcode atau data jual belum ada' };
  const f1 = v => v == null || !isFinite(v) ? '–' : (+v).toLocaleString('id-ID', { maximumFractionDigits: 1 });
  const UP = v => String(v || '').toUpperCase();
  const tc = v => String(v || '').toLowerCase().replace(/(^|[\s&(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase());   // nama hierarki huruf besar -> huruf judul
  const stStatus = () => STK.filter(r => S.st === 'semua' || (S.st === 'Y' ? r.status === 'Y' : r.status !== 'Y'));
  const inSet = (s, v) => !s.size || s.has(UP(v));
  const hierOk = r => inSet(S.sbu, r.bu) && inSet(S.scat, r.cat) && inSet(S.sbr, r.brand);
  /* Pilihan slicer BU/Kategori/Brand dari daftar PLU; Kategori ikut BU, Brand ikut BU dan Kategori. Centang yang tidak lagi tersedia dilepas. */
  function hierItems(f, ok) {
    const T = 'BELUM TERPETAKAN', m = new Map();
    stStatus().filter(ok).forEach(r => { const v = UP(r[f]), x = m.get(v) || { n: 0, j: 0 }; x.n++; if (r.kat === 'kosong' || r.kat === 'kritis') x.j++; m.set(v, x); });
    return [...m.entries()].sort((a, b) => (a[0] === T) - (b[0] === T) || (a[0] < b[0] ? -1 : 1)).map(([v, x]) => ({ v, t: tc(v), s: x.n + ' PLU' + (x.j ? ', ' + x.j + ' perlu dijaga' : '') }));
  }
  function slPangkas(k) {
    if (k !== 'sbu' && k !== 'scat') return;
    (k === 'sbu' ? ['scat', 'sbr'] : ['sbr']).forEach(c => { const ada = new Set(slItems[c]().map(x => x.v)); [...S[c]].forEach(v => { if (!ada.has(v)) S[c].delete(v); }); });
  }
  const stBase = () => stStatus().filter(hierOk);
  /* Periode data "YYYY-MM" dan satu pengingat bila data belum sampai closing bulan lalu. */
  const BLN_L = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const blnL = ym => { const m = /^(\d{4})-(\d{2})/.exec(ym || ''); return m ? BLN_L[+m[2]] + ' ' + m[1] : '–'; };
  const rentang = p => { if (!p || !p.sampai) return 'belum ada data'; const a = /^(\d{4})-(\d{2})/.exec(p.dari), b = /^(\d{4})-(\d{2})/.exec(p.sampai); return p.dari === p.sampai ? BLN[+b[2]] + ' ' + b[1] : BLN[+a[2]] + (a[1] === b[1] ? '' : ' ' + a[1]) + '–' + BLN[+b[2]] + ' ' + b[1]; };
  function ingat() {
    const jp = DATA.jualPeriode, om = DATA.idmOmzet, telat = p => p && p.tutup && (!p.sampai || p.sampai < p.tutup), s = p => p.sampai ? 'baru sampai ' + blnL(p.sampai) : 'belum ada';
    const t = [telat(jp) ? 'penjualan ' + s(jp) : '', telat(om) ? 'omzet IDM ' + s(om) : ''].filter(Boolean);
    return t.length ? '<p class="st-ingat" role="note">' + svg('clock') + '<span>Data ' + t.join(', ') + '. Closing ' + blnL((jp || om).tutup) + ' belum masuk.</span></p>' : '';
  }
  const rpS = v => { const a = Math.abs(+v || 0); return a >= 1e9 ? 'Rp ' + f1(v / 1e9) + ' M' : a >= 1e6 ? 'Rp ' + f1(v / 1e6) + ' jt' : 'Rp ' + nf(v); };
  const jaga = k => k.kosong + k.kritis;
  /* Kontribusi omzet IDM per BU > kategori > brand. Baris hanya membuka tingkat di bawahnya; saringan daftar hanya lewat dropdown. */
  function rkNode(x, path) {
    const key = path.concat(x.nama).join(' / '), o = S.rk.has(key), buka = x.lvl < 2 && x.anak.length > 0, tag = buka ? 'button' : 'div';
    const pc = x.kontribusi == null ? '–' : (x.kontribusi * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
    return '<li><' + tag + ' class="rk-n l' + x.lvl + '"' + (buka ? ' type="button" data-rk="' + esc(key) + '" aria-expanded="' + o + '"' : '') + '>' +
      (buka ? '<svg class="rk-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>' : '') +
      '<span class="rk-nm">' + esc(tc(x.nama)) + '</span><span class="rk-pc">' + pc + '</span>' +
      '<span class="rk-bar" aria-hidden="true"><i style="width:' + Math.min(100, Math.max(0, x.kontribusi || 0) * 100) + '%"></i></span>' +
      '<span class="rk-m">' + (x.omzet ? rpS(x.omzet) : 'Rp 0') + ' · ' + x.n + ' PLU</span><span class="rk-j' + (jaga(x.kat) ? ' ada' : '') + '">' + (x.n ? jaga(x.kat) + ' perlu dijaga' : '') + '</span></' + tag + '>' +
      (buka && o ? '<ul>' + x.anak.map(c => rkNode(c, path.concat(x.nama))).join('') + '</ul>' : '') + '</li>';
  }
  function rkTreeHtml() {
    const om = DATA.idmOmzet, cocok = o => hierOk({ bu: o[0], cat: o[1], brand: o[2] }), t = C.stokRingkas(stBase(), om ? om.rows : [], DATA, cocok);
    return t.tree.length ? t.tree.map(x => rkNode(x, [])).join('') : '<li class="empty">Tidak ada PLU yang cocok dengan filter.</li>';
  }
  function ringkasHtml() {
    const om = DATA.idmOmzet, base = stBase(), nm = base.filter(r => r.hierDari === 'nama').length, bl = base.filter(r => !r.hierDari).length, tot = om ? om.rows.reduce((s, r) => s + r[3], 0) : 0;
    const cat = [nm ? nm + ' PLU dikelompokkan dari nama barang' : '', bl ? bl + ' PLU belum terpetakan' : ''].filter(Boolean).join(', ');
    return '<section class="card st-rk"><div class="st-h"><h2>Kontribusi omzet per BU</h2><p>' + (om ? esc((om.toko || []).map(tc).join(', ').replace(/\bDc Idm\b/i, 'DC IDM') || 'Toko IDM') + ' ' + rentang(om) + (tot ? ', total ' + rpS(tot) : '') : 'Omzet IDM belum tersedia') + '</p></div>' +
      '<ul class="rk-tree" id="rkTree">' + rkTreeHtml() + '</ul>' + (cat ? '<p class="st-cat">' + cat + '</p>' : '') + '</section>';
  }
  function slicerHtml() {
    const ada = S.sbu.size || S.scat.size || S.sbr.size;
    return '<div class="po-fbar st-fb">' + slicer('sbu', 'BU', slItems.sbu(), S.sbu, 'Semua', '') + slicer('scat', 'Kategori', slItems.scat(), S.scat, 'Semua', '') + slicer('sbr', 'Brand', slItems.sbr(), S.sbr, 'Semua', '') +
      (ada ? '<button type="button" class="btn plain sm" data-act="st-reset">Hapus filter</button>' : '') + '</div>';
  }
  function renderStok() {
    const list = $('stList');
    if (list) list.innerHTML = stListHtml();
  }
  function stokLain(a) {
    const ctn = a.isi ? Math.trunc(a.stokPcs / a.isi) : 0;
    const pcs = a.stokPcs - ctn * a.isi;
    const stok = [ctn && nf(ctn) + ' ctn', pcs && nf(pcs) + ' pcs'].filter(Boolean).join(' ');
    return [stok, a.itCtn && f1(a.itCtn) + ' ctn intransit'].filter(Boolean).join(' · ');
  }
  function detailBarcode(r) {
    if (!r.alternatif.length) return '';
    const jumlah = r.alternatif.length === 1 ? stokLain(r.alternatif[0]) : r.alternatif.length + ' SKU';
    return '<details class="st-alt"><summary>Barcode lain · ' + jumlah + '</summary>' +
      r.alternatif.map(a => '<div>' + esc(a.dasar) + '<br>SKU ' + esc(a.sku) + ' · ' + esc(a.barcode) +
        (r.alternatif.length > 1 ? '<br>' + stokLain(a) : '') + '</div>').join('') +
      '<div>Belum masuk hitungan stok PLU.</div></details>';
  }
  function catatanAlternatif(r) {
    return r.alternatif.map(a => {
      const stok = a.isi ? Math.floor(a.stokPcs / a.isi) + ' ctn ' + (a.stokPcs % a.isi) + ' pcs' : a.stokPcs + ' pcs';
      return a.dasar + ' · SKU ' + a.sku + ' · ' + a.barcode + ' · stok ' + stok +
        (a.itCtn ? ' · intransit ' + f1(a.itCtn) + ' ctn' : '');
    });
  }
  function stRow(r) {
    const stok = !r.skus.length ? '–' : !r.isi ? nf(r.stokPcs) + ' pcs' : f1(r.stokPcs / r.isi) + ' ctn', jual = r.jualMgg > 0 ? (r.jualCtnMgg == null ? f1(r.jualMgg) + ' pcs' : f1(r.jualCtnMgg) + ' ctn') : '';
    const cukup = r.wc == null ? '' : 'Cukup ' + f1(r.wc) + ' mgg' + (r.itCtn > 0 && r.wcStok != null ? ', stok saja ' + f1(r.wcStok) : '');
    const kal = r.kat === 'kosong' ? 'Habis' + (jual ? '. Jual ' + jual + '/minggu' : '') : r.kat === 'cek' ? (r.alasan || 'Belum bisa dihitung') : cukup + (jual ? ' · jual ' + jual + '/minggu' : '');
    return '<li class="st-row po-st"><b class="po-r-no">' + esc(r.deskripsi || '–') + '</b><span class="po-r-s ' + (r.kat === 'kosong' || r.kat === 'kritis' ? 'bad' : r.kat === 'waspada' || r.kat === 'cek' ? 'warn' : '') + '">' + esc(kal) + '</span>' +
      '<span class="po-r-x">PLU ' + esc(r.plu) + ' · stok ' + stok + (r.itCtn > 0 ? ' + ' + nf(r.itCtn) + ' ctn intransit' : '') + (r.status !== 'Y' ? ' · status ' + esc(r.status || 'kosong') : '') + (r.alasan && r.kat !== 'cek' ? ' · ' + esc(r.alasan) : '') + '</span>' +
      detailBarcode(r) + '</li>';
  }
  function stDasar() {
    const q = S.sq.trim().toLowerCase();
    return stBase().filter(r => !q || [r.plu, r.deskripsi, r.barcode, r.supplier, r.brand,
      ...r.alternatif.flatMap(a => [a.barcode, a.sku])].join(' ').toLowerCase().includes(q));
  }
  const stPilih = rows => rows.some(r => r.kat === S.sk) ? S.sk : C.KAT_STOK.find(k => rows.some(r => r.kat === k)) || '';
  /* Hanya satu kondisi yang tampil (dipilih di ringkasan); pencarian menampilkan semua yang cocok. */
  function stListHtml() {
    const all = stDasar(); if (!all.length) return '<div class="card"><p class="empty">Tidak ada PLU yang cocok dengan filter.</p></div>';
    const cari = !!S.sq.trim(), pilih = stPilih(all);
    const alt = !cari && S.altOnly && all.some(r => r.alternatif.length);
    const rows = cari ? all : all.filter(r => alt ? r.alternatif.length : r.kat === pilih);
    const shown = rows.slice(0, S.ns);
    const count = all.filter(r => r.alternatif.length).length;
    const shortcut = count && !cari ? '<button type="button" class="po-link" id="stAlt">' +
      (alt ? 'Kembali ke daftar stok' : 'Barcode lain (' + count + ' PLU)') + '</button>' : '';
    return shortcut + '<section class="po-grp"><div class="po-grp-h"><h2>' + (cari ? 'Hasil pencarian' : alt ? 'Barcode lain' : KAT_ST[pilih]) + ' · ' + rows.length + '</h2>' + (cari || alt ? '' : '<span class="po-k">' + KAT_SUB[pilih] + '</span>') + '</div><ul class="po-list">' + shown.map(stRow).join('') + '</ul>' + lagiBtn('stLagi', rows.length - shown.length, 8) + '</section>';
  }
  function itemCard() {
    const m = S.item, busy = S.busy === 'item', n = DATA.itemAktif.length;
    /* Tiga langkah: 1) ketuk Update SKU Aktif -> keterangan daftar sekarang (kapan, berapa PLU); 2) pilih file; 3) konfirmasi ganti. */
    const nY = DATA.itemAktif.filter(x => x[2] === 'Y').length;
    const kini = (DATA.itemPada ? 'Terakhir diupdate ' + tgl(DATA.itemPada, 1) + ((/T(\d{2}):(\d{2})/.exec(DATA.itemPada) || []).length ? ', pukul ' + DATA.itemPada.slice(11, 13) + '.' + DATA.itemPada.slice(14, 16) : '') : 'Waktu update terakhir belum tercatat') + '. ' + nf(n) + ' PLU, ' + nf(nY) + ' status Y.';
    if (!S.itemUp && !m && !S.msg.item) return '<div class="st-up"><span>' + nf(n) + ' SKU IDM tersimpan</span><button type="button" data-act="item-buka"' + (S.busy ? ' disabled' : '') + '>' + svg('up') + 'Update SKU Aktif</button></div>';
    let h = '<div class="st-upp" role="region" aria-label="Update SKU Aktif"><h3>Update SKU Aktif</h3><p class="st-now">' + esc(kini) + '</p>' + msgHtml('item');
    if (m && m.rows && m.rows.length) {
      const y = m.rows.filter(x => x.status === 'Y').length;
      h += (m.sheets.length > 1 ? '<label class="po-f" for="poItemSel"><span>Sheet</span><select id="poItemSel">' + m.sheets.map(x => '<option' + (x === m.sheet ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>' : '') +
        '<dl class="st-cmp"><div><dt>Sekarang</dt><dd>' + nf(n) + ' PLU<small>' + nf(nY) + ' status Y</small></dd></div><div><dt>File baru</dt><dd>' + nf(m.rows.length) + ' PLU<small>' + nf(y) + ' status Y</small></dd></div></dl>' +
        '<p class="st-now">' + esc(m.name) + ', sheet ' + esc(m.sheet) + '. Daftar sekarang diganti seluruhnya.</p>' +
        '<div class="st-upa"><button type="button" class="btn plain" data-act="item-x">Batal</button><button type="button" class="btn" data-act="item-ok"' + (S.busy ? ' disabled' : '') + '>' + (busy ? 'Menyimpan…' : 'Ya, ganti daftar') + '</button></div>';
    } else {
      h += '<div class="st-upa"><button type="button" class="btn plain" data-act="item-x">Batal</button><button type="button" class="btn ic" id="poItemBtn"' + (S.busy ? ' disabled' : '') + '>' + svg('up') + 'Pilih file xlsx</button></div>' +
        '<p class="st-now">File ITEM AKTIF IDM (.xlsx, maks 30 MB), sheet SORONG terpilih otomatis.</p>';
    }
    return h + '</div>';
  }
  function pStok() {
    const pusat = DATA.peran === 'pusat';
    if (!(DATA.itemAktif || []).length) return '<section class="card st-top"><p class="empty">Belum ada daftar item aktif. Kode pusat mengunggah file ITEM AKTIF IDM.</p>' + (pusat ? itemCard() : '') + '</section>';
    const base = stBase(), cnt = k => base.filter(r => r.kat === k).length, nY = STK.filter(r => r.status === 'Y').length, K = C.KAT_STOK;
    const st = [['Y', 'Aktif', nY], ['N', 'Tidak aktif', STK.length - nY], ['semua', 'Semua', STK.length]];
    const nFil = (S.st !== 'Y' ? 1 : 0) + [S.sbu, S.scat, S.sbr].filter(x => x.size).length;
    return '<div class="po-bar"><div class="sbox po-q"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="stQ" type="search" autocomplete="off" placeholder="Cari barang, PLU, barcode" aria-label="Cari PLU" value="' + esc(S.sq) + '"></div>' +
      '<button type="button" class="po-fbtn" data-act="fp" aria-expanded="' + S.fp + '" aria-controls="stFp">Filter' + (nFil ? ' (' + nFil + ')' : '') + '</button><button type="button" class="po-fbtn" data-act="st-x" aria-label="Unduh Excel sesuai filter">Excel</button></div>' +
      '<section class="card po-top" id="stFp"' + (S.fp ? '' : ' hidden') + '><div class="st-seg" role="group" aria-label="Status item IDM">' + st.map(x => '<button type="button" data-st="' + x[0] + '" aria-pressed="' + (S.st === x[0]) + '">' + x[1] + ' <small>' + x[2] + '</small></button>').join('') + '</div>' + slicerHtml() + '</section>' +
      ringkasKartu(cnt('kosong') + cnt('kritis'), 'dari ' + base.length + ' PLU perlu dijaga', (DATA.intransit ? 'Stok DT + intransit dihitung' : 'Stok DT') + ' habis atau cukup di bawah 3 minggu. Jual rata-rata ' + rentang(DATA.jualPeriode) + ', semua toko.',
        K.map(k => ({ k, l: KAT_ST[k], n: cnt(k) })), stPilih(base), 'data-sk', ingat()) +
      (DATA.keluargaError || !DATA.keluargaSku ? '<p class="po-msg">Data parent SKU dan basepack belum tersedia. Cek barcode lain secara manual.</p>' : '') +
      '<div id="stList">' + stListHtml() + '</div>' +
      fold('omzet', 'Omzet per BU', omzetSub(), ringkasHtml(), false, 'po-flat') +
      fold('it-stok', 'Intransit', itSub(), itHtml(), !!(S.it || S.msg.it), 'po-flat') +
      (pusat ? '<section class="card st-top">' + itemCard() + '</section>' : '');
  }
  function omzetSub() {
    const om = DATA.idmOmzet; if (!om) return 'Omzet IDM belum tersedia';
    const t = C.stokRingkas(stBase(), om.rows, DATA, o => hierOk({ bu: o[0], cat: o[1], brand: o[2] })).tree.filter(x => x.kontribusi > 0).slice(0, 2);
    return t.length ? t.map(x => tc(x.nama) + ' ' + Math.round(x.kontribusi * 100) + '%').join(', ') : 'Lihat kontribusi per BU';
  }
  /** Excel mengikuti filter status, BU, kategori, brand, dan pencarian; semua kondisi ikut (kolom Kondisi untuk menyaring di Excel), tidak hanya chip yang dipilih. */
  function eksporStok() {
    const rows = stDasar().filter(r => !S.altOnly || r.alternatif.length);
    if (!rows.length) { toast('Tidak ada PLU pada filter ini'); return; }
    unduh('Stock-SKU-Aktif-IDM', [['Stock SKU aktif', [['PLU', 'Deskripsi', 'Status', 'Supplier', 'FRAC', 'Barcode', 'SKU DT', 'Isi', 'Stok pcs', 'Stok ctn', 'BU', 'Kategori', 'Brand', 'Jual pcs/minggu', 'Jual ctn/minggu', 'Intransit ctn', 'Cukup (minggu)', 'Cukup stok saja (minggu)', 'Kondisi', 'Catatan', 'Barcode lain (belum dihitung)']]
      .concat(rows.map(r => [r.plu, r.deskripsi, r.status, r.supplier, r.frac, r.barcode, r.skus.join(', '), r.isi || '', r.stokPcs, r.stokCtn, r.bu, r.cat, r.brand, r.jualMgg, r.jualCtnMgg, r.itCtn || 0, r.wc, r.wcStok, KAT_ST[r.kat], r.alasan, catatanAlternatif(r).join(' | ')])).concat([[], ['Jual per minggu: rata-rata ' + rentang(DATA.jualPeriode)]]), [10, 40, 7, 30, 9, 15, 14, 6, 9, 9, 18, 18, 14, 11, 11, 11, 10, 12, 14, 26, 65]]]);
  }
  async function onItem(file) {
    S.msg.item = null; S.item = null;
    try {
      const wb = await workbook(file), aoa = {};
      wb.SheetNames.forEach(n => { aoa[n] = aoaOf(wb.Sheets[n]); });
      S.item = { name: file.name, aoa, sheets: wb.SheetNames.slice() };
      itemParse(wb.SheetNames.find(n => n.trim().toUpperCase() === 'SORONG') || wb.SheetNames[0]);
    } catch (e) { S.item = null; S.msg.item = { bad: true, text: e.message }; }
    render();
  }
  function itemParse(sheet) {
    const m = S.item; if (!m) return;
    m.sheet = sheet; S.msg.item = null;
    try {
      const r = P.parseItemAktif(m.aoa[sheet]);
      m.rows = r.rows;
      if (!r.rows.length) throw new Error('Tidak ada baris PLU 8 digit di sheet "' + sheet + '".');
      const y = r.rows.filter(x => x.status === 'Y').length;
      m.info = r.rows.length + ' PLU dari sheet "' + sheet + '" (' + y + ' status Y, ' + (r.rows.length - y) + ' lainnya).' + (r.dilewati ? ' ' + r.dilewati + ' baris bukan PLU dilewati.' : '');
    } catch (e) { m.rows = []; S.msg.item = { bad: true, text: e.message }; }
  }

  /* ---------- tab Belum dipetakan ---------- */
  // Mapping langsung dari web: Petakan = simpan PLU ke barcode (+ kode SKU, nama) di PLU_MAP; Non ULI = tandai bukan barang Unilever,
  // ke depan otomatis dikeluarkan dari hitungan dan tidak muncul lagi di sini.
  const nonUliRows = () => (DATA.pluMap || []).filter(r => r[2] === 'non_uli');
  const barisMap = rs => rs.slice().sort((a, b) => String(b[6] || '').localeCompare(String(a[6] || '')) || String(a[0]).localeCompare(String(b[0])));
  const rk = r => r[0] + '|' + r[1];
  const mfHtml = (plu, x, lama, busy, dis) => '<form class="po-mf" data-plu="' + esc(plu) + '"' + (lama ? ' data-lama="' + esc(lama) + '"' : '') + '><label>Kode SKU<input id="pmSku" autocomplete="off" maxlength="60" placeholder="mis. 67712345" value="' + esc(x.sku || '') + '"></label>' +
    '<label>Barcode<input id="pmBc" inputmode="numeric" autocomplete="off" maxlength="40" value="' + esc(x.bc || '') + '" required></label>' +
    '<label class="w">Nama barang<input id="pmNm" autocomplete="off" maxlength="200" value="' + esc(x.nama || '') + '"></label>' +
    '<div class="po-act"><button type="button" class="btn plain" data-act="tutup">Batal</button><button type="submit" class="btn"' + dis + '>' + (busy ? 'Menyimpan…' : 'Simpan mapping') + '</button></div></form>';
  function miniItem(r) {
    const k = esc(r[0]), m = S.msg['m:' + r[0]], nu = r[2] === 'non_uli', key = esc(rk(r)), busy = S.busy === 'm:' + r[0], dis = S.busy ? ' disabled' : '';
    let act;
    if (nu) act = '<button type="button" class="btn plain sm" data-act="nonuli-batal" data-no="' + k + '" aria-label="Batalkan non ULI PLU ' + k + '"' + dis + '>' + (busy ? 'Menyimpan…' : 'Batalkan') + '</button>';
    else if (S.conf === 'e2:' + rk(r)) act = mfHtml(r[0], { sku: r[4], bc: r[1], nama: r[3] }, r[1], busy, dis);
    else if (S.conf === 'h:' + rk(r)) act = '<div class="confirm"><span>Hapus mapping PLU ' + k + ' ke barcode ' + esc(r[1]) + '?</span><button type="button" class="btn plain" data-act="tutup">Batal</button><button type="button" class="btn" data-act="map-hapus" data-no="' + key + '"' + dis + '>' + (busy ? 'Menghapus…' : 'Ya, hapus') + '</button></div>';
    else act = '<div class="po-mini-a"><button type="button" class="btn plain sm" data-act="map-edit" data-no="' + key + '" aria-label="Edit mapping PLU ' + k + '"' + dis + '>Edit</button><button type="button" class="btn plain sm" data-act="map-tanya" data-no="' + key + '" aria-label="Hapus mapping PLU ' + k + '"' + dis + '>Hapus</button></div>';
    const info = 'PLU ' + k + (nu ? '' : ' · barcode ' + esc(r[1]) + (r[4] ? ' · SKU ' + esc(r[4]) : '')) + (r[6] ? ' · ' + esc(String(r[6]).slice(0, 10)) : '') + (r[5] ? ' · ' + esc(String(r[5]).replace(/:$/, '').replace(/^dt:/, 'DT ')) : '');
    return '<li><div><b>' + esc(r[3] || '–') + '</b><span class="po-k">' + info + '</span></div>' + act +
      (m && m.bad ? '<p class="po-msg bad" role="alert">' + esc(m.text) + '</p>' : '') + '</li>';
  }
  function eksporMapping() {
    unduh('PLU-mapping', [['PLU mapping', [['PLU', 'BARCODE', 'MATERIAL', 'DESCRIPTION', 'Jenis', 'Manual dari app', 'Ditandai oleh', 'Tanggal']].concat(
      barisMap(DATA.pluMap || []).map(r => [r[0], r[1], r[4] || '', r[3] || '', r[2] === 'non_uli' ? 'Non ULI' : 'ULI', r[5] ? 'YA' : '', r[5] || '', String(r[6] || '').slice(0, 10)])), [12, 16, 14, 48, 9, 16, 18, 12]]]);
  }
  function umItem(x) {
    const k = esc(x.plu), busy = S.busy === 'm:' + x.plu, dis = S.busy ? ' disabled' : '', m = S.msg['m:' + x.plu];
    const ck = '<input type="checkbox" class="um-ck" value="' + k + '" aria-label="Pilih PLU ' + k + '"' + (S.um.has(x.plu) ? ' checked' : '') + '>';
    const info = '<div class="um-i">' + ck + '<div><b>' + esc(x.nama || '–') + '</b><span class="po-k">PLU ' + k + (x.bc ? ' · barcode PO ' + esc(x.bc) : '') + '</span><span class="po-k">' +
      esc((x.po.length ? 'PO ' + x.po.join(', ') : '') + (x.po.length && x.bk ? ' · ' : '') + (x.bk ? 'Barkos' : '')) + '</span></div></div>';
    const msg = m ? '<p class="po-msg' + (m.bad ? ' bad' : '') + '" role="' + (m.bad ? 'alert' : 'status') + '">' + esc(m.text) + '</p>' : '';
    let act;
    if (S.conf === 'm:' + x.plu) {
      act = mfHtml(x.plu, { bc: x.bc, nama: x.nama }, '', busy, dis);
    } else {
      act = '<div class="po-act"><button type="button" class="btn plain sm" data-act="petakan" data-no="' + k + '"' + dis + '>Petakan ke barang Unilever</button></div>';
    }
    return '<li>' + info + act + msg + '</li>';
  }
  /* Centang PLU lalu tandai Non ULI sekaligus (semua atau sebagian). */
  function umBarHtml(xs) {
    [...S.um].forEach(p => { if (!xs.some(x => x.plu === p)) S.um.delete(p); });
    const n = S.um.size, busy = S.busy === 'um', dis = S.busy ? ' disabled' : '', m = S.msg.um;
    const msg = m ? '<p class="po-msg' + (m.bad ? ' bad' : '') + '" role="' + (m.bad ? 'alert' : 'status') + '">' + esc(m.text) + '</p>' : '';
    if (S.conf === 'um') return '<div class="confirm"><span>Tandai ' + n + ' PLU bukan barang Unilever? Barang ini dikeluarkan dari hitungan dan tidak ditanyakan lagi saat PO berikutnya.</span><button type="button" class="btn plain" data-act="tutup">Batal</button><button type="button" class="btn" data-act="um-ok"' + dis + '>' + (busy ? 'Menyimpan…' : 'Ya, tandai ' + n + ' Non ULI') + '</button></div>' + msg;
    return '<div class="um-bar"><label class="um-all"><input type="checkbox" id="umAll"' + (n && n === xs.length ? ' checked' : '') + '><span>Centang semua (' + xs.length + ')</span></label>' +
      '<button type="button" class="btn" data-act="um-non" id="umNon"' + (n ? '' : ' disabled') + dis + '>Tandai Non ULI' + (n ? ' (' + n + ')' : '') + '</button></div>' + msg;
  }
  function pMap() {
    const xs = unmapped(), nu = barisMap(nonUliRows()), semua = DATA.pluMap || [];
    const manual = barisMap(semua.filter(r => r[2] !== 'non_uli' && r[5])), nuManual = nu.filter(r => r[5]).length;
    return '<section class="card">' + head('PLU belum dipetakan', xs.length + ' PLU') + '<p class="hint">Dari PO aktif dan report Barkos. Petakan barang Unilever ke barcode (kode SKU dan nama boleh dilengkapi), atau tandai Non ULI kalau bukan barang Unilever. Tersimpan ke PLU mapping dan langsung dipakai.</p>' +
      (xs.length ? umBarHtml(xs) + '<ul class="po-ul po-um">' + xs.map(umItem).join('') + '</ul>' : '<p class="empty">Semua PLU di PO aktif dan Barkos sudah dipetakan.</p>') + '</section>' +
      '<section class="card">' + head('Dipetakan manual', manual.length + ' PLU ke barang Unilever · ' + nuManual + ' non ULI', semua.length ? '<button type="button" class="btn sm ic" data-act="x-mapping">' + svg('down') + 'Ekspor Excel</button>' : '') +
      '<p class="hint">Ekspor Excel berisi semua PLU yang sudah dipetakan: ' + new Set(semua.map(r => r[0])).size + ' PLU, dari file master dan dari halaman ini.</p>' +
      (manual.length ? '<ul class="po-ul po-mini">' + manual.map(miniItem).join('') + '</ul>' : '<p class="empty">Belum ada PLU yang dipetakan manual ke barang Unilever.</p>') + '</section>' +
      (nu.length ? '<section class="card">' + head('Ditandai non ULI', nu.length + ' PLU') + '<p class="hint">Tidak ikut hitungan stok, harga, dan loss. Batalkan kalau ternyata barang Unilever.</p><ul class="po-ul po-mini">' + nu.map(miniItem).join('') + '</ul></section>' : '');
  }
  async function petakan(plu, body, okText) {
    S.busy = 'm:' + plu; S.msg['m:' + plu] = null; render();
    try { await post('petakanPlu', Object.assign({ plu }, body)); S.conf = ''; toast(okText); await reload(); }
    catch (e) { S.msg['m:' + plu] = { bad: true, text: 'Gagal menyimpan: ' + e.message }; }
    finally { S.busy = ''; render(); }
  }

  /* ---------- tab Master (pusat) ---------- */
  function masterCard(k, t, hint, count) {
    const m = S[k], busy = S.busy === k;
    let res = msgHtml(k);
    if (m) {
      res += '<div class="confirm"><span>' + esc(m.info) + ' Data lama (' + nf(count) + ' baris) diganti seluruhnya.</span><button type="button" class="btn plain" data-act="' + k + '-x">Batal</button><button type="button" class="btn danger" data-act="' + k + '-ok"' + (S.busy ? ' disabled' : '') + '>' + (busy ? 'Menyimpan…' : 'Ganti dan simpan') + '</button></div>';
    }
    return '<section class="card">' + head(t, nf(count) + ' baris tersimpan') + '<p class="hint">' + hint + '</p><div class="po-up"><button type="button" class="btn ic" id="' + ({ map: 'poMapBtn', hrg: 'poHrgBtn', item: 'poItemBtn' })[k] + '"' + (S.busy ? ' disabled' : '') + '>' + svg('up') + 'Pilih file xlsx</button></div>' + res + '</section>';
  }
  function pMaster() {
    return masterCard('map', 'PLU mapping', 'File PLU_MAPPING.xlsx, sheet pertama, kolom PLU, BARCODE, MATERIAL, DESCRIPTION. Satu PLU boleh punya beberapa barcode. Maks 30 MB.', DATA.pluMap.length) +
      '<section class="card">' + head('Harga DT', nf(DATA.harga.length) + ' baris') + '<p class="hint">Harga diambil dari Daftar harga Unilever di tool upload (satu daftar untuk seluruh JJ), Harga Toko Tanpa PPN per Fib. Harga yang dipakai mengikuti tanggal PO: baris dengan tanggal mulai terbaru yang sudah berlaku pada tanggal PO.</p></section>';
  }

  /* ---------- render ---------- */
  const TABS = () => HAL === 'stok' ? [['stok', 'Stock SKU aktif']] : HAL === 'barkos' ? [['barkos', 'Barkos']] :
    [['po', 'Daftar PO'], ['mati', 'PO Mati (' + SUM.expiredBelum + ')'], ['harga', 'Beda harga (' + BEDA.length + ')'], ['belum', 'Belum dipetakan (' + unmapped().length + ')']].concat(DATA.peran === 'pusat' ? [['master', 'Master']] : []);
  function render() {
    if (!DATA) return;
    const hdr = document.querySelector('header.top'); if (hdr && hdr.offsetHeight) document.documentElement.style.setProperty('--hdr', hdr.offsetHeight + 'px');
    const dts = DATA.peran === 'pusat' ? DATA.dts : [];
    $('poDtSec').hidden = dts.length < 2;
    $('poDt').innerHTML = dts.map(d => '<button type="button" data-dt="' + esc(d.kode) + '" aria-pressed="' + (d.kode === DATA.dt.kode) + '">' + esc(d.nama) + '</button>').join('');
    const hh = HAL === 'po' ? headHtml() : ''; $('poHead').hidden = !hh; $('poHead').innerHTML = hh; upBtn(HAL === 'po' || !!(HAL === 'barkos' ? DATA : (DATA.itemAktif || []).length));
    const tabs = TABS(); if (!tabs.some(t => t[0] === S.tab)) S.tab = tabs[0][0];
    const tb = $('poTabs'); tb.hidden = tabs.length < 2;
    tb.innerHTML = tabs.map(t => '<button type="button" role="tab" id="po-t-' + t[0] + '" data-tab="' + t[0] + '" aria-controls="poPanel" aria-selected="' + (t[0] === S.tab) + '" tabindex="' + (t[0] === S.tab ? 0 : -1) + '">' + t[1] + '</button>').join('');
    $('poPanel').setAttribute('aria-labelledby', 'po-t-' + S.tab);
    if (HAL === 'barkos' || S.tab === 'barkos') bkSaring(); else BK = BKFULL;
    recalcRekap();
    $('poPanel').innerHTML = S.tab === 'stok' ? pStok() : S.tab === 'barkos' ? pBarkos() : S.tab === 'mati' ? pMati() : S.tab === 'harga' ? pHarga() : S.tab === 'belum' ? pMap() : S.tab === 'master' ? pMaster() : pPo();
  }
  function renderList() { const l = $('poList'); if (l) l.innerHTML = listHtml(); }
  function closed(html) {   // forbidden atau API lama: halaman tetap terbuka (menu bisa dipakai), isi hanya pesan
    DATA = null; $('poDtSec').hidden = true; $('poTabs').hidden = true; $('poHead').hidden = true; upBtn(false);
    $('poPanel').innerHTML = '<section class="card">' + head('PO IDM', '') + html + '</section>';
  }
  function enter(d, code) {
    DATA = d; CODE = code;
    try { localStorage.setItem(LS_CODE, code); } catch (e) { /* mode privat */ }
    compute(); pickLoad();
    [...S.tg].forEach(d => { if (!VIEW.po.some(p => poDay(p) === d)) S.tg.delete(d); });
    window.MHFresh.set({ info: freshInfo(d) });
    $('csUpdated').textContent = d.stokTanggal ? 'Stok per ' + tgl(d.stokTanggal, 1) : 'Stok belum ada';
    $('csSub').textContent = d.dt.nama || d.dt.kode;
    window.MHBoot.done(); $('loginScreen').hidden = true; $('appScreen').hidden = false;
    render();
    // Dari halaman Barkos (#po=NO): buka kartu PO itu dan lepas filter yang bisa menyembunyikannya
    if (HAL === 'po' && location.hash === '#tab=belum') { S.tab = 'belum'; render(); history.replaceState(null, '', location.pathname + location.search); }
    const tuju = HAL === 'po' && /^#po=(.+)$/.exec(location.hash);
    if (tuju) { const no = decodeURIComponent(tuju[1]); if (VIEW.po.some(p => p.no_po === no)) { S.tg.clear(); S.bl.clear(); S.jn.clear(); if (S.pick.size) S.pick.add(no); ACT.buka(no); history.replaceState(null, '', location.pathname + location.search); } }
  }
  function show() { window.MHBoot.done(); $('loginScreen').hidden = true; $('appScreen').hidden = false; }
  async function login(code, silent, noCache) {
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    const c = silent && !noCache ? readCache(code) : null;
    if (c) { try { enter(c.data, code); banner(savedNote()); window.MHFresh.set({ fetch: 'wait', text: 'Memperbarui…' }); } catch (e) { DATA = null; } }
    try {
      const d = U.needObj(await fetchView(code, S.dt));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error === 'forbidden' && S.dt) { S.dt = ''; return login(code, silent, noCache); }
      if (d.error === 'forbidden') {
        try { localStorage.setItem(LS_CODE, code); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ }
        CODE = code; show(); closed('<p class="empty"><span class="t">' + esc(d.message || 'Halaman ini belum tersedia untuk DT Anda.') + '</span><br>Hubungi Deputy Account Manager bila DT Anda perlu memakai halaman ini.</p>');
        window.MHFresh.set({ fetch: 'ok', info: null }); banner(''); return true;
      }
      if (d.error) { if (DATA) { window.MHFresh.set({ fetch: 'off' }); banner('Gagal memperbarui (' + (d.message || d.error) + '). ' + savedNote()); } else problem('Server Apps Script bermasalah: ' + (d.message || d.error), silent, false); return false; }
      if (d.mode !== 'poidm') { if (silent) { show(); closed('<p class="empty">API belum diperbarui. Deploy ulang Apps Script.</p>'); } else problem('API belum diperbarui. Deploy ulang Apps Script.', silent, false); return false; }
      writeCache(code, d); enter(d, code); banner(''); window.MHFresh.set({ fetch: 'ok', at: Date.now() });
      return true;
    } catch (err) {
      if (DATA) { window.MHFresh.set({ fetch: 'off' }); banner('Gagal memperbarui. ' + savedNote() + ' Ketuk muat ulang untuk coba lagi.'); return false; }
      problem(err.bad ? err.message : 'Tidak bisa terhubung ke Apps Script (' + err.message + ').', silent, false);
      return false;
    }
  }
  const reload = () => login(CODE, true, true);

  /* ---------- unggah zip ---------- */
  /** Nama zip tanpa ekstensi dan tanpa awalan hash ("a1b2c3d4-F00001ABC.zip" -> "F00001ABC"). */
  const kodeZipOf = n => String(n || '').replace(/^.*[\\/]/, '').replace(/\.(zip|pdf)$/i, '').split('-').pop();
  /* PDF PO (mis. PO revisi harga) dibaca di perangkat dengan pdf.js, dimuat hanya saat ada PDF. Build legacy supaya jalan di HP lama. */
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';
  let pdfLib = null;
  async function pdfText(bytes) {
    if (!pdfLib) pdfLib = import(PDFJS + 'pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return m; }).catch(e => { pdfLib = null; throw new Error('Pembaca PDF belum termuat. Periksa koneksi'); });
    const lib = await pdfLib, task = lib.getDocument({ data: bytes, isEvalSupported: false });
    try {
      const doc = await task.promise, pages = [];
      for (let n = 1; n <= doc.numPages; n++) pages.push((await (await doc.getPage(n)).getTextContent()).items);
      return P.teksPdf(pages);
    } finally { await task.destroy(); }
  }
  /** Baca beberapa zip atau PDF (File/Blob dengan .name) -> { po, warnings, kodes }. TXT didekode ISO-8859-1. Dipakai juga oleh uji lokal. */
  async function readZips(files) {
    const dec = new TextDecoder('iso-8859-1'), po = [], warnings = [], kodes = [], seen = Object.create(null);
    for (const f of files) {
      const kode = kodeZipOf(f.name), entries = [];
      const tambah = async (name, bytes) => {
        if (!/\.pdf$/i.test(name)) { entries.push({ name, text: dec.decode(bytes) }); return; }
        const pdf = await pdfText(bytes).catch(e => { if (/belum termuat/.test(e.message)) throw e; warnings.push(kode + ': ' + name.split(/[\\/]/).pop() + ' tidak terbaca sebagai PDF.'); return null; });
        if (pdf != null) entries.push({ name, text: pdf });
      };
      if (/\.pdf$/i.test(f.name)) await tambah(f.name, new Uint8Array(await f.arrayBuffer()));
      else {
        let zip;
        try { zip = await window.JSZip.loadAsync(f); } catch (e) { warnings.push(f.name + ' tidak terbaca sebagai zip.'); continue; }
        for (const e of Object.values(zip.files)) { if (!e.dir && !/(^|\/)(__MACOSX\/|\._)/.test(e.name)) await tambah(e.name, await e.async('uint8array')); }
      }
      const r = P.mergeZip(entries, kode);
      kodes.push(kode);
      r.warnings.forEach(w => warnings.push(kode + ': ' + w));
      r.po.forEach(p => { if (seen[p.no_po]) { warnings.push('PO ' + p.no_po + ' ada di dua file; dipakai yang pertama.'); return; } seen[p.no_po] = 1; po.push(p); });
    }
    return { po, warnings, kodes };
  }
  function chunks(po) {   // batas server: 300 PO dan 6000 baris per kiriman
    const out = []; let cur = [], n = 0;
    po.forEach(p => { if (cur.length && (cur.length >= 300 || n + p.lines.length > 6000)) { out.push(cur); cur = []; n = 0; } cur.push(p); n += p.lines.length; });
    if (cur.length) out.push(cur);
    return out;
  }
  async function onZip(files) {
    if (!files.length || !DATA) return;
    if (!window.JSZip) { S.up = { err: 'Pembaca zip belum termuat. Periksa koneksi, lalu muat ulang halaman.' }; render(); return; }
    S.busy = 'zip'; S.up = null; render();
    try {
      const r = await readZips(files), map = C.buildMap(DATA), um = new Map();
      r.po.forEach(p => p.lines.forEach(l => { if (C.resolveLine(l, map).sumber === 'none' && !um.has(l.plu)) um.set(l.plu, { plu: l.plu, nama: l.nama }); }));
      const up = { n: r.po.length, lines: r.po.reduce((s, p) => s + p.lines.length, 0), zips: files.length, warnings: r.warnings, unmapped: [...um.values()], baru: 0, sudah: 0, ditolak: [] };
      if (!r.po.length) { up.err = 'Tidak ada PO yang terbaca dari ' + files.length + ' file. Pastikan zip atau PDF PO dari web PO IDM.'; S.up = up; return; }
      S.up = Object.assign(up, { po: r.po, kodes: r.kodes });
    } catch (e) { S.up = { warnings: [], unmapped: [], err: 'File tidak bisa dibaca: ' + e.message }; }
    finally { S.busy = ''; render(); const n = $('poUpPrev'); if (n) { n.scrollIntoView({ block: 'center' }); n.focus({ preventScroll: true }); } }
  }
  async function simpanZip() {
    const u = S.up; if (!u || !u.po || S.busy) return;
    S.busy = 'zip'; u.err = ''; u.baru = 0; u.sudah = 0; u.ditolak = []; render();
    try {
      for (const ch of chunks(u.po)) {
        const res = await post('simpanPoIdm', { kodeZip: u.kodes.join(','), po: ch });
        u.baru += res.baru || 0; u.sudah += res.sudahAda || 0; u.ditolak = u.ditolak.concat(res.ditolak || []);
      }
      u.po = null; toast(u.baru + ' PO baru disimpan');
      await reload();
    } catch (e) { u.err = u.po ? 'Gagal menyimpan PO: ' + e.message + '. Tekan Simpan lagi; PO yang sudah masuk akan dilewati.' : 'PO tersimpan, tetapi daftar belum diperbarui: ' + e.message + '. Tekan muat ulang.'; }
    finally { S.busy = ''; render(); }
  }

  /* Cek berkas sebelum dibaca: ekstensi dari nama dan batas ukuran, supaya pengguna tidak menunggu lalu ditolak. Hasil: pesan galat atau ''. */
  const BATAS_MB = { zip: 20, xlsx: 30 };
  function cekBerkas(f, jenis) {
    const ext = ((/\.([a-z0-9]+)$/i.exec(f.name || '') || [])[1] || '').toLowerCase();
    if (jenis === 'zip' ? !/^(zip|pdf)$/.test(ext) : !/^xlsx?$/.test(ext)) return f.name + ' bukan file ' + (jenis === 'zip' ? '.zip atau .pdf' : '.xlsx') + '. Pilih file yang benar.';
    if (f.size > BATAS_MB[jenis] * 1048576) return f.name + ' ' + (f.size / 1048576).toFixed(1).replace('.', ',') + ' MB, lebih dari batas ' + BATAS_MB[jenis] + ' MB.';
    return '';
  }

  /* ---------- xlsx: Barkos dan master ---------- */
  async function workbook(file) {
    if (!window.XLSX) throw new Error('Pembaca Excel belum termuat. Periksa koneksi, lalu muat ulang halaman.');
    return window.XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  }
  const aoaOf = ws => window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  function bkParse(pilih) {
    const b = S.bk, res = P.parseBarkos(b.sheets, pilih), ok = res.rows.filter(r => /^\d{8}$/.test(r.plu));
    if (b.ver) res.sumber = b.ver;
    /* Report IDM kadang tanpa kolom barcode: diisi dari PLU mapping. */
    ok.forEach(r => { if (!r.barcode) r.barcode = String(((DATA.pluMap || []).find(m => String(m[0]) === r.plu && m[1]) || [])[1] || ''); });
    b.drop = res.rows.length - ok.length; res.rows = ok; b.res = res;
  }
  async function onBarkos(file) {
    S.msg.bk = null; S.bk = null;
    try {
      const wb = await workbook(file), sheets = {};
      wb.SheetNames.filter(n => /^(Feedback Barkos W\d+|BARKOS \d)/i.test(n.trim())).forEach(n => { sheets[n] = aoaOf(wb.Sheets[n]); });
      S.bk = { name: file.name, sheets }; bkParse();
    } catch (e) { S.bk = null; S.msg.bk = { bad: true, text: e.message }; }
    render();
  }
  async function onMaster(k, file) {
    S.msg[k] = null; S[k] = null;
    try {
      const wb = await workbook(file);
      if (k === 'map') {
        const r = P.parsePluMap(aoaOf(wb.Sheets[wb.SheetNames[0]])), rows = r.rows.filter(x => x[1]);
        if (!rows.length) throw new Error('Tidak ada baris PLU dengan barcode di file ini.');
        S.map = { rows, info: rows.length + ' baris PLU dari ' + file.name + '.' + (r.dilewati ? ' ' + r.dilewati + ' baris PLU bukan angka dilewati.' : '') + (r.rows.length - rows.length ? ' ' + (r.rows.length - rows.length) + ' baris tanpa barcode dilewati.' : '') };
      } else {
        const ws = wb.Sheets['Price List']; if (!ws) throw new Error('Sheet "Price List" tidak ada di ' + file.name + '.');
        const r = P.parsePricelist(aoaOf(ws)), okRow = x => x[0] && x[1] && x[2] != null && x[2] >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(x[3]) && x[4] != null && x[4] >= 0;
        const rows = r.rows.filter(okRow), tanggal = r.tanggal || DATA.today;
        if (!rows.length) throw new Error('Tidak ada baris area Papua Maluku yang lengkap di file ini.');
        S.hrg = { rows, tanggal, info: rows.length + ' baris harga Papua Maluku, pricelist ' + tgl(tanggal, 1) + (r.tanggal ? '' : ' (tanggal tidak ada di file, dipakai hari ini)') + '.' + (r.rows.length - rows.length ? ' ' + (r.rows.length - rows.length) + ' baris tidak lengkap dilewati.' : '') };
      }
    } catch (e) { S.msg[k] = { bad: true, text: e.message }; }
    render();
  }
  async function save(k, fn, okText) {
    S.busy = k; render();
    try { await fn(); S[k] = null; S.msg[k] = { text: okText }; toast(okText); await reload(); }
    catch (e) { S.msg[k] = { bad: true, text: 'Gagal menyimpan: ' + e.message }; }
    finally { S.busy = ''; render(); }
  }

  /* ---------- konfirmasi kirim ---------- */
  const poOf = no => VIEW && VIEW.po.find(p => p.no_po === no);
  async function kirim(no, body, okText) {
    S.busy = no; S.msg['po:' + no] = null; render();
    try { await post('konfirmasiKirimPo', Object.assign({ no_po: no }, body)); S.conf = ''; toast(okText); await reload(); }
    catch (e) { S.msg['po:' + no] = { bad: true, text: 'Gagal menyimpan: ' + e.message }; }
    finally { S.busy = ''; render(); }
  }
  let dlgNo = '', dlgFrom = null;
  function openDlg(p, from, dariStok) {
    const q = new Map(); p.lines.forEach(l => { const x = q.get(l.plu) || { plu: l.plu, nama: l.nama, qty: 0 }; x.qty += +l.qty_ctn || 0; q.set(l.plu, x); });
    // Edit konfirmasi sebagian: isian awal = qty yang tercatat sebelumnya
    const kl = p.kirim && (p.kirim.mode === 'sebagian' || p.kirim.mode === 'kosong') ? p.kirim.lines || {} : null;
    const st = dariStok ? stokPlu(p) : null;
    q.forEach(x => { x.val = st ? Math.min(x.qty, st[x.plu] || 0) : kl && kl[x.plu] != null ? Math.min(x.qty, +kl[x.plu]) : x.qty; });
    dlgNo = p.no_po; dlgFrom = from;
    $('poDlgT').textContent = (p.status === 'terkirim' || p.status === 'mati_kosong' ? 'Edit kirim sebagian PO ' : 'Kirim sebagian PO ') + p.no_po;
    $('poDlgE').textContent = '';
    $('poDlgL').innerHTML = [...q.values()].map((x, i) => '<label class="po-dq" for="poq' + i + '"><span><b>' + esc(x.nama) + '</b><small>PLU ' + esc(x.plu) + ' · PO ' + nf(x.qty) + ' karton' + (BKP[p.no_po] && BKP[p.no_po][x.plu] ? ' · <em class="neg">barkos, stok ready</em>' : '') + '</small></span>' +
      '<input type="number" id="poq' + i + '" inputmode="numeric" min="0" max="' + x.qty + '" step="1" value="' + x.val + '" data-plu="' + esc(x.plu) + '" data-max="' + x.qty + '"></label>').join('');
    const d = $('poDlg'); if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    const f = $('poDlgL').querySelector('input'); if (f) f.focus();
  }
  function closeDlg() { const d = $('poDlg'); if (d.open) d.close(); if (dlgFrom && document.body.contains(dlgFrom)) dlgFrom.focus(); }
  $('poDlgF').addEventListener('submit', e => {
    e.preventDefault();
    const lines = [], bad = [];
    $('poDlgL').querySelectorAll('input').forEach(i => { const v = i.value.trim(), n = Number(v), max = +i.dataset.max; if (v === '' || !Number.isInteger(n) || n < 0 || n > max) { bad.push(i.dataset.plu); i.setAttribute('aria-invalid', 'true'); } else { i.removeAttribute('aria-invalid'); lines.push({ plu: i.dataset.plu, qty: n }); } });
    if (bad.length) { $('poDlgE').textContent = 'Isi bilangan bulat 0 sampai qty PO untuk PLU ' + bad.join(', ') + '.'; return; }
    const no = dlgNo; closeDlg(); kirim(no, { mode: 'sebagian', lines }, 'PO ' + no + ' tercatat terkirim sebagian');
  });
  $('poDlgX').addEventListener('click', closeDlg);
  $('poDlg').addEventListener('click', e => { if (e.target === $('poDlg')) closeDlg(); });
  $('poDlg').addEventListener('cancel', e => { e.preventDefault(); closeDlg(); });

  /* ---------- peristiwa ---------- */
  const kartu = no => [...document.querySelectorAll('.po-card')].find(x => x.dataset.no === no);
  function bukaBaris(no, conf) {
    S.open.clear(); S.open.add(no); S.conf = conf || ''; render();
    const n = kartu(no); if (n) { n.scrollIntoView({ block: 'start' }); n.querySelector('.po-tg').focus({ preventScroll: true }); }
  }
  function tutupBaris(no) {
    S.open.delete(no); S.conf = ''; render();
    const n = kartu(no); if (n) { n.scrollIntoView({ block: 'nearest' }); n.querySelector('.po-tg').focus({ preventScroll: true }); }
  }
  function toggle(card) { const no = card.dataset.no; S.open.has(no) ? tutupBaris(no) : bukaBaris(no); }
  const ACT = {
    'buka-row': no => bukaBaris(no), 'kirim-row': no => bukaBaris(no, 'l:' + no), 'tutup-row': no => tutupBaris(no),
    'isi-stok': (no, b) => { const p = poOf(no); if (p) openDlg(p, b, true); },
    fp: () => { S.fp = !S.fp; render(); const n = document.querySelector('.po-fbtn'); if (n) n.focus(); },
    lengkap: (no) => { S.conf = 'l:' + no; render(); }, batal: (no) => { S.conf = 'b:' + no; render(); }, tutup: () => { S.conf = ''; render(); },
    'lengkap-ok': (no) => kirim(no, { mode: 'lengkap' }, 'PO ' + no + ' tercatat terkirim lengkap'),
    'batal-ok': (no) => kirim(no, { mode: 'batal' }, 'Konfirmasi PO ' + no + ' dibatalkan'),
    kosong: (no) => { S.conf = 'k:' + no; render(); },
    edit: (no) => { S.conf = 'e:' + no; render(); },
    petakan: (plu) => { S.conf = 'm:' + plu; render(); const i = $('pmSku'); if (i) i.focus(); },
    'map-edit': (key) => { S.conf = 'e2:' + key; render(); const i = $('pmSku'); if (i) i.focus(); },
    'map-tanya': (key) => { S.conf = 'h:' + key; render(); },
    'map-hapus': (key) => { const [plu, bc] = key.split('|'); petakan(plu, { jenis: 'hapus', barcode: bc }, 'Mapping PLU ' + plu + ' dihapus'); },
    'um-non': () => { if (S.um.size) { S.conf = 'um'; render(); } },
    'um-ok': async () => {
      const xs = unmapped(), items = xs.filter(x => S.um.has(x.plu)).map(x => ({ plu: x.plu, nama: x.nama || '' }));
      S.busy = 'um'; S.msg.um = null; render();
      try {
        const r = await post('petakanPlu', { jenis: 'non_uli', items });
        S.um.clear(); S.conf = '';
        S.msg.um = r.dilewati && r.dilewati.length ? { text: r.n + ' PLU ditandai Non ULI. Dilewati karena sudah dipetakan ke barang Unilever: ' + r.dilewati.join(', ') + '.' } : null;
        toast(r.n + ' PLU ditandai Non ULI'); await reload();
      } catch (e) { S.msg.um = { bad: true, text: 'Gagal menyimpan: ' + e.message }; }
      finally { S.busy = ''; render(); }
    },
    'nonuli-batal': (plu) => petakan(plu, { jenis: 'batal' }, 'Tanda non ULI PLU ' + plu + ' dibatalkan'),
    'kosong-ok': (no) => kirim(no, { mode: 'kosong' }, 'PO ' + no + ' tercatat tidak terpenuhi'),
    buka: (no) => { S.open.clear(); S.tab = 'po'; const pb = poOf(no); if (pb) S.kat = katPo(pb); S.f = 'semua'; S.q = ''; S.open.add(no); render(); const n = [...document.querySelectorAll('.po-card')].find(x => x.dataset.no === no); if (n) { n.scrollIntoView({ block: 'start' }); n.querySelector('.po-tg').focus(); } },
    'sl-all': (k) => { const s = slSet(k); slItems[k]().forEach(x => s.add(x.v)); slPangkas(k); if (k === 'po') pickSave(); S.more = 60; render(); },
    'sl-none': (k) => { slSet(k).clear(); slPangkas(k); if (k === 'po') pickSave(); S.more = 60; render(); },
    'x-salin': () => salinFu(),
    'jn-set': (no, b) => tandaiJenis(no, b.dataset.j),
    'x-pasangan': () => unduh('PO-IDM-pengganti', [['Pasangan PO', [judulPasangan, ...pasanganPO()], [17,16,18,16,15,30,26]]]),
    'x-harga': () => eksporHarga(), 'x-mapping': () => eksporMapping(), 'x-daftar': () => eksporDaftar(), 'x-rekap': () => eksporRekap(),
    sebagian: (no, b) => { const p = poOf(no); if (p) openDlg(p, b); },
    'bk-ver': (v) => { S.bkv = v; compute(); render(); const b = document.querySelector('[data-act="bk-ver"][data-no="' + v + '"]'); if (b) b.focus(); },
    'zip-x': () => { S.up = null; render(); const n = $('poZipBtn'); if (n) n.focus(); }, 'zip-ok': () => simpanZip(),
    'bk-x': () => { S.bk = null; render(); },
    'bk-ok': () => { const r = S.bk.res; S.bkv = r.sumber; save('bk', () => post('simpanBarkos', { minggu: r.minggu, sumber: r.sumber, rows: r.rows }), 'Barkos ' + VER[r.sumber].replace('Versi ', '') + ' minggu ' + r.minggu + ' disimpan (' + r.rows.length + ' baris)' + (r.kembar && r.kembar.length ? ', ' + r.kembar.length + ' PLU kembar, baris paling bawah dipakai' : '')); },
    'map-x': () => { S.map = null; render(); }, 'hrg-x': () => { S.hrg = null; render(); },
    'map-ok': () => { const m = S.map; save('map', () => post('simpanPluMap', { rows: m.rows }), 'PLU mapping disimpan (' + m.rows.length + ' baris)'); },
    'item-x': () => { S.item = null; S.itemUp = false; S.msg.item = null; render(); const b = document.querySelector('[data-act="item-buka"]'); if (b) b.focus(); },
    'item-buka': () => { S.itemUp = true; render(); const b = $('poItemBtn'); if (b) b.focus(); },
    'item-ok': () => { const m = S.item; save('item', () => post('simpanItemAktif', { rows: m.rows }), 'Daftar SKU aktif diganti (' + m.rows.length + ' PLU)').then(() => { if (!S.item) { S.itemUp = false; S.msg.item = null; render(); } }); },
    'st-x': () => eksporStok(),
    'bk-xl': () => eksporBarkos(),
    'petakan-go': () => { location.replace('po-idm.html' + location.search + '#tab=belum'); },
    'st-reset': () => { S.sbu.clear(); S.scat.clear(); S.sbr.clear(); render(); },
    'bk-salin': () => salin(bkFuTxt()),
    'ganti-salin': () => salin(digantiTxt()),
    'it-x': () => { S.it = null; S.msg.it = null; render(); },
    'it-ok': () => { const m = S.it; save('it', () => post('simpanIntransit', { rows: m.rows }), 'Intransit disimpan (' + m.rows.length + ' baris)'); },
    'em-salin': () => emSalin(), 'em-x': () => emExcel(),
    'po-go': (no) => { location.replace('po-idm.html' + location.search + '#po=' + encodeURIComponent(no)); },
    'hrg-ok': () => { const m = S.hrg; save('hrg', () => post('simpanHargaIdm', { tanggal: m.tanggal, rows: m.rows }), 'Harga DT disimpan (' + m.rows.length + ' baris)'); },
  };
  const PICK = { poZipBtn: 'poZip', poBkBtn: 'poBkF', poMapBtn: 'poMapF', poHrgBtn: 'poHrgF', poItemBtn: 'poItemF', poItBtn: 'poItF' };
  document.addEventListener('click', e => {
    const t = e.target && e.target.closest ? e.target : null; if (!t) return;
    const pk = t.closest('button[id]'); if (pk && PICK[pk.id]) { const i = $(PICK[pk.id]); i.value = ''; i.click(); return; }
    const a = t.closest('[data-act]'); if (a) { if (!a.disabled) ACT[a.dataset.act](a.dataset.no, a); return; }
    const tab = t.closest('#poTabs [data-tab]'); if (tab) { S.tab = tab.dataset.tab; S.conf = ''; render(); $('po-t-' + S.tab).focus(); return; }
    // Buka/tutup tingkat ringkasan dan kelompok daftar: hanya bagian itu yang digambar ulang, posisi layar dan saringan tidak berubah
    const rk = t.closest('[data-rk]'); if (rk) { const k = rk.dataset.rk; S.rk.has(k) ? S.rk.delete(k) : S.rk.add(k); $('rkTree').innerHTML = rkTreeHtml(); const n = [...document.querySelectorAll('[data-rk]')].find(x => x.dataset.rk === k); if (n) n.focus({ preventScroll: true }); return; }
    const ek = t.closest('[data-emk]'); if (ek) { S.emk = ek.dataset.emk; emRender(); const n = document.querySelector('[data-emk="' + S.emk + '"]'); if (n) n.focus({ preventScroll: true }); return; }
    if (t.closest('.bk-pv>summary')) { S.emp = !t.closest('.bk-pv').open; return; }
    const sc = t.closest('[data-st]'); if (sc) { S.st = sc.dataset.st; S.ns = 8; render(); const n = document.querySelector('[data-st="' + S.st + '"]'); if (n) n.focus(); return; }
    const kc = t.closest('[data-sk]'); if (kc) { S.altOnly = false; S.sq = ''; S.sk = kc.dataset.sk; S.ns = 8; render(); const n = document.querySelector('[data-sk="' + kc.dataset.sk + '"]'); if (n) n.focus(); return; }
    const fc = t.closest('#poFilter [data-f]'); if (fc) { S.f = fc.dataset.f; S.more = 60; render(); const n = document.querySelector('#poFilter [data-f="' + S.f + '"]'); if (n) n.focus(); return; }
    const dt = t.closest('#poDt [data-dt]'); if (dt && DATA && dt.dataset.dt !== DATA.dt.kode) { S.dt = dt.dataset.dt; S.open.clear(); S.up = null; window.MHFresh.set({ fetch: 'wait', text: 'Memuat DT…' }); reload(); return; }
    if (t.id === 'poMore') { S.more += 60; renderList(); return; }
    if (t.id === 'poNormal') { S.nk += 5; renderList(); return; }
    if (t.id === 'bkLagi') { S.nb += 8; render(); return; }
    if (t.id === 'stAlt') {
      S.altOnly = !S.altOnly;
      S.ns = 8;
      renderStok();
      return;
    }
    if (t.id === 'stLagi') { S.ns += 8; renderStok(); return; }
    const kp = t.closest('[data-kp]'); if (kp) { S.kat = kp.dataset.kp; S.nk = 5; S.open.clear(); S.conf = ''; renderList(); const n = document.querySelector('[data-kp="' + kp.dataset.kp + '"]'); if (n) n.focus({ preventScroll: true }); return; }
    const kb = t.closest('[data-bk]'); if (kb) { S.bk_k = kb.dataset.bk; S.nb = 8; render(); const n = document.querySelector('[data-bk="' + S.bk_k + '"]'); if (n) n.focus({ preventScroll: true }); return; }
    if (t.closest('.po-sl')) return;
    const fh = t.closest('.po-fh'); if (fh) { const k = fh.dataset.fold, o = fh.getAttribute('aria-expanded') !== 'true'; FOLD[k] = o; try { localStorage.setItem(FOLD_KEY, JSON.stringify(FOLD)); } catch (e) { /* mode privat */ }
      fh.setAttribute('aria-expanded', String(o)); const b = $(fh.getAttribute('aria-controls')); if (b) b.hidden = !o; return; }
    const card = t.closest('.po-card'); if (card && !t.closest('.po-det')) { toggle(card); return; }
    $('syncPop').hidden = true;
  });
  document.addEventListener('toggle', e => { if (e.target.id === 'itSl') S.itOpen = e.target.open; const k = e.target.dataset && e.target.dataset.sl; if (k && e.target.classList.contains('po-sl')) S.sl[k] = e.target.open; }, true);
  document.addEventListener('input', e => {
    if (e.target.id === 'poQ') { S.q = e.target.value; S.more = 60; renderList(); }
    else if (e.target.id === 'stQ') { S.altOnly = false; S.sq = e.target.value; S.ns = 8; S.go = {}; renderStok(); }
    else if (e.target.classList && e.target.classList.contains('po-slq')) {
      const k = e.target.dataset.sl, q = e.target.value.trim().toLowerCase(); S.slq[k] = e.target.value;
      document.querySelectorAll('#sl-' + k + ' .po-sl-list li').forEach(li => { li.hidden = !!q && li.dataset.t.indexOf(q) < 0; });
    }
    else if (e.target.id === 'pmSku') { const bc = (DATA.skuBc || {})[e.target.value.trim()], b = $('pmBc'); if (bc && b && !b.dataset.typed) b.value = bc; }   // SKU dikenal: barcode terisi otomatis
    else if (e.target.id === 'pmBc') e.target.dataset.typed = '1';
  });
  document.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('.po-mf'); if (!f) return;
    e.preventDefault();
    const plu = f.dataset.plu, bc = $('pmBc').value.trim();
    if (!bc) { S.msg['m:' + plu] = { bad: true, text: 'Isi barcode dulu.' }; render(); return; }
    petakan(plu, { jenis: 'uli', barcode: bc, lama: f.dataset.lama || '', sku: $('pmSku').value.trim(), nama: $('pmNm').value.trim() }, 'PLU ' + plu + ' dipetakan ke ' + bc);
  });
  document.addEventListener('change', e => {
    const id = e.target.id;
    const XL = { poBkF: 'bk', poMapF: 'map', poHrgF: 'hrg', poItemF: 'item', poItF: 'it' };
    if (id === 'poZip' || XL[id]) {
      const fs = [...(e.target.files || [])]; if (!fs.length) return;
      const bad = fs.map(f => cekBerkas(f, id === 'poZip' ? 'zip' : 'xlsx')).filter(Boolean);
      if (bad.length) {
        if (id === 'poZip') S.up = { err: bad.join(' '), warnings: [], unmapped: [] };
        else { const k = XL[id]; S[k] = null; S.msg[k] = { bad: true, text: bad[0] }; if (k === 'item') S.itemUp = true; }
        render(); return;
      }
      toast('Membaca ' + (fs.length > 1 ? fs.length + ' file' : fs[0].name) + '…');
    }
    if (id === 'poZip') onZip([...e.target.files]);
    else if (id === 'poBkF' && e.target.files[0]) onBarkos(e.target.files[0]);
    else if (id === 'poMapF' && e.target.files[0]) onMaster('map', e.target.files[0]);
    else if (id === 'poHrgF' && e.target.files[0]) onMaster('hrg', e.target.files[0]);
    else if (id === 'poItemF' && e.target.files[0]) onItem(e.target.files[0]);
    else if (id === 'poItF' && e.target.files[0]) onIntransit(e.target.files[0]);
    else if (e.target.classList && e.target.classList.contains('it-ck')) itTandai(e.target.value, e.target.checked);
    else if (e.target.classList && e.target.classList.contains('bk-ck')) { const v = e.target.value; S.em[v] = e.target.checked; emRender(); const n = document.querySelector('.bk-ck[value="' + v + '"]'); if (n) n.focus({ preventScroll: true }); }
    else if (id === 'poItemSel') { itemParse(e.target.value); render(); const n = $('poItemSel'); if (n) n.focus(); }
    else if (id === 'umAll') { const xs = unmapped(); if (e.target.checked) xs.forEach(x => S.um.add(x.plu)); else S.um.clear(); render(); const n = $('umAll'); if (n) n.focus(); }
    else if (e.target.classList && e.target.classList.contains('um-ck')) {
      e.target.checked ? S.um.add(e.target.value) : S.um.delete(e.target.value);
      const n = S.um.size, b = $('umNon'), all = $('umAll'), tot = unmapped().length;
      if (b) { b.disabled = !n || !!S.busy; b.textContent = 'Tandai Non ULI' + (n ? ' (' + n + ')' : ''); }
      if (all) all.checked = n > 0 && n === tot;
    }
    else if (e.target.classList && e.target.classList.contains('po-slc')) {
      const k = e.target.dataset.sl, s = slSet(k); e.target.checked ? s.add(e.target.value) : s.delete(e.target.value); slChanged(k);
    }
    else if (id === 'poHideNu') { S.hideNu = e.target.checked; try { localStorage.setItem(NU_KEY, S.hideNu ? '1' : '0'); } catch (er) { /* mode privat */ } S.more = 60; render(); const n = $('poHideNu'); if (n) n.focus(); }
    else if (id === 'poBkVer') { S.bk.ver = S.bk.res.sumber = e.target.value; }
    else if (id === 'poBkSel') { try { bkParse(e.target.value); S.msg.bk = null; } catch (err) { S.msg.bk = { bad: true, text: err.message }; } render(); const n = $('poBkSel'); if (n) n.focus(); }
  });
  $('poTabs').addEventListener('keydown', e => {   // panah kiri/kanan antar tab (pola tablist)
    const ts = TABS().map(t => t[0]), i = ts.indexOf(S.tab); let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % ts.length; else if (e.key === 'ArrowLeft') n = (i + ts.length - 1) % ts.length; else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = ts.length - 1;
    if (n >= 0) { e.preventDefault(); S.tab = ts[n]; render(); $('po-t-' + S.tab).focus(); }
  });

  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;   // satu permintaan segarkan sekaligus
  $('refreshBtn').addEventListener('click', () => {
    if (refreshing || !CODE) return; refreshing = true;
    const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
    banner(''); window.MHFresh.set({ fetch: 'wait', text: 'Memperbarui…' }); reload().then(ok => { if (ok) toast('Data diperbarui'); }).finally(() => { refreshing = false; });
  });

  window.MHPoIdm = { readZips, kodeZipOf };
  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
