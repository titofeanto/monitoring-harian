# Trading Term Toko

Tanggal: 2026-12-10. Status: disetujui pemilik 2026-12-11, sedang dibangun, belum deploy.

## Maksud

Beberapa grup toko modern punya Trading Term (TT) tahunan dengan Unilever. Saat ini TT dipantau di satu file Excel per grup:
plan, faktur per bulan, klaim promo, tanda terima pembayaran, dan rekonsiliasi diketik tangan. Pemilik ingin satu halaman
di Monitoring Harian yang merangkum semua TT, dengan sub halaman per komponen, terutama rekap budget promo konsumen
(masuk, terpakai, sisa). Toko mendapat link sendiri untuk melihat posisinya setiap bulan.

## Keputusan pemilik

- Grup ber-TT (tahun 2026): SAGA Sorong, Papua Sejahtera Group, Timika Makmur Jaya Sentosa, Delli Mart, Hadi Group Timika.
  Daftar outlet per grup (kode 18 digit) disimpan di Sheet TT, tidak di repo. Hadi hanya outlet Timika. SAGA hanya 7 outlet Sorong.
- Yang membuka halaman: pemilik (peran pusat) dan Supervisor DT (peran spv). Salesman tidak.
- Cara data masuk (opsi C):
  - Plan TT setahun = basis. Diisi sekali setahun ke Sheet (Claude memindahkan dari file TT toko).
  - Faktur (UID Summary Invoice and Sales Return Report) dan klaim promo toko diupload tiap bulan.
  - Pembayaran dan aktivitas tambahan di luar plan diisi lewat form di app: brief, mekanisme, nominal, bukti bayar.
- Budget promo konsumen masuk = kolom Promosi Uang di UID per faktur + PPN 11%. Bukan dari Extract DMS, karena Extract
  mencampur volume diskon 1,25% (EOTTS + Ullage) dan toko memvalidasi promo per nota.
- Setiap grup punya link toko tetap, hanya baca, selalu angka terbaru.
- Link toko menampilkan target vs pencapaian, status pembayaran per komponen, dan budget promo. Tidak menampilkan
  catatan internal, VRR, TMI/TTS.
- Data hanya di Google Sheet milik pemilik. Repo publik tidak memuat angka TT, kode outlet, atau nama klaim.

## Pendekatan

Dipertimbangkan:
1. **Semua lewat upload tool.** File TT toko diparse tiap tahun. Ditolak: layout TT berbeda antar grup (Delli tanpa 2.1b,
   Hadi tanpa visibility, judul sheet P.SM Hadi masih "TIMIKA MAKMUR") sehingga parser rapuh.
2. **Semua diisi langsung di Sheet.** Ditolak: ratusan baris klaim per bulan berat diketik dari HP.
3. **Campuran (dipilih pemilik).** Plan setahun sekali di Sheet, faktur dan klaim lewat upload, pembayaran lewat form.

Server (keputusan Claude): ditaruh di proyek `foto-server` sebagai file baru `TT.gs`. Proyek itu sudah punya izin Drive
(bukti bayar), pola link token tanpa login (`TUGAS_6P`), dan membaca `DAFTAR_DT`. Server data utama tidak perlu izin baru.

## Bentuk data (Sheet terpisah "Trading Term", id di Script Property `TT_ID`)

Sheet terpisah dari PUSAT supaya pemilik bisa membuka dan mengoreksi plan tanpa tab lain, dan supaya akses Sheet bisa
dibatasi ke pemilik saja.

| Tab | Kolom | Diisi oleh |
|---|---|---|
| TT_GRUP | grup_id, nama, dt_kode, tahun, token_toko, token_aktif (Y/N), dibuat_pada | Claude sekali, token oleh app |
| TT_OUTLET | grup_id, outlet_kode, nama_outlet, aktif | Claude / pemilik |
| TT_PLAN | grup_id, tahun, kode, komponen, induk, fy, q1, q2, q3, q4, mekanisme, catatan_internal, tampil_toko (Y/N), cara_bayar (faktur/klaim/tenaga) | Claude dari file TT |
| TT_TARGET | grup_id, tahun, bu (PC/BW/HC/FOODS/TOTAL), fy_lalu, fy, q1..q4 | Claude dari file TT |
| TT_FAKTUR | dt_kode, bulan (YYYY-MM), tgl, no_faktur, outlet_kode, billing_type, gross, promosi_barang, promosi_uang, discount, ppn, nilai_faktur, no_faktur_pajak, diunggah_pada | Upload UID |
| TT_KLAIM | batch_id, grup_id, outlet_kode, program, periode_awal, periode_akhir, bulan_pakai, barcode, nama_barang, qty_promo, nilai_promo, total_promo, dicek (Y bila total beda dari qty × nilai), diunggah_pada | Upload klaim |
| TT_BAYAR | id, grup_id, kode (kode TT atau ADD), kuartal, brief, mekanisme, nominal, tgl_tanda_terima, status (diajukan / sudah dipotong), tgl_potong, bukti_file_id, dibuat_pada, dibuat_oleh | Form di app |

