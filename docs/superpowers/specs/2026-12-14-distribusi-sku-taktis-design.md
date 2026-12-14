# Distribusi SKU dan brief taktis: desain

Status: menunggu persetujuan pemilik (2026-12-14).

## Tujuan
Satu halaman untuk akun pusat dan DT yang menjawab, per SKU: sudah terdistribusi di toko mana, belum di toko mana (kurang ECO), berapa stok DT dan intransit-nya. Brief taktis seperti DAM/AAM Challenge (hairmask Sunsilk, distribusi 90%, November sampai Desember 2026) bisa ditambahkan dari halaman itu: daftar kode SKU, tanggal mulai dan berakhir, target persen.

## Bukan tujuan
- Syarat ECO di SPM tidak dihitung otomatis. Pemilik memakai asumsi manual; halaman hanya menyediakan saringan channel (Local SPM, Local Minis, Cosmetic) untuk membaca angka per channel.
- Tidak menghitung pemenang, area, atau hadiah challenge.

## Pendekatan
1. **Halaman baru `distribusi.html` + view `taktis` di server utama + simpan brief di Sheet pusat (dipilih).** Pembacaan memakai data yang sudah ada (DMS_EXTRACT, TREND_OUTLET, OUTLET_MASTER, MASTER_PRODUK, STOK_GUDANG, INTRANSIT). Brief ditulis lewat foto-server (pola yang sama dengan TT, SSTD, PO Toko Modern).
2. Brief disimpan di tiap Sheet DT: ditolak, brief harus sama untuk semua DT dan diubah sekali.
3. Brief sebagai berkas di repo: ditolak, pemilik minta tambah dan ubah dari halaman.

## Perilaku
- **Akses:** akun pusat membuat, mengubah, menghapus brief dan melihat semua DT. Akun DT hanya melihat DT sendiri, tidak bisa menulis. Salesman tidak melihat halaman ini.
- **Brief:** nama, tanggal mulai dan berakhir (tanggal, bulan, tahun), target distribusi persen (bawaan 90), daftar kode SKU, catatan bebas. Mode "SKU Fokus bulan ini" (daftar SKU_FOKUS DT) tetap ada sebagai pilihan tanpa brief.
- **Kode SKU:** ditempel atau diunggah (CSV, TXT). Tiap kode dicocokkan ke MASTER_PRODUK berurutan: SKUCode, parent_sku, barcode, parent_barcode, LEVEL-9. Hasil mapping (kode, nama, barcode) ditampilkan; kode yang tidak cocok diberi peringatan dan tidak dihitung.
- **Toko target:** toko aktif di Outlet Master, dengan saringan channel (Semua, Local SPM, Local Minis, Cosmetic) dan saringan salesman.
- **Sudah beli:** qty bersih lebih dari 0 untuk SKU itu dalam periode. Bulan data terbaru dibaca dari DMS_EXTRACT per tanggal (dipotong ke periode). Bulan sebelumnya dibaca dari TREND_OUTLET per bulan: sebuah bulan dihitung bila ada irisan dengan periode (tidak bisa per tanggal). Halaman menyatakan keterbatasan ini dan bulan mana yang datanya belum ada.
- **Tampilan:** per SKU satu kartu: toko target, sudah beli per bulan dan gabungan unik, persen, garis target, kurang berapa toko ke target, stok DT (karton), intransit dan ETA. Ketuk SKU membuka daftar toko belum beli (nama, salesman, channel, hari PJP) dan toko sudah beli (bulan belinya). Pusat: ringkasan per DT.
- **Kosong dan gagal:** pesan jelas bila stok belum diunggah, TREND_OUTLET belum ada, atau kode tidak cocok.

## Data dan tempat
- Pusat: tab baru `BRIEF_TAKTIS` (id, nama, mulai, selesai, target_pct, catatan, dibuat_oleh, dibuat_pada) dan `BRIEF_TAKTIS_SKU` (brief_id, kode_input, skucode, barcode, nama).
- Server utama: `?view=taktis` membaca brief dan menghitung per DT (cache pendek). Foto-server: aksi `taktisSimpan` dan `taktisHapus` (hanya peran pusat, kode akses diverifikasi seperti aksi lain).
- Klien: `assets/distribusi.js`, hitungan murni di `assets/distribusi-calc.js` (diuji tanpa DOM), halaman `distribusi.html`, menu "Distribusi SKU".

## Keputusan saya (bisa diubah)
1. Penulisan brief hanya pusat; DT hanya baca.
2. Bulan lampau dibaca per bulan dari TREND_OUTLET, bukan per tanggal.
3. Tanpa gerbang ECO otomatis; saringan channel sebagai penggantinya.
4. Nama menu "Distribusi SKU".

## Yang bergantung pada pemilik
Upload TREND_OUTLET bulan November tiap DT agar distribusi November terbaca. Tanpa itu halaman hanya menampilkan Desember dan menyebut November belum ada.
