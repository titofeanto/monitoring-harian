# SOP harian Supervisor DT dan salesman: penilaian 6P, tugas, dan laporan sore

Tanggal: 2026-12-06. Status: disetujui pemilik, dua tahap. Tahap 1 (laporan) dan tahap 2 (6P, tugas, foto, rekap) dibangun dan diuji, belum deploy. Deploy bersamaan setelah pemilik setuju.

## Maksud

Supervisor DT (Swikie dan Aditama, akun `peran` spv) belum punya rutinitas harian yang terukur, dan pemilik belum menerima laporan yang seragam. Pemilik ingin tiap Supervisor menilai pajangan Unilever di toko supermarket dengan 6P per kategori, memberi tugas perombakan ke tim SBA, dan mengirim laporan tiap sore yang bisa langsung dibagikan ke WA.

## Keputusan pemilik

- Supervisor DT melapor ke pemilik (Deputy AM). Bukan laporan pemilik ke atasan.
- Dibangun di web app Monitoring Harian (bukan Google Form, bukan hanya teks WA).
- Kegiatan harian: coaching salesman dan penilaian 6P per kategori di toko. Satu toko per hari sudah cukup.
- Toko: semua toko channel supermarket (`scopeChannel` = `LMT SPM`) di daftar SBA App milik DT itu. Daftar lokal saat ini: Aditama 9 toko, Swikie 6 toko.
- 16 kategori dari sheet MONITORING file trading term. 15 aktif: Leaf & Instant Tea dikeluarkan karena sudah dijual.
- 6P per kategori:
  - Product: OSA SKU COTC.
  - Pack: OSA NPD dan market making.
  - Price: price tag tersedia di rak.
  - Placement: fair share, SOS ≥ target. SOS = facing Unilever dibagi total facing kategori, dihitung di toko.
  - Preposition: CTA, wobbler, komunikasi di rak.
  - Promo: promo potong harga atau aktivitas sedang berjalan.
- Skor kategori 0 sampai 6, semua P berbobot sama.
- Target SOS sama untuk semua toko (kolom "Target" sheet MONITORING).
- Tugas perombakan untuk SBA lewat link tanpa login. SBA mengunggah foto before dan after. Batas 1×24 jam.
- Supervisor memberi tugas ke salesman atau ke SBA (pilih penerima per tugas).
- Pengingat: tugas lewat 24 jam tanpa foto after tampil di atas halaman Supervisor, dengan tombol "Salin pengingat ke WA". App tidak mengirim WA sendiri.
- Laporan sore dibuat sebagai gambar untuk dibagikan ke WA, dan memuat penjualan, distribusi Banded dan Weekly FOP terhadap target, serta SKU Fokus yang berhasil terdistribusi.
- Laporan Supervisor merekap seluruh salesman DT-nya, ditambah hasil penilaian 6P dan status tugas.
- Salesman juga punya laporan sore sendiri (gambar), untuk dikirim ke Supervisor dan agar salesman sadar apa yang sudah dikerjakan.
- Data penjualan hari itu sudah masuk app saat sore.
- Wajib Senin sampai Sabtu. Minggu dan hari libur tidak wajib.
- Pilihan kendala: stok DT kosong, perlu nego dengan PIC toko, pajangan disewa kompetitor, dan catatan bebas.

## Sasaran

1. Halaman **Penilaian 6P** (Alat > Penilaian 6P, akun spv dan pusat): pilih toko, isi 15 kategori. Tiap kategori: 5 centang Ya/Tidak, jumlah facing Unilever dan total facing (app menghitung SOS dan lolos/tidak), kendala, catatan. Skor 0 sampai 6 tampil langsung.
2. Kategori dengan skor di bawah 6 bisa dijadikan **tugas** dengan satu ketukan. Supervisor memilih penerima: salesman (dari daftar DSR DT itu) atau SBA. App membuat link unik dan teks WA siap salin.
3. Halaman **tugas** (dari link, tanpa login): hanya menampilkan toko, kategori, P yang gagal, batas waktu, dan penerima. Penerima mengunggah foto before dan after. Tidak ada data lain yang terbuka.
4. **Laporan sore Supervisor** (gambar PNG):
   - Penjualan DT hari ini dan bulan berjalan terhadap target, lalu per salesman.
   - Banded dan Weekly FOP: toko tercapai dibanding toko monitoring, terhadap target, per salesman.
   - SKU Fokus: jumlah SKU Fokus yang terdistribusi hari ini dan bulan berjalan, per salesman.
   - Penilaian 6P hari itu: toko, skor per kategori, P yang gagal, kendala.
   - Tugas: baru, selesai, terlambat, dengan foto before dan after.
