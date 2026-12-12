# To-do kunjungan toko: rencana kerja

> Untuk pelaksana: pakai superpowers:executing-plans. Tanpa commit, push, atau deploy sampai pemilik setuju.

**Tujuan:** DSR mencentang to-do per toko di Rute hari ini, dan aplikasi membandingkan centang SKU dengan data sistem.
**Arsitektur:** logika murni di `assets/todo-calc.js`; antrean HP + sinkron di `assets/todo-store.js`; tampilan di `assets/kunjungan.js`; dua aksi POST baru di server utama.
**Spec:** `docs/superpowers/specs/2026-12-12-todo-kunjungan-design.md`

## Global Constraints
- Tanpa input penjualan; centang tidak masuk skor, insentif, atau ranking.
- Tanggal selalu WIT (UTC+9). Teks UI bahasa Indonesia, tanpa em dash dan tanpa emoji.
- Akun salesman hanya boleh menulis baris miliknya (kode_dsr dari registri, bukan dari body).
- Peringatan "tidak terbaca" tidak boleh muncul sebelum tanggal extract melewati tanggal kunjungan.

## Review Focus
- Antrean offline terkirim dua kali: hasil tetap satu baris (kunci tanggal|dsr|toko).
- Centang dibatalkan saat belum terkirim: baris terhapus di server setelah sinkron.
- Bulan berganti: centang bulan lalu tidak dibandingkan (status `lewat`).
- Body server berisi kode_dsr orang lain: diabaikan.
- Daftar item kosong (toko tanpa SKU KPI): hanya lima tugas tetap.

### Task 1: Logika murni `assets/todo-calc.js` (`window.MHTodoCalc`)
**Files:** Create `assets/todo-calc.js`; Test `tests/todo-calc.test.mjs`
**Produces:**
- `TUGAS: [[kunci, label]]` dengan kunci `pajangan, stok, harga, promo, pic`.
- `skuItems(tokoRow) -> [{key:'JENIS:bp', jenis, bp, nama}]` dari `kpi[j].kurang`.
- `statusSku(rec, tokoRow, tanggalData) -> {key: 'terbaca'|'menunggu'|'tidak'|'lewat'}`.
- `ringkas(recs, tokoByKode, tanggalData) -> {tugas, sku, terbaca, menunggu, tidak, tidakList:[{toko, nama, tanggal}]}`.
- `ubah(state, tanggal, toko, jenis, key, ts) -> state baru` (state = peta `tanggal|toko` ke `{tanggal,toko,tugas:[],sku:[],pada,terkirim}`); `belumKirim(state)`; `gabung(state, barisServer)` (baris belum terkirim di HP menang).
- [ ] Tulis tes: skuItems hanya SKU kurang; statusSku empat status (termasuk tanggal extract sama dengan tanggal kunjungan = menunggu, bulan berbeda = lewat); ubah dua kali pada item yang sama = batal; gabung mempertahankan baris belum terkirim.
- [ ] Jalankan, lihat gagal. Implementasikan, jalankan, lolos.

### Task 2: Server `google-apps-script/Code.gs`
**Files:** Modify `Code.gs` (konstanta tab `TODO_KUNJUNGAN`, header `['tanggal','kode_dsr','dt_kode','toko','tugas','sku','pada']`; `simpanTodo_(body)`, `muatTodo_(body)`; dua baris di `doPost`); Test `tests/todo-server.test.mjs`
**Kontrak:** `simpanTodo` body `{code, rows:[{tanggal, toko, tugas:[], sku:[]}]}`, maks 40 baris, tanggal tidak lebih dari 1 hari ke depan dan tidak lebih dari 14 hari ke belakang, tugas hanya dari daftar putih, kunci SKU `^[A-Z]+:[A-Za-z0-9_.-]{1,20}$`, maks 80 SKU per baris. Upsert per tanggal|dsr|toko, baris tanpa tugas dan SKU dihapus, baris lebih tua dari 45 hari dibuang. `muatTodo` body `{code}` mengembalikan `{rows}` milik DSR itu saja. Kode bukan salesman: `forbidden`.
- [ ] Tes: salesman menulis dan membaca; body `kode_dsr` orang lain diabaikan; kode dt/pusat ditolak; tugas tak dikenal ditolak; dua kali kirim sama = satu baris; baris kosong menghapus; tanggal di luar rentang ditolak.
- [ ] Jalankan, gagal; implementasi; lolos.

### Task 3: Antrean HP dan sinkron `assets/todo-store.js` (`window.MHTodoStore`)
**Files:** Create `assets/todo-store.js`
**Produces:** `muat(kunci) -> state`, `simpan(kunci, state)` (localStorage, try/catch), `sinkron({kirim, ambil, kunci}) -> Promise<{terkirim, gagal}>` yang mengirim `belumKirim` per 40 baris lalu menggabung hasil `ambil`. Kunci localStorage memuat kode DSR dan DT.
- [ ] Tes unit dengan localStorage palsu: gagal kirim membiarkan terkirim=false; sukses menandai terkirim; dua sinkron berturut-turut tidak mengirim ulang.

### Task 4: Tampilan di Kunjungan Toko
**Files:** Modify `assets/kunjungan.js`, `assets/app.js` (teruskan `post` dan `kode` ke konteks render), `assets/style.css`, `index.html` (skrip + versi); Test `tests/ui/kunjungan.test.mjs`
**Isi:** pada filter Rute hari ini kartu toko mendapat `<details class="td">` berisi lima tugas dan SKU kurang (tombol centang `aria-pressed`, target sentuh 44 px), kemajuan "3/5 tugas, 1/4 SKU", dan label status kirim. Kartu "Hasil Anda dan sistem" di atas daftar. Akun pusat atau DT yang melihat DSR lain: hanya baca (tanpa centang).
- [ ] Tes layar: centang tersimpan, status "menunggu" saat extract belum lewat, "tidak terbaca" tampil dengan toko dan SKU, mode baca saja untuk akun non salesman, tanpa gulir mendatar di 390 px.

### Penutup
- [ ] Naikkan versi aset; jalankan `node --test tests/*.test.mjs` dan tes layar Kunjungan; ledger hasil; laporkan tanpa deploy.