Kode komponen mengikuti TT: 1.1, 1.2, 1.5 (rebate OT), 2.1a, 2.1b (promo konsumen), 2.2a/b/c (visibility), 3.1, 3.2
(volume diskon dan ullage), 4.1 (SBA/BA). `ADD` = aktivitas di luar plan, tidak memotong budget komponen mana pun.

## Hitungan (di halaman, bukan di server)

- **Pencapaian sell-in** per bulan dan kuartal = jumlah `gross` TT_FAKTUR untuk outlet grup itu (retur ikut, nilai negatif).
  Target per BU hanya ditampilkan sebagai acuan: UID tidak memuat BU, jadi pencapaian hanya total grup.
- **Promo konsumen (2.1a)**:
  - Plan = TT_PLAN 2.1a per kuartal.
  - Masuk = Σ promosi_uang × 1,11 per bulan.
  - Terpakai = Σ total TT_KLAIM per `bulan_pakai`.
  - Sisa bulan ini = masuk − terpakai. Saldo kumulatif sejak Januari. Negatif ditandai "melebihi budget".
- **Volume diskon (3.1+3.2)** = Σ discount di faktur, dibandingkan plan 3.1+3.2 per kuartal.
- **Pembayaran per komponen** (1.x, 2.1b, 2.2x, ADD) = Σ nominal TT_BAYAR per kode per kuartal, dipisah status.
- **4.1 SBA/BA** tampil sebagai plan saja ("dalam bentuk tenaga"), tanpa realisasi uang.

## Layar

Halaman `tt.html` (menu Alat > Trading Term, tampil hanya untuk pusat dan spv). spv hanya melihat grup DT-nya
(ADITAMA: Timika Makmur, Hadi. SWIKIE: SAGA, Papua Sejahtera, Delli Mart).

1. **Daftar grup.** Satu baris per grup: pencapaian tahun berjalan vs target, sisa budget promo, jumlah pembayaran belum
   dipotong. Urut yang butuh perhatian dulu (budget minus, pembayaran tertunda).
2. **Halaman grup** dengan tab:
   - Ringkasan: target vs pencapaian per kuartal, tabel komponen (plan, terbayar, sisa).
   - Promo konsumen: per bulan masuk / terpakai / sisa / saldo, daftar batch klaim (buka = rincian per barcode),
     faktur per bulan (buka = daftar nota dengan promo).
   - Pembayaran: daftar per kuartal, tombol "Tambah pembayaran" (form: komponen atau ADD, kuartal, brief, mekanisme,
     nominal, tanggal tanda terima, status, foto/PDF bukti), ubah status ke "sudah dipotong".
   - Link toko: salin link, cabut dan buat link baru.
3. **Link toko** `tt-toko.html?t=<token>`: tanpa login, satu grup. Isi: target vs pencapaian per kuartal, komponen
   dengan `tampil_toko = Y` (plan, terbayar, status), promo konsumen per bulan dan daftar klaim. Bukti bayar tidak
   ditampilkan.

Ponsel dulu. Ikuti DESIGN.md dan aturan unslop (sentence case, satu tombol utama per layar, tanpa warna baru).

## Upload (upload tool, dua kotak baru)

- **UID Invoice (Trading Term).** Satu file per DT per bulan. Baris yang dibaca: punya tanggal dan kode outlet 18 digit.
  Hanya outlet di TT_OUTLET yang disimpan. Upload ulang bulan yang sama untuk DT yang sama menggantikan baris lama.
  Header yang dicari: TGL.Faktur, No Faktur, Outlet, Gross Sales, Billing Type, Promosi Barang, Promosi Uang, Discount,
  P.P.N, Nilai Faktur, No.Faktur Pajak. DT dibaca dari sheet "Selected Parameters", lalu dicocokkan dengan pilihan DT.
