# Banded dan Weekly FOP dari Extract Harian Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Banded dan Weekly FOP per salesman dan per BU dihitung server dari `OUTLET_MASTER` + `SKU_KPI` (jenis BANDED) + `DMS_EXTRACT` + `TREND_OUTLET`, naik tiap hari, tanpa `GS_TOKO`, `GS_BANDED_SKU`, `GS_BULANAN`.

**Architecture:** Dua fungsi pure baru di `google-apps-script/Code.gs` membentuk input mesin (toko per DT dengan daftar basepack Banded masing-masing, dan riwayat basepack kuartal dari trend). `computeSalesRank_` dipakai ulang; hanya cara ia menghitung Banded berganti dari kode SKU ke basepack (LEVEL-9). Satu varian (`pilihan` atau `semua`) dihitung per permintaan dan di-cache terpisah. Klien (Ranking, Jasper Saya, Laporan) mengirim `toko=` dan menampilkan label varian.

**Tech Stack:** Google Apps Script (Code.gs, dites lewat `tests/helpers/load-gs.mjs`), JS klien tanpa build, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-13-banded-fop-extract-design.md`

## Global Constraints

- Rumus Weekly FOP dan ambang Banded tidak berubah (`fop_weekly` 3, `banded_spm` 0,8, `banded_minis` 0,7 dari `GS_CONFIG`).
- Assortment, Perfect Store, R2G tidak disentuh.
- `GS_TOKO`, `GS_BANDED_SKU`, `GS_BULANAN` tidak dibaca lagi oleh jalur Ranking; tab dibiarkan di Sheet.
- Salesman (peran `sales`) selalu varian `semua`; parameter `toko` diabaikan untuk peran itu.
- Bawaan varian untuk peran lain: `pilihan`.
- Kode toko: awalan kode DT dipotong (aturan `computeSalesRank_`), dibandingkan sebagai teks.
- Bulan trend dipakai hanya bila lebih awal dari bulan data dan satu kuartal (`monQuarter_`); bulan data hanya dari extract.
- Respons Ranking tetap tanpa kode toko, nama toko, kode SKU (`rankPublicRow_`; tes `respondrank.test.mjs` b).
- Teks UI bahasa Indonesia, tanpa em dash. Naikkan `?v=` skrip yang berubah di `index.html`.
- Tidak ada commit atau push tanpa kata dari pemilik. Deploy Apps Script: salin `Code.gs` ke `Code.js` dan `Model.gs` ke `Model.js` di folder `gas-main`.

## Review Focus

1. `SKU_KPI` belum berisi jenis BANDED untuk satu grup (COTC dan Market Maker masih menunggu perbaikan upload): toko grup itu tidak masuk penyebut Banded, bukan dihitung 0; respons membawa alasan `daftar_banded_kosong`. Tes: Task 1 dan Task 3.
2. Kolom remark tidak ada atau semua `OTHERS`: varian `pilihan` kosong dengan alasan `tanpa_toko_pilihan`, tidak crash, tidak pindah ke `semua`. Tes: Task 1 dan Task 4.
3. Kode toko di Outlet Master, extract, dan trend berbeda awalan kode DT: harus tetap cocok. Tes: Task 2.
4. Kuartal lintas tahun (Jan 2027 tidak boleh memakai Des 2026) dan trend kosong. Tes: Task 2.
5. Peran sales mengirim `toko=pilihan`: tetap `semua` dan tidak ada kode toko di JSON. Tes: Task 4.

---

## File Structure

- `google-apps-script/Code.gs`: tambah `rankStoresFromRef_`, `rankPriorFromTrend_`; ubah `computeSalesRank_`, `salesRankForDt_`, `respondRank_`; sesuaikan semua pemanggil `salesRankForDt_`.
- `assets/rank.js`, `assets/jasper.js`, `assets/lap.js`: kirim dan tampilkan varian; buang cadangan "hitungan JJ".
- `index.html`: naikkan versi skrip.
- Tes: `tests/salesrank.test.mjs` (ubah), `tests/rankref.test.mjs` (baru), `tests/respondrank.test.mjs` (ubah), `tests/lap.test.mjs` (ubah), `tests/ui/*` bila menyentuh Ranking.

Sebelum mulai: `git pull --rebase` (cabang tertinggal 7 commit dari origin), lalu `git checkout -- assets/lap.js index.html tests/lap.test.mjs` untuk membuang kerja "hitungan JJ" yang belum di-commit (diputuskan dibuang di spec). Catatan: perubahan `index.html` oleh sesi lain ikut hilang bila belum di-commit; periksa `git diff index.html` dulu dan simpan bagian yang bukan versi lap.js.

### Task 1: Toko dan daftar Banded dari referensi

**Files:**
- Modify: `google-apps-script/Code.gs` (dekat `asrtChannelOf_`, ~baris 998)
- Create: `tests/rankref.test.mjs`

**Interfaces:**
- Produces: `rankStoresFromRef_(in_) -> { stores: Store[], alasan: string[] }`
  - `in_ = { outletMaster: any[][], skuKpi: any[][], cfg: object, dtKode: string, tanggal: 'YYYY-MM-DD' }`
  - `Store = { o: string, g: 'SPM'|'MINIS', pilihan: boolean, bp: string[] }` (`bp` = basepack Banded untuk toko itu; `[]` bila daftar grupnya kosong)
  - `alasan` berisi `'daftar_banded_kosong'` bila tidak ada baris BANDED sama sekali, `'tanpa_toko_pilihan'` bila tak satu toko pun `pilihan`.

- [ ] **Step 1: Tes gagal** di `tests/rankref.test.mjs` (pakai `loadGs`, pola seperti `tests/salesrank.test.mjs`). Kasus:
  - `toko aktif SPM dan MINIS masuk, LAIN dan nonaktif tidak`: Outlet Master header `Outlet Code, Outlet Type Desc, Outlet sub-Type Description, Banner Desc, Active`; baris aktif `LOCAL SUPERMARKET`, `LOCAL MINIS`, `WARUNG`, dan satu `Inactive`; harapan `stores.map(s=>s.g)` = `['SPM','MINIS']`.
  - `pilihan dari Remark bila kolom ada, kalau tidak Banner Desc`: nilai `LOCAL SPM` (cfg `remark_spm`) dan `TOP 1000 LOCAL MINIS` (`remark_minis`) → `pilihan:true`; `OTHERS` → false.
  - `awalan kode DT dipotong`: `dtKode:'DT1'`, kode `DT1ABC` → `o:'ABC'`.
  - `bp per toko: baris sub-type mengalahkan baris type`: SKU_KPI (`jenis, channel, LEVEL-9, nama, berlaku_sd`) `BANDED|LOCAL SUPERMARKET|BP1`, `BANDED|MINIMARKET CHAIN|BP2` untuk toko sub-type `MINIMARKET CHAIN` bertype SPM → `bp:['BP2']`.
  - `channel di SKU_KPI dinormalkan`: baris `BANDED|SPM|BP3` cocok toko grup SPM bila tidak ada baris persis.
  - `berlaku_sd lebih awal dari tanggal dilewati`.
  - `alasan`: tanpa baris BANDED → `daftar_banded_kosong`; tanpa remark cocok → `tanpa_toko_pilihan`.
- [ ] **Step 2: Jalankan** `node --test tests/rankref.test.mjs`. Expected: FAIL `rankStoresFromRef_ is not a function`.
- [ ] **Step 3: Implementasi** `rankStoresFromRef_` di `Code.gs`. Aturan: kolom aktif `Active` bernilai `ACTIVE|Y|YES|1|TRUE` (tanpa kolom = aktif); grup lewat `asrtChannelOf_` pada `Outlet Type Desc`; remark = kolom `Remark` bila header ada, bila tidak `Banner Desc`, dicocokkan ke `monList_(cfg.remark_spm)` untuk SPM dan `monList_(cfg.remark_minis)` untuk MINIS (huruf besar); pencocokan SKU_KPI persis (huruf besar) pada sub-type lalu type, lalu cadangan `asrtChannelOf_(channelBaris) === g`; kunci basepack dari kolom `LEVEL-9`; `sd` dibandingkan seperti `daftarUntuk` di `assets/kunjungan-calc.js`.
- [ ] **Step 4: Jalankan** tes yang sama. Expected: PASS.
- [ ] **Step 5: Commit** `git add tests/rankref.test.mjs google-apps-script/Code.gs && git commit -m "feat: toko dan daftar Banded dari Outlet Master dan SKU_KPI"` (hanya setelah pemilik setuju commit).

### Task 2: Riwayat basepack kuartal dari trend

**Files:**
- Modify: `google-apps-script/Code.gs`
- Test: `tests/rankref.test.mjs`

**Interfaces:**
- Produces: `rankPriorFromTrend_(in_) -> { prior: { [outlet: string]: { [bp: string]: true } }, lengkap: boolean }`
  - `in_ = { trend: any[][] /* outlet|bulan|sku */, produk: any[][], bulan: 'YYYY-MM', dtKode: string }`
  - `lengkap` = true bila setiap bulan kuartal yang mendahului `bulan` ada di trend minimal satu outlet. Bulan pertama kuartal: `lengkap` true (tidak ada yang mendahului).

- [ ] **Step 1: Tes gagal**: (a) bulan `2026-11`, trend `2026-10` outlet `X` SKU `S1` (→ BP1 di MASTER_PRODUK) → `prior.X.BP1`; (b) trend `2026-09` (kuartal lain) diabaikan; (c) `bulan 2027-01` tidak memakai `2026-12`; (d) kode `DT1X` dipotong jadi `X`; (e) trend kosong → `prior:{}`, `lengkap:false` untuk bulan `2026-11`; (f) bulan sama dengan bulan data tidak dipakai; (g) SKU tanpa basepack dilewati.
- [ ] **Step 2: Jalankan** `node --test tests/rankref.test.mjs`. Expected: FAIL fungsi tidak ada.
- [ ] **Step 3: Implementasi** `rankPriorFromTrend_`; kolom `sku` berisi kode dipisah koma; peta SKU→basepack dari `MASTER_PRODUK` (`SKUCode`, `LEVEL-9`) seperti di `computeSalesRank_`; pakai `monQuarter_`.
- [ ] **Step 4: Jalankan** tes. Expected: PASS.
- [ ] **Step 5: Commit** `feat: riwayat Banded kuartal dari TREND_OUTLET`.

### Task 3: Mesin Ranking memakai basepack

**Files:**
- Modify: `google-apps-script/Code.gs:1209-1345` (`computeSalesRank_`)
- Modify: `tests/salesrank.test.mjs`, `tests/dsrtotal.test.mjs:103`

**Interfaces:**
- Consumes: `Store`, `prior` dari Task 1 dan 2.
- Produces: `computeSalesRank_({ dms, produk, outletMaster, dsr, stores: Store[], prior, cfg, dtKode, moq })` (input `bandedSku` dan `hist` dihapus). Bentuk keluaran tidak berubah, ditambah `out.catatan.tokoTanpaDaftar` (jumlah toko dengan `bp` kosong).

- [ ] **Step 1: Ubah tes lama** di `tests/salesrank.test.mjs` dan `tests/dsrtotal.test.mjs` ke input baru (stores `{o,g,pilihan,bp}`, `prior`), tambah:
  - `banded hit: toko membeli 4 dari 5 basepack SPM = 0,8 -> tercapai`; `3 dari 5 -> tidak`.
  - `basepack dari trend kuartal dihitung terbeli`.
  - `toko dengan bp kosong tidak masuk penyebut Banded`, tetap masuk FOP.
  - `retur membuat qty bersih <= 0 -> tidak terbeli`.
  - `FOP tidak berubah`: kasus 3 minggu ISO yang sudah ada tetap lulus.
- [ ] **Step 2: Jalankan** `node --test tests/salesrank.test.mjs tests/dsrtotal.test.mjs`. Expected: FAIL pada input baru.
- [ ] **Step 3: Implementasi**: buang pembentukan `monitored` dari remark dan `prior` dari `hist`; iterasi `in_.stores`; daftar Banded toko = `s.bp` yang BU-nya (dari `sku2bp` terbalik, BU basepack = BU SKU pertama yang memetakannya) sama dengan BU berjalan; terbeli bila `bpNet[bu][o][bp] > 0` atau `prior[o][bp]`; ambang dari `s.g`. Hapus `catatan.bandedTanpaBu` berbasis SKU atau ganti hitung basepack tanpa BU.
- [ ] **Step 4: Jalankan** kedua tes. Expected: PASS.
- [ ] **Step 5: Commit** `refactor: Banded per basepack di computeSalesRank_`.

### Task 4: Kabel server, varian, cache

**Files:**
- Modify: `google-apps-script/Code.gs`: `salesRankForDt_` (~1835), `respondRank_` (~1782), pemanggil di ~853, ~1792, ~2526 (cari dengan `grep -n "salesRankForDt_" google-apps-script/Code.gs`), bagian `view=rank` di `doGet` (~141)
- Modify: `tests/respondrank.test.mjs`

**Interfaces:**
- Consumes: `rankStoresFromRef_`, `rankPriorFromTrend_`, `computeSalesRank_` (Task 1 sampai 3).
- Produces: `salesRankForDt_(r, cfg, variant) -> hasil computeSalesRank_ + { dist_kode, dist_nama, stores, alasan: string[], riwayatLengkap: boolean }` dengan `variant` `'pilihan'|'semua'`; `respondRank_(me, reg, toko)`; `?view=rank&toko=pilihan|semua`; respons membawa `toko: 'pilihan'|'semua'` dan per DT `alasan`.

- [ ] **Step 1: Tes gagal** di `tests/respondrank.test.mjs`: (a) `?view=rank&code=kodeP&toko=semua` mengembalikan `toko:'semua'`, tanpa param `toko:'pilihan'`; (b) peran sales kirim `toko=pilihan` → `toko:'semua'`; (c) cache terpisah: dua varian memanggil `salesRankForDt_` masing-masing dengan variannya (stub mencatat argumen); (d) JSON tetap tanpa bidang terlarang; (e) `alasan` per DT ikut di `dts[]` untuk `daftar_banded_kosong`. Ganti stub `readObjs_` tanpa tab HO.
- [ ] **Step 2: Jalankan** `node --test tests/respondrank.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implementasi**: `salesRankForDt_` memakai `payload.tabs.OUTLET_MASTER`, `SKU_KPI`, `TREND_OUTLET`, `MASTER_PRODUK` (periksa dengan `grep -n "function getPayload_"` bahwa payload ini utuh, bukan versi `salesView_`); stores dari `rankStoresFromRef_` lalu saring `pilihan` bila varian `pilihan`; kunci cache `rank_v3_<sheet_id>_<builtAt>_<variant>_<rankSig_([SKU_KPI, cfg])>`; `respondRank_` cache `respondrank_v4_<variant>`; hapus pembacaan `GS_TOKO`, `GS_BANDED_SKU`, `GS_BULANAN` di jalur ini; sesuaikan tiga pemanggil lain (Monitoring admin ~853 memakai `semua`; ~2526 memakai `semua`). Bila `stores` varian kosong, hasil tetap `{bu:{}}` dengan `alasan`.
- [ ] **Step 4: Jalankan** `node --test tests/respondrank.test.mjs tests/salesrank.test.mjs tests/rankref.test.mjs tests/mon.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Ranking varian pilihan dan semua dari extract`.

