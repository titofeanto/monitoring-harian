# Trading Term Toko Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Halaman Trading Term (pusat + spv) dengan rekap budget promo konsumen, pembayaran, upload UID dan klaim, plus link baca-saja per grup toko.

**Architecture:** Server di `foto-server/TT.gs` (proyek yang sudah punya Drive, token link, `DAFTAR_DT`), data di Sheet terpisah (Script Property `TT_ID`). Halaman menghitung semua angka lewat modul murni `assets/tt-calc.js`; server hanya simpan/baca dan menyaring peran.

**Tech Stack:** Apps Script (V8), HTML/JS tanpa build, SheetJS 0.18.5 dari cdnjs (sudah dipakai po-idm), `node --test` + Chrome headless (`tests/ui/serve.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-10-trading-term-design.md`

## Global Constraints

- Repo publik: tidak ada angka TT, kode outlet asli, nama klaim asli di repo. Fixture sintetis saja (outlet `9400000000000000xx`, grup "Grup Uji A/B").
- Tidak commit, push, deploy, atau bump `?v=` sebelum pemilik setuju.
- Budget masuk = `promosi_uang × 1.11`. Bulan pakai klaim = bulan `periode_awal`.
- Total baris klaim = `total_promo` bila diisi, selain itu `qty_promo × nilai_promo`; keduanya diisi dan beda → pakai `total_promo`, `dicek = 'Y'`.
- Akses: pusat semua grup; spv hanya grup dengan `dt_kode` = DT-nya; peran dt (salesman) ditolak `forbidden`. Pembayaran (tambah/ubah) dan token link: pusat saja. Upload UID/klaim: pusat dan spv (grup DT sendiri).
- Link toko: tanpa `catatan_internal`, VRR, TMI/TTS, `bukti_file_id`; hanya komponen `tampil_toko = Y`.
- UI: DESIGN.md, unslop (sentence case, satu tombol utama per layar, tanpa warna baru, bobot 400-600), ponsel 390 px tanpa gulir mendatar.
- Penyimpangan dari spec (disengaja): upload UID dan klaim ditaruh di tab "Upload" pada `tt.html`, bukan di upload tool, supaya semua TT di satu server (`foto-server`) dan bisa dari HP. Dilaporkan ke pemilik.

## Review Focus

- UID memuat retur (Full/partial Return, nilai negatif) dan baris "Salesman: ..." → retur ikut dijumlah, baris non-faktur dilewati (uji di Task 1).
- Upload ulang UID bulan + DT yang sama, atau klaim outlet + program + periode yang sama → baris lama diganti, tidak dobel (Task 2).
- Barcode dari Excel terbaca angka (8999999572709 atau 8.999999572709E12) → disimpan teks 13 digit tanpa ".0" (Task 1).
- Token dicabut lalu link lama dibuka → "Link tidak berlaku", tanpa data (Task 2, Task 4).
- spv DT A meminta grup DT B atau menyimpan klaim ke grup DT B → `forbidden` (Task 2).

---

### Task 1: Modul hitung `tt-calc.js`

**Files:**
- Create: `assets/tt-calc.js` (pola `window.MHFotoCalc`, IIFE, tanpa DOM)
- Test: `tests/tt-calc.test.mjs` (muat lewat `vm.runInNewContext` seperti `tests/foto-calc.test.mjs`)

**Interfaces:**
- Produces `window.MHTTCalc`:
  - `parseUid(rows: any[][], outlets: string[]) -> { dt: string, bulan: string, faktur: Faktur[], dilewati: number }` — rows = `sheet_to_json(header:1)` Sheet1; `dt` dari parameter sheet tidak di sini (diisi pemanggil). `Faktur = {tgl:'YYYY-MM-DD', no_faktur, outlet_kode, billing_type, gross, promosi_barang, promosi_uang, discount, ppn, nilai_faktur, no_faktur_pajak, bulan:'YYYY-MM'}`. Header dicari per nama (`TGL.Faktur`, `No Faktur`, `Outlet`, `Gross Sales`, `Billing Type`, `Promosi Barang`, `Promosi Uang`, `Discount`, `P.P.N`, `Nilai Faktur`, `No.Faktur Pajak`), tidak per posisi. `bulan` = bulan terbanyak; error `{error:'multi_bulan'}` bila >1 bulan.
  - `dtDariParam(rows: any[][]) -> string` — kode 8 digit sebelum `~` di sheet "Selected Parameters".
  - `parseKlaim(rows: any[][]) -> { baris: Klaim[], ditolak: {baris:number, alasan:string}[], total: number, dicek: number }` — header: `barcode, nama_barang, qty_promo, nilai_promo, total_promo` (huruf kecil, spasi → `_`). `Klaim = {barcode, nama_barang, qty_promo, nilai_promo, total_promo, dicek:'Y'|''}`.
  - `teksKode(v) -> string` — angka/teks ke string digit tanpa desimal.
  - `ringkasGrup(d: GrupData, tahun: number) -> Ringkas` — `GrupData = {plan:[], target:[], faktur:[], klaim:[], bayar:[]}` (baris tab). `Ringkas = { bulan:[{b:'YYYY-MM', gross, masuk, terpakai, sisa, saldo, diskon}], kuartal:[{q:1..4, target, gross, pct, plan21a, masuk, plan3x, diskon}], komponen:[{kode, komponen, plan_fy, plan_q:[4], bayar_q:[4], dipotong, diajukan, cara_bayar}], add:[...TT_BAYAR kode ADD], total:{target, gross, masuk, terpakai, saldo} }`.
  - `untukToko(r: Ringkas, plan) -> Ringkas` — buang komponen `tampil_toko !== 'Y'` dan field `catatan_internal`, `vrr`.

- [ ] **Step 1: Tulis tes gagal** `tests/tt-calc.test.mjs`:
  - `parseUid`: fixture 6 baris (header, baris "Salesman: 011- X", faktur outlet A gross 1000000 promosi_uang 50000, retur outlet A gross −200000, faktur outlet lain, faktur tanggal Date) → `faktur.length === 2`, `dilewati === 1` (outlet lain), Σgross = 800000; dua bulan → `{error:'multi_bulan'}`.
  - `dtDariParam([[null],[ '15168386~ADITAMA CITRA PAPUA GT']]) === '15168386'`.
  - `teksKode(8999999572709) === '8999999572709'`, `teksKode('8999999572709.0') === '8999999572709'`, `teksKode(' 0899 ') === '0899'`.
  - `parseKlaim`: baris {qty 10, nilai 1500} → total 15000; {qty 5, total 7000} → 7000; {qty 4, nilai 2300, total 6900} → 6900 dan `dicek 'Y'`; baris tanpa barcode → ditolak `{baris:5, alasan:'barcode kosong'}`; baris "TOTAL" → diabaikan (tidak ditolak); `total === 28900`, `dicek === 1`.
  - `ringkasGrup`: faktur Jan promosi_uang 100000 → masuk 111000; klaim periode_awal 2026-01-28 total 150000 → terpakai Jan 150000, sisa −39000; Feb masuk 111000 tanpa klaim → saldo 72000; kuartal 1 target dari `target` bu TOTAL q1; komponen 2.2b bayar Q1 16350000 status dipotong → `dipotong 16350000`.
  - `untukToko`: komponen `tampil_toko:'N'` hilang; tidak ada kunci `catatan_internal` di JSON.
- [ ] **Step 2:** `node --test tests/tt-calc.test.mjs` → FAIL (`MHTTCalc` undefined).
- [ ] **Step 3:** Implementasi di `assets/tt-calc.js`. Tanggal Date/serial Excel/teks `dd/mm/yyyy` → ISO (pakai pola `normDate_` upload-tool).
- [ ] **Step 4:** `node --test tests/tt-calc.test.mjs` → PASS.

### Task 2: Server `foto-server/TT.gs`

**Files:**
- Create: `foto-server/TT.gs`
- Modify: `foto-server/Code.gs` (routing doGet/doPost, header dokumentasi)
- Test: `tests/tt-server.test.mjs` (harness `setup()` disalin dari `tests/p6-server.test.mjs`, tambah prop `TT_ID` dan tab TT_*)

**Interfaces:**
- Consumes: `readReg_`, `findMe_`, `jsonMe_`, `jsonOut_`, `noteBadCode_`, `TZ`, folder Drive dari `Code.gs`.
- Produces endpoint:
  - `GET ?view=tt&code=` → `{mode:'tt', boleh_bayar:bool, grup:[{grup_id,nama,dt_kode,tahun,outlet:[{kode,nama}]}], data:{<grup_id>: GrupData}, link:{<grup_id>: token|''} (pusat saja)}`.
  - `GET ?view=ttbukti&code=&id=` → `{mode:'ttbukti', data:'data:...;base64,'}` (pusat/spv grup sendiri).
  - `GET ?view=tttoko&t=` → `{mode:'tttoko', grup:{nama,tahun}, data:GrupData tanpa bukti_file_id/catatan_internal/vrr}`; token tidak aktif → `{error:'not_found', message:'Link tidak berlaku.'}`.
  - `POST simpanFakturTT {code, dt, bulan, faktur:Faktur[]}` → ganti semua baris TT_FAKTUR dengan dt+bulan sama; outlet di luar TT_OUTLET ditolak diam (dihitung `dibuang`). Balas `{ok, disimpan, dibuang}`.
  - `POST simpanKlaimTT {code, grup_id, outlet_kode, program, periode_awal, periode_akhir, baris:Klaim[]}` → `batch_id` = `outlet|program|periode_awal|periode_akhir`; ganti batch sama. `bulan_pakai = periode_awal.slice(0,7)`.
  - `POST simpanBayarTT {code, grup_id, id?, kode, kuartal, brief, mekanisme, nominal, tgl_tanda_terima, status, tgl_potong, bukti?:'data:image/jpeg|application/pdf;base64,...'}` → pusat saja; bukti ≤ 2 MB ke subfolder Drive `Bukti TT`; `id` ada = ubah.
  - `POST linkTT {code, grup_id, cabut:bool}` → pusat saja; buat token 64 hex baru (lama otomatis mati) atau cabut.
  - `pasangTT()` sekali dari editor: buat tab dengan header spec bila belum ada.
- Header tab persis spec (TT_GRUP, TT_OUTLET, TT_PLAN, TT_TARGET, TT_FAKTUR, TT_KLAIM, TT_BAYAR). Semua kolom teks (`jadiTeks_`) kecuali angka.

- [ ] **Step 1: Tes gagal** `tests/tt-server.test.mjs` (data sintetis 2 grup: G1 dt 15241000, G2 dt 77700000):
  - `view tt` kode pusat → 2 grup, `link` ada; kode spv 15241000 → hanya G1, tanpa `link`, `boleh_bayar false`; kode dt → `forbidden`.
  - `simpanFakturTT` dua kali bulan sama → TT_FAKTUR tidak dobel; outlet asing → `dibuang 1`.
  - `simpanKlaimTT` spv DT A ke G2 → `forbidden`; upload ulang batch → baris lama terganti.
  - `simpanBayarTT` oleh spv → `forbidden`; oleh pusat dengan bukti → `bukti_file_id` terisi, file di Drive mock.
  - `linkTT` → `tttoko&t=<token>` berisi data tanpa `bukti_file_id`/`catatan_internal`; setelah `cabut` → `not_found`; token format salah → `not_found`.
- [ ] **Step 2:** `node --test tests/tt-server.test.mjs` → FAIL.
- [ ] **Step 3:** Implementasi `TT.gs` + routing di `Code.gs`.
- [ ] **Step 4:** `node --test tests/tt-server.test.mjs tests/foto-server.test.mjs tests/p6-server.test.mjs` → PASS semua.

### Task 3: Halaman `tt.html` (daftar grup, halaman grup, upload, pembayaran, link)

**Files:**
- Create: `tt.html` (salin kerangka `foto.html`: boot, login, appScreen, `data-page="tt"`), `assets/tt.js`
- Modify: `assets/nav.js` (item `['tt', 'Trading Term', 'doc', 'tt.html']` di grup Alat, tampil hanya bila `masuk.peran === 'pusat'` atau spv — pakai `bolehUpload` yang sudah ada), `assets/style.css` (kelas `tt-*` seperlunya, reuse token), `tests/ui/serve.mjs` hanya bila perlu hook.
- Create: `tests/ui/fixtures/dummy-tt.json` (sintetis, 2 grup, 3 bulan, 1 batch klaim, 3 pembayaran, satu bulan saldo minus)
- Test: `tests/ui/tt.test.mjs` (pola `tests/ui/foto.test.mjs`)

**Interfaces:**
- Consumes: `MHTTCalc` (Task 1), endpoint Task 2, `MHUtil.esc`, `MHBoot`, `MHWho`, `MHFresh`, `MHKecil.kecilkan` (bukti foto), `XLSX`.
- Layar: daftar grup (urut: saldo promo minus dulu, lalu pembayaran diajukan terbanyak) → klik grup → `st-seg` tab Ringkasan / Promo konsumen / Pembayaran / Upload / Link toko (Link hanya pusat; Pembayaran tombol tambah hanya `boleh_bayar`). Hash `#g=<grup_id>&t=<tab>`.
- Upload: pilih jenis (UID / Klaim). UID: file → `dtDariParam` + `parseUid` → pratinjau (bulan, jumlah faktur, Σ promo + PPN) → "Simpan". Klaim: pilih outlet (select dari `grup.outlet`), program (Best Deal, NED, Rafaksi, Lainnya + teks), tanggal mulai/selesai → file → pratinjau total + daftar ditolak + jumlah dicek → "Simpan". Tautan unduh `assets/Template_Klaim_Promo_TT.xlsx`.
- Pembayaran: `<dialog>` form (kode: select dari plan + "ADD - di luar plan", kuartal, brief, mekanisme, nominal, tanggal tanda terima, status, tanggal potong, bukti foto/PDF). PDF dikirim apa adanya (≤ 2 MB), foto lewat `kecilkan`.

- [ ] **Step 1: Tes UI gagal** `tests/ui/tt.test.mjs`: (a) daftar 2 grup, grup saldo minus di atas, tanpa gulir mendatar di 390; (b) `?click=[data-g="G1"]|[data-tab="promo"]` → tabel bulan memuat "Melebihi budget" untuk bulan minus; (c) `[data-tab="bayar"]` → tombol "Tambah pembayaran" ada untuk pusat; (d) fixture spv (`dummy-tt-spv.json`) → tanpa tab Link, tanpa tombol tambah.
- [ ] **Step 2:** `node --test tests/ui/tt.test.mjs` → FAIL.
- [ ] **Step 3:** Implementasi `tt.html`, `assets/tt.js`, CSS, nav, fixture; buat `assets/Template_Klaim_Promo_TT.xlsx` (header + 1 contoh baris sintetis + legenda) dengan skrip Python di scratchpad.
- [ ] **Step 4:** `node --test tests/ui/tt.test.mjs tests/ui/nav.test.mjs` → PASS.

### Task 4: Halaman link toko `tt-toko.html`

**Files:**
- Create: `tt-toko.html` (pola `tugas.html`: tanpa login, tanpa menu), `assets/tt-toko.js`, `tests/ui/fixtures/dummy-tt-toko.json`
- Test: tambah ke `tests/ui/tt.test.mjs`

**Interfaces:** Consumes `GET ?view=tttoko&t=`, `MHTTCalc.ringkasGrup`, `untukToko`.
- Isi: judul nama grup + tahun, target vs pencapaian per kuartal, komponen (plan, terbayar, status), promo konsumen per bulan (masuk, terpakai, sisa, saldo) dan daftar batch klaim. Error → "Link tidak berlaku. Minta link baru ke Unilever."

- [ ] **Step 1:** Tes: render fixture → tidak ada teks "catatan" internal dan tidak ada `bukti`; respons `{error:'not_found'}` (fixture `dummy-tt-mati.json`) → pesan link tidak berlaku; 390 px tanpa gulir mendatar.
- [ ] **Step 2:** FAIL. **Step 3:** implementasi. **Step 4:** PASS.

### Task 5: Data awal Sheet "Trading Term" (di luar repo)

**Files:** skrip `scratchpad/tt-seed.py` (tidak di repo), keluaran `scratchpad/Trading_Term_2026_seed.xlsx`.

- [ ] **Step 1:** Baca sheet `P.SM` 5 file TT (Timika Makmur: sheet `TRADING TERM 2026`) → TT_PLAN (kode, komponen, induk, fy, q1-q4, mekanisme = REMARKS, catatan_internal = bagian "Saran ..." dari REMARKS, `tampil_toko` Y kecuali kosong, `cara_bayar`: 2.1a/3.x faktur, 4.1 tenaga, lainnya klaim) dan TT_TARGET (PC/BW/HC/FOODS/TOTAL, FY 2025, FY 2026, Q1-Q4).
- [ ] **Step 2:** TT_GRUP (5 grup, dt_kode: Timika Makmur dan Hadi = 15168386, lainnya = 18078740) dan TT_OUTLET (kode yang dikonfirmasi pemilik 2026-12-11; Boswesen dan Kilo 10 menyusul).
- [ ] **Step 3:** Cek: Σ plan 2.1a per grup sama dengan sel EST Value file asli; cetak tabel cek.
- [ ] **Step 4:** Saat deploy disetujui: buat Sheet di Drive pemilik dari xlsx ini (Drive connector `create_file` konversi ke Sheet), isi `TT_ID`.

### Task 6: Verifikasi menyeluruh

- [ ] `node --test --test-concurrency=3 tests/ tests/ui/` → semua lulus (upload/lap/poidm Intransit boleh diulang sendiri bila gagal karena beban).
- [ ] `node tests/fuzz/xss.sweep.mjs` → 0 sink.
- [ ] `node tests/ui/unslop-audit.mjs` → tidak ada pelanggaran baru dibanding sebelum perubahan.
- [ ] `node tests/ui/layout-audit.mjs` untuk `tt` dan `tt-toko` di 390, 1024, 1440 → tanpa gulir mendatar.
- [ ] Screenshot 390 light + 1440 light + 390 dark: daftar, promo, pembayaran (dialog), upload pratinjau, link toko; kirim ke pemilik.
- [ ] `git status --short`: hanya file plan ini. Tidak ada commit.
