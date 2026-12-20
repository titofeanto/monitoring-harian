/* Penilaian 6P oleh akun DT (DSS, OM) di kartu toko Kunjungan Toko. Toko = kode Outlet Master, SKU = SKU KPI JJ (COTC = Product; NPD, Market Maker, Banded = Pack).
   Server: proyek foto (foto-server/P6.gs) lewat ctx.p6 (app.js). Hitungan murni di assets/p6-calc.js (kelompokSku, skuLolos, skorOf).
   Silang SKU dan isian disimpan di HP sebagai draft sampai tombol Simpan per kategori berhasil. Foto tidak masuk draft: dikirim bersama Simpan. */
(function () {
  const S = { data: null, load: '', err: '', ctx: null, open: new Set(), openK: new Set(), dr: {}, foto: {}, pesan: {}, tugas: {}, busy: '' };
  const tglIni = () => new URLSearchParams(location.search).get('tgl') || new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  const lsKey = () => 'mh_6p_' + (S.ctx && S.ctx.model.dt.kode) + '_' + tglIni();
  function muatDraft() { try { S.dr = JSON.parse(localStorage.getItem(lsKey()) || '{}') || {}; } catch (e) { S.dr = {}; } }
  function simpanDraft() { try { localStorage.setItem(lsKey(), JSON.stringify(S.dr)); } catch (e) { /* mode privat atau penuh */ } }
  const key = (toko, k) => toko + ':' + k;
  const draft = kk => S.dr[kk] || (S.dr[kk] = { sku: {}, n: {}, ul: '', tt: '', terisi: false });
  const P_YT = [['price', 'Price', 'Price tag benar di semua SKU di rak'], ['preposition', 'Preposition', 'Ada CTA, wobbler, atau komunikasi di rak'], ['promo', 'Promo', 'Promo berjalan terlihat pembeli']];

  function mulai(ctx) {
    S.ctx = ctx;
    if (!S.data && !S.load) {
      S.load = 'jalan'; muatDraft();
      ctx.p6.muat(tglIni()).then(d => { S.data = d; S.load = 'ok'; S.err = ''; if (S.ctx) S.ctx.repaint(); }).catch(e => { S.load = 'gagal'; S.err = String((e && e.message) || 'Gagal memuat'); if (S.ctx) S.ctx.repaint(); });
    }
  }
  const items = x => (window.MHTodoCalc ? window.MHTodoCalc.skuSemua(x) : []).map(i => ({ jenis: i.jenis, bp: i.bp, nama: i.nama }));
  const nilaiOf = (toko, k) => ((S.data && S.data.penilaian) || []).find(o => o.toko_id === toko && o.kategori === k) || null;

  /** Nilai efektif satu P: draft kalau sudah diubah, kalau tidak nilai tersimpan hari ini. */
  const nVal = (rec, d, p) => window.MHP6Calc.nilaiDraft(d.n[p], rec ? rec[p] : undefined);
  const kendOf = (rec, d) => window.MHP6Calc.nilaiDraft(d.kendala, rec ? rec.kendala : '');
  const skuSet = (rec, d, bukti) => d.terisi ? d.sku : Object.fromEntries(((rec && rec[bukti] && rec[bukti].ada) || []).map(b => [b, true]));

  function seg(p, v, label, cls) {
    return `<div class="st-seg two k6-yn" role="group" aria-label="${label}"><button type="button" data-k6n="${p}" data-v="1" aria-pressed="${v === true}">Ya</button><button type="button" data-k6n="${p}" data-v="0" aria-pressed="${v === false}">Tidak</button></div>`;
  }
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => iso ? +iso.slice(8, 10) + ' ' + BLN[+iso.slice(5, 7) - 1] : '';
  function infoBaris(M, bp) {
    const mo = S.ctx.model, STK = mo.kunjStok, i = window.MHKunjCalc.infoSku((mo.kunjBarcode || {})[bp], STK && STK[bp], !!STK);
    return `<small class="k6-i">${i.bc ? 'Barcode ' + M.esc(i.bc) : 'Barcode belum ada di Master Produk'}</small>` +
      (STK ? `<small class="k6-i">Stok DT ${M.esc(i.stok)} · Intransit ${M.esc(i.it)}${i.eta ? ', ETA ' + M.esc(tgl(i.eta)) : ''}</small>` : '');
  }
  function blokSku(M, p, label, desc, daftar, rec, d, bukti) {
    if (!daftar.length) {
      return `<div class="k6-p"><div class="k6-pt"><b>${label}</b><small>${M.esc(desc)}. Tidak ada daftar SKU KPI untuk kategori ini di toko ini</small></div>${seg(p, nVal(rec, d, p), label)}</div>`;
    }
    const set = skuSet(rec, d, bukti), r = window.MHP6Calc.skuLolos(daftar, Object.keys(set));
    const per = S.ctx.model.kunjStok ? '. Stok DT per ' + tgl(S.ctx.model.kunjStokTanggal) : '. Stok DT belum diupload';
    return `<div class="k6-p"><div class="k6-pt"><b>${label}</b><small>${M.esc(desc + per)}</small><em class="k6-n${r.lolos ? ' ok' : ''}">${r.ada} dari ${r.total}</em></div><div class="k6-sl">` +
      daftar.map(s => `<button type="button" class="td-i k6-sku" data-k6s="${M.esc(s.bp)}" aria-pressed="${!!set[s.bp]}"><span class="td-c"></span><span class="td-t">${M.esc(s.nama || s.bp)}${infoBaris(M, s.bp)}</span></button>`).join('') + '</div></div>';
  }
  function panelKategori(x, k, grp, M) {
    const kk = key(x.kode, k.k), rec = nilaiOf(x.kode, k.k), d = draft(kk), C = window.MHP6Calc;
    const ul = d.ul !== '' ? d.ul : rec ? String(rec.facing_ul) : '', tt = d.tt !== '' ? d.tt : rec ? String(rec.facing_total) : '';
    const sos = C.sos(ul, tt), kend = kendOf(rec, d);
    const foto = S.foto[kk] ? 'Foto siap dikirim' : rec && rec.file_id ? 'Foto hari ini sudah tersimpan' : 'Ambil foto rak';
    const kendOpts = '<option value="">Tanpa kendala</option>' + ((S.data.kendala) || []).map(o => `<option value="${M.esc(o.k)}"${kend === o.k ? ' selected' : ''}>${M.esc(o.label)}</option>`).join('');
    return blokSku(M, 'product', 'Product', 'OSA SKU COTC', grp.product, rec, d, 'sku_product') + blokSku(M, 'pack', 'Pack', 'OSA NPD, Market Maker, Banded', grp.pack, rec, d, 'sku_pack') +
      P_YT.map(p => `<div class="k6-p"><div class="k6-pt"><b>${p[1]}</b><small>${M.esc(p[2])}</small></div>${seg(p[0], nVal(rec, d, p[0]), p[1])}</div>`).join('') +
      `<div class="k6-p"><div class="k6-pt"><b>Placement</b><small>Facing Unilever dan total facing kategori${k.target != null ? ', target SOS ' + k.target + '%' : ''}</small>` +
      `<em class="k6-n${sos != null && k.target != null && sos >= k.target ? ' ok' : ''}" data-k6sos="${k.target == null ? '' : k.target}">${sos != null ? 'SOS ' + String(sos).replace('.', ',') + '%' : 'SOS -'}</em></div>` +
      `<div class="k6-f"><label>Facing Unilever<input type="text" inputmode="numeric" data-k6f="ul" value="${M.esc(ul)}" autocomplete="off"></label><label>Total facing<input type="text" inputmode="numeric" data-k6f="tt" value="${M.esc(tt)}" autocomplete="off"></label></div></div>` +
      `<div class="k6-p"><label class="k6-lb">Kendala<select data-k6kend>${kendOpts}</select></label></div>` +
      `<div class="k6-p"><label class="btn plain k6-ft">${foto}<input type="file" accept="image/*" capture="environment" data-k6foto hidden></label></div>` +
      `<p class="lg-err k6-e" role="alert">${M.esc(S.pesan[kk] || '')}</p>` +
      `<button type="button" class="btn main k6-sv" data-k6save${S.busy === kk ? ' disabled' : ''}>${S.busy === kk ? 'Menyimpan…' : rec ? 'Simpan perubahan' : 'Simpan penilaian'}</button>` +
      (rec ? `<p class="k6-ok">Tersimpan hari ini, skor ${rec.skor} dari 6</p>` + (rec.skor < 6 ? tugasForm(x, k, kk, M) : '') : '');
  }
  function tugasForm(x, k, kk, M) {
    const ada = ((S.data && S.data.tugas) || []).find(o => o.toko_id === x.kode && o.kategori === k.k && o.token);
    if (ada) return `<div class="k6-tg"><p class="k6-ok">Tugas sudah ada untuk ${M.esc(ada.penerima_nama)}, ${M.esc(ada.status || 'baru')}</p><button type="button" class="btn plain" data-k6salin="${M.esc(new URL('tugas.html?t=' + encodeURIComponent(ada.token), location.href).href)}">Salin link tugas</button></div>`;
    const t = S.tugas[kk] || {};
    if (t.link) return `<div class="k6-tg"><p class="k6-ok">Tugas dibuat untuk ${M.esc(t.nama)}</p><button type="button" class="btn plain" data-k6salin="${M.esc(t.link)}">Salin link tugas</button></div>`;
    return `<details class="k6-tgd" data-k6o="tg:${M.esc(kk)}"${S.openK.has('tg:' + kk) ? ' open' : ''}><summary>Buat tugas perombakan</summary><div class="k6-tg"><div class="st-seg two" role="group" aria-label="Penerima"><button type="button" data-k6pj="salesman" aria-pressed="${t.jenis !== 'sba'}">Salesman</button><button type="button" data-k6pj="sba" aria-pressed="${t.jenis === 'sba'}">SBA</button></div>` +
      `<label class="k6-lb">Nama penerima<input type="text" data-k6pn value="${M.esc(t.nama || '')}" autocomplete="off"></label><p class="lg-err k6-e" role="alert">${M.esc(t.err || '')}</p><button type="button" class="btn main" data-k6tugas>Buat tugas</button></div></details>`;
  }
  /** Galat gambar satu kategori tidak boleh menjatuhkan seluruh daftar toko. */
  const aman = (f, M) => { try { return f(); } catch (e) { return `<p class="td-miss">Penilaian kategori ini gagal ditampilkan: ${M.esc(String((e && e.message) || e))}</p>`; } };
  /** Satu bagian terlipat di kartu toko. ctx = CTX Kunjungan (M, model, p6, repaint). */
  function html(x, ctx) {
    mulai(ctx);
    const M = ctx.M, buka = S.open.has(x.kode);
    let ringkas = '', isi = '';
    if (S.load === 'ok') {
      const aktif = (S.data.kategori || []), n = aktif.filter(k => nilaiOf(x.kode, k.k)).length;
      ringkas = `${n} dari ${aktif.length} kategori dinilai hari ini`;
      if (buka) {
        const g = window.MHP6Calc.kelompokSku(items(x), S.data.peta, ctx.model.bpKunciPeta);
        isi = aktif.map(k => {
          const grp = g.kategori[k.k] || { product: [], pack: [] }, rec = nilaiOf(x.kode, k.k), kk = key(x.kode, k.k), bk = S.openK.has(kk);
          const jml = grp.product.length + grp.pack.length;
          return `<details class="k6-k" data-k6k="${M.esc(kk)}"${bk ? ' open' : ''}><summary><span>${M.esc(k.label)}</span><em>${rec ? 'skor ' + rec.skor + ' dari 6' : jml ? jml + ' SKU' : 'belum dinilai'}</em></summary>${bk ? aman(() => panelKategori(x, k, grp, M), M) : ''}</details>`;
        }).join('') + (g.tanpa.length ? `<details class="k6-tanpa" data-k6o="tn:${M.esc(x.kode)}"${S.openK.has('tn:' + x.kode) ? ' open' : ''}><summary>${M.idn.format(g.tanpa.length)} SKU KPI belum terpetakan ke kategori 6P</summary><ul class="kj-l">${g.tanpa.map(s => `<li>${M.esc(s.nama || s.bp)}</li>`).join('')}</ul></details>` : '');
      }
    } else if (S.load === 'gagal') { ringkas = 'gagal dimuat'; isi = `<p class="td-miss">${M.esc(S.err)}</p><button type="button" class="btn plain" data-k6retry>Coba lagi</button>`; }
    else ringkas = 'memuat…';
    return `<details class="k6" data-k6="${M.esc(x.kode)}"${buka ? ' open' : ''}><summary><span>Penilaian 6P</span><em>${M.esc(ringkas)}</em></summary>${buka ? isi : ''}</details>`;
  }

  /* ---- interaksi ---- */
  const dari = el => { const k = el.closest('[data-k6k]'); return k ? k.dataset.k6k : ''; };
  const tokoDari = kk => kk.split(':')[0];
  const repaint = () => { if (S.ctx) S.ctx.repaint(); };
  document.addEventListener('toggle', e => {
    const d = e.target; if (!S.ctx || !d.classList) return;
    if (d.dataset && d.dataset.k6o) { if (d.open) S.openK.add(d.dataset.k6o); else S.openK.delete(d.dataset.k6o); return; }
    const him = d.classList.contains('k6') ? [S.open, d.dataset.k6] : d.classList.contains('k6-k') ? [S.openK, d.dataset.k6k] : null;
    if (!him) return;
    const ada = him[0].has(him[1]);
    if (d.open && !ada) { him[0].add(him[1]); repaint(); }   // buka: isi digambar; atribut open yang dipasang saat gambar ulang tidak memicu lagi
    else if (!d.open && ada) him[0].delete(him[1]);
  }, true);
  async function simpan(kk, x) {
    const ctx = S.ctx, M = ctx.M, C = window.MHP6Calc, k = S.data.kategori.find(o => o.k === kk.split(':')[1]), rec = nilaiOf(x.kode, k.k), d = draft(kk);
    const g = C.kelompokSku(items(x), S.data.peta, ctx.model.bpKunciPeta), grp = g.kategori[k.k] || { product: [], pack: [] };
    const body = { toko: x.kode, kategori: k.k, kendala: kendOf(rec, d) };
    const set = b => skuSet(rec, d, b);
    ['product', 'pack'].forEach(p => {
      const daftar = grp[p], b = p === 'product' ? 'sku_product' : 'sku_pack';
      if (daftar.length) { const r = C.skuLolos(daftar, Object.keys(set(b))); body[p] = r.lolos === true; body[b] = { ada: daftar.filter(s => set(b)[s.bp]).map(s => s.bp), total: daftar.length }; }
      else body[p] = nVal(rec, d, p);
    });
    P_YT.forEach(p => { body[p[0]] = nVal(rec, d, p[0]); });
    const ul = d.ul !== '' ? d.ul : rec ? String(rec.facing_ul) : '', tt = d.tt !== '' ? d.tt : rec ? String(rec.facing_total) : '';
    if (!['product', 'pack'].concat(P_YT.map(p => p[0])).every(p => typeof body[p] === 'boolean')) { S.pesan[kk] = 'Isi Ya atau Tidak untuk semua P.'; repaint(); return; }
    if (S.foto[kk]) body.foto = S.foto[kk]; else if (!(rec && rec.file_id)) { S.pesan[kk] = 'Foto rak wajib untuk setiap penilaian.'; repaint(); return; }
    if (!/^\d+$/.test(ul) || !/^\d+$/.test(tt) || C.sos(ul, tt) == null) { S.pesan[kk] = 'Isi facing: total harus lebih dari 0 dan facing Unilever tidak lebih dari total.'; repaint(); return; }
    body.facing_ul = +ul; body.facing_total = +tt;
    S.busy = kk; S.pesan[kk] = ''; repaint();
    try {
      await ctx.p6.kirim(body);
      S.data = await ctx.p6.muat(tglIni());
      delete S.dr[kk]; delete S.foto[kk]; simpanDraft();
    } catch (e) { S.pesan[kk] = String((e && e.message) || 'Gagal menyimpan. Cek sinyal lalu coba lagi.'); }
    S.busy = ''; repaint();
  }
  const tokoOf = kode => ((S.ctx && S.ctx.d.kunj) || []).find(t => t.kode === kode);
  document.addEventListener('click', async e => {
    if (!S.ctx || !S.ctx.el.contains(e.target)) return;
    const b = e.target.closest('button'); if (!b) return;
    const kk = dari(b);
    if (b.dataset.k6retry !== undefined) { S.load = ''; S.data = null; repaint(); return; }
    if (b.dataset.k6s !== undefined) {
      const x = tokoOf(tokoDari(kk)), k = kk.split(':')[1], d = draft(kk), rec = nilaiOf(x.kode, k);
      if (!d.terisi) { d.sku = Object.assign({}, skuSet(rec, d, 'sku_product'), skuSet(rec, d, 'sku_pack')); d.terisi = true; }
      if (d.sku[b.dataset.k6s]) delete d.sku[b.dataset.k6s]; else d.sku[b.dataset.k6s] = true;
      simpanDraft(); repaint(); return;
    }
    if (b.dataset.k6n) { draft(kk).n[b.dataset.k6n] = b.dataset.v === '1'; simpanDraft(); repaint(); return; }
    if (b.dataset.k6save !== undefined) { await simpan(kk, tokoOf(tokoDari(kk))); return; }
    if (b.dataset.k6salin) { try { await navigator.clipboard.writeText(b.dataset.k6salin); } catch (er) { /* browser menolak */ } return; }
    if (b.dataset.k6pj) { const t = S.tugas[kk] = S.tugas[kk] || {}; t.jenis = b.dataset.k6pj; repaint(); return; }
    if (b.dataset.k6tugas !== undefined) {
      const t = S.tugas[kk] = S.tugas[kk] || {}, k = kk.split(':')[1], nama = String(t.nama || '').trim();
      if (!nama) { t.err = 'Tulis nama penerima.'; repaint(); return; }
      try {
        const r = await S.ctx.p6.tugas({ toko: tokoDari(kk), kategori: k, penerima_jenis: t.jenis === 'sba' ? 'sba' : 'salesman', penerima_nama: nama });
        t.link = new URL('tugas.html?t=' + encodeURIComponent(r.token), location.href).href; t.err = '';
      } catch (er) { t.err = String((er && er.message) || 'Gagal membuat tugas.'); }
      repaint();
    }
  });
  document.addEventListener('input', e => {
    if (!S.ctx || !S.ctx.el.contains(e.target)) return;
    const t = e.target, kk = dari(t);
    if (t.dataset.k6f) {
      const v = draft(kk)[t.dataset.k6f] = t.value.replace(/\D/g, '').slice(0, 4); simpanDraft();
      if (t.value !== v) t.value = v;
      const blok = t.closest('.k6-p'), em = blok && blok.querySelector('[data-k6sos]');
      if (em) {   // SOS dihitung di tempat: gambar ulang daftar akan menutup keyboard HP
        const f = n => { const i = blok.querySelector('[data-k6f="' + n + '"]'); return i ? i.value : ''; }, sos = window.MHP6Calc.sos(f('ul'), f('tt')), tg = em.dataset.k6sos;
        em.textContent = sos != null ? 'SOS ' + String(sos).replace('.', ',') + '%' : 'SOS -';
        em.classList.toggle('ok', sos != null && tg !== '' && sos >= +tg);
      }
    }
    else if (t.dataset.k6pn !== undefined) { (S.tugas[kk] = S.tugas[kk] || {}).nama = t.value; }
  });
  document.addEventListener('change', async e => {
    if (!S.ctx || !S.ctx.el.contains(e.target)) return;
    const t = e.target, kk = dari(t);
    if (t.dataset.k6kend !== undefined) { draft(kk).kendala = t.value; simpanDraft(); return; }
    if (t.dataset.k6foto !== undefined) {
      const f = t.files && t.files[0]; t.value = '';
      if (!f || !window.MHKecil) return;
      try { S.foto[kk] = await window.MHKecil.kecilkan(f); S.pesan[kk] = ''; } catch (er) { S.pesan[kk] = String((er && er.message) || 'Foto gagal diproses.'); }
      repaint();
    }
  });
  window.MHKunj6P = { html, _state: S };
})();
