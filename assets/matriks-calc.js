/* Hitungan murni Matriks SKU KPI (tab di Monitoring Harian). Tanpa DOM: dipakai assets/matriks.js dan tests/matriks-calc.test.mjs.
   Masukan: dsrList dari model, tiap DSR { nama, kunj: [ { kode, nama, pjp, ch, sub, kpi: { JENIS: { total, ada: [item], kurang: [item] } } } ] }
   dengan item { bp, nama, bu, qty, soq?, got?, jp?: { moq, got } } dari assets/kunjungan-calc.js. */
(function () {
  const JENIS = [['FOKUS', 'SKU Fokus'], ['NPD', 'NPD'], ['THEMATIC', 'NPD Thematic'], ['COTC', 'COTC'], ['MM', 'Market Maker'], ['BANDED', 'Banded']];
  const daftarToko = (d, j) => ((d && d.kunj) || []).filter(x => x.kpi && x.kpi[j] && (x.kpi[j].ada.length + x.kpi[j].kurang.length) > 0);

  /** Flag yang punya SKU di salah satu toko, urut tetap. skus = jumlah SKU berbeda. */
  function flagTersedia(dsr) {
    return JENIS.map(([j, label]) => {
      const s = new Set(); (dsr || []).forEach(d => daftarToko(d, j).forEach(x => x.kpi[j].ada.concat(x.kpi[j].kurang).forEach(i => s.add(i.bp))));
      return { j, label, skus: s.size };
    }).filter(f => f.skus > 0);
  }

  /** Keadaan satu SKU di satu toko: tercapai (SOQ atau MoQ tercapai, atau sudah beli bila tanpa target), masuk (qty > 0 tapi di bawah target), belum. */
  function sel(j, i) {
    const qty = +i.qty || 0, adaTarget = j === 'FOKUS' ? i.got !== undefined : !!i.jp;
    const got = j === 'FOKUS' ? i.got : i.jp ? i.jp.got : qty > 0;
    const lalu = j === 'BANDED' && !(qty > 0) && i.lalu && i.lalu.length ? i.lalu[i.lalu.length - 1] : '';   // Banded dihitung per kuartal
    const st = lalu ? 'tercapai' : adaTarget ? (got ? 'tercapai' : qty > 0 ? 'masuk' : 'belum') : (qty > 0 ? 'tercapai' : 'belum');
    const t = j === 'FOKUS' ? +i.soq || 0 : i.jp ? +i.jp.moq || 0 : 0;
    return Object.assign({ st, qty, pct: t > 0 ? qty / t : null }, lalu ? { lalu } : {});
  }
  const RANK = { belum: 0, masuk: 1, tercapai: 2 };

  /**
   * Tabel baris = toko, kolom = SKU untuk satu flag. saring = { sm, ch, q, kurang, bu: [divisi], cat: [category], sku: [bp] }, opsi = { urut: 'kurang'|'nama'|'sku', bp }.
   * Balikan { skus: [{ bp, nama, bu, punya, sudah }], tokos: [{ kode, nama, sm, pjp, ch, sel: { bp: { st, qty, pct } }, n, tercapai, masuk, missing }] }.
   * Toko yang SKU-nya tidak ada di daftarnya tidak punya sel untuk SKU itu.
   */
  function susun(dsr, j, saring, opsi) {
    saring = saring || {}; opsi = opsi || {};
    const skus = [], idx = Object.create(null), tokos = [], fbu = new Set(saring.bu || []), fcat = new Set(saring.cat || []), fsku = new Set(saring.sku || []);
    (dsr || []).forEach(d => daftarToko(d, j).forEach(x => {
      const row = { kode: x.kode, nama: x.nama, sm: d.nama, pjp: x.pjp || '', ch: x.ch || '', sel: {}, n: 0, tercapai: 0, masuk: 0 };
      x.kpi[j].ada.concat(x.kpi[j].kurang).forEach(i => {
        if (row.sel[i.bp] || (fbu.size && !fbu.has(i.bu || '')) || (fcat.size && !fcat.has(i.cat || '')) || (fsku.size && !fsku.has(i.bp))) return;
        const c = sel(j, i); row.sel[i.bp] = c; row.n++; if (c.st === 'tercapai') row.tercapai++; else if (c.st === 'masuk') row.masuk++;
        let s = idx[i.bp]; if (!s) { s = idx[i.bp] = { bp: i.bp, nama: i.nama, bu: i.bu || '', punya: 0, sudah: 0 }; skus.push(s); }
      });
      if (!row.n) return;   // tidak ada SKU terpilih di daftar toko ini
      row.missing = row.n - row.tercapai;
      tokos.push(row);
    }));
    const q = String(saring.q || '').trim().toLowerCase();
    let out = tokos.filter(t => (!saring.sm || t.sm === saring.sm) && (!saring.ch || t.ch === saring.ch) && (!q || (t.nama + ' ' + t.kode).toLowerCase().indexOf(q) >= 0));
    const matched = out.length;
    if (saring.kurang) out = out.filter(t => t.missing > 0);
    for (const t of out) for (const [bp,c] of Object.entries(t.sel)) {
      idx[bp].punya++;
      if (c.qty > 0 || c.lalu) idx[bp].sudah++;
    }
    const bawaan = (a, b) => b.missing - a.missing || a.nama.localeCompare(b.nama);
    out = out.sort(opsi.urut === 'nama' ? (a, b) => a.nama.localeCompare(b.nama)
      : opsi.urut === 'sku' && opsi.bp ? (a, b) => ((a.sel[opsi.bp] ? RANK[a.sel[opsi.bp].st] : 3) - (b.sel[opsi.bp] ? RANK[b.sel[opsi.bp].st] : 3)) || bawaan(a, b) : bawaan);
    return { skus: skus.filter(s=>s.punya), tokos: out, matched };
  }

  /** Pilihan saringan untuk satu flag: salesman, channel toko, divisi (bu), category SKU (Oral Care, Skin Cleansing, ...), dan daftar SKU (urut kemunculan). */
  function pilihan(dsr, j) {
    const sm = new Set(), ch = new Set(), bu = new Set(), cat = new Set(), sku = [], ada = Object.create(null);
    (dsr || []).forEach(d => daftarToko(d, j).forEach(x => {
      sm.add(d.nama); if (x.ch) ch.add(x.ch);
      x.kpi[j].ada.concat(x.kpi[j].kurang).forEach(i => { if (i.bu) bu.add(i.bu); if (i.cat) cat.add(i.cat); if (!ada[i.bp]) { ada[i.bp] = 1; sku.push({ bp: i.bp, nama: i.nama, bu: i.bu || '', cat: i.cat || '' }); } });
    }));
    const az = (a, b) => a.localeCompare(b);
    return { sm: [...sm].sort(az), ch: [...ch].sort(az), bu: [...bu].sort(az), cat: [...cat].sort(az), sku };
  }

  window.MHMatriks = { JENIS, flagTersedia, susun, pilihan };
})();
