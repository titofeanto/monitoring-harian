# SKU tidak tersedia di toko: dorong penjualan ke toko Perfect Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Data audit Perfect Store dari Power BI (SKU COTC dan NPD yang tidak tersedia per toko) dipakai untuk memberi salesman, supervisor, dan SBA daftar barang yang harus didorong ke tiap toko, supaya toko naik ke status Perfect Store.

**Architecture:** Upload tool sudah menyimpan `PS_SKU` (SKU tidak tersedia per toko) dan `PS_KAT` (SKU dicek dan tersedia per toko per kategori). Tahap berikut: API JJ membaca dua tab itu, `gs.js` menampilkan selisih ke target per toko, halaman Kunjungan Toko menampilkan daftar SKU yang harus didorong, dan stok DT dipakai untuk memisahkan SKU yang bisa didorong sekarang dari yang harus dipesan dulu.

**Tech Stack:** Apps Script (`google-apps-script/Code.gs`), JS statis (`assets/gs.js`, `assets/kunjungan.js`), tes `node --test`.

**Spec:** `docs/format-perfect-stores.md` (format file), percakapan pemilik 2026-12-12 ("jangan sampai data dari copilot mubazir untuk membantu push penjualan").

## Global Constraints

- Data penjualan, toko, dan SKU asli tidak masuk repo. Fixture sintetis.
- Kode akses tidak ditulis ke berkas mana pun. Baris supervisor di PUSAT diisi pemilik.
- Deploy hanya setelah pemilik menulis "commit live".
- Tampilan mengikuti brand grafit JJ dan memakai skill unslop: grid 4px, satu aksen, bobot 400 sampai 600, tanpa pil atau gradasi.
- Balasan ke pemilik singkat dalam bahasa Indonesia. Dokumen dan kode dalam prosa biasa.

## Review Focus

- Toko cabang (kode pusat + `-2` sampai `-8`) diaudit kelengkapan barangnya sendiri-sendiri, tapi penjualan dan salesmannya tercatat di kode pusat. Pencarian salesman, PJP, dan penjualan harus memakai kode induk (kode tanpa akhiran `-N`), sedangkan audit tetap memakai kode lengkap. Kode induk bisa berada di DT lain dari cabangnya: HADI BOGA INDONESIA EXPRESS (cabang -2 sampai -7, DT 15168388) berinduk ke PT. HADI RETAIL INDONESIA (kode `941203002101269958`, DT 15168386), jadi pencarian induk tidak boleh dibatasi pada DT cabang.
- Toko `BELUM AUDIT` tidak punya SKU: layar harus berkata "belum diaudit", jangan "semua SKU ada".
- Data audit lebih tua dari seminggu: daftar SKU bisa sudah diperbaiki di toko. Tampilkan tanggal data di tiap daftar.
- Baris `COTC` dan `NPD` untuk SKU yang sama di satu toko: jangan dihitung dua kali pada daftar gabungan.
- DT tanpa stok SKU di gudang (stok 0): SKU itu tidak boleh muncul sebagai "dorong sekarang".

## Keputusan yang perlu dari pemilik

1. Di mana daftar SKU pertama kali dilihat: halaman Kunjungan Toko (rekomendasi, salesman sudah membukanya saat kunjungan), tab Perfect Stores di Great Sales, atau keduanya.
2. Apakah SBA di LOGBOOK SBA juga melihat daftar ini. Kode toko dan daftar SKU di LOGBOOK berbeda sumber, jadi perlu pemetaan kode toko tersendiri.
3. Apakah Copilot bisa menambah SKU untuk komponen SSTD dan Banded EVB. File sekarang hanya punya SKU untuk COTC dan NPD. SOS adalah persen rak, bukan daftar SKU.

## Rumus yang dipakai

- **Selisih ke lolos:** untuk tiap toko dan KPI, `perlu = max(0, ceil(target * dicek) - tersedia)` dengan target COTC 90 persen dan NPD 70 persen. "Tambah 3 SKU lagi untuk lolos COTC" lebih berguna dari daftar 40 SKU.
- **Hampir perfect:** toko yang kurang satu komponen dan selisihnya kecil naik ke atas daftar.
- **Bisa didorong sekarang:** SKU tidak tersedia yang stok DT-nya lebih dari 0 (tab `STOK_GUDANG`, dicocokkan lewat kode SKU). Sisanya "tunggu stok".

## Tahap 0: kode induk untuk toko cabang

**Files:** Create `assets/ps-calc.js` (`MHPsCalc.indukOf`), Test `tests/ps-calc.test.mjs`.

- [ ] Tes: `indukOf('941203001300865740-3') === '941203001300865740'`, kode tanpa akhiran tidak berubah, akhiran bukan angka (`-AB`) tidak dipotong.
- [ ] Tes: cabang di DT 15168388 menemukan induknya di DT 15168386 (pencarian lintas DT, sintetis).
- [ ] Dipakai oleh tahap 3 untuk mencari salesman dan PJP toko dari `GS_TOKO` / Outlet Master.

## Tahap 1: API membaca PS_SKU dan PS_KAT (selesai sebagian)

