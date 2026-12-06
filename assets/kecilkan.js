/* Kecilkan foto di HP sebelum dikirim: tolak bukan foto atau di atas 40 MB, sisi terpanjang 1280 px, JPEG di bawah 600 KB. Dipakai Foto Toko, Penilaian 6P, dan halaman tugas. */
(function () {
  const MAX_SISI = 1280, MAX_BYTE = 600 * 1024;
  const fit = (w, h, max) => { w = +w || 0; h = +h || 0; if (!w || !h) return { w: 0, h: 0 }; const k = Math.min(1, max / Math.max(w, h)); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; };
  async function kecilkan(file) {
    if (file && file.type && !/^image\//i.test(file.type)) throw new Error('File ini bukan foto. Pilih foto dari kamera atau galeri.');
    if (file && file.size > 40 * 1024 * 1024) throw new Error('Foto lebih dari 40 MB. Ambil ulang dengan kamera HP.');
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { bmp = await new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('Foto tidak terbaca.')); }; im.src = u; }); }
    const d = fit(bmp.width || bmp.naturalWidth, bmp.height || bmp.naturalHeight, MAX_SISI);
    if (!d.w) throw new Error('Foto tidak terbaca.');
    const cv = document.createElement('canvas'); cv.width = d.w; cv.height = d.h;
    cv.getContext('2d').drawImage(bmp, 0, 0, d.w, d.h);
    if (bmp.close) bmp.close();
    for (const q of [0.72, 0.55, 0.4]) { const url = cv.toDataURL('image/jpeg', q); if (url.length * 0.75 < MAX_BYTE) return url; }
    throw new Error('Foto terlalu besar. Ambil ulang dari jarak yang sama.');
  }
  window.MHKecil = { kecilkan, fit };
})();
