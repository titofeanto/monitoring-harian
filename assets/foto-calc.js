/* Hitungan Foto Toko. Murni, tanpa DOM: dipakai assets/foto.js di browser dan tests/foto-calc.test.mjs di Node.
   Status satu foto (per toko per jenis): belum | lama (dari minggu lalu, perlu foto baru) | menunggu | lolos | ulang.
   Minggu = Senin sampai Minggu; senin dikirim server (WIT) sebagai string ISO, semua perbandingan memakai string. */
(function () {
  const ORDER = { ulang: 0, belum: 1, lama: 2, menunggu: 3, lolos: 4 };
  const LABEL = { belum: 'Belum foto', lama: 'Foto minggu lalu', menunggu: 'Menunggu cek', lolos: 'Lolos', ulang: 'Perlu diulang' };

  /** Ukuran akhir foto: sisi terpanjang paling besar max piksel, tidak pernah diperbesar. */
  function fitSize(w, h, max) {
    w = +w || 0; h = +h || 0;
    if (!w || !h) return { w: 0, h: 0 };
    const k = Math.min(1, max / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  function stateOf(f, senin) {
    if (!f || !f.pada) return 'belum';
    if (String(f.pada).slice(0, 10) < senin) return 'lama';
    return f.status === 'lolos' ? 'lolos' : f.status === 'ulang' ? 'ulang' : 'menunggu';
  }
  /** Toko urut: yang perlu tindakan salesman dulu (ulang, lalu belum foto di jenis mana pun), lalu nama. */
  function urutToko(toko, foto, jenis, senin, q) {
    const key = String(q || '').trim().toLowerCase();
    return toko.filter(t => !key || (t.nama + ' ' + t.area + ' ' + t.channel).toLowerCase().indexOf(key) >= 0)
      .map(t => {
        const st = jenis.map(j => stateOf(foto[t.id + '|' + j.k], senin));
        return { t: t, st: st, rank: Math.min.apply(null, st.map(s => ORDER[s])) };
      })
      .sort((a, b) => a.rank - b.rank || a.t.nama.localeCompare(b.t.nama));
  }
  /** Antrean cek Supervisor: foto minggu ini berstatus menunggu, yang paling lama menunggu di atas. */
  function antrean(toko, foto, jenis, senin) {
    const out = [];
    toko.forEach(t => jenis.forEach(j => {
      const f = foto[t.id + '|' + j.k];
      if (stateOf(f, senin) === 'menunggu') out.push({ t: t, j: j, f: f });
    }));
    return out.sort((a, b) => String(a.f.pada).localeCompare(String(b.f.pada)));
  }
  /** Antrean kirim di HP: satu item per toko+jenis (yang baru menggantikan), paling banyak max. Mengembalikan {list, penuh}. */
  const qSama = (x, y) => x.code === y.code && x.dt === y.dt && x.toko === y.toko && x.jenis === y.jenis;
  const qVersi = (x, y) => qSama(x, y) && x.foto === y.foto && x.salesman === y.salesman;
  const qSelesai = (list, item) => list.filter(x => !qVersi(x, item));
  function qTambah(list, item, max) {
    const rest = list.filter(x => !qSama(x, item));
    if (rest.length >= max) return { list: list, penuh: true };
    return { list: rest.concat([item]), penuh: false };
  }
  window.MHFotoCalc = { ORDER, LABEL, fitSize, stateOf, urutToko, antrean, qTambah, qSama, qVersi, qSelesai };
})();
