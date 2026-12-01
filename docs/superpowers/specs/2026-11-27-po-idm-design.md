# Desain: Monitoring PO Reguler Indomaret (halaman "PO IDM")

Tanggal: 2026-11-27. Status: draf, menunggu persetujuan pemilik.

## 1. Maksud

PO reguler Indomaret (IDM) untuk DT Swikie Indah Pratama turun setiap hari dari web PO IDM dalam bentuk zip.
PO yang tidak dikirim lengkap menurunkan service level DT. Baris PO yang harganya tidak sama dengan harga
jual DT tidak bisa ditagih. Pemilik (Deputy Account Manager Timika dan Sorong) ingin satu halaman di
Monitoring Harian (Jendela Jasper) tempat salesman Swikie:

1. mengunggah zip PO harian,
2. melihat setiap NO PO dengan status masa berlaku (expired, H+6, tanggal berlaku),
3. melihat PO mana yang stoknya sudah lengkap di DT dan bisa dipenuhi, dengan alokasi stok yang adil,
4. melihat baris PO yang harganya tidak sesuai dengan harga DT,
5. menandai PO yang sudah dikirim (lengkap, atau qty aktual per SKU),
6. setiap Senin, mencocokkan report Barkos (barang kosong) dengan PO aktif dan stok DT.

Ukuran keberhasilan: setiap pagi salesman tahu PO mana yang harus dikirim hari ini, PO mana yang terancam
tidak lengkap, dan baris mana yang harus dibereskan harganya sebelum kirim.

## 2. Sasaran, bukan sasaran, anti-sasaran

Sasaran:
- Halaman tersendiri `po-idm.html` di repo `monitoring-harian-web`, khusus DT Swikie.
- Unggah zip langsung dari HP, tanpa Excel.
- Alokasi stok berprioritas PO yang paling cepat expired.
- Cek harga HRG SAT per karton tanpa PPN lawan harga DT per karton tanpa PPN.
- Konfirmasi kirim lengkap atau sebagian, dan service level aktual per PO.
- Pencocokan report Barkos mingguan.

Bukan sasaran (sekarang):
- Format PO Aditama untuk Timika Makmur Jaya (zip berbeda). Disiapkan nanti; desain hanya memastikan
  pembaca zip bisa ditambah formatnya.
- Mengisi nomor penerimaan barang (BPB). Pemilik memutuskan cukup konfirmasi.
- Menghitung diskon (01 volume, 04 DC fee, 06 ullage) untuk penagihan. Diskon hanya ditampilkan.
- Intransit. Stok yang dipakai hanya stok harian dari SBA COTC.

Anti-sasaran (gagal walau secara teknis jalan):
- PO tampil "lengkap" padahal stoknya sudah terpakai PO lain yang lebih dulu expired.
- PO dobel karena zip yang sama diunggah dua kali.
- Barang non-Unilever atau PLU yang belum dipetakan diam-diam dihitung kosong dan menurunkan status PO.
  Barang ini harus tampil terpisah supaya pemilik bisa memastikan.
- Salesman DT lain melihat atau mengubah PO Swikie.
- Data PO nyata, kode akses, atau harga masuk ke repo publik.

## 3. Batasan

- Arsitektur yang sudah ada: halaman statis di GitHub Pages; backend Google Apps Script
  (`google-apps-script/Code.gs`) yang terpasang di Sheet PUSAT (hanya pemilik). Login memakai kode akses
  dari tab `DAFTAR_DT` (`peran` dt atau pusat). Pola yang dipakai: skrip hanya menyimpan dan membaca,
  halaman yang menghitung.
