# Audit UI Jendela Jasper

Chrome lokal dengan data simulasi. 18 halaman, 60 skenario, masing-masing pada 360 dan 1280 piksel. Pemeriksaan tambahan pola visual pada 390 piksel untuk 52 skenario. Hasil terakhir menggabungkan pengujian awal dan pengujian ulang bagian yang berubah.

| Halaman | Skenario | Hasil atau usulan |
|---|---:|---|
| Monitoring Harian | 16 | Pencarian salesman, ringkasan pribadi, coaching di Tim, laporan dan pintasan dirapikan. Usulan lanjutan untuk Matriks SKU di bawah. |
| Great Sales | 6 | Skor, FOP, Banded, toko, assortment dan Perfect Store muat di layar. |
| Ranking | 4 | Daftar, rincian dan pilihan KPI lolos pengukuran. |
| Kategori | 5 | Kategori, outlet, insight, logika dan rincian lolos. |
| Distribusi SKU | 2 | Lebar kolom formulir diperbaiki. Tidak lagi menggeser halaman keluar layar. |
| Cek Stok | 2 | Daftar dan Bedah Stok lolos. |
| Kehadiran | 2 | Daftar dan rincian baris lolos. |
| Foto | 2 | Dialog dan tombol ambil foto lolos. |
| Penilaian | 6 | Area ketuk isian 6P dan SSTD diperbesar. |
| Tugas | 1 | Tombol unggah diperiksa melalui label yang diketuk. |
| PO IDM | 1 | Tinjau penekanan tombol Kirim yang berulang per pesanan. |
| IDM Stok | 1 | Tampilan awal lolos. |
| IDM Barkos | 1 | Tampilan awal lolos. |
| Admin Status | 1 | Tampilan awal lolos. |
| TT | 5 | Usulan untuk formulir pembayaran di bawah. |
| TT Toko | 1 | Tampilan awal lolos. |
| PO Toko | 2 | Halaman pembeli dan tab PO lolos. |
| PO TM | 2 | Keterangan PPN diperbesar. Tinjau urutan aksi per tahap. |

## Prioritas lanjutan

1. Matriks SKU. Di HP, tabel pertama berada di bawah satu layar penuh pengaturan. Biarkan pencarian dan pilihan flag di atas, lipat filter lainnya dengan jumlah filter aktif.
2. TT. Saat formulir pembayaran terbuka, jadikan Simpan satu-satunya tombol utama. Sembunyikan Tambah pembayaran sampai formulir ditutup.
3. PO TM dan PO IDM. Tonjolkan satu tindakan sesuai tahap pesanan. Pemeriksa mendeteksi beberapa tombol utama, termasuk tombol di bagian yang dapat dilipat. Verifikasi per tahap sebelum mengubah aksi kirim dan konfirmasi.

## Batas pemeriksaan

Lolos berarti tidak ada temuan dari pengukur tata letak pada keadaan yang diuji. Pemeriksaan mencakup lebar, teks terpotong, kontras yang dapat diukur, ukuran teks dan area ketuk. Input unggah tersembunyi diukur lewat label yang terlihat. Pengujian ini tidak mencakup semua kombinasi data, browser dan perangkat fisik. Tool upload Apps Script diuji terpisah dengan layanan simulasi.
