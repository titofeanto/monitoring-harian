# Foto Toko: Visibility, Banded, Promo

Tanggal: 2026-12-05. Status: disetujui pemilik (rancangan, Drive lewat Apps Script, foto di samping AVA), dibangun, belum deploy.

## Maksud

Perfect Store membantu BU Partnership menambah insentif. Visibility (dokumentasi pajangan tiap minggu) dan Activity (banded dan promo lengkap) belum punya data. Salesman memotret per toko dari web app, Supervisor DT menilai.

## Keputusan pemilik

- Foto per toko, boleh lebih sering dari seminggu sekali.
- Hanya satu foto terbaru per toko per jenis. Foto baru menggantikan yang lama, yang lama masuk tempat sampah Drive.
- Toko hanya yang ada di daftar SBA App (`data/stores.json` repo Perfect-Stores). Di luar itu tidak perlu difoto.
- Tanpa AI. Foto masuk antrean cek Supervisor.
- Salesman mengunggah lewat halaman web. Penyimpanan di Drive pemilik lewat Apps Script.
- Foto tampil di samping AVA, tidak mengubah angka AVA (angkanya dari file Perfect Store resmi).
- Akun Supervisor: `peran` spv, satu per DT (Swikie, Aditama). Pemilik mengisi barisnya sendiri di `DAFTAR_DT`.

## Pendekatan

Dua opsi server dipertimbangkan:
1. **Proyek Apps Script terpisah `foto-server` (dipilih).** Izin Drive tidak menyentuh server data. Gagal di sini tidak menjatuhkan halaman lain.
2. Tambah ke server utama. Lebih sedikit bagian, tetapi izin Drive baru bisa menghentikan semua halaman sebelum pemilik menyetujui.

## Bentuk

- Server: `foto-server/Code.gs`. Kode akses dan peran dibaca dari `DAFTAR_DT` yang sama (dt, spv, pusat). Metadata di tab `FOTO_TOKO` (Sheet PUSAT): dt_kode, toko_id, jenis, file_id, diunggah_pada, salesman, status, alasan, dinilai_pada, dinilai_oleh. Satu baris per toko per jenis.
- Daftar toko diambil dari `stores.json` publik Perfect-Stores saat dijalankan (cache 6 jam), tidak disalin ke repo ini. Toko milik DT = distributor memuat `dt_kode`, atau memuat kata nama DT (4 huruf ke atas).
- Foto dikecilkan di HP (sisi terpanjang 1280 px, JPEG, di bawah 600 KB). Server menolak di atas 700 KB.
- Foto tertunda karena sinyal disimpan di HP (maksimal 4) dan dikirim otomatis.
- Status: belum, lama (foto minggu lalu), menunggu, lolos, ulang. Minggu = Senin sampai Minggu WIT.
- Hanya spv dan pusat yang menilai. Penilaian memakai `file_id`: bila salesman baru mengganti foto, penilaian foto lama ditolak (`changed`).
- Halaman `foto.html`, `assets/foto.js`, `assets/foto-calc.js`. Menu Alat > Foto Toko. Kartu "Foto toko minggu ini" di bawah AVA pada Perfect Store.
- `APP_CONFIG.FOTO_URL` kosong = halaman menampilkan "belum diaktifkan".

## Batasan

- Nama salesman pada foto hanya isian pengirim: satu kode dipakai satu DT, jadi identitas tidak terbukti.
- Foto lama tidak disimpan, jadi tidak ada riwayat.
- Daftar toko SBA App tidak mencatat salesman pemegang toko, jadi salesman memilih tokonya sendiri.
- Izin `drive` penuh dipakai karena DriveApp memintanya. Proyek ini hanya menyentuh folder `Foto Toko Jendela Jasper` yang dibuatnya.

## Deploy (menunggu izin pemilik)

1. Buat proyek Apps Script baru dari `foto-server/` (clasp create, push). Isi Script Property `PUSAT_ID`.
2. Pemilik membuka proyek di editor Apps Script, menjalankan `izinkan()` sekali dan menyetujui izin Drive, lalu `cekPengaturan()`. Log harus menunjukkan jumlah toko per DT (perkiraan dari daftar SBA saat ini: Timika 33, Sorong 7).
3. Deploy Web App (Execute as Me, Anyone). Isi `FOTO_URL` di `assets/config.js`, push Pages.
4. Pastikan baris `DAFTAR_DT` untuk supervisor memakai `peran` spv.
