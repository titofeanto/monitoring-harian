/* Hitungan PO toko modern (po-toko.html untuk pembeli, po-tm.html untuk tim). Murni, tanpa DOM; dipakai tests/potm-calc.test.mjs.
   Aturan sama dengan server (foto-server/POTM.gs): satuan hanya CTN, barcode 8 sampai 14 angka, barcode sama dijumlahkan.
   Alokasi stok: PO yang sudah dikonfirmasi menahan stok sebesar qty konfirmasi; PO yang belum dikonfirmasi dibagi urut waktu unggah (yang lebih dulu dapat lebih dulu). */
(function () {
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BLS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  /** [label, warna tag] untuk tim dan [teks, warna] untuk pembeli. */
  const STATUS = {
    diterima: { tim: ['Perlu dicek', 'a'], toko: 'Diterima, menunggu dicek tim Unilever', pendek: ['Diterima', 'a'] },
    dikonfirmasi: { tim: ['Menunggu pembeli pilih tanggal', 'b'], toko: 'Sudah dikonfirmasi. Pilih tanggal pengiriman', pendek: ['Pilih tanggal', 'b'] },
    tanggal_dipilih: { tim: ['Siap dikirim', 'g'], toko: 'Tanggal kirim dipilih, menunggu pengiriman', pendek: ['Terjadwal', 'g'] },
    sebagian: { tim: ['Sebagian terkirim', 'b'], toko: 'Sebagian sudah dikirim. Sisanya menunggu pemenuhan', pendek: ['Sebagian', 'b'] },
    selesai: { tim: ['Selesai', 'g'], toko: 'Selesai', pendek: ['Selesai', 'g'] },
    dikirim: { tim: ['Selesai', 'g'], toko: 'Selesai', pendek: ['Selesai', 'g'] },
    batal: { tim: ['Batal', 'r'], toko: 'Dibatalkan', pendek: ['Batal', 'r'] },
  };
  const tglPendek = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? HARI[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] + ' ' + (+m[3]) + ' ' + BLS[+m[2]] : ''; };
  const jam = s => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(s || '')); return m ? (+m[3]) + ' ' + BLS[+m[2]] + ' ' + m[4] + '.' + m[5] : ''; };

  /** Baris dari Excel pembeli -> {baris, salah:[{no, alasan}], digabung}. */
  function bersih(baris) {
    const salah = [], per = {}, urut = []; let digabung = 0;
    (Array.isArray(baris) ? baris : []).forEach((b, i) => {
      const n = i + 1, bc = String(b && b.barcode != null ? b.barcode : '').replace(/\s+/g, '').replace(/\.0+$/, ''), nama = String(b && b.nama != null ? b.nama : '').replace(/\s+/g, ' ').trim().slice(0, 120), sat = String((b && b.satuan) || 'CTN').trim().toUpperCase();
      if (!bc && !nama && (b == null || b.qty == null || String(b.qty).trim() === '')) return;
      const q = Number(String(b && b.qty != null ? b.qty : '').replace(',', '.'));
      if (!/^\d{8,14}$/.test(bc)) { salah.push({ no: n, alasan: 'Barcode tidak sah (8 sampai 14 angka)' }); return; }
      if (!isFinite(q) || q <= 0 || q !== Math.floor(q) || q > 100000) { salah.push({ no: n, alasan: 'Qty harus bilangan bulat positif' }); return; }
      if (['CTN', 'KARTON', 'CS', 'DUS'].indexOf(sat) < 0) { salah.push({ no: n, alasan: 'Satuan harus CTN (karton), bukan ' + sat }); return; }
      if (per[bc]) { per[bc].qty += q; per[bc].ket = 'digabung'; digabung++; return; }
      per[bc] = { barcode: bc, nama: nama || bc, qty: q, satuan: 'CTN', ket: '' }; urut.push(per[bc]);
    });
    return { baris: urut.map((o, i) => Object.assign({ no: i + 1 }, o)), salah: salah, digabung: digabung };
  }
  /** Sel Excel -> baris: cari header BARCODE, NAMA BARANG, QTY, SATUAN di 10 baris pertama (nama kolom boleh sedikit berbeda). */
  function bacaTabel(aoa) {
    const norm = v => String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cari = (h, alts) => h.findIndex(x => alts.indexOf(x) >= 0);
    for (let i = 0; i < Math.min((aoa || []).length, 10); i++) {
      const h = (aoa[i] || []).map(norm), cB = cari(h, ['BARCODE', 'EAN', 'KODEBARCODE']), cQ = cari(h, ['QTY', 'QUANTITY', 'JUMLAH', 'ORDER']);
      if (cB < 0 || cQ < 0) continue;
      const cN = cari(h, ['NAMABARANG', 'NAMA', 'DESKRIPSI', 'BARANG']), cS = cari(h, ['SATUAN', 'UNIT', 'UOM']);
      return { ok: true, baris: aoa.slice(i + 1).map(r => ({ barcode: r[cB], nama: cN >= 0 ? r[cN] : '', qty: r[cQ], satuan: cS >= 0 ? r[cS] : 'CTN' })) };
    }
    return { ok: false, pesan: 'Kolom BARCODE dan QTY tidak ditemukan. Pakai file dengan kolom BARCODE, NAMA BARANG, QTY, SATUAN.' };
  }

  const peta = produk => { const m = {}; (produk || []).forEach(r => { if (r[0] && !m[r[0]]) m[r[0]] = { sku: String(r[1]), isi: +r[2] || 0, nama: r[3] || '' }; }); return m; };
  /** [[sku, karton, lusin, pcs, isi]] -> { sku: karton utuh }. Satu lusin = 12 pcs. */
  function stokMap(stok) {
    const m = {};
    (stok || []).forEach(r => { const isi = +r[4] || 0, pcs = (+r[2] || 0) * 12 + (+r[3] || 0); m[String(r[0])] = (m[String(r[0])] || 0) + (+r[1] || 0) + (isi > 0 ? Math.floor(pcs / isi) : 0); });
    return m;
  }
  const dahulu = (a, b) => a.dibuat_pada < b.dibuat_pada ? -1 : a.dibuat_pada > b.dibuat_pada ? 1 : a.no_po < b.no_po ? -1 : 1;
  /**
   * po = daftar PO dari server. Hasil { [no_po]: { baris: { [no]: { alok, status, sku } }, qty, alok, sl } }.
   * status baris: lengkap | sebagian | kosong | tanpa_sku. PO batal dan dikirim tidak menahan stok.
   */
  function alokasi(po, stokM, petaM) {
    const sisa = Object.assign({}, stokM), out = {};
    const hitung = (p, f) => {
      const baris = {}; let qty = 0, alok = 0;
      p.baris.forEach(b => {
        const sku = (petaM[b.barcode] || {}).sku || '', a = sku ? f(b, sku) : 0;
        baris[b.no] = { alok: a, sku: sku, status: !sku ? 'tanpa_sku' : a >= b.qty ? 'lengkap' : a > 0 ? 'sebagian' : 'kosong' };
        qty += b.qty; alok += a;
      });
      out[p.no_po] = { baris: baris, qty: qty, alok: alok, sl: qty ? alok / qty : null };
    };
    const aktif = (po || []).filter(p => p.status !== 'batal' && p.status !== 'dikirim');
    // Yang sudah dikonfirmasi tetapi belum terkirim menahan stok (yang sudah terkirim sudah keluar dari stok DT).
    aktif.filter(p => p.status === 'dikonfirmasi' || p.status === 'tanggal_dipilih' || p.status === 'sebagian').forEach(p => hitung(p, (b, sku) => { const a = Math.max(0, (b.qty_konfirm == null ? 0 : b.qty_konfirm) - (b.terkirim || 0)); if (sku in sisa) sisa[sku] = Math.max(0, sisa[sku] - a); return a; }));
    aktif.filter(p => p.status === 'diterima').sort(dahulu).forEach(p => hitung(p, (b, sku) => { const a = Math.min(b.qty, Math.max(0, sisa[sku] || 0)); sisa[sku] = (sisa[sku] || 0) - a; return a; }));
    return out;
  }
  const total = p => p.baris.reduce((s, b) => s + b.qty, 0);

  /** Satu baris PO: terkirim, sisa, dan keadaannya (terkirim | ditutup | sebagian | menunggu). */
  function barisInfo(b) {
    const terkirim = b.terkirim != null ? b.terkirim : (b.kirim || []).reduce((s, k) => s + k.qty, 0), sisa = Math.max(0, b.qty - terkirim);
    return { terkirim: terkirim, sisa: sisa, keadaan: b.tutup ? 'ditutup' : sisa === 0 ? 'terkirim' : terkirim > 0 ? 'sebagian' : 'menunggu' };
  }
  const batalPembeli = p => p.status === 'batal' && /dibatalkan pembeli/i.test(p.alasan_batal || '');
  /** pesan, terkirim, loss (barang yang tidak akan dipenuhi), open (masih bisa dipenuhi). PO batal pembeli tidak dihitung; batal tim = seluruh pesanan loss. */
  function lossPo(p) {
    const pesan = total(p);
    if (batalPembeli(p)) return { pesan: 0, terkirim: 0, loss: 0, open: 0, tanpaRencana: 0 };
    if (p.status === 'batal') return { pesan: pesan, terkirim: 0, loss: pesan, open: 0, tanpaRencana: 0 };
    let terkirim = 0, loss = 0, open = 0, tanpa = 0;
    p.baris.forEach(b => { const i = barisInfo(b); terkirim += i.terkirim; if (b.tutup) loss += i.sisa; else if (i.sisa > 0) { open += i.sisa; if (!b.rencana_tgl && p.status !== 'diterima') tanpa += i.sisa; } });
    return { pesan: pesan, terkirim: terkirim, loss: loss, open: open, tanpaRencana: tanpa };
  }
  /** Rekap loss semua PO: total, per bulan, per barang (loss terbesar dulu), dan alasan. nilaiFn(barcode, qty) -> rupiah atau null. */
  function rekapLoss(po, nilaiFn) {
    const T = { pesan: 0, terkirim: 0, loss: 0, open: 0, tanpaRencana: 0, nilaiLoss: 0 }, bulan = {}, barang = {}, alasan = {};
    (po || []).forEach(p => {
      const l = lossPo(p); if (!l.pesan) return;
      const b = bulan[p.dibuat_pada.slice(0, 7)] = bulan[p.dibuat_pada.slice(0, 7)] || { pesan: 0, terkirim: 0, loss: 0, open: 0, po: 0 };
      b.po++; ['pesan', 'terkirim', 'loss', 'open'].forEach(k => { T[k] += l[k]; b[k] += l[k]; }); T.tanpaRencana += l.tanpaRencana;
      p.baris.forEach(r => {
        const i = barisInfo(r), kerugian = p.status === 'batal' ? r.qty : (r.tutup ? i.sisa : 0);
        if (!kerugian && !(i.sisa > 0)) return;
        const x = barang[r.barcode] = barang[r.barcode] || { barcode: r.barcode, nama: r.nama, loss: 0, open: 0, pesan: 0, terkirim: 0 };
        x.pesan += r.qty; x.terkirim += i.terkirim; x.loss += kerugian; if (p.status !== 'batal' && !r.tutup) x.open += i.sisa;
        if (kerugian) { const a = p.status === 'batal' ? (p.alasan_batal || 'PO dibatalkan tim') : (r.alasan_tutup || 'Tanpa alasan'); alasan[a] = (alasan[a] || 0) + kerugian; if (nilaiFn) T.nilaiLoss += nilaiFn(r.barcode, kerugian, r) || 0; }
      });
    });
    const selesai = T.pesan - T.open;
    return { total: T, fillRate: T.pesan ? T.terkirim / T.pesan : null, sl: selesai > 0 ? T.terkirim / selesai : null,
      bulan: Object.keys(bulan).sort().reverse().map(k => Object.assign({ bulan: k }, bulan[k])),
      barang: Object.keys(barang).map(k => barang[k]).filter(x => x.loss || x.open).sort((a, b) => (b.loss + b.open) - (a.loss + a.open)),
      alasan: Object.keys(alasan).map(k => ({ alasan: k, qty: alasan[k] })).sort((a, b) => b.qty - a.qty) };
  }
  /** Intransit paling dekat untuk satu SKU: { eta, qty, shipment, total, lewat }. rows = [[sku, eta, karton, shipment]]. */
  function intransitDekat(rows, sku, hariIni) {
    const l = (rows || []).filter(r => String(r[0]) === String(sku) && r[2] > 0).sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
    if (!l.length) return null;
    const depan = l.find(r => r[1] >= hariIni) || l[0];
    return { eta: depan[1], qty: depan[2], shipment: depan[3], total: l.reduce((s, r) => s + r[2], 0), lewat: depan[1] < hariIni };
  }
  /** Rupiah perkiraan tanpa PPN dari harga karton dengan PPN (HARGA_PL h_new / 1,11). */
  const nilaiKarton = (petaM, hargaPpn) => (barcode, qty, r) => { const h = (r && +r.harga > 0) ? +r.harga : hargaPpn[barcode]; return h ? Math.round(qty * h / 1.11) : null; };
  /** Semua intransit satu SKU urut ETA, dengan kumulatif terhadap kekurangan: [{shipment, eta, qty, kum, lewat}], tutup = ETA shipment yang pertama kali menutup kekurangan. */
  function peluangIntransit(rows, sku, hariIni, kurang) {
    const l = (rows || []).filter(r => String(r[0]) === String(sku) && r[2] > 0).sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
    let kum = 0, tutup = null;
    const out = l.map(r => { kum += r[2]; const o = { shipment: r[3], eta: r[1], qty: r[2], kum: kum, lewat: r[1] < hariIni }; if (tutup == null && kurang > 0 && kum >= kurang) tutup = r[1]; return o; });
    return { list: out, total: kum, tutup: tutup, cukup: kurang > 0 && kum >= kurang };
  }
  /** Nilai karton tanpa PPN dari harga karton dengan PPN. */
  const exPpn = h => h ? Math.round(h / 1.11) : 0;
  window.MHPoTmCalc = { peluangIntransit, exPpn, STATUS, HARI, tglPendek, jam, bersih, bacaTabel, peta, stokMap, alokasi, total, barisInfo, lossPo, rekapLoss, intransitDekat, nilaiKarton };
})();