5. **Laporan sore salesman** (gambar PNG, dari tab Laporan di Monitoring Harian setelah memilih nama):
   - Penjualan hari ini dan bulan berjalan terhadap target.
   - Toko yang belanja hari ini.
   - Banded dan Weekly FOP miliknya terhadap target.
   - SKU Fokus yang berhasil terdistribusi hari ini (SKU dan toko).
   - Tugas dari Supervisor dan statusnya.
6. Tombol Bagikan memakai Web Share di HP (langsung ke WA), cadangannya unduh gambar.
7. **Rekap pemilik** (akun pusat): per Supervisor per hari, apakah sudah kirim laporan dan jam kirimnya, tugas terlambat, kendala terbuka, dan tren skor per toko.
8. **SOP** tertulis singkat untuk Supervisor dan salesman di halaman yang sama (urutan kerja pagi, di toko, sore), sehingga Supervisor baru bisa langsung mengikuti.

## Bukan sasaran

- Tidak mengubah angka AVA atau Perfect Store resmi. Skor 6P adalah penilaian Supervisor.
- Tidak mengirim WA, email, atau notifikasi otomatis.
- Tidak menilai toko di luar channel supermarket.
- Tidak memakai AI untuk menilai foto.

## Anti-sasaran

- Link tugas bisa dipakai untuk melihat data lain atau mengunggah ke tugas lain.
- Form terlalu panjang sehingga Supervisor berhenti mengisi. 15 kategori × 6P harus bisa diisi di HP tanpa mengetik banyak.
- Data nyata (nama toko, foto, skor) masuk repo publik. Fixture uji sintetis.

## Pendekatan

1. **Form di web app sendiri (dipilih pemilik).** Satu tempat dengan Foto Toko dan login spv yang sudah ada, bisa direkap, bisa dirender jadi gambar.
2. Google Form + Sheet. Cepat, tetapi tidak ada tugas SBA, tidak ada gambar laporan, tidak terhubung ke daftar toko.
3. Teks WA dari app saja. Tidak tersimpan, tidak bisa direkap.

## Bentuk

- **Server:** server Foto Toko (`foto-server`, Apps Script terpisah, Drive) diperluas. Alasan: izin Drive dan pembacaan daftar toko SBA sudah ada di sana. Server data utama tidak disentuh.
- **Tab Sheet PUSAT:**
  - `PENILAIAN_6P`: tanggal, dt_kode, toko_id, kategori, product, pack, price, facing_ul, facing_total, sos, placement, preposition, promo, skor, kendala, catatan, file_id_foto, dinilai_oleh, pada.
  - `TUGAS_6P`: token, dt_kode, penerima_jenis (salesman, sba), penerima_nama, toko_id, kategori, p_gagal, dibuat_pada, batas, before_file_id, after_file_id, status (baru, before, selesai, terlambat), selesai_pada.
  - `LAPORAN_6P`: tanggal, dt_kode, dikirim_pada, ringkasan.
  - `KONFIG_6P`: kategori aktif dan target SOS (diisi dari sheet MONITORING), tanggal libur.
