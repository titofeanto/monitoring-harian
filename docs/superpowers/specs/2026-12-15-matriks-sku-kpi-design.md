# Matriks SKU KPI: desain

Status: disetujui pemilik lewat jawaban 2026-12-15 (satu flag saja per tabel).

## Tujuan
Tab "Matriks SKU KPI" di Monitoring Harian untuk melihat, per flag SKU KPI, toko mana sudah dan belum membeli SKU mana, dalam satu tabel: baris = toko, kolom = SKU. Berbeda dari Distribusi SKU (berbasis brief): sumbernya daftar SKU_KPI tiap toko dan extract bulan data, sama dengan Kunjungan Toko.

## Perilaku
- **Satu flag per tabel:** FOKUS, NPD, THEMATIC, COTC, MM, BANDED (hanya yang punya daftar di DT itu). Tidak bisa campur flag.
- **Isi sel** (pilihan): Centang (default), Qty (pcs), Persen target (Fokus: qty per SOQ, NPD dan Thematic: qty per MoQ, flag lain: tanda centang).
- **Tanda:** tercapai (SOQ atau MoQ, atau sudah beli bila flag tanpa target) = centang tebal; masuk tapi di bawah target = tanda sedang; belum beli = kosong; SKU bukan daftar toko itu (daftar tergantung channel toko) = titik abu.
- **Ringkasan:** kolom kanan per toko (tercapai dari jumlah SKU daftar toko), baris judul per SKU (toko yang sudah beli dari toko yang punya SKU itu).
- **Saringan:** channel, salesman, cari toko, hanya toko yang masih kurang. Urut: paling kurang dulu (bawaan), nama, atau satu kolom SKU yang diketuk (belum beli dulu).
- **Tampilan HP:** kolom nama toko dan baris judul SKU tetap saat digeser, judul SKU vertikal, baris ditampilkan bertahap (60 per kali).
- **Akses:** semua akun yang membuka Monitoring Harian. Salesman hanya melihat tokonya sendiri; pusat memilih DT dulu.

## Data
Tanpa server baru: memakai `d.kunj` tiap DSR dari model (kpi per jenis: daftar sudah dan belum, qty, SOQ, MoQ). Hitungan murni di `assets/matriks-calc.js`, tampilan di `assets/matriks.js`.

## Bukan tujuan
Nilai Rupiah per sel (extract per toko per SKU di model hanya menyimpan qty). Perbandingan antar bulan.
