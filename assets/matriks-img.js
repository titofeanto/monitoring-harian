/* Gambar Matriks SKU KPI untuk dibagikan ke WhatsApp. Digambar di canvas (tanpa library), lalu:
   - HP: lembar bagikan sistem (navigator.share dengan file)
   - Laptop: disalin ke clipboard sebagai PNG, tinggal Ctrl+V di WhatsApp Web
   - cadangan: unduh PNG.
   spec = { judul, sub: [teks], skus: [{ nama, sudah, punya }], tokos: [{ nama, info, sel: [{ t, st } | null], total, ok }], ket } */
(function () {
  const FONT = 'Geist, system-ui, -apple-system, "Segoe UI", sans-serif';
  const C = { bg: '#FFFFFF', ink: '#18181B', ink2: '#52525B', ink3: '#A1A1AA', line: '#E4E4E7', t: '#F4F4F5', m: '#FEF3C7', mInk: '#92400E', ok: '#166534', bad: '#B91C1C', head: '#18181B' };
  const BARIS_MAX = 30, SKU_MAX = 12;   // per gambar: supaya tetap terbaca di layar HP
  const NAMA_W = 208, KOL_W = 40, TOT_W = 60, BARIS_H = 32, PAD = 20, MAKS_PX = 12e6;

  const INFO_H = 20, MIRING = Math.SQRT1_2;
  function ukur(spec) {
    const g = document.createElement('canvas').getContext('2d');
    g.font = '600 13px ' + FONT;
    const labW = Math.min(190, Math.max(48, ...spec.skus.map(s => Math.ceil(g.measureText(s.nama).width) + 8)));
    const n = Math.min(spec.tokos.length, BARIS_MAX), miringH = Math.ceil(labW * MIRING) + 14, extra = Math.max(0, Math.ceil(labW * MIRING) - TOT_W + 8);
    const lebar = PAD * 2 + NAMA_W + spec.skus.length * KOL_W + TOT_W + extra;
    const judulH = 28 + spec.sub.length * 20 + 12, headH = miringH + INFO_H * 3 + 6, ketH = 52 + (spec.tokos.length > n ? 22 : 0);
    return { labW, n, miringH, lebar: Math.max(lebar, 360), judulH, headH, tinggi: PAD + judulH + headH + n * BARIS_H + ketH };
  }

  function potong(g, t, w) {
    if (g.measureText(t).width <= w) return t;
    while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1);
    return t + '…';
  }

  function gambar(canvas, spec) {
    const u = ukur(spec), S = Math.min(2, Math.sqrt(MAKS_PX / (u.lebar * u.tinggi)));
    canvas.width = Math.round(u.lebar * S); canvas.height = Math.round(u.tinggi * S);
    const g = canvas.getContext('2d');
    g.scale(S, S); g.fillStyle = C.bg; g.fillRect(0, 0, u.lebar, u.tinggi); g.textBaseline = 'middle';
    let y = PAD;
    g.fillStyle = C.ink; g.font = '600 18px ' + FONT; g.textAlign = 'left'; g.fillText(spec.judul, PAD, y + 10);
    g.fillStyle = C.ink2; g.font = '400 13px ' + FONT;
    spec.sub.forEach((s, i) => g.fillText(s, PAD, y + 34 + i * 20));
    y += u.judulH;
    const x0 = PAD + NAMA_W, xT = x0 + spec.skus.length * KOL_W;
    // judul kolom: nama SKU miring 45 derajat, di bawahnya sudah/punya toko, stok DT dan intransit (karton)
    const wHead = NAMA_W + spec.skus.length * KOL_W + TOT_W;
    g.fillStyle = C.t; g.fillRect(PAD, y + u.miringH, wHead, u.headH - u.miringH);
    const yi = y + u.miringH + 3, baris = ['Toko sudah beli', 'Stok DT (karton)', 'Intransit (karton)'];
    g.textAlign = 'left'; g.fillStyle = C.ink2; g.font = '500 11px ' + FONT; baris.forEach((t, k) => g.fillText(t, PAD + 8, yi + INFO_H * k + INFO_H / 2));
    spec.skus.forEach((s, i) => {
      const cx = x0 + i * KOL_W + KOL_W / 2;
      g.save(); g.translate(cx - 6, y + u.miringH); g.rotate(-Math.PI / 4); g.fillStyle = C.ink; g.font = '600 13px ' + FONT; g.textAlign = 'left';
      g.fillText(potong(g, s.nama, u.labW), 0, 0); g.restore();
      g.textAlign = 'center'; g.font = '500 11px ' + FONT;
      [s.sudah + '/' + s.punya, s.stok == null ? '-' : s.stok, s.it ? s.it : '-'].forEach((t, k) => { g.fillStyle = k === 1 && s.stok === '0' ? C.bad : k === 2 && s.it ? C.ok : C.ink2; g.fillText(t, cx, yi + INFO_H * k + INFO_H / 2); });
    });
    g.fillStyle = C.ink; g.font = '600 13px ' + FONT; g.textAlign = 'center'; g.fillText('Jml', xT + TOT_W / 2, y + u.headH - INFO_H / 2 - 3);
    y += u.headH;
    // baris toko
    spec.tokos.slice(0, u.n).forEach(t => {
      g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(PAD, y + BARIS_H - .5); g.lineTo(u.lebar - PAD, y + BARIS_H - .5); g.stroke();
      g.textAlign = 'left'; g.fillStyle = C.ink; g.font = '600 13px ' + FONT; g.fillText(potong(g, t.nama, NAMA_W - 12), PAD + 8, y + (t.info ? 10 : 16));
      if (t.info) { g.fillStyle = C.ink2; g.font = '400 11px ' + FONT; g.fillText(potong(g, t.info, NAMA_W - 12), PAD + 8, y + 24); }
      t.sel.forEach((c, i) => {
        const x = x0 + i * KOL_W;
        if (!c) {   // SKU tidak ada di daftar toko itu: sel abu bergaris
          g.save(); g.beginPath(); g.rect(x, y, KOL_W, BARIS_H - 1); g.clip(); g.fillStyle = C.t; g.fillRect(x, y, KOL_W, BARIS_H);
          g.strokeStyle = C.line; g.beginPath(); for (let k = -BARIS_H; k < KOL_W; k += 6) { g.moveTo(x + k, y + BARIS_H); g.lineTo(x + k + BARIS_H, y); } g.stroke(); g.restore(); return;
        }
        if (c.st === 'tercapai') { g.fillStyle = C.t; g.fillRect(x, y, KOL_W, BARIS_H - 1); } else if (c.st === 'masuk') { g.fillStyle = C.m; g.fillRect(x, y, KOL_W, BARIS_H - 1); }
        g.textAlign = 'center'; g.fillStyle = c.st === 'masuk' ? C.mInk : c.st === 'tercapai' ? C.ink : C.ink3; g.font = (c.st === 'belum' ? '400' : '700') + ' 13px ' + FONT;
        g.fillText(c.t, x + KOL_W / 2, y + BARIS_H / 2);
      });
      g.textAlign = 'center'; g.fillStyle = t.ok ? C.ok : C.ink; g.font = '600 13px ' + FONT; g.fillText(t.total, xT + TOT_W / 2, y + BARIS_H / 2);
      y += BARIS_H;
    });
    g.textAlign = 'left'; g.fillStyle = C.ink2; g.font = '400 12px ' + FONT;
    if (spec.tokos.length > u.n) { g.fillText('Menampilkan ' + u.n + ' dari ' + spec.tokos.length + ' toko. Persempit saringan untuk melihat sisanya.', PAD, y + 16); y += 22; }
    g.fillText(spec.ket[0], PAD, y + 20); g.fillText(spec.ket[1], PAD, y + 38);
    return canvas;
  }

  const blob = spec => new Promise((ok, gagal) => gambar(document.createElement('canvas'), spec).toBlob(b => b ? ok(b) : gagal(new Error('toBlob kosong')), 'image/png'));

  /** Pecah spec besar jadi beberapa gambar: SKU_MAX kolom SKU x BARIS_MAX toko per gambar. Urut: kelompok SKU dulu, lalu toko. */
  function pecah(spec) {
    const kolom = [], baris = [];
    for (let i = 0; i < spec.skus.length || !kolom.length; i += SKU_MAX) kolom.push([i, Math.min(i + SKU_MAX, spec.skus.length)]);
    for (let i = 0; i < spec.tokos.length || !baris.length; i += BARIS_MAX) baris.push([i, Math.min(i + BARIS_MAX, spec.tokos.length)]);
    const out = [], n = kolom.length * baris.length;
    kolom.forEach(([k0, k1]) => baris.forEach(([r0, r1]) => {
      const bag = out.length + 1, ket = [];
      if (kolom.length > 1) ket.push('SKU ' + (k0 + 1) + '-' + k1 + ' dari ' + spec.skus.length);
      if (baris.length > 1) ket.push('toko ' + (r0 + 1) + '-' + r1 + ' dari ' + spec.tokos.length);
      out.push(Object.assign({}, spec, {
        judul: spec.judul + (n > 1 ? ' (' + bag + '/' + n + ')' : ''),
        sub: spec.sub.concat(ket.length ? [ket.join(' · ')] : []),
        skus: spec.skus.slice(k0, k1), tokos: spec.tokos.slice(r0, r1).map(t => Object.assign({}, t, { sel: t.sel.slice(k0, k1) }))
      }));
    }));
    return out;
  }

  function unduh(b, nama) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }

  // Satu gambar di laptop: salin ke clipboard (Ctrl+V di WhatsApp Web). Beberapa gambar: clipboard hanya muat satu, jadi diunduh semua.
  // HP: lembar bagikan dengan semua gambar. Balikan { hasil: 'salin' | 'bagikan' | 'unduh' | 'batal', n }.
  // Dipanggil langsung dari klik: clipboard dan share butuh gestur pengguna, maka Blob diberikan sebagai Promise.
  async function kirim(spec, nama, mode) {
    const bag = pecah(spec), n = bag.length, ps = bag.map(blob), layarSentuh = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    const nm = i => n > 1 ? nama.replace(/\.png$/, '-' + (i + 1) + 'dari' + n + '.png') : nama;
    if (mode !== 'unduh' && !layarSentuh && n === 1 && window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': ps[0] })]); return { hasil: 'salin', n }; } catch (e) { /* izin ditolak: lanjut unduh */ }
    }
    const bl = await Promise.all(ps);
    if (mode !== 'unduh' && layarSentuh) {
      const files = bl.map((b, i) => new File([b], nm(i), { type: 'image/png' }));
      if (navigator.canShare && navigator.canShare({ files })) {
        try { await navigator.share({ files }); return { hasil: 'bagikan', n }; } catch (e) { if (e && e.name === 'AbortError') return { hasil: 'batal', n }; }
      }
    }
    bl.forEach((b, i) => setTimeout(() => unduh(b, nm(i)), i * 400));
    return { hasil: 'unduh', n };
  }

  window.MHMatriksImg = { gambar, blob, kirim, pecah, ukur, BARIS_MAX, SKU_MAX };
})();
