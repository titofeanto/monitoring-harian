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
    saya: [['jual', 'Penjualan'], ['toko', 'Toko belanja'], ['dist', 'Distribusi bulan berjalan'], ['fokus', 'SKU Fokus terdistribusi'], ['tugas', 'Tugas dari Supervisor']],
    harian: [['ringkas', 'Capaian DT'], ['target', 'Target insentif terdekat'], ['dsr', 'Per salesman'], ['bu', 'Per business unit'], ['asrt', 'Assortment dan ECO'], ['fop', 'Weekly FOP']],
    semua: [['jual', 'Penjualan per salesman'], ['banded', 'Banded'], ['fop', 'Weekly FOP'], ['fokus', 'SKU Fokus terdistribusi'], ['p6', 'Penilaian 6P'], ['tugas', 'Tugas perombakan']],
  };
  /** Blok tanpa bagian (judul, catatan) selalu ikut. on = Set kunci bagian, null = semua. */
  const pilih = (blok, on) => on ? blok.filter(b => !b.sec || on.has(b.sec)) : blok;
  /** Daftar SKU diringkas per merek (kata pertama nama SKU), terbanyak dulu: "Rinso 5 · Dove 4". */
  const merek = n => { const w = String(n || '').trim().split(/\s+/)[0] || '?'; return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); };
  const ringkasSku = list => { const m = new Map(); list.forEach(n => { const k = merek(n); m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(e => e[0] + ' ' + e[1]).join(' · '); };
  const kosong = x => x.rankStatus === 'muat' ? 'memuat' : x.rankStatus === 'gagal' ? 'gagal dimuat, buka ulang tab' : 'belum ada';
  /** Label varian dari server: "(toko pilihan HO)" atau "(semua outlet)"; kosong bila respons lama tanpa varian. */
  const tag = x => x.rank && x.rank.toko ? ' (' + (x.rank.toko === 'semua' ? 'semua outlet' : 'toko pilihan HO') + ')' : '';
  const infoDt = x => ((x.rank && x.rank.dts) || []).find(d => String(d.kode) === String(x.model.dt.kode)) || {};
  /** Alasan sebuah KPI distribusi kosong, supaya "belum ada" tidak membingungkan. Banded dan FOP dihitung per toko untuk satu bulan, bukan per hari. */
  const alasan = (x, k, id) => {
    if (x.rankStatus === 'muat' || x.rankStatus === 'gagal') return kosong(x);
    const al = infoDt(x).alasan || [];
    if (id === 'banded' && al.indexOf('daftar_banded_kosong') >= 0) return 'daftar SKU Banded belum diupload';
    if (al.indexOf('tanpa_toko_pilihan') >= 0 && x.rank.toko === 'pilihan') return 'belum ada toko ditandai remark di Outlet Master';
    if (!k) return 'salesman belum punya toko di data bulan ini';
    const z = k[id];
    if (!z) return 'belum ada';
    if (z.tanpaData || !z.n) return id === 'banded' && z.tanpaData ? 'belum ada toko dengan daftar Banded' : 'belum ada toko atas nama salesman ini';
    return 'belum ada';
  };

  const kepala = (x, judul) => {
    const data = x.model.lastUploadDate, out = [{ t: 'judul', a: judul, b: x.model.dt.nama + ' · data ' + (tgl(data) || 'belum ada') }];
    if (data && x.hariIni && data !== x.hariIni) out.push({ t: 'catatan', a: 'Data terakhir ' + tgl(data) + ', bukan hari ini.' });
    return out;
  };
  /** Status hari data terakhir: omset hari itu dibanding kebutuhan harian = kekurangan sebelum hari itu / hari kerja tersisa (termasuk hari itu). */
  const statusHari = (x, hari, kemarin, t) => {
    if (!t) return null;
    const awal = Math.max(0, t - kemarin), m = x.model;
    if (!m.lastUploadDate) return null;
    const hk = m.hkBeforeData == null ? m.hkLeft : m.hkTotal - m.hkBeforeData;
    if (m.hkBeforeData != null && m.hkBeforeData === m.hkThroughData) return null;
    if (!awal) return { tercapai: true };
    if (!hk) return null;
    const perlu = awal / hk;
    return { perlu, ok: hari >= perlu, selisih: Math.max(0, perlu - hari) };
  };
  const hariData = x => x.model.lastUploadDate && x.model.lastUploadDate === x.hariIni ? 'hari ini' : tgl(x.model.lastUploadDate) || 'tanpa tanggal';
  const labelHari = x => hariData(x) === 'hari ini' ? 'Hari ini' : 'Hari terakhir (' + hariData(x) + ')';
  const laju = m => m.hkTotal ? (m.hkThroughData ?? m.hkRun) / m.hkTotal : NaN;
  const sisaKerja = x => {
    const m = x.model;
    if (m.periodeLihat) return 0;
    return m.hkThroughData == null ? m.hkLeft : Math.max(0, Math.min(m.hkLeft, m.hkTotal - m.hkThroughData));
  };
  const penjualan = (x, hari, a, t, kemarin) => {
    const { rpFull, rp } = M(), sisa = Math.max(0, t - a), st = statusHari(x, hari, kemarin, t), lb = labelHari(x);
    return [{ t: 'bagian', a: 'Bulan berjalan (MTD)' },
      { t: 'baris', a: 'Capaian', target: laju(x.model), v: t ? pc(a / t) : '–', s: t ? rp(a) + ' dari ' + rp(t) + (sisa ? ', kurang ' + rp(sisa) : '') : rp(a) + ', target belum ada', p: t ? a / t : null },
      ...(t && isFinite(laju(x.model)) ? [{t:'baris',a:'Laju hari kerja',v:pc(laju(x.model)),s:'Selisih '+nf.format(Math.round((a/t-laju(x.model))*1000)/10)+' poin'}] : []),
      { t: 'baris', a: 'Perlu per hari', v: !t ? '–' : !sisa ? 'Target tercapai' : sisaKerja(x) ? rp(sisa / sisaKerja(x)) : '–', s: sisaKerja(x) + ' hari kerja tersisa' },
      { t: 'bagian', a: lb },
      { t: 'baris', a: 'Omset', v: rpFull(hari), s: st && st.perlu ? 'Kebutuhan ' + hariData(x) + ' ' + rp(st.perlu) : '' },
      ...(st && st.ok && hari > st.perlu ? [{ t:'baris', a:'Di atas target harian', v:'+' + rp(hari-st.perlu) }] : []),
      st ? { t: 'baris', a: 'Status', v: st.tercapai ? 'Target bulan tercapai' : st.ok ? 'OK' : 'Kurang ' + rp(st.selisih), s: st.tercapai ? '' : st.ok ? hari === st.perlu ? 'Sesuai kebutuhan harian' : 'Di atas kebutuhan harian' : 'Di bawah kebutuhan harian', p: st.tercapai || st.ok ? 1 : hari / st.perlu, target: 1 } : { t: 'baris', a: 'Status', v: '–', s: 'Target atau hari kerja belum ada' }];
  };

  function blokSales(x) {
    const d = x.d, { rp } = M(), k = kpiOf(x, d.kode), out = kepala(x, 'Laporan · ' + d.nama);
    out.push(...g('jual', penjualan(x, d.ss.omsetHariIni, d.ss.aktual, d.ss.target, d.ss.omsetKemarin)));
    const t = [{ t: 'bagian', a: 'Toko belanja ' + hariData(x) + ': ' + d.hari.toko.length }];
    const positif = d.hari.toko.filter(o => o.omset > 0);
    if (positif.length) t.push({ t: 'baris', a: 'Rata-rata per toko positif', v: rp(positif.reduce((sum, o) => sum + o.omset, 0) / positif.length) });
    d.hari.toko.forEach(o => t.push({ detail: true, t: 'item', a: o.nama || o.kode, v: rp(o.omset) }));
    out.push(...g('toko', t));
    const ds = [{ t: 'bagian', a: 'Distribusi bulan berjalan' }];
    KPI.forEach(([id, nama, f]) => {
      const z = kpi(k, id);
      ds.push(z ? { t: 'baris', a: nama + tag(x), v: pc(z.pct), s: z[f] + ' dari ' + z.n + ' toko, target ' + pc(z.target), p: z.pct, target: z.target } : { t: 'baris', a: nama + tag(x), v: 'belum ada', s: alasan(x, k, id) });
    });
    if (d.eco?.pjp) ds.push({t:'baris', a:'ECO', v:pc(d.eco.tx/d.eco.pjp), s:d.eco.tx+' dari '+d.eco.pjp+' toko'});
    if (d.asrt?.target) ds.push({t:'baris', a:'Assortment', v:pc(d.asrt.aktual/d.asrt.target), s:d.asrt.aktual+' dari '+d.asrt.target+' lines'});
    const fk = d.sku.iq.fokus;
    ds.push(fk.tot ? { t: 'baris', a: 'SKU Fokus', v: pc(fk.ach / fk.tot), s: fk.ach + ' dari ' + fk.tot + ' SKU toko tercapai', p: fk.ach / fk.tot } : { t: 'baris', a: 'SKU Fokus', v: 'belum ada' });
    const risiko = ds.filter(b => b.target > 0 && b.p != null && b.p < b.target);
    if (risiko.length) ds.push({ t:'item', a:'Perlu perhatian', s:risiko.map(b => b.a.split(' (')[0]+' kurang '+nf.format(Math.round((b.target-b.p)*1000)/10)+' poin').join(', ') });
    out.push(...g('dist', ds));
    const fo = [{ t: 'bagian', a: 'SKU Fokus terdistribusi ' + hariData(x) + ': ' + d.hari.fokus.length }];
    const per = new Map(); d.hari.fokus.forEach(f => { if (!per.has(f.kode)) per.set(f.kode, { toko: f.toko || f.kode, sku: [] }); per.get(f.kode).sku.push(f.sku); });
    per.forEach(p => fo.push({ detail: true, t: 'baris', a: p.toko, v: p.sku.length + ' SKU', s: ringkasSku(p.sku) }));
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
    const tanggal = D.hari_ini && D.hari_ini !== x.hariIni ? tgl(D.hari_ini) : 'hari ini';
    const out = [{ t: 'bagian', a: 'Penilaian 6P ' + tanggal + ': ' + r.length + ' toko' }];
    if (!r.length) out.push({ t: 'item', a: 'Belum ada penilaian ' + tanggal });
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

  function perhatian(x) {
    const m = x.model, tf = laju(m);
    const tertinggal = m.dsrList.filter(d => d.ss.target > 0 && d.ss.aktual / d.ss.target < tf)
      .sort((a,b) => (b.ss.target*tf-b.ss.aktual) - (a.ss.target*tf-a.ss.aktual));
    const out = [];
    if (tertinggal.length) out.push({t:'baris', a:'Di bawah laju '+pc(tf), v:tertinggal.length+' DSR',
      s:'Prioritas coaching · '+tertinggal.slice(0,3).map(d => d.nama+' kurang '+M().rp(d.ss.target*tf-d.ss.aktual)).join(', ')});
    const belum = m.dsrList.reduce((n,d) => n + Math.max(0,(d.eco?.pjp || 0)-(d.eco?.tx || 0)),0);
    if (belum) out.push({t:'baris',a:'PJP belum transaksi',v:belum+' toko'});
    return out;
  }

  function blokSpv(x) {
    const { rp } = M(), L = x.model.dsrList, sum = f => L.reduce((n, d) => n + f(d), 0), out = kepala(x, 'Laporan Supervisor');
    const j = penjualan(x, sum(d => d.ss.omsetHariIni), sum(d => d.ss.aktual), sum(d => d.ss.target), sum(d => d.ss.omsetKemarin));
    j.push(...perhatian(x), { t: 'bagian', a: 'Per salesman: penjualan' });
    const capaian = d => d.ss.target ? d.ss.aktual / d.ss.target : -Infinity;
    [...L].sort((a,b) => capaian(b) - capaian(a)).forEach((d,i) => {
      const nilai = capaian(d), hk = sisaKerja(x);
      const perlu = hk && d.ss.target > d.ss.aktual ? ', perlu ' + rp((d.ss.target-d.ss.aktual)/hk) + '/hari' : '';
      j.push({ t:'baris', a: (isFinite(nilai) ? (i+1)+'. ' : '') + d.nama, v:pc(nilai),
        s:labelHari(x)+' '+rp(d.ss.omsetHariIni)+', '+d.hari.toko.length+' toko'+perlu,
        p:isFinite(nilai) ? nilai : null, target:laju(x.model) });
    });
    out.push(...g('jual', j));
    KPI.forEach(([id, nama, f]) => {
      const baris = L.map(d => ({ d, z: kpi(kpiOf(x, d.kode), id) })), ada = baris.filter(b => b.z);
      const a = ada.reduce((n, b) => n + b.z[f], 0), t = ada.reduce((n, b) => n + b.z.n, 0), target = ada.length ? ada[0].z.target : null;
      const k = [{ t: 'bagian', a: nama + tag(x) + (t ? ': ' + a + ' dari ' + t + ' toko, ' + pc(a / t) + ', target ' + pc(target) : ': ' + kosong(x)) }];
      baris.forEach(b => k.push(b.z ? { detail:true, t: 'baris', a: b.d.nama, v: pc(b.z.pct), s: nama + ' ' + b.z[f] + ' dari ' + b.z.n + ' toko', p: b.z.pct, target: b.z.target } : { t: 'baris', a: b.d.nama, v: '–', s: nama + ' ' + kosong(x) }));
      out.push(...g(id, k));
    });
    const fo = [{ t: 'bagian', a: 'SKU Fokus terdistribusi ' + hariData(x) + ': ' + sum(d => d.hari.fokus.length) }];
    L.forEach(d => { const fk = d.sku.iq.fokus; fo.push({ detail:true, t: 'baris', a: d.nama, v: String(d.hari.fokus.length), s: fk.tot ? 'Bulan berjalan ' + fk.ach + ' dari ' + fk.tot : 'Daftar SKU Fokus belum ada' }); });
    out.push(...g('fokus', fo));
    out.push(...g('p6', blokP6(x)));
    out.push(...g('tugas', blokTugas(x)));
    return out;
  }

  /* ---- Laporan harian untuk grup: ringkasan capaian SS DT, per salesman, per business unit ---- */
  const nf1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }), nf2 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
  const jt = v => { if (v == null || !isFinite(v)) return '–'; const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 1e9 ? s + nf2.format(a / 1e9) + ' M' : a >= 1e6 ? s + nf1.format(a / 1e6) + ' Jt' : s + nf.format(Math.round(a / 1e3)) + ' rb'; };
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'], TIER = { bawah: 'Batas bawah', achieve: 'Achieve', juara: 'Juara' };
  const tglHari = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? HARI[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] + ' ' + tgl(iso) : ''; };
  const tglPendek = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? (+m[3]) + ' ' + BL[+m[2]] : ''; };
  /** Senin sampai Minggu yang memuat tanggal iso (YYYY-MM-DD). */
  const pekan = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return ''; const u = Date.UTC(+m[1], +m[2] - 1, +m[3]), w = (new Date(u).getUTCDay() + 6) % 7, f = t => new Date(t).toISOString().slice(0, 10); return tglPendek(f(u - w * 864e5)) + ' sampai ' + tglPendek(f(u + (6 - w) * 864e5)); };
  /** Aturan tier insentif (tab KPI) untuk satu jenis KPI; yang khusus DSR hanya untuk DSR itu. */
  const komp = (m, tipe, d) => { const l = ((m.rules && m.rules.comps) || []).filter(c => c.tipe === tipe && (!d || !(c.dsr || []).length || c.dsr.indexOf(d.kode) >= 0)); return l.find(c => !(c.dsr || []).length) || l[0] || null; };
  /** Tangga tier dari batas bawah ke juara. bulat = target dibulatkan ke atas (lines, toko). hk = hari kerja tersisa. */
  function tangga(tiers, A, T, hk, bulat) {
    if (!tiers || !T) return [];
    return ['bawah', 'achieve', 'juara'].filter(k => tiers[k] > 0).map(k => {
      const raw = T * tiers[k], target = bulat ? Math.ceil(raw - 1e-9) : raw, kurang = Math.max(0, target - A), ok = A >= target - 1e-9;
      return { k, nama: TIER[k], thr: tiers[k], target, kurang, ok, perHari: !ok && hk ? kurang / hk : null };
    });
  }
  const terdekat = tg => tg.find(r => !r.ok) || null;
  const hasilKe = (n, unit) => nf1.format(Math.round(n * 10) / 10) + ' ' + unit;

  /** Tiga gambar laporan harian grup: omset (SSV), assortment dan ECO, Weekly FOP. Tiap gambar punya judul sendiri. */
  function grupHarian(x, on) {
    const semua = blokHarianGrup(x), out = [];
    semua.forEach(gr => { const b = pilih(gr.blok, on); if (b.some(z => z.sec)) out.push({ id: gr.id, nama: gr.nama, blok: b }); });
    return out;
  }
  function blokHarian(x) { return [].concat(...blokHarianGrup(x).map(gr => gr.blok)); }
  const TSING = { bawah: 'Bawah', achieve: 'Achieve', juara: 'Juara' };
  /** Baris tabel "target yang dikejar": tier terdekat, kekurangan, dan usaha per hari. fmt/unit mengubah angka jadi teks. */
  function barisKejar(nama, aktualTeks, pctTeks, tg, fmtKurang, fmtHari, merah) {
    const nx = terdekat(tg), akhir = tg.length ? tg[tg.length - 1] : null;
    return { c: [nama, aktualTeks, pctTeks, nx ? TSING[nx.k] : akhir ? TSING[akhir.k] : '–', nx ? fmtKurang(nx.kurang) : akhir ? 'Tercapai' : '–', nx && nx.perHari != null ? fmtHari(nx.perHari) : '–'], merah: merah ? [2] : [], tebal: [4, 5], tg };
  }
  const WK = [300, 150, 100, 150, 150, 118], KOLOM = nama => [nama, 'MTD', '%', 'Terdekat', 'Kurang', 'Per hari'];
  const txKejar = r => r.c[3] === '–' ? '- ' + r.c[0] + ': ' + r.c[2] + ', tier belum tersedia' : '- ' + r.c[0] + ': ' + r.c[2] + ', ' + (r.c[4] === 'Tercapai' ? 'semua tier tercapai' : r.c[3] + ' kurang ' + r.c[4] + ', ' + r.c[5] + ' per hari');

  /** Tiga gambar laporan harian grup: omset (SSV), assortment dan ECO, Weekly FOP. Tiap gambar punya judul sendiri. */
  function blokHarianGrup(x) {
    const m = x.model, L = m.dsrList, sum = f => L.reduce((n, d) => n + f(d), 0), tf = laju(m), data = m.lastUploadDate, hk = sisaKerja(x);
    const bukan = data && x.hariIni && data !== x.hariIni ? { t: 'catatan', a: 'Data terakhir ' + tgl(data) + ', bukan hari ini.' } : null;
    const judul = (a, b, logo) => [Object.assign({ t: 'judul', a, b }, logo ? { logo: true } : {})].concat(bukan ? [bukan] : []);
    const dtNama = m.dt.nama, hariData = data ? tglHari(data) : 'belum ada', comps = (m.rules && m.rules.comps) || [];
    const A = sum(d => d.ss.aktual), T = sum(d => d.ss.target), K = sum(d => d.ss.omsetKemarin), H = sum(d => d.ss.omsetHariIni), sisa = Math.max(0, T - A);
    const lbOmset = data && data === x.hariIni ? 'Omset hari ini, ' + hariData : 'Omset ' + hariData;
    const perHari = (a, t) => !t ? '–' : t <= a ? 'Tercapai' : hk ? jt((t - a) / hk) : '–';
    const kurang = (a, t) => t && a < t * (isFinite(tf) ? tf : 0.8);
    const cek = st => !st ? { v: '–', bad: false } : st.tercapai ? { v: 'Tercapai', bad: false } : st.ok ? { v: 'OK', bad: false } : { v: 'Kurang', bad: true };
    const stT = statusHari(x, H, K, T), cT = cek(stT), jtP = v => jt(v);
    const kBu = b => comps.find(c => c.tipe === 'ss_bu' && c.bu === b && !(c.dsr || []).length) || null, adaBu = comps.some(c => c.tipe === 'ss_bu');
    const PER = hk ? 'Per hari = kekurangan ÷ ' + hk + ' hari kerja tersisa.' : 'Hari kerja sudah selesai.';

    /* ---- gambar 1: omset (SSV) ---- */
    const f1 = judul('Monitoring Harian · Secondary Sales', dtNama + ' · omset s.d. ' + hariData, true);
    f1.push(...g('ringkas', [{ t: 'hero', p: T ? A / T : null, sub: 'MTD ' + jt(A) + ' dari ' + jt(T) + (!T ? ', target belum ada' : T > A ? ', kurang ' + jt(sisa) : ', tercapai'), tf,
      stat: [['Hari kerja', (m.hkThroughData ?? m.hkRun) + ' dari ' + m.hkTotal], ['Sisa', hk + ' hari'], ['Perlu per hari', perHari(A, T)]],
      judul2: lbOmset, stat2: [['Omset', jt(H)], ['Kebutuhan', stT && stT.perlu ? jt(stT.perlu) : '–'], ['Status', cT.v + (stT && !stT.ok && !stT.tercapai ? ' ' + jt(stT.selisih) : ''), cT.bad]] }]));
    f1.push(...g('ringkas', perhatian(x)));
    const kSS = comps.filter(c => c.tipe === 'ss_total').find(c => !(c.dsr || []).length) || comps.find(c => c.tipe === 'ss_total') || null, tgSS = kSS ? tangga(kSS.tiers, A, T, hk, false) : [], nxS = terdekat(tgSS);
    if (T) {
      const bl = [{ t: 'bagian', a: 'Target insentif DT' }];
      if (tgSS.length) bl.push({ t: 'tabel', kolom: ['Tier', 'Target', 'Kurang', 'Per hari'], w: [330, 220, 220, 198], tebal: [2, 3],
        baris: tgSS.map(r => ({ c: [r.nama + ' ' + pc(r.thr), jt(r.target), r.ok ? 'Tercapai' : jt(r.kurang), r.ok ? '–' : jt(r.perHari)], hl: nxS === r, merah: [], tebal: [2, 3] })),
        tx: r => '- ' + r.c[0] + ': ' + (r.c[2] === 'Tercapai' ? 'tercapai' : 'kurang ' + r.c[2] + ', ' + r.c[3] + ' per hari') });
      else bl.push({ t: 'catatan', a: adaBu ? 'Tier ada per business unit, lihat tabel BU.' : 'Tier insentif belum diisi di tab KPI.' });
      f1.push(...g('target', bl));
    }
    const rowsS = L.map(d => { const s = d.ss, k = comps.filter(c => c.tipe === 'ss_total').find(c => !(c.dsr || []).length || c.dsr.indexOf(d.kode) >= 0), tg = k ? tangga(k.tiers, s.aktual, s.target, hk, false) : [];
      const r = barisKejar(d.nama, jt(s.aktual), s.target ? pc(s.aktual / s.target) : '–', tg, jtP, jtP, kurang(s.aktual, s.target)); return r; });
    const cS = L.map(d => cek(statusHari(x, d.ss.omsetHariIni, d.ss.omsetKemarin, d.ss.target)));
    rowsS.forEach((r, i) => { r.c.push(jt(L[i].ss.omsetHariIni)); if (cS[i].bad) r.merah = (r.merah || []).concat([6]); });
    f1.push(...g('dsr', [{ t: 'bagian', a: 'Per salesman' }, { t: 'tabel', kolom: ['Salesman', 'MTD', '%', 'Terdekat', 'Kurang', 'Per hari', 'Omset'], w: [240, 120, 90, 120, 140, 138, 120], tebal: [4, 5], baris: rowsS, tx: r => txKejar(r) + ', omzet ' + r.c[6] }]));
    const BU = M().BU, BLg = M().BU_LONG, bu = BU.map(b => ({ b, t: sum(d => d.ss.bu[b].t), a: sum(d => d.ss.bu[b].a) })).filter(r => r.t || r.a);
    f1.push(...g('bu', [{ t: 'bagian', a: 'Per business unit' }, { t: 'tabel', kolom: KOLOM('Business unit'), w: WK, tebal: [4, 5],
      baris: bu.map(r => { const kb = kBu(r.b), tg = kb ? tangga(kb.tiers, r.a, r.t, hk, false) : []; const z = barisKejar(BLg[r.b], jt(r.a), r.t ? pc(r.a / r.t) : '–', tg, jtP, jtP, kurang(r.a, r.t)); if (!tg.length) { z.c[3] = '–'; z.c[4] = perHari(r.a, r.t) === 'Tercapai' ? 'Tercapai' : r.t ? jt(Math.max(0, r.t - r.a)) : '–'; z.c[5] = perHari(r.a, r.t); } return z; }),
      tx: txKejar }]));
    f1.push({ t: 'kaki', a: PER + ' Baris terblok = target terdekat.' });

    /* ---- gambar 2: assortment, ECO, SKU Fokus dan NPD ---- */
    const f2 = judul('Monitoring Harian · Assortment dan ECO', dtNama + ' · data s.d. ' + hariData);
    const tipeTg = (d, tipe, a, t) => { const k = comps.filter(c => c.tipe === tipe).find(c => !(c.dsr || []).length || c.dsr.indexOf(d.kode) >= 0); return k && t ? tangga(k.tiers, a, t, hk, true) : []; };
    const nfH = v => nf1.format(Math.round(v * 10) / 10), nfK = v => nf.format(v);
    const kej = (nama, d, tipe, a, t, ada) => ada ? barisKejar(nama, nf.format(a) + '/' + nf.format(t), pc(a / t), tipeTg(d, tipe, a, t), nfK, nfH, false) : { c: [nama, '–', '–', '–', '–', '–'], merah: [], tebal: [4, 5] };
    const kolK = nama => [nama, 'Aktual', '%', 'Terdekat', 'Kurang', 'Per hari'];
    const asrtBase = comps.filter(c => c.tipe === 'asrt').find(c => !(c.dsr || []).length) || comps.find(c => c.tipe === 'asrt') || null;
    f2.push(...g('asrt', [{ t: 'bagian', a: 'Assortment (lines)' }, { t: 'tabel', kolom: kolK('Salesman'), w: WK, tebal: [4, 5], baris: L.map(d => { const a = d.asrt || {}; return kej(d.nama, d, 'asrt', a.aktual || 0, a.target || 0, !!(a.ada && a.target)); }), tx: txKejar }]));
    // kekurangan ke tiap tier (Batas bawah, Achieve, Juara) dan usaha per hari, lalu E2E dan E2S terpisah
    const tierAs = d => { const a = d.asrt || {}; return a.ada && a.target ? tipeTg(d, 'asrt', a.aktual || 0, a.target) : []; };
    const kolT = ['bawah', 'achieve', 'juara'].filter(k => asrtBase && asrtBase.tiers && asrtBase.tiers[k] > 0);
    if (kolT.length) f2.push(...g('asrt', [{ t: 'bagian', a: 'Kejar tiap tier (kurang lines, per hari)' }, { t: 'tabel', kolom: ['Salesman'].concat(kolT.map(k => TSING[k] + ' ' + pc(asrtBase.tiers[k]))), w: [248].concat(kolT.map(() => Math.floor(720 / kolT.length))), tebal: [],
      baris: L.map(d => { const tg = tierAs(d); return { c: [d.nama].concat(kolT.map(k => { const r = tg.find(z => z.k === k); return !r ? '–' : r.ok ? 'Tercapai' : nfK(r.kurang) + ' (' + nfH(r.perHari) + ')'; })), merah: [], tebal: [] }; }),
      tx: r => '- ' + r.c[0] + ': ' + kolT.map((k, i) => TIER[k] + (r.c[i + 1] === 'Tercapai' ? ' tercapai' : r.c[i + 1] === '–' ? ' –' : ' kurang ' + r.c[i + 1].replace(/ \((.*)\)$/, ', $1 per hari'))).join('; ') }]));
    const eS = d => d.asrt && d.asrt.ada ? d.asrt : null, fr = (a, t) => t ? nf.format(a) + '/' + nf.format(t) : '–', sisaTxt = (a, t) => t ? nf.format(Math.max(0, t - a)) : '–';
    if (L.some(d => eS(d) && (eS(d).e2eT || eS(d).e2sT))) f2.push(...g('asrt', [{ t: 'bagian', a: 'E2E dan E2S (sisa sampai 100% target)' }, { t: 'tabel', kolom: ['Salesman', 'E2E', 'Sisa', 'E2S', 'Sisa'], w: [300, 170, 120, 250, 128], tebal: [2, 4],
      baris: L.map(d => { const a = eS(d) || {}; return { c: [d.nama, fr(a.e2eA || 0, a.e2eT || 0), sisaTxt(a.e2eA || 0, a.e2eT || 0), fr(a.e2sA || 0, a.e2sT || 0), sisaTxt(a.e2sA || 0, a.e2sT || 0)], merah: [], tebal: [2, 4] }; }),
      tx: r => '- ' + r.c[0] + ': E2E ' + r.c[1] + ' (sisa ' + r.c[2] + '), E2S ' + r.c[3] + ' (sisa ' + r.c[4] + ')' }]));
    f2.push(...g('asrt', [{ t: 'bagian', a: 'ECO (toko PJP yang order)' }, { t: 'tabel', kolom: kolK('Salesman'), w: WK, tebal: [4, 5], baris: L.map(d => { const e = d.eco || {}; return kej(d.nama, d, 'eco', e.tx || 0, e.pjp || 0, !!e.pjp); }), tx: txKejar }]));
    /* SKU Fokus, NPD, Thematic: tercapai (SOQ atau MOQ) dari seluruh daftar SKU di toko salesman, sama dengan Kunjungan Toko. Tanpa data kunjungan dipakai hitungan lama (hanya SKU yang pernah terbeli). */
    const daftarJ = (d, j) => { const r = { tot: 0, ach: 0 }; (d.kunj || []).forEach(x => { const k = x.kpi && x.kpi[j]; if (!k) return; const sudah = new Set((k.ada || []).map(i => i.bp));
      (k.ada || []).concat(k.kurang || []).forEach(i => { r.tot++; if (j === 'FOKUS' ? (i.got === undefined ? sudah.has(i.bp) : i.got) : i.jp ? i.jp.got : sudah.has(i.bp)) r.ach++; }); }); return r; };
    const stat = (d, j, lama) => d.kunj ? daftarJ(d, j) : ((d.sku && d.sku.iq) || {})[lama] || { tot: 0, ach: 0 }, frak = o => o && o.tot ? nf.format(o.ach) + '/' + nf.format(o.tot) : '–';
    const sk = L.map(d => ({ d, f: stat(d, 'FOKUS', 'fokus'), n: stat(d, 'NPD', 'npdReg'), t: stat(d, 'THEMATIC', 'bigBets') }));
    if (sk.some(z => z.f.tot || z.n.tot || z.t.tot))
      f2.push(...g('asrt', [{ t: 'bagian', a: 'SKU Fokus dan NPD (tercapai dari daftar toko)' }, { t: 'tabel', kolom: ['Salesman', 'Fokus', 'NPD', 'Thematic'], w: [368, 200, 200, 200], tebal: [],
        baris: sk.map(z => ({ c: [z.d.nama, frak(z.f), frak(z.n), frak(z.t)], merah: [], tebal: [] })), tx: r => '- ' + r.c[0] + ': Fokus ' + r.c[1] + ', NPD ' + r.c[2] + ', Thematic ' + r.c[3] }]));
    f2.push({ t: 'kaki', a: PER });

    /* ---- gambar 3: Weekly FOP ---- */
    const f3 = judul('Monitoring Harian · Weekly FOP', dtNama + ' · minggu ' + pekan(data));
    const KC = window.MHKunjCalc, fp = L.map(d => { const kj = d.kunj || null, r = kj && KC ? KC.ringkas(kj) : null, blm = kj ? (KC && KC.perluDihubungi ? KC.perluDihubungi(kj) : kj.filter(z => !z.mingguIni)).filter(z => !z.mingguIni) : []; return { d, r, blm }; });
    const ada = fp.filter(z => z.r), jum = f => ada.reduce((n, z) => n + f(z.r), 0);
    if (!ada.length) f3.push(...g('fop', [{ t: 'catatan', a: 'Data kunjungan toko belum ada.' }]));
    else f3.push(...g('fop', [{ t: 'tabel', kolom: ['Salesman', 'Toko', 'Mgg ini', '3 mgg', 'Kejar', 'Wajib'], w: [300, 130, 150, 130, 130, 128], tebal: [4, 5],
      baris: ada.map(z => { const r = z.r, nama = z.blm.slice(0, 4).map(q => q.nama), lain = z.blm.length - nama.length;
        return { c: [z.d.nama, nf.format(r.toko), nf.format(r.mingguIni), nf.format(r.aman), nf.format(r.kejar + r.kritis), nf.format(r.kritis)], merah: r.toko && r.mingguIni < r.toko * 0.5 ? [2] : [], tebal: [4, 5],
          s: z.blm.length ? 'Belum order: ' + nama.join(', ') + (lain > 0 ? ' +' + nf.format(lain) : '') : '' }; }),
      total: { c: ['Total DT', nf.format(jum(r => r.toko)), nf.format(jum(r => r.mingguIni)), nf.format(jum(r => r.aman)), nf.format(jum(r => r.kejar + r.kritis)), nf.format(jum(r => r.kritis))] },
      tx: r => (r.c[0] === 'Total DT' ? '*' + r.c[0] + '*' : '- ' + r.c[0]) + ': ' + r.c[2] + ' dari ' + r.c[1] + ' toko order minggu ini, ' + r.c[3] + ' sudah 3 minggu, ' + r.c[5] + ' wajib order tiap minggu' + (r.s ? '\n  ' + r.s : '') }]));
    f3.push({ t: 'kaki', a: 'FOP = toko order di 3 minggu berbeda per bulan (Senin sampai Minggu). Kejar = belum 3 minggu. Wajib = harus order di setiap minggu tersisa.' });

    return [{ id: 'ssv', nama: 'omset', blok: f1 }, { id: 'asrt', nama: 'assortment-eco', blok: f2 }, { id: 'fop', nama: 'weekly-fop', blok: f3 }];
  }

  const teks = blok => blok.filter(b => b.t !== 'foto' && b.t !== 'grid').map(b => b.t === 'hero' ? '\n*Capaian SS DT (MTD): ' + pc(b.p) + '*\n' + b.sub + '\n' + b.stat.map(z => z[0] + ' ' + z[1]).join(' · ') + (b.stat2 ? '\n*' + b.judul2 + '*\n' + b.stat2.map(z => z[0] + ' ' + z[1]).join(' · ') : '')
    : b.t === 'tabel' && b.tx ? b.baris.concat(b.total ? [b.total] : []).map(b.tx).join('\n')
    : b.t === 'tabel' ? b.baris.concat(b.total ? [b.total] : []).map(r => (r === b.total ? '*' + r.c[0] + '*' : '- ' + r.c[0]) + ': ' + r.c[3] + ' (' + r.c[2] + ' dari ' + r.c[1] + ')' + (b.kolom.length > 5 ? ', omset ' + r.c[4] + ', ' + r.c[5] : ', per hari ' + r.c[4]) + (r.s ? '\n  ' + r.s : '')).join('\n')
    : b.t === 'kaki' ? '\n' + b.a : b.t === 'judul' ? '*' + b.a + '*\n' + b.b : b.t === 'bagian' ? '\n*' + b.a + '*' : b.t === 'catatan' ? b.a
    : b.t === 'item' ? '- ' + b.a + (b.v ? ' ' + b.v : '') + (b.s ? ': ' + b.s : '') : b.a + ': ' + b.v + (b.s ? ' (' + b.s + ')' : '')).join('\n');

  /* ---- gambar ---- */
  const W = 1080, PAD = 56, FONT = 'Geist, system-ui, -apple-system, "Segoe UI", sans-serif';
  const C = { bg: '#FFFFFF', ink: '#18181B', ink2: '#52525B', line: '#E4E4E7', amb: '#F5A623', bad: '#B91C1C', shell: '#18181B', shellInk: '#EDEDED', shellInk2: '#A1A1AA' };
  const STYLE = { hero: [700, 120], sel: [400, 32], selb: [600, 32], judul: [600, 52], sub: [400, 34], bagian: [600, 36], label: [400, 36], nilai: [600, 36], kecil: [400, 30] };
  const huruf = (g, s) => { g.font = STYLE[s][0] + ' ' + STYLE[s][1] + 'px ' + FONT; };
  const MARK = 'M10 56 A50 50 0 0 1 110 56 Z M70 64 H110 V110 A50 50 0 0 1 60 160 L60 160 A50 50 0 0 1 10 110 H40 A30 30 0 0 0 70 140 Z M56 14 H64 V56 H56 Z M70 104 L94 80 V104 Z';   // tanda JJ, sama dengan assets/brand/grafit-2026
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
    const tulis = (t, s, x, yy, warna, kanan, lebar = W - 2 * PAD) => { huruf(g, s); if (!gambar) return; g.fillStyle = warna; g.textAlign = kanan ? 'right' : 'left'; g.fillText(t, x, yy, lebar); };
    const paragraf = (t, s, lebar, warna, tinggi) => { huruf(g, s); bungkus(g, t, lebar).forEach(l => { y += tinggi; tulis(l, s, PAD, y, warna); }); };
    blok.forEach(b => {
      if (b.t === 'judul') {
        huruf(g, 'judul'); const j = bungkus(g, b.a, W - 2 * PAD); huruf(g, 'sub'); const s = bungkus(g, b.b, W - 2 * PAD);
        const h = 48 + j.length * 64 + s.length * 48 + 40;
        if (gambar) {
          g.fillStyle = C.shell; g.fillRect(0, y, W, h); g.fillStyle = C.amb; g.fillRect(PAD, y + 32, 64, 8);
          if (b.logo && typeof Path2D !== 'undefined') { g.save(); g.translate(W - PAD - 54, y + (h - 72) / 2); g.scale(0.45, 0.45); g.fillStyle = C.amb; g.fill(new Path2D(MARK), 'evenodd'); g.restore(); }
        }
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
      } else if (b.t === 'hero') {
        y += 16; huruf(g, 'hero'); y += 112;
        const bad = b.p != null && isFinite(b.tf) && b.p < b.tf;
        tulis(b.p != null ? Math.round(b.p * 100) + ' %' : '–', 'hero', PAD, y, bad ? C.bad : C.ink);
        paragraf(b.sub, 'label', W - 2 * PAD, C.ink2, 48);
        y += 28; const bw = W - 2 * PAD;
        if (gambar) { g.fillStyle = '#F4F4F5'; g.fillRect(PAD, y, bw, 24); g.fillStyle = C.amb; g.fillRect(PAD, y, bw * Math.max(0, Math.min(1, b.p || 0)), 24); if (isFinite(b.tf)) { g.fillStyle = C.ink; g.fillRect(PAD + bw * Math.min(1, b.tf) - 2, y - 8, 4, 40); } }
        y += 24;
        if (isFinite(b.tf)) { y += 8; paragraf('Garis = timegone ' + Math.round(b.tf * 100) + ' %', 'kecil', bw, C.ink2, 40); }
        y += 16; const kw = bw / b.stat.length;
        b.stat.forEach((z, i) => { huruf(g, 'kecil'); tulis(z[0], 'kecil', PAD + i * kw, y + 36, C.ink2); huruf(g, 'nilai'); tulis(z[1], 'nilai', PAD + i * kw, y + 80, C.ink); });
        y += 96;
        if (b.stat2) {
          y += 8; if (gambar) { g.fillStyle = C.line; g.fillRect(PAD, y, bw, 2); } y += 8;
          huruf(g, 'bagian'); y += 52; tulis(b.judul2, 'bagian', PAD, y, C.ink);
          b.stat2.forEach((z, i) => { huruf(g, 'kecil'); tulis(z[0], 'kecil', PAD + i * kw, y + 44, C.ink2); huruf(g, 'nilai'); tulis(z[1], 'nilai', PAD + i * kw, y + 88, z[2] ? C.bad : C.ink); });
          y += 104;
        }
      } else if (b.t === 'tabel') {
        const X = [PAD]; b.w.forEach(w => X.push(X[X.length - 1] + w)); const n = b.w.length;
        y += 8; huruf(g, 'kecil'); y += 40;
        b.kolom.forEach((k, i) => tulis(k, 'kecil', i ? X[i + 1] - 12 : PAD, y, C.ink2, !!i, b.w[i] - 20));
        y += 14; if (gambar) { g.fillStyle = C.line; g.fillRect(PAD, y, W - 2 * PAD, 2); }
        b.baris.concat(b.total ? [Object.assign({ tot: true }, b.total)] : []).forEach(r => {
          huruf(g, 'selb'); const nm = bungkus(g, r.c[0], b.w[0] - 16), sub = r.s ? (huruf(g, 'kecil'), bungkus(g, r.s, W - 2 * PAD)) : [];
          const h = 16 + nm.length * 42 + sub.length * 38 + 12;
          if (gambar && (r.tot || r.hl)) { g.fillStyle = '#F4F4F5'; g.fillRect(PAD - 12, y + 6, W - 2 * PAD + 24, h - 6); if (r.hl) { g.fillStyle = C.amb; g.fillRect(PAD - 12, y + 6, 5, h - 6); } }
          let yy = y + 8 + 36;
          nm.forEach((t, i) => { tulis(t, 'selb', PAD, yy + i * 42, C.ink); });
          for (let i = 1; i < n; i++) { const teb = (r.tebal || b.tebal) ? (r.tebal || b.tebal).indexOf(i) >= 0 : (i === 3 || (i === 5 && n === 6)), mer = r.merah ? r.merah.indexOf(i) >= 0 : ((i === 3 && r.bad) || (i === 5 && r.badC)); tulis(r.c[i], teb ? 'selb' : 'sel', X[i + 1] - 12, yy, mer ? C.bad : C.ink, true, b.w[i] - 20); }
          yy += (nm.length - 1) * 42; sub.forEach(t => { yy += 38; tulis(t, 'kecil', PAD, yy, C.ink2); });
          y += h; if (gambar && !r.tot) { g.fillStyle = C.line; g.fillRect(PAD, y, W - 2 * PAD, 1); }
        });
      } else if (b.t === 'kaki') { y += 16; paragraf(b.a, 'kecil', W - 2 * PAD, C.ink2, 38);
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
  function ringkas(x, format, tim) {
    const m = x.model, list = tim && !m.sales ? m.dsrList : [x.d];
    const pagi = format === 'pagi', end = m.lastUploadDate;
    const out = kepala(x, (pagi ? 'Briefing pagi' : 'Rekap mingguan') + (list.length === 1 ? ' · ' + list[0].nama : ' · Tim'));
    if (!end) return out.concat({t:'catatan',a:'Tanggal DMS belum tersedia.'});
    let start, total = 0, totalLalu = 0;
    if (pagi) {
      if (!m.hkLeft || m.periodeLihat) return out.concat({t:'catatan',a:'Periode selesai.'});
      out.push({t:'bagian',a:'Target per hari · ' + m.hkLeft + ' hari kerja tersisa'});
    } else {
      const date = new Date(end + 'T00:00:00Z');
      date.setUTCDate(Math.max(1,date.getUTCDate() - (date.getUTCDay()+6)%7));
      start = date.toISOString().slice(0,10);
      out.push({t:'bagian',a:tgl(start)+' sampai '+tgl(end)});
    }
    const sebelumnya = iso => new Date(Date.parse(iso) - 7 * 864e5).toISOString().slice(0,10);
    const banding = !pagi && sebelumnya(start).slice(0,7) === end.slice(0,7);
    if (banding) out.push({t:'item', a:'Pembanding '+tgl(sebelumnya(start))+' – '+tgl(sebelumnya(end))});
    for (const d of list) {
      if (pagi) {
        const perlu = (t,a) => Math.ceil(Math.max(0,t-a)/m.hkLeft);
        const ss = perlu(d.ss.target,d.ss.aktual);
        const items = [];
        if (d.asrt.target) items.push(d.asrt.aktual >= d.asrt.target ? 'Assortment tercapai' : perlu(d.asrt.target,d.asrt.aktual)+' lines');
        if (d.eco.pjp) items.push(d.eco.tx >= d.eco.pjp ? 'ECO tercapai' : perlu(d.eco.pjp,d.eco.tx)+' toko');
        out.push({t:'baris',a:d.nama,v:!d.ss.target?'Tanpa target SSV':ss?M().rpFull(ss):'SSV tercapai',s:items.join(' · ')});
      } else {
        const nilai = new Map();
        for (const r of d.transaksi) if (r.iso >= start && r.iso <= end) nilai.set(r.o,(nilai.get(r.o)||0)+r.g);
        const omzet = [...nilai.values()].reduce((a,b)=>a+b,0);
        total += omzet;
        const lalu = banding ? d.transaksi.filter(r => r.iso >= sebelumnya(start) && r.iso <= sebelumnya(end)) : [];
        const dasar = lalu.reduce((sum,r) => sum+r.g,0);
        totalLalu += dasar;
        const tren = dasar > 0 ? ' · '+(omzet > dasar ? '+' : '')+pc((omzet-dasar)/dasar) : ' · pembanding belum tersedia';
        out.push({t:'baris',a:d.nama,v:M().rpFull(omzet),s:[...nilai.values()].filter(n=>n>0).length+' toko dengan omzet positif'+tren});
        if (lalu.length) {
          const tokoLalu = new Map();
          for (const r of lalu) tokoLalu.set(r.o,(tokoLalu.get(r.o)||0)+r.g);
          const jumlahLalu = [...tokoLalu.values()].filter(n=>n>0).length;
          out.push({t:'item',detail:true,a:'Pekan lalu',s:M().rpFull(dasar)+' · '+jumlahLalu+' toko positif'});
        }
        if (d.sku?.iq?.fokus?.tot) out.push({t:'item', a:'SKU Fokus bulan berjalan',v:pc(d.sku.iq.fokus.ach/d.sku.iq.fokus.tot)});
      }
    }
    if (pagi && window.MHJasper) {
      const hari = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'][new Date(x.hariIni+'T00:00:00Z').getUTCDay()];
      for (const d of list) {
        const fokus = (d.lines || []).filter(l => l.c === 'F' && l.need > 0);
        const toko = window.MHJasper.prioritas({...d, lines:fokus},hari);
        const langkah = M().stepsOf(d,m.rules,m.hkLeft).sort((a,b)=>b.gain-a.gain)[0];
        if (!toko.length && !langkah) continue;
        out.push({t:'bagian',a:'Prioritas · '+d.nama});
        if (langkah) out.push({t:'baris',a:langkah.comp+' · '+langkah.name,v:'+'+M().rpFull(langkah.gain),s:'Potensi insentif jika bertambah '+langkah.text});
        toko.forEach(({o,l,belum}, i) => out.push({t:'item',detail:i>0,a:o.nama||o.kode,
          s:[belum?'Kejar transaksi':'',l?l.sku+' kurang '+l.need+' pcs':''].filter(Boolean).join(' · ')}));
      }
    }
    if (!pagi) {
      if (list.length>1) out.push({t:'baris',a:'Total tim',v:M().rpFull(total),s:totalLalu > 0 ? 'Perubahan omzet '+pc((total-totalLalu)/totalLalu) : ''});
      out.push({t:'kaki',a:'Faktur berkode toko sejak Senin atau awal bulan, mana yang lebih baru.'});
    }
    return out;
  }
  let MODE = '', BUKA = false, versiTeks = false, singkat = false;
  const formats = new WeakMap();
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
      const J = window.MHJasper, sales = !!ctx.model.sales, mode = sales ? 'saya' : (MODE || (peranSpv() ? 'harian' : 'saya')), d = ctx.d();
      const sec = document.getElementById('dsrSec'); if (sec) sec.hidden = mode !== 'saya';   // pilih salesman hanya untuk laporan salesman
      if (!ctx.model.dsrList.length || !d) { el.innerHTML = '<section class="card"><div class="empty">Belum ada salesman aktif di DT ini</div></section>'; return; }
      const x = { model: ctx.model, d, rank: J.data('rank'), rankStatus: J.data('rank') ? 'ok' : J.status('rank'), hariIni: hariIni(), p6: S6.data, p6Status: S6.status, sekarang: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) };
      const fmt = mode === 'harian' ? '' : formats.get(ctx.model) || '';
      const on = isiOf(mode), fotos = fmt ? [{id:'',nama:fmt,blok:ringkas(x,fmt,mode==='semua')}] : mode === 'harian' ? grupHarian(x, on) : [{ id: '', nama: '', blok: pilih(mode === 'semua' ? blokSpv(x) : blokSales(x), on) }];
      if (singkat) {
        for (const foto of fotos) {
          let dipotong = false;
          foto.blok = foto.blok.filter(b => !b.detail && !['grid','foto','kaki'].includes(b.t))
            .map(b => {
              if (b.t !== 'tabel') return b;
              if (b.total) return {...b, baris:[]};
              if (b.baris.length > 3 && ['dsr','bu','asrt'].includes(b.sec) && b.kolom[2] === '%') {
                const rasio = row => parseFloat(row.c[2].replace(',', '.'));
                const urut = b.baris.filter(r => isFinite(rasio(r))).sort((a,b) => rasio(a)-rasio(b));
                if (urut.length >= 3) {
                  dipotong = true;
                  return {...b, baris:urut.slice(0,3)};
                }
              }
              if (b.sec === 'target' && b.baris.length) return {...b, baris:[b.baris.find(r => r.hl) || b.baris.at(-1)]};
              return b;
            });
          if (dipotong) {
            foto.blok.push({t:'kaki',a:'Tabel persentase menampilkan hingga 3 capaian terendah.'});
          }
        }
      }
      const blok = fotos.flatMap(f => f.blok), isi = teks(blok);
      const daftar = ISI[mode], n = daftar.filter(i => on.has(i[0])).length;
      const nama = 'laporan-' + (mode === 'semua' ? 'supervisor' : mode === 'harian' ? 'harian-' + ctx.model.dt.nama : d.nama).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + (ctx.model.lastUploadDate || 'data') + '.png';
      const pilihMenu = (id,label,active,items) => '<label>'+label+'<select id="'+id+'">'+items.map(([k,n])=>
        '<option value="'+k+'"'+(k===active?' selected':'')+'>'+n+'</option>').join('')+'</select></label>';
      const jenis = mode === 'harian' ? '' : pilihMenu('lapFormat','Periode',fmt,
        [['pagi','Briefing pagi'],['','Rekap sore'],['pekan','Mingguan']].filter(([id])=> id!=='pagi'||(ctx.model.hkLeft&&!ctx.model.periodeLihat)));
      el.innerHTML = '<section class="card st-top"><div class="lap-options">' +
        (sales ? '' : pilihMenu('lapScope','Laporan',mode,[['saya','Salesman'],['semua','Supervisor'],['harian','Harian grup']])) +
        jenis + pilihMenu('lapLength','Detail',singkat?'ringkas':'lengkap',[['ringkas','Ringkas'],['lengkap','Lengkap']]) + '</div>' + (sales || fmt ? '' : J.tokoBar()) +
        '<details class="po-sl lap-isi"' + (fmt ? ' hidden' : '') + (BUKA ? ' open' : '') + '><summary><span class="po-sl-l">Isi laporan</span><b>' + (n === daftar.length ? 'Semua bagian' : n + ' dari ' + daftar.length + ' bagian') + '</b></summary><div class="po-sl-b"><ul class="po-sl-list">' +
        daftar.map(i => '<li><label><input type="checkbox" data-lisi="' + i[0] + '"' + (on.has(i[0]) ? ' checked' : '') + '><span><b>' + i[1] + '</b></span></label></li>').join('') + '</ul></div></details>' +
        '<div class="lap-act"><button type="button" class="btn main" data-lwa>Kirim teks ke WhatsApp</button><button type="button" class="btn plain" data-lbagi>' + (fotos.length > 1 ? 'Bagikan ' + fotos.length + ' gambar' : 'Bagikan gambar') + '</button><button type="button" class="btn plain" data-lsalin>Salin teks</button></div></section>' +
        '<section class="card st-top"><div class="lap-preview"><h2>Pratinjau</h2>' +
        '<div role="group" aria-label="Format pratinjau"><button type="button" data-preview="gambar">Gambar</button>' +
        '<button type="button" data-preview="teks">Teks</button></div></div>' + fotos.map((f, i) => '<canvas class="lap-img" data-i="' + i + '" role="img" aria-label="Pratinjau gambar laporan' + (fotos.length > 1 ? ' ' + (i + 1) + ' dari ' + fotos.length : '') + '"></canvas>').join('') + '<div><pre class="lap-txt"></pre></div></section>';
      const cvs = [...el.querySelectorAll('canvas.lap-img')], pre = el.querySelector('.lap-txt');
      pre.textContent = isi;
      const pilihan = el.querySelectorAll('[data-preview]');
      function tampilkan(teks) {
        versiTeks = teks;
        pre.parentElement.hidden = !teks;
        cvs.forEach(canvas => { canvas.hidden = teks; });
        pilihan.forEach(button => button.setAttribute('aria-pressed', String(teks === (button.dataset.preview === 'teks'))));
      }
      pilihan.forEach(button => { button.onclick = () => tampilkan(button.dataset.preview === 'teks'); });
      tampilkan(versiTeks);
      cvs.forEach((c, i) => { c.dataset.tinggi = gambar(c, fotos[i].blok); });
      if (!singkat && ctx.code) muatFoto(blok, ctx.code, ctx.model.dt.kode, lukisTab);
      J.ikatToko(el, () => { if (ctx.code) J.muat(ctx.code, 'rank', lukisTab); lukisTab(); });
      for (const menu of el.querySelectorAll('.lap-options select')) menu.onchange = () => {
        if (menu.id==='lapScope') MODE=menu.value;
        else if (menu.id==='lapLength') singkat = menu.value === 'ringkas';
        else formats.set(ctx.model,menu.value);
        lukisTab();
        el.querySelector('#'+menu.id)?.focus({preventScroll:true});
      };
      el.querySelector('[data-lwa]').onclick=()=>{
        const url='https://wa.me/?text='+encodeURIComponent(isi);
        if(url.length>2000) {
          const bukaTeks = () => { tampilkan(true); pre.scrollIntoView({block:'center'}); ctx.toast('Salin teks untuk WhatsApp'); };
          if (!navigator.clipboard) return bukaTeks();
          navigator.clipboard.writeText(isi).then(()=>ctx.toast('Laporan panjang disalin. Tempel di WhatsApp.'),bukaTeks);
          return;
        }
        window.open(url,'_blank','noopener,noreferrer');
      };
      const det = el.querySelector('.lap-isi'); det.ontoggle = () => { BUKA = det.open; };
      el.querySelectorAll('[data-lisi]').forEach(c => { c.onchange = () => {
        const s = new Set([...el.querySelectorAll('[data-lisi]:checked')].map(z => z.dataset.lisi));
        if (!s.size) { c.checked = true; ctx.toast('Pilih minimal satu bagian'); return; }
        try { localStorage.setItem('mh_lap_isi_' + mode, JSON.stringify([...s])); } catch (e) { /* mode privat */ }
        lukisTab(); const z = el.querySelector('[data-lisi="' + c.dataset.lisi + '"]'); if (z) z.focus({ preventScroll: true });
      }; });
      el.querySelector('[data-lsalin]').onclick = async () => {
        try {
          await navigator.clipboard.writeText(isi);
          ctx.toast('Teks disalin');
        } catch {
          tampilkan(true);
          pre.scrollIntoView({block:'center'});
          ctx.toast('Salin teks secara manual');
        }
      };
      el.querySelector('[data-lbagi]').onclick = () => Promise.all(cvs.map(c => new Promise(r => c.toBlob(r, 'image/png')))).then(blobs => {
        if (blobs.some(z => !z)) { ctx.toast('Gambar gagal dibuat'); return; }
        const nm = i => nama.replace(/\.png$/, fotos[i].nama ? '-' + fotos[i].nama + '.png' : '.png'), files = blobs.map((b, i) => new File([b], nm(i), { type: 'image/png' }));
        const unduh = () => { files.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }, i * 400)); ctx.toast(files.length > 1 ? files.length + ' gambar diunduh, lampirkan di WA' : 'Gambar diunduh, lampirkan di WA'); };
        if (!fmt && mode === 'semua' && peranSpv() && fotoUrl() && ctx.code) fetch(fotoUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'kirimLaporan', code: ctx.code, dt: ctx.model.dt.kode, ringkasan: isi.slice(0, 2000) }) }).catch(() => { /* rekap saja, gambar tetap dibagikan */ });
        if (navigator.canShare && navigator.canShare({ files })) navigator.share({ files }).catch(e => { if (e.name !== 'AbortError') unduh(); }); else unduh();
      });
    };
    if (ctx.code) window.MHJasper.muat(ctx.code, 'rank', lukisTab);
    lukisTab();
    if (ctx.code) { muatP6(ctx.code, ctx.model.dt.kode, lukisTab); }
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(lukisTab);
  }
  window.MHLap = { ringkas, blokHarian, grupHarian, tangga, blokSales, blokSpv, blokP6, blokTugas, teks, gambar, render, pilih, ISI };
})();
