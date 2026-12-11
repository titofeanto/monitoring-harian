/* Hitungan checklist SSTD Perfect Store. Murni, tanpa DOM: dipakai assets/sstd.js dan tests/sstd-calc.test.mjs.
   Aturan sama dengan server (foto-server/SSTD.gs): bagian sesuai bila SOS >= target dan minimal 1 ketentuan SSTD Ya; panel sesuai bila semua bagiannya sesuai;
   toko lolos visibility SPM bila minimal 6 panel sesuai. */
(function () {
  const ATURAN_LOLOS = 6;
  /** SOS persen satu desimal, null bila facing tidak sah. */
  function sos(ul, total) {
    ul = +ul; total = +total;
    if (!isFinite(ul) || !isFinite(total) || total <= 0 || ul < 0 || ul > total) return null;
    return Math.round(ul / total * 1000) / 10;
  }
  /** Facing Unilever yang perlu ditambah (menggantikan facing lain, total tetap) agar SOS >= target. */
  function facingKurang(ul, total, target) {
    ul = +ul; total = +total;
    if (!(total > 0) || target == null || ul > total) return null;
    return Math.max(0, Math.ceil(Math.round(target * total * 100) / 10000 - ul));
  }
  /** sub = {target, cek:[teks]}; n = {ul, total, cek:[true|false|undefined]} -> {sos, sosOk, cekYa, cekOk, sesuai, lengkap}. */
  function hitungSub(sub, n) {
    const s = sos(n.ul, n.total), cek = n.cek || [];
    const lengkap = s != null && sub.cek.every((_, i) => cek[i] === true || cek[i] === false);
    const sosOk = s != null && sub.target != null && s >= sub.target, cekOk = cek.some(x => x === true);
    return { sos: s, sosOk, cekYa: cek.filter(x => x === true).length, cekOk, sesuai: sosOk && cekOk, lengkap };
  }
  /** n = {subKey: {ul, total, cek}} -> {subs:{subKey: hasil}, sesuai, lengkap}. */
  function hitungPanel(panel, n) {
    const subs = {}; let sesuai = true, lengkap = true;
    panel.subs.forEach(s => { const h = subs[s.k] = hitungSub(s, n[s.k] || {}); sesuai = sesuai && h.sesuai; lengkap = lengkap && h.lengkap; });
    return { subs, sesuai, lengkap };
  }
  /** Persen toko sesuai satu desimal, null bila belum ada toko dinilai. */
  const persen = (sesuai, dinilai) => dinilai > 0 ? Math.round(sesuai / dinilai * 1000) / 10 : null;
  const waktu = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (+m[3]) + '/' + (+m[2]) : ''; };
  /** Pesan WA saat tugas SSTD dibuat. o = {toko, panel, gagal:[teks], batas, penerima}. */
  const teksTugas = (o, url) => 'Tugas perombakan pajangan (SSTD)\nToko: ' + o.toko + '\nPanel: ' + o.panel + '\nPerlu diperbaiki: ' + o.gagal.join(', ') +
    '\nBatas: ' + o.batas.replace('T', ' ').slice(0, 16) + ' WIT\nKirim foto before lalu after lewat link ini:\n' + url;
  window.MHSSTDCalc = { ATURAN_LOLOS, sos, facingKurang, hitungSub, hitungPanel, persen, waktu, teksTugas };
})();
