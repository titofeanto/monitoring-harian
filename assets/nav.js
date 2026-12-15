/* Navigasi samping bersama semua halaman. Satu daftar item di bawah; tambah KPI baru di sini.
   Di halaman Great Sales dan Monitoring Harian item bagiannya berupa tombol tab sungguhan (dibaca gs.js / app.js);
   di halaman lain item yang sama berupa tautan. Layar >= 900 px: sidebar tetap, bisa disembunyikan lewat tombol menu. Di bawah itu: laci geser dari tombol menu.
   Dimuat sebelum gs.js / app.js (skrip halaman). Tidak mengubah logika KPI. */
(function () {
  const nav = document.getElementById('tabsNav'); if (!nav) return;
  const page = document.body.dataset.page || '';
  const I = {
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 6h3v1a3 3 0 0 1-3 3M7 6H4v1a3 3 0 0 0 3 3"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5"/>',
    store: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    sim: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',
    user: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 11l2 2 4-4"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    gauge: '<path d="M4 18a8 8 0 1 1 16 0M12 18l4-6"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    doc: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>',
  };
  /* [kunci, label, ikon, halaman (untuk tombol tab) atau berkas tujuan] */
  const GROUPS = [
    { t: 'Umum', items: [['rank', 'Ranking', 'trophy', 'ranking.html'], ['kategori', 'Dashboard Performa', 'grid', 'kategori.html']] },   // terlihat di semua halaman, terbuka untuk akun mana pun
    { t: 'Great Sales', p: 'gs', file: 'great-sales.html', items: [['skor', 'Skor', 'gauge'], ['fop', 'Weekly FOP', 'cal'], ['banded', 'Banded', 'box'], ['asrt', 'Assortment', 'layers'], ['ps', 'Perfect Store', 'store'], ['toko', 'Toko', 'pin']] },
    { t: 'Monitoring Harian', p: 'mon', file: 'index.html', items: [['ring', 'Ringkasan', 'chart'], ['jas', 'Jasper Saya', 'me'], ['lap', 'Laporan', 'list'], ['sim', 'Simulator', 'sim'], ['fruit', 'Tambah Insentifku', 'target'], ['kunj', 'Kunjungan Toko', 'pin'], ['matriks', 'Matriks SKU KPI', 'layers'], ['brief', 'Brief Jasper', 'doc']] },
    { t: 'IDM', items: [['poidm', 'PO Monitoring', 'box', 'po-idm.html'], ['idmstok', 'Stock SKU Aktif', 'layers', 'idm-stok.html'], ['idmbk', 'Barkos', 'target', 'idm-barkos.html']] },   // terlihat untuk semua akun; halaman menolak DT yang belum berhak
    { t: 'Alat', items: [['stok', 'Cek Stok', 'box', 'cek-stok.html'], ['distribusi', 'Distribusi SKU', 'layers', 'distribusi.html'], ['hadir', 'Kehadiran', 'user', 'kehadiran.html'], ['potm', 'PO Toko Modern', 'box', 'po-tm.html'], ['foto', 'Foto Toko', 'store', 'foto.html'], ['p6', 'Penilaian 6P', 'target', 'penilaian.html']] },
  ];
  const ico = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
  const item = (g, it) => {
    const inner = `${ico(it[2])}<span class="side-l">${it[1]}</span>`;
    if (it[0] === 'brief') return `<button type="button" class="side-i" data-brief="1">${inner}</button>`;   // dialog baca brief, bukan halaman
    if (g.p && g.p === page) {   // halaman ini: tombol tab sungguhan
      return g.p === 'gs'
        ? `<button type="button" class="side-i" data-tab="${it[0]}">${inner}</button>`
        : `<button type="button" class="side-i" id="tab-${it[0]}" aria-controls="p-${it[0]}"${it[0] === 'ring' ? ' aria-current="page"' : ''}>${inner}</button>`;
    }
    const href = it[3] || (g.file + (g.p === 'mon' && it[0] === 'ring' ? '' : '#' + it[0]));
    return `<a class="side-i" href="${href}"${it[3] && it[0] === page ? ' aria-current="page"' : ''}>${inner}</a>`;
  };
  /* Kelompok menu bisa dilipat. Bawaan: kelompok pertama dan kelompok halaman ini terbuka; pilihan disimpan di perangkat ini.
     Kelompok berisi halaman ini yang sedang dilipat diberi titik amber. */
  const GRP_KEY = 'mh_nav_grp';
  let GRP = {}; try { GRP = JSON.parse(localStorage.getItem(GRP_KEY) || '{}') || {}; } catch (e) { GRP = {}; }
  const punya = g => (g.p ? g.p === page : g.items.some(it => it[0] === page));
  const buka = g => g.t in GRP ? !!GRP[g.t] : punya(g) || g === GROUPS[0];
  const APP = window.MH_APP_NAME || 'Jendela Jasper', TAG = window.MH_APP_TAGLINE || 'Monitoring Pencapaian Sales Harian';
  const LOGO = '<img class="side-logo" src="assets/brand/grafit-2026/jj-mark-amber.svg?v=1" width="21" height="28" alt="" aria-hidden="true">';
  nav.className = 'side';
  nav.setAttribute('aria-label', 'Navigasi utama');
  nav.innerHTML = `<div class="side-brand">${LOGO}<div class="side-bt"><b>${APP}</b><small>${TAG}</small></div>` +
    `<button type="button" class="side-x" id="navClose" aria-label="Tutup menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>` +
    GROUPS.map((g, gi) => `<div class="side-g${punya(g) ? ' here' : ''}"><button type="button" class="side-gt" id="sg${gi}" data-ng="${gi}" aria-expanded="${buka(g)}" aria-controls="sgl${gi}"><span>${g.t}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>` +
      `<div class="side-gl" id="sgl${gi}" role="group" aria-labelledby="sg${gi}"${buka(g) ? '' : ' hidden'}>${g.items.map(it => item(g, it)).join('')}</div></div>`).join('') +
    `<div class="side-foot"><div class="side-who" id="sideWho" hidden><small>Masuk sebagai</small><b></b><span></span></div><button type="button" class="side-out" id="sideLogout">${ico('out')}<span>Ganti akun / Keluar</span></button></div>`;

  /* Keterangan "Masuk sebagai". Server mengirim masuk {peran, jabatan, nama_dt} di tiap balasan; disimpan di perangkat ini
     supaya langsung tampil di muatan berikutnya, dan dihapus saat keluar. Tidak pernah berisi kode akses. */
  const WHO_KEY = 'mh_who';
  const whoText = m => {
    if (!m || !m.peran) return null;
    if (m.peran === 'pusat') return { a: m.jabatan || 'Pusat', b: 'Semua DT' };
    if (m.peran === 'sales') return { a: m.jabatan || 'Salesman', b: m.nama_dt || m.dt_kode || '' };
    return { a: m.jabatan || 'Akun DT', b: m.nama_dt || m.dt_kode || '' };
  };
  /* Tautan ke tool upload (Apps Script terpisah, akses pemilik). Tampil hanya untuk Pusat dan Supervisor. */
  const UPLOAD_URL = 'https://script.google.com/macros/s/AKfycbwNTIBXnfd-fK3XsIySpjo1GMvjnJUItTlxZkrCn2bKfa7I2Hhu1Xn6tQ56BLgQdaYw/exec';
  const bolehUpload = m => !!m && (m.peran === 'pusat' || /^(supervisor|spv)\b/i.test(m.jabatan || ''));
  const alat = document.getElementById('sgl' + (GROUPS.length - 1));
  const upl = document.createElement('a');
  upl.className = 'side-i'; upl.id = 'navUpload'; upl.href = UPLOAD_URL; upl.target = '_blank'; upl.rel = 'noopener'; upl.hidden = true;
  upl.innerHTML = `${ico('up')}<span class="side-l">Upload data</span>`;
  if (alat) alat.appendChild(upl);
  /* Trading Term toko (tt.html): data negosiasi, hanya Pusat dan Supervisor (aturan sama dengan Upload data). */
  const ttl = document.createElement('a');
  ttl.className = 'side-i'; ttl.id = 'navTT'; ttl.href = 'tt.html'; ttl.hidden = true;
  if (page === 'tt') ttl.setAttribute('aria-current', 'page');
  ttl.innerHTML = `${ico('doc')}<span class="side-l">Trading Term</span>`;
  if (alat) alat.insertBefore(ttl, upl);
  const whoPaint = m => {
    /* Akun salesman hanya dilayani Monitoring Harian (server menolak halaman lain), jadi kelompok menu lain disembunyikan. */
    const sales = !!m && m.peran === 'sales';
    nav.querySelectorAll('.side-g').forEach((el, gi) => { el.hidden = sales && GROUPS[gi].p !== 'mon' && GROUPS[gi].t !== 'Alat'; });
    /* Salesman juga boleh membuka Kehadiran (hanya hasilnya sendiri); item Alat lain disembunyikan. */
    nav.querySelectorAll('.side-g').forEach((el, gi) => { if (GROUPS[gi].t === 'Alat') el.querySelectorAll('.side-i').forEach(i => { i.hidden = sales && !/kehadiran\.html/.test(i.getAttribute('href') || ''); }); });
    upl.hidden = !bolehUpload(m);
    ttl.hidden = !bolehUpload(m) && page !== 'tt';
    const el = document.getElementById('sideWho'), t = whoText(m);
    if (!el) return;
    el.hidden = !t;
    if (!t) return;
    el.querySelector('b').textContent = t.a; el.querySelector('span').textContent = t.b;
    el.title = 'Masuk sebagai ' + t.a + (t.b ? ' · ' + t.b : '');
  };
  window.MHWho = {
    text: whoText,
    set(d) {
      if (d && d.masuk) { try { localStorage.setItem(WHO_KEY, JSON.stringify(d.masuk)); } catch (e) { /* mode privat */ } whoPaint(d.masuk); }
      return d;
    },
  };
  try { whoPaint(JSON.parse(localStorage.getItem(WHO_KEY) || 'null')); } catch (e) { /* salinan rusak */ }

  /* Dialog konfirmasi keluar. Tombol "Keluar" memakai id logoutBtn supaya handler logout tiap halaman (gs.js, app.js, stok.js, hadir.js)
     tetap satu-satunya tempat yang menghapus kode dan salinan data; di sini dialog hanya ditutup lebih dulu. */
  const dlg = document.createElement('dialog');
  dlg.className = 'dlg-confirm'; dlg.id = 'logoutDlg';
  dlg.setAttribute('aria-labelledby', 'logoutTtl');
  dlg.innerHTML = '<h2 id="logoutTtl">Keluar dari akun ini?</h2>' +
    '<p>Kode akses dan salinan data di HP ini akan dihapus. Anda perlu memasukkan kode lagi untuk masuk.</p>' +
    '<div class="dlg-act"><button type="button" class="btn plain" id="logoutCancel">Batal</button><button type="button" class="btn danger" id="logoutBtn">Keluar</button></div>';
  document.body.appendChild(dlg);
  nav.addEventListener('click', e => {
    const b = e.target.closest('.side-gt'); if (!b) return;
    const g = GROUPS[+b.dataset.ng], l = document.getElementById(b.getAttribute('aria-controls')), o = l.hidden;
    GRP[g.t] = o; try { localStorage.setItem(GRP_KEY, JSON.stringify(GRP)); } catch (er) { /* mode privat */ }
    l.hidden = !o; l.classList.toggle('in', o); b.setAttribute('aria-expanded', String(o)); haptic();
  });
  const outBtn = document.getElementById('sideLogout');
  const closeDlg = () => { if (dlg.open) dlg.close(); outBtn.focus(); };
  outBtn.addEventListener('click', () => {
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    document.getElementById('logoutCancel').focus();
  });
  document.getElementById('logoutCancel').addEventListener('click', closeDlg);
  document.getElementById('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(WHO_KEY); } catch (e) { /* mode privat */ } if (dlg.open) dlg.close(); setOpen(false, false); });   // laci ikut menutup supaya tidak menutupi layar login
  dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });
  dlg.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDlg(); } });
  dlg.addEventListener('cancel', e => { e.preventDefault(); closeDlg(); });

  const menuBtn = document.getElementById('menuBtn');
  const app = document.getElementById('appScreen') || nav.parentNode;
  const scrim = document.createElement('div');
  scrim.className = 'nav-scrim'; scrim.id = 'navScrim'; scrim.hidden = true;
  nav.parentNode.insertBefore(scrim, nav.nextSibling);
  const mq = window.matchMedia('(min-width:900px)');
  let open = false;
  const root = document.documentElement;

  /* Laci HP meniru aplikasi Claude: menu diam di bawah, halaman (panel #appScreen) bergeser ke kanan, sedikit mengecil,
     sudutnya membulat dan meredup. Satu angka --navp (0 tertutup .. 1 terbuka) menggerakkan semuanya; transisinya
     memakai kurva pegas iOS. Di HP menu dipindah keluar dari #appScreen supaya tidak ikut bergeser; di >= 900 px kembali ke grid. */
  function place() {
    if (mq.matches) { if (nav.parentNode !== app) { app.insertBefore(nav, app.firstChild); app.insertBefore(scrim, nav.nextSibling); } }
    else if (nav.parentNode === app) { app.parentNode.insertBefore(nav, app); app.parentNode.insertBefore(scrim, app.nextSibling); }
  }
  let offT = 0;
  const setP = (p, anim) => { root.classList.toggle('nav-anim', !!anim); root.style.setProperty('--navp', String(p)); };
  function show() {   // panel siap digeser: potong ke bagian yang terlihat di layar supaya sudut bulat tampak
    clearTimeout(offT);
    if (root.classList.contains('nav-on')) return;
    const r = app.getBoundingClientRect();
    root.style.setProperty('--navsy', Math.max(0, -r.top) + 'px');
    root.style.setProperty('--navsb', Math.max(0, r.bottom - window.innerHeight) + 'px');
    setP(0, false); root.classList.add('nav-on'); scrim.hidden = false;
    void getComputedStyle(app).transform;   // mulai dari 0 sebelum transisi
  }
  function hideLater() {
    clearTimeout(offT);
    offT = setTimeout(() => { if (open || t) return; root.classList.remove('nav-on', 'nav-anim'); scrim.hidden = true; ['--navp', '--navsy', '--navsb'].forEach(k => root.style.removeProperty(k)); }, 460);
  }
  /* Getar ringan. Android: navigator.vibrate (ketuk dan geser). iPhone: tidak ada vibrate, dan sejak iOS 26.5 saklar yang ditekan lewat
     skrip tidak bergetar; hanya ketukan jari asli pada <label> milik <input type=checkbox switch> yang memberi haptic. Karena itu di Safari
     label transparan ditaruh di atas tombol menu, tombol tutup, dan scrim. Saklarnya di luar tombol supaya klik bawaan label tidak
     memicu tombol dua kali. Geseran di iPhone tidak bisa bergetar dari web. */
  function haptic() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* tidak didukung */ } }
  function hapLabel(el) {
    if (!el || !('switch' in HTMLInputElement.prototype)) return;
    let i = document.getElementById('navHap');
    if (!i) {
      i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.id = 'navHap'; i.className = 'nav-hap'; i.tabIndex = -1; i.setAttribute('aria-hidden', 'true'); document.body.appendChild(i);
    }
    const l = document.createElement('label'); l.htmlFor = 'navHap'; l.className = 'nav-hapl'; l.setAttribute('aria-hidden', 'true'); el.appendChild(l);
  }
  // Layar lebar: tombol menu menyembunyikan/menampilkan sidebar (isi halaman jadi penuh). Disimpan di perangkat ini.
  const MINI_KEY = 'mh_nav_min';
  let mini = false; try { mini = localStorage.getItem(MINI_KEY) === '1'; } catch (e) { /* mode privat */ }

  function sync() {
    nav.classList.toggle('open', open);
    if (open) nav.scrollTop = 0;   // menu selalu mulai dari atas, bukan dari posisi gulir sebelumnya
    if (!mq.matches) { if (open) { show(); setP(1, true); } else if (root.classList.contains('nav-on')) { setP(0, true); hideLater(); } }
    else { root.classList.remove('nav-on', 'nav-anim'); scrim.hidden = true; }
    document.documentElement.classList.toggle('nav-lock', open);
    document.documentElement.classList.toggle('nav-min', mq.matches && mini);
    const shown = mq.matches ? !mini : open;
    if (menuBtn) { menuBtn.setAttribute('aria-expanded', String(shown)); menuBtn.setAttribute('aria-label', mq.matches ? (mini ? 'Tampilkan menu' : 'Sembunyikan menu') : 'Buka menu'); }
    strip.hidden = mq.matches || open;
    nav.inert = !shown;   // laci tertutup atau sidebar disembunyikan: tab-key tidak masuk
  }
  function setOpen(o, focus) {
    if (o === open) return;
    open = o; sync(); if (!mq.matches) haptic();
    if (!focus) return;
    if (o) { const f = [...nav.querySelectorAll('.side-i')].find(x => !x.hidden && x.offsetParent !== null) || nav.querySelector('.side-gt'); if (f) f.focus({ preventScroll: true }); }
    else if (menuBtn && !mq.matches) menuBtn.focus();
  }
  if (menuBtn) menuBtn.addEventListener('click', () => {
    if (!mq.matches) { setOpen(!open, true); return; }
    mini = !mini; try { localStorage.setItem(MINI_KEY, mini ? '1' : '0'); } catch (e) { /* mode privat */ }
    sync();
  });
  scrim.addEventListener('click', () => setOpen(false, true));   // scrim menutupi panel halaman yang tergeser
  document.getElementById('navClose').addEventListener('click', () => setOpen(false, true));
  nav.addEventListener('click', e => {
    const a = e.target.closest('.side-i'); if (!a) return;
    // Pindah halaman tanpa menambah riwayat browser: geser tepi (kembali/maju) tidak punya halaman aplikasi untuk dituju
    if (a.href && a.target !== '_blank' && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) { e.preventDefault(); location.replace(a.href); return; }
    setOpen(false, true);
  });
  document.addEventListener('keydown', e => {
    if (!open || dlg.open) return;
    if (e.key === 'Escape') { setOpen(false, true); return; }
    if (e.key === 'Tab') {   // fokus tetap di dalam laci
      const f = [...nav.querySelectorAll('button, a')].filter(x => !x.hidden && x.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  /* Geser tepi kiri milik menu, bukan "kembali" browser. Di iPhone gerakan kembali hanya bisa ditahan dengan preventDefault pada touchstart di tepi,
     jadi ada strip tipis di tepi kiri (gulir tegak di strip diteruskan) dan penahan serupa di header (ketukan diteruskan ke tombolnya). */
  const TEPI = 20;
  const strip = document.createElement('div'); strip.className = 'nav-tepi'; strip.setAttribute('aria-hidden', 'true'); document.body.appendChild(strip);
  let gy = null;
  strip.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); gy = e.touches[0].clientY; }, { passive: false });
  strip.addEventListener('touchmove', e => { const y = e.touches[0].clientY; if (gy != null && !(t && t.on)) window.scrollBy(0, gy - y); gy = y; }, { passive: true });
  const top = app.querySelector('.top');
  if (top) {
    let tap = null;
    top.addEventListener('touchstart', e => { tap = null; if (mq.matches || e.touches.length !== 1 || e.touches[0].clientX > TEPI) return; if (e.cancelable) e.preventDefault(); tap = { el: e.target.closest('button'), x: e.touches[0].clientX }; }, { passive: false });
    top.addEventListener('touchend', e => { const c = e.changedTouches[0]; if (tap && tap.el && c && Math.abs(c.clientX - tap.x) < 8) tap.el.click(); tap = null; });
  }
  // Layar sentuh: geser dari tepi kiri ke kanan membuka laci, geser ke kiri menutup.
  // Laci mengikuti jari; dilepas lewat sepertiga lebar (atau sentakan cepat) maka buka/tutup.
  const EDGE = 28;
  let t = null;
  const w = () => nav.getBoundingClientRect().width || 300;
  const pos = x => setP(Math.max(0, Math.min(1, x / w())), false);
  document.addEventListener('touchstart', e => {
    if (mq.matches || dlg.open || app.hidden || e.touches.length !== 1) return;
    const p = e.touches[0];
    if (!open && p.clientX > EDGE) return;
    if (open && !nav.contains(e.target) && !scrim.contains(e.target)) return;
    t = { x0: p.clientX, y0: p.clientY, t0: Date.now(), on: false, base: open ? w() : 0, x: open ? w() : 0 };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!t) return;
    const p = e.touches[0], dx = p.clientX - t.x0, dy = p.clientY - t.y0;
    if (!t.on) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) || (open ? dx > 0 : dx < 0)) { t = null; return; }   // gulir vertikal: biarkan
      t.on = true; nav.classList.add('drag'); scrim.classList.add('drag'); show(); if (open) setP(1, false);
      t.past = open;
    }
    if (e.cancelable) e.preventDefault();
    t.x = Math.max(0, Math.min(w(), t.base + dx)); pos(t.x);
    const past = t.x > w() / 2; if (past !== t.past) { t.past = past; haptic(); }   // lewat setengah: getar seperti aplikasi Claude
  }, { passive: false });
  const endDrag = () => {
    if (!t) return;
    const s = t; t = null;
    if (!s.on) return;
    const v = (s.x - s.base) / Math.max(1, Date.now() - s.t0);   // px/ms
    const want = v > 0.5 ? true : v < -0.5 ? false : s.x > w() / 3 * (open ? 2 : 1);
    nav.classList.remove('drag'); scrim.classList.remove('drag');
    if (want === open) sync(); else { open = want; sync(); }   // getar sudah terjadi saat melewati setengah
  };
  document.addEventListener('touchend', endDrag);
  document.addEventListener('touchcancel', endDrag);
  /* Jaring pengaman: kalau laci sudah tertutup tetapi kelas nav-on tertinggal (sentuhan terputus saat animasi), #appScreen tetap bertransform
     dan elemen fixed bergeser. Setiap gulir, ketukan, atau kembali ke aplikasi membereskannya. */
  const settle = () => { if (!open && !t && !mq.matches && root.classList.contains('nav-on')) { setP(0, false); hideLater(); } };
  window.addEventListener('scroll', settle, { passive: true });
  document.addEventListener('touchstart', settle, { passive: true });
  document.addEventListener('visibilitychange', settle);
  window.addEventListener('pageshow', settle);
  const onMq = () => { if (mq.matches && open) open = false; place(); sync(); };
  if (mq.addEventListener) mq.addEventListener('change', onMq); else mq.addListener(onMq);
  [menuBtn, document.getElementById('navClose'), scrim].forEach(hapLabel);
  place();
  sync();

  /* Palet perintah (laptop saja): Ctrl+K atau Cmd+K membuka daftar halaman yang terlihat di menu samping akun ini.
     Daftar dibaca dari menu yang sedang tampil, bukan daftar tetap, supaya halaman yang disembunyikan untuk suatu peran tetap tersembunyi. */
  const LAPTOP = '(min-width:1200px) and (pointer:fine)';
  const cmd = document.createElement('dialog');
  cmd.className = 'cmdk'; cmd.id = 'cmdkDlg'; cmd.setAttribute('aria-label', 'Cari halaman');
  cmd.innerHTML = '<div class="cmdk-in"><input type="text" id="cmdkQ" role="combobox" aria-expanded="true" aria-controls="cmdkList" aria-autocomplete="list" aria-label="Cari halaman" placeholder="Ketik nama halaman" autocomplete="off" spellcheck="false">' +
    '<ul role="listbox" id="cmdkList" aria-label="Halaman"></ul></div>';
  document.body.appendChild(cmd);
  const cq = cmd.querySelector('#cmdkQ'), cl = cmd.querySelector('#cmdkList');
  let cItems = [], cShow = [], cAct = 0, cFrom = null;
  const cItemsNow = () => [...nav.querySelectorAll('a.side-i, button.side-i')].filter(el => !el.hidden && !(el.closest('.side-g') || {}).hidden)
    .map(el => ({ el, label: ((el.querySelector('.side-l') || el).textContent || '').trim() })).filter(x => x.label);
  const cPaint = () => {
    const q = cq.value.trim().toLowerCase();
    cShow = cItems.filter(x => !q || x.label.toLowerCase().includes(q));
    if (cAct >= cShow.length) cAct = Math.max(0, cShow.length - 1);
    cl.textContent = '';
    cShow.forEach((x, i) => {
      const li = document.createElement('li');
      li.id = 'cmdkO' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', String(i === cAct)); li.textContent = x.label;
      if (i === cAct) li.className = 'on';
      li.addEventListener('mousemove', () => { if (cAct !== i) { cAct = i; cMark(); } });
      li.addEventListener('click', () => cGo(i));
      cl.appendChild(li);
    });
    if (!cShow.length) { const li = document.createElement('li'); li.className = 'cmdk-none'; li.setAttribute('role', 'presentation'); li.textContent = 'Tidak ada halaman yang cocok'; cl.appendChild(li); }
    cMark();
  };
  const cMark = () => {
    [...cl.querySelectorAll('[role="option"]')].forEach((li, i) => { li.classList.toggle('on', i === cAct); li.setAttribute('aria-selected', String(i === cAct)); });
    if (cShow.length) { cq.setAttribute('aria-activedescendant', 'cmdkO' + cAct); const li = document.getElementById('cmdkO' + cAct); if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' }); } else cq.removeAttribute('aria-activedescendant');
  };
  const cGo = i => {
    const x = cShow[i]; if (!x) return;
    if (cmd.open) cmd.close();
    if (x.el.tagName === 'A' && x.el.href) { if (x.el.target === '_blank') window.open(x.el.href, '_blank', 'noopener'); else location.replace(x.el.href); } else x.el.click();
  };
  const cOpen = () => {
    if (!window.matchMedia(LAPTOP).matches || cmd.open || dlg.open || typeof cmd.showModal !== 'function') return;
    cFrom = document.activeElement; cItems = cItemsNow(); cq.value = ''; cAct = 0; cPaint(); cmd.showModal(); cq.focus();
  };
  cq.addEventListener('input', () => { cAct = 0; cPaint(); });
  cq.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (cShow.length) { cAct = (cAct + 1) % cShow.length; cMark(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (cShow.length) { cAct = (cAct + cShow.length - 1) % cShow.length; cMark(); } }
    else if (e.key === 'Enter') { e.preventDefault(); cGo(cAct); }
  });
  cmd.addEventListener('click', e => { if (e.target === cmd) cmd.close(); });
  cmd.addEventListener('close', () => { if (cFrom && cFrom.focus && document.contains(cFrom)) cFrom.focus(); cFrom = null; });
  document.addEventListener('keydown', e => {
    if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      if (!window.matchMedia(LAPTOP).matches) return;
      e.preventDefault(); cOpen();
    }
  });
  const headTop = app.querySelector('.top'), syncWrap = headTop && headTop.querySelector('.sync-wrap');
  if (headTop) {
    const mac = /Mac|iPhone|iPad/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
    const cb = document.createElement('button');
    cb.type = 'button'; cb.className = 'top-cari'; cb.id = 'cmdkBtn'; cb.setAttribute('aria-haspopup', 'dialog'); cb.setAttribute('aria-label', 'Cari halaman');
    const sp = document.createElement('span'); sp.textContent = 'Cari';
    const kb = document.createElement('kbd'); kb.textContent = mac ? '\u2318K' : 'Ctrl K';
    cb.append(sp, kb);
    cb.addEventListener('click', cOpen);
    headTop.insertBefore(cb, syncWrap || null);
  }
  /* Brief Jasper: dialog (assets/brief.js) dimuat saat pertama dibuka, dari menu samping atau pintasan di halaman mana pun. */
  window.MHBriefOpen = () => {
    if (window.MHBrief) { window.MHBrief.buka(); return; }
    const sc = document.createElement('script'); sc.src = 'assets/brief.js?v=202612141400'; sc.onload = () => window.MHBrief && window.MHBrief.buka(); document.head.appendChild(sc);
  };
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-brief]'); if (!b) return; e.preventDefault(); if (nav.classList.contains('open')) { const x = document.getElementById('navClose'); if (x) x.click(); } window.MHBriefOpen(); });
})();
