/* Halaman Kunjungan Toko (index.html#kunj). Hitungan di assets/kunjungan-calc.js lewat buildModel (d.kunj).
   Pola sama dengan Weekly FOP: ringkasan tile, cari + chip filter (bawaan = yang perlu ditindak), kartu .rk per toko.
   Rincian SKU yang belum masuk ada di <details> per toko supaya daftar tetap ringkas di HP. */
(function () {
  const ICON = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', warn: '<path d="M12 4l9 16H3L12 4z"/><path d="M12 10v4M12 17h.01"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => iso ? +iso.slice(8, 10) + ' ' + BLN[+iso.slice(5, 7) - 1] : '';
  const STATUS = {
    gagal: ['neg', 'down', 'Target 3 minggu tidak terkejar bulan ini'],
    kritis: ['warn', 'warn', 'Harus order di setiap minggu yang tersisa'],
    kejar: ['warn', 'warn', 'Kejar order minggu ini'],
    aman: ['ok', 'check', 'Sudah order 3 minggu'],
  };
  const FILTER = [['minggu', 'Belum order minggu ini', x => !x.mingguIni], ['bulan', 'Belum order bulan ini', x => !x.minggu], ['kpi', 'SKU KPI belum lengkap', x => x.kpiKurang > 0], ['semua', 'Semua', () => true]];
  const SORT = [['', 'Prioritas'], ['nama', 'Nama A-Z'], ['asrt', 'Assortment terendah']];
  const ST = { q: '', f: 'minggu', s: '', limit: 60, key: '' };
  let CTX = null;

  function rows(d) {
    const C = window.MHKunjCalc, prio = C.perluDihubungi(d.kunj), rank = new Map(prio.map((x, i) => [x, i]));
    return d.kunj.map(x => {
      const kpiKurang = C.JENIS.reduce((s, [j]) => s + x.kpi[j].kurang.length, 0), kpiTotal = C.JENIS.reduce((s, [j]) => s + x.kpi[j].total, 0);
      return Object.assign({}, x, { kpiKurang, kpiTotal, prio: rank.has(x) ? rank.get(x) : 1e6 + (x.status === 'aman' ? 1 : 0) });
    });
  }

  function asrtCell(a, M) {
    const nf = M.idn.format, cmp = [];
    if (a.avg3 !== null) cmp.push('3 bln: ' + M.idn1.format(a.avg3));
    if (a.ly !== null) cmp.push('thn lalu: ' + nf(a.ly));
    const naik = [a.naik3, a.naikLy].filter(v => v !== null), tone = !naik.length ? '' : naik.every(Boolean) ? 'okc' : naik.some(Boolean) ? 'amb' : 'neg';
    return `<div class="${tone}"><small>Assortment</small><b>${nf(a.now)} SKU</b>${cmp.length ? cmp.map(c => `<em>${M.esc(c)}</em>`).join('') : '<em>belum ada pembanding</em>'}</div>`;
  }

  function row(x, M) {
    const C = window.MHKunjCalc, s = STATUS[x.status], esc = M.esc;
    const sub = [x.pjp ? 'PJP ' + x.pjp : 'Tanpa hari PJP', x.terakhir ? 'order terakhir ' + tgl(x.terakhir) : 'belum order bulan ini'];
    if (x.bersama) sub.push('toko bersama');
    const mTone = x.minggu >= x.target ? 'okc' : x.status === 'gagal' ? 'neg' : 'amb';
    const kurang = C.JENIS.filter(([j]) => x.kpi[j].kurang.length);
    const det = kurang.length ? `<details class="box kj-d"><summary>SKU KPI yang belum masuk (${M.idn.format(x.kpiKurang)})</summary>` +
      kurang.map(([j, lbl]) => `<p class="kj-j"><b>${esc(lbl)}</b> belum ${x.kpi[j].kurang.length} dari ${x.kpi[j].total}</p><ul class="kj-l">${x.kpi[j].kurang.map(k => `<li>${esc(k.nama)}</li>`).join('')}</ul>`).join('') + '</details>' : '';
    return `<div class="rk"><div class="rk-h"><span class="si ${s[0]}">${svg(s[1])}</span><div class="it-i"><div class="nm">${esc(x.nama)}</div><div class="sk">${esc(sub.join(' · '))}</div></div></div>` +
      `<p class="kj-act">${esc(x.mingguIni && x.status !== 'aman' ? 'Sudah order minggu ini, lanjut minggu depan' : s[2])}</p>` +
      `<div class="rk-s"><div class="${mTone}"><small>Minggu order</small><b>${x.minggu} / ${x.target}</b><em>sisa ${x.sisa} minggu</em></div>${asrtCell(x.asrt, M)}` +
      `<div class="${!x.kpiTotal ? '' : x.kpiKurang ? 'amb' : 'okc'}"><small>SKU KPI masuk</small><b>${x.kpiTotal ? M.idn.format(x.kpiTotal - x.kpiKurang) + ' / ' + M.idn.format(x.kpiTotal) : '-'}</b><em>${x.kpiTotal ? 'bulan ini' : 'tidak ada daftar'}</em></div></div>${det}</div>`;
  }

  function tiles(list, M) {
    const C = window.MHKunjCalc, r = C.ringkas(list), nf = M.idn.format, pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
    return `<div class="kpis">
      <div class="kpi"><div class="l">Order minggu ini</div><div class="v">${nf(r.mingguIni)} / ${nf(r.toko)}</div><div class="s">${pct(r.mingguIni, r.toko)} toko</div></div>
      <div class="kpi"><div class="l">Sudah 3 minggu</div><div class="v">${nf(r.aman)}</div><div class="s">target tercapai</div></div>
      <div class="kpi"><div class="l">Perlu dikejar</div><div class="v">${nf(r.kejar + r.kritis)}</div><div class="s">${nf(r.kritis)} harus order tiap minggu</div></div>
      <div class="kpi"><div class="l">Belum order bulan ini</div><div class="v">${nf(r.belumBulanIni)}</div><div class="s">${nf(r.gagal)} tidak terkejar 3 minggu</div></div></div>`;
  }

  function fill() {
    const { M, model, d } = CTX, list = rows(d), q = ST.q.trim().toLowerCase();
    const base = list.filter(x => !q || (x.nama + ' ' + x.kode + ' ' + x.pjp + ' ' + x.sub).toLowerCase().includes(q));
    const cnt = Object.fromEntries(FILTER.map(([k, , t]) => [k, base.filter(t).length]));
    if (q && !cnt[ST.f]) ST.f = 'semua';
    const box = CTX.el, nf = M.idn.format;
    box.querySelector('#kjCh').innerHTML = FILTER.map(([k, lbl]) => `<button type="button" data-kf="${k}" aria-pressed="${ST.f === k}"${cnt[k] ? '' : ' class="z"'}>${M.esc(lbl)} <b>${nf(cnt[k])}</b></button>`).join('');
    const sorter = ST.s === 'nama' ? (a, b) => a.nama.localeCompare(b.nama) : ST.s === 'asrt' ? (a, b) => a.asrt.now - b.asrt.now || a.nama.localeCompare(b.nama) : (a, b) => a.prio - b.prio || a.nama.localeCompare(b.nama);
    const shown = base.filter(FILTER.find(f => f[0] === ST.f)[2]).sort(sorter);
    box.querySelector('#kjMeta').textContent = shown.length === list.length ? nf(list.length) + ' toko' : nf(shown.length) + ' dari ' + nf(list.length) + ' toko';
    box.querySelector('#kjClr').hidden = !ST.q;
    box.querySelector('#kjLs').innerHTML = !shown.length ? `<div class="empty">${q ? 'Tidak ada toko yang cocok. <button type="button" class="lnk" data-kreset="1">Hapus pencarian dan filter</button>' : ST.f === 'minggu' ? 'Semua toko sudah order minggu ini.' : 'Tidak ada toko di filter ini.'}</div>`
      : `<div class="rk-list">${shown.slice(0, ST.limit).map(x => row(x, M)).join('')}</div>` + (shown.length > ST.limit ? `<button type="button" class="btn plain more" data-kmore="1">Tampilkan lebih banyak (${nf(shown.length - ST.limit)} lagi)</button>` : '');
  }

  function render(el, ctx) {
    const { M, model } = ctx, d = ctx.d(), esc = M.esc;
    CTX = Object.assign({}, ctx, { el, d });
    const key = model.dt.kode + '|' + d.kode;
    if (ST.key !== key) Object.assign(ST, { q: '', f: 'minggu', s: '', limit: 60, key });
    if (!window.MHKunjCalc || !d.kunj) {
      el.innerHTML = `<div class="card"><div class="empty">Belum ada data extract bulan ini, jadi kunjungan toko belum bisa dihitung. Upload Extract DMS lalu muat ulang.</div></div>`; return;
    }
    if (!d.kunj.length) {
      el.innerHTML = `<div class="card"><div class="empty">Tidak ada toko atas nama ${esc(d.nama)} di Outlet Master. Upload Outlet Master terbaru, pastikan kolom Salesman berisi nama yang sama dengan tab DSR.</div></div>`; return;
    }
    const catat = [];
    if (!model.kunjAdaTrend) catat.push('Perbandingan assortment dengan 3 bulan terakhir dan tahun lalu muncul setelah trend penjualan per outlet diupload.');
    if (!model.kunjAdaKpi) catat.push('Daftar SKU KPI (COTC, NPD, Market Maker, Banded, SKU Fokus) belum diupload, jadi kolom SKU KPI kosong.');
    el.innerHTML = `<section class="card st-top">${tiles(d.kunj, M)}</section>
      <div class="card"><div class="card-head"><div class="ch-t"><h2>Hubungi atau kunjungi ulang</h2><p class="ch-s">${esc(d.nama)} · data s.d. ${esc(tgl(model.kunjTanggal))}</p></div></div>
      <details class="how"><summary>Cara baca</summary><p class="hint">Target tiap toko order di 3 minggu berbeda dalam sebulan, sama dengan Weekly FOP. Minggu dihitung Senin sampai Minggu. Toko yang belum order minggu ini diurutkan dari yang paling berisiko tidak mencapai 3 minggu, lalu yang paling lama tidak order. Assortment = jumlah SKU berbeda yang dibeli toko bulan ini, dibanding rata-rata 3 bulan terakhir dan bulan yang sama tahun lalu. Angka bulan ini belum sebulan penuh. SKU KPI dihitung masuk bila terbeli bulan ini.</p></details>
      ${catat.map(c => `<p class="hint">${esc(c)}</p>`).join('')}
      <div class="tb"><label class="sbox">${svg('search')}<input type="search" id="kjQ" placeholder="Cari nama toko, kode, atau hari PJP" autocomplete="off" value="${esc(ST.q)}"><button type="button" class="clr" id="kjClr" aria-label="Hapus pencarian"${ST.q ? '' : ' hidden'}>${svg('x')}</button></label>
      <div class="chips" id="kjCh" role="group" aria-label="Filter toko"></div>
      <div class="tb-meta"><span id="kjMeta"></span><label class="sortsel">Urut: <select id="kjSort" aria-label="Urutkan daftar toko">${SORT.map(([v, l]) => `<option value="${v}"${v === ST.s ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
      <div id="kjLs"></div></div>`;
    el.querySelector('#kjQ').addEventListener('input', e => { ST.q = e.target.value; ST.limit = 60; fill(); });
    el.querySelector('#kjSort').addEventListener('change', e => { ST.s = e.target.value; fill(); });
    fill();
  }

  document.addEventListener('click', e => {
    if (!CTX || !CTX.el.contains(e.target)) return;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.kf) { ST.f = b.dataset.kf; ST.limit = 60; fill(); }
    else if (b.id === 'kjClr' || b.dataset.kreset) { ST.q = ''; ST.f = b.dataset.kreset ? 'minggu' : ST.f; const i = CTX.el.querySelector('#kjQ'); i.value = ''; fill(); i.focus(); }
    else if (b.dataset.kmore) { ST.limit += 60; fill(); }
  });

  window.MHKunj = { render };
})();
