# IDM: tiga halaman dan Stock SKU Aktif (Sorong)

Tanggal: 2026-12-01. Status: disetujui pemilik 2026-12-01, dibangun (belum deploy).

## Maksud

Pemilik (Deputy Account Manager Timika dan Sorong) ingin menu IDM dipecah menjadi tiga halaman:

1. PO Monitoring: halaman PO IDM yang sekarang.
2. Stock Monitoring by SKU Active: halaman baru.
3. Barkos Monitoring: tab Barkos yang sekarang, dipindah ke halaman sendiri dan ditambah tren mingguan (lihat bagian Barkos).

Pertanyaan utama di halaman Stock: **SKU aktif IDM jangan sampai stoknya di DT kritis.** Buffer harus dijaga.
Karena itu tiap barcode menampilkan rata-rata jual per minggu dan stok DT cukup untuk berapa minggu.

## Sasaran

- Memuat semua PLU dari sheet SORONG file `ITEM_AKTIF_IDM` (sekitar 477 baris).
  - Semua supplier masuk, termasuk yang kosong.
  - Kolom STATUS: Y = aktif, N = tidak aktif.
- Filter Status Y/N, dengan bawaan Y. Pemilik bisa memilih N atau Semua untuk mengecek semua stok.
- Tiap PLU menampilkan:
  - barcode;
  - SKU DT yang cocok;
  - stok DT dalam karton;
  - rata-rata jual per minggu;
  - stok cukup berapa minggu (weeks cover, WC);
  - status.
- Ambang status, mengikuti target WC Papua di Power BI (dikonfirmasi pemilik 2026-12-01):
  - Kritis: WC < 3 minggu.
  - Waspada: 3 sampai < 5 minggu.
  - Aman: 5 sampai 13 minggu.
  - Kelebihan: > 13 minggu.
  - Stok 0 dengan penjualan ada: "Tidak ada stok", diurutkan bersama Kritis paling atas.
  - Tanpa data jual atau barcode tidak cocok ke SKU: kelompok sendiri, "Cek data", tidak dihitung kritis.
- Urutan: status terburuk dulu, lalu WC terkecil.
- Ringkasan di atas: jumlah PLU per status untuk filter yang aktif.
- Ekspor Excel daftar yang tampil.

## Bukan sasaran

- Rumus qty PO saran atau replenishment. Itu proyek lain di Power BI.
- Cabang Jayapura. Sheet JAYAPURA diabaikan untuk saat ini.
- Data jual khusus IDM. Angka jual adalah total jual DT ke semua toko, karena yang dijaga adalah stok DT.

## Anti-sasaran

- Data nyata (daftar item, stok, jual) masuk ke repo publik. Fixture uji harus sintetis.
- SKU tanpa data dianggap aman. Kelompok "Cek data" harus terlihat jelas.

## Data

Semua data jual dan stok sudah ada di Sheet PUSAT:

| Kebutuhan | Sumber |
|---|---|
| PLU, deskripsi, status, FRAC, supplier, barcode | Tab baru `IDM_ITEM_AKTIF`, dari unggahan xlsx |
| Barcode ke SKU | `HARGA_PL` dan `HARGA_IDM` (sama dengan `skuBc` di PO IDM) |
| Stok DT | `STOK_GUDANG`, laporan terbaru DT |
| Jual per minggu | `JUAL_SKU` 3 bulan terakhir, dikonversi ke pcs per minggu lewat harga `HARGA_PL` (cara `computeStokWc_`) |

Kolom sheet SORONG: PLU, DESKRIPSI, TAG, DEP, STATUS, FRAC, PRINCIPAL, SUPPLIER CABANG SORONG, BARCODE.
Baris kedua file adalah header ganda dan dilewati.

Satu barcode bisa milik beberapa SKU. Stok dan jual semua SKU itu dijumlah per barcode.
WC dihitung dalam pcs: stok pcs dibagi jual pcs per minggu. Tampilan karton memakai isi SKU.

## Pendekatan

Dipertimbangkan:

1. **Tiga file HTML terpisah yang berbagi satu skrip dan satu panggilan data `view=poidm` (dipilih).**
   - Menu kiri mendapat tiga entri IDM.
   - Kode akses sama, jadi tidak perlu login ulang.
   - Tiap halaman punya URL sendiri dan bisa dibuka langsung dari HP.
   - Ongkos: tiap pindah halaman memuat data ulang (sekitar 1 sampai 3 detik).
2. **Satu halaman dengan tombol pilih halaman di atas.** Muat sekali. Tapi bukan halaman sungguhan di menu, dan tab bertumpuk di dalam tab.
3. **Hitung WC di browser dari file xlsx yang diunggah setiap kali.** Tidak perlu tab baru. Tapi DT dan HP tidak bisa melihat tanpa file, dan data jual tetap harus dari server.

Penyimpanan daftar item hanya punya satu cara yang masuk akal:
kode pusat mengunggah xlsx di tab Master, lalu tab `IDM_ITEM_AKTIF` diganti total. Pola ini sama dengan unggahan PLU_MAP.

## Yang sudah diputuskan

- Ambang WC: kritis < 3, waspada 3-5, aman 5-13, kelebihan > 13 (pemilik).
- Status Y aktif, N tidak aktif. Semua supplier termasuk kosong. Filter Y/N (pemilik).
- Cabang Sorong saja (pemilik).
- Jual = total DT, rata-rata 3 bulan terakhir. Perhitungan sama dengan peringatan WC di Cek Stok (keputusan Claude).
- Server mengirim `jualMgg: {sku: pcs per minggu}` dan `itemAktif` lewat `view=poidm`. Pencocokan barcode dan WC dihitung di browser, di `po-calc.js` supaya bisa diuji (keputusan Claude).
- Halaman Barkos: lihat bagian Barkos di bawah.

