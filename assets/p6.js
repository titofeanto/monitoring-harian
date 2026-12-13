/* Penilaian 6P (Alat > Penilaian 6P): Supervisor DT menilai 6P per kategori di toko supermarket SBA App, membuat tugas perombakan
   ke salesman atau SBA lewat link, dan mengingatkan tugas yang terlambat. Akun salesman hanya melihat. Pusat memilih DT dan melihat rekap 7 hari.
   Server: proyek Apps Script foto (APP_CONFIG.FOTO_URL, foto-server/P6.gs). Hitungan di assets/p6-calc.js. */
(function () {
  const LS_CODE = 'mh_code', CACHE_KEY = 'mh_p6_cache', LS_NAMA = 'mh_p6_penerima';
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHP6Calc;
  const S = { toko: '', busy: false };
  let DATA = null, CODE = '', DT = '', toastT, SKU, VER = 0;   // SKU: undefined = belum dimuat, null = gagal, array = daftar SBA App
  const BUKA = {};   // daftar SKU yang sedang dibuka di dialog (bertahan saat dialog digambar ulang)
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const url = p => FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + p;
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); };
  const banner = txt => { const b = $('csBanner'); b.hidden = !txt; b.textContent = txt || ''; };
  const note = kind => { const F = window.MHFresh; if (kind === 'wait') F.set({ fetch: 'wait', text: 'Memperbarui…' }); else if (kind === 'off') F.set({ fetch: 'off' }); else F.set({ fetch: 'ok', at: kind === 'done' ? Date.now() : 0 }); };
  const loginErr = msg => { $('loginErr').textContent = msg; $('loginBtn').disabled = false; $('loginBtn').textContent = 'Masuk'; };
  function problem(msg, silent, badCode) {
    if (!silent) { loginErr(msg); return; }
    if (badCode) { $('appScreen').hidden = true; $('loginScreen').hidden = false; window.MHBoot.invalid(msg); } else window.MHBoot.fail(msg);
  }
  const salin = (txt, ok) => navigator.clipboard.writeText(txt).then(() => toast(ok), () => toast('Browser tidak mengizinkan salin otomatis'));
  const linkTugas = token => new URL('tugas.html?t=' + encodeURIComponent(token), location.href).href;
  const katOf = k => (DATA.kategori.find(x => x.k === k) || { k, label: k, target: null });
  const tokoOf = id => DATA.toko.find(t => t.id === id) || { id, nama: id, area: '' };
  const nilaiOf = (toko, k) => DATA.penilaian.find(o => o.toko_id === toko && o.kategori === k) || null;
  const tugasOf = (toko, k) => DATA.tugas.filter(t => t.toko_id === toko && t.kategori === k).sort((a, b) => String(b.dibuat_pada).localeCompare(String(a.dibuat_pada)))[0] || null;
  const now = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19);   // WIT
  const penerima = t => t.penerima_nama + (t.penerima_jenis === 'sba' ? ' (SBA)' : ' (salesman)');
  const pesanOf = t => ({ toko: tokoOf(t.toko_id).nama, kategori: katOf(t.kategori).label, gagal: (t.p_gagal || []).map(p => C.LABEL[p] || p), batas: t.batas, before: !!t.before });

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

  /* ---- tampilan ---- */
  const status = t => '<span class="p6-st ' + t.status + '">' + C.ST[t.status] + '</span>';
  function renderTelat() {
    const el = $('p6Telat'), telat = DATA.tugas.filter(t => C.statusTugas(t, now()) === 'terlambat');
    el.hidden = !telat.length || !DATA.boleh_nilai;
    if (el.hidden) return;
    el.innerHTML = '<div class="st-h"><h2>Tugas terlambat: ' + telat.length + '</h2><p>Lewat 24 jam tanpa foto after. Salin pengingat lalu teruskan ke penerima.</p></div><ul class="fo-list">' +
      telat.map(t => '<li><div class="p6-row"><span class="fo-n"><b>' + esc(tokoOf(t.toko_id).nama) + ' · ' + esc(katOf(t.kategori).label) + '</b><small>' + esc(penerima(t)) + ', batas ' + esc(C.waktu(t.batas)) + '</small></span>' +
        (t.token ? '<button type="button" class="btn plain sm" data-ingat="' + esc(t.token) + '">Salin pengingat</button>' : '') + '</div></li>').join('') + '</ul>';
  }
  function renderToko() {
    const el = $('p6Toko'), n = DATA.kategori.length;
    const baris = DATA.toko.map(t => {
      const p = DATA.penilaian.filter(o => o.toko_id === t.id), rata = p.length ? Math.round(p.reduce((s, o) => s + o.skor, 0) / p.length * 10) / 10 : null;
      return '<li><button type="button" class="fo-i p6-toko" data-toko="' + esc(t.id) + '" aria-pressed="' + (S.toko === t.id) + '"><span class="fo-n"><b>' + esc(t.nama) + '</b><small>' + esc(t.area) + '</small></span>' +
        '<span class="p6-pr">' + (p.length ? p.length + ' dari ' + n + ' kategori · rata-rata ' + String(rata).replace('.', ',') : 'Belum dinilai hari ini') + '</span></button></li>';
    }).join('');
    el.innerHTML = '<div class="st-h"><h2>Penilaian ' + esc(C.waktu(DATA.tgl + 'T00:00').replace(/ 00\.00$/, '')) + '</h2><p>' +
      (DATA.boleh_nilai ? 'Pilih toko supermarket, lalu nilai 6P per kategori.' : 'Hasil penilaian Supervisor. Hanya Supervisor yang menilai.') +
      (DATA.laporan ? ' Laporan sudah dikirim ' + esc(C.waktu(DATA.laporan.dikirim_pada).replace(/^.* /, '')) + '.' : '') + '</p></div>' +
      (DATA.toko.length ? '<ul class="fo-list">' + baris + '</ul>' : '<p class="fo-kosong">Belum ada toko supermarket (LMT SPM) di daftar SBA App untuk DT ini.</p>');
  }
  function renderKat() {
    const el = $('p6Kat'); el.hidden = !S.toko;
    if (!S.toko) return;
    const t = tokoOf(S.toko);
    el.innerHTML = '<div class="st-h"><h2>' + esc(t.nama) + '</h2><p>' + DATA.kategori.length + ' kategori. Ketuk untuk ' + (DATA.boleh_nilai ? 'menilai' : 'melihat') + '.</p></div><ul class="fo-list">' +
      DATA.kategori.map(k => {
        const v = nilaiOf(S.toko, k.k), tg = tugasOf(S.toko, k.k), kurang = v && v.skor < 6;
        return '<li><button type="button" class="fo-i p6-kat" data-kat="' + esc(k.k) + '"' + (!v && !DATA.boleh_nilai ? ' disabled' : '') + '><span class="fo-n"><b>' + esc(k.label) + '</b><small>' +
          (v ? 'SOS ' + String(v.sos).replace('.', ',') + ' %, target ' + k.target + ' %' : 'Belum dinilai') + (tg ? ' · tugas ' + C.ST[C.statusTugas(tg, now())].toLowerCase() : '') + '</small></span>' +
          '<span class="p6-skor' + (kurang ? ' kurang' : '') + '">' + (v ? v.skor + '/6' : '–') + '</span></button></li>';
      }).join('') + '</ul>';
  }
  function renderTugas() {
    const el = $('p6Tugas'), list = DATA.tugas.slice().sort((a, b) => String(b.dibuat_pada).localeCompare(String(a.dibuat_pada)));
    el.innerHTML = '<div class="st-h"><h2>Tugas perombakan</h2><p>14 hari terakhir dan yang belum selesai</p></div>' + (list.length ? '<ul class="fo-list">' + list.map(t => {
      const s = C.statusTugas(t, now());
      return '<li><div class="p6-row"><span class="fo-n"><b>' + esc(tokoOf(t.toko_id).nama) + ' · ' + esc(katOf(t.kategori).label) + '</b><small>' + esc(penerima(t)) + ' · ' +
        esc((t.p_gagal || []).map(p => C.LABEL[p] || p).join(', ')) + ' · batas ' + esc(C.waktu(t.batas)) + '</small></span>' + status({ status: s }) +
        (t.token && s !== 'selesai' ? '<button type="button" class="btn plain sm" data-pesan="' + esc(t.token) + '">Salin pesan</button>' : '') + '</div></li>';
    }).join('') + '</ul>' : '<p class="fo-kosong">Belum ada tugas.</p>');
  }
  function renderRekap() {
    const el = $('p6Rekap'); el.hidden = !DATA.rekap;
    if (!DATA.rekap) return;
    const jam = iso => iso ? C.waktu(iso).replace(/^.* /, '') : '';
    const hariIni = DATA.hari_ini, lewat17 = now().slice(11, 16) >= '17:00';
    el.innerHTML = '<div class="st-h"><h2>Rekap 7 hari</h2><p>Laporan Supervisor, toko yang dinilai, dan rata-rata skor 6P</p></div>' + DATA.rekap.map(r =>
      '<div class="p6-rk"><h3>' + esc(r.nama || r.dt_kode) + '</h3><p class="fo-hint">' + r.terlambat + ' tugas terlambat · ' + r.kendala_terbuka + ' kendala terbuka</p><ul class="fo-list">' + r.hari.map(h => {
        const belum = h.wajib && !h.dikirim_pada && (h.tgl < hariIni || lewat17);
        return '<li><div class="p6-rkr"><span>' + esc(C.waktu(h.tgl + 'T00:00').replace(/ 00\.00$/, '')) + '</span><span class="' + (belum ? 'p6-bad' : '') + '">' +
          (!h.wajib ? 'Tidak wajib' : h.dikirim_pada ? 'Dikirim ' + jam(h.dikirim_pada) + (jam(h.dikirim_pada) > '17.00' ? ' (lewat 17.00)' : '') : belum ? 'Belum kirim' : 'Menunggu') + '</span><span>' +
          h.toko + ' toko' + (h.skor_rata != null ? ' · ' + String(h.skor_rata).replace('.', ',') : '') + '</span></div></li>';
      }).join('') + '</ul></div>').join('');
  }
  function render() {
    $('csUpdated').textContent = DATA.dt.nama || DATA.dt.kode;
    $('csSub').textContent = DATA.boleh_nilai ? 'Supervisor' : 'Lihat saja';
    if (S.toko && !DATA.toko.some(t => t.id === S.toko)) S.toko = '';
    if (!S.toko && DATA.toko.length === 1) S.toko = DATA.toko[0].id;
    renderTelat(); renderToko(); renderKat(); renderTugas(); renderRekap();
    document.dispatchEvent(new CustomEvent('p6:state', { detail: { code: CODE, dt: DT, dts: !!DATA.dts, boleh: DATA.boleh_spv === undefined ? !!DATA.boleh_nilai : !!DATA.boleh_spv, toko: S.toko, ver: VER } }));   // assets/sstd.js menampilkan checklist SSTD di halaman ini
  }

  /* ---- dialog penilaian ---- */
  const FOTO = {};   // file_id -> dataURL, foto rak yang sudah tersimpan
  function muatFotoRak(id, label) {
    const tulis = data => { const b = $('p6Prev'); if (b) b.innerHTML = data ? '<img alt="Foto rak ' + esc(label) + '" src="' + data + '">' : '<p class="fo-hint">Foto tidak bisa dimuat.</p>'; };
    if (FOTO[id]) { tulis(FOTO[id]); return; }
    ambil('view=p6img&code=' + encodeURIComponent(CODE) + (DATA.dts ? '&dt=' + encodeURIComponent(DT) : '') + '&file=' + encodeURIComponent(id)).then(r => {
      const ok = r && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(String(r.data));
      if (ok) FOTO[id] = r.data;
      tulis(ok ? r.data : '');
    }).catch(() => tulis(''));
  }
  /** Daftar SKU aktif per P (Product = COTC, Pack = NPD dan market making) dari SBA App, dalam bagian lipat. */
  let KATBUKA = '';
  function isiSku(k) {
    KATBUKA = k;
    const dlg = $('p6Dlg'), kotak = dlg.querySelectorAll('[data-sku]');
    if (!kotak.length) return;
    if (SKU === undefined) { SKU = null; window.MHP6Sku.muat().then(d => { SKU = d; if (dlg.open && KATBUKA === k) isiSku(k); }); return; }
    const l = SKU && window.MHP6Sku.untuk(k, SKU);
    kotak.forEach(el => {
      const p = el.dataset.sku, judul = p === 'product' ? 'SKU COTC' : 'SKU NPD dan market making';
      if (!SKU) { el.innerHTML = '<p class="fo-hint">Daftar SKU belum bisa dimuat.</p>'; return; }
      const isi = l ? l[p] : [];
      el.innerHTML = isi.length ? '<b>' + judul + ' (' + isi.length + ')</b><ul>' + isi.map(x => '<li>' + esc(x.name) + '</li>').join('') + '</ul>' : '';
    });
  }
  /* Buka dan tutup bagian lipat dengan animasi tinggi dan pudar (tanpa animasi bila perangkat meminta gerak dikurangi). */
  $('p6Dlg').addEventListener('click', e => {
    const sm = e.target.closest('summary'), d = sm && sm.parentNode;
    if (!d || !d.classList.contains('p6-more')) return;
    e.preventDefault();
    const b = d.querySelector('.p6-more-b'), diam = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !b.animate;
    if (d.__anim) { d.__anim.cancel(); d.__anim = null; }
    if (!d.open) {
      d.open = true;
      if (!diam) { const h = b.scrollHeight; d.__anim = b.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 180, easing: 'ease-out' }); d.__anim.onfinish = () => { d.__anim = null; }; }
    } else if (diam) d.open = false;
    else { const h = b.offsetHeight; d.__anim = b.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 150, easing: 'ease-in' }); d.__anim.onfinish = () => { d.__anim = null; d.open = false; }; }
  });
  $('p6Dlg').addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.skud) BUKA[d.dataset.skud] = d.open; }, true);
  function dlgNilai(k) {
    const kat = katOf(k), t = tokoOf(S.toko), v = nilaiOf(S.toko, k), dlg = $('p6Dlg'), boleh = DATA.boleh_nilai;
    const n = v ? { product: v.product, pack: v.pack, price: v.price, preposition: v.preposition, promo: v.promo, facing_ul: v.facing_ul, facing_total: v.facing_total, kendala: v.kendala, catatan: v.catatan, catatan_p: Object.assign({}, v.catatan_p) } : { facing_ul: '', facing_total: '', kendala: '', catatan: '', catatan_p: {} };
    if (!n.catatan_p) n.catatan_p = {};
    let foto = null, tugasBaru = null;
    for (const x of Object.keys(BUKA)) delete BUKA[x];
    const P5 = C.P6.filter(p => p[0] !== 'placement');
    const pn = k => boleh ? '<input type="text" class="p6-pn" data-pn="' + k + '" maxlength="120" autocomplete="off" aria-label="Catatan ' + C.LABEL[k] + '" placeholder="Catatan ' + C.LABEL[k] + ' (opsional)" value="' + esc(n.catatan_p[k] || '') + '">'
      : (n.catatan_p[k] ? '<p class="p6-pnt"><b>Catatan:</b> ' + esc(n.catatan_p[k]) + '</p>' : '');
    const sku = k => k === 'product' || k === 'pack' ? '<div class="p6-sku" data-sku="' + k + '"></div>' : '';
    const more = k => {
      const isi = sku(k) + pn(k);
      return isi ? '<details class="p6-more" data-skud="' + k + '"' + (BUKA[k] ? ' open' : '') + '><summary>' + (k === 'product' || k === 'pack' ? 'Daftar SKU dan catatan' : 'Catatan') + (n.catatan_p[k] ? ' · ada catatan' : '') + '</summary><div class="p6-more-b">' + isi + '</div></details>' : '';
    };
    const yt = p => '<div class="p6-blk"><div class="p6-p"><span class="p6-pl-t"><b>' + p[1] + '</b><small>' + esc(C.PANDUAN[p[0]].ya) + '</small></span><div class="st-seg two" role="group" aria-label="' + p[1] + '">' +
      ['ya', 'tidak'].map(x => '<button type="button" data-p="' + p[0] + '" data-v="' + x + '" aria-pressed="' + (n[p[0]] === (x === 'ya')) + '"' + (boleh ? '' : ' disabled') + '>' + (x === 'ya' ? 'Ya' : 'Tidak') + '</button>').join('') + '</div></div>' + more(p[0]) + '</div>';
    const hasil = () => {
      const h = C.skorOf(n, kat.target), lengkap = P5.every(p => n[p[0]] === true || n[p[0]] === false) && h.sos != null;
      const kurang = h.sos != null && !h.placement ? C.facingKurang(n.facing_ul, n.facing_total, kat.target) : 0;
      return '<p class="p6-sos">' + (h.sos == null ? 'Isi facing untuk menghitung SOS' : 'SOS ' + String(h.sos).replace('.', ',') + ' %, target ' + kat.target + ' %: <b class="' + (h.placement ? '' : 'p6-bad') + '">' + (h.placement ? 'lolos' : 'tidak lolos, kurang ' + kurang + ' facing Unilever') + '</b>') + '</p>' +
        '<p class="p6-total">Skor <b>' + (lengkap ? h.skor : '–') + '</b> dari 6</p>';
    };
    const tugasHtml = () => {
      if (!boleh || !v || v.skor >= 6) return '';
      if (tugasBaru) return '<div class="p6-tg"><h3>Tugas dibuat</h3><p class="fo-hint">Batas ' + esc(C.waktu(tugasBaru.batas)) + ' WIT. Kirim link ke penerima.</p><div class="fo-act"><button type="button" class="btn plain" data-tsalin>Salin pesan</button><a class="btn" data-twa target="_blank" rel="noopener">Kirim ke WA</a></div></div>';
      let nama = ''; try { nama = localStorage.getItem(LS_NAMA) || ''; } catch (e) { /* mode privat */ }
      const daftar = [...new Set(DATA.tugas.map(x => x.penerima_nama).filter(Boolean))];
      return '<div class="p6-tg"><h3>Buat tugas perombakan</h3><div class="st-seg two" role="group" aria-label="Penerima"><button type="button" data-pj="salesman" aria-pressed="true">Salesman</button><button type="button" data-pj="sba" aria-pressed="false">SBA</button></div>' +
        '<label for="p6Pn">Nama penerima</label><input type="text" id="p6Pn" maxlength="40" list="p6PnL" autocomplete="off" value="' + esc(nama) + '"><datalist id="p6PnL">' + daftar.map(x => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
        '<button type="button" class="btn plain" data-tbuat>Buat tugas dan link</button></div>';
    };
    const paint = () => {
      dlg.innerHTML = '<div class="fo-dh"><div><h2 id="p6DlgT">' + esc(kat.label) + '</h2><p>' + esc(t.nama) + ' · target SOS ' + kat.target + ' %</p></div><button type="button" class="fo-x" data-x aria-label="Tutup">×</button></div>' +
        P5.slice(0, 3).map(yt).join('') +
        '<div class="p6-blk"><div class="p6-p p6-pl"><span class="p6-pl-t"><b>Placement</b><small>' + esc(C.PANDUAN.placement.ya) + '</small></span><div class="p6-fc"><label>Facing Unilever<input type="number" inputmode="numeric" min="0" step="1" id="p6Ul" value="' + esc(n.facing_ul) + '"' + (boleh ? '' : ' disabled') + '></label><label>Total facing<input type="number" inputmode="numeric" min="1" step="1" id="p6Tot" value="' + esc(n.facing_total) + '"' + (boleh ? '' : ' disabled') + '></label></div></div>' +
        '<div id="p6Hasil">' + hasil() + '</div>' + more('placement') + '</div>' + P5.slice(3).map(yt).join('') +
        '<label for="p6Kd">Kendala</label><select id="p6Kd"' + (boleh ? '' : ' disabled') + '><option value="">Tidak ada</option>' + DATA.kendala.map(x => '<option value="' + esc(x.k) + '"' + (n.kendala === x.k ? ' selected' : '') + '>' + esc(x.label) + '</option>').join('') + '</select>' +
        '<div class="p6-fr"><span class="p6-pl-t"><b>Foto rak' + (boleh ? ' (wajib)' : '') + '</b><small>Seluruh rak kategori ini, dari depan.</small></span>' +
        '<div class="fo-prev" id="p6Prev"' + (foto || (v && v.file_id) ? '' : ' hidden') + '>' + (foto ? '<img alt="Foto rak ' + esc(kat.label) + '" src="' + foto + '">' : '<p class="fo-hint">Memuat foto…</p>') + '</div>' +
        (boleh ? '<label class="btn plain p6-foto">' + (foto || (v && v.file_id) ? 'Ganti foto' : 'Ambil foto rak') + '<input type="file" accept="image/*" capture="environment" id="p6File" class="sr-only"></label>' : '') + '</div>' +
        '<p class="lg-err" id="p6Err" role="alert"></p>' +
        (boleh ? '<div class="fo-act"><button type="button" class="btn plain" data-x>Tutup</button><button type="button" class="btn" id="p6Simpan">Simpan</button></div>' : '') + tugasHtml();
      if (tugasBaru) { const a = dlg.querySelector('[data-twa]'); if (a) a.href = 'https://wa.me/?text=' + encodeURIComponent(C.teksTugas(pesanOf(tugasBaru), linkTugas(tugasBaru.token))); }
      if (!foto && v && v.file_id) muatFotoRak(v.file_id, kat.label);
      isiSku(k);
    };
    paint();
    dlg.onclick = async e => {
      if (e.target === dlg || e.target.closest('[data-x]')) { dlg.close(); return; }
      const b = e.target.closest('[data-p]');
      if (b) { n[b.dataset.p] = b.dataset.v === 'ya'; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('p6Hasil').innerHTML = hasil(); return; }
      const pj = e.target.closest('[data-pj]');
      if (pj) { pj.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === pj)); return; }
      if (e.target.closest('[data-tsalin]') && tugasBaru) { salin(C.teksTugas(pesanOf(tugasBaru), linkTugas(tugasBaru.token)), 'Pesan tugas disalin'); return; }
      if (e.target.closest('[data-tbuat]')) {
        const nama = $('p6Pn').value.trim(), jenis = dlg.querySelector('[data-pj][aria-pressed="true"]').dataset.pj;
        if (!nama) { $('p6Err').textContent = 'Isi nama penerima.'; return; }
        try { localStorage.setItem(LS_NAMA, nama); } catch (er) { /* mode privat */ }
        const btn = e.target.closest('[data-tbuat]'); btn.disabled = true; btn.textContent = 'Membuat…';
        try {
          const r = await kirim({ action: 'buatTugas', toko: S.toko, kategori: k, penerima_jenis: jenis, penerima_nama: nama });
          if (r.error || !r.token) { $('p6Err').textContent = r.message || 'Gagal membuat tugas.'; btn.disabled = false; btn.textContent = 'Buat tugas dan link'; return; }
          tugasBaru = { token: r.token, batas: r.batas, toko_id: S.toko, kategori: k, p_gagal: C.skorOf(n, kat.target).gagal, before: '' };
          paint(); muat(true);
        } catch (er) { $('p6Err').textContent = 'Tidak ada sinyal. Coba lagi.'; btn.disabled = false; btn.textContent = 'Buat tugas dan link'; }
        return;
      }
      if (!e.target.closest('#p6Simpan')) return;
      n.facing_ul = $('p6Ul').value; n.facing_total = $('p6Tot').value; n.kendala = $('p6Kd').value;
      if (!P5.every(p => n[p[0]] === true || n[p[0]] === false)) { $('p6Err').textContent = 'Pilih Ya atau Tidak untuk semua P.'; return; }
      if (!/^\d+$/.test(n.facing_ul) || !/^\d+$/.test(n.facing_total) || C.sos(n.facing_ul, n.facing_total) == null) { $('p6Err').textContent = 'Facing tidak sah: total lebih dari 0 dan facing Unilever tidak lebih dari total.'; return; }
      if (!foto && !(v && v.file_id)) { $('p6Err').textContent = 'Ambil foto rak dulu. Foto wajib untuk setiap penilaian.'; return; }
      const catP = {}; Object.keys(n.catatan_p).forEach(x => { const t = String(n.catatan_p[x] || '').trim(); if (t) catP[x] = t; });
      const btn = $('p6Simpan'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        const r = await kirim(Object.assign({ action: 'simpanPenilaian', toko: S.toko, kategori: k, facing_ul: +n.facing_ul, facing_total: +n.facing_total, kendala: n.kendala, catatan: n.catatan, catatan_p: catP },
          Object.fromEntries(P5.map(p => [p[0], n[p[0]]])), foto ? { foto } : {}));
        if (r.error) { $('p6Err').textContent = r.message || ('Gagal: ' + r.error); btn.disabled = false; btn.textContent = 'Simpan'; return; }
        toast(kat.label + ': skor ' + r.skor + ' dari 6 tersimpan.');
        await muat(true);
        if (r.skor < 6) dlgNilai(k); else dlg.close();
      } catch (er) { $('p6Err').textContent = 'Tidak ada sinyal. Penilaian belum tersimpan, coba lagi.'; btn.disabled = false; btn.textContent = 'Simpan'; }
    };
    dlg.oninput = e => { if (e.target.dataset && e.target.dataset.pn) { n.catatan_p[e.target.dataset.pn] = e.target.value; return; } if (e.target.id === 'p6Ul' || e.target.id === 'p6Tot') { n.facing_ul = $('p6Ul').value; n.facing_total = $('p6Tot').value; $('p6Hasil').innerHTML = hasil(); } };
    dlg.onchange = async e => {
      if (e.target.id !== 'p6File' || !e.target.files[0]) return;
      n.facing_ul = $('p6Ul').value; n.facing_total = $('p6Tot').value; n.kendala = $('p6Kd').value;
      const lb = dlg.querySelector('.p6-foto'), lama = lb && lb.firstChild ? lb.firstChild.textContent : '';
      if (lb && lb.firstChild) lb.firstChild.textContent = 'Memproses foto…';
      try { foto = await window.MHKecil.kecilkan(e.target.files[0]); paint(); } catch (er) { if (lb && lb.firstChild) lb.firstChild.textContent = lama; $('p6Err').textContent = er.message || 'Foto tidak terbaca.'; }
    };
    if (!dlg.open) dlg.showModal();
  }

  /* ---- muat dan login ---- */
  function enter(d, code) {
    DATA = d; CODE = code; VER++;
    if (d.dts && d.dts.length) { if (!DT || !d.dts.some(x => x.kode === DT)) DT = d.dt.kode; $('dtSec').hidden = d.dts.length < 2; $('dtChips').innerHTML = d.dts.map(x => '<button type="button" data-dt="' + esc(x.kode) + '" aria-pressed="' + (x.kode === DT) + '">' + esc(x.nama || x.kode) + '</button>').join(''); }
    else { DT = d.dt.kode; $('dtSec').hidden = true; }
    window.MHBoot.done();
    $('loginScreen').hidden = true; $('appScreen').hidden = false;
    render();
  }
  const q = () => 'view=p6&code=' + encodeURIComponent(CODE) + (DT && DATA && DATA.dts ? '&dt=' + encodeURIComponent(DT) : '');
  async function muat(diam) {
    if (!diam) note('wait');
    try {
      const d = window.MHUtil.needObj(await ambil(q()));
      if (d.error || d.mode !== 'p6') throw new Error(d.message || d.error || 'balasan tidak dikenal');
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code: CODE, data: d })); } catch (e) { /* penuh / mode privat */ }
      enter(d, CODE); banner(''); note('done');
    } catch (err) { note('off'); banner('Gagal memperbarui (' + err.message + '). Ini data tersimpan.'); }
  }
  async function login(code, silent) {
    if (!FOTO_URL()) { problem('Penilaian 6P belum diaktifkan. Hubungi Deputy Account Manager.', silent, false); return false; }
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    CODE = code;
    let c = null; try { c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { /* rusak */ }
    if (silent && c && c.code === code && c.data && c.data.mode === 'p6') { try { enter(c.data, code); note('wait'); } catch (e) { DATA = null; } }
    try {
      const d = window.MHUtil.needObj(await ambil('view=p6&code=' + encodeURIComponent(code)));
      if (d.error === 'invalid_code') { problem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (d.error || d.mode !== 'p6') { if (DATA) { note('off'); banner('Gagal memperbarui (' + (d.message || d.error) + '), ini data tersimpan.'); return false; } problem('Server bermasalah: ' + (d.message || d.error || 'balasan tidak dikenal'), silent, false); return false; }
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ code, data: d })); localStorage.setItem(LS_CODE, code); } catch (e) { /* mode privat */ }
      enter(d, code); banner(''); note('done');
      return true;
    } catch (err) {
      if (DATA) { note('off'); banner('Gagal memperbarui, ini data tersimpan. Ketuk muat ulang untuk coba lagi.'); return false; }
      problem('Tidak bisa terhubung ke server (' + err.message + ').', silent, false);
      return false;
    }
  }

  document.addEventListener('click', e => {
    if (!DATA) return;
    const tk = e.target.closest('[data-toko]'); if (tk) { S.toko = S.toko === tk.dataset.toko ? '' : tk.dataset.toko; render(); if (S.toko) $('p6Kat').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    const kt = e.target.closest('[data-kat]'); if (kt) { dlgNilai(kt.dataset.kat); return; }
    const ig = e.target.closest('[data-ingat]'); if (ig) { const t = DATA.tugas.find(x => x.token === ig.dataset.ingat); if (t) salin(C.teksPengingat(pesanOf(t), linkTugas(t.token)), 'Pengingat disalin, tempel di WA'); return; }
    const ps = e.target.closest('[data-pesan]'); if (ps) { const t = DATA.tugas.find(x => x.token === ps.dataset.pesan); if (t) salin(C.teksTugas(pesanOf(t), linkTugas(t.token)), 'Pesan tugas disalin'); return; }
    const dt = e.target.closest('#dtChips [data-dt]'); if (dt) { DT = dt.dataset.dt; S.toko = ''; muat(); }
  });
  $('loginForm').addEventListener('submit', e => { e.preventDefault(); const code = $('codeInput').value.trim(); if (!code) { $('loginErr').textContent = 'Isi kode akses dulu.'; return; } $('loginErr').textContent = ''; login(code, false); });
  $('logoutBtn').addEventListener('click', () => { try { localStorage.removeItem(LS_CODE); localStorage.removeItem(CACHE_KEY); } catch (e) { /* mode privat */ } location.reload(); });
  let refreshing = false;
  $('refreshBtn').addEventListener('click', () => { if (refreshing) return; refreshing = true; const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin'); banner(''); muat().finally(() => { refreshing = false; }); });

  window.MHFresh.bind();
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch (e) { /* mode privat */ }
  if (saved) { $('codeInput').value = saved; login(saved, true); }
})();
