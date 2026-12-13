# Penilaian 6P oleh akun DT dari Kunjungan Toko: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Akun DT (DSS dan OM) menilai 6P per toko dan per kategori dari halaman Kunjungan Toko, dengan SKU KPI JJ tersilang satu per satu.

**Architecture:** Server foto (`foto-server/P6.gs`) tetap menyimpan penilaian. Izin menilai diperluas ke akun `dt`. Penilaian memakai kode toko Outlet Master, bukan toko SBA App. Client baru `assets/kunjungan-6p.js` menggambar bagian 6P di kartu toko Kunjungan Toko, dan hitungan murni masuk `assets/p6-calc.js`. Pemetaan SKU ke 15 kategori 6P ada di Sheet PUSAT (tab `PETA_6P`), bukan di repo.

**Tech Stack:** Apps Script (`foto-server/Code.gs`, `foto-server/P6.gs`), JS statis (`assets/*.js`), tes `node --test` (`tests/p6-server.test.mjs`, `tests/p6-calc.test.mjs`, `tests/ui/*.test.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-14-6p-kunjungan-design.md`

## Global Constraints

- Salesman tidak menilai. `findMe_` sudah menolak kode salesman, dan itu tidak boleh berubah.
- Akun DT hanya membaca dan menulis baris DT-nya sendiri (`dt_kode` dari akun, bukan dari permintaan).
- Pack = SKU NPD, Market Maker, dan Banded. Product = SKU COTC.
- Foto rak wajib per kategori.
- Data nyata (toko, SKU, pemetaan kategori, foto, skor) tidak masuk repo publik. Fixture sintetis.
- Kode akses tidak ditulis ke berkas, log, atau fixture. Isian Sheet PUSAT dikerjakan pemilik.
- Riwayat penilaian dan tugas lama dibuang sekali, dengan konfirmasi pemilik sebelum dijalankan. Tugas SSTD (`kategori` berawalan `sstd_`) di `TUGAS_6P` tidak boleh ikut terbuang.
- Deploy hanya setelah pemilik menulis "Commit live". Server foto dideploy sebelum Pages.
- Tampilan mengikuti DESIGN.md dan unslop: grid 4px, teks minimal 12px, tanpa pil, bobot 400 sampai 600, satu aksen. Balasan ke pemilik singkat dalam bahasa Indonesia.

## Review Focus

1. Akun salesman memanggil simpan 6P: harus ditolak (`invalid_code`), bukan dianggap DT.
2. Akun DT meminta `dt` DT lain: `forbidden`, tidak ada baris DT lain yang bocor.
3. Kategori 6P tanpa satu pun SKU JJ untuk toko itu: Product dan Pack kembali ke isian Ya/Tidak manual, tidak otomatis lolos.
4. SKU JJ yang belum terpetakan di `PETA_6P`: tampil di bagian "Tanpa kategori" dengan jumlahnya, tidak hilang diam-diam.
5. SKU yang sama ada di NPD dan Banded (satu `bp`): dihitung sekali di Pack.
6. Silang SKU yang belum dikirim hilang saat halaman dimuat ulang: draft tersimpan di HP dan dipulihkan.
7. Pembuangan riwayat lama menghapus tugas SSTD: tidak boleh.

## File Structure

- `foto-server/Code.gs`: `bolehNilai_` dan `oleh6_` (izin).
- `foto-server/P6.gs`: `simpanPenilaian_` (toko Outlet Master, bukti SKU), `respondP6_` (`peta`), `petaSku6_`, `buang6pLama`.
- `assets/p6-calc.js`: `skuLolos`, `kelompokSku`, skor dari silang. Murni.
- `assets/app.js`: `MODEL.bpParentSku`, `CTX.p6` (muat dan kirim ke server foto). `google-apps-script/Model.gs` digenerate ulang.
- `assets/kunjungan-6p.js` (baru): gambar dan perilaku bagian 6P per toko.
- `assets/kunjungan.js`, `assets/style.css`, `index.html`: pasang bagian 6P untuk akun DT, gaya `.k6-*`, muat skrip.

---

### Task 1: Izin DT dan toko Outlet Master di server foto

**Files:**
- Modify: `foto-server/Code.gs` (`bolehNilai_`), `foto-server/P6.gs` (`oleh6_`, `simpanPenilaian_`, `buatTugas_`, `kirimLaporan_` memakai izin yang sama)
- Test: `tests/p6-server.test.mjs`

**Interfaces:**
- Produces: `bolehNilai_(me) -> boolean` (true untuk `pusat` dan `dt`, termasuk `spv`). `oleh6_(me) -> 'pusat' | 'spv:<dt>' | 'dt:<dt>'`. `simpanPenilaian_` menerima `toko` berupa kode Outlet Master (`/^[A-Za-z0-9_-]{1,20}$/`) dan tidak lagi mencocokkan ke daftar SBA App.

- [ ] **Step 1: Tulis tes gagal** di `tests/p6-server.test.mjs` (pola vm yang sudah dipakai berkas itu): `akun DT biasa boleh menilai`, `akun salesman ditolak invalid_code`, `akun DT dengan dt DT lain forbidden`, `toko berkode Outlet Master diterima tanpa daftar SBA`, `kode toko dengan spasi atau simbol bad_request`, `oleh tercatat dt:<kode>`.
- [ ] **Step 2: Jalankan** `TMPDIR=/private/tmp/claude-501/s/362263976387/scratchpad/t/ node --test tests/p6-server.test.mjs`. Hasil yang diharapkan: tes baru gagal.
- [ ] **Step 3: Implementasi** `bolehNilai_ = me => me.peran === 'pusat' || me.peran === 'dt'`, `oleh6_` tiga cabang, dan ganti pengecekan `toko6_(...).some` di `simpanPenilaian_` dengan regex kode toko. Pesan galat lama "toko supermarket SBA App" dihapus.
- [ ] **Step 4: Jalankan tes** yang sama. Hasil yang diharapkan: semua lulus.
- [ ] **Step 5: Commit** `feat: akun DT boleh menilai 6P dengan toko Outlet Master`.

### Task 2: Bukti SKU tersilang di penilaian

**Files:**
- Modify: `foto-server/P6.gs` (`simpanPenilaian_`, `nilaiOut_`, header `PENILAIAN_6P`, `pasang6p`)
- Test: `tests/p6-server.test.mjs`

**Interfaces:**
- Consumes: `simpanPenilaian_(body)` dari Task 1.
- Produces: body menerima `sku_product` dan `sku_pack`, masing-masing `{ada: string[], total: number}`. Bila ada, `product` atau `pack` dihitung server: `total > 0 && ada.length >= total`, mengabaikan nilai `product`/`pack` kiriman. Kolom baru `sku_product`, `sku_pack` (teks JSON `{"ada":[...],"total":N}`). `nilaiOut_` mengembalikan `sku_product` dan `sku_pack` sebagai objek atau `null`.

- [ ] **Step 1: Tulis tes gagal**: `sku_product lengkap menjadikan product true walau body product false`, `sku_pack kurang satu menjadikan pack false`, `total 0 jatuh ke nilai product kiriman`, `ada lebih panjang dari 500 kode ditolak bad_request`, `penilaian tanpa sku_* tetap berjalan (SBA lama dan pusat)`.
- [ ] **Step 2: Jalankan tes**, hasil yang diharapkan: gagal.
- [ ] **Step 3: Implementasi** di `simpanPenilaian_` sebelum perhitungan skor. Tambah dua kolom di akhir header `PENILAIAN_6P` agar tab lama tetap terbaca (`tab6_` menambah kolom yang kurang).
- [ ] **Step 4: Jalankan tes**, hasil yang diharapkan: lulus.
- [ ] **Step 5: Commit** `feat: penilaian 6P menyimpan bukti silang SKU Product dan Pack`.

### Task 3: Pemetaan SKU ke kategori 6P (`PETA_6P`)

**Files:**
- Modify: `foto-server/P6.gs` (`petaSku6_`, `respondP6_`, `TAB6`, `pasang6p`)
- Test: `tests/p6-server.test.mjs`

**Interfaces:**
- Produces: `petaSku6_() -> {[parentSku: string]: string}` memetakan Parent SKU ke kunci kategori 6P. Sumbernya `GS_KAT_PRODUK` (sku, category) di PUSAT dan tab baru `PETA_6P` (kolom `category`, `kategori6`, isi oleh pemilik; satu category boleh ke satu kategori 6P). `respondP6_` menambah `peta` ke keluaran, dan `toko` boleh kosong.

- [ ] **Step 1: Tulis tes gagal** dengan fixture sintetis: `parent SKU dipetakan lewat category lalu PETA_6P`, `category tanpa baris PETA_6P tidak masuk peta`, `kategori6 yang tidak aktif di KONFIG_6P dibuang`, `GS_KAT_PRODUK kosong menghasilkan peta kosong tanpa galat`.
- [ ] **Step 2: Jalankan tes**, hasil yang diharapkan: gagal.
- [ ] **Step 3: Implementasi** `petaSku6_` dengan cache script 10 menit. `pasang6p` membuat tab `PETA_6P` kosong dengan header.
- [ ] **Step 4: Jalankan tes**, hasil yang diharapkan: lulus.
- [ ] **Step 5: Commit** `feat: peta SKU ke kategori 6P dari PETA_6P`.

### Task 4: Hitungan murni silang SKU per kategori

**Files:**
- Modify: `assets/p6-calc.js`
- Test: `tests/p6-calc.test.mjs`

**Interfaces:**
- Produces, di `window.MHP6Calc`:
  - `kelompokSku(items, peta, bpParentSku) -> {kategori: {product: Sku[], pack: Sku[]}, tanpa: Sku[]}`. `items` = daftar `{bp, nama, jenis}` SKU KPI toko (jenis COTC, NPD, MM, BANDED, THEMATIC dari `MHKunjCalc`). COTC masuk `product`. NPD, THEMATIC, MM, BANDED masuk `pack`. SKU dengan `bp` sama dihitung sekali. SKU yang parent-nya tidak ada di `peta` masuk `tanpa`.
  - `skuLolos(daftar, ada: Set|string[]) -> {total, ada, lolos: boolean|null}`; `lolos` null bila `total` 0.

- [ ] **Step 1: Tulis tes gagal**: `COTC masuk product, NPD MM BANDED masuk pack`, `bp ganda NPD dan BANDED dihitung sekali`, `SKU tanpa peta masuk tanpa`, `skuLolos 3 dari 3 lolos, 2 dari 3 tidak`, `daftar kosong lolos null`.
- [ ] **Step 2: Jalankan** `node --test tests/p6-calc.test.mjs`, hasil yang diharapkan: gagal.
- [ ] **Step 3: Implementasi** dua fungsi murni dan ekspor.
- [ ] **Step 4: Jalankan tes**, hasil yang diharapkan: lulus.
- [ ] **Step 5: Commit** `feat: hitungan silang SKU Product dan Pack per kategori 6P`.

### Task 5: Model dan koneksi ke server foto

**Files:**
- Modify: `assets/app.js` (`bpParentSku` di model; `CTX.p6` di panggilan `window.MHKunj.render`), `google-apps-script/Model.gs` (generate: `node google-apps-script/gen-model.mjs`)
- Test: `tests/kunjungan-model.test.mjs`

**Interfaces:**
- Produces: `MODEL.bpParentSku: {[bp]: parentSku}` dari `MASTER_PRODUK` (`parent_sku` per `LEVEL-9`, nilai terbanyak). `CTX.p6 = {aktif: boolean, muat(tgl) -> Promise<{kategori, penilaian, peta, tugas}>, kirim(body) -> Promise<{ok, skor}>}`; `aktif` true hanya untuk peran `dt` (bukan `sales`, bukan pusat) dan `APP_CONFIG.FOTO_URL` terisi. Panggilan memakai `AUTH_CODE` dan `MODEL.dt.kode`.

- [ ] **Step 1: Tulis tes gagal** di `tests/kunjungan-model.test.mjs`: `bpParentSku memetakan LEVEL-9 ke parent_sku`, `bp tanpa parent_sku tidak masuk peta`.
- [ ] **Step 2: Jalankan tes**, hasil yang diharapkan: gagal.
- [ ] **Step 3: Implementasi** di parser master app.js dan `CTX.p6`; jalankan `node google-apps-script/gen-model.mjs`.
- [ ] **Step 4: Jalankan** `node --test tests/kunjungan-model.test.mjs tests/model-gs.test.mjs`, hasil yang diharapkan: lulus.
- [ ] **Step 5: Commit** `feat: model memuat parent SKU per basepack dan jalur 6P`.

### Task 6: Bagian Penilaian 6P di kartu toko

**Files:**
- Create: `assets/kunjungan-6p.js`
- Modify: `assets/kunjungan.js` (panggil `window.MHKunj6P.render(toko, CTX)` untuk akun DT), `assets/style.css` (`.k6-*`), `index.html` (muat skrip, naikkan `?v=`)
- Test: `tests/ui/kunjungan-6p.test.mjs`, fixture sintetis `tests/ui/fixtures/dummy-6p.json`, stub server foto di `tests/ui/serve.mjs`

**Interfaces:**
- Consumes: `MHP6Calc.kelompokSku`, `MHP6Calc.skuLolos`, `CTX.p6`, `MODEL.bpParentSku`, `toko.kpi[jenis]` (item `{bp, nama}` dari `ada` dan `kurang`).
- Produces: `window.MHKunj6P.render(toko, CTX) -> html string` dan `window.MHKunj6P.bind(rootEl, CTX)`.

Perilaku yang harus ada: (a) satu bagian terlipat "Penilaian 6P" per kartu toko, hanya untuk akun DT; (b) per kategori yang punya SKU: daftar SKU Product dan Pack dengan kotak silang (target 48 px), progres "n dari m"; (c) Price, Placement (facing Unilever dan total), Preposition, Promo sebagai tombol Ya/Tidak; (d) foto rak wajib, kamera belakang, dikecilkan di HP; (e) tombol Simpan per kategori memanggil `CTX.p6.kirim`; (f) draft silang dan isian disimpan di `localStorage` per tanggal, toko, dan kategori, dan dipulihkan saat dimuat ulang; (g) bagian "Tanpa kategori" menampilkan jumlah SKU yang belum terpetakan; (h) kategori tanpa SKU JJ memakai Ya/Tidak manual untuk Product dan Pack; (i) penilaian hari ini yang sudah tersimpan tampil sebagai skor dan bisa diubah di hari yang sama; (j) tombol "Buat tugas perombakan" untuk kategori di bawah skor 6, memakai jalur `buatTugas_` yang ada.

- [ ] **Step 1: Tulis tes UI gagal**: `akun DT melihat bagian Penilaian 6P, akun salesman tidak`, `menyilang semua SKU Product mengubah progres ke m dari m`, `draft silang bertahan setelah dimuat ulang`, `Simpan tanpa foto menampilkan galat dan tidak memanggil server`, `SKU tanpa peta muncul di Tanpa kategori`, `kategori tanpa SKU memakai Ya/Tidak manual`.
- [ ] **Step 2: Jalankan** `TMPDIR=... node --test tests/ui/kunjungan-6p.test.mjs`, hasil yang diharapkan: gagal.
- [ ] **Step 3: Implementasi** `assets/kunjungan-6p.js` (penggambaran dan interaksi) dan pasang di `kunjungan.js`. Gaya mengikuti DESIGN.md. Foto memakai pengecil yang sudah dipakai Foto Toko (cari helper di `assets/foto.js`, jangan menulis ulang).
- [ ] **Step 4: Jalankan tes UI** `kunjungan-6p`, `kunjungan`, `nav` dan `layout-audit` satu per satu, hasil yang diharapkan: lulus (tes UI sering menggantung bila digabung, jalankan terpisah).
- [ ] **Step 5: Commit** `feat: bagian Penilaian 6P di Kunjungan Toko untuk akun DT`.

### Task 7: Pembuangan riwayat lama

**Files:**
- Modify: `foto-server/P6.gs` (`buang6pLama`)
- Test: `tests/p6-server.test.mjs`

**Interfaces:**
- Produces: `buang6pLama(konfirmasi: string) -> {penilaian: number, tugas: number}`. Fungsi dijalankan dari editor Apps Script oleh pemilik. `konfirmasi` harus persis `'BUANG'`. Fungsi menyalin `PENILAIAN_6P` dan `TUGAS_6P` ke tab cadangan bertanggal, lalu menghapus semua baris `PENILAIAN_6P` dan baris `TUGAS_6P` yang `kategori`-nya tidak berawalan `sstd_`.

- [ ] **Step 1: Tulis tes gagal**: `tanpa konfirmasi BUANG melempar galat dan tidak mengubah apa pun`, `tugas sstd_ tetap ada`, `cadangan dibuat sebelum penghapusan`.
- [ ] **Step 2: Jalankan tes**, hasil yang diharapkan: gagal.
- [ ] **Step 3: Implementasi** fungsi, dengan kunci skrip.
- [ ] **Step 4: Jalankan tes**, hasil yang diharapkan: lulus.
- [ ] **Step 5: Commit** `feat: buang6pLama dengan cadangan dan konfirmasi`.

### Task 8: Deploy dan langkah pemilik

Hanya setelah pemilik menulis "Commit live" (subagent Sonnet yang menjalankan).

- [ ] Server foto: salin `foto-server` ke folder deploy segar, `clasp push -f`, `clasp deploy -i <id deployment foto>`, tarik ke folder lain dan bandingkan. Jangan `clasp pull` di dalam repo.
- [ ] Pages: rebase, push, verifikasi `curl` bahwa `kunjungan-6p.js` live.
- [ ] Pemilik mengisi tab `PETA_6P` (category ke kategori 6P) dan memastikan Product Hierarchy sudah diupload (mengisi `GS_KAT_PRODUK` dan `parent_sku` di master).
- [ ] Setelah pemilik mengonfirmasi lagi secara tertulis, pemilik menjalankan `buang6pLama('BUANG')` dari editor. Agen tidak menjalankannya.
- [ ] Perbarui memori `kunjungan-sku-2026-12.md`.