## Barkos Monitoring

Permintaan pemilik (2026-12-01):

- Catat tren jumlah barkos per minggu. **Target: paling banyak 5 barkos per minggu.**
- Cocokkan barkos dengan PO. Barkos yang ternyata punya PO aktif harus segera di-follow up dan dipenuhi, supaya tidak jadi barkos lagi.
- Barkos yang **berulang lebih dari 2 kali** (3 kali atau lebih) diberi sorotan.

Yang sudah ada:

- Tab `BARKOS` menyimpan baris per nomor minggu. Unggahan minggu yang sama menimpa minggu itu, minggu lain tetap tersimpan. Jadi riwayat untuk tren sudah ada sejak unggahan pertama.
- `barkosMatch` di `po-calc.js` sudah mengelompokkan barkos: punya PO aktif, stok DT ada, stok DT kosong, belum dipetakan, non ULI.
- Server sekarang hanya mengirim minggu terbaru.

Tambahan:

- Server mengirim riwayat ringkas: per minggu yang tersimpan (urut waktu unggah) `{minggu, diunggah_pada, plu: [...]}`, maksimal 12 minggu terakhir.
- **Grafik tren**: batang jumlah barkos ULI per minggu (non ULI tidak dihitung), garis target 5. Minggu di atas target diberi warna peringatan.
- **Jumlah ulang per PLU** = berapa minggu PLU itu muncul dalam riwayat 12 minggu, termasuk minggu ini. Hitungan 3 atau lebih ditandai "Berulang N×" dan naik ke atas daftarnya (keputusan Claude: dihitung total dalam 12 minggu, tidak harus berturut-turut).
- **Kartu "Segera penuhi" di paling atas**: barkos minggu ini yang punya PO aktif. Tiap baris menampilkan PO terkait, sisa hari, dan apakah stok DT cukup. Urutan: yang berulang dulu, lalu sisa hari PO paling sedikit.
- Teks salin untuk follow up (pola sama dengan teks follow up loss SKU di PO Monitoring): daftar barkos ber-PO dan yang berulang.

## Diserahkan ke pembuat

- Nama file dan menu (final): grup menu "IDM" berisi PO Monitoring (`po-idm.html`), Stock SKU Aktif (`idm-stok.html`), Barkos (`idm-barkos.html`). Ketiganya `<body data-hal="po|stok|barkos">` dan berbagi `assets/po-idm.js` serta salinan data `mh_po_cache`.
- Tata letak tabel dan kartu mengikuti brand kit grafit 2026 dan dicek dengan unslop.
- Tampilan HP: daftar kartu. Laptop: tabel.

## Tambahan 2026-12-01 (malam): periode jual, ringkasan per BU, laci gaya aplikasi Claude

Permintaan pemilik:

- Jual per minggu memakai **Januari tahun berjalan sampai bulan tertutup terakhir** (bulan sebelum bulan ini), bukan 3 bulan terakhir atau tahun lalu. Bila data belum sampai closing bulan lalu, halaman menampilkan pengingat (mis. "Data penjualan baru sampai September 2026. Belum closing Oktober – November 2026.").
- **Ringkasan per BU** dengan drill down ke kategori lalu brand (tidak sampai SKU), seperti Dashboard Performa. Slicer BU, Kategori, Brand.
- **Kontribusi omzet** dari toko IDM DT (DC IDM PRISMATAMA) per brand, periode sama, dari data Dashboard Performa (GS_KAT_BULAN/MINGGU lewat respondKategori_). Kontribusi = omzet simpul / total omzet IDM. BU dan kategori menjumlah semua brandnya; baris brand hanya untuk brand yang punya PLU aktif (keputusan Claude).
- Mapping product hierarchy: `GS_KAT_PRODUK` (ekspor ID Product Hierarchy). SKU yang belum ada di sana memakai brand HARGA_PL yang dicocokkan ke daftar brand Dashboard Performa (keputusan Claude). MASTER_PRODUK di Sheet DT hanya punya BU lama dan basepack, jadi tidak dipakai.
- Laci menu HP meniru aplikasi Claude: halaman bergeser ke kanan, mengecil sedikit, sudut membulat dan meredup; menu diam di bawah dengan paralaks; kurva pegas iOS; getar saat geseran melewati setengah dan saat menu dibuka/ditutup (Android: vibrate; iPhone Safari 18+: saklar tersembunyi).

## Tambahan 2026-12-02: Barkos menyambung PO

Tiap barkos masuk satu tindakan: `penuhi` (PO aktif + stok kebagian), `email` (tanpa PO, stok >= 1 karton), `po_kosong` (PO ada, stok habis atau terpakai PO lain), `stok_kosong`, `belum_map`. PO dicocokkan lewat PLU atau barcode yang sama. PO Monitoring menampilkan kartu Segera penuhi, tanda di kartu dan baris PO, chip Barkos, serta tanda di dialog kirim sebagian. Email pengajuan (AAM, atau HO dan MD IDM) hanya disusun: salin, buka di aplikasi email, Excel; tidak dikirim otomatis. SKU yang PO-nya terkirim <= 7 hari tidak dicentang bawaan (keputusan Claude).
