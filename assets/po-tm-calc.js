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
    dikirim: { tim: ['Dikirim', 'g'], toko: 'Sudah dikirim', pendek: ['Dikirim', 'g'] },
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
    aktif.filter(p => p.status === 'dikonfirmasi' || p.status === 'tanggal_dipilih').forEach(p => hitung(p, (b, sku) => { const a = Math.max(0, b.qty_konfirm == null ? 0 : b.qty_konfirm); if (sku in sisa) sisa[sku] = Math.max(0, sisa[sku] - a); return a; }));
    aktif.filter(p => p.status === 'diterima').sort(dahulu).forEach(p => hitung(p, (b, sku) => { const a = Math.min(b.qty, Math.max(0, sisa[sku] || 0)); sisa[sku] = (sisa[sku] || 0) - a; return a; }));
    return out;
  }
  const total = p => p.baris.reduce((s, b) => s + b.qty, 0);
  window.MHPoTmCalc = { STATUS, HARI, tglPendek, jam, bersih, bacaTabel, peta, stokMap, alokasi, total };
})();
