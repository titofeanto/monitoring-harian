# IDM 3 halaman, Stock SKU Aktif, Barkos tren: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pecah PO IDM menjadi tiga halaman (PO Monitoring, Stock SKU Aktif, Barkos) dan tambahkan weeks cover per PLU aktif serta tren Barkos mingguan.

**Architecture:** Tiga file HTML memakai `po-idm.js` yang sama dan satu panggilan `view=poidm`. `<body data-hal>` menentukan tab yang tampil. Server menambah tiga field ke `respondPoIdm_`: `itemAktif`, `jualMgg`, `barkosHist`. Semua hitungan WC dan tren ada di `po-calc.js` supaya bisa diuji.

**Tech Stack:** Apps Script (`google-apps-script/Code.gs`), JS vanilla, SheetJS, `node --test`, headless Chrome UI test.

**Spec:** `docs/superpowers/specs/2026-12-01-idm-stok-aktif-design.md`

## Global Constraints

- Ambang WC: kritis < 3, waspada 3 sampai < 5, aman 5 sampai 13, kelebihan > 13 minggu.
- Target Barkos: paling banyak 5 per minggu. Berulang = muncul ≥ 3 minggu dalam 12 minggu riwayat terakhir.
- Jual per minggu = rata-rata 3 bulan terakhir `JUAL_SKU`, konversi sama dengan `computeStokWc_`.
- Data nyata tidak masuk repo. Fixture sintetis saja.
- Brand kit grafit 2026: weight maks 600, radius 6/8/10/16/20, tanpa pill, gradient, titik berdenyut. Cek UI dengan unslop.
- Semua aset yang diubah naik `?v=` ke versi baru yang sama.

## Review Focus

1. Barcode di item aktif kosong atau tidak cocok ke SKU mana pun: PLU masuk "Cek data", tidak crash, tidak dihitung kritis.
2. Satu barcode milik beberapa SKU: stok dan jual dijumlah, tidak dihitung ganda.
3. Stok 0 dan jual > 0: "Tidak ada stok", urut paling atas. Stok > 0 dan jual 0: "Cek data".
4. Riwayat Barkos dengan nomor minggu tanpa tahun (W52 lalu W1): urutan berdasarkan `diunggah_pada`, bukan nomor minggu.
5. File item aktif dengan baris header ganda (baris 2 mengulang "PLU"), STATUS kosong, PLU bukan 8 digit: baris header dilewati, status kosong disimpan sebagai `''` dan ikut filter "Semua".

---

### Task 1: Server: tab item aktif, jual per SKU, riwayat Barkos

**Files:**
- Modify: `google-apps-script/Code.gs` (`computeStokWc_` sekitar baris 1940, `PO_TABS`/`PO_HEADERS` sekitar 2340, `respondPoIdm_` sekitar 2399, router sekitar 392)
- Test: `tests/poidm-server.test.mjs`, `tests/stokwc.test.mjs`

**Interfaces:**
- Produces:
  - `jualMggPerSku_({harga, jual, stok, today}) -> {sku: pcsPerMinggu}`, dipakai oleh `computeStokWc_` (hasil `computeStokWc_` tidak berubah).
  - `PO_TABS.item = 'IDM_ITEM_AKTIF'`, `PO_HEADERS.IDM_ITEM_AKTIF = ['plu','deskripsi','status','frac','supplier','barcode','diunggah_pada','oleh']`.
  - `simpanItemAktif_(body)`: hanya pusat (`poIdmAuth_(body, true)`), `body.rows` 1 sampai 2000 baris `{plu, deskripsi, status, frac, supplier, barcode}`, ganti total tab. Balasan `{ok, rows}`.
  - `respondPoIdm_` menambah `itemAktif: [[plu, deskripsi, status, frac, supplier, barcode]]`, `jualMgg: {sku: number}` (DT scope, dibulatkan 0,1), `barkosHist: [{minggu, pada, plu: [..]}]` maks 12 minggu, urut `pada` naik.

- [ ] Uji: `jualMggPerSku_` dengan fixture `stokwc.test.mjs` yang ada memberi rate yang sama dengan `computeStokWc_` per SKU. Semua uji `stokwc` lama tetap hijau.
- [ ] Uji: `simpanItemAktif_` menolak peran DT (`forbidden`), menolak PLU bukan 8 digit, menulis ulang tab.
- [ ] Uji: `respondPoIdm_` mengirim `barkosHist` urut `diunggah_pada`: unggahan W52 lalu W1 menghasilkan `[52, 1]`.
- [ ] Implementasi, router `simpanItemAktif`, komentar header doc. `node --test tests/` hijau.
- [ ] Commit `feat(idm): item aktif, jual per minggu, riwayat barkos di server`.

### Task 2: Hitungan: stok aktif dan tren Barkos

**Files:**
- Modify: `assets/po-calc.js` (ekspor), `assets/po-parse.js`
- Test: `tests/po-calc.test.mjs`, `tests/po-parse.test.mjs`

