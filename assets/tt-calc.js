/* Trading Term: hitungan murni tanpa DOM (dipakai tt.js, tt-toko.js, dan diuji di tests/tt-calc.test.mjs).
   Budget promo konsumen masuk = Promosi Uang di faktur UID + PPN 11%. Terpakai = klaim toko, dihitung di bulan tanggal mulai periode. */
(function () {
  const PPN = 1.11;
  const r2 = x => Math.round(x * 100) / 100;
  const pad = n => (n < 10 ? '0' : '') + n;

  /** Kode outlet / barcode sebagai teks digit, tanpa ".0" dari Excel. */
  function teksKode(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return isFinite(v) ? String(Math.round(v)) : '';
    return String(v).trim().replace(/\.0+$/, '');
  }
  /** Angka dari sel: number apa adanya; teks "1.500" atau "1.500,5" gaya Indonesia; kosong = NaN. */
  function angka(v) {
    if (typeof v === 'number') return v;
    if (v === null || v === undefined) return NaN;
    let s = String(v).trim().replace(/\s|Rp\.?/gi, '');
    if (!s) return NaN;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
    const n = Number(s);
    return isFinite(n) ? n : NaN;
  }
  /** Tanggal sel: Date (lintas realm), serial Excel, "YYYY-MM-DD", atau "dd/mm/yyyy" -> "YYYY-MM-DD". */
  function tanggal(v) {
    if (v === null || v === undefined || v === '') return '';
    if (Object.prototype.toString.call(v) === '[object Date]') {
      if (isNaN(v.getTime())) return '';
      const d = new Date(v.getTime() + 12 * 3600e3);   // tengah malam lokal di zona mana pun tetap jatuh di hari yang sama
      return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    }
    if (typeof v === 'number') {
      if (v < 20000 || v > 80000) return '';
      const d = new Date(Math.round((v - 25569) * 86400000));
      return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    }
    const s = String(v).trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/.exec(s);
    if (m) return m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    return '';
  }
  const normH = c => String(c === null || c === undefined ? '' : c).replace(/\s+/g, ' ').trim().toLowerCase();

  const UID_COL = { tgl: 'tgl.faktur', no_faktur: 'no faktur', outlet_kode: 'outlet', gross: 'gross sales', billing_type: 'billing type',
    promosi_barang: 'promosi barang', promosi_uang: 'promosi uang', discount: 'discount', ppn: 'p.p.n', nilai_faktur: 'nilai faktur', no_faktur_pajak: 'no.faktur pajak' };
  const UID_NUM = ['gross', 'promosi_barang', 'promosi_uang', 'discount', 'ppn', 'nilai_faktur'];

  /** Sheet1 UID Summary Invoice and Sales Return Report -> faktur outlet TT satu bulan. */
  function parseUid(rows, outlets) {
    rows = Array.isArray(rows) ? rows : [];
    const hi = rows.findIndex(r => Array.isArray(r) && r.map(normH).indexOf('promosi uang') >= 0 && r.map(normH).indexOf('outlet') >= 0);
    if (hi < 0) return { error: 'no_header', message: 'Kolom UID (Outlet, Promosi Uang) tidak ditemukan.' };
    const h = rows[hi].map(normH), idx = {};
    for (const k in UID_COL) idx[k] = h.indexOf(UID_COL[k]);
    if (idx.tgl < 0 || idx.gross < 0) return { error: 'no_header', message: 'Kolom TGL.Faktur atau Gross Sales tidak ditemukan.' };
    const set = {}; (outlets || []).forEach(o => { set[teksKode(o)] = true; });
    const faktur = [], hitung = {}; let dilewati = 0;
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i] || [], tgl = tanggal(r[idx.tgl]), outlet = teksKode(r[idx.outlet_kode]);
      if (!tgl || !/^\d{10,20}$/.test(outlet)) continue;   // baris "Salesman: ..." dan baris kosong
      if (!set[outlet]) { dilewati++; continue; }
      const o = { tgl: tgl, bulan: tgl.slice(0, 7), outlet_kode: outlet };
      for (const k in UID_COL) if (k !== 'tgl' && k !== 'outlet_kode') {
        const v = idx[k] < 0 ? '' : r[idx[k]];
        o[k] = UID_NUM.indexOf(k) >= 0 ? (isFinite(angka(v)) ? angka(v) : 0) : String(v === null || v === undefined ? '' : v).trim();
      }
      hitung[o.bulan] = (hitung[o.bulan] || 0) + 1;
      faktur.push(o);
    }
    const bl = Object.keys(hitung);
    if (bl.length > 1) return { error: 'multi_bulan', message: 'File berisi lebih dari satu bulan (' + bl.sort().join(', ') + '). Upload satu bulan per file.' };
    return { bulan: bl[0] || '', faktur: faktur, dilewati: dilewati };
  }
  /** Kode DT dari sheet "Selected Parameters" UID ("15168386~ADITAMA ..."). */
  function dtDariParam(rows) {
    for (const r of rows || []) for (const c of r || []) { const m = /^\s*(\d{6,10})~/.exec(String(c === null || c === undefined ? '' : c)); if (m) return m[1]; }
    return '';
  }

  /** Template klaim baku: barcode, nama_barang, qty_promo, nilai_promo, total_promo. Nomor baris = baris Excel. */
  function parseKlaim(rows) {
    rows = Array.isArray(rows) ? rows : [];
    const key = c => normH(c).replace(/ /g, '_');
    const hi = rows.findIndex(r => Array.isArray(r) && r.map(key).indexOf('barcode') >= 0 && r.map(key).indexOf('qty_promo') >= 0);
    if (hi < 0) return { error: 'no_header', message: 'Pakai template klaim: kolom barcode dan qty_promo tidak ditemukan.' };
    const h = rows[hi].map(key), c = n => h.indexOf(n);
    const baris = [], ditolak = []; let total = 0, dicek = 0;
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i] || [], get = n => c(n) < 0 ? null : r[c(n)];
      const bc = teksKode(get('barcode')), nama = String(get('nama_barang') || '').trim();
      const qty = angka(get('qty_promo')), nilai = angka(get('nilai_promo')), tot = angka(get('total_promo'));
      if (!bc && !nama && !isFinite(qty) && !isFinite(nilai) && !isFinite(tot)) continue;
      if (/^(sub)?total/i.test(bc) || (!bc && /^(sub)?total/i.test(nama))) continue;
      if (/^contoh\b/i.test(nama)) continue;   // baris contoh template yang lupa dihapus
      if (!bc) { ditolak.push({ baris: i + 1, alasan: 'barcode kosong' }); continue; }
      let t, cek = '';
      if (isFinite(tot)) { t = tot; if (isFinite(qty) && isFinite(nilai) && Math.abs(qty * nilai - tot) > 0.5) cek = 'Y'; }
      else if (isFinite(qty) && isFinite(nilai)) t = qty * nilai;
      else { ditolak.push({ baris: i + 1, alasan: 'nilai promo kosong' }); continue; }
      t = r2(t); total += t; if (cek) dicek++;
      baris.push({ barcode: bc, nama_barang: nama.slice(0, 80), qty_promo: isFinite(qty) ? qty : 0, nilai_promo: isFinite(nilai) ? nilai : 0, total_promo: t, dicek: cek });
    }
    return { baris: baris, ditolak: ditolak, total: r2(total), dicek: dicek };
  }

  // Angka dari Sheet/server: String(Number) berformat JS (titik = desimal), jadi tidak lewat aturan ribuan Indonesia di angka().
  const n0 = v => { const x = typeof v === 'number' ? v : Number(String(v == null ? '' : v).trim() || 0); return isFinite(x) ? x : 0; };
  const qOf = bulan => Math.floor((+String(bulan).slice(5, 7) - 1) / 3) + 1;

  /** Semua angka satu grup untuk satu tahun, dari baris tab TT_*. */
  function ringkasGrup(d, tahun) {
    d = d || {};
    const plan = d.plan || [], faktur = d.faktur || [], klaim = d.klaim || [], bayar = d.bayar || [];
    const tgt = (d.target || []).find(t => String(t.bu).toUpperCase() === 'TOTAL') || {};
    const pl = k => plan.find(p => p.kode === k) || {};
    const bulan = [];
    let saldo = 0;
    for (let m = 1; m <= 12; m++) {
      const b = tahun + '-' + pad(m), fk = faktur.filter(x => x.bulan === b);
      const masuk = r2(fk.reduce((s, x) => s + n0(x.promosi_uang), 0) * PPN), terpakai = r2(klaim.filter(x => x.bulan_pakai === b).reduce((s, x) => s + n0(x.total_promo), 0));
      saldo = r2(saldo + masuk - terpakai);
      bulan.push({ b: b, ada: fk.length > 0, gross: r2(fk.reduce((s, x) => s + n0(x.gross), 0)), masuk: masuk, terpakai: terpakai, sisa: r2(masuk - terpakai), saldo: saldo, diskon: r2(fk.reduce((s, x) => s + n0(x.discount), 0)) });
    }
    const kuartal = [1, 2, 3, 4].map(q => {
      const bs = bulan.filter(x => qOf(x.b) === q), sum = k => r2(bs.reduce((s, x) => s + x[k], 0)), target = n0(tgt['q' + q]), gross = sum('gross');
      return { q: q, target: target, gross: gross, pct: target ? Math.round(gross / target * 1000) / 1000 : null, plan21a: n0(pl('2.1a')['q' + q]),
        masuk: sum('masuk'), terpakai: sum('terpakai'), plan3x: r2(n0(pl('3.1')['q' + q]) + n0(pl('3.2')['q' + q])), diskon: sum('diskon') };
    });
    const komponen = plan.filter(p => p.kode).map(p => {
      const by = bayar.filter(x => x.kode === p.kode), bq = [0, 0, 0, 0];
      by.forEach(x => { const q = +x.kuartal; if (q >= 1 && q <= 4) bq[q - 1] = r2(bq[q - 1] + n0(x.nominal)); });
      const st = s => r2(by.filter(x => x.status === s).reduce((a, x) => a + n0(x.nominal), 0));
      return { kode: p.kode, komponen: p.komponen || '', mekanisme: p.mekanisme || '', catatan_internal: p.catatan_internal || '', tampil_toko: p.tampil_toko || '', cara_bayar: p.cara_bayar || '',
        plan_fy: n0(p.fy), plan_q: [1, 2, 3, 4].map(q => n0(p['q' + q])), bayar_q: bq, dipotong: st('sudah dipotong'), diajukan: st('diajukan') };
    });
    const add = bayar.filter(x => x.kode === 'ADD');
    const tot = k => r2(bulan.reduce((s, x) => s + x[k], 0));
    return { tahun: tahun, bulan: bulan, kuartal: kuartal, komponen: komponen, add: add,
      total: { target: n0(tgt.fy), gross: tot('gross'), masuk: tot('masuk'), terpakai: tot('terpakai'), saldo: saldo, diajukan: r2(bayar.filter(x => x.status === 'diajukan').reduce((s, x) => s + n0(x.nominal), 0)) } };
  }
  /** Versi link toko: hanya komponen tampil_toko = Y, tanpa catatan internal. */
  function untukToko(r) {
    const o = JSON.parse(JSON.stringify(r));
    o.komponen = o.komponen.filter(k => k.tampil_toko === 'Y').map(k => { delete k.catatan_internal; return k; });
    o.add = o.add.map(x => ({ kuartal: x.kuartal, brief: x.brief || '', mekanisme: x.mekanisme || '', nominal: x.nominal, status: x.status, tgl_potong: x.tgl_potong || '' }));
    return o;
  }

  /** Daftar nota per bulan. Retur penuh = faktur negatif yang nilainya sama persis dengan faktur positif
      di toko dan bulan yang sama: pasangan itu dipisah (net 0, notanya tidak sampai ke toko).
      Retur penuh atas faktur bulan lain tetap di daftar utama (aturan sheet FAKTUR di file TT). */
  function pisahNota(faktur) {
    const urut = (a, b) => (a.tgl || '').localeCompare(b.tgl || '') || String(a.no_faktur || '').localeCompare(String(b.no_faktur || ''));
    const kunci = f => f.outlet_kode + '|' + Math.round(Math.abs(n0(f.gross)) * 100) + '|' + Math.round(Math.abs(n0(f.nilai_faktur)) * 100);
    const per = {};
    (faktur || []).forEach(f => { (per[f.bulan] = per[f.bulan] || []).push(f); });
    const out = {};
    Object.keys(per).sort().forEach(b => {
      const rows = per[b].slice().sort(urut), pos = {}, pasang = new Set();
      rows.forEach(f => { if (n0(f.gross) > 0) (pos[kunci(f)] = pos[kunci(f)] || []).push(f); });
      rows.forEach(f => {
        if (!(n0(f.gross) < 0)) return;
        const c = (pos[kunci(f)] || []).filter(p => !pasang.has(p));
        const p = c.filter(x => x.tgl <= f.tgl).pop() || c[0];   // faktur asal terdekat sebelum retur
        if (p) { pasang.add(p); pasang.add(f); }
      });
      out[b] = { nota: rows.filter(f => !pasang.has(f)), retur_penuh: rows.filter(f => pasang.has(f)) };
    });
    return out;
  }
  const NOTA_H = ['No', 'Tgl Faktur', 'No Faktur', 'No Faktur Pajak', 'Toko', 'Jenis Faktur', 'Gross Sales', 'Promo Konsumen (2.1a)', 'Promo Konsumen + PPN 11%', 'Volume Diskon (3.1+3.2)', 'Promosi Barang', 'PPN', 'Nilai Faktur'];
  /** Baris sheet Excel satu bulan, susunan sama dengan sheet FAKTUR di file TT. */
  function barisExcelNota(m, namaToko, judul) {
    const tg = iso => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return x ? x[3] + '/' + x[2] + '/' + x[1] : ''; };
    const nilai = f => [n0(f.gross), n0(f.promosi_uang), r2(n0(f.promosi_uang) * PPN), n0(f.discount), n0(f.promosi_barang), n0(f.ppn), n0(f.nilai_faktur)];
    const blok = rows => {
      const tot = [0, 0, 0, 0, 0, 0, 0];
      const isi = rows.map((f, i) => { const v = nilai(f); v.forEach((x, j) => { tot[j] += x; }); return [i + 1, tg(f.tgl), String(f.no_faktur || ''), String(f.no_faktur_pajak || ''), namaToko(f.outlet_kode), String(f.billing_type || '')].concat(v); });
      return [NOTA_H.slice()].concat(isi, [['TOTAL', '', '', '', '', ''].concat(tot.map(r2))]);
    };
    let a = [[judul], ['Urut tanggal faktur. Promo Konsumen = TT 2.1a; Volume Diskon = TT 3.1 + 3.2. Faktur yang diretur penuh dipisah di bawah.'], []].concat(blok(m.nota || []));
    if ((m.retur_penuh || []).length) a = a.concat([[], ['FAKTUR DIKELUARKAN: retur penuh yang saling meniadakan (net = 0), tidak dihitung di atas']], blok(m.retur_penuh));
    return a;
  }

  window.MHTTCalc = { PPN, teksKode, angka, tanggal, parseUid, dtDariParam, parseKlaim, ringkasGrup, untukToko, qOf, pisahNota, barisExcelNota };
})();
