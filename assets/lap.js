/* Laporan (tab di Monitoring Harian): gambar laporan salesman atau rekap Supervisor untuk dibagikan ke WA.
   Satu daftar blok dipakai untuk gambar dan teks. Sumber: model Monitoring Harian dan ?view=rank (Banded, Weekly FOP).
   Data yang belum ada ditulis belum ada, tidak ditaksir. */
(function () {
  const BL = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return x ? (+x[3]) + ' ' + BL[+x[2]] + ' ' + x[1] : ''; };
  const nf = new Intl.NumberFormat('id-ID');
  const M = () => window.MonitoringHarian;
  const pc = v => isFinite(v) && v != null ? Math.round(v * 100) + ' %' : '–';

  /** KPI Ranking satu salesman, hanya dari DT-nya sendiri dan bulan yang sama. */
  function kpiOf(x, kode) {
    const r = x.rank, t = r && r.total;
    if (!t || (r.bulan && x.model.periode && r.bulan !== x.model.periode)) return null;
    const row = (t.rows || []).concat(t.belumCukup || []).find(z => String(z.kode) === String(kode) && (!z.dt_kode || !x.model.dt.kode || String(z.dt_kode) === String(x.model.dt.kode)));
    return row ? row.kpi : null;
  }
  const kpi = (k, id) => k && k[id] && !k[id].tanpaData && k[id].n ? k[id] : null;
  const KPI = [['banded', 'Banded', 'hit'], ['fop', 'Weekly FOP', 'weekly']];
  /** Tandai blok dengan bagiannya; bagian yang tidak dipilih dibuang di pilih(). */
  const g = (sec, arr) => arr.map(b => Object.assign(b, { sec }));
  const ISI = {
    saya: [['jual', 'Penjualan'], ['toko', 'Toko belanja hari ini'], ['dist', 'Distribusi bulan berjalan'], ['fokus', 'SKU Fokus terdistribusi'], ['tugas', 'Tugas dari Supervisor']],
    semua: [['jual', 'Penjualan per salesman'], ['banded', 'Banded'], ['fop', 'Weekly FOP'], ['fokus', 'SKU Fokus terdistribusi'], ['p6', 'Penilaian 6P'], ['tugas', 'Tugas perombakan']],
  };
  /** Blok tanpa bagian (judul, catatan) selalu ikut. on = Set kunci bagian, null = semua. */
  const pilih = (blok, on) => on ? blok.filter(b => !b.sec || on.has(b.sec)) : blok;
  const kosong = x => x.rankStatus === 'muat' ? 'memuat' : 'belum ada';

  const kepala = (x, judul) => {
    const data = x.model.lastUploadDate, out = [{ t: 'judul', a: judul, b: x.model.dt.nama + ' · data ' + (tgl(data) || 'belum ada') }];
    if (data && x.hariIni && data !== x.hariIni) out.push({ t: 'catatan', a: 'Data terakhir ' + tgl(data) + ', bukan hari ini.' });
    return out;
  };
  const penjualan = (x, hari, a, t) => {
    const { rpFull, rp } = M(), sisa = Math.max(0, t - a);
    return [{ t: 'bagian', a: 'Penjualan' }, { t: 'baris', a: 'Hari ini', v: rpFull(hari) },
      { t: 'baris', a: 'Bulan berjalan', v: t ? pc(a / t) : '–', s: t ? rp(a) + ' dari ' + rp(t) : rp(a) + ', target belum ada', p: t ? a / t : null },
      { t: 'baris', a: 'Perlu per hari', v: !t ? '–' : !sisa ? 'Target tercapai' : x.model.hkLeft ? rp(sisa / x.model.hkLeft) : '–', s: x.model.hkLeft + ' hari kerja tersisa' }];
  };

  function blokSales(x) {
    const d = x.d, { rp } = M(), k = kpiOf(x, d.kode), out = kepala(x, 'Laporan · ' + d.nama);
    out.push(...g('jual', penjualan(x, d.ss.omsetHariIni, d.ss.aktual, d.ss.target)));
    const t = [{ t: 'bagian', a: 'Toko belanja hari ini: ' + d.hari.toko.length }];
    d.hari.toko.forEach(o => t.push({ t: 'item', a: o.nama || o.kode, v: rp(o.omset) }));
    out.push(...g('toko', t));
    const ds = [{ t: 'bagian', a: 'Distribusi bulan berjalan' }];
    KPI.forEach(([id, nama, f]) => {
      const z = kpi(k, id);
      ds.push(z ? { t: 'baris', a: nama, v: pc(z.pct), s: z[f] + ' dari ' + z.n + ' toko, target ' + pc(z.target), p: z.pct, target: z.target } : { t: 'baris', a: nama, v: kosong(x) });
    });
    const fk = d.sku.iq.fokus;
    ds.push(fk.tot ? { t: 'baris', a: 'SKU Fokus', v: pc(fk.ach / fk.tot), s: fk.ach + ' dari ' + fk.tot + ' SKU toko tercapai', p: fk.ach / fk.tot } : { t: 'baris', a: 'SKU Fokus', v: 'belum ada' });
    out.push(...g('dist', ds));
    const fo = [{ t: 'bagian', a: 'SKU Fokus terdistribusi hari ini: ' + d.hari.fokus.length }];
    const per = new Map(); d.hari.fokus.forEach(f => { if (!per.has(f.kode)) per.set(f.kode, { toko: f.toko || f.kode, sku: [] }); per.get(f.kode).sku.push(f.sku); });
    per.forEach(p => fo.push({ t: 'item', a: p.toko, s: p.sku.join(', ') }));
    out.push(...g('fokus', fo));
    const nm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
    out.push(...g('tugas', blokTugas(x, t => t.penerima_jenis === 'salesman' && nm(t.penerima_nama) === nm(d.nama), 'Tugas dari Supervisor')));
    return out;
  }

  /* ---- 6P dan tugas (server Foto Toko, ?view=p6) ---- */
  const P = () => window.MHP6Calc;
  const p6Kosong = (x, judul) => [{ t: 'bagian', a: judul + ': ' + (x.p6Status === 'muat' ? 'memuat' : x.p6Status === 'mati' ? 'belum diaktifkan' : 'belum ada') }];
  function blokP6(x) {
    if (!x.p6) return p6Kosong(x, 'Penilaian 6P');
    const D = x.p6, r = P().ringkasHari(D.penilaian, D.kategori), nama = id => (D.toko.find(t => t.id === id) || { nama: id }).nama;
    const kd = k => (D.kendala.find(z => z.k === k) || { label: k }).label;
    const out = [{ t: 'bagian', a: 'Penilaian 6P hari ini: ' + r.length + ' toko' }];
    if (!r.length) out.push({ t: 'item', a: 'Belum ada penilaian hari ini' });
    r.forEach(o => {
      const penuh = o.kategori.filter(k => k.skor === 6).length;
      out.push({ t: 'baris', a: nama(o.id), v: String(o.skor_rata).replace('.', ',') + '/6', s: o.kategori.length + ' dari ' + D.kategori.length + ' kategori dinilai, ' + penuh + ' kategori 6/6', p: o.skor_rata / 6, target: 1 });
      o.kategori.filter(k => k.skor < 6).forEach(k => out.push({ t: 'item', a: k.label + ' ' + k.skor + '/6', s: k.gagal.join(', ') + (k.kendala ? '. Kendala: ' + kd(k.kendala) : '') + (k.catatan && k.catatan.length ? '. Catatan: ' + k.catatan.join('; ') : '') }));
      // Foto rak Supervisor per kategori, skor terendah dulu
      const foto = o.kategori.map(k => ({ k, p: D.penilaian.find(z => z.toko_id === o.id && z.kategori === k.k) })).filter(z => z.p && z.p.file_id)
        .map(z => ({ id: z.p.file_id, label: z.k.label + ' ' + z.k.skor + '/6', kurang: z.k.skor < 6 }));
      if (foto.length) out.push({ t: 'grid', items: foto });
    });
    return out;
  }
  /** Tugas yang relevan hari ini: dibuat hari ini, belum selesai, atau selesai hari ini. */
  function blokTugas(x, cocok, judul) {
    if (!x.p6) return p6Kosong(x, judul || 'Tugas perombakan');
    const D = x.p6, hari = D.hari_ini || x.hariIni, now = x.sekarang || (hari + 'T23:59:59');
    const nama = id => (D.toko.find(t => t.id === id) || { nama: id }).nama, kat = k => (D.kategori.find(z => z.k === k) || { label: k }).label;
    const list = D.tugas.filter(cocok || (() => true)).map(t => Object.assign({}, t, { st: P().statusTugas(t, now) }))
      .filter(t => t.st !== 'selesai' || String(t.after_pada).slice(0, 10) === hari || String(t.dibuat_pada).slice(0, 10) === hari);
    const n = s => list.filter(t => t.st === s).length;
    const out = [{ t: 'bagian', a: (judul || 'Tugas perombakan') + ': ' + n('selesai') + ' selesai, ' + n('terlambat') + ' terlambat, ' + (n('baru') + n('before')) + ' berjalan' }];
    if (!list.length) out.push({ t: 'item', a: 'Tidak ada tugas' });
    const urut = { terlambat: 0, baru: 1, before: 2, selesai: 3 };
    list.sort((a, b) => urut[a.st] - urut[b.st]).forEach(t => {
      out.push({ t: 'baris', a: nama(t.toko_id) + ' · ' + kat(t.kategori), v: P().ST[t.st], s: t.penerima_nama + (t.penerima_jenis === 'sba' ? ' (SBA)' : ' (salesman)') + ', batas ' + P().waktu(t.batas), p: t.st === 'terlambat' ? 0 : null, target: 1 });
      if (t.st === 'selesai' && t.before && t.after) out.push({ t: 'foto', ids: [t.before, t.after] });
    });
    return out;
  }

  function blokSpv(x) {
    const { rp } = M(), L = x.model.dsrList, sum = f => L.reduce((n, d) => n + f(d), 0), out = kepala(x, 'Laporan Supervisor');
    const j = penjualan(x, sum(d => d.ss.omsetHariIni), sum(d => d.ss.aktual), sum(d => d.ss.target));
    j.push({ t: 'bagian', a: 'Per salesman: penjualan' });
    L.forEach(d => j.push({ t: 'baris', a: d.nama, v: d.ss.target ? pc(d.ss.aktual / d.ss.target) : '–', s: 'Hari ini ' + rp(d.ss.omsetHariIni) + ', ' + d.hari.toko.length + ' toko', p: d.ss.target ? d.ss.aktual / d.ss.target : null }));
    out.push(...g('jual', j));
    KPI.forEach(([id, nama, f]) => {
      const baris = L.map(d => ({ d, z: kpi(kpiOf(x, d.kode), id) })), ada = baris.filter(b => b.z);
      const a = ada.reduce((n, b) => n + b.z[f], 0), t = ada.reduce((n, b) => n + b.z.n, 0), target = ada.length ? ada[0].z.target : null;
      const k = [{ t: 'bagian', a: nama + (t ? ': ' + a + ' dari ' + t + ' toko, ' + pc(a / t) + ', target ' + pc(target) : ': ' + kosong(x)) }];
      baris.forEach(b => k.push(b.z ? { t: 'baris', a: b.d.nama, v: pc(b.z.pct), s: nama + ' ' + b.z[f] + ' dari ' + b.z.n + ' toko', p: b.z.pct, target: b.z.target } : { t: 'baris', a: b.d.nama, v: '–', s: nama + ' ' + kosong(x) }));
      out.push(...g(id, k));
    });
    const fo = [{ t: 'bagian', a: 'SKU Fokus terdistribusi hari ini: ' + sum(d => d.hari.fokus.length) }];
    L.forEach(d => { const fk = d.sku.iq.fokus; fo.push({ t: 'baris', a: d.nama, v: String(d.hari.fokus.length), s: fk.tot ? 'Bulan berjalan ' + fk.ach + ' dari ' + fk.tot : 'Daftar SKU Fokus belum ada' }); });
    out.push(...g('fokus', fo));
    out.push(...g('p6', blokP6(x)));
    out.push(...g('tugas', blokTugas(x)));
    return out;
  }

  const teks = blok => blok.filter(b => b.t !== 'foto' && b.t !== 'grid').map(b => b.t === 'judul' ? '*' + b.a + '*\n' + b.b : b.t === 'bagian' ? '\n*' + b.a + '*' : b.t === 'catatan' ? b.a
    : b.t === 'item' ? '- ' + b.a + (b.v ? ' ' + b.v : '') + (b.s ? ': ' + b.s : '') : b.a + ': ' + b.v + (b.s ? ' (' + b.s + ')' : '')).join('\n');

  /* ---- gambar ---- */
  const W = 1080, PAD = 56, FONT = 'Geist, system-ui, -apple-system, "Segoe UI", sans-serif';
  const C = { bg: '#FFFFFF', ink: '#18181B', ink2: '#52525B', line: '#E4E4E7', amb: '#F5A623', bad: '#B91C1C', shell: '#18181B', shellInk: '#EDEDED', shellInk2: '#A1A1AA' };
  const STYLE = { judul: [600, 52], sub: [400, 34], bagian: [600, 36], label: [400, 36], nilai: [600, 36], kecil: [400, 30] };
  const huruf = (g, s) => { g.font = STYLE[s][0] + ' ' + STYLE[s][1] + 'px ' + FONT; };
  function bungkus(g, t, lebar) {
    const out = []; let cur = '';
    String(t).split(/\s+/).forEach(w => {
      const coba = cur ? cur + ' ' + w : w;
      if (g.measureText(coba).width <= lebar || !cur) cur = coba; else { out.push(cur); cur = w; }
      while (g.measureText(cur).width > lebar && cur.length > 1) { let n = cur.length - 1; while (n > 1 && g.measureText(cur.slice(0, n)).width > lebar) n--; out.push(cur.slice(0, n)); cur = cur.slice(n); }
    });
    if (cur) out.push(cur);
    return out;
  }
  /** Dua lintasan: lintasan pertama mengukur tinggi, kedua menggambar, jadi daftar panjang tidak pernah terpotong. */
  function lukis(g, blok, gambar) {
    let y = 0;
    const tulis = (t, s, x, yy, warna, kanan) => { huruf(g, s); if (!gambar) return; g.fillStyle = warna; g.textAlign = kanan ? 'right' : 'left'; g.fillText(t, x, yy); };
    const paragraf = (t, s, lebar, warna, tinggi) => { huruf(g, s); bungkus(g, t, lebar).forEach(l => { y += tinggi; tulis(l, s, PAD, y, warna); }); };
    blok.forEach(b => {
      if (b.t === 'judul') {
        huruf(g, 'judul'); const j = bungkus(g, b.a, W - 2 * PAD); huruf(g, 'sub'); const s = bungkus(g, b.b, W - 2 * PAD);
        const h = 48 + j.length * 64 + s.length * 48 + 40;
        if (gambar) { g.fillStyle = C.shell; g.fillRect(0, y, W, h); g.fillStyle = C.amb; g.fillRect(PAD, y + 32, 64, 8); }
        let yy = y + 48; j.forEach(l => { yy += 64; tulis(l, 'judul', PAD, yy, C.shellInk); }); s.forEach(l => { yy += 48; tulis(l, 'sub', PAD, yy, C.shellInk2); });
        y += h;
      } else if (b.t === 'foto') {
        const H = 360, w = (W - 2 * PAD - 16) / 2;
        y += 8;
        b.ids.forEach((id, i) => {
          const x0 = PAD + i * (w + 16), im = IMG[id];
          if (gambar) {
            g.fillStyle = '#F4F4F5'; g.fillRect(x0, y, w, H);
            if (im && im.complete && im.naturalWidth) { const k = Math.min(w / im.naturalWidth, (H - 48) / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k; g.drawImage(im, x0 + (w - iw) / 2, y + 48 + (H - 48 - ih) / 2, iw, ih); }
          }
          tulis(i ? 'After' : 'Before', 'kecil', x0 + 12, y + 34, C.ink2);
        });
        y += H + 8;
      } else if (b.t === 'grid') {
        const K = 3, gap = 16, w = (W - 2 * PAD - gap * (K - 1)) / K, H = 300;
        b.items.forEach((it, i) => {
          const c = i % K, r = Math.floor(i / K), x0 = PAD + c * (w + gap), y0 = y + 16 + r * (H + gap), im = IMG[it.id];
          if (gambar) {
            g.fillStyle = '#F4F4F5'; g.fillRect(x0, y0, w, H);
            if (im && im.complete && im.naturalWidth) { const k = Math.min(w / im.naturalWidth, (H - 48) / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k; g.drawImage(im, x0 + (w - iw) / 2, y0 + 48 + (H - 48 - ih) / 2, iw, ih); }
          }
          huruf(g, 'kecil'); const lab = bungkus(g, it.label, w - 16)[0] || '';
          tulis(lab, 'kecil', x0 + 8, y0 + 34, it.kurang ? C.bad : C.ink2);
        });
        y += 16 + Math.ceil(b.items.length / K) * (H + gap);
      } else if (b.t === 'catatan') { y += 8; paragraf(b.a, 'kecil', W - 2 * PAD, C.bad, 44); }
      else if (b.t === 'bagian') { y += 32; if (gambar) { g.fillStyle = C.line; g.fillRect(PAD, y, W - 2 * PAD, 2); } y += 8; paragraf(b.a, 'bagian', W - 2 * PAD, C.ink, 48); y += 8; }
      else {
        huruf(g, 'nilai'); const lv = b.v ? g.measureText(b.v).width : 0;
        huruf(g, 'label'); const l = bungkus(g, b.a, W - 2 * PAD - lv - 32);
        const kurang = b.p != null && b.p < (b.target != null ? b.target : 0.8);
        l.forEach((t, i) => { y += 48; tulis(t, 'label', PAD, y, C.ink); if (!i && b.v) tulis(b.v, 'nilai', W - PAD, y, kurang ? C.bad : C.ink, true); });
        if (b.s) paragraf(b.s, 'kecil', W - 2 * PAD, C.ink2, 40);
        y += 8;
      }
    });
    return y + 48;
  }
  function gambar(canvas, blok) {
    const g = canvas.getContext('2d');
    canvas.width = W; canvas.height = 10;
    const h = Math.ceil(lukis(g, blok, false));
    canvas.height = h; g.fillStyle = C.bg; g.fillRect(0, 0, W, h);
    lukis(g, blok, true);
    return h;
  }

  /* ---- tab ---- */
  let MODE = '', BUKA = false;
  const IMG = {};   // file_id -> Image, foto before/after tugas selesai
  const S6 = { key: '', status: '', data: null, at: 0 };
  const fotoUrl = () => (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
  const fUrl = p => fotoUrl() + (fotoUrl().includes('?') ? '&' : '?') + p;
  /** Data 6P dan tugas DT ini dari server Foto Toko, dimuat sekali per 5 menit. */
  function muatP6(code, dt, selesai) {
    if (!fotoUrl()) { S6.status = 'mati'; return; }
    const key = code + '|' + dt;
    if (S6.key !== key) { S6.key = key; S6.status = ''; S6.data = null; S6.at = 0; }
    if (S6.status === 'muat' || Date.now() - S6.at < (S6.status === 'gagal' ? 15e3 : 3e5)) return;
    S6.status = 'muat'; S6.at = Date.now();
    fetch(fUrl('view=p6&code=' + encodeURIComponent(code) + (dt ? '&dt=' + encodeURIComponent(dt) : ''))).then(r => r.json()).then(d => {
      if (S6.key !== key) return;
      if (d && d.mode === 'p6') { S6.data = d; S6.status = 'ok'; } else S6.status = 'gagal';
      selesai();
    }).catch(() => { if (S6.key === key) { S6.status = 'gagal'; selesai(); } });
  }
  function muatFoto(blok, code, dt, selesai) {
    const ids = [];
    blok.filter(b => b.t === 'foto').slice(0, 4).forEach(b => ids.push(...b.ids));
    blok.filter(b => b.t === 'grid').forEach(b => ids.push(...b.items.slice(0, 15).map(i => i.id)));
    ids.forEach(id => {
      if (IMG[id]) return;
      const im = IMG[id] = new Image();
      im.onload = selesai;
      fetch(fUrl('view=p6img&code=' + encodeURIComponent(code) + (dt ? '&dt=' + encodeURIComponent(dt) : '') + '&file=' + encodeURIComponent(id))).then(r => r.json())
        .then(d => { if (d && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(String(d.data))) im.src = d.data; }).catch(() => { /* tanpa foto */ });
    });
  }
  /** Bagian yang dipilih untuk satu jenis laporan, tersimpan di perangkat ini. Bawaan: semua. */
  const isiOf = mode => {
    const all = ISI[mode].map(i => i[0]);
    try { const v = JSON.parse(localStorage.getItem('mh_lap_isi_' + mode) || 'null'); if (Array.isArray(v)) { const s = new Set(v.filter(k => all.includes(k))); if (s.size) return s; } } catch (e) { /* salinan rusak */ }
    return new Set(all);
  };   // 'saya' | 'semua'; '' = ikut peran akun
  const peranSpv = () => { try { const m = JSON.parse(localStorage.getItem('mh_who') || 'null'); return !!m && /^(supervisor|spv)\b/i.test(m.jabatan || ''); } catch (e) { return false; } };
  const hariIni = () => { const n = new Date(Date.now() + 9 * 3600e3); return n.toISOString().slice(0, 10); };   // WIT

  /** ctx = { model, d(), code, toast } */
  function render(el, ctx) {
    const lukisTab = () => {
      if (el.hidden) return;
      const J = window.MHJasper, mode = MODE || (peranSpv() ? 'semua' : 'saya'), d = ctx.d();
      if (!ctx.model.dsrList.length || !d) { el.innerHTML = '<section class="card"><div class="empty">Belum ada salesman aktif di DT ini</div></section>'; return; }
      const x = { model: ctx.model, d, rank: J.data('rank'), rankStatus: J.data('rank') ? 'ok' : J.status('rank'), hariIni: hariIni(), p6: S6.data, p6Status: S6.status, sekarang: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) };
      const on = isiOf(mode), blok = pilih(mode === 'semua' ? blokSpv(x) : blokSales(x), on), isi = teks(blok);
      const daftar = ISI[mode], n = daftar.filter(i => on.has(i[0])).length;
      const nama = 'laporan-' + (mode === 'semua' ? 'supervisor' : d.nama).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + (ctx.model.lastUploadDate || 'data') + '.png';
      const tombol = (m, t) => '<button type="button" class="chip" data-lm="' + m + '" aria-pressed="' + (mode === m) + '">' + t + '</button>';
      el.innerHTML = '<section class="card st-top"><div class="st-h"><h2>Laporan</h2><p>' + (mode === 'semua' ? 'Rekap semua salesman, untuk dikirim Supervisor' : 'Pilih nama di atas, lalu bagikan ke Supervisor') + '</p></div>' +
        '<div class="chips" role="group" aria-label="Jenis laporan">' + tombol('saya', 'Salesman') + tombol('semua', 'Supervisor') + '</div>' +
        '<details class="po-sl lap-isi"' + (BUKA ? ' open' : '') + '><summary><span class="po-sl-l">Isi laporan</span><b>' + (n === daftar.length ? 'Semua bagian' : n + ' dari ' + daftar.length + ' bagian') + '</b></summary><div class="po-sl-b"><ul class="po-sl-list">' +
        daftar.map(i => '<li><label><input type="checkbox" data-lisi="' + i[0] + '"' + (on.has(i[0]) ? ' checked' : '') + '><span><b>' + i[1] + '</b></span></label></li>').join('') + '</ul></div></details>' +
        '<div class="lap-act"><button type="button" class="btn main" data-lbagi>Bagikan gambar</button><button type="button" class="btn plain" data-lsalin>Salin teks</button></div></section>' +
        '<section class="card st-top"><canvas class="lap-img" role="img" aria-label="Pratinjau gambar laporan"></canvas><details class="how"><summary>Versi teks</summary><pre class="lap-txt"></pre></details></section>';
      const cv = el.querySelector('canvas'), pre = el.querySelector('.lap-txt');
      pre.textContent = isi;
      cv.dataset.tinggi = gambar(cv, blok);
      if (ctx.code) muatFoto(blok, ctx.code, ctx.model.dt.kode, lukisTab);
      el.querySelectorAll('[data-lm]').forEach(b => { b.onclick = () => { MODE = b.dataset.lm; lukisTab(); }; });
      const det = el.querySelector('.lap-isi'); det.ontoggle = () => { BUKA = det.open; };
      el.querySelectorAll('[data-lisi]').forEach(c => { c.onchange = () => {
        const s = new Set([...el.querySelectorAll('[data-lisi]:checked')].map(z => z.dataset.lisi));
        if (!s.size) { c.checked = true; ctx.toast('Pilih minimal satu bagian'); return; }
        try { localStorage.setItem('mh_lap_isi_' + mode, JSON.stringify([...s])); } catch (e) { /* mode privat */ }
        lukisTab(); const z = el.querySelector('[data-lisi="' + c.dataset.lisi + '"]'); if (z) z.focus({ preventScroll: true });
      }; });
      el.querySelector('[data-lsalin]').onclick = () => navigator.clipboard.writeText(isi).then(() => ctx.toast('Teks disalin'), () => ctx.toast('Browser tidak mengizinkan salin otomatis'));
      el.querySelector('[data-lbagi]').onclick = () => cv.toBlob(blob => {
        if (!blob) { ctx.toast('Gambar gagal dibuat'); return; }
        const file = new File([blob], nama, { type: 'image/png' });
        const unduh = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); ctx.toast('Gambar diunduh, lampirkan di WA'); };
        if (mode === 'semua' && peranSpv() && fotoUrl() && ctx.code) fetch(fotoUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'kirimLaporan', code: ctx.code, dt: ctx.model.dt.kode, ringkasan: isi.slice(0, 2000) }) }).catch(() => { /* rekap saja, gambar tetap dibagikan */ });
        if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') unduh(); }); else unduh();
      }, 'image/png');
    };
    lukisTab();
    if (ctx.code) { window.MHJasper.muat(ctx.code, 'rank', lukisTab); muatP6(ctx.code, ctx.model.dt.kode, lukisTab); }
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(lukisTab);
  }
  window.MHLap = { blokSales, blokSpv, blokP6, blokTugas, teks, gambar, render, pilih, ISI };
})();