**Interfaces:**
- Consumes: field Task 1.
- Produces:
  - `WC_BATAS = { kritis: 3, aman: 5, lebih: 13 }`.
  - `stokAktif(data) -> [{plu, deskripsi, status, frac, supplier, barcode, skus, stokPcs, stokCtn, jualMgg, wc, kat}]`, `kat` ∈ `'kosong','kritis','waspada','aman','lebih','cek'`, urut `kosong, kritis, waspada, aman, lebih, cek` lalu `wc` naik. `stokCtn` = floor(stokPcs / isi SKU pertama).
  - `barkosTren(data, bk) -> {minggu: [{minggu, pada, n, lebih: n > 5}], ulang: {plu: jumlahMinggu}}`. `n` tidak menghitung PLU non ULI. `bk` = hasil `barkosMatch`.
  - `parseItemAktif(aoa) -> {rows, skip}` di `po-parse.js`: cari baris header yang memuat PLU dan STATUS, lewati baris yang PLU-nya bukan 8 digit.

- [ ] Uji `stokAktif`: barcode dua SKU dijumlah; stok 0 jual 5 → `kosong`; wc 2,9 → `kritis`; 3 → `waspada`; 5 → `aman`; 13,1 → `lebih`; barcode tak cocok → `cek`; jual 0 → `cek`.
- [ ] Uji `barkosTren`: 13 minggu riwayat → hanya 12 terakhir; PLU di 3 minggu → `ulang[plu] === 3`; minggu dengan 6 barkos → `lebih: true`.
- [ ] Uji `parseItemAktif`: header ganda dilewati, STATUS kosong → `''`.
- [ ] Implementasi. `node --test tests/` hijau. Commit `feat(idm): hitungan stok aktif dan tren barkos`.

### Task 3: Halaman dan menu

**Files:**
- Create: `idm-stok.html`, `idm-barkos.html` (salinan `po-idm.html`, beda `data-hal`, judul, `<title>`)
- Modify: `po-idm.html` (`data-hal="po"`, judul "PO Monitoring"), `assets/nav.js`, `assets/po-idm.js`, `assets/style.css`, `sw.js`/manifest bila daftar file di-cache
- Test: `tests/ui/poidm.test.mjs`, fixture `tests/ui/fixtures/dummy-poidm-stok.json` (sintetis)

**Interfaces:**
- Consumes: `stokAktif`, `barkosTren`, `parseItemAktif`.
- Produces: menu grup "IDM" berisi `['poidm','PO Monitoring',…,'po-idm.html']`, `['idmstok','Stock SKU Aktif',…,'idm-stok.html']`, `['idmbk','Barkos',…,'idm-barkos.html']`.

Isi:
- `po-idm.js` membaca `document.body.dataset.hal`. Tab per halaman:
  - `po`: Daftar PO, PO Mati, Beda harga, Belum dipetakan, Master (pusat).
  - `stok`: satu panel `pStok()`, tanpa baris tab. Kepala unggah PO disembunyikan.
  - `barkos`: satu panel `pBarkos()`. Kepala unggah PO disembunyikan.
- `pStok()`:
  - ringkasan jumlah per `kat` sesuai filter;
  - filter Status `Y` (bawaan) / `N` / Semua;
  - daftar kartu di HP, tabel di ≥ 900px;
  - ekspor Excel;
  - untuk pusat, unggah xlsx item aktif (sheet SORONG terpilih bawaan, `simpanItemAktif`).
  - Kosong: "Belum ada daftar item aktif. Kode pusat mengunggah file ITEM AKTIF IDM."
- `pBarkos()`:
  - grafik batang 12 minggu (SVG inline, garis target 5, batang > 5 warna peringatan, label angka);
  - kartu "Segera penuhi" = `po_aktif`, urut berulang lalu sisa hari;
  - label "Berulang N×" untuk ulang ≥ 3;
  - tombol salin teks follow up;
  - lalu kelompok lama dan unggah.

Langkah:
- [ ] Uji UI: `idm-stok.html` dengan fixture tampil 6 kelompok dan filter N mengubah jumlah; `idm-barkos.html` menampilkan grafik 12 batang, kartu "Segera penuhi", label "Berulang 3×"; `po-idm.html` tidak lagi punya tab Barkos; nav punya 3 entri IDM.
- [ ] Implementasi, naikkan `?v=`. `node --test tests/ tests/ui/` hijau.
- [ ] Screenshot HP 390, iPad 820, laptop 1440, terang dan gelap. Cek dengan unslop dan audit layout.
- [ ] Commit `feat(idm): halaman Stock SKU Aktif dan Barkos`.

### Task 4: Dokumen dan rilis

- [ ] Spec: catat nama file dan label menu final. Memory `po-idm-project.md` diperbarui.
- [ ] Deploy hanya setelah pemilik meminta: Apps Script lewat clasp (backup dulu), Pages lewat push `main`.
- [ ] Setelah deploy: kode pusat mengunggah file item aktif Sorong dari web.
