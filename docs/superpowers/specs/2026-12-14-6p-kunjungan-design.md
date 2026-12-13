# Penilaian 6P oleh akun DT dari Kunjungan Toko: rancangan

Tanggal 2026-12-14. Status: menunggu persetujuan pemilik. Belum ada kode.

## Maksud

Penilaian 6P hari ini hanya bisa diisi akun pusat dan akun `spv`. Akun DT (dipakai DSS dan OM, tidak ada akun OM sendiri) hanya melihat. Pemilik ingin DSS dan OM menilai 6P langsung dari halaman Kunjungan Toko, seperti salesman bekerja di halaman itu, dengan SKU KPI tersilang satu per satu.

## Keputusan pemilik (2026-12-14)

- Cakupan: semua toko di rute Kunjungan Toko, bukan hanya toko supermarket SBA App.
- Daftar SKU memakai SKU JJ (COTC, NPD, Market Maker, Banded). Daftar SBA App seharusnya sama dengan SKU JJ, jadi daftar SBA App tidak dipakai lagi untuk 6P.
- Kode `spv` hanya ada di pusat. Akun DT disetarakan dengan akun pusat untuk menilai, tetapi tampilannya tetap hanya DT itu.
- Banded ikut menilai Pack. Pack = SKU NPD, Market Maker, dan Banded.
- Riwayat penilaian dan tugas lama (toko SBA App) dibuang. Pembuangan dilakukan sekali saat deploy dan dikonfirmasi lagi sebelum jalan, karena tidak bisa dibatalkan.

## Sasaran

1. Akun DT bisa mengisi 6P per toko dan per kategori dari kartu toko di Kunjungan Toko.
2. SKU Product (COTC) dan Pack (NPD, Market Maker) tersilang satu per satu dari SKU KPI JJ toko itu, dan skor P dihitung dari silang.
3. Tugas perombakan, foto rak, laporan Supervisor, dan rekap pemilik tetap berjalan dengan data yang sama.

## Bukan sasaran

- Salesman tidak menilai. Akun salesman tetap hanya melihat.
- Tidak mengubah skor AVA atau Perfect Store resmi.
- Tidak menghapus kode `spv` yang sudah ada.

## Anti-sasaran

- Dua daftar toko atau dua daftar SKU berjalan bersamaan, sehingga skor 6P tidak cocok dengan Kunjungan Toko.
- Akun DT melihat atau menilai toko DT lain.
- Data nyata (toko, foto, skor) masuk repo publik. Fixture sintetis.

## Pendekatan

1. **Satu sumber: toko Outlet Master dan SKU KPI JJ (dipilih).** Penilaian disimpan dengan kode toko Outlet Master. Tidak perlu pemetaan ke toko SBA App. Konsekuensi: form 6P lama di `penilaian.html` perlu ikut memakai sumber ini, atau tetap hidup untuk akun `spv` dan pusat sampai dipindah.
2. Pemetaan kode toko SBA App ke Outlet Master. Dua sumber hidup berdampingan, risiko skor tidak cocok. Tidak dipilih.
3. Membangun ulang 6P hanya di Kunjungan Toko lalu menghapus `penilaian.html`. Lebih bersih, tetapi memutus kebiasaan Supervisor sekarang. Bisa jadi tahap lanjutan.

## Bentuk

- **Izin (server foto).** `bolehNilai_` menerima peran `dt` selain `spv` dan `pusat`. Akun salesman tetap ditolak. Akun DT hanya dapat menulis dan membaca baris DT-nya (`dt_kode` dari akun, bukan dari permintaan). Penilai tercatat `dt:<kode DT>`.
- **Tampilan.** Kartu toko di Kunjungan Toko untuk akun DT memuat bagian "Penilaian 6P", terlipat per kategori. Tiap kategori memuat:
  - Product: SKU COTC kategori itu dari SKU KPI toko, satu centang per SKU (ada di rak). Skor P = SKU ada dibagi SKU di daftar, lolos bila 100 persen.
  - Pack: SKU NPD, Market Maker, dan Banded, dengan cara yang sama.
  - Price, Placement (facing Unilever dan total facing, SOS dihitung app), Preposition, Promo: Ya/Tidak seperti form sekarang.
  - Foto rak wajib per kategori. Tombol "Buat tugas perombakan" untuk kategori di bawah skor 6.
- **Simpanan.** Tab `PENILAIAN_6P` dapat kolom baru `sku_ada` (kode SKU yang tersilang) dan `sku_total`. Kunci baris tetap tanggal, DT, toko, kategori. Sinkron memakai antrean HP seperti centang to-do, jadi jalan saat sinyal lemah. Ubah di hari yang sama saja.
- **Banded.** Banded masuk ke Pack. Satu daftar Pack per kategori berisi SKU NPD, Market Maker, dan Banded dari SKU KPI toko itu.

## Diserahkan ke pembuat

- Cara menempel SKU JJ ke 15 kategori 6P. Master produk JJ punya BU dan parent SKU, belum tentu punya kategori 6P. Pembuat memeriksa Product Hierarchy dan menyiapkan tabel pemetaan kecil bila perlu.
- Batas ukuran satu permintaan sinkron dan batas antrean HP.
- Nada teks tombol dan label, mengikuti DESIGN.md.

## Risiko

- Kategori 6P untuk SKU JJ belum ada di data. Jika Product Hierarchy tidak memuatnya, pemetaan perlu diisi pemilik sekali.
- Riwayat lama dibuang, jadi grafik tren skor dan rekap 7 hari mulai dari nol setelah deploy.
- Akun DT dipakai bersama oleh DSS dan OM, jadi nama penilai tidak terbukti. Penilai hanya tercatat sebagai DT.

## Pertanyaan terbuka untuk pemilik

Tidak ada. Dua pertanyaan sebelumnya sudah dijawab pemilik (Banded ikut Pack, riwayat lama dibuang).
