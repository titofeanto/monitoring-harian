# Audit system design Jendela Jasper (9 Des 2026)

Cakupan: `google-apps-script/Code.gs`, `foto-server/` (Code.gs, P6.gs), `upload-tool/Code.gs`, `assets/*.js`, `sw.js`.
Dicek terhadap daftar pendek konsep system design yang relevan untuk PWA statis + Google Apps Script.
Cara cek: membaca kode dan grep. Tidak ada uji beban, tidak ada akses ke Sheet atau log produksi.

Status: **Aman** = sudah ditangani. **Perlu perhatian** = ada celah nyata. **Tidak bisa dicek dari kode** = perlu dilihat di konsol Google.

## Ringkasan

| # | Konsep | Status |
|---|---|---|
| 1 | Caching (server) | Aman |
| 2 | Cache invalidation (PWA + data) | Aman |
| 3 | Rate limiting / tebak kode | Aman |
| 4 | Race conditions (tulis bersamaan) | Aman, dengan catatan antrean |
| 5 | Retries + backoff | Aman untuk baca, sengaja tidak untuk tulis |
| 6 | Idempotency | Sebagian besar aman |
| 7 | Timeouts | **Perlu perhatian** |
| 8 | Backups | **Perlu perhatian** |
| 9 | Monitoring, logging, alerts | **Perlu perhatian** |
| 10 | CI/CD | **Perlu perhatian** |
| 11 | Secrets / kode akses | Aman, dengan catatan |
| 12 | XSS | Aman di titik yang dicek |
| 13 | CORS / CSRF | Aman |
| 14 | Feature flags, health check, rollback | Aman |
| 15 | Cron jobs | Tidak bisa dicek dari kode |
| 16 | Latency / cold start | Aman, ditutupi cache lokal |

## Rincian

### 1. Caching — Aman
- `Code.gs:89-91`: data mentah per DT disimpan di `CacheService` 5 menit, dipecah per 90 KB karena batas 100 KB per item.
- `foto-server/Code.gs:120`: daftar toko SBA App di-cache 6 jam (file sekarang 25 KB, di bawah batas 90 KB).
- Di HP: `gs.js:53-57` menyimpan respons terakhir di `localStorage`, jadi layar langsung tampil walau Apps Script lambat.

### 2. Cache invalidation — Aman
- `sw.js`: jaringan dulu, salinan cache hanya saat offline. Data Apps Script tidak disentuh service worker. Versi cache (`mh-shell-v7`) dihapus saat versi baru aktif.
- Setelah tulis, cache server DT itu dibersihkan (`clearCacheFor_`, `Code.gs:510`). Ada juga `?admin=clearCache` untuk peran pusat.
- Layar menyebut jam data tersimpan saat gagal memperbarui (`gs.js:92`).

### 3. Rate limiting — Aman
- `noteBadCode_` (`Code.gs:222`): kode salah dihitung per 10 menit; mulai 20 percobaan balasan ditahan 2 detik, mulai 50 ada peringatan log. Kode benar tidak terkena.
- Kode admin punya kunci lunak sendiri (`Code.gs:2127`). `simpanStok` punya pembatas per DT (`stok_rl_`, `Code.gs:1950`).
- Hitungan tidak atomik (diakui di komentar). Cukup untuk tujuan memperlambat tebakan.

### 4. Race conditions — Aman, dengan catatan
- Semua jalur tulis memakai `LockService.getScriptLock()` (16 tempat di Code.gs, 15 di upload-tool, foto-server juga).
- Catatan: script lock berlaku untuk seluruh proyek, jadi semua penulisan antre satu per satu dengan tunggu 30 detik. Saat ramai (misal semua DT upload pagi hari), permintaan yang menunggu >30 detik gagal dengan `server_error` berisi "Lock timeout". Belum ada pesan yang ramah untuk kasus itu. Risiko rendah dengan jumlah pengguna sekarang.

### 5. Retries + exponential backoff — Aman
- Baca: `app.js:528`, `gs.js:20`, `foto.js:30` mencoba ulang sampai 4 kali, jeda 1,5 / 3 / 4,5 / 6 detik. Ini backoff linear, bukan eksponensial; untuk jumlah pengguna sekarang tidak masalah.
- Tulis (`postApi`, `kirim`) tidak dicoba ulang otomatis. Ini benar: tulis yang diulang bisa tercatat dua kali.
- Foto yang gagal terkirim masuk antrean di HP (`foto.js:41-58`) dan dikirim lagi saat online.

### 6. Idempotency — Sebagian besar aman
- `simpanHasil`: upsert per periode, kirim dua kali hasilnya sama.
- `simpanPoIdm`: `no_po` yang sudah ada dilewati.
- `unggahFoto`: satu foto per toko per jenis, foto baru menggantikan yang lama. Kalau koneksi putus setelah server menyimpan, antrean mengirim ulang; hasil akhirnya tetap satu foto (yang lama dibuang ke tempat sampah Drive). Aman.
- `simpanStok`: laporan lebih lama dari yang tersimpan diabaikan.
- Tombol kirim dikunci saat mengirim (`foto.js:119`, `p6.js:208,223`).

### 7. Timeouts — Perlu perhatian
- Tidak ada `AbortController` di satu pun `fetch` di `assets/`. Di sinyal lemah, permintaan bisa menggantung sampai batas browser (bisa lebih dari 1 menit) sebelum retry jalan.
- `status-banner.js:51` hanya menampilkan layar gagal setelah 15 detik; ia tidak membatalkan permintaannya.
- Saran: bungkus `fetch` baca dengan batas waktu sekitar 20 detik (lebih dari waktu baca Apps Script yang wajar), lalu biarkan retry yang sudah ada bekerja. Untuk tulis, beri pesan "belum pasti terkirim, cek lagi" bukan "gagal".

