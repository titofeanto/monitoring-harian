# To-do kunjungan toko untuk DSR: rancangan

Tanggal 2026-12-12. Status: menunggu persetujuan pemilik. Belum ada kode.

## Maksud
DSR bertanggung jawab atas rute wajib harian dan memaksimalkan waktu di toko: rapikan pajangan, cek stok, pastikan harga benar, komunikasikan promo, negosiasi dengan PIC, dan pastikan SKU fokus terpajang. Sekarang JJ hanya menampilkan angka insentif dan daftar toko. DSR tidak punya daftar kerja per toko, dan tidak tahu apakah pekerjaannya terbaca di sistem.

Rancangan ini menambah to-do list per toko pada Rute hari ini. DSR mencentang. Hasil resmi tetap dari data sistem (extract DMS). Centang DSR menjadi rekap sementara yang dibandingkan dengan hasil actual, supaya DSR tahu bila ada yang dicentang tetapi tidak terbaca di sistem.

## Tujuan
- Tiap toko di Rute hari ini punya to-do yang bisa dicentang di HP.
- Rekap sementara: berapa tugas dan SKU yang dicentang hari ini dan bulan ini.
- Perbandingan centang SKU dengan extract: terbaca, menunggu, tidak terbaca.
- Jalan saat sinyal lemah.

## Bukan tujuan
- Tidak ada input penjualan, qty, atau nilai. Angka resmi hanya dari sistem.
- Centang tidak masuk ke insentif, skor, atau ranking.
- Tugas tetap tidak dibandingkan dengan sistem (tidak tercatat di DMS).
- Tampilan supervisor ditunda. Data tetap tersimpan di server supaya bisa dipakai nanti.
- Bukan check-in GPS dan bukan bukti foto (Foto Toko tetap terpisah).

## Anti-tujuan
Gagal walau teknis jalan bila: DSR melihat peringatan "tidak terbaca" palsu karena extract belum masuk, atau centang dipakai sebagai bukti capaian di depan supervisor.

## Keputusan pemilik
- Isi to-do: lima tugas tetap + SKU KPI per toko dari sistem (dipilih pemilik).
- Penyimpanan: HP dulu lalu kirim ke server (dipilih pemilik). Perlu ubah dan deploy server utama setelah persetujuan.

## Pendekatan yang dipertimbangkan
A (dipilih): simpan di HP, kirim ke server. Jalan offline, data tahan ganti HP. B: hanya HP, supervisor tidak bisa melihat. C: langsung server, gagal saat sinyal putus.

## Rancangan
**Item.** Lima tugas tetap dengan kunci `pajangan`, `stok`, `harga`, `promo`, `pic`. Ditambah satu item per SKU KPI toko itu yang belum masuk bulan ini (daftar `kpi[jenis].kurang` yang sudah dihitung di `assets/kunjungan-calc.js`). SKU yang sudah masuk tidak ditampilkan karena tidak bisa dibandingkan.

**Tampilan.** Di halaman Kunjungan Toko, kartu toko pada filter Rute hari ini punya bagian "To-do" yang bisa dibuka, dengan kemajuan "3/5 tugas, 1/4 SKU". Di atas daftar ada kartu "Hasil Anda dan sistem": jumlah SKU dicentang, terbaca, menunggu, tidak terbaca. Daftar "tidak terbaca" menyebut toko dan SKU, disertai petunjuk cek kode outlet dan faktur.

**Perbandingan (SKU).** Dihitung di aplikasi, bukan di server. Centang SKU pada tanggal T berstatus:
- terbaca: SKU itu tidak lagi di daftar "belum masuk" pada extract terbaru yang tanggalnya lebih dari T;
- menunggu: tanggal extract terbaru belum lebih dari T;
- tidak terbaca: extract terbaru sudah lebih dari T tetapi SKU masih di daftar "belum masuk".
Tanggal extract = `model.kunjTanggal`. Tidak ada peringatan sebelum extract melewati T.

**Data.** Tab baru di server utama, `TODO_KUNJUNGAN`: tanggal (WIT), kode_dsr, kode toko, kunci item, jenis (tugas atau sku), status (1 atau 0), waktu centang. Kunci baris = tanggal|dsr|toko|item. Membatalkan centang menulis status 0. Akun salesman hanya boleh menulis baris dengan kode_dsr miliknya sendiri, dan server membatasi jumlah baris per permintaan.

**Offline.** Centang disimpan di HP (antrean per perangkat) dan dikirim saat ada sinyal. Antrean tidak membuat centang ganda karena kunci baris bersifat idempoten. Status kirim terlihat di tampilan ("tersimpan di HP", "terkirim").

**Pengujian.** Unit test untuk logika perbandingan dan kunci idempoten, tes layar dengan fixture dummy salesman, dan tes server untuk batas akun salesman dan header tab.

## Diserahkan ke pembangun
- Bahasa teks tombol dan label.
- Batas jumlah baris per permintaan dan batas ukuran antrean di HP.
- Perilaku bila toko dipindah salesman lain setelah dicentang (saya sarankan tetap terhitung pada tanggal itu).

## Panggilan saya (periksa)
- Hanya SKU yang belum masuk yang ditampilkan.
- Centang tidak mempengaruhi skor apa pun.
- Supervisor belum melihat rekap.
- Perbandingan memakai status bulanan "belum masuk", bukan tanggal per transaksi, karena data per tanggal per SKU per toko tidak dipastikan tersedia.

## Perubahan 2026-12-12 (permintaan pemilik setelah rancangan disetujui)
- Tugas "Negosiasi dengan PIC" dihapus (sisa empat tugas tetap). Server menolak `pic` dan menyaringnya dari baris lama.
- "Rapikan pajangan" wajib foto sebelum dan sesudah (dipilih pemilik). Jalur baru di server foto: `unggahPajangan` dan `muatPajangan`, tab `PAJANGAN_FOTO`, hanya akun salesman, kunci tanggal|DSR|toko|tipe, toko = kode Outlet Master. Foto dikecilkan di HP, antre maksimal 4, terkirim saat ada sinyal. Pembersihan foto lama belum dibuat.
- Tombol 56 px. Satu ketukan = centang, ketuk lagi = batal (tombol konfirmasi dibuang 2026-12-13: tidak berguna). Pajangan terkunci sampai foto sebelum dan sesudah lengkap.
- SKU terlipat per flagging (SKU Fokus, COTC, NPD, Market Maker, Banded), dengan pencarian nama dan filter kategori BU. SKU yang sudah dibeli bulan ini disembunyikan; kotak "Tampilkan SKU yang sudah dibeli" memunculkannya, dan SKU yang sudah dicentang tetap tampil.
