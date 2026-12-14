# Distribusi SKU dan brief taktis: rencana kerja

> **Untuk pelaksana:** gunakan superpowers:executing-plans (pemilik memilih native). Langkah memakai kotak centang.

**Tujuan:** halaman "Distribusi SKU" untuk pusat dan DT: distribusi tiap SKU per toko, stok DT dan intransit, brief taktis (daftar kode SKU, periode, target persen) yang ditambah pusat dari halaman.

**Arsitektur:** foto-server menulis brief ke Sheet pusat (tab `BRIEF_TAKTIS`, `BRIEF_TAKTIS_SKU`). Server utama membaca brief, memetakan kode ke SKUCode lewat MASTER_PRODUK tiap DT, menghitung pembelian per toko dari DMS_EXTRACT (bulan data, per tanggal) dan TREND_OUTLET (bulan lampau, per bulan), lalu mengirim hasil ringkas. Klien (`distribusi-calc.js` murni, `distribusi.js` tampilan) menyaring channel, salesman, bulan.

**Spesifikasi:** `docs/superpowers/specs/2026-12-14-distribusi-sku-taktis-design.md`

## Kendala global
- Kode panjang selalu teks. Semua teks dari Sheet lewat esc() di klien.
- Pusat menulis; DT hanya membaca; salesman ditolak.
- Penyimpangan dari spesifikasi: mode "SKU Fokus DT" tidak dibuat (daftar ratusan basepack tidak cocok sebagai kartu).

## Tugas
1. **Server utama, hitungan murni** (`Code.gs`): `taktisPeta_(produk, kodeList)` -> `{ item: [{ kode, nama, sku: [SKUCode], barcode }], tidakCocok: [kode] }` dengan urutan cocok SKUCode, parent_sku, barcode, parent_barcode, LEVEL-9. `taktisHitung_({ dms, trend, produk, outletMaster, dsr, kodeList, mulai, selesai, dtKode })` -> `{ bulan: ['2026-11','2026-12'], sumber: {bln:'dms'|'trend'|'kosong'}, tokos: [{ o, nama, g, ch, sm, pjp }], item: [{ kode, nama, m: [bitmask per toko] }], tidakCocok }`. Tes: `tests/taktis.test.mjs`.
2. **Server utama, respons** `respondTaktis_(me, reg)` + rute `view=taktis`: baca brief (tab pusat, kosong bila belum ada), per DT (pusat semua, DT sendiri) hitung, tambah stok (`STOK_GUDANG`) dan intransit (`INTRANSIT`) per SKUCode, cache pendek. Tes: `tests/taktis.test.mjs`.
3. **Foto-server** `TAKTIS.gs`: `taktisSimpan_`, `taktisHapus_`, validasi murni `taktisCek_`; rute di `Code.gs`. Hanya pusat. Tes: `tests/taktis-server.test.mjs`.
4. **Klien hitungan** `assets/distribusi-calc.js`: `ringkas(data, brief, saring)` -> per SKU per DT: target, beli per bulan, gabungan, persen, kurang, daftar toko belum dan sudah. Tes: `tests/distribusi-calc.test.mjs`.
5. **Klien halaman** `distribusi.html`, `assets/distribusi.js`, menu di `assets/nav.js`, gaya di `style.css`: daftar brief, kartu SKU, rincian toko, saringan, editor brief (pusat). Tes UI: `tests/ui/distribusi.test.mjs`.
6. **Pasang:** versi aset, tes penuh, commit, push, deploy foto-server dan server utama.
