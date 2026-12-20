# Pengiriman terjadwal Jasper

Fitur ini nonaktif secara bawaan. Tidak ada pesan keluar sampai administrator menyiapkan gateway WhatsApp dan mengaktifkan pemicu. Pakai gateway yang mendukung template resmi, persetujuan penerima, pemecahan laporan panjang dan deduplikasi berdasarkan Idempotency-Key. Respons HTTP 2xx dengan JSON `{"accepted":true}` berarti gateway menerima antrean, belum membuktikan pesan sampai.

1. Sinkronkan Agenda.gs dan Model.gs ke proyek Apps Script utama yang memuat Code.gs. Pastikan zona waktu Asia/Jayapura.
2. Masukkan Script Properties JAS_WEBHOOK (URL HTTPS tepercaya), JAS_TOKEN dan JAS_RUTE (array JSON). Gunakan nomor uji dan contoh fiktif `[{"id":"uji1","dt":"D01","dsr":"101","wa":"620000000000"}]`. Nomor memakai kode negara tanpa tanda plus. Rute tim memerlukan `"tim":true` sebagai pengganti dsr. Verifikasi kewenangan setiap penerima dan gunakan id unik. Rute tim mengirim nama dan angka seluruh DT ke nomor tersebut. Hapus rute ketika penanggung jawab berganti. Jangan simpan kredensial di Git.
3. Gateway menerima POST JSON dengan to, type, text, id serta Authorization Bearer. Uji dengan gateway sandbox sebelum mengaktifkan nomor produksi.
4. Buat satu pemicu berbasis waktu setiap jam untuk jalankanAgendaJasper melalui editor. JAS_AKTIF bernilai YA mengaktifkan pengiriman. Kosongkan untuk menjeda. Jadwal WIT pukul 07 briefing, 12 pemeriksaan tanggal DMS, 17 rekap sore dan Sabtu 18 laporan mingguan. Minggu dilewati. Hari libur hanya mengizinkan rekap mingguan Sabtu.
5. Cek LOG_JAS_<slot>_<id> di Script Properties dan eksekusi Apps Script. Jika gagal, periksa konfigurasi dan jalankan ulang di jam slot yang sama. Cek tanda terima akhir di gateway. Status DMS berdasarkan tanggal faktur terbaru, bukan bukti seluruh unggahan berhasil. Rekap mingguan terbatas bulan aktif dan faktur berkode toko.

Untuk rute tim, pesan siang juga membaca tab (Log) Riwayat Upload milik DT dan mencocokkan tanggal DMS serta jumlah baris positif. Tanpa tab ini, pesan menyatakan log belum tersedia.
