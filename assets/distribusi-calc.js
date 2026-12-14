/* Hitungan murni halaman Distribusi SKU (distribusi.html). Tanpa DOM: dipakai assets/distribusi.js dan tests/distribusi-calc.test.mjs.
   Masukan dari ?view=taktis: hasil satu DT untuk satu brief = { bulan, sumber, tokos: [{o, nama, g, ch, sm, pjp}], item: [{kode, nama, barcode, n, sku, m: [bitmask bulan per toko]}], tidakCocok }. */
(function () {
  const BL = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const GRUP = ['SPM', 'MINIS', 'COSM', 'LAIN'];
  const namaBulan = b => { const m = /^(\d{4})-(\d{2})$/.exec(b || ''); return m ? BL[+m[2]] + ' ' + m[1] : String(b || ''); };

  /** saring = { g: [kode channel], sm: [nama salesman] }; kosong = semua. perlu = toko yang harus sudah membeli untuk mencapai target persen brief. */
  function ringkas(hasil, brief, saring) {
    if (!hasil || hasil.error || !Array.isArray(hasil.tokos)) return null;
    const g = new Set((saring && saring.g) || []), sm = new Set((saring && saring.sm) || []);
    const idx = []; hasil.tokos.forEach((t, i) => { if ((!g.size || g.has(t.g)) && (!sm.size || sm.has(t.sm))) idx.push(i); });
    const target = idx.length, perlu = Math.ceil(target * (brief.target_pct || 90) / 100 - 1e-9), bulan = hasil.bulan || [];
    const item = (hasil.item || []).map(x => {
      const beli = bulan.map(() => 0), belum = [], sudah = []; let gabung = 0;
      idx.forEach(i => {
        const mk = x.m[i] || 0, t = hasil.tokos[i];
        if (!mk) { belum.push(t); return; }
        gabung++; const bl = [];
        bulan.forEach((b, j) => { if (mk & (1 << j)) { beli[j]++; bl.push(b); } });
        sudah.push(Object.assign({ bulan: bl }, t));
      });
      return { kode: x.kode, nama: x.nama, barcode: x.barcode || '', sku: x.sku || [], beli, gabung, pct: target ? Math.round(gabung / target * 100) : null, perlu, kurang: Math.max(0, perlu - gabung), belum, sudah };
    });
    return { bulan, sumber: hasil.sumber || {}, target, item, tidakCocok: hasil.tidakCocok || [] };
  }

  /** Jumlah beberapa DT: perDt = { dt_kode: ringkas }, nama = { dt_kode: nama DT }. Toko belum diberi nama DT. */
  function gabungDt(perDt, nama, brief) {
    const kunci = Object.keys(perDt).filter(k => perDt[k]);
    if (!kunci.length) return null;
    const first = perDt[kunci[0]], target = kunci.reduce((n, k) => n + perDt[k].target, 0), perlu = Math.ceil(target * (brief.target_pct || 90) / 100 - 1e-9);
    const item = first.item.map((x, i) => {
      const beli = x.beli.map(() => 0), belum = [], sudah = []; let gabung = 0;
      kunci.forEach(k => {
        const y = perDt[k].item[i]; if (!y) return;
        y.beli.forEach((v, j) => { beli[j] = (beli[j] || 0) + v; }); gabung += y.gabung;
        y.belum.forEach(t => belum.push(Object.assign({ dt: nama[k] || k }, t))); y.sudah.forEach(t => sudah.push(Object.assign({ dt: nama[k] || k }, t)));
      });
      return { kode: x.kode, nama: x.nama, barcode: x.barcode, sku: x.sku, beli, gabung, pct: target ? Math.round(gabung / target * 100) : null, perlu, kurang: Math.max(0, perlu - gabung), belum, sudah };
    });
    const tidak = []; kunci.forEach(k => perDt[k].tidakCocok.forEach(c => { if (tidak.indexOf(c) < 0) tidak.push(c); }));
    return { bulan: first.bulan, sumber: first.sumber, target, item, tidakCocok: tidak };
  }

  /** Pilihan saringan dari hasil semua DT: channel (urutan tetap) dan nama salesman (A-Z). */
  function pilihan(hasilPerDt) {
    const g = new Set(), sm = new Set();
    Object.keys(hasilPerDt).forEach(k => { const h = hasilPerDt[k]; if (h && h.tokos) h.tokos.forEach(t => { g.add(t.g); if (t.sm) sm.add(t.sm); }); });
    return { g: GRUP.filter(x => g.has(x)), sm: [...sm].sort((a, b) => a.localeCompare(b)) };
  }

  /** Keterangan sumber data per bulan, supaya keterbatasan (bulan lampau per bulan, bulan tanpa data) terbaca. */
  function catatanSumber(sumber) {
    const b = Object.keys(sumber || {}).sort(), kosong = b.filter(x => sumber[x] === 'kosong'), tr = b.filter(x => sumber[x] === 'trend'), dm = b.filter(x => sumber[x] === 'dms'), out = [];
    if (kosong.length) out.push('Data ' + kosong.map(namaBulan).join(', ') + ' belum ada (upload trend per outlet).');
    if (tr.length) out.push(tr.map(namaBulan).join(', ') + ' dari trend per outlet (per bulan)' + (dm.length ? ', ' + dm.map(namaBulan).join(', ') + ' dari extract (per tanggal).' : '.'));
    return out.join(' ');
  }

  window.MHDist = { ringkas, gabungDt, pilihan, namaBulan, catatanSumber, GRUP, LBL_GRUP: { SPM: 'Local SPM', MINIS: 'Local Minis', COSM: 'Cosmetic', LAIN: 'Lainnya' } };
})();
