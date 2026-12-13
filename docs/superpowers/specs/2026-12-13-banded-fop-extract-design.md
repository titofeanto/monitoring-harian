# Banded dan Weekly FOP dari extract harian (tanpa data HO bulanan)

Tanggal: 2026-12-13. Pemilik: Deputy Account Manager Timika dan Sorong. Status: disetujui pemilik, dikerjakan (13 Des 2026).

## Maksud

Banded dan Weekly FOP di Jasper Saya, Laporan, dan Ranking sekarang bergantung pada dua tab dari HO yang hanya diperbarui sebulan sekali: `GS_TOKO` (daftar toko monitoring per DT) dan `GS_BANDED_SKU` (SKU Banded per channel). Di Sheet pusat kedua tab itu tidak ada, jadi Banded dan FOP selalu "belum ada". Pemilik butuh angka yang naik setiap hari mengikuti upload extract DMS, tanpa menunggu file HO.

Kebutuhan pemilik (disepakati 13 Des 2026):
1. Daftar SKU Banded per channel dari file yang pemilik upload sendiri (tool upload, kotak "Daftar SKU KPI", jenis Banded).
2. Daftar itu disilangkan dengan Outlet Master supaya tiap outlet punya target sendiri.
3. Pencapaian dicocokkan dengan DMS extract harian, dan dengan trend penjualan per outlet per bulan (`TREND_OUTLET`) untuk bulan-bulan sebelumnya dalam kuartal yang sama.
4. Salesman memaksimalkan semua outlet ("prepare for the worst"), walau HO hanya meminta toko pilihan. Supervisor dan Pusat bisa memilih "Toko pilihan HO" atau "Semua outlet".
5. Angka JJ boleh sedikit berbeda dari scorecard HO. Bila toko pilihan dipakai dan aktif, angkanya harus mirip scorecard HO.
6. Data HO lama (`GS_TOKO`, `GS_BANDED_SKU`, `GS_BULANAN`) tidak dipakai lagi. Pemilik lebih percaya monitoring mandiri: data HO (`GS_SCORECARD`) hanya pembanding, fungsinya mencari selisih antara HO dan hitungan JJ supaya bisa jadi feedback ke HO (`?view=banding`, panel "Banding dengan data HO" di Ranking untuk Pusat dan DT; selisih dalam poin persen, tanda perlu dicek bila >= 5 poin, tombol salin teks untuk HO).

## Tujuan, bukan tujuan, anti-tujuan

Tujuan: Banded dan Weekly FOP per salesman dan per BU naik tiap hari dari extract; satu angka yang sama di Ranking, Jasper Saya, dan Laporan; filter toko pilihan atau semua outlet untuk Supervisor dan Pusat.

Bukan tujuan: mengubah rumus Weekly FOP atau ambang Banded; menyentuh Assortment, Perfect Store, atau R2G; menghapus tab HO lama di Sheet.

Anti-tujuan (dianggap gagal walau secara teknis jalan): angka naik dan turun tidak masuk akal tiap hari; salesman melihat angka lebih rendah daripada yang HO anggap tanpa penjelasan; Ranking antar-DT menjadi lambat atau gagal.

## Keadaan sekarang (hasil telaah kode dan Sheet, 13 Des 2026)

- Mesin hitung ada di server: `computeSalesRank_` (`google-apps-script/Code.gs`). Ia sudah membaca `DMS_EXTRACT` per DT, jadi hitungannya sudah harian. Dua input dari HO: `stores` (baris `GS_TOKO` per DT: outlet_kode, remark, status) dan `bandedSku` (`GS_BANDED_SKU`: channel SPM atau MINIS, sku_kode).
- Weekly FOP: toko tercapai bila jumlah minggu ISO (dalam bulan data) dengan qty bersih positif >= `fop_weekly` (3). Per BU dan gabungan.
- Banded: untuk tiap toko, SKU Banded yang channel-nya sama dengan toko dihitung terbeli bila qty bersih bulan data > 0 atau pernah dibeli di bulan lain dalam kuartal yang sama (EVB kuartal, dari `GS_BULANAN`). Toko tercapai bila terbeli/total >= `banded_spm` (0,8) atau `banded_minis` (0,7) dari `GS_CONFIG`.
- Hasil dipakai: halaman Ranking (`?view=rank`, `bu[...]` dan `total.rows[].kpi`), Jasper Saya (`rankOf` di `assets/jasper.js`), Laporan (`kpiOf` di `assets/lap.js`). Respons di-cache (`respondrank_v3`, per DT `rank_v2_...`).
- Halaman Kunjungan Toko (client) sudah membentuk daftar SKU Banded per toko dari tab `SKU_KPI` per Outlet Type dan sub-type (`daftarUntuk` di `assets/kunjungan-calc.js`), dengan basepack (LEVEL-9) sebagai kunci. Aturan: baris sub-type mengalahkan baris type.
- **Temuan penting:** tab `SKU_KPI` tidak ada di Sheet DT Timika maupun Sorong (diperiksa lewat Drive). Yang ada hanya `SKU_FOKUS` (385 baris: channel, LEVEL-9, kategori, nama). Artinya daftar SKU Banded (dan COTC) belum pernah masuk ke sistem. Perbaikan ini tidak bisa jalan sebelum pemilik mengupload file SKU KPI berisi jenis Banded.
- Outlet Master punya kolom `Outlet Type Desc`, `Outlet sub-Type Description`, `Banner Desc`, `Active`, `Emp Code`, `Salesman`. Contoh `Banner Desc` = OTHERS. Di GS_OUTLET dari HO, kolom `remark` juga bernilai OTHERS untuk toko bukan pilihan. Kemungkinan `Banner Desc` sudah memuat remark HO (LOCAL SPM, TOP 1000 LOCAL MINIS, LOCAL MINIS, OTHERS). Belum terkonfirmasi.