### Task 5: Klien memilih dan menampilkan varian

**Files:**
- Modify: `assets/rank.js` (fetch ~baris 15-20), `assets/jasper.js`, `assets/lap.js`, `index.html` (versi skrip)
- Modify: `tests/lap.test.mjs`, `tests/ui/lap.test.mjs`, tes UI Ranking bila ada (`grep -ln "rank" tests/ui/*.mjs`)

**Interfaces:**
- Consumes: respons `toko`, `dts[].alasan`.
- Produces: `window.MHToko = { get(): 'pilihan'|'semua', set(v), bolehPilih(peran): boolean }` di `assets/rank.js`; simpan di `localStorage` kunci `mh_toko_view` dengan try/catch. `bolehPilih` false untuk peran `sales`.

- [ ] **Step 1: Tes gagal**: (a) `MHToko.bolehPilih('sales') === false`, `'spv'` dan `'pusat'` true; (b) URL fetch memuat `toko=semua` setelah `set('semua')`; (c) Laporan menulis label `Banded (toko pilihan HO)` atau `Banded (semua outlet)` mengikuti `rank.toko`; (d) tidak ada kata "hitungan JJ" di keluaran Laporan; (e) alasan `daftar_banded_kosong` menampilkan "Daftar SKU Banded belum diupload", `tanpa_toko_pilihan` menampilkan "Belum ada toko ditandai remark di Outlet Master"; (f) UI Ranking menampilkan tombol pilih varian untuk spv dan tidak untuk sales.
- [ ] **Step 2: Jalankan** `node --test --test-concurrency=1 tests/lap.test.mjs tests/ui/lap.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implementasi**: tambah param `toko` ke URL di `fetchRank` dan fetch Jasper; tombol dua pilihan di kepala Ranking dan Laporan (hanya bila `bolehPilih`); label varian di baris Banded dan FOP; ganti `alasan()` agar membaca alasan server; hapus `dariKunjungan`, `kpiJJ`, `ketKpi` jika masih ada; naikkan `?v=` `rank.js`, `jasper.js`, `lap.js` di `index.html`.
- [ ] **Step 4: Jalankan** tes di atas. Expected: PASS.
- [ ] **Step 5: Commit** `feat: pilih toko pilihan atau semua outlet di Ranking dan Laporan`.

### Task 6: Verifikasi menyeluruh dan serah-terima

**Files:**
- Test: seluruh `tests/`

- [ ] **Step 1:** `node --test tests/*.test.mjs` dengan `run_in_background`. Expected: semua lulus (sekitar 590 plus tes baru); bila UI hang, ulangi `tests/ui` dengan `--test-concurrency=1`.
- [ ] **Step 2:** Tinjauan akhir satu kali oleh pembaca segar atas diff cabang (lihat skill pelaksana).
- [ ] **Step 3:** Setelah pemilik setuju deploy: salin `Code.gs` dan `Model.gs`, `clasp push -f`, `clasp deploy -i <id>`; dorong Pages. Periksa `?view=rank` dari ponsel pemilik.
- [ ] **Step 4 (milik pemilik, tidak diblokir kode):** upload `SKU_KPI` jenis BANDED (COTC dan Market Maker menyusul), upload trend per outlet, isi kolom `Remark` di Outlet Master. Setelah itu bandingkan Banded dan FOP Oktober Timika dengan `GS_SCORECARD` (tanggal 23 Okt); catat selisih dan penyebabnya di spec.