- **Klaim promo toko: satu format baku** (keputusan pemilik 2026-12-11). Format toko berbeda-beda, dan export POS SAGA
  memuat penjualan sebulan penuh termasuk di luar tanggal promo, sehingga qty × potongan bisa lebih besar dari
  pemakaian nyata. Karena itu klaim diupload memakai template `Template_Klaim_Promo_TT.xlsx`:

  | Kolom | Wajib | Isi |
  |---|---|---|
  | barcode | ya | barcode SKU, teks |
  | nama_barang | tidak | nama SKU |
  | qty_promo | ya | jumlah terjual dengan promo saja |
  | nilai_promo | bila total kosong | potongan per unit |
  | total_promo | bila nilai kosong | total potongan baris |

  Total baris = `total_promo` bila diisi, selain itu `qty_promo × nilai_promo`. Bila keduanya diisi dan berbeda,
  `total_promo` dipakai dan barisnya ditandai untuk dicek. Baris tanpa barcode atau tanpa nilai ditolak dan disebutkan.
  Pengirim memilih grup lalu outlet dari daftar TT_OUTLET (supaya klaim tidak tertukar antar toko), nama program (Best Deal, NED, Rafaksi, lainnya), tanggal mulai dan selesai periode.
  Total hasil baca ditampilkan untuk dicocokkan dengan total di surat klaim toko sebelum disimpan.
  Upload ulang batch (outlet + program + periode) menggantikan batch lama.
- **Bulan pemakaian klaim = bulan tanggal mulai periode** (keputusan pemilik). Periode sengaja melewati awal bulan
  supaya promo tetap jalan saat gajian, ketika toko ramai.

## Batasan

- Pencapaian per BU tidak bisa dihitung dari UID. Butuh data per SKU (Extract DMS) bila nanti diminta.
- SOS>SOM dan visibility tidak dihitung otomatis. Realisasinya masuk lewat pembayaran.
- Token link toko adalah satu-satunya pengaman link toko. Siapa pun yang memegang link bisa membuka. Bisa dicabut.
- Kode outlet Saga Boswesen dan Saga Kilo 10 belum ada. Ditambah ke TT_OUTLET setelah pemilik mengirim.

## Yang diserahkan ke pembangun

Nama fungsi, susunan file JS (`assets/tt.js`, `assets/tt-calc.js`, `assets/tt-toko.js`), fixture uji sintetis,
dan bentuk JSON respons, mengikuti pola `foto.js` dan `P6.gs`.

## Deploy (menunggu izin pemilik)

1. Claude membuat Sheet "Trading Term" di Drive pemilik dan mengisi TT_GRUP, TT_OUTLET, TT_PLAN, TT_TARGET dari 5 file TT.
2. Push `foto-server` dengan `TT.gs`, isi Script Property `TT_ID`, deploy versi baru.
3. Push upload tool dengan dua kotak baru.
4. Push Pages (`tt.html`, `tt-toko.html`, menu).
5. Pemilik upload UID Jan-Nov per DT dan klaim yang ada, lalu cocokkan dengan sheet REKAP DISKON FAKTUR di file Timika.

## Tambahan 2026-12-11: daftar nota di link toko

- Pemilik: toko bisa melihat dan mengunduh Excel daftar nota dari link, sesuai sheet FAKTUR di file TT.
- Link toko menampilkan semua faktur outlet TT per bulan (pilih bulan) dan tombol "Unduh Excel" (satu sheet per bulan, kolom sama dengan sheet FAKTUR, baris TOTAL, lalu bagian "FAKTUR DIKELUARKAN").
- Retur penuh: faktur negatif yang gross dan nilai fakturnya sama persis dengan faktur positif di toko dan bulan yang sama. Pasangan itu dipisah karena notanya tidak sampai ke toko. Retur atas faktur bulan lain tetap di daftar utama.
- Server mengirim ke link toko: no faktur pajak, jenis faktur, promosi barang, PPN, nilai faktur, dan nama outlet grup.
- Halaman pusat: dialog nota per bulan juga memisahkan retur penuh.