## Pendekatan yang dipertimbangkan

A. Server menyusun input sendiri dan memakai mesin lama (dipilih pemilik). `stores` dibentuk dari `OUTLET_MASTER` tiap DT, `bandedSku` dari `SKU_KPI` jenis BANDED, riwayat kuartal dari `TREND_OUTLET`. Satu angka di semua halaman, bisa Ranking antar-DT. Biaya: kerja server lebih banyak dan hitungan ganda untuk dua filter.

B. Hitung di aplikasi per salesman dari data Kunjungan. Cepat, tetapi tidak bisa Ranking antar-DT dan membuat dua definisi Banded. Ditolak.

Kerja sementara yang sudah live: Laporan menghitung "hitungan JJ" dari Kunjungan Toko bila data resmi kosong. Setelah A jadi, cadangan ini dihapus supaya hanya ada satu definisi.

## Rancangan (pendekatan A)

1. **Daftar toko.** Per DT, dari `OUTLET_MASTER`: toko aktif (`Active` = Active), kode toko tanpa awalan kode DT (aturan yang sudah ada di `computeSalesRank_`). Grup toko `SPM` atau `MINIS` dari `Outlet Type Desc` dan sub-type lewat `asrtChannelOf_`; toko grup lain (LAIN) tidak dihitung. Penanda toko pilihan: nilai kolom remark di Outlet Master yang cocok dengan `remark_spm` atau `remark_minis` di `GS_CONFIG` (LOCAL SPM; TOP 1000 LOCAL MINIS, LOCAL MINIS). Kolom yang dipakai: `Remark` bila ada, bila tidak `Banner Desc` (**perlu konfirmasi pemilik**). Toko tanpa nilai cocok = bukan toko pilihan.
2. **Daftar SKU Banded.** Dari `SKU_KPI` baris jenis BANDED, per grup SPM atau MINIS (channel baris dinormalkan dengan `asrtChannelOf_`; baris sub-type mengalahkan baris type seperti di Kunjungan). Kunci adalah basepack (LEVEL-9), bukan kode SKU. BU sebuah basepack diambil dari `MASTER_PRODUK`.
3. **Pencapaian Banded.** Basepack dianggap terbeli di toko bila ada baris extract bulan data dengan basepack itu dan qty bersih > 0, atau basepack itu ada di `TREND_OUTLET` bulan-bulan sebelumnya dalam kuartal yang sama (kode SKU di trend dipetakan ke basepack). Toko tercapai bila terbeli/total >= ambang grup. Ini menggantikan EVB dari `GS_BULANAN`.
4. **Weekly FOP.** Rumus tidak berubah; hanya daftar toko berasal dari langkah 1.
5. **Dua varian.** Server menghitung `pilihan` (hanya toko dengan remark cocok) dan `semua` (semua toko aktif SPM dan MINIS). `?view=rank&toko=pilihan|semua`; cache dipisah per varian. Salesman (peran sales) selalu `semua`, parameter diabaikan. Supervisor, DT, Pusat: bawaan `pilihan`, ada tombol pilih di halaman Ranking, Jasper Saya, dan Laporan.
6. **Tampilan.** Label menyebut varian: "Banded (toko pilihan HO)" atau "Banded (semua outlet)". Alasan kosong yang jelas bila `SKU_KPI` belum berisi Banded ("daftar SKU Banded belum diupload") atau tidak ada toko. Cadangan "hitungan JJ" di Laporan dihapus.
7. **Peralihan.** `GS_TOKO`, `GS_BANDED_SKU`, `GS_BULANAN` tidak dibaca lagi. Tab dibiarkan di Sheet. Versi cache dinaikkan supaya hasil lama tidak terpakai.