- Kode akses hanya ada di `DAFTAR_DT`. Tidak boleh ditulis ke file atau repo.
- Tidak ada push atau deploy tanpa izin pemilik per permintaan.
- Tes: `node --test tests/` (sekitar 6 menit, jangan jalankan dua kali bersamaan karena port tetap).
- Desain mengikuti `DESIGN.md` (palet kit #10365B/#F5A623, pola kartu dan tabel yang ada) dan harus enak
  dipakai di HP (pengguna utama), iPad, dan laptop.
- Stok: tab `STOK_GUDANG` di Sheet PUSAT, kolom `dt_kode, tanggal, sku, karton, lusin, pcs, isi, rpp`, satu
  laporan terbaru per DT. Diisi otomatis oleh SBA COTC lewat POST `simpanStok`. Buffer IDM dan Gudang Utama
  tidak dipisah, jadi kelengkapan dihitung dari total stok DT.
- Harga: tab `HARGA_PL` di Sheet PUSAT, berlaku untuk semua DT, diisi upload-tool. Saat ini `h_new`/`h_old`
  adalah harga **dengan PPN** per karton (fib). Lihat bagian 6.4.

## 4. Pendekatan yang dipertimbangkan

A. **Zip dibaca di browser, baris rapi disimpan ke Sheet (dipilih pemilik).** Halaman membuka zip di HP,
   membaca `mcg-indo.txt` dan `.TXT` per PO, lalu mengirim baris PO ke Apps Script. Alokasi, cek harga, dan
   Barkos dihitung di halaman. Sesuai pola app, bisa diuji dengan node, kiriman kecil, format Aditama nanti
   cukup menambah satu pembaca.
B. Zip dikirim utuh ke Apps Script dan dibaca di server. Halaman lebih sederhana, tapi Apps Script lambat
   membuka zip, ada batas waktu, dan sulit diuji di luar Google.
C. Unggah lewat upload-tool seperti `HARGA_PL`. Seragam dengan unggahan admin, tapi upload-tool alat admin,
   sedangkan salesman butuh unggah dan konfirmasi dari satu halaman.

Pemilik memilih A.

## 5. Format zip PO IDM (sudah diperiksa dari dua contoh)

Nama zip: `<kode>RBQ.zip`, misalnya `F00000RBQ.zip`. Satu zip bisa berisi puluhan PO; TOP bisa berbeda antar-zip (misalnya 14 atau 30 hari).
Isi zip:

- Satu file `<NO_PO>.TXT` per PO (format cetak, ISO-8859-1, CRLF).
- Satu file `mcg-indo.txt` (fixed-width, ASCII, CRLF) berisi semua PO di zip itu.

### 5.1 `.TXT` per PO (sumber utama)

Kepala:
```
MERCHANDISING INDOMARCO GROUP            VENDOR CONTOH PT. (XXX/DC)
NO.PO : RHBQ00001  DIV : k  TOP : 30            (00000)(PKP)(000000000000)
TGL   : 27-NOV-26
```
Setiap barang dua baris, lalu satu baris diskon:
```
20000001 SABUN CONTOH CAIR REFILL PCH 800g/725g               CTN/24
20000001 4      0       500,000.00        60,000.00       213,400.00     2,153,400.00
DISC:  01:1.0000%  04:1.5000%  06:0.5000%
```
Arti baris kedua (dari pemilik): PLU IDM 8 digit, QTY dalam karton, FR (selalu 0, anggap pemisah, simpan
apa adanya), HRG SAT = harga per karton tanpa PPN, DISCOUNT = total diskon baris sebelum PPN, P.P.N = PPN
baris, JUMLAH Rp = nilai akhir setelah diskon dan PPN. Baris `DISC:` merinci kode diskon: 01 volume,
04 DC fee, 06 ullage. Satuan dan isi dari ujung baris pertama (`CTN/24`); semua contoh berupa CTN.

Kaki: `TOTAL SELURUHNYA`, `KRM KE: DC SORONG`, dan
`- PO TIDAK BERLAKU LAGI SETELAH TGL 04-DEC-26.` (sumber tanggal expired). Pada contoh, expired = TGL + 7.

Angka memakai format `500,000.00` (koma ribuan, titik desimal).

### 5.2 `mcg-indo.txt` (pemeriksa silang dan cadangan barcode)

Baris `ORDMSG` (panjang 112): `[6:41]` nama vendor, `[41:50]` NO PO, `[50:58]` tanggal PO `YYYYMMDD`,
`[58:66]` tanggal expired `YYYYMMDD`, `[66:101]` nama pembeli, `[101:111]` kode. Baris `ORDDTL` (panjang 95)
mengikuti `ORDMSG`-nya: `[6:19]` barcode 13 digit, `[19:24]` qty karton, `[24:28]` isi, `[28:36]` harga per
karton (bulat), `[36:44]` PLU, `[44:64]` nama pendek, sisanya FR dan nilai akhir (desimal koma).

Pembaca harus membandingkan qty, isi, dan harga dari kedua file per (NO PO, PLU). Bila berbeda, tampilkan
peringatan di hasil unggah dan pakai nilai `.TXT`.

Contoh data nyata ada di scratchpad sesi; jangan di-commit. Untuk tes, buat fixture sintetis dengan
format yang sama (nama barang dan angka karangan).

## 6. Bagian yang sudah diputuskan

### 6.1 Akses
- Hanya DT Swikie. Daftar DT yang boleh memakai halaman disimpan sebagai konstanta di `Code.gs`
  (`PO_IDM_DTS`, berisi `dt_kode` Swikie dari `DAFTAR_DT`). Kode DT lain mendapat pesan "Halaman ini
  belum tersedia untuk DT Anda."
- Salesman Swikie masuk dengan kode DT Swikie, dan boleh unggah zip serta konfirmasi kirim.
- Kode pusat boleh melihat semua, unggah PLU mapping, dan mengoreksi konfirmasi.
- Menu "PO IDM" di navigasi hanya muncul untuk kode yang berhak.

### 6.2 Unggah zip harian
- Bisa satu atau beberapa zip sekaligus.
- PO disimpan per NO PO. NO PO yang sudah ada dilewati, bukan ditimpa; hasil unggah menyebut "x PO baru,
  y sudah ada".
- Hasil unggah juga menyebut PLU yang belum dipetakan dan selisih `.TXT` lawan `mcg-indo.txt`.

### 6.3 Pemetaan PLU ke barcode
- Master: tab baru `PLU_MAP` (PLU IDM ke barcode pcs Unilever yang aktif), diunggah ulang kapan saja oleh
  kode pusat.
- Barcode dari `mcg-indo.txt` hanya dipakai bila PLU belum ada di `PLU_MAP`; baris itu diberi tanda
  "barcode dari PO, belum ada di mapping".
- PLU yang tidak bisa dipetakan sama sekali = "Belum dipetakan / non-Unilever". Baris ini tidak ikut
  alokasi dan tidak menurunkan status PO, tapi tampil di daftar tersendiri untuk dikonfirmasi pemilik.
- Format file mapping pemilik (`PLU_MAPPING.xlsx`, sheet `Sheet1`): kolom `PLU, BARCODE, MATERIAL,
  DESCRIPTION`, ratusan baris. Ada beberapa PLU dengan dua barcode (barcode lama dan baru); semua barcode milik satu
  PLU dipakai bersama saat menjumlah stok. Baris yang PLU-nya bukan angka (misalnya `PLAN NPD`) dilewati.
- Hasil cek pada contoh PO: sebagian besar baris PLU-nya ada di mapping. Sisanya terdiri dari 6 PLU
  non-Unilever dan 1 PLU Unilever yang belum dipetakan.
- Pada beberapa baris, barcode di mapping berbeda dengan barcode di `mcg-indo.txt` (misalnya barcode dua
  PLU yang tertukar di mapping). Mapping tetap yang dipakai, tapi baris ini diberi tanda "barcode mapping
  beda dengan PO" supaya pemilik bisa memeriksa mapping.

### 6.4 Cek harga
- Yang dicek: HRG SAT per karton tanpa PPN dari PO.
- Pembanding (dikonfirmasi pemilik 2026-11-28): kolom "Harga Toko Tanpa PPN per Fib" di pricelist Unilever
  **area Papua Maluku**, harga yang berlaku pada tanggal PO. Pada contoh, 152 baris sama persis dengan HRG SAT.
- `HARGA_PL` saat ini hanya menyimpan harga dengan PPN. Upload-tool diubah supaya juga menyimpan harga tanpa
  PPN per fib area Papua Maluku sebagai kolom tambahan di ujung (`t_new`, `t_old`); kolom lama tidak berubah,
  jadi halaman Cek Stok tetap jalan. Pembangun harus memastikan sheet harga yang dibaca upload-tool memang
  area Papua Maluku; bila file memuat beberapa area, ambil area itu saja untuk `t_new`/`t_old`.
- **Revisi saat menyusun rencana (2026-11-28):** file harga upload-tool (sheet HARGA BARU/HARGA LAMA) tidak
  memuat kolom area, dan posisi kolom tanpa PPN-nya tidak pasti. File `PriceList_Clean` memuat persis yang
  dibutuhkan: kolom `Area Harga`, `Mulai Berlaku`, dan `Harga Toko Tanpa PPN per Fib`. Jadi harga PO IDM
  disimpan di tab baru `HARGA_IDM` yang diunggah kode pusat dari halaman PO IDM (file `PriceList_Clean`,
  sheet `Price List`, hanya baris area yang diawali "Papua Maluku"). `HARGA_PL` dan upload-tool tidak diubah.
- Bila satu barcode dipakai beberapa SKU dengan harga berbeda, baris dianggap Sesuai bila HRG SAT sama
  dengan salah satu harganya, dan halaman menyebut SKU yang cocok.
- Status per baris: **Sesuai** bila selisih <= Rp1; **PO lebih rendah** (berisiko tidak bisa ditagih
  penuh); **PO lebih tinggi**; **Harga DT tidak ada**.
- Status harga terpisah dari status kelengkapan.
- Diskon 01/04/06, PPN, dan JUMLAH Rp ditampilkan sebagai info.

### 6.5 Alokasi stok dan status kelengkapan
- PO aktif = belum dikonfirmasi kirim dan belum expired.
- Urutan: tanggal expired paling dekat dulu; bila sama, tanggal PO lebih awal; lalu NO PO.
- Stok DT dijumlah per barcode (semua `sku` di `STOK_GUDANG` yang barcodenya sama), dihitung dalam pcs:
  `karton × isi + lusin × 12 + pcs`. Kebutuhan PO dalam pcs: `qty karton × isi PO`.
- Stok dipakai berurutan dari PO pertama; sisa turun ke PO berikutnya.
- Status PO: **Lengkap** (semua baris Unilever terpenuhi 100%) atau **Kurang** dengan service level
  (% qty pcs terpenuhi) dan nilai rupiah yang hilang (pakai HRG SAT × karton kurang).
- Hasil alokasi juga menampilkan tanggal stok yang dipakai ("Stok per 26 Nov").

### 6.6 Penanda tanggal
- Tanggal expired dari kalimat "PO TIDAK BERLAKU LAGI SETELAH TGL ...".
- **H+6** = tanggal PO + 6 hari, hari terakhir yang aman untuk kirim.
- **Expired** = hari ini lewat tanggal expired.
- Setiap PO menampilkan sisa hari.

### 6.7 Konfirmasi kirim
- Per PO: tombol **Kirim lengkap** (semua baris = qty PO) atau **Kirim sebagian** (isi qty aktual karton
  per SKU). Nomor BPB tidak diisi.
- PO yang dikonfirmasi keluar dari alokasi. PO yang expired tanpa konfirmasi juga keluar dari alokasi tapi
  tampil di daftar "Expired, belum dikirim".
- Service level aktual per PO = qty terkirim / qty PO (dalam karton, baris Unilever saja). Rekap mingguan.
- Setiap konfirmasi dicatat siapa (peran dan dt_kode) dan kapan.

### 6.8 Report Barkos (setiap Senin)
- Contoh dari pemilik: `FEEDBACK_BARKOS_KPG_SON_2.xlsx`, satu sheet per minggu bernama
  `Feedback Barkos W<nn>` (sheet lain seperti `SON Berulang`, `KPG Historical`, `Trend` diabaikan).
  Baris 1 berisi keterangan pengisi, baris 2 judul kolom: `CAB, PLU, DESC, SKU, Des ULI, Barcode, UNIQUE,
  STOCK OH, STOCK IT, TOTAL STOCK DT, REMARKS CF, ...`. Judul kolom sedikit berbeda antar minggu, jadi kolom
  dicari lewat nama, bukan posisi. `CAB` = `SON` (Sorong, Swikie) atau `KPG` (Kupang); hanya `SON` dipakai.
  Pembaca mengambil sheet dengan nomor minggu terbesar, kecuali pengguna memilih sheet lain.
- Barcode dari report hanya pembanding; pencocokan tetap lewat `PLU_MAP`. Pada W47, 36 baris SON dan
  semuanya ada di mapping.
- Setiap PLU masuk salah satu kategori:
  1. **Ada PO aktif**: tampilkan NO PO, sisa hari, dan status stok. Bila stok cukup, berarti terlewat dan
     harus segera dikirim.
  2. **Tidak ada PO, stok DT ada**: peluang, tindak lanjuti ke IDM atau salesman.
  3. **Tidak ada PO, stok DT kosong**: masalah suplai.
  4. **Belum dipetakan**: minta konfirmasi pemilik.

## 7. Usulan bentuk data (Sheet PUSAT)

Semua tab baru di Sheet PUSAT, ditulis hanya lewat endpoint baru:

- `PO_IDM`: `no_po, dt_kode, kode_zip, tgl_po, tgl_expired, div, top, krm_ke, total, diunggah_pada,
  diunggah_oleh`.
- `PO_IDM_DTL`: `no_po, plu, barcode_po, nama, isi, qty_ctn, fr, hrg_sat, diskon, disc_rinci, ppn, jumlah`.
- `PO_IDM_KIRIM`: `no_po, plu, qty_kirim_ctn, mode (lengkap/sebagian), oleh, pada`. Konfirmasi terbaru per
  PO yang berlaku.
- `PLU_MAP`: `plu, barcode, material, deskripsi, diunggah_pada`. Diganti total setiap unggah.
- `BARKOS`: `minggu, cab, plu, desc, barcode, stock_oh, stock_it, remarks_cf, diunggah_pada`. Satu minggu
  menimpa minggu yang sama.

Endpoint baru di `Code.gs`:
- GET `?code=..&view=poidm`: kembalikan PO (header, detail, kirim), stok Swikie, harga, `PLU_MAP`, dan Barkos
  terbaru, sudah dibatasi ke DT yang berhak.
- POST `simpanPoIdm`, `konfirmasiKirimPo`, `simpanPluMap` (pusat saja), `simpanBarkos`.

## 8. Bagian yang diserahkan ke pembangun

- Pustaka pembuka zip di browser (JSZip dari cdnjs dengan versi tetap, atau `DecompressionStream`).
- Tata letak halaman, selama ikut `DESIGN.md` dan nyaman di HP. Saran: daftar PO berupa kartu yang bisa
  dibuka, filter status (Semua, Lengkap, Kurang, Harga beda, H+6, Expired, Sudah kirim), tab terpisah untuk
  Barkos dan PLU belum dipetakan.
- Batas baris dan pembersihan data lama (misalnya PO lebih dari 90 hari dipindah ke arsip).
- Data dummy untuk `npm run dummy`, tanpa data nyata.

## 9. Status masukan pemilik

- Contoh PLU mapping dan report Barkos sudah diterima 2026-11-28 (disimpan di scratchpad sesi, tidak
  di-commit). Pemilik (2026-11-28): untuk sementara HO hanya mengirim file feedback seperti contoh, tanpa
  "lama tidak dikirim". Pakai format itu. Bila nanti kolom lama tidak dikirim muncul (judul kolom mengandung
  "lama" atau "hari"), pembaca menampilkannya; bila tidak ada, kolom itu disembunyikan.

Tidak ada pertanyaan terbuka.

Keputusan yang diambil pembangun desain (bisa dikoreksi pemilik): urutan pengganti bila tanggal expired
sama; H+6 = tanggal PO + 6; PO expired tanpa konfirmasi keluar dari alokasi; Barkos boleh diunggah salesman
dan kode pusat; PLU mapping hanya kode pusat; zip ganda dilewati; aturan Sesuai untuk barcode dengan
beberapa harga.

## Tambahan 2026-12-01: jenis PO (reguler dan CMO)

Pemilik: PO reguler berumur 6 hari, PO CMO berumur 1 hari, umur lain = PO non reguler yang diparkir untuk
ditandai. Pemilik ingin melihat pemenuhan PO reguler dan PO CMO masing-masing.

- Umur PO = `tgl_expired - tgl_po` (hari). File IDM asli: terbit 1 Des, berlaku s.d. 8 Des (umur 7, H+6 batas
  aman). Karena itu umur 6 dan 7 sama-sama reguler; umur 1 dan 2 dianggap CMO (keputusan pembangun, bisa dikoreksi).
- Umur lain: jenis "cek". PO tetap ikut alokasi stok, tetapi muncul di kartu "Cek jenis PO" sampai DT atau pusat
  memilih Reguler, CMO, atau Non reguler lain. Tanda manual disimpan di tab `PO_IDM_JENIS`
  (`no_po, dt_kode, jenis, oleh, pada`) lewat action `tandaiJenisPo`, dan selalu menang atas aturan umur.
- Pemenuhan per jenis = nilai dikirim / (nilai dikirim + loss kirim sebagian + loss PO Mati). PO berjalan dan PO Mati
  belum dijawab belum dihitung. Tampil di Rekap loss, teks salin untuk line manager, dan sheet Excel "Per jenis PO".
- Daftar PO punya slicer "Jenis PO"; kartu PO non reguler diberi tag jenis dan umur.
