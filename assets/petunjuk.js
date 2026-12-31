/* Keterangan saat kursor berhenti di tombol, tautan, atau pilihan: apa yang terjadi kalau diklik.
   Hanya untuk mouse dan fokus keyboard; layar sentuh tidak memunculkannya.
   ATURAN dibaca dari atas, yang pertama cocok dipakai: [selector, teks | fungsi(el) -> teks, catatan].
   Tombol baru wajib punya aturan di sini; tests/petunjuk.test.mjs gagal bila ada yang kosong. */
(function () {
  const SEL = 'button,a[href],summary,select,label.btn,[role="tab"],[role="button"],[data-act],.rk.tap';
  const SENDIRI = '[data-mxsku]';   // sudah punya kartu hover sendiri di matriks.js
  const CEK = 'Belum menyimpan apa pun.', SIMPAN = 'Langsung tersimpan dan terlihat akun lain.', TAMPIL = 'Hanya mengubah tampilan.';

  const bersih = s => String(s || '').replace(/\s+/g, ' ').trim();
  const pendek = (s, n) => { s = bersih(s); return s.length > (n || 60) ? s.slice(0, (n || 60) - 1).trim() + '…' : s; };
  /* Potongan teks yang tampil, terpisah per elemen: "<b>Toko A</b><small>Kota</small>" menjadi ["Toko A", "Kota"]. */
  const potong = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), a = []; while (w.nextNode()) { const t = bersih(w.currentNode.data); if (t) a.push(t); } return a; };
  const isi = el => pendek(potong(el).join(' '));
  /* Nama tombol tanpa angka penghitung di belakangnya ("Kritis 5" menjadi "Kritis"). */
  const nama = el => { const c = el.cloneNode(true); c.querySelectorAll('b,small,.n,svg,i').forEach(x => { if (bersih(c.textContent) !== bersih(x.textContent)) x.remove(); }); return pendek(c.textContent) || isi(el); };
  const judul = el => pendek(potong(el.querySelector('b,h2,h3') || el)[0], 48);
  const nyala = el => el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true';
  const buka = el => el.getAttribute('aria-expanded') === 'true';
  const po = el => el.dataset.no ? 'PO ' + el.dataset.no : 'PO ini';
  const saring = apa => el => nyala(el) ? 'Sedang menampilkan ' + apa + ' “' + nama(el) + '”.' : 'Tampilkan ' + apa + ' “' + nama(el) + '” saja.';
  const ganti = apa => el => (nyala(el) ? 'Sedang dipakai: ' : 'Ganti ' + apa + ' ke ') + '“' + nama(el) + '”.';
  const peta = (kunci, m) => el => m[el.dataset[kunci]] || '';

  const HALAMAN = {
    rank: 'Peringkat salesman dan rincian KPI tiap orang.', kategori: 'Penjualan, stok, dan week cover per kategori, toko, dan produk.',
    skor: 'Skor Great Sales DT dan KPI yang masih kurang.', fop: 'Toko yang belum memenuhi order mingguan.', banded: 'Toko yang belum lengkap membeli SKU banded.',
    asrt: 'Assortment per channel terhadap target.', ps: 'Toko yang belum Perfect Store dan penyebabnya.', toko: 'Semua toko dengan status tiap KPI.',
    ring: 'Penjualan, assortment, dan ECO tiap salesman bulan ini.', jas: 'Skor dan perkiraan insentif Jasper tiap salesman.', lap: 'Laporan siap kirim ke WhatsApp, teks atau gambar.',
    kunj: 'Rute hari ini dan SKU yang perlu ditawarkan di tiap toko.', matriks: 'Tabel toko dan SKU KPI: mana yang sudah dan belum masuk.', brief: 'Baca brief Jasper kuartal ini tanpa pindah halaman.',
    poidm: 'PO IDM yang perlu dikirim dan stok untuk memenuhinya.', idmstok: 'Stok DT dan week cover untuk SKU aktif IDM.', idmbk: 'Barang kosong di IDM dan tindakan untuk tiap SKU.',
    stok: 'Cari barang, lihat harga dan stok, atau scan barcode.', distribusi: 'Toko yang sudah dan belum membeli SKU dalam brief.', hadir: 'Hari hadir tiap salesman per bulan.',
    potm: 'PO dari toko modern: konfirmasi jumlah dan pengiriman.', foto: 'Kirim dan periksa foto toko minggu ini.', p6: 'Nilai 6P per toko dan kategori, lalu buat tugas perbaikan.',
    navTT: 'Trading Term tiap grup toko: pencapaian, promo, pembayaran.', navUpload: 'Buka tool upload data.' };
  const BERKAS = { 'ranking.html': 'rank', 'kategori.html': 'kategori', 'po-idm.html': 'poidm', 'idm-stok.html': 'idmstok', 'idm-barkos.html': 'idmbk', 'cek-stok.html': 'stok', 'distribusi.html': 'distribusi', 'kehadiran.html': 'hadir', 'po-tm.html': 'potm', 'foto.html': 'foto', 'penilaian.html': 'p6', 'index.html': 'ring', 'great-sales.html': 'skor' };
  const kunciHal = el => {
    if (el.dataset.brief) return 'brief';
    if (el.dataset.tab) return el.dataset.tab;
    if (/^tab-/.test(el.id)) return el.id.slice(4);
    if (HALAMAN[el.id]) return el.id;
    const [f, h] = (el.getAttribute('href') || '').split('/').pop().split('#');
    return h && HALAMAN[h] ? h : BERKAS[f.split('?')[0]] || '';
  };

  const ATURAN = [
    /* ---- kepala halaman, menu, masuk ---- */
    ['.side-i', el => HALAMAN[kunciHal(el)], el => el.target === '_blank' ? 'Terbuka di tab baru.' : ''],
    ['.side-gt', el => (buka(el) ? 'Lipat menu ' : 'Buka menu ') + isi(el) + '.'],
    ['#menuBtn', el => /Sembunyi|Tutup/.test(el.getAttribute('aria-label') || '') ? 'Sembunyikan menu supaya halaman lebih lebar.' : 'Tampilkan menu semua halaman.'],
    ['#navClose', 'Tutup menu.'],
    ['#cmdkBtn', () => 'Cari halaman lalu pindah ke sana. Pintasan: ' + (/Mac|iP/.test(navigator.platform) ? '⌘K' : 'Ctrl K') + '.'],
    ['#syncInfo', 'Jelaskan arti warna status data.'],
    ['#refreshBtn', 'Ambil data terbaru dari server.', 'Data lama tetap tampil selama memuat.'],
    ['#sideLogout', 'Keluar atau masuk dengan kode lain.', 'Ditanya dulu sebelum keluar.'],
    ['#logoutBtn', 'Hapus kode dan salinan data dari perangkat ini.', 'Perlu kode lagi untuk masuk. Data di server tidak berubah.'],
    ['#logoutCancel', 'Tetap masuk.'],
    ['#loginBtn', 'Periksa kode dan buka data DT Anda.'],
    ['#codeToggle', el => (/Sembunyi/.test(el.getAttribute('aria-label') || el.textContent) ? 'Sembunyikan' : 'Perlihatkan') + ' kode yang diketik.'],
    ['#bootRetry', 'Coba ambil data sekali lagi.'],
    ['#bootOther', 'Kembali ke halaman masuk untuk memakai kode lain.'],
    ['#ringIssuesBtn', 'Lihat data yang belum lengkap atau perlu dicek.'],
    ['#qnFab', el => buka(el) ? 'Tutup pintasan.' : 'Buka pintasan ke bagian yang sering dipakai.'],
    ['#qnCard .qn-i', el => HALAMAN[(el.dataset.qn || '').replace(/^tab-/, '')] || (el.dataset.brief !== undefined ? HALAMAN.brief : 'Buka ' + isi(el) + '.')],

    /* ---- IDM: aksi PO ---- */
    ['[data-act="kirim-row"]', el => 'Buka ' + po(el) + ' dan tinjau jumlahnya.', CEK],
    ['[data-act="buka-row"],[data-act="buka"]', el => 'Buka rincian ' + po(el) + '.', CEK],
    ['[data-act="tutup-row"]', el => 'Tutup rincian ' + po(el) + '.'],
    ['[data-act="po-go"]', el => 'Pindah ke PO Monitoring dan buka ' + po(el) + '.'],
    ['[data-act="lengkap"]', el => 'Catat ' + po(el) + ' terkirim penuh.', 'Ditanya sekali lagi sebelum disimpan.'],
    ['[data-act="lengkap-ok"]', el => 'Simpan ' + po(el) + ' sebagai terkirim lengkap.', SIMPAN],
    ['[data-act="sebagian"]', 'Isi jumlah karton yang benar-benar dikirim.', 'Belum tersimpan sampai menekan Simpan.'],
    ['[data-act="isi-stok"]', 'Buka isian jumlah kirim yang sudah diisi sesuai stok DT.', 'Masih bisa diubah. Belum tersimpan sampai menekan Simpan.'],
    ['[data-act="kosong"]', el => 'Catat ' + po(el) + ' tidak terpenuhi karena stok kosong.', 'Ditanya sekali lagi sebelum disimpan.'],
    ['[data-act="kosong-ok"]', el => 'Simpan ' + po(el) + ' sebagai tidak terpenuhi. Nilainya dihitung loss.', SIMPAN],
    ['[data-act="batal"]', el => 'Batalkan konfirmasi ' + po(el) + '.', 'Ditanya sekali lagi.'],
    ['[data-act="batal-ok"]', el => 'Hapus konfirmasi. ' + po(el) + ' kembali ke daftar yang perlu dikirim.', SIMPAN],
    ['[data-act="edit"]', 'Ubah jumlah atau status yang sudah dicatat.', 'Belum tersimpan sampai menekan Simpan.'],
    ['#poDlgOk', 'Simpan jumlah kirim ini.', SIMPAN], ['#poDlgX', 'Tutup tanpa menyimpan.'],
    ['[data-act="tutup"]', 'Kembali tanpa menyimpan.'],
    ['[data-act="jn-set"]', el => el.dataset.j === 'batal' ? 'Hapus tanda jenis dari ' + po(el) + '.' : 'Tandai ' + po(el) + ' sebagai “' + isi(el) + '”.', SIMPAN],
    ['[data-act="petakan"]', 'Buka form untuk memilih barang Unilever yang sama dengan PLU ini.', CEK],
    ['[data-act="petakan-go"]', 'Pindah ke tab Belum dipetakan.'],
    ['[data-act="map-edit"]', el => 'Ubah pasangan barang untuk PLU ' + (el.dataset.no || 'ini').split('|').pop() + '.', 'Belum tersimpan sampai menekan Simpan.'],
    ['[data-act="map-tanya"]', 'Hapus pasangan yang dibuat manual ini.', 'Ditanya sekali lagi.'],
    ['[data-act="map-hapus"]', 'Hapus pasangan ini. PLU kembali ke daftar yang belum dipetakan.', SIMPAN],
    ['[data-act="um-non"]', el => el.disabled ? 'Centang PLU dulu, baru bisa ditandai.' : 'Tandai PLU yang dicentang sebagai bukan barang Unilever.', el => el.disabled ? '' : 'Ditanya sekali lagi.'],
    ['[data-act="um-ok"]', 'Tandai Non ULI. PLU ini tidak lagi muncul di daftar belum dipetakan.', 'Langsung tersimpan. Bisa dibatalkan dari daftar Non ULI.'],
    ['[data-act="nonuli-batal"]', 'Batalkan tanda Non ULI. PLU kembali ke daftar belum dipetakan.', SIMPAN],
    ['[data-act="fp"]', el => (buka(el) ? 'Sembunyikan' : 'Tampilkan') + ' pilihan filter.'],
    ['[data-act="st-reset"]', 'Hapus semua filter dan tampilkan semua SKU.'],
    ['[data-act="sl-all"],[data-slall]', 'Centang semua pilihan di daftar ini.', TAMPIL],
    ['[data-act="sl-none"],[data-slnone]', 'Kosongkan centang. Tanpa centang berarti semua ditampilkan.', TAMPIL],
    ['[data-act="bk-ver"]', el => el.disabled ? 'Barkos versi ini belum diunggah.' : (nyala(el) ? 'Sedang tampil: ' : 'Tampilkan ') + (el.dataset.no === 'IDM' || /IDM/.test(el.textContent) ? 'Barkos dari laporan IDM.' : 'Barkos dari laporan CF Unilever.'), el => el.disabled ? '' : 'Angka kedua laporan bisa berbeda.'],
    ['[data-act="item-buka"]', 'Ganti daftar SKU aktif IDM dari file Excel.', 'Ada pratinjau sebelum disimpan.'],
    ['[data-act="item-ok"]', 'Ganti seluruh daftar SKU aktif dengan isi file ini.', 'Daftar lama diganti dan langsung tersimpan.'],
    ['[data-act="it-ok"]', 'Ganti data intransit dengan isi file ini.', 'Data lama diganti dan langsung tersimpan.'],
    ['[data-act="zip-ok"]', 'Simpan semua PO di daftar ini. PO yang sudah ada dilewati.', SIMPAN],
    ['[data-act="bk-ok"]', 'Simpan Barkos minggu ini.', SIMPAN],
    ['[data-act="map-ok"],[data-act="hrg-ok"]', 'Ganti data lama dengan isi file ini.', 'Langsung tersimpan.'],
    ['[data-act$="-x"].btn.plain:not([data-act="em-x"]):not([data-act="st-x"])', 'Batal. File tidak disimpan.'],
    ['[data-act="st-x"],[data-act="x-daftar"]', 'Unduh Excel sesuai filter yang sedang dipakai.'],
    ['[data-act="bk-xl"]', 'Unduh Excel Barkos yang sedang tampil.'],
    ['[data-act="em-x"]', 'Unduh Excel pengajuan PO untuk dilampirkan di email.'],
    ['[data-act="x-harga"]', 'Unduh Excel barang yang harganya berbeda.'],
    ['[data-act="x-mapping"]', 'Unduh Excel semua PLU mapping.', 'Yang dipetakan dari aplikasi diberi tanda.'],
    ['[data-act="x-rekap"]', 'Unduh Excel rekap loss.'],
    ['[data-act="x-pasangan"]', 'Unduh Excel pasangan PO lama dan PO penggantinya.'],
    ['[data-act="x-salin"]', 'Salin ringkasan untuk ditempel ke chat line manager.', 'Tidak ada yang terkirim otomatis.'],
    ['[data-act="bk-salin"]', 'Salin daftar Barkos yang sedang tampil.', 'Tinggal ditempel di chat atau email.'],
    ['[data-act="ganti-salin"]', 'Salin daftar PO yang diganti untuk WhatsApp.', 'Tidak ada yang terkirim otomatis.'],
    ['[data-act="em-salin"]', 'Salin isi email pengajuan PO beserta tabelnya.', 'Tempel di email, lalu kirim sendiri.'],
    ['a[href^="mailto:"]', 'Buka aplikasi email dengan isi pengajuan yang sudah terisi.', 'Email belum terkirim.'],
    ['#poZipBtn', 'Pilih file PO, zip atau PDF, maks 20 MB. Boleh beberapa sekaligus.', 'Ada pratinjau sebelum disimpan.'],
    ['#poBkBtn', 'Pilih file Barkos, format IDM atau CF Unilever.', 'Ada pratinjau sebelum disimpan.'],
    ['#poMapBtn', 'Pilih file PLU mapping terbaru.', 'Ada pratinjau sebelum disimpan.'],
    ['#poHrgBtn', 'Pilih file harga terbaru.', 'Ada pratinjau sebelum disimpan.'],
    ['#poItemBtn', 'Pilih file daftar SKU aktif.', 'Ada pratinjau sebelum disimpan.'],
    ['#poItBtn', 'Pilih file intransit.', 'Ada pratinjau sebelum disimpan.'],
    ['#stAlt', el => /Kembali/.test(el.textContent) ? 'Kembali ke daftar stok lengkap.' : 'Tampilkan PLU yang stoknya ada di barcode lain.'],
    ['#poBkSel,#poItemSel', 'Pilih sheet yang dibaca dari file.'], ['#poBkVer', 'Pilih asal laporan Barkos: IDM atau CF Unilever.'],
    ['[data-kp]', peta('kp', { semua: 'Tampilkan semua PO.', siap: 'PO yang stoknya cukup dan bisa dikirim penuh.', sebagian: 'PO yang stoknya hanya cukup untuk sebagian.', kosong: 'PO yang stoknya kosong.', mati: 'PO yang lewat batas kirim dan belum dikonfirmasi.', ganti: 'PO lama yang sudah diganti PO revisi.', cek: 'PO yang datanya perlu dicek.', selesai: 'PO yang sudah dikonfirmasi.' })],
    ['[data-bk]', peta('bk', { semua: 'Tampilkan semua Barkos.', penuhi: 'PO sudah ada dan stok DT siap. Segera kirim.', email: 'Stok DT siap, PO belum ada. Ajukan PO lewat email.', tunggu_it: 'Stok DT kosong, barang sedang di jalan.', po_kosong: 'PO sudah ada, stok DT belum cukup.', stok_kosong: 'Belum ada PO dan stok DT kosong. Perlu suplai.', belum_map: 'PLU belum punya pasangan barang Unilever.' })],
    ['[data-sk]', peta('sk', { semua: 'Tampilkan semua SKU.', kosong: 'SKU yang ada penjualan tetapi stoknya 0.', kritis: 'SKU dengan stok di bawah 3 minggu.', waspada: 'SKU dengan stok 3 sampai 5 minggu.', aman: 'SKU dengan stok 5 sampai 13 minggu.', lebih: 'SKU dengan stok di atas 13 minggu.', cek: 'SKU yang barcode atau data jualnya belum ada.' })],
    ['[data-emk]', peta('emk', { aam: 'Siapkan email pengajuan untuk AAM.', ho: 'Siapkan email pengajuan untuk HO dan MD IDM.' }), 'Isi email ikut berubah, belum terkirim.'],
    ['[data-st]', saring('SKU berstatus')],
    ['[data-rk]', el => (buka(el) ? 'Tutup' : 'Buka') + ' rincian di bawah “' + judul(el) + '”.'],
    ['[data-fold]', el => (buka(el) ? 'Tutup' : 'Buka') + ' bagian ' + ({ tren: 'tren 12 minggu', rekap: 'rekap loss', omzet: 'omzet per BU' }[el.dataset.fold] || judul(el)) + '.'],
    ['[id^="po-t-"][data-tab]', peta('tab', { po: 'Daftar PO yang perlu dikirim dan yang sudah selesai.', mati: 'PO yang lewat batas kirim tanpa konfirmasi.', harga: 'Barang yang harga PO-nya berbeda dari daftar harga.', belum: 'PLU yang belum punya pasangan barang Unilever.' })],
    ['.po-tg:not([data-bdo])', el => (buka(el) ? 'Tutup' : 'Buka') + ' rincian: barang, jumlah, dan stok.'],

    /* ---- Great Sales ---- */
    ['[data-ch][data-f]', el => el.dataset.f === 'semua' ? 'Tampilkan semua toko.' : saring('toko')(el)],
    ['[data-bdo]', el => 'Buka SKU banded yang kurang' + (el.matches('.po-tg') ? ' di ' + judul(el) : ' di toko ini') + '.'],
    ['[data-bch]', ganti('channel')],
    ['[data-bv]', ganti('susunan daftar')],
    ['[data-bdk]', saring('toko')],
    ['[data-bdmore],[data-more],[data-kmore],[data-mxmore],.btn.more,.more-b,#csMore', 'Tampilkan baris berikutnya.'],
    ['[data-store]', el => 'Buka detail ' + pendek((el.getAttribute('aria-label') || '').replace(/^(Detail toko|Buka detail)\s*/, '') || judul(el), 44) + ': order, banded, dan SKU yang kurang.'],
    ['[data-go]', el => 'Pindah ke bagian ' + ({ fop: 'Weekly FOP', banded: 'Banded', asrt: 'Assortment', ps: 'Perfect Store', toko: 'Toko', skor: 'Skor' }[el.dataset.go] || isi(el)) + '.'],
    ['[data-reset],[data-kreset],[data-freset],#kjClr,.clr', 'Hapus pencarian dan filter, tampilkan semua.'],
    ['#waBtn,#rkWa,[data-jswa],[data-lwa]', 'Buka WhatsApp dengan teks yang sudah terisi.', 'Belum terkirim. Anda memilih penerimanya.'],
    ['#copyBtn,#rkCopy,[data-jscp],[data-lsalin]', 'Salin teksnya untuk ditempel di chat.', 'Tidak ada yang terkirim.'],
    ['#rkBandCopy', 'Salin selisih angka JJ dan HO untuk dikirim ke HO.', 'Tidak ada yang terkirim.'],

    /* ---- Ranking ---- */
    ['[data-grup]', peta('grup', { total: 'Peringkat dari gabungan semua KPI.', jasper: 'Peringkat dari KPI Jasper saja.', non: 'Peringkat dari KPI di luar Jasper.' })],
    ['[data-kpi]', el => (nyala(el) ? 'Sedang diurutkan menurut ' : 'Urutkan peringkat menurut ') + isi(el) + '.'],
    ['[data-toko="pilihan"]:not([data-td])', 'Hitung toko pilihan HO saja, sama dengan laporan HO.', 'Data dimuat ulang.'],
    ['[data-toko="semua"]:not([data-td])', 'Hitung semua outlet, termasuk yang tidak dipilih HO.', 'Data dimuat ulang.'],
    ['[data-geser]', el => el.dataset.geser < 0 ? 'Lihat salesman sebelumnya.' : 'Lihat salesman berikutnya.'],
    ['[data-sel]', 'Lihat skor tiap KPI salesman ini.'],
    ['#rkReset', 'Kembalikan semua filter peringkat ke awal.'],
    ['#shX,[data-shclose]', 'Tutup rincian.'],

    /* ---- Dashboard Performa ---- */
    ['[data-basis]', el => 'Hitung rata-rata jual ' + (el.dataset.basis === 'weekly' ? 'per minggu.' : 'per bulan.')],
    ['[data-view]', el => el.dataset.view === 'tabel' ? 'Tampilkan semua kolom dalam tabel.' : el.dataset.view === 'ringkas' ? 'Tampilkan angka utama saja.' : ganti('tampilan')(el)],
    ['.kt-ex', el => (buka(el) ? 'Lipat' : 'Buka') + ' rincian ' + pendek(el.textContent.replace(/[▾▸]/g, ''), 40) + '.'],
    ['[data-pc]', el => 'Tampilkan insight kategori ' + isi(el) + '.'],
    ['[id^="kt-t-"]', peta('tab', { bycat: 'Penjualan dan stok per kategori dan brand.', byout: 'Penjualan per salesman dan toko.', insight: 'Berapa toko membeli tiap kategori, dan analisis per toko.', logika: 'Cara tiap angka dihitung.' })],

    /* ---- Monitoring Harian ---- */
    ['[data-metric]', ganti('capaian')],
    ['[data-pane]', el => 'Buka bagian ' + isi(el) + ' di agenda.'],
    ['[data-month]', el => 'Lihat tren ' + el.dataset.month + ' bulan terakhir.'],
    ['[data-jp-member]', el => 'Buka agenda ' + pendek((el.firstChild && el.firstChild.textContent) || '', 40) + '.'],
    ['[data-archive]', 'Ambil arsip bulan lalu untuk dibandingkan.'],
    ['[data-bln]:not(.tt-lnk)', el => el.dataset.bln ? 'Buka arsip ' + isi(el) + ', angka akhir bulan itu.' : 'Tampilkan data bulan berjalan.'],
    ['#blnBannerBtn', 'Tutup arsip dan tampilkan data bulan berjalan.'],
    ['[data-pd]', el => 'Buka bagian ini untuk ' + nama(el) + '.'],
    ['#saveHasilBtn', 'Simpan hasil hitung semua salesman DT ini ke Google Sheet.', 'Langsung tersimpan sebagai catatan bulan ini.'],
    ['#backJas', 'Kembali ke Jasper Saya.'],
    ['#simClear', 'Hapus angka simulasi dan pakai angka sebenarnya.'],
    ['#simUndo', 'Kembalikan angka simulasi sebelum prioritas dicoba.'],
    ['[data-need]', el => nyala(el) ? 'Keluarkan langkah ini dari simulasi.' : 'Lihat perubahan insentif kalau target ini tercapai.', 'Hanya simulasi, data asli tidak berubah.'],
    ['[data-ke="manual"]', 'Buka simulator dan isi angka sendiri.', 'Hanya simulasi, data asli tidak berubah.'],
    ['[data-ke="sim"]', 'Coba semua langkah prioritas di simulator.', 'Hanya simulasi, data asli tidak berubah.'],
    ['[data-ke="fruit"]', 'Lihat toko rute yang belum transaksi.'],
    ['a[data-ke][href^="index.html"]', el => isi(el) + ' untuk salesman ini.'],
    ['.trend-plot button', el => 'Tampilkan omzet ' + (el.getAttribute('aria-label') || '').replace(/^T/, 't') + '.'],
    ['.kpi-toggle', el => (buka(el) ? 'Tutup' : 'Buka') + ' ' + (el.getAttribute('aria-label') || 'rincian').replace(/^R/, 'r') + '.'],
    ['.rp-more', 'Lihat rincian insentif salesman ini.'],
    ['.rk[data-i],.rk[data-dt]', el => 'Pilih ' + pendek(potong(el)[0], 44) + ' dan tampilkan rinciannya.'],
    ['.chip[data-i]', el => 'Tampilkan data ' + isi(el) + '.'],
    ['.chip[data-k]', el => 'Tampilkan data ' + isi(el) + '.'],
    ['#dataModalClose', 'Tutup daftar isu data.'],
    ['#lapScope', 'Pilih siapa yang dilaporkan.'], ['#lapFormat', 'Pilih jenis laporan. Isinya langsung menyesuaikan.'], ['#lapLength', 'Pilih teks ringkas atau lengkap.'],
    ['[data-lbagi]', 'Buat gambar laporan lalu pilih aplikasi untuk membagikannya.', () => (document.getElementById('lapScope') || {}).value === 'semua' ? 'Untuk Supervisor, laporan hari ini juga tercatat sudah dikirim.' : 'Kalau browser tidak mendukung, gambar diunduh.'],
    ['[data-preview]', el => 'Lihat pratinjau ' + isi(el).toLowerCase() + '.'],
    ['#skuExports .btn', el => el.disabled ? 'Belum ada insentif SKU untuk diunduh.' : 'Unduh daftar insentif SKU ini sebagai CSV.'],
    ['[data-belanja]', 'Ambil arsip dan hitung rata-rata belanja toko.'],
    ['#appRefreshBtn', 'Pakai data terbaru yang baru saja masuk.'],

    /* ---- Kunjungan Toko ---- */
    ['[data-kf]', el => ({ hari: 'Tampilkan toko di rute hari ini.', semua: 'Tampilkan semua toko dan hapus filter hari dan channel.' }[el.dataset.kf]) || saring('toko')(el)],
    ['[data-td]', el => el.disabled ? 'Belum bisa dicentang. ' + bersih((el.querySelector('.td-need') || {}).textContent).replace(/[^.]$/, '$&.') : nyala(el) ? 'Hapus centang ini.' : el.dataset.td.startsWith('sku') ? 'Centang: SKU ini sudah ditawarkan atau diambil toko.' : 'Centang: tugas ini sudah dikerjakan.', el => el.disabled ? '' : 'Tersimpan otomatis.'],
    ['[data-sflag=""]', 'Tampilkan SKU dari semua flag.'],
    ['[data-sflag]', el => nyala(el) ? 'Hapus filter flag ' + judul(el) + '.' : 'Tampilkan SKU dengan flag ' + judul(el) + ' saja.'],
    ['[data-stok]', el => (buka(el) ? 'Tutup' : 'Lihat') + ' stok DT per kode barang.'],
    ['[data-itn]', el => (buka(el) ? 'Tutup' : 'Lihat') + ' kiriman yang sedang di jalan.'],
    ['[data-hps="do"]', 'Hapus semua centang di seluruh toko.', 'Tidak bisa dibatalkan. Foto tidak ikut terhapus.'],
    ['[data-hps="0"]', 'Batal. Centang tetap ada.'],
    ['[data-hps]', 'Hapus semua centang.', 'Ditanya dulu sebelum dihapus.'],
    ['[data-k6s]', 'Tandai SKU ini ada di toko.', 'Belum terkirim sampai menekan Simpan.'],
    ['[data-k6n]', el => 'Jawab “' + isi(el) + '” untuk poin ini.', 'Belum terkirim sampai menekan Simpan.'],
    ['[data-k6save]', 'Simpan penilaian 6P kategori ini.', SIMPAN],
    ['[data-k6salin]', 'Salin link tugas untuk dikirim.'],
    ['[data-k6pj]', el => 'Tugas ditujukan ke ' + isi(el) + '.'],
    ['[data-k6tugas]', 'Simpan tugas dan buat link untuk penerimanya.', 'Link belum terkirim. Anda yang membagikannya.'],
    ['[data-k6retry]', 'Coba muat penilaian sekali lagi.'],
    ['.k6-ft,.td-fb,.p6-foto', 'Buka kamera atau pilih foto.'],

    /* ---- Matriks ---- */
    ['[data-mxj]', el => 'Tampilkan matriks ' + nama(el) + '.', 'Filter matriks kembali ke awal.'],
    ['[data-mxsku]', 'Lihat stok SKU ini dan urutkan toko yang belum membelinya.'],
    ['[data-mxtutup]', 'Tutup info SKU.'],
    ['[data-mxbagi]', 'Buat gambar matriks lalu pilih aplikasi untuk membagikannya.'],
    ['[data-mxunduh]', 'Unduh matriks sebagai gambar.'],

    /* ---- Cek Stok ---- */
    ['#csScanStop', 'Matikan kamera dan kembali ke daftar.'], ['#bdBack', 'Kembali ke semua kelompok.'],
    ['#csScan', 'Nyalakan kamera untuk membaca barcode.', 'Browser meminta izin kamera.'],
    ['#csExport', 'Unduh Excel berisi barang yang sedang tampil.'],
    ['#bdCsv', 'Unduh CSV bedah stok sesuai filter.'],
    ['#hdCsv', 'Unduh CSV kehadiran bulan ini.'],
    ['[data-v="daftar"]', 'Tampilkan daftar barang, harga, dan stok.'], ['[data-v="bedah"]', 'Tampilkan stok berlebih dan kurang per brand atau SKU.'],
    ['#csMode [data-m],[data-page="stok"] [data-m]', peta('m', { harga: 'Lihat semua barang dan perubahan harganya.', SAT: 'Lihat stok barang untuk SAT (Alfamart).', IDM: 'Lihat stok barang untuk IDM (Indomaret).', HM: 'Lihat ketersediaan barang untuk Hypermart.' })],
    ['[data-a="habis"],[data-a="kritis"],[data-a="menipis"],[data-a="tidakada"],[data-a="slow"],[data-a="aman"],[data-a="sebagian"],[data-a="lengkap"],#csAna [data-a]', el => el.dataset.a === 'semua' ? 'Tampilkan semua status stok.' : saring('barang berstatus')(el)],
    ['[data-w]', el => 'Pakai rata-rata jual ' + isi(el) + ' untuk menghitung stok.'],
    ['[data-d]', el => 'Hitung dari penjualan ' + isi(el).toLowerCase().replace('sat', 'SAT').replace('idm', 'IDM') + '.'],
    ['#bdChan [data-c]', el => el.dataset.c === 'all' ? 'Tampilkan semua channel.' : 'Tampilkan ' + isi(el) + ' saja.'],
    ['[data-g="brand"],[data-g="sku"],[data-g="status"]', el => 'Kelompokkan tabel per ' + isi(el) + '.'],

    /* ---- Kehadiran ---- */
    ['#hdMonth [data-m]', el => 'Lihat kehadiran ' + isi(el) + '.'],
    ['[data-hd]', el => (buka(el) ? 'Tutup' : 'Buka') + ' rincian hari ' + judul(el) + '.'],

    /* ---- Distribusi ---- */
    ['[data-ed]', peta('ed', { baru: 'Buka form untuk membuat brief SKU baru.', ubah: 'Ubah nama, periode, atau daftar SKU brief ini.', batal: 'Tutup form tanpa menyimpan.', hapus: 'Hapus brief ini. Ditanya sekali lagi.', hapusya: 'Hapus brief dan daftar SKU-nya. Tidak bisa dibatalkan.', hapusbatal: 'Batal. Brief tetap ada.' })],
    ['.ds-up', 'Pilih berkas CSV atau TXT berisi kode SKU.', 'Belum tersimpan sampai menekan Simpan.'],
    ['#edSimpan', 'Simpan brief ini.', 'Langsung terlihat oleh semua DT.'],

    /* ---- PO Toko Modern (tim) ---- */
    ['[data-page="potm"] [data-a="link"]', el => /baru/.test(el.textContent) ? 'Buat link baru untuk pembeli ini. Link lama langsung tidak berlaku.' : 'Buat link agar pembeli bisa mengirim PO.'],
    ['[data-page="potm"] [data-a]', peta('a', { salin: 'Salin link pembeli untuk dikirim.', cabut: 'Matikan link pembeli. Perlu klik dua kali.', pembeli: 'Tambahkan pembeli baru di DT ini. Perlu klik dua kali.', kurang: 'Kurangi 1 karton.', tambah: 'Tambah 1 karton.', konfirmasi: 'Simpan jumlah konfirmasi. Pembeli lalu bisa memilih tanggal kirim.', kirimcatat: 'Catat karton yang sudah dikirim. Pembeli ikut melihatnya.', rencana: 'Simpan rencana untuk sisa PO. Pembeli ikut melihatnya.', batal: 'Batalkan PO ini. Tulis alasan dulu, lalu klik dua kali.' })],

    /* ---- PO toko (pembeli) ---- */
    ['[data-aksi]', peta('aksi', { muat: 'Ambil status PO terbaru.', lagi: 'Unggah PO lain.', kirim: 'Kirim PO ini ke distributor.', pilih: 'Pilih tanggal kirim ini. Distributor langsung melihatnya.', batal: 'Batalkan PO ini. Perlu klik dua kali.' })],
    ['.pk-file', 'Pilih file PO Excel. Isinya diperiksa dulu.', 'Belum terkirim sampai menekan Kirim.'],
    ['[data-page="potoko"] [data-tab]', peta('tab', { po: 'Lihat semua PO dan statusnya.', unggah: 'Kirim PO baru dari file Excel.' })],

    /* ---- Foto Toko ---- */
    ['[data-page="foto"] [data-tab]', peta('tab', { kirim: 'Kirim foto toko minggu ini.', cek: 'Periksa foto yang menunggu penilaian.', rekap: 'Lihat jumlah foto lolos per jenis.' })],
    ['[data-page="foto"] [data-j]', el => 'Kirim foto jenis ' + isi(el) + '.'],
    ['[data-page="foto"] .fo-i[data-cek]', 'Buka foto ini untuk dinilai.'],
    ['[data-page="foto"] .fo-i', el => 'Pilih ' + judul(el) + ' untuk dikirimi foto.'],
    ['#foSend', el => el.disabled ? 'Ambil foto dulu, baru bisa dikirim.' : 'Kirim foto ini untuk dicek Supervisor.'],
    ['#foLolos', 'Nyatakan foto ini lolos.', 'Langsung tersimpan.'], ['#foUlang', 'Minta foto diulang. Tulis alasannya dulu.', CEK], ['#foUlangKirim', 'Kirim alasan dan minta foto diulang.', 'Langsung tersimpan.'],
    ['label.btn[for="foFile"]', 'Buka kamera atau pilih foto.', 'Belum terkirim sampai menekan Kirim foto.'],

    /* ---- Penilaian 6P dan panel ---- */
    ['.p6-toko', el => 'Buka penilaian ' + judul(el) + '.'],
    ['.p6-kat', el => el.disabled ? 'Belum dinilai. Hanya Supervisor yang bisa menilai.' : 'Buka penilaian ' + judul(el) + '.'],
    ['[data-ingat]', 'Salin pesan pengingat untuk penerima tugas.', 'Tidak ada yang terkirim otomatis.'],
    ['[data-pesan],[data-tsalin]', 'Salin pesan tugas dan link-nya.', 'Tidak ada yang terkirim otomatis.'],
    ['[data-twa]', 'Buka WhatsApp dengan pesan tugas yang sudah terisi.', 'Belum terkirim.'],
    ['[data-tbuat]', 'Simpan tugas dan buat link untuk penerimanya.', 'Link belum terkirim. Anda yang membagikannya.'],
    ['[data-pj]', el => 'Tugas ditujukan ke ' + isi(el) + '.'],
    ['[data-p][data-v],[data-cek][data-v]', el => 'Jawab “' + isi(el) + '” untuk poin ini.', 'Belum tersimpan sampai menekan Simpan.'],
    ['#p6Simpan,#sdSimpan', 'Simpan penilaian ini.', SIMPAN],

    /* ---- Trading Term ---- */
    ['#ttBack', 'Kembali ke daftar semua grup toko.'],
    ['.tt-gi', el => 'Buka Trading Term ' + judul(el) + '.'],
    ['[data-page="tt"] [data-tab]', peta('tab', { ringkas: 'Pencapaian dan rebate per kuartal.', promo: 'Klaim promo per bulan dan program.', bayar: 'Pembayaran yang diajukan dan yang sudah dipotong.', upload: 'Unggah faktur UID atau klaim promo.', link: 'Atur link yang dilihat toko.' })],
    ['[data-up]:not([data-page="tugas"] *)', el => 'Unggah ' + isi(el) + '.'],
    ['.tt-lnk', el => 'Lihat faktur bulan ' + isi(el) + '.'],
    ['[data-batch]', 'Buka isi klaim promo ini.'],
    ['[data-bayar]', 'Buka dan ubah catatan pembayaran ini.', 'Belum tersimpan sampai menekan Simpan.'],
    ['#ttAddBayar', 'Buka form pembayaran baru.', 'Belum tersimpan sampai menekan Simpan.'],
    ['#bSave', 'Simpan catatan pembayaran ini.', 'Toko melihatnya lewat link mereka.'], ['#bDel', 'Hapus catatan pembayaran ini. Perlu klik dua kali.', 'Tidak bisa dibatalkan.'], ['#bLihat', 'Buka bukti yang dilampirkan.'],
    ['label.btn[for="bFile"]', 'Pilih foto atau PDF bukti, maksimal 2 MB untuk PDF.'],
    ['#ttLinkNew', 'Buat link baru untuk toko.', 'Link lama langsung tidak berlaku.'], ['#ttLinkCopy', 'Salin link toko untuk dikirim.'], ['#ttLinkOff', 'Matikan link toko. Perlu klik dua kali.', 'Toko tidak bisa membuka halamannya lagi.'],
    ['#ttUidSave,#ttKSave', 'Simpan isi file yang sudah dipratinjau.', 'Langsung tersimpan.'],
    ['a[href*="Template_Klaim"]', 'Unduh contoh Excel untuk mengisi klaim promo.'],
    ['a[download]', 'Unduh file ini.'],
    ['label.btn[for^="ttUid"]', 'Pilih file faktur UID.', 'Ada pratinjau sebelum disimpan.'], ['label.btn[for^="ttK"]', 'Pilih file klaim promo.', 'Ada pratinjau sebelum disimpan.'],
    ['#tkUnduh', 'Unduh Excel transaksi bulan yang dipilih.'],
    ['#bSt', 'Pilih Sudah dipotong kalau sudah masuk tagihan.'], ['#bKode', 'Pilih komponen Trading Term yang dibayar.'], ['#bQ', 'Pilih kuartal pembayaran.'],
    ['#ttKOutlet', 'Pilih toko pemilik klaim.'], ['#ttKProg', 'Pilih program promo.'], ['#tkBln', 'Pilih bulan transaksi.'],

    /* ---- Tugas dan admin ---- */
    ['[data-page="tugas"] [data-up],[data-page="tugas"] label.btn', 'Ambil atau pilih foto untuk tugas ini.'],
    ['#modeChips [data-m]', peta('m', { mati: 'Aplikasi berjalan normal tanpa pemberitahuan.', banner: 'Tampilkan pemberitahuan di atas semua halaman.', blokir: 'Tutup aplikasi untuk semua akun DT.' }), 'Belum berlaku sampai menekan Simpan.'],
    ['#go', 'Terapkan pilihan tampilan ini.', 'Langsung berlaku untuk semua pengguna.'], ['#blokYa', 'Tutup aplikasi sekarang.', 'Semua akun DT tidak bisa membuka data.'], ['#blokNo', 'Batal. Aplikasi tetap terbuka.'], ['#ganti', 'Hapus kode admin dari halaman ini dan masukkan yang lain.'],

    /* ---- umum: hanya bila tidak ada aturan khusus di atas ---- */
    ['[data-dt]', el => el.dataset.dt ? 'Tampilkan data ' + isi(el) + '.' : 'Tampilkan gabungan semua DT.'],
    ['[data-f="naik"]', 'Tampilkan barang yang harganya naik.'], ['[data-f="turun"]', 'Tampilkan barang yang harganya turun.'], ['[data-f="merah"]', 'Tampilkan salesman yang kehadirannya perlu dicek.'], ['[data-f="aktif"]', 'Tampilkan PO yang masih perlu diurus.'], ['[data-f="loss"]', 'Lihat rekap barang yang tidak jadi dikirim.'],
    ['[data-f="semua"]', 'Tampilkan semuanya.'], ['[data-f]', saring('yang')],
    ['.th-b', el => 'Urutkan tabel menurut ' + isi(el) + '.', 'Klik lagi untuk membalik urutan.'],
    ['#brfZm', el => nyala(el) ? 'Kecilkan halaman brief.' : 'Perbesar halaman brief.'], ['#brfX', 'Tutup brief.'], ['[data-brp]', el => 'Buka brief ' + isi(el) + '.'], ['#storeModalClose', 'Tutup detail toko.'],
    ['[data-do-install]', 'Pasang Jendela Jasper sebagai aplikasi di perangkat ini.', 'Browser meminta persetujuan dulu.'], ['#sb-reload', 'Muat ulang halaman ini.'],
    ['[data-x],.fo-x,.dlg-x', 'Tutup tanpa menyimpan perubahan.'],
    ['select[id*="ort"],select[data-sort],select[data-sortlist],#mxUrut', 'Pilih urutan daftar.', TAMPIL],
    ['#rdSel', 'Pilih salesman yang ditampilkan.'], ['#dsBrief', 'Pilih brief SKU yang ditampilkan.'], ['#mxIsi', 'Pilih angka yang tampil di tiap sel.'], ['#p6Kd,#sdKd,[data-k6kend]', 'Pilih kendala di toko.'], ['#ktStore', 'Pilih toko yang dianalisis.'],
    ['select', el => 'Saring daftar menurut ' + ({ kjCha: 'channel', mxCh: 'channel', kjHr: 'hari kunjungan', mxSm: 'salesman', csBrand: 'brand', bdBrand: 'brand', rkBu: 'BU' }[el.id] || pendek((el.getAttribute('aria-label') || (el.labels && el.labels[0] && el.labels[0].textContent) || 'pilihan ini').replace(/^Filter\s*/, '').toLowerCase())) + '.', TAMPIL],
    ['.po-sl>summary', el => { const l = el.querySelector('.po-sl-l'); return (el.parentNode.open ? 'Tutup' : 'Buka') + ' pilihan ' + pendek(l ? l.textContent : el.textContent, 30) + '. Bisa centang lebih dari satu.'; }],
    ['summary', el => (el.parentNode.open ? 'Tutup' : 'Buka') + ' bagian “' + (pendek(potong(el)[0], 48).replace(/\s*(·.*|\(\d[^)]*\))$/, '') || 'rincian') + '”.'],
    ['a[target="_blank"]', el => 'Buka ' + isi(el) + '.', 'Terbuka di tab baru.'],
    ['a[href*=".html"]', el => HALAMAN[kunciHal(el)] || 'Buka halaman ' + isi(el) + '.'],
  ];

  function cari(el) {
    for (const [s, t, n] of ATURAN) {
      if (!el.matches(s)) continue;
      const teks = typeof t === 'function' ? t(el) : t; if (!teks) continue;
      return { teks, catatan: (typeof n === 'function' ? n(el) : n) || '' };
    }
    return null;
  }
  const aman = el => { try { return cari(el); } catch (e) { return null; } };

  /* ---- balon keterangan ---- */
  const kotak = document.createElement('div');
  kotak.className = 'tip'; kotak.id = 'mhTip'; kotak.setAttribute('role', 'tooltip'); kotak.setAttribute('popover', 'manual'); kotak.hidden = true;
  const p1 = document.createElement('span'), p2 = document.createElement('small'); kotak.append(p1, p2);
  const JEDA = 350, LANJUT = 400;
  let kini = null, timer = 0, tutupPada = 0, tahan = null, kx = 0;

  function letak(el) {
    const r = el.getBoundingClientRect(), w = kotak.offsetWidth, h = kotak.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const tengah = r.width > 320 && kx ? kx : r.left + r.width / 2;
    const bawah = r.bottom + 8 + h <= vh - 8, y = bawah ? r.bottom + 8 : Math.max(8, r.top - 8 - h);
    kotak.style.left = Math.round(Math.max(8, Math.min(vw - w - 8, tengah - w / 2))) + 'px';
    kotak.style.top = Math.round(y) + 'px';
    kotak.dataset.sisi = bawah ? 'bawah' : 'atas';
  }
  function tampil(el) {
    if (!el.isConnected || !el.getClientRects().length) return;
    const k = aman(el); if (!k) return;
    p1.textContent = k.teks; p2.textContent = k.catatan; p2.hidden = !k.catatan;
    if (!kotak.isConnected) document.body.appendChild(kotak);
    if (!kotak.showPopover) (el.closest('dialog[open]') || document.body).appendChild(kotak);   // browser lama: tetap terlihat di atas dialog
    kotak.hidden = false;
    if (kotak.showPopover) { if (kotak.matches(':popover-open')) kotak.hidePopover(); kotak.showPopover(); }   // dibuka ulang supaya di atas dialog terbaru
    kini = el; letak(el);
    if (!el.hasAttribute('aria-describedby')) { el.setAttribute('aria-describedby', 'mhTip'); el.dataset.tipOn = '1'; }
  }
  function tutup() {
    clearTimeout(timer); timer = 0;
    if (!kini) return;
    if (kini.dataset.tipOn) { kini.removeAttribute('aria-describedby'); delete kini.dataset.tipOn; }
    kini = null; tutupPada = Date.now();
    if (kotak.hidePopover && kotak.matches(':popover-open')) kotak.hidePopover();
    kotak.hidden = true;
  }
  const sasaran = n => { const el = n && n.closest ? n.closest(SEL) : null; return el && !el.matches(SENDIRI) ? el : null; };
  let calon = null;
  function arahkan(el, jeda) {
    if (el === calon && (kini || timer)) return;
    calon = el; tutup();
    if (!el) return;
    if (el.title) { if (!el.hasAttribute('aria-label') && !bersih(el.textContent)) el.setAttribute('aria-label', el.title); el.removeAttribute('title'); }   // cegah balon bawaan browser ikut muncul
    timer = setTimeout(() => { timer = 0; tampil(el); }, Date.now() - tutupPada < LANJUT ? 60 : jeda);
  }
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    kx = e.clientX;
    if (tahan) { if (Math.abs(e.clientX - tahan.x) + Math.abs(e.clientY - tahan.y) < 8) return; tahan = null; }   // setelah klik, tunggu kursor benar-benar bergerak
    if (kini && !kini.isConnected) tutup();
    arahkan(sasaran(e.target), JEDA);
  }, { passive: true });
  document.addEventListener('pointerdown', e => { tab = false; tahan = { x: e.clientX, y: e.clientY }; calon = null; tutup(); }, true);
  let tab = false;   // hanya fokus dari tombol Tab; fokus otomatis saat dialog terbuka tidak memunculkan balon
  document.addEventListener('focusin', e => { let fv = false; try { fv = e.target.matches(':focus-visible'); } catch (er) { /* browser lama */ } if (fv && tab && e.target.matches(SEL)) { kx = 0; arahkan(sasaran(e.target), JEDA); } });
  document.addEventListener('focusout', () => { if (kini && kini === document.activeElement || !kini) return; calon = null; tutup(); });
  document.addEventListener('keydown', e => { tahan = null; tab = e.key === 'Tab'; if (e.key !== 'Tab') { calon = null; tutup(); } }, true);
  window.addEventListener('scroll', () => { calon = null; tutup(); }, { capture: true, passive: true });
  window.addEventListener('blur', () => { calon = null; tutup(); });
  document.documentElement.addEventListener('pointerleave', () => { calon = null; tutup(); });
  window.MHTip = { teks: el => { const k = aman(el); return k ? k.teks + (k.catatan ? ' ' + k.catatan : '') : ''; }, ATURAN };
})();