## Keputusan pembuat rancangan (setelah pemeriksaan pembaca independen)

Ini pilihan saya, bukan kesepakatan dengan pemilik. Pemilik boleh mengubahnya.

- **Format SKU_KPI.** `jenis | channel | LEVEL-9 | nama | berlaku_sd` (tool upload, `adaptSkuKpi_`). Tidak ada kolom sub-type: kolom `channel` berisi nama Outlet Type atau nama sub-type, dan dicocokkan dulu ke sub-type toko lalu ke type toko (aturan `daftarUntuk`). Pemecahan yang sama dipakai di server.
- **Trend dan kuartal.** `TREND_OUTLET` hanya berisi bulan yang sudah tutup. Server memakai bulan-bulan trend yang lebih awal daripada bulan data dan berada di kuartal yang sama; bulan data diambil dari extract saja, jadi tidak ada hitungan ganda. Bila bulan awal kuartal tidak ada di trend suatu DT, Banded dihitung dari yang ada dan Ranking memberi catatan "riwayat kuartal tidak lengkap".
- **Pembacaan data.** Ranking membaca `OUTLET_MASTER`, `SKU_KPI`, dan `TREND_OUTLET` utuh per DT (bukan versi yang dipangkas untuk salesman). Kedua varian dihitung dalam satu putaran dan dua-duanya di-cache.
- **Atribusi dan penyebut.** Tidak berubah: toko diatribusikan ke salesman dengan qty bersih terbanyak di extract; toko aktif tanpa transaksi bulan ini tidak masuk penyebut salesman mana pun dan dihitung di "belum transaksi". Batas `rank_min_toko` tetap.
- **Toko pilihan kosong.** Bila varian `pilihan` tidak punya satu pun toko bertanda, tampil pesan kosong yang menjelaskan ("belum ada toko ditandai remark di Outlet Master"), tidak otomatis pindah ke `semua`.
- **Cadangan "hitungan JJ" di Laporan** dibuang bersama perbaikan ini. Ia juga bergantung pada daftar Banded di SKU_KPI, jadi tidak berguna sebagai cadangan; pesan kosong yang jelas menggantikannya.
- **Pembanding HO.** Level DT dan KPI (FOP SPM, FOP Minis, Banded SPM, Banded Minis), JJ varian `pilihan` dibanding snapshot terbaru `GS_SCORECARD`. `GS_SCORECARD` tidak punya kolom DT, jadi dianggap milik DT yang dibandingkan. Per toko tidak dibandingkan (skema `GS_OUTLET` HO belum pasti).
- **Salesman.** `view=rank` ditolak untuk akun salesman, jadi Banded dan FOP di Jasper Saya dan Laporan salesman tetap kosong sampai ada jalur data khusus salesman (tindak lanjut).
- **Urutan peluncuran.** Dibangun dan diuji dengan fixture. Perbandingan Oktober dengan `GS_SCORECARD` dilakukan setelah pemilik mengupload SKU KPI (Banded) dan menandai remark; sebelum itu rilis tetap aman karena menampilkan pesan kosong yang jelas.

## Yang diserahkan ke pembuat

Nama fungsi dan pemecahan kode; struktur cache; urutan kolom respons tambahan; pengujian dengan fixture; teks pesan; cara tombol varian disimpan di perangkat.

## Pemeriksaan keberhasilan

- Tes unit untuk: pembentukan toko dari Outlet Master (aktif, grup, remark), normalisasi channel SKU_KPI, Banded dengan trend kuartal, dua varian, peran sales dipaksa `semua`.
- Dengan toko pilihan dan data Timika, Banded dan FOP bulan Oktober dibandingkan dengan `GS_SCORECARD` HO (tanggal 23 Okt); selisih harus kecil dan penyebab selisih dijelaskan.
- Waktu respons `?view=rank` tidak lebih dari dua kali lipat sekarang.

## Risiko

Daftar SKU Banded belum diupload; nama channel di SKU_KPI mungkin tidak cocok dengan Outlet Type di Outlet Master; remark toko pilihan belum ada atau tidak lengkap; trend per outlet bulan lalu belum diupload untuk DT tertentu (kuartal berjalan hanya dari extract).
