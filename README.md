# Monitoring Harian — GitHub Pages + Google Sheet

Google Sheet hanya menyimpan **data mentah**: target, extract DMS, norms
SKU, SKU Fokus, dan report NGDMS. Sheet tidak berisi rumus. Halaman ini
(di GitHub Pages) mengambil data mentah lewat Apps Script, lalu
**menghitung semua pencapaian dan insentif di browser** dengan aturan yang
sama seperti Monitoring v13.

```
Google Sheet  --(Apps Script, doGet)-->  JSON mentah  --(fetch)-->  Halaman GitHub Pages
 data mentah          API baca-saja                                hitung + tampilkan + simulasi
```

## Gratis, dan siapa bisa melihat apa

- **GitHub Pages gratis** untuk repo publik. **Apps Script gratis** untuk
  akun Google biasa.
- Karena repo publik, **kode sumber halaman ini bisa dilihat siapa saja**.
  Data DT (target, transaksi, Product Hierarchy) tidak ada di kode sumber.
  Data itu hanya keluar setelah seseorang memasukkan **kode akses tim** yang
  tersimpan di Sheet.
- Kode akses ini PIN bersama, bukan login sungguhan. Siapa pun yang tahu
  kodenya bisa melihat data semua DSR. Untuk mengganti kode, ubah nilainya
  di tab `CONFIG`. Tidak perlu deploy ulang.

## Langkah 1 — Buat Google Sheet dari template

