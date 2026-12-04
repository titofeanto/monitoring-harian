# Intransit per shipment untuk Stock SKU Aktif, Barkos dan PO

Tanggal: 2026-12-04. Status: rancangan, menunggu persetujuan pemilik.

## Maksud

Stok DT saja membuat SKU yang barangnya sudah di jalan terlihat kritis atau barkos tanpa harapan. File intransit Unilever ("Detention Dry", per hari) memuat barang per shipment. Pemilik ingin intransit dihitung di Stock SKU Aktif dan di Barkos/PO, dengan slicer nomor shipment. Data stok dan intransit telat 1 sampai 2 hari, jadi shipment yang sudah masuk stok tetapi masih tercatat intransit harus bisa di-uncheck manual oleh salesman.

## Keputusan pemilik

- Intransit dihitung di Stock SKU Aktif dan di Barkos/PO (keduanya).
- Dropdown nomor shipment seperti slicer lain.
- Uncheck manual per shipment, **disimpan di server dan berlaku untuk semua** (opsi 1). Opsi 2 (per HP) ditolak karena angka bisa beda antar salesman.

## Sasaran

- Unggah file xlsx Detention Dry dari halaman Stock SKU Aktif atau Barkos (kode DT, spv, pusat; sama dengan unggahan Barkos).
- File dibaca di browser. Hanya baris DT yang sedang dibuka dikirim ke server: `Ship-to party` = `dt_kode` (Aditama 15168386, Swikie 18078740).
- Per shipment: nomor, status, tanggal berangkat (Act. Gds Mvmnt Date), ETA dan rencana bongkar (sheet `DET & IT`, kolom ETA dan Feedback CFS), jumlah karton.
- Per baris: shipment, Material (kode SKU), deskripsi, Total.
- Centang per shipment: tercentang = dihitung; uncheck = sudah masuk stok, tidak dihitung. Bawaan tercentang.
- Stock SKU Aktif: kolom Intransit (ctn). WC dan status = (stok DT + intransit dihitung) / jual per minggu. WC stok saja tetap tampil kecil.
- Barkos/PO: tindakan baru **Tunggu intransit** untuk SKU yang stoknya kosong (`stok_kosong` atau `po_kosong`) tetapi intransit dihitung > 0. Menampilkan shipment dan ETA.
- Saat unggah, halaman menampilkan berapa Material cocok ke SKU DT (stok atau pricelist), agar kecocokan kode dan satuan bisa dicek.

## Bukan sasaran

- Intransit tidak dipakai untuk "Segera penuhi" atau pembagian stok ke PO (barang belum di gudang).
- Sheet `SKU Today Dispatch` dan distributor lain diabaikan.
- Tidak ada pembacaan email otomatis.

## Anti-sasaran

- Data nyata (shipment, SKU, qty) masuk repo publik. Fixture uji sintetis.
- Shipment yang di-uncheck tetap dihitung, atau centang lama menempel ke shipment baru bernomor lain.

## Pendekatan

1. **Centang di server, satu untuk semua (dipilih).** Tab baru, satu aksi simpan. Centang shipment yang tidak ada lagi di unggahan berikutnya dihapus.
2. Centang di HP masing-masing. Lebih sederhana, tetapi angka WC dan Barkos beda antar salesman dan Pusat tidak melihatnya. Ditolak pemilik.

Pembacaan file di browser (seperti Barkos) dipilih karena file berisi sekitar 25 ribu baris semua distributor. Server hanya menerima baris DT.

## Bentuk

- Tab `INTRANSIT` (Sheet PUSAT): dt_kode, shipment, status, tgl_kirim, eta, rencana, material, deskripsi, qty_ctn, diunggah_pada, diunggah_oleh. Unggahan mengganti baris DT itu saja.
- Tab `INTRANSIT_MASUK`: dt_kode, shipment, oleh, pada. Satu baris = shipment yang di-uncheck. Unggahan menghapus baris yang shipment-nya tidak ada di file baru.
- Aksi POST `simpanIntransit` (baris maks 5000) dan `tandaiIntransit` {shipment, masuk: true/false}. Hanya shipment yang ada di `INTRANSIT` DT itu.
- `view=poidm` menambah `intransit: { pada, shipments: [[no, status, tgl_kirim, eta, rencana, ctn, masuk]], rows: [[no, material, qty_ctn]] }`.
- Hitungan di `po-calc.js` (diuji): peta SKU -> karton intransit dihitung; `stokAktif` dan `barkosMatch` memakainya. Karton ke pcs memakai isi dari stok atau pricelist.
- Slicer Shipment di halaman Stock SKU Aktif dan Barkos: daftar shipment urut tanggal berangkat, centang per baris. Ringkasan di tombol: "Intransit: N dari M shipment dihitung".

## Diserahkan ke pembuat

- Satuan Total dianggap karton (jumlah per kontainer sekitar 1.000 sampai 2.500). Dibuktikan lewat cek kecocokan saat unggah pertama.
- Kode Material dianggap sama dengan kode SKU DT di `STOK_GUDANG`/`HARGA_PL`. Material yang tidak cocok ditampilkan jumlahnya, tidak dihitung.
- Tata letak mengikuti brand grafit dan dicek dengan unslop.
