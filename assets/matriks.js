/* Tab Matriks SKU KPI (index.html#matriks): satu flag per tabel, baris = toko, kolom = SKU. Hitungan di assets/matriks-calc.js (d.kunj tiap DSR).
   Kolom nama toko dan baris judul SKU tetap saat digeser. Semua teks dari Sheet lewat esc(). */
(function () {
  const X = window.MHMatriks, HARI = { Monday: 'Senin', Tuesday: 'Selasa', Wednesday: 'Rabu', Thursday: 'Kamis', Friday: 'Jumat', Saturday: 'Sabtu', Sunday: 'Minggu' };
  const BLN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? (+m[3]) + ' ' + BLN[+m[2]] + ' ' + m[1] : ''; };
  const nf = new Intl.NumberFormat('id-ID');
  const BU_LABEL = { FO: 'Foods', HC: 'Home Care', PC: 'Personal Care', BW: 'Beauty & Wellbeing', IC: 'Ice Cream' };
  const buLabel = v => BU_LABEL[String(v).toUpperCase()] || String(v || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  const MX = { j: '', isi: 'cek', sm: '', ch: '', q: '', kurang: false, urut: 'kurang', bp: '', limit: 60, info: '', key: '', bu: new Set(), cat: new Set(), sku: new Set(), sl: {}, slq: {} };
  let CTX = null, LAST = null;

  const bln = ym => BLN[+ym.slice(5, 7)];
  const isiCell = (c, isi) => {
    if (!c) return '';   // SKU tidak ada di daftar toko itu: sel abu bergaris tanpa tanda
    if (c.lalu) return '<span class="mx-lalu">' + bln(c.lalu) + '</span>';
    if (isi === 'qty') return c.qty ? nf.format(c.qty) : '<span class="mx-z">0</span>';
    if (isi === 'pct') return c.pct != null ? Math.round(c.pct * 100) + '%' : c.st === 'tercapai' ? '✓' : '<span class="mx-z">○</span>';
    return c.st === 'tercapai' ? '✓' : c.st === 'masuk' ? '◐' : '<span class="mx-z">○</span>';
  };
  const CLS = { tercapai: 't', masuk: 'm', belum: 'b' };
  const sel = (c, isi) => !c ? null : { st: c.st, t: c.lalu ? bln(c.lalu) : isi === 'qty' ? nf.format(c.qty || 0) : isi === 'pct' ? (c.pct != null ? Math.round(c.pct * 100) + '%' : c.st === 'tercapai' ? '✓' : '○') : c.st === 'tercapai' ? '✓' : c.st === 'masuk' ? '◐' : '○' };
  // Stok DT dan intransit satu SKU (karton) dari model.kunjStok; null bila stok DT belum diunggah.
  const stokOf = bp => {
    const st = CTX.model.kunjStok && CTX.model.kunjStok[bp]; if (!st) return null;
    return { ada: st.ada, ctn: st.skus.reduce((a, z) => a + z.ctn, 0), it: st.itCtn || 0, eta: st.itEta || '', ship: st.itShip || [], rinci: st.rinci || [] };
  };
  const k1 = v => CTX.M.idn1.format(v);
  // Data yang dipakai flag aktif. Banded dihitung per kuartal: bulan tertutup dari trend per outlet, bulan berjalan dari extract.
  function periode() {
    const { model } = CTX, t = model.kunjTanggal, ym = t.slice(0, 7), now = bln(ym) + ' ' + ym.slice(0, 4);
    const lalu = MX.j === 'BANDED' ? window.MHKunjCalc.kuartalSebelum(ym) : [];
    if (!lalu.length) return (MX.j === 'BANDED' ? 'Kuartal mulai ' : 'Bulan ') + now + ' · extract s.d. ' + tgl(t);
    const ada = lalu.filter(b => (model.kunjTrend || []).indexOf(b) >= 0), kosong = lalu.filter(b => ada.indexOf(b) < 0);
    return 'Kuartal ' + bln(lalu[0]) + '–' + bln(window.MHKunjCalc.geserBulan(lalu[0], 2)) + ' ' + ym.slice(0, 4) +
      (ada.length ? ' · ' + ada.map(bln).join(', ') + ' dari trend per outlet' : '') + ' · ' + bln(ym) + ' dari extract s.d. ' + tgl(t) +
      (kosong.length ? ' · data ' + kosong.map(bln).join(', ') + ' belum ada' : '');
  }
  const ketBulan = () => MX.j === 'BANDED' && window.MHKunjCalc.kuartalSebelum(CTX.model.kunjTanggal.slice(0, 7)).length ? '✓ beli ' + bln(CTX.model.kunjTanggal.slice(0, 7)) + ' · nama bulan = terakhir beli di bulan itu' : '';
  // Isi gambar mengikuti saringan yang sedang aktif, bukan hanya baris yang sudah ditampilkan di layar.
  function spesGambar() {
    const { model } = CTX, m = LAST, flag = X.flagTersedia(model.dsrList).find(f => f.j === MX.j), saring = [];
    if (MX.ch) saring.push('Channel ' + MX.ch); if (MX.sm) saring.push('Salesman ' + MX.sm); if (MX.q) saring.push('Cari "' + MX.q + '"'); if (MX.kurang) saring.push('Hanya yang masih kurang');
    ['bu', 'cat', 'sku'].forEach(k => { if (MX[k].size) saring.push({ bu: 'Divisi', cat: 'Category', sku: 'SKU' }[k] + ' ' + MX[k].size + ' dipilih'); });
    return {
      judul: 'Matriks SKU KPI' + (flag ? ' · ' + flag.label : ''),
      sub: [(model.dt.nama || model.dt.kode) + ' · ' + nf.format(m.tokos.length) + ' toko, ' + nf.format(m.skus.length) + ' SKU', periode()].concat(saring.length ? [saring.join(' · ')] : []),
      skus: m.skus.map(k => { const z = stokOf(k.bp); return { nama: k.nama, sudah: k.sudah, punya: k.punya, stok: z ? k1(z.ctn) : null, it: z && z.it > 0 ? k1(z.it) : '' }; }),
      tokos: m.tokos.map(t => ({ nama: t.nama, info: [t.sm, HARI[t.pjp] || t.pjp].filter(Boolean).join(' · '), sel: m.skus.map(k => sel(t.sel[k.bp], MX.isi)), total: t.tercapai + '/' + t.n, ok: !t.missing })),
      ket: ['✓ tercapai · ◐ sudah masuk, di bawah target · ○ belum beli · sel abu bergaris: SKU tidak ada di daftar toko', 'Isi sel: ' + ({ cek: 'centang', qty: 'qty (pcs)', pct: 'persen target' }[MX.isi]) + ' · Jml = SKU tercapai dari daftar toko' + (ketBulan() ? ' · ' + ketBulan() : '')]
    };
  }
  const namaFile = () => 'matriks-sku-kpi-' + String(CTX.model.dt.nama || CTX.model.dt.kode).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + (CTX.model.kunjTanggal || 'data') + '.png';
  const PESAN = (r) => r.hasil === 'salin' ? 'Gambar disalin. Tempel dengan Ctrl+V di WhatsApp Web' : r.hasil === 'unduh' ? (r.n > 1 ? r.n + ' gambar diunduh, lampirkan semuanya di WA' : 'Gambar diunduh, lampirkan di WA') : '';
  async function bagikan(mode) {
    if (!LAST || !LAST.tokos.length || !window.MHMatriksImg) { CTX.toast('Belum ada tabel untuk dibuat gambar'); return; }
    try { const r = await window.MHMatriksImg.kirim(spesGambar(), namaFile(), mode); const t = PESAN(r); if (t) CTX.toast(t); }
    catch (e) { CTX.toast('Gambar gagal dibuat'); }
  }

  // Rincian satu SKU: lembar bawah (ketuk judul) dan kartu melayang (hover di laptop). Kode SKU dengan stok DT, lalu tiap nomor intransit beserta kode SKU di dalamnya.
  function infoSku(sk, tutup) {
    const esc = CTX.M.esc, z = stokOf(sk.bp);
    const baris = (kiri, v, redup) => '<li' + (redup ? ' class="mx-nol"' : '') + '><code>' + esc(kiri) + '</code><b>' + k1(v) + '</b></li>';
    const bagian = (judul, total, kelas) => '<h4><span>' + judul + '</span><b class="' + kelas + '">' + total + '</b></h4>';
    const kepala = '<header><h3>' + esc(sk.nama) + '</h3>' + (tutup ? '<button type="button" class="btn plain" data-mxtutup="1">Tutup</button>' : '') +
      '<p>' + esc([sk.bu ? buLabel(sk.bu) : '', nf.format(sk.sudah) + ' dari ' + nf.format(sk.punya) + ' toko sudah beli'].filter(Boolean).join(' · ')) + '</p></header>';
    let isi = '<p>Stok DT belum diunggah</p>';
    if (z) {
      const ada = z.rinci.filter(c => c.ctn > 0);
      isi = bagian('Stok DT', k1(z.ctn) + ' karton', z.ada ? '' : 'mx-no') +
        '<ul>' + (ada.length ? ada : z.rinci).map(c => baris(c.sku, c.ctn, !(c.ctn > 0))).join('') + '</ul>' +
        bagian('Intransit', z.it > 0 ? k1(z.it) + ' karton' : 'Tidak ada', z.it > 0 ? 'mx-ok' : '') +
        z.ship.map(h => '<div class="mx-ship"><p><span>No. ' + esc(h.no) + '</span><span>ETA ' + esc(h.eta ? tgl(h.eta) : 'belum ada') + '</span></p><ul>' + z.rinci.filter(c => c.it[h.no]).map(c => baris(c.sku, c.it[h.no])).join('') + '</ul></div>').join('');
    }
    return '<div class="mx-info' + (tutup ? ' mx-sheet' : '') + '" role="region" aria-label="Info SKU">' + kepala + isi + '</div>';
  }
  let POP = null;
  const tutupPop = () => { if (POP) { POP.remove(); POP = null; } };
  function bukaPop(btn) {
    const sk = LAST && LAST.skus.find(x => x.bp === btn.dataset.mxsku); if (!sk) return;
    tutupPop();
    const d = document.createElement('div'); d.innerHTML = infoSku(sk); POP = d.firstChild; POP.classList.add('mx-pop'); POP.dataset.bp = sk.bp; document.body.appendChild(POP);
    const r = btn.getBoundingClientRect(), w = POP.offsetWidth, h = POP.offsetHeight;
    POP.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    POP.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - h - 8)) + 'px';
  }

  function tabel() {
    const { M, model } = CTX, esc = M.esc, box = CTX.el.querySelector('#mxTbl');
    const m = LAST = X.susun(model.dsrList, MX.j, { sm: MX.sm, ch: MX.ch, q: MX.q, kurang: MX.kurang, bu: [...MX.bu], cat: [...MX.cat], sku: [...MX.sku] }, { urut: MX.urut, bp: MX.bp });
    if (MX.bp && !m.skus.some(s => s.bp === MX.bp)) {
      MX.bp = MX.info = '';
      MX.urut = 'kurang';
    }
    const count = [MX.sm,MX.ch,MX.bu.size,MX.cat.size,MX.sku.size,MX.kurang].filter(Boolean).length;
    CTX.el.querySelector('#mxCount').textContent = count ? count+' aktif' : '';
    CTX.el.querySelector('#mxPer').textContent = periode();
    const kb = CTX.el.querySelector('#mxKetBln'); if (kb) kb.innerHTML = ketBulan() ? '<br>' + esc(ketBulan()) : '';
    CTX.el.querySelector('#mxMeta').textContent = nf.format(m.tokos.length) + ' toko, ' + nf.format(m.skus.length) + ' SKU';
    CTX.el.querySelector('.lap-act').hidden = !m.tokos.length;
    if (!m.tokos.length) { box.innerHTML = '<p class="empty">' + (MX.kurang && m.matched ? 'Semua toko pada saringan ini sudah tercapai.' : 'Tidak ada toko pada saringan ini.') + '</p>'; return; }
    const bagian = Math.ceil(m.skus.length / window.MHMatriksImg.SKU_MAX) * Math.ceil(m.tokos.length / window.MHMatriksImg.BARIS_MAX), bt = CTX.el.querySelector('[data-mxbagi]');
    if (bt) bt.textContent = bagian > 1 ? 'Bagikan ' + bagian + ' gambar' : 'Bagikan gambar';
    const show = m.tokos.slice(0, MX.limit);
    const angka = k => { const z = stokOf(k.bp); return z ? ['<small class="' + (z.ada ? '' : 'mx-no') + '">' + k1(z.ctn) + '</small>', '<small class="' + (z.it > 0 ? 'mx-ok' : '') + '">' + (z.it > 0 ? k1(z.it) : '-') + '</small>'].join('') : '<small>-</small><small>-</small>'; };
    const head = '<tr><th class="mx-n" scope="col"><span>Toko beli</span><span>Stok DT (ktn)</span><span>Intransit (ktn)</span></th>' + m.skus.map((s, i) => '<th class="mx-k" scope="col" style="z-index:' + (10 + m.skus.length - i) + '"><button type="button" data-mxsku="' + esc(s.bp) + '" aria-pressed="' + (MX.urut === 'sku' && MX.bp === s.bp) + '" aria-label="' + esc(s.nama) + '. Info stok dan urutkan"><span>' + esc(s.nama) + '</span></button><div><small>' + nf.format(s.sudah) + '/' + nf.format(s.punya) + '</small>' + angka(s) + '</div></th>').join('') + '<th class="mx-t" scope="col">Jml</th></tr>';
    const body = show.map(t => '<tr><th class="mx-n" scope="row"><b>' + esc(t.nama) + '</b><small>' + esc([t.sm, HARI[t.pjp] || t.pjp].filter(Boolean).join(' · ')) + '</small></th>' +
      m.skus.map(s => { const c = t.sel[s.bp]; return '<td class="mx-c ' + (c ? CLS[c.st] : 'x') + '">' + isiCell(c, MX.isi) + '</td>'; }).join('') + '<td class="mx-t' + (t.missing ? '' : ' ok') + '">' + t.tercapai + '/' + t.n + '</td></tr>').join('');
    const sk = m.skus.find(x => x.bp === MX.info), info = sk ? infoSku(sk, true) : '';
    tutupPop();
    box.innerHTML = '<div class="mx-sc"><table class="mx"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' +
      (m.tokos.length > MX.limit ? '<button type="button" class="btn plain more" data-mxmore="1">Tampilkan lebih banyak (' + nf.format(m.tokos.length - MX.limit) + ' lagi)</button>' : '') + info;
  }

  function render(el, ctx) {
    const { M, model } = ctx, esc = M.esc;
    CTX = Object.assign({}, ctx, { el });
    const flags = X.flagTersedia(model.dsrList);
    if (!model.kunjTanggal || !flags.length) {
      el.innerHTML = '<section class="card"><div class="empty">' + (!model.kunjTanggal ? 'Belum ada data extract bulan ini. Upload Extract DMS lalu muat ulang.' : 'Daftar SKU KPI untuk toko di DT ini belum ada. Upload SKU KPI di halaman Upload data.') + '</div></section>'; return;
    }
    const key = [model.dt.kode, model.periode, ...model.dsrList.map(d=>d.kode)].join('|');
    if (MX.key !== key) { Object.assign(MX, { j: '', sm: '', ch: '', q: '', kurang: false, urut: 'kurang', bp: '', info: '', limit: 60, key }); MX.bu.clear(); MX.cat.clear(); MX.sku.clear(); }
    if (!flags.some(f => f.j === MX.j)) MX.j = flags[0].j;
    const pil = X.pilihan(model.dsrList, MX.j);
    if (MX.sm && pil.sm.indexOf(MX.sm) < 0) MX.sm = ''; if (MX.ch && pil.ch.indexOf(MX.ch) < 0) MX.ch = '';
    const opt = (v, l, cur) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(l) + '</option>';
    el.innerHTML = '<section class="card mx-top"><div class="chips" id="mxFlag" role="group" aria-label="Flag SKU KPI (satu flag per tabel)">' + flags.map(f => '<button type="button" data-mxj="' + f.j + '" aria-pressed="' + (f.j === MX.j) + '">' + esc(f.label) + ' <b>' + nf.format(f.skus) + '</b></button>').join('') + '</div>' +
      '<label class="sbox"><input type="search" id="mxQ" placeholder="Cari nama toko atau kode" autocomplete="off" aria-label="Cari toko" value="' + esc(MX.q) + '"></label>' +
      '<details class="mx-options"'+(MX.options?' open':'')+'><summary>Filter dan urutan <span id="mxCount"></span><span id="mxMeta"></span></summary><div class="mx-sel">' +
      '<label class="sortsel">Isi <select id="mxIsi" aria-label="Isi sel">' + opt('cek', 'Centang', MX.isi) + opt('qty', 'Qty (pcs)', MX.isi) + opt('pct', 'Persen target', MX.isi) + '</select></label>' +
      (pil.ch.length > 1 ? '<label class="sortsel">Channel <select id="mxCh" aria-label="Filter channel">' + opt('', 'Semua', MX.ch) + pil.ch.map(c => opt(c, c, MX.ch)).join('') + '</select></label>' : '') +
      (pil.sm.length > 1 ? '<label class="sortsel">Salesman <select id="mxSm" aria-label="Filter salesman">' + opt('', 'Semua', MX.sm) + pil.sm.map(c => opt(c, c, MX.sm)).join('') + '</select></label>' : '') +
      '<label class="sortsel">Urut <select id="mxUrut" aria-label="Urutkan toko">' + opt('kurang', 'Paling kurang', MX.urut === 'sku' ? 'kurang' : MX.urut) + opt('nama', 'Nama A-Z', MX.urut) + '</select></label></div>' +
      '<div class="po-fbar" id="mxSl"></div>' +
      '<label class="td-sh"><input type="checkbox" id="mxKur"' + (MX.kurang ? ' checked' : '') + '><span>Hanya toko yang masih kurang</span></label></details>' +
      '<p class="hint" id="mxPer"></p>' +
      '<div class="lap-act"><button type="button" class="btn main" data-mxbagi="1">Bagikan gambar</button><button type="button" class="btn plain" data-mxunduh="1">Unduh</button></div></section>' +
      '<section class="card mx-card"><div id="mxTbl"></div>' +
      '<p class="hint mx-leg">✓ tercapai · ◐ di bawah target · ○ belum beli · bergaris: tidak ada di daftar toko<br>Ketuk judul SKU untuk rincian stok<span id="mxKetBln"></span></p></section>';
    el.querySelector('.mx-options').ontoggle = e => { MX.options = e.target.open; };
    const buItems = () => pil.bu.map(b => ({ v: b, t: buLabel(b) }));
    const catItems = () => pil.cat.map(c => ({ v: c, t: c }));
    const skuOk = x => (!MX.bu.size || MX.bu.has(x.bu)) && (!MX.cat.size || MX.cat.has(x.cat));
    const skuItems = () => pil.sku.filter(skuOk).map(x => ({ v: x.bp, t: x.nama, s: [x.bu ? buLabel(x.bu) : '', x.cat].filter(Boolean).join(' · ') }));
    const slRender = () => {
      MX.sku.forEach(v => { if (!pil.sku.some(x => x.bp === v && skuOk(x))) MX.sku.delete(v); });   // SKU terpilih yang keluar dari divisi atau category dilepas
      el.querySelector('#mxSl').innerHTML = (pil.bu.length > 1 ? window.MHSlicer.html({ id: 'bu', label: 'Divisi', items: buItems(), sel: MX.bu, open: MX.sl.bu, q: MX.slq.bu }) : '') +
        (pil.cat.length > 1 ? window.MHSlicer.html({ id: 'cat', label: 'Category', items: catItems(), sel: MX.cat, open: MX.sl.cat, q: MX.slq.cat }) : '') +
        (pil.sku.length > 1 ? window.MHSlicer.html({ id: 'sku', label: 'SKU', items: skuItems(), sel: MX.sku, open: MX.sl.sku, q: MX.slq.sku }) : '');
    };
    slRender();
    window.MHSlicer.bind(el.querySelector('#mxSl'), { sel: k => MX[k], items: k => k === 'bu' ? buItems() : k === 'cat' ? catItems() : skuItems(), open: MX.sl, q: MX.slq, change: () => { MX.limit = 60; slRender(); tabel(); } });
    tabel();
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.mxj) { MX.j = b.dataset.mxj; MX.sm = ''; MX.ch = ''; MX.bp = ''; MX.info = ''; MX.bu.clear(); MX.cat.clear(); MX.sku.clear(); if (MX.urut === 'sku') MX.urut = 'kurang'; MX.limit = 60; render(el, CTX); }
      else if (b.dataset.mxsku) { if (MX.urut === 'sku' && MX.bp === b.dataset.mxsku) { MX.urut = 'kurang'; MX.bp = ''; MX.info = ''; } else { MX.urut = 'sku'; MX.bp = MX.info = b.dataset.mxsku; tutupPop(); } MX.limit = 60; tabel(); }
      else if (b.dataset.mxtutup) { MX.info = ''; tabel(); }
      else if (b.dataset.mxbagi) bagikan('bagikan');
      else if (b.dataset.mxunduh) bagikan('unduh');
      else if (b.dataset.mxmore) { MX.limit += 60; tabel(); }
    };
    const bisaHover = window.matchMedia && matchMedia('(hover: hover)').matches;
    el.onmouseover = e => { const b = bisaHover && !MX.info && e.target.closest('button[data-mxsku]'); if (b && !(POP && POP.dataset.bp === b.dataset.mxsku)) bukaPop(b); };
    el.onmouseout = e => { const b = e.target.closest('button[data-mxsku]'); if (b && !b.contains(e.relatedTarget)) tutupPop(); };
    el.addEventListener('scroll', tutupPop, true); window.addEventListener('hashchange', tutupPop);
    el.onchange = e => {
      const id = e.target.id;
      if (id === 'mxIsi') MX.isi = e.target.value; else if (id === 'mxCh') MX.ch = e.target.value; else if (id === 'mxSm') MX.sm = e.target.value;
      else if (id === 'mxUrut') { MX.urut = e.target.value; MX.bp = ''; } else if (id === 'mxKur') MX.kurang = e.target.checked; else return;
      MX.limit = 60; tabel();
    };
    el.oninput = e => { if (e.target.id === 'mxQ') { MX.q = e.target.value; MX.limit = 60; tabel(); } };
  }
  window.MHMatriksUi = { render, spesGambar };
})();