- **Token tugas:** acak 128 bit, hanya membuka satu tugas, berlaku sampai foto after masuk ditambah 7 hari.
- **Foto:** dikecilkan di HP seperti Foto Toko (sisi terpanjang 1280 px, JPEG di bawah 600 KB). Folder Drive `Foto Toko Jendela Jasper/6P`.
- **Data penjualan, Banded, FOP, SKU Fokus:** dari data yang sudah dimuat Monitoring Harian (`DMS_EXTRACT`, `TARGET`, `SKU_FOKUS`, `?view=rank`). Server data utama hanya dibaca, aturan hitung sama dengan halaman yang sudah ada.
- **Halaman:** `penilaian.html` (Supervisor dan pusat), `tugas.html` (salesman dan SBA), tab Laporan di Monitoring Harian (salesman dan Supervisor), dengan modul `assets/p6.js` dan perhitungan murni `assets/p6-calc.js` (skor, SOS, status tugas, terlambat, wajib lapor) yang diuji.
- **Tampilan:** brand grafit dan aturan unslop (grid 4px, satu aksen, warna hanya untuk yang perlu perhatian, berat 400 sampai 600, tanpa pill).

## Diserahkan ke pembuat (keputusan saya, bisa dikoreksi pemilik)

- Jam pengingat laporan: 17.00 WIT. Setelah itu rekap menandai "belum kirim".
- Foto rak wajib untuk setiap penilaian kategori (keputusan pemilik 2026-12-06). Foto before dan after perombakan dari penerima tugas.
- Libur nasional diisi pusat di `KONFIG_6P`. Minggu otomatis tidak wajib.
- Foto 6P disimpan 90 hari, lalu masuk tempat sampah Drive, agar Drive tidak penuh.
- Satu Supervisor boleh menilai lebih dari satu toko per hari. Laporan sore memuat semuanya.
- Penilaian yang sudah dikirim bisa diubah di hari yang sama saja.
- "Hari ini" = tanggal data terbaru di Extract DMS. Bila tanggal data bukan hari ini, gambar laporan menulis tanggal datanya.
- Laporan salesman tidak punya isian manual dan tidak disimpan di server: gambar dibuat dari data saat itu. Yang disimpan hanya laporan Supervisor (untuk rekap).
- Tugas ke salesman juga tampil di laporan salesman itu.

## Batasan

- Salesman memakai kode DT bersama, jadi laporan salesman dipilih dari nama, bukan login pribadi.
- Kode spv dipakai satu DT. Nama penilai hanya isian, identitas tidak terbukti.
- Link SBA tanpa login: siapa pun yang memegang link bisa mengunggah ke tugas itu.
- Daftar toko SBA diambil dari `stores.json` publik Perfect-Stores. Toko supermarket baru harus masuk daftar itu dulu.

## Perubahan saat dibangun

- Menu "Laporan Sore" bernama **Laporan**. Isi laporan bisa dipilih per bagian (centang), pilihan disimpan di HP.
- Kartu "Akun dan data" (Simpan hasil ke Sheet, pasang aplikasi) hanya tampil di Ringkasan.
- Laporan salesman memuat bagian "Tugas dari Supervisor" (nama penerima cocok dengan nama salesman, tanpa beda huruf besar/kecil).
- Foto 6P lebih dari 90 hari dibuang otomatis sekali sehari saat halaman Penilaian 6P dibuka. Tidak memakai pemicu waktu, jadi tidak perlu izin Google baru.
- Semua tab baru dan tab FOTO_TOKO memakai format teks: id toko SBA 18 digit tidak boleh diubah Sheets menjadi angka.
- Nama penerima tugas diketik (dengan saran dari nama sebelumnya); daftar DSR tidak tersedia di server foto.

## Deploy (tahap 1 dan 2 bersamaan, menunggu izin pemilik)

1. Server foto (`foto-server`, clasp dir deploy): tambahkan ke `Konfig.gs` deploy-only `KATEGORI_6P_BAWAAN` = 16 baris `[kategori, label, aktif, target_sos]` dari kolom "Target" sheet MONITORING file trading term (Leaf & Instant Tea aktif = false). Jangan masukkan ke repo.
2. Push `Code.gs` dan `P6.gs`, deploy versi baru pada deployment yang sama.
3. Jalankan `pasang6p()` sekali dari editor: membuat tab 6P dan menjadikan tab FOTO_TOKO teks. Log menulis jumlah kategori aktif dan kategori tanpa target (harus 0).
4. Push Pages (tahap 1 dan 2: `index.html`, `penilaian.html`, `tugas.html`, `assets/*`).
5. Cek live: Penilaian 6P terbuka dengan akun spv, link tugas terbuka tanpa login, tab Laporan memuat bagian 6P.