### 8. Backups — Perlu perhatian
- Hanya `STOK_GUDANG` yang disalin ke tab cadangan sebelum ditimpa (`Code.gs:34`). Upload-tool juga punya 5 jalur backup.
- `upsertHasil_` (`Code.gs:481-509`) memakai `clearContents()` lalu `setValues()` tanpa salinan dulu. Kalau eksekusi berhenti di antara dua langkah itu (batas waktu 6 menit, error kuota), tab `HASIL_PERHITUNGAN` kosong. Pemulihan hanya lewat Version History Google Sheets, manual.
- Tidak ada salinan terjadwal Sheet pusat ke file lain. Version History tidak melindungi dari file terhapus atau izin dicabut.
- Saran: salin Sheet pusat mingguan ke folder Drive lewat time-driven trigger, dan tulis ulang `upsertHasil_` supaya menulis data baru dulu lalu menghapus sisa baris.

### 9. Monitoring, logging, alerts — Perlu perhatian
- `exceptionLogging: STACKDRIVER` aktif di ketiga proyek, jadi error tercatat di Cloud Logging.
- Hampir semua error ditangkap lalu dikembalikan sebagai `{error:'server_error'}` tanpa `console.error`. Akibatnya error itu tidak muncul di log; hanya pengguna yang melihatnya.
- Tidak ada alert keluar (tidak ada `MailApp`). Satu-satunya peringatan adalah `console.warn` untuk tebakan kode.
- Saran: tambahkan `console.error` di setiap `catch` paling luar (`doGet`, `doPost`), lalu pasang notifikasi error di halaman Executions Apps Script, atau kirim email harian ringkas kalau ada error.

### 10. CI/CD — Perlu perhatian
- Ada 40+ file tes (`npm test`), tapi tidak ada `.github/workflows`. Tes hanya jalan kalau dijalankan manual.
- Deploy frontend: GitHub Pages dari branch, langsung live begitu push.
- Deploy Apps Script: manual lewat editor (README baris 73-84).
- Saran: GitHub Action sederhana yang menjalankan `npm test` di setiap push dan pull request, supaya perubahan yang merusak hitungan ketahuan sebelum sales melihatnya.

### 11. Secrets / kode akses — Aman, dengan catatan
- URL Web App di `config.js` aman dipublikasikan karena data hanya keluar dengan kode akses yang cocok.
- Kode admin disimpan sebagai hash (`adminHash_`, `Code.gs:2150`). Kolom "oleh" tidak pernah menyimpan kode (`Code.gs:58`). `auditKodeAkses()` tersedia untuk mengecek kode pendek atau hanya angka.
- Catatan: kode akses dikirim lewat query string GET (`?code=`). Tidak masuk riwayat browser karena lewat `fetch`, tapi bisa tercatat di log jaringan perantara. Kode juga disimpan di `localStorage` (risikonya hanya kalau ada XSS, lihat #12).
- Catatan: `simpanStok` dan `view=tugas` tidak memakai kode akses; dijaga validasi dan token tugas. Ini keputusan desain yang sudah didokumentasikan.

### 12. XSS — Aman di titik yang dicek
- Ada sekitar 150 pemakaian `innerHTML`. Yang dicek (gs.js, status-banner.js, fresh.js, foto) semua melewatkan teks dari Sheet lewat `esc()`.
- Tidak semua 150 titik dibaca satu per satu. Risiko yang tersisa: satu titik lupa `esc()` pada teks dari Sheet (nama toko, nama salesman). Nama salesman di foto diisi bebas oleh pengirim, jadi titik itu yang paling penting untuk dicek.

### 13. CORS / CSRF — Aman
- POST memakai `text/plain` supaya tidak ada preflight (`app.js:541`). Tidak ada cookie sesi, jadi CSRF tidak berlaku; setiap tulis butuh kode akses di body.

### 14. Feature flags, health check, rollback — Aman
- Spanduk maintenance dikendalikan dari Script Property (`view=status`, `setStatus`), dengan cadangan lewat file statis (`status-banner.js:34-38`). Ini berfungsi sebagai feature flag dan health check sekaligus.
- Rollback: frontend lewat `git revert`; Apps Script lewat Manage deployments, pilih versi lama.

### 15. Cron jobs — Tidak bisa dicek dari kode
- Tidak ada `ScriptApp.newTrigger` di kode. Kalau ada trigger terjadwal, itu dibuat manual di editor. Perlu dicek di menu Triggers tiap proyek Apps Script.

### 16. Latency / cold start — Aman
- Apps Script lambat di panggilan pertama. Ini ditutupi cache server 5 menit dan salinan lokal di HP, jadi sales melihat data lama sambil data baru dimuat.

## Urutan perbaikan yang disarankan

1. **Backup Sheet pusat mingguan** dan perbaiki `upsertHasil_` (#8). Kehilangan data paling mahal.
2. **`console.error` + notifikasi error** (#9). Sekarang error hanya terlihat oleh pengguna.
3. **Timeout di fetch** (#7). Paling terasa oleh sales di lapangan.
4. **GitHub Action `npm test`** (#10).
5. Cek satu per satu `innerHTML` yang memuat nama salesman (#12).