1. Buka [sheets.google.com](https://sheets.google.com) > Blank spreadsheet.
2. **File > Import > Upload**, pilih
   `../sheet-raw-v3/Template_Data_Mentah_Monitoring.xlsx`.
3. Pilih **Replace spreadsheet**. **Hapus centang** "Convert text to
   numbers, dates, and formulas", lalu klik **Import data**.
4. Di tab `CONFIG`, ganti `kode_akses` dari `GANTI-KODE-INI` ke kode tim
   Anda. Cek `periode`, `hk_total`, `hk_run`, dan `tanggal_data`.
5. Isi data mentah. Isi tab `PANDUAN` dan `../sheet-raw-v3/KONSEP_SHEET.md`
   menjelaskan tiap tab dan kolomnya.
   - `DMS_EXTRACT` dan `NORMS_SKU` masih kosong.
   - Untuk tab dari file DMS (`DMS_EXTRACT`, `NORMS_SKU`, `NGDMS_ASRT`,
     `OUTLET_MASTER`): buka tabnya, pilih **File > Import > Upload** file
     asli > **Replace current sheet**, dan hapus centang "Convert text to
     numbers". Dengan cara ini, kode outlet 18 digit tetap utuh.

Nama tab dan header baris 1 tidak boleh diubah. Halaman mencari kolom lewat
nama header, jadi urutan kolom bebas.

### Ritme update

| Kapan | Tab |
|---|---|
| Harian | `DMS_EXTRACT` (ganti isi), `CONFIG`: `hk_run` dan `tanggal_data` |
| Setiap tarik report | `NGDMS_ASRT`, `CONFIG`: `ngdms_tanggal_data` |
| Akhir bulan, sebelum ganti periode | Klik **"Simpan hasil ke Sheet"** di web app (lihat "Rekap kuartal SS" di bawah) — kalau terlewat, bulan itu tidak bisa direkap lagi di kuartal berikutnya |
| Awal bulan | `TARGET` (tambah baris periode baru), `NORMS_SKU`, `CONFIG`: `periode` dan `hk_total` |
| Saat berubah | `SKU_FOKUS`, `DSR`, `OUTLET_MASTER`, `KPI`, `MASTER_PRODUK` |

## Langkah 2 — Pasang Apps Script

1. Di Sheet, buka **Extensions > Apps Script**.
2. Hapus isi `Code.gs` bawaan, tempel isi file
   [`google-apps-script/Code.gs`](google-apps-script/Code.gs) dari paket ini.
3. Simpan (ikon disket atau `Ctrl+S`).
4. Uji dulu sebelum deploy: di dropdown fungsi (atas, sebelah tombol Run),
   pilih `testRead`, klik **Run**. Kali pertama akan diminta izin — pilih
   akun Google Anda, klik **Advanced > Buka (nama proyek) (tidak aman)**,
   lalu **Allow**. Ini normal untuk skrip milik sendiri yang belum
   dipublikasikan ke Google.
5. Buka **View > Logs** (atau `Ctrl+Enter`). Kalau semua tab terbaca,
   log berisi jumlah baris dan header tiap tab, plus ukuran respons. Kalau
   muncul error "Tab tidak ditemukan: ...", cek nama tab.

## Langkah 3 — Deploy sebagai Web App

1. Klik **Deploy > New deployment**.
2. Klik ikon gerigi di sebelah "Select type", pilih **Web app**.
3. Isi:
   - **Execute as**: `Me` (akun Anda)
   - **Who has access**: `Anyone`
4. Klik **Deploy**. Kalau diminta izin lagi, ulangi seperti langkah 2.4.
5. Salin **Web app URL** yang muncul (diakhiri `/exec`). Simpan, dipakai di
   langkah berikutnya.

Setiap kali Anda mengubah isi `Code.gs`, ulangi dari **Deploy > Manage
deployments > (pilih deployment) > pensil edit > Deploy** supaya
perubahan kepakai — bukan `New deployment` lagi (itu akan membuat URL
baru).

## Langkah 4 — Siapkan repo GitHub

1. Buat akun GitHub kalau belum punya: [github.com/join](https://github.com/join) (gratis).
2. Buat repo baru: klik **+** di kanan atas > **New repository**. Beri
   nama (mis. `monitoring-harian`), pilih **Public**, jangan centang
   "Add a README" (folder ini sudah punya). Klik **Create repository**.
3. Isi `assets/config.js` di folder ini dengan URL dari Langkah 3.5:
   ```js
   window.APP_CONFIG = {
     APPS_SCRIPT_URL: "https://script.google.com/macros/s/XXXXXXXXXXXXXXXX/exec",
   };
   ```
4. Push folder ini ke repo yang baru dibuat. Folder sudah disiapkan sebagai
   git repository lokal, jadi tinggal:
   ```bash
   cd monitoring-harian-web
   git add -A
   git commit -m "Monitoring harian: halaman GitHub Pages + Apps Script"
   git branch -M main
   git remote add origin https://github.com/<akun-anda>/<nama-repo>.git
   git push -u origin main
   ```
   Ganti `<akun-anda>` dan `<nama-repo>` sesuai repo Anda. Kalau diminta
   login, GitHub sekarang pakai **Personal Access Token** sebagai
   pengganti password saat push lewat `git` — buat di
   [github.com/settings/tokens](https://github.com/settings/tokens) (scope
   `repo` saja cukup), pakai token itu sebagai password saat diminta.
   Kalau lebih nyaman tanpa command line, bisa juga drag-drop semua file
   dan folder ke halaman repo lewat tombol **Add file > Upload files** di
   GitHub.

## Langkah 5 — Nyalakan GitHub Pages

1. Di repo, buka **Settings > Pages**.
2. Di **Build and deployment > Source**, pilih **Deploy from a branch**.
3. Di **Branch**, pilih `main` dan folder `/ (root)`, klik **Save**.
4. Tunggu 1-2 menit. Halaman GitHub Pages memuat langsung sebagai file
   statis (`.nojekyll` di repo ini melewati proses build Jekyll), jadi
   tidak masuk antrean build.
5. URL-nya muncul di halaman Settings > Pages yang sama, bentuknya
   `https://<akun-anda>.github.io/<nama-repo>/`.

## Langkah 6 — Uji

1. Buka URL dari Langkah 5.5.
2. Masukkan kode akses yang Anda isi di `CONFIG!kode_akses`.
3. Kalau berhasil, tab Ringkasan menampilkan semua DSR. Di bawah tabel ada
   kotak status data. Merah = ada tab yang kosong atau salah isi, dengan
   rinciannya. Biru = data terbaca.
4. Pilih DSR untuk melihat rincian insentif, SS per BU, assortment E2E/E2S,
   toko, dan norms SKU. Coba tab Simulator dan Tambah Insentifku (dulu Low Hanging Fruit).
5. Setelah mengganti data di Sheet, tunggu sampai 5 menit (lama cache),
   lalu klik **Keluar** dan masuk lagi. Untuk melihat perubahan seketika,
   jalankan fungsi `clearCache` dari editor Apps Script (dropdown fungsi >
   pilih `clearCache` > Run).

## Rekap kuartal SS dan recheck angka di Sheet

Di bawah tabel Secondary Sales tiap DSR ada **"Rekap SS 3 Bulan (Penyetaraan
Kuartal)"**: target dan aktual untuk periode aktif dan 2 bulan sebelumnya,
plus totalnya. Ini rekap untuk dicek, **tidak mengubah tier atau nominal
insentif bulanan** — itu tetap dihitung dari pencapaian bulan itu sendiri.

Tombol **"Simpan hasil ke Sheet"** (di sebelah kode akses, atas halaman)
menulis hasil hitung semua DSR untuk periode aktif ke tab
`HASIL_PERHITUNGAN` — angka yang sama persis dengan yang tampil di web
app, per DSR per bulan. Gunanya dua:

- **Recheck manual.** Kalau ada rumus atau logic yang dicurigai salah,
  bandingkan tab ini dengan angka di web app, atau buat rumus pembanding
  sendiri di kolom sebelahnya.
- **Sumber aktual bulan-bulan sebelumnya untuk rekap kuartal.**
  `DMS_EXTRACT` hanya menyimpan bulan berjalan (ditimpa tiap bulan), jadi
  begitu bulan tutup, satu-satunya cara aktualnya "diingat" untuk kuartal
  berikutnya adalah lewat tombol ini. Kalau lupa diklik, bulan itu tampil
  **"belum disimpan"** di rekap kuartal seterusnya — bukan dianggap Rp 0,
  tapi juga tidak bisa direkap lagi karena datanya sudah keburu hilang
  dari `DMS_EXTRACT`.

Klik tombolnya di akhir setiap bulan, sebelum mengganti `CONFIG!periode`
ke bulan berikutnya. Menyimpan ulang periode yang sama tidak menggandakan
baris (menimpa), jadi aman diklik berkali-kali kalau data direvisi.

## Masalah yang mungkin muncul

- **"APPS_SCRIPT_URL belum diisi di assets/config.js"** — Langkah 4.3
  belum dilakukan atau belum di-push.
- **"Kode akses salah"** — cek `CONFIG!kode_akses` di Sheet, huruf besar/
  kecil dan spasi berpengaruh.
- **"Tidak bisa terhubung ke Apps Script"** — cek URL di `config.js`
  memang diakhiri `/exec`, dan deployment masih aktif (Deploy > Manage
  deployments).
- **Data tidak berubah setelah Sheet diedit** — cache 5 menit (lihat
  Langkah 6.5), atau jalankan `clearCache` di editor Apps Script.
- **"kode outlet ... tersimpan sebagai angka"** — kolom kode di
  `DMS_EXTRACT` berubah jadi angka dan digit belakangnya hilang. Import
  ulang tab itu dengan "Convert text to numbers" tidak dicentang.
- **Norms SKU / SKU Fokus 0 semua** — cek `MASTER_PRODUK` berisi SKUCode
  yang ada di extract, dan `OUTLET_MASTER` berisi toko di `NORMS_SKU`.
- **"Gagal menyimpan: ..." saat klik "Simpan hasil ke Sheet"** — sama
  penyebabnya seperti gagal terhubung di atas (cek URL/deployment), atau
  deployment lama belum diperbarui setelah `Code.gs` diubah (Deploy >
  Manage deployments > pensil > Version: New version > Deploy).
- **Bulan tampil "belum disimpan" terus di rekap kuartal padahal sudah
  lewat** — tombol "Simpan hasil ke Sheet" belum sempat diklik sebelum
  `CONFIG!periode` diganti ke bulan berikutnya. Datanya di `DMS_EXTRACT`
  sudah tertimpa, jadi bulan itu tidak bisa direkap lagi; pastikan klik
  tombolnya tiap akhir bulan mulai sekarang.
- **"Tab TARGET tidak punya baris untuk periode ..."** — kolom `periode` di
  `TARGET` harus sama dengan `CONFIG!periode` (format `YYYY-MM`).

### Menu Kategori: data mingguan dari Power BI

Halaman `kategori.html` (menu Umum > Kategori) membaca tiga tab di Sheet pusat: `GS_KAT_BULAN`, `GS_KAT_MINGGU`, `GS_KAT_PRODUK`. Isi tiap minggu dari ekspor Power BI (`Extract BW HANA` digabung `ID Product Hierarchy`), kategori = Category Key. Kolom, aturan pemotongan minggu di batas bulan, dan cara menghitung cutoff ada di `docs/format-data-kategori.md`.

| Kapan | Tab |
|---|---|
| Tiap minggu (setelah Minggu cutoff) | `GS_KAT_MINGGU` (ganti isi: bulan cutoff, 91 hari terakhir, bulan cutoff tahun lalu sampai cutoff dikurangi 364 hari) |
| Awal bulan baru | `GS_KAT_BULAN` (tambah bulan penuh yang baru selesai; tahun lalu harus lengkap Jan sampai Des) |
| Saat ada SKU baru | `GS_KAT_PRODUK` (hanya untuk kolom stok) |

Akun pusat melihat semua DT; akun DT hanya DT sendiri. Tab kosong menampilkan keadaan kosong, bukan galat. W.C, RR in CS, dan In transit per kategori belum ada (butuh qty karton per kategori).

## Struktur file

```
index.html                    halaman utama (login + 3 tab)
assets/style.css               tampilan
assets/app.js                  mesin hitung dari data mentah + logika halaman
kategori.html                  menu Kategori (assets/kategori.js tampilan, assets/kat-calc.js rumus)
assets/config.js               URL Apps Script Anda (isi di Langkah 4.3)
google-apps-script/Code.gs      kode API, tempel ke Apps Script
google-apps-script/appsscript.json  manifes Apps Script (referensi; tidak perlu diedit manual)
.nojekyll                      supaya GitHub Pages memuat langsung tanpa proses build
```

## Cek Stok & Harga Naik (`cek-stok.html`)

Halaman untuk melihat sisa stok gudang barang yang harganya naik, scan barcode, dan **export Excel**
untuk komunikasi ke toko. Data di Sheet PUSAT (bukan Sheet DT):

| Tab | Isi | Diisi lewat |
|---|---|---|
| `HARGA_PL` | Daftar harga Unilever (harga lama dan baru per karton dan pcs, barcode, tanggal berlaku). Ganti total, semua DT. | Tool upload, kotak "Daftar Harga Unilever" (file SUMMARY PRICE LIST, sheet HARGA BARU + HARGA LAMA) |
| `STOK_GUDANG` | Stok karton/lusin/pcs per SKU per DT, Hanya baris DT di file yang diganti. | Tool upload, kotak "Stok Gudang DT" (Distributor Stock Report; DT dibaca dari file) |
| `JUAL_SKU` | Penjualan bulanan (GSV ribuan rupiah) per DT x SKU x bucket, dari compile Trend Sales. Digabung per bulan: bulan yang ada di file menggantikan bulan yang sama untuk DT di file, bulan lain tidak diubah. | Tool upload, kotak "Trend Penjualan (compile)" |
| `SKU_FLAG` | Daftar SKU per channel: `SAT` (Alfamart) dan `IDM`, dikunci dengan barcode. Upload satu channel tidak mengubah channel lain. | Tool upload, kotak "Daftar SKU SAT & IDM" |

## Daftar SKU KPI: barcode, Market Maker, NPD Thematic (2026-12)

- **Kolom LEVEL-9 fleksibel.** Boleh berisi kode LEVEL-9 (basepack, dipakai insentif Jasper) atau barcode (dipakai Perfect Store untuk COTC dan Market Maker); judul kolom boleh `LEVEL-9`, `Basepack`, atau `Barcode`. Tool upload membakukan judulnya jadi `LEVEL-9`, dan halaman (`assets/app.js`, `resolveBp`) mengenali tiap baris: LEVEL-9 yang ada di Master Produk, lalu barcode produk (`barcode` = Product (PC) di Product Hierarchy), lalu barcode parent (`parent_barcode`, semua LEVEL-9 di bawah parent itu). Nilai yang tidak dikenal dilaporkan sebagai peringatan saat upload dan catatan di halaman. **Upload ulang Product Hierarchy** supaya kolom `barcode` dan `parent_barcode` terisi di Master Produk. Barcode dipetakan ke LEVEL-9 SKU-nya, jadi pembelian kemasan lain di LEVEL-9 yang sama ikut terbaca (pendekatan).
- **NPD Perfect Store = Market Maker.** Jenis `NPD` di file SKU KPI dibaca `Market Maker`, baris `NPD` lama di tab diganti saat upload berikutnya.
- **NPD (insentif Jasper) dan NPD Thematic** menjadi flag di Kunjungan Toko langsung dari tab `SKU_NPD` bulan itu (NPD reguler Rp 2.000, thematic Rp 5.000 per MOQ). Flag thematic hanya muncul pada bulan yang punya baris `BIG BETS`; file SKU KPI juga boleh memuat jenis `NPD Thematic`.
- Urutan flag: SKU Fokus, NPD, NPD Thematic, COTC, Market Maker, Banded.

## Tool upload: status per flag di Daftar SKU KPI (2026-12)

Kotak **Daftar SKU KPI** menampilkan lima flag (COTC, NPD, Market Maker, Banded, SKU Fokus): sudah atau belum diupload, jumlah baris, dan waktu upload terakhir per flag (WIT). Satu upload hanya mengganti jenis yang ada di file, jadi waktunya dicatat per flag di tab log `(Log) Riwayat Upload` dengan kunci `SKU_KPI:<JENIS>`. Flag yang belum ada membuat kotak berwarna kuning dan teks ringkasnya menyebut "Belum ada: ...". SKU Fokus dianggap ada juga bila kotak SKU Fokus lama (tab `SKU_FOKUS`) terisi. Flag yang diupload sebelum pencatatan ini muncul dengan keterangan "waktu upload tidak tercatat" sampai diupload lagi.

- **Ringkasan dan lipat.** Panel "Status per flag" terlipat bawaan dan baris ringkasnya tetap terlihat: "Terisi 3 dari 5 flag. Belum ada: ..." dengan titik status tiap flag (hijau ada, kuning belum, abu opsional); ketuk untuk membuka rincian. Terbuka otomatis saat konfirmasi Kosongkan berjalan.
- **Kosongkan satu flag.** Tiap flag yang terisi punya tombol **Kosongkan** di panel Daftar SKU KPI (konfirmasi dua ketukan; berlaku untuk semua DT bila isinya sama, atau per DT). COTC, Market Maker, Banded, SKU Fokus, dan NPD Thematic dihapus dari tab `SKU_KPI` (`kosongkanFlagKpi`); NPD insentif Jasper dan NPD Thematic juga menghapus baris bulan berjalan jenis itu dari `SKU_NPD` (bulan lain tidak berubah). Isi tab dicadangkan dulu, jadi **Batalkan upload terakhir** di kotak itu memulihkannya. Bila SKU Fokus dikosongkan tetapi kotak SKU Fokus lama masih terisi, hasilnya memberi tahu bahwa daftar lama itu masih terbaca.

## Brief Jasper per peran (2026-12)

Salesman membaca halaman SR LMT, dan akun DT membaca halaman DSS dan halaman OM (terpisah di brief; OM tidak punya akun sendiri di JJ); salesman tidak melihat halaman DSS dan OM lewat tombol **Brief Jasper** (menu samping di semua halaman, dan pintasan melayang di Monitoring Harian). Isi brief memuat nilai insentif internal, jadi tidak ada salinan di repo: halaman brief disimpan di tab `BRIEF_JASPER` Sheet pusat dan hanya keluar lewat kode akses.

- **Upload (pemilik)**: tool upload, kotak **Brief Jasper**. Pilih PDF brief, tulis nama (misalnya Q1 2027) dan halaman untuk tiga peran: Salesman (contoh `19`), DSS (contoh `12`), dan OM (contoh `8`), maksimal 6 halaman per peran. Browser merender halaman jadi gambar JPEG (pdf.js 3.11.174 dari cdnjs) dan server menyimpannya per peran: `sr` (salesman, SR LMT), `dss`, dan `om`. Upload ulang mengganti seluruh brief lama. Pakai laptop.
- **Siapa melihat apa** (`briefPeranOf_` di `google-apps-script/Code.gs`): akun salesman = `sr`; semua akun DT (DSS, supervisor, dan siapa pun yang memakai akun DT, termasuk OM) = `dss` dan `om` dengan pilihan peran; akun pusat melihat ketiganya. Server hanya mengirim halaman peran yang boleh dibuka akun itu, tanpa cache.
- **Tampilan**: `assets/brief.js` (dialog, tombol Perbesar untuk geser dan zoom). Kode akses tidak pernah ditulis ke layar.
- Tab `BRIEF_JASPER`: peran, urut, bagian, jumlah, data (base64 dipotong 45.000 karakter per sel), label, halaman, diunggah.

## Kunjungan Toko: daftar SKU di to-do salesman (2026-12)

Di kartu to-do tiap toko (akun salesman), baris SKU menampilkan:

- **Flag**: semua flag yang memuat SKU itu di toko ini (SKU Fokus, COTC, NPD, Market Maker, Banded). Filter flag di atas daftar menyembunyikan bagian flag lain, dan angka "x/y (z%) belum dibeli" di judul bagian dan di ringkasan toko dihitung ulang dari baris yang cocok dengan pencarian, kategori, dan flag.
- **Nama**: Parent SKU Description dari file Product Hierarchy, disimpan di kolom `parent_desc` (dan `parent_sku`) MASTER_PRODUK oleh tool upload kotak Product Hierarchy (upload ulang file itu untuk mengisinya). Satu LEVEL-9 bisa punya beberapa parent: yang SKU-nya terbanyak dipakai sebagai nama, dan daftar kode SKU yang stoknya ready menulis parent desc tiap kode. Tanpa kolom itu dipakai `nama_basepack`, lalu kolom `nama` di SKU_KPI.
- **SOQ Fokus**: SKU Fokus dapat insentif bila qty bulan ini di toko >= SOQ dari `NORMS_SKU` (angka terbesar bila ada beberapa baris; `soqBy` di `assets/app.js` dan `computeDsrR2g_`). Tanpa SOQ untuk toko dan SKU itu dipakai aturan lama qty > 0. Baris SKU menampilkan sisa SOQ, dan toko menampilkan insentif yang sudah didapat bulan ini.
- **Insentif**: SKU Fokus memakai `rate_sku_fokus` (CONFIG) per toko bila terjual. SKU yang ada di daftar NPD Jasper (`SKU_NPD`, tipe toko cocok) diberi tanda SKU JASPER dengan insentif per toko dan MOQ satu kali order.
- **Stok DT dan intransit**: dari `STOK_GUDANG` (laporan terbaru DT) dan `INTRANSIT` (shipment yang belum di-uncheck) di Sheet pusat. Server menambahkan `stokDt` ke balasan data DT di luar cache payload (cache sendiri 5 menit, fungsi `stokKunjungan_`), tanpa harga atau biaya. Ketuk nama SKU yang stoknya ada untuk melihat kode SKU yang ready. Tanpa laporan stok, halaman menulis "Stok DT belum diupload".

Hitungan murni di `assets/kunjungan-calc.js` (`stokBp`, `hitung`) dan `assets/todo-calc.js` (`skuSemua`).

## Checklist SSTD Perfect Store (2026-12)

Bagian dari Alat > Penilaian 6P (tanpa menu baru): penilaian 10 panel kategori SPM oleh Supervisor di toko yang sama dengan 6P, tugas perombakan lewat link, rekap per kategori untuk pemilik. Akun salesman tidak melihatnya. Aturan, tab, dan deploy ada di `docs/sstd.md`.

## Daftar NPD insentif Jasper (`SKU_NPD`, 2026-12)

Kotak "Daftar NPD Jasper" di tool upload (grup bulanan) membaca file DT SKU Distribution dari Unilever: satu sheet per bulan (contoh `DEC-26`), yang dipakai sheet bulan terbaru. Pilih file yang sama di kotak tiap DT. Aturan baca:

- Hanya baris `CHANNEL FOR` = `LMT`. Baris GT dilewati.
- Hanya SKU yang bertanda 1 di kolom `RSM BANUSRA PAPUA`.
- Satu baris per SKU x tipe toko (kolom setelah `CHANNEL FOR`) yang bertanda 1: `LOCAL SPM EC BIG/MEDIUM/PREMIUM`, `LOCAL MINIS BIG/SMALL`, dan seterusnya. Tipe toko dicocokkan dengan sub-type, lalu type, di OUTLET_MASTER.
- Tab `SKU_NPD` di Sheet DT: `bulan | jenis | channel | subtype | LEVEL-9 | nama | moq | insentif | sku_kode`. Upsert per bulan, bulan lain tidak berubah. `jenis` `NPD` = NPD Regular, `BIG BETS` = NPD Thematic.

Hitungan di JJ (`assets/app.js`, `buildModel`): untuk tiap toko PJP dengan tipe yang cocok, SKU tercapai bila qty satu kali belanja (pcs, dari DMS_EXTRACT) >= MOQ. Insentif = jumlah rupiah `insentif` per SKU x toko tercapai. Bila `SKU_NPD` punya baris untuk periode aktif, NPD Regular dan NPD Thematic memakai daftar ini dan tarif `rate_npd_regular` / `rate_npd_thematic` di CONFIG tidak dipakai. Tanpa baris periode aktif, hitungan lama dari PACKTYPE `NORMS_SKU` tetap. MOQ harus tercapai dalam satu kali belanja (dikonfirmasi pemilik 2026-12-12). Extract DMS tidak memuat nomor faktur, jadi qty dijumlah per tanggal faktur dan belanja terbesar per tanggal yang dibandingkan dengan MOQ.

## Perfect Stores: format file Copilot (2026-12)

Kotak "Perfect Store" di tool upload membaca dua format. Format lama: sheet `Perfect Stores` dari Monitoring DAILY KPI GREAT SALES. Format baru: file rapi dari Power BI lewat Copilot, spesifikasi kolom di `docs/format-perfect-stores.md`. Format baru dikenali dari sheet `Outlet PS` (kolom `Kode DT`, `Kode Outlet`, `Status Audit`, `Status PS`).

| Tab (Sheet PUSAT) | Isi | Sumber |
|---|---|---|
| `GS_PS` | Satu baris per toko target, termasuk `BELUM AUDIT`. Ganti total tiap upload. `tanggal` = kolom `Data s/d` di file. | Sheet `Outlet PS` |
| `GS_PS_HIST` | Riwayat perfect per DT per tanggal data. | Dihitung dari `Outlet PS` |
| `PS_SKU` | SKU COTC/NPD yang tidak tersedia per toko (hanya `Hitung=1`). Ganti total. | Sheet `Detail SKU` |
| `PS_KAT` | SKU dicek dan tersedia per toko per KPI per kategori. Ganti total. | Sheet `Outlet x Category` |

Tab `PS_SKU` dan `PS_KAT` belum dibaca API JJ; rencananya di `docs/superpowers/plans/2026-12-12-sku-tidak-tersedia.md`.

- Update Apps Script API (`google-apps-script/Code.gs`, endpoint `?view=stok`) lalu deploy ulang di deployment yang sama.
- Kode DT hanya melihat stok DT-nya. Kode pusat melihat semua DT lewat chip.
- Harga naik/turun dihitung dari selisih harga baru vs lama per karton. SKU baru yang tidak ada di HARGA LAMA dicocokkan lewat barcode (kemasan sama); kalau tidak ketemu, ditandai BARU.
- Biaya beli dan MAP dari laporan stok tidak pernah dikirim ke Sheet.
- Stok total pcs = karton × isi + lusin × 12 + pcs.

### Analisa stok SAT dan IDM

Di halaman Cek Stok, pilih **SAT (Alfamart)** atau **IDM** untuk melihat apakah stok DT masih cukup untuk SKU di daftar itu.

- Sumber penjualan: compile Trend Sales (tab `JUAL_SKU`, upload di kotak "Trend Penjualan (compile)"). Isinya GSV per bulan per DT x SKU x bucket. Bucket: SAT (Store Banner ALFAMART), IDM (outlet DC IDM atau banner INDOMARET), lalu GT atau LMT menurut Sheet2 compile, sisanya LAIN.
- Qty ditaksir = GSV ÷ harga karton tanpa PPN (harga yang berlaku sekarang). Bisa meleset beberapa persen karena harga bulan lalu dan promo.
- Rata-rata jual per minggu: **13 minggu** = 3 bulan terakhir, **5 minggu** = 1 bulan terakhir. Dasar bisa **semua channel** (stok dipakai bersama) atau **khusus SAT/IDM**.
- Cover (minggu) = stok dalam karton ÷ rata-rata jual per minggu.
- Status: Habis, Kritis (cover kurang dari 1 minggu), Menipis (kurang dari 2 minggu), Aman, Tanpa penjualan (ada stok, tidak ada jual di rentang itu), Tidak ada di laporan (SKU belum ada di laporan stok DT).
- Pembanding tahun lalu: 3 bulan terakhir vs 3 bulan yang sama tahun lalu, dan pola 2 bulan ke depan tahun lalu. Kalau pola itu naik, kolom "kurang untuk 2 minggu" sudah memperhitungkannya.
- Data trend hanya sampai bulan compile terakhir. Bulan berjalan belum masuk; tiap awal bulan cukup upload compile berisi bulan baru (atau satu quarter). Tool memeriksa bulan yang terbaca dan meminta dua konfirmasi sebelum menyimpan.
- Barcode yang sama di dua SKU (mis. kemasan ML ke G) digabung jadi satu baris. Export Excel mengikuti daftar yang tampil. IDM Pareto diberi badge.
- Batas minggu ada di `CFG` di `assets/stok.js`. Kolom RPP laporan stok tidak dipakai.

### Kehadiran salesman (`kehadiran.html`)

Matriks kunjungan pertama tiap salesman per hari (seperti rekap kehadiran di Excel), dari laporan **Sales Person Visit Summary**.

- Upload di tool upload, kartu **Kunjungan Pertama Salesman** (file .csv atau .xlsx, semua DT dalam satu file, boleh berisi satu bulan penuh; tanggal yang sama diganti). Data di tab `KEHADIRAN`.
- Kunjungan pertama = Visit Start paling awal per Salesman ID dan Journey Date, **hanya dari kunjungan dengan Geo Code Compliance = 1** (sama dengan laporan nasional). Kode DT = Tenant Code.
- **Hijau**: kunjungan geo 1 pertama jam **09.00 atau lebih awal**. **Merah**: lewat 09.00, atau hari itu tidak ada kunjungan geo 1 (jam yang tampil kunjungan paling awal, diberi tanda "geo"). **Merah kosong**: tidak ada kunjungan di hari kerja.
- Minggu tidak dihitung. Tanggal yang tidak punya satu pun kunjungan di DT itu dianggap libur (abu-abu, tidak dihitung merah).
- Nama salesman: laporan hanya berisi ID. Isi nama di kartu yang sama ("Nama salesman", format `021-RESTA`); tersimpan di tab `SALES_MASTER`. Salesman tanpa kunjungan sama sekali tetap tampil (merah) selama ada di `SALES_MASTER`.
- Kode DT hanya melihat DT-nya; kode pusat melihat semua DT. API: `?view=hadir` (perlu deploy ulang `google-apps-script/Code.gs`).

### Pasang sebagai aplikasi (laptop atau HP)

Monitoring Daily, Great Sales, dan Cek Stok bisa dipasang seperti aplikasi (PWA, `manifest.webmanifest` dan `sw.js`).
Tombol **Pasang aplikasi di perangkat ini** ada di halaman masuk dan di kartu "Akun dan data". Di Chrome atau Edge laptop dan Android
tombol itu langsung memasang. Di iPhone dan iPad: tombol Bagikan, lalu Tambahkan ke Layar Utama. Setelah terpasang, tombol hilang.
Service worker memakai jaringan dulu dan salinan lama hanya saat offline; data Apps Script tidak di-cache oleh service worker.

### Hypermart

Chip **Hypermart** di halaman Cek Stok menampilkan ketersediaan SKU Hypermart di semua DT (satu kartu per SKU, satu baris per DT).
Hanya cek ada atau tidak ada stok: **tanpa rata-rata jual, cover, atau status kritis**, karena kebutuhan Hypermart belum diketahui.
Status: Ada di semua DT, Ada di sebagian DT, Habis di semua DT, Tidak ada di laporan. Export Excel berisi stok per DT.
Daftar SKU diupload di tool upload, kotak "Daftar SKU", pilih **Hypermart (kolom UPC)** (file matching SKU aktif Unilever; kolom UPC dan SKU Desc).
SKU yang tidak ada di daftar harga Unilever dicocokkan lewat barcode saja, jadi stoknya tampil "Tidak ada di laporan" bila barcode tidak dikenal.

### Bedah stok (dashboard)

Di halaman Cek Stok, tombol **Bedah stok** (di atas daftar) membuka tampilan dashboard untuk satu DT (chip DT tetap berlaku).
Filter: channel (Semua / SAT / IDM), rata-rata jual 13 minggu atau 1 bulan, brand, cari SKU atau barcode, dan hanya yang ada stok.
Isinya: kartu ringkas (SKU, stok karton, habis+kritis, menipis, aman, kekurangan untuk 2 minggu), grafik status per brand dan sebaran cover,
lalu tabel rincian **Brand, SKU, atau Status**. Klik baris brand atau status untuk turun ke daftar SKU, klik judul kolom untuk mengurutkan, dan
**Unduh CSV** mengekspor SKU yang sedang tampil. Aturan status dan cover sama dengan analisa SAT/IDM. Kode: `assets/bedah-stok.js`.

### Status data di header

Bubble di header tiga halaman memakai aturan yang sama dengan tool upload: tanggal yang seharusnya sudah ada = hari ini
kalau hari kerja, kalau Minggu atau libur mundur ke hari kerja terakhir. Hijau "Sudah update", kuning "Telat N hari".
Stok dianggap telat kalau lebih dari 2 hari. Ketuk tombol i untuk melihat tanggal data dan pukul pengambilan.
Libur hanya dikenali di halaman Monitoring Harian (tab `HARI_LIBUR`); halaman lain hanya mengecualikan Minggu.

### Stock otomatis dari SBA Logbook App

Stock distributor yang diunggah tim di SBA Logbook App ikut terkirim ke tab `STOK_GUDANG` (aksi `simpanStok`),
jadi tidak perlu upload dua kali. Hanya DT yang ada di `DAFTAR_DT` yang diterima; DT lain diabaikan.

Tanpa token, karena repo SBA publik. Server menolak (balasan `skipped`) DT yang tidak terdaftar, laporan yang lebih
lama dari yang tersimpan, dan laporan dengan jumlah SKU kurang dari 50% data tersimpan. Isi tab sebelum ditimpa
disalin ke tab tersembunyi `(Backup) STOK_GUDANG` (satu generasi). Kotak "Stok Gudang DT" di tool upload tetap
ada sebagai cadangan manual.

## PO IDM (`po-idm.html`)

**Tambahan 2026-12-01**
- **Banner H-3** di atas Daftar PO: PO aktif yang expired dalam 3 hari (H-3 sampai hari terakhir), kartu bisa digeser, tombol "Konfirmasi kirim" membuka PO itu.
- **PO Mati** (tab sendiri): PO yang lewat `tgl_expired` tanpa konfirmasi. DT menjawab "Benar, stok kosong" (POST `konfirmasiKirimPo` mode `kosong`, semua PLU qty 0; server menolak bila PO belum lewat expired) atau "Sudah kirim lengkap/sebagian". Pusat bisa membatalkan jawaban (mode `batal`).
- **Rekap loss**: nilai = karton x HRG SAT barang Unilever terpetakan. Kategori: terkirim, loss kirim sebagian, loss PO Mati (stok kosong), PO Mati belum dijawab (belum dihitung loss), masih berjalan. Ekspor Excel dua sheet (Rekap, Per PO).
- **Beda harga** (tab sendiri): tabel baris PO dengan HRG SAT tidak sama dengan harga DT, plus ekspor Excel (harga PO, harga seharusnya, selisih per karton, total selisih).
- Hitungan di `assets/po-calc.js` (`hampirExpired`, `rekap`, `bedaHarga`), ekspor memakai SheetJS yang sudah dimuat halaman.

Halaman untuk memantau PO reguler Indomaret yang turun tiap hari dalam bentuk zip: PO mana yang masih aktif, apakah stok DT cukup, nilai yang hilang kalau stok kurang, dan barang kosong (Barkos) mingguan.

### Siapa yang bisa memakai

Hanya DT yang kodenya tercantum di Script Property `PO_IDM_DTS` (Apps Script, Project Settings, Script Properties). Isinya daftar `dt_kode` dipisah koma. Kalau kosong atau tidak ada, tidak ada DT yang bisa memakai halaman ini. Kode pusat (peran `pusat` di `DAFTAR_DT`) bisa melihat DT yang tercantum di `PO_IDM_DTS` dan mengurus file master. Kalau `PO_IDM_DTS` kosong, halaman (termasuk tab Master) tidak tersedia untuk siapa pun, pusat juga. Tidak ada kode akses di repo.

### Unggah harian

Buka halaman, pilih satu atau beberapa zip PO sekaligus. Zip dibaca di browser, lalu baris yang sudah rapi dikirim ke Sheet. PO yang NO PO-nya sudah ada dilewati, jadi aman kalau zip yang sama terunggah dua kali. Hasilnya tampil sebagai "N PO baru, M sudah ada".

### File master (oleh pusat)

- PLU mapping (xlsx): memetakan PLU Indomaret ke barcode dan material Unilever. Disimpan di tab `PLU_MAP`. Barang yang belum dipetakan tidak ikut hitungan stok.
- PriceList_Clean (xlsx): hanya sheet "Price List", hanya baris area Papua Maluku, kolom Harga Toko Tanpa PPN. Disimpan di tab `HARGA_IDM`. Dipakai untuk menandai PO yang HRG SAT-nya beda dari harga toko.

Mengunggah master mengganti seluruh isi tab lamanya. Halaman menampilkan jumlah baris dulu dan meminta konfirmasi sebelum menyimpan.

### Barkos mingguan

Tiap Senin unggah file Barkos (xlsx). Halaman membaca sheet `Feedback Barkos W<nn>` terbaru (sheet lain diabaikan), lalu mencocokkannya dengan PO aktif dan stok DT. Hasilnya di tab `BARKOS`.

### Konfirmasi kirim

Setiap PO punya tombol konfirmasi:

- Lengkap: semua baris dicatat terkirim sesuai qty PO.
- Sebagian: dialog meminta qty karton per barang yang benar-benar terkirim.
- Batal: hanya kode pusat, membatalkan konfirmasi sehingga PO kembali dihitung belum dikirim.

PO yang sudah dikonfirmasi tidak ikut dibagi stok.

### Tab baru di Google Sheet

Dibuat otomatis oleh Apps Script saat pertama dipakai:

- `PO_IDM`: satu baris per PO (kepala).
- `PO_IDM_DTL`: baris barang tiap PO.
- `PO_IDM_KIRIM`: catatan konfirmasi kirim (qty, mode, oleh, pada).
- `PLU_MAP`: pemetaan PLU ke barcode dan material.
- `HARGA_IDM`: harga Papua Maluku.
- `BARKOS`: barang kosong mingguan.

### Urutan deploy

1. Tempel `google-apps-script/Code.gs` terbaru ke Apps Script, isi Script Property `PO_IDM_DTS`, lalu deploy ulang Web App (Deploy, Kelola deployment, versi baru).
2. Setelah itu baru push repo supaya GitHub Pages memuat `po-idm.html` dan `assets/po-idm.js`.
3. Pusat mengunggah PLU mapping dan PriceList_Clean sekali di awal, baru DT mengunggah zip.

Urutan ini penting: halaman baru memanggil aksi Apps Script yang belum ada kalau Pages naik lebih dulu.

## Banner maintenance (`admin-status.html`)

Halaman admin untuk memunculkan pemberitahuan di Monitoring Daily, Cek Stok, dan SBA Logbook App.

- Buka `admin-status.html`, isi kode admin, pilih Normal, Banner (kuning, aplikasi tetap bisa dipakai), atau Tutup aplikasi (layar penuh), isi pesan, Simpan.
- Status disimpan di Script property `STATUS_JSON` Apps Script dan dibaca publik lewat `?view=status`. Aplikasi mengecek tiap 1 menit dan saat dibuka kembali.
- Kode admin tidak ada di repo. Hanya hash-nya di Script property `ADMIN_HASH`. Ganti kode lewat bagian "Ganti kode admin". Lima kode salah menahan semua percobaan 15 menit.
- Skrip pembaca (`assets/status-banner.js`) berdiri sendiri, jadi tetap jalan kalau skrip utama aplikasi gagal. Kalau Apps Script tidak terjangkau, SBA memakai `status.json` di repo sebagai cadangan.

### Distribusi SKU dan brief taktis

Halaman `distribusi.html` (menu Alat > Distribusi SKU, akun pusat dan DT) menampilkan distribusi tiap SKU per toko, stok DT, dan intransit. Brief taktis (nama, periode, target persen, daftar kode SKU) ditambah akun pusat dari halaman itu dan disimpan di tab `BRIEF_TAKTIS` dan `BRIEF_TAKTIS_SKU` Sheet pusat lewat foto-server (`TAKTIS.gs`). Kode dipetakan lewat Master Produk: SKUCode, parent SKU, barcode, parent barcode, lalu LEVEL-9. Desember (bulan extract) dihitung per tanggal; bulan lampau dibaca per bulan dari `TREND_OUTLET`, jadi trend per outlet bulan itu harus sudah diupload. Syarat ECO tiap brief dibaca manual: pakai saringan channel.
