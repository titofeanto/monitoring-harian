/* Link Trading Term untuk toko (tt-toko.html?t=<token>): tanpa login, satu grup, hanya baca.
   Server: foto-server/TT.gs view=tttoko (tanpa catatan internal, tanpa bukti bayar). Hitungan: assets/tt-calc.js. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = window.MHUtil.esc, C = window.MHTTCalc;
  const BLN = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const TOKEN = new URLSearchParams(location.search).get('t') || '';
  const FOTO_URL = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const url = p => FOTO_URL() + (FOTO_URL().includes('?') ? '&' : '?') + p;
  const rp = n => (n < 0 ? '−' : '') + 'Rp ' + Math.round(Math.abs(+n || 0)).toLocaleString('id-ID');
  const jt = n => { const a = Math.abs(+n || 0), s = n < 0 ? '−' : ''; return a >= 1e9 ? s + (a / 1e9).toFixed(2).replace('.', ',') + ' M' : a >= 1e6 ? s + (a / 1e6).toFixed(1).replace('.', ',') + ' jt' : s + Math.round(a).toLocaleString('id-ID'); };
  const pct = x => x == null ? '–' : Math.round(x * 100) + '%';
  const tglId = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (+m[3]) + ' ' + BLS[+m[2]] + ' ' + m[1] : ''; };
  let D = null, NOTA = {}, BLN_NOTA = '';
  const namaToko = kode => ((D && D.grup.outlet) || []).filter(o => o.kode === kode).map(o => o.nama)[0] || kode;
  const gagal = msg => { $('tkInfo').innerHTML = '<h1 class="tg-h">Link tidak bisa dibuka</h1><p class="fo-hint">' + esc(msg) + '</p>'; $('tkIsi').innerHTML = ''; };

  async function ambil(p) {
    let last;
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(url(p)); if (r.ok) return r.json(); last = new Error('http_' + r.status); } catch (e) { last = e; }
      await new Promise(ok => setTimeout(ok, 1200 * (i + 1)));
    }
    throw last;
  }
  /** Daftar nota satu bulan: semua faktur outlet TT, retur penuh dipisah di bawah. */
  function notaHtml() {
    const m = NOTA[BLN_NOTA] || { nota: [], retur_penuh: [] };
    const baris = rows => rows.map(f => '<tr><td>' + esc(tglId(f.tgl)) + '</td><td class="wrap-cell"><b>' + esc(f.no_faktur) + '</b><small class="tt-sm">' + esc(namaToko(f.outlet_kode)) +
      (/return/i.test(f.billing_type || '') ? ' · Retur' : '') + '</small></td><td class="n' + (+f.promosi_uang < 0 ? ' tt-neg' : '') + '">' + (+f.promosi_uang ? rp(+f.promosi_uang * C.PPN) : '–') + '</td></tr>').join('');
    const tabel = rows => '<div class="scroll"><table><thead><tr><th>Tanggal</th><th>No faktur</th><th class="n">Promo + PPN</th></tr></thead><tbody>' + baris(rows) + '</tbody></table></div>';
    const tot = m.nota.reduce((s, f) => s + (+f.promosi_uang || 0), 0) * C.PPN;
    return '<p class="fo-hint">' + m.nota.length + ' nota, promo + PPN ' + esc(rp(tot)) + '.</p>' + (m.nota.length ? tabel(m.nota) : '') +
      (m.retur_penuh.length ? '<details class="how"><summary>Retur penuh, tidak dihitung (' + m.retur_penuh.length + ' faktur)</summary><p class="fo-hint">Faktur dan returnya bernilai sama persis, jadi notanya tidak sampai ke toko.</p>' + tabel(m.retur_penuh) + '</details>' : '');
  }
  function unduhExcel(btn) {
    if (!window.XLSX) { btn.textContent = 'Gagal memuat. Muat ulang halaman.'; return; }
    const wb = XLSX.utils.book_new(), nm = D.grup.nama;
    Object.keys(NOTA).sort().forEach(b => {
      const ws = XLSX.utils.aoa_to_sheet(C.barisExcelNota(NOTA[b], namaToko, 'FAKTUR ' + BLN[+b.slice(5, 7)].toUpperCase() + ' ' + b.slice(0, 4) + ' - ' + nm));
      ws['!cols'] = [4, 11, 17, 21, 26, 28, 14, 14, 14, 14, 12, 14, 14].map(w => ({ wch: w }));
      XLSX.utils.book_append_sheet(wb, ws, 'FAKTUR ' + BLS[+b.slice(5, 7)].toUpperCase() + ' ' + b.slice(2, 4));
    });
    XLSX.writeFile(wb, 'Nota_TT_' + nm.replace(/[^A-Za-z0-9]+/g, '_') + '_' + D.grup.tahun + '.xlsx');
    btn.textContent = 'Sudah diunduh';
  }
  function render(d) {
    D = d; NOTA = C.pisahNota(d.data.faktur || []); BLN_NOTA = Object.keys(NOTA).sort().pop() || '';
    const r = C.untukToko(C.ringkasGrup(d.data || {}, d.grup.tahun)), now = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
    const akhir = r.bulan.filter(b => b.ada).map(b => b.b).pop();
    $('tkInfo').innerHTML = '<h1 class="tg-h">' + esc(d.grup.nama) + '</h1><p class="fo-hint">Trading Term ' + esc(String(d.grup.tahun)) + ' dengan PT Unilever Indonesia.' +
      (akhir ? ' Data faktur sampai ' + esc(BLN[+akhir.slice(5, 7)] + ' ' + akhir.slice(0, 4)) + '.' : ' Data faktur belum ada.') + '</p>';
    const kq = r.kuartal.map(q => '<tr><td>Q' + q.q + '</td><td class="n">' + jt(q.target) + '</td><td class="n">' + jt(q.gross) + '</td><td class="n">' + pct(q.pct) + '</td></tr>').join('');
    const real = k => k.cara_bayar === 'tenaga' ? 'Dalam bentuk tenaga' : k.kode === '2.1a' ? jt(r.total.masuk) + ' di faktur' :
      jt(k.dipotong) + ' sudah dipotong' + (k.diajukan ? ', ' + jt(k.diajukan) + ' diajukan' : '');
    const kom = r.komponen.map(k => '<tr><td class="wrap-cell"><b>' + esc(k.komponen) + '</b>' + (k.mekanisme ? '<small class="tt-sm">' + esc(k.mekanisme) + '</small>' : '') + '</td><td class="n">' + jt(k.plan_fy) + '</td><td class="wrap-cell">' + esc(real(k)) + '</td></tr>').join('');
    const mulai = (r.bulan.find(b => b.ada || b.terpakai) || {}).b || now, bl = r.bulan.filter(b => b.b >= mulai && (b.ada || b.terpakai || b.b <= now));   // mulai bulan pertama yang ada datanya
    const pr = bl.map(b => '<tr><td>' + esc(BLS[+b.b.slice(5, 7)]) + '</td><td class="n">' + jt(b.masuk) + '</td><td class="n">' + jt(b.terpakai) + '</td><td class="n' + (b.saldo < 0 ? ' tt-neg' : '') + '">' + jt(b.saldo) + '</td></tr>').join('');
    const batch = {};
    (d.data.klaim || []).forEach(k => { const x = batch[k.batch_id] = batch[k.batch_id] || { program: k.program, aw: k.periode_awal, ak: k.periode_akhir, total: 0, n: 0 }; x.total += +k.total_promo || 0; x.n++; });
    const bs = Object.keys(batch).map(k => batch[k]).sort((a, b) => b.aw.localeCompare(a.aw));
    const add = r.add.map(x => '<li><div class="fo-i"><span class="fo-n"><b>' + esc(x.brief) + '</b><small>Kuartal ' + esc(String(x.kuartal)) + ' · ' + esc(x.status === 'sudah dipotong' ? 'Sudah dipotong' : 'Diajukan') + '</small></span><span class="tt-gm"><span>' + rp(x.nominal) + '</span></span></div></li>').join('');
    $('tkIsi').innerHTML =
      '<section class="card"><div class="st-h"><div><h2>Target vs pencapaian</h2><p>Pembelian dari distributor, termasuk retur.</p></div></div><div class="scroll"><table><thead><tr><th>Kuartal</th><th class="n">Target</th><th class="n">Pencapaian</th><th class="n">%</th></tr></thead><tbody>' + kq +
      '<tr class="tot"><td>Tahun</td><td class="n">' + jt(r.total.target) + '</td><td class="n">' + jt(r.total.gross) + '</td><td class="n">' + pct(r.total.target ? r.total.gross / r.total.target : null) + '</td></tr></tbody></table></div></section>' +
      '<section class="card"><div class="st-h"><div><h2>Budget promo konsumen</h2><p>Masuk = promo di faktur + PPN 11%. Terpakai = klaim promo toko, dihitung di bulan promo dimulai.</p></div></div>' +
      '<dl class="tt-kv"><div><dt>Masuk</dt><dd>' + rp(r.total.masuk) + '</dd></div><div><dt>Terpakai</dt><dd>' + rp(r.total.terpakai) + '</dd></div><div><dt>Sisa</dt><dd class="' + (r.total.saldo < 0 ? 'tt-neg' : '') + '">' + rp(r.total.saldo) + '</dd></div></dl>' +
      '<div class="scroll"><table><thead><tr><th>Bulan</th><th class="n">Masuk</th><th class="n">Terpakai</th><th class="n">Sisa</th></tr></thead><tbody>' + (pr || '<tr><td colspan="4">Belum ada data.</td></tr>') + '</tbody></table></div>' +
      (bs.length ? '<h3 class="tt-q">Klaim yang tercatat</h3><ul class="fo-list">' + bs.map(b => '<li><div class="fo-i"><span class="fo-n"><b>' + esc(b.program) + '</b><small>' + esc(tglId(b.aw) + ' sampai ' + tglId(b.ak) + ' · ' + b.n + ' SKU') + '</small></span><span class="tt-gm"><span>' + rp(b.total) + '</span></span></div></li>').join('') + '</ul>' : '') + '</section>' +
      (BLN_NOTA ? '<section class="card"><div class="st-h"><div><h2>Daftar nota</h2><p>Faktur dari distributor untuk dicocokkan dengan nota di toko. Excel berisi semua bulan, satu sheet per bulan.</p></div></div>' +
        '<div class="tt-f"><div class="f"><label for="tkBln">Bulan</label><select id="tkBln">' + Object.keys(NOTA).sort().reverse().map(b => '<option value="' + esc(b) + '">' + esc(BLN[+b.slice(5, 7)] + ' ' + b.slice(0, 4)) + '</option>').join('') + '</select></div>' +
        '<button type="button" class="btn" id="tkUnduh">Unduh Excel</button></div><div id="tkNota">' + notaHtml() + '</div></section>' : '') +
      '<section class="card"><div class="st-h"><div><h2>Komponen dan pembayaran</h2><p>Nilai plan setahun dan yang sudah dibayarkan.</p></div></div><div class="scroll"><table class="gs"><thead><tr><th>Komponen</th><th class="n">Plan</th><th>Pembayaran</th></tr></thead><tbody>' + kom + '</tbody></table></div>' +
      (add ? '<h3 class="tt-q">Aktivitas tambahan</h3><ul class="fo-list">' + add + '</ul>' : '') + '</section>';
  }
  (async function () {
    if (!/^[a-f0-9]{64}$/.test(TOKEN)) { gagal('Link tidak berlaku. Minta link baru ke Unilever.'); return; }
    if (!FOTO_URL()) { gagal('Halaman belum diaktifkan.'); return; }
    try {
      const d = await ambil('view=tttoko&t=' + encodeURIComponent(TOKEN));
      if (!d || d.error || d.mode !== 'tttoko' || !d.grup || !d.data) { gagal((d && d.message ? d.message + ' ' : 'Link tidak berlaku. ') + 'Minta link baru ke Unilever.'); return; }
      render(d);
      const sel = $('tkBln'), un = $('tkUnduh');
      if (sel) sel.onchange = () => { BLN_NOTA = sel.value; $('tkNota').innerHTML = notaHtml(); };
      if (un) un.onclick = () => unduhExcel(un);
    } catch (e) { gagal('Tidak bisa terhubung. Periksa sinyal lalu muat ulang halaman.'); }
  })();
})();