Pembaca upload sudah jadi (commit tahap ini). Sisa:

**Files:** Modify `google-apps-script/Code.gs` (`respondGs_`, `readObjs_` untuk `PS_SKU`, `PS_KAT`), Test `tests/gslive.test.mjs` atau berkas tes baru `tests/pssku.test.mjs`.

**Interfaces:**
- Produces: `DATA.ps.sku: [{dist_kode, outlet_kode, kpi, category, sku_kode, sku_nama}]` dan `DATA.ps.kat: [{dist_kode, outlet_kode, kpi, category, dicek, tersedia}]`, sudah disaring ke DT milik pemanggil (sama seperti `GS_PS`).

- [ ] Tes: pemanggil DT hanya menerima baris DT-nya; kode pusat menerima semua.
- [ ] Implementasi: baca dua tab dengan `readObjs_`, saring dengan fungsi `own` yang sama dengan `GS_PS`.
- [ ] Tes ukuran: 1.100 baris SKU dan 900 baris kategori tidak menggandakan waktu respons lebih dari 20 persen pada fixture 100 toko.

## Tahap 2: selisih ke lolos di tab Perfect Stores

**Files:** Create `assets/ps-calc.js` (fungsi murni), Modify `assets/gs.js` (kartu toko), Test `tests/ps-calc.test.mjs`.

**Interfaces:**
- Produces: `MHPsCalc.selisih(kat, kpi, target) -> {dicek, tersedia, perlu, ok}` dan `MHPsCalc.hampirPerfect(stores, kat) -> [{outlet_kode, kurang:[komponen], perlu:{COTC,NPD}}]` urut dari yang paling dekat.

- [ ] Tes: selisih 0 bila sudah di atas target; pembulatan ke atas; `dicek` 0 menghasilkan `ok:null`.
- [ ] Tes: toko `BELUM AUDIT` tidak masuk `hampirPerfect`.
- [ ] Kartu toko menampilkan "COTC 74%, tambah 5 SKU" dan membuka daftar SKU per kategori.
- [ ] Chip baru "Hampir perfect" di daftar toko.

## Tahap 3: daftar SKU di halaman Kunjungan Toko

**Files:** Modify `assets/kunjungan-calc.js`, `assets/kunjungan.js`, `google-apps-script/Code.gs` (payload kunjungan), Test `tests/kunjungan-calc.test.mjs`.

**Interfaces:**
- Consumes: `DATA.ps.sku`, `DATA.ps.kat`, `STOK_GUDANG`.
- Produces: per toko `psSku: {tanggal, kpi:{COTC:{perlu, sku:[{kode,nama,category,stokDt}]}, NPD:{...}}}`.

- [ ] Tes: SKU dengan stok DT 0 ada di "tunggu stok", bukan di "dorong sekarang".
- [ ] Tes: toko tanpa audit menampilkan "belum diaudit".
- [ ] Tampilan: satu bagian "Dorong di toko ini" di bawah SKU KPI yang sudah ada, urut kategori, tanggal data audit di judul bagian.
- [ ] Tombol salin ringkasan toko untuk WhatsApp (nama toko, selisih, lima SKU teratas).

## Tahap 4: daftar SKU gabungan per DT untuk pemesanan

**Files:** Modify `assets/gs.js`, Test `tests/ps-calc.test.mjs`.

- [ ] `MHPsCalc.perSku(sku, stores) -> [{sku_kode, sku_nama, jumlahToko, stokDt}]` urut dari SKU yang hilang di paling banyak toko belum perfect.
- [ ] Tampilan: daftar "SKU paling banyak hilang" di tab Perfect Stores, dengan penanda stok DT 0 supaya masuk rencana order.

## Tahap 5: riwayat mingguan

**Files:** Modify `upload-tool/Code.gs`, `google-apps-script/Code.gs`.

- [ ] Tab `PS_SKU_HIST` menyimpan per toko per KPI per tanggal `dicek` dan `tersedia` (bukan daftar SKU), supaya tren per toko terlihat tanpa menambah ukuran tab.
- [ ] Tampilan: panah naik atau turun dibanding minggu lalu pada selisih ke lolos.

## Risiko dan cara berjaga

- Kode cabang berakhiran `-N` (dikonfirmasi pemilik 2026-12-12: toko cabang diaudit sendiri, penjualan lewat pusat): fungsi murni `indukOf(kode)` memotong akhiran `-N` dan dipakai di semua pencarian salesman dan penjualan. Tahap 1 menambah pemeriksaan "kode induk toko di PS tidak ada di GS_TOKO" pada hasil upload. Di daftar, cabang tampil di bawah toko induknya dengan nama cabang, dan selisih ke lolos dihitung per cabang karena status PS diberikan per cabang.
- `Total KPI Achieve` tidak selalu sama dengan jumlah komponen: layar memakai `Status PS`, bukan hitung ulang.
- Power BI hanya menyimpan bulan audit, bukan tanggal kunjungan: judul daftar menulis "data audit s/d [tanggal]", bukan "kondisi hari ini".
