# Intransit per shipment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unggah file Detention Dry, simpan intransit per shipment per DT, centang "masih di jalan" bersama, dan hitung intransit di Stock SKU Aktif serta Barkos/PO.

**Architecture:** File dibaca di browser (`po-parse.js`), baris DT dikirim ke Apps Script (`simpanIntransit`), centang shipment disimpan di tab sendiri (`tandaiIntransit`). `view=poidm` mengirim `intransit`; hitungan di `po-calc.js`; tampilan di `po-idm.js`.

**Tech Stack:** Apps Script V8, JS browser tanpa build, node:test.

**Spec:** `docs/superpowers/specs/2026-12-04-intransit-design.md`

## Global Constraints

- Fixture sintetis saja. Tidak ada data shipment/SKU nyata di repo.
- Cakupan DT sama dengan halaman PO IDM (`poIdmScope_`, properti `PO_IDM_DTS`). Ship-to party file = `dt_kode`.
- Unslop: grid 4px, satu aksen, warna hanya untuk perhatian, berat 400–600, huruf kalimat, tanpa pill/gradien.
- Total file = karton. Material = kode SKU DT.

## Review Focus

- Shipment yang di-uncheck lalu unggahan baru tanpa shipment itu: baris centang ikut terhapus (tes server Task 1).
- Unggahan dengan 0 baris DT: halaman menolak dengan pesan, server tidak menimpa (tes parse Task 2).
- Material tanpa isi karton (tidak ada di stok/pricelist): tidak dihitung ke pcs, dilaporkan "tidak cocok" (tes calc Task 2).
- `tandaiIntransit` untuk shipment DT lain atau tak dikenal: `bad_request` (tes server Task 1).
- Barkos dengan PO tapi stok terpakai habis + intransit ada: kategori `tunggu_it`, bukan `penuhi` (tes calc Task 2).

---

### Task 1: Server

**Files:** Modify `google-apps-script/Code.gs`; Test `tests/poidm-server.test.mjs`.

**Interfaces — Produces:**
- `PO_TABS.it = 'INTRANSIT'`, `PO_TABS.itm = 'INTRANSIT_MASUK'`; headers `INTRANSIT: [dt_kode, shipment, status, tgl_kirim, eta, rencana, material, deskripsi, qty_ctn, diunggah_pada, diunggah_oleh]`, `INTRANSIT_MASUK: [dt_kode, shipment, oleh, pada]`. `PO_MAX_IT = 5000`.
- POST `simpanIntransit {code, dt?, rows:[{shipment, status, tgl_kirim, eta, rencana, material, deskripsi, qty_ctn}]}` -> `{ok, rows, shipments}`. Shipment `^\d{6,12}$`, material `^\d{4,12}$`, qty >= 0.
- POST `tandaiIntransit {code, dt?, shipment, masuk:boolean}` -> `{ok}`. masuk=true menambah baris INTRANSIT_MASUK (sekali), false menghapusnya.
- `view=poidm` menambah `intransit: {pada, shipments:[[no,status,tgl_kirim,eta,rencana,ctn,masuk]], rows:[[no,material,qty_ctn]]}` atau `null`.

- [ ] Tes: simpan oleh SRG -> view memuat 2 shipment, ctn dijumlah; TMK -> forbidden; tandai masuk -> `masuk:true`; unggah ulang tanpa shipment itu -> baris INTRANSIT_MASUK hilang; tandai shipment asing -> bad_request; 5001 baris -> bad_request; tidak ada kode akses di tab.
- [ ] Implementasi, tes lulus.

### Task 2: Parse dan hitung

**Files:** Modify `assets/po-parse.js`, `assets/po-calc.js`; Test `tests/intransit.test.mjs`.

**Interfaces — Produces:**
- `MHPoParse.parseIntransit(sheets: {name: aoa}, dtKode: string) -> {rows, total, dtLain}`; sheet `SKU DET & IT` wajib (header Ship-to party, Shipment Number, Status Shipment, Act. Gds Mvmnt Date, Material, Material Description, Total); ETA dan Feedback CFS dari sheet `DET & IT` per Shipment.
- `MHPoCalc.itPeta(data) -> {sku: ctn}` dari shipment `masuk=false`; `itCocok(data) -> {cocok, tidak}` jumlah material.
- `stokAktif` baris menambah `itCtn`, `itPcs`, `wcStok`; `wc`/`kat` memakai stok+intransit.
- `barkosMatch` baris menambah `itCtn`, `itShip:[{no, eta}]`; kategori `tunggu_it` bila kategori `stok_kosong`/`po_kosong` dan itCtn > 0.

- [ ] Tes parse (aoa sintetis), tes calc (data sintetis). Implementasi, lulus.

### Task 3: Halaman

**Files:** Modify `assets/po-idm.js`, `assets/style.css`, `idm-stok.html`/`idm-barkos.html`/`po-idm.html` (?v=); Test `tests/ui/poidm.test.mjs`, fixture `tests/ui/fixtures/dummy-poidm-stok.json`.

- Kartu Intransit (Stock dan Barkos): ringkasan "N dari M shipment dihitung, X ctn", tombol "Update Intransit" (alur sama dengan Barkos: pilih file, lihat cek kecocokan, simpan), dropdown slicer Shipment (`details.po-sl` pola sama) dengan centang per shipment = dihitung; ubah centang -> `tandaiIntransit`, render ulang dari respons.
- Stock: baris menampilkan "+ X ctn intransit"; kolom Cukup memakai WC gabungan, WC stok saja kecil. Excel menambah kolom Intransit ctn dan WC stok saja.
- Barkos/PO: `BK_ACT.tunggu_it = ['Tunggu intransit', 'stok DT kosong, barang di jalan']`; baris menampilkan shipment dan ETA.
- [ ] Tes UI: kartu tampil, slicer berisi shipment fixture, baris Tunggu intransit, kolom stok. Layout audit HP/iPad/laptop tanpa overflow. Suite penuh lulus.
