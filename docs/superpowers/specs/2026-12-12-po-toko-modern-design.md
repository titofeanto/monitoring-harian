# Desain: PO toko modern (TMJS di DT Timika)

Tanggal: 2026-12-12. Status: dibangun, menunggu deploy.

## Maksud

Pembeli toko modern (pertama: Timika Makmur Jaya Sentosa, kontak Diana) mengirim PO sebagai Excel. Tim Unilever di DT Timika
mengecek stok DT, mengonfirmasi qty per barang, lalu pembeli memilih tanggal kirim. Pembeli memakai satu link tanpa login.

## Keputusan pemilik (12 Des 2026)

- Pembeli punya link sendiri untuk unggah PO dan melihat statusnya; status ikut berubah saat tim mengonfirmasi.
- Nomor PO otomatis dari tanggal dan jam unggah: `TMJS-20261212-143055`.
- Tanggal kirim: pembeli hanya diberi tiga pilihan, hari Senin, Rabu, dan Jumat terdekat setelah hari konfirmasi.

## Aturan

- Format file: kolom BARCODE, NAMA BARANG, QTY, SATUAN; satuan hanya CTN (karton), sama dengan satuan stok DT. Header boleh di 10 baris pertama.
- Barcode 8 sampai 14 angka. Barcode kembar dijumlahkan dan ditandai "digabung". Baris tidak sah menahan seluruh unggahan dengan rincian baris.
- Unggah dengan isi sama dalam 30 menit ditolak (mencegah dobel).
- Alur status: diterima, dikonfirmasi, tanggal_dipilih, dikirim; batal dari tiga status pertama. Pembeli hanya bisa membatalkan PO yang masih diterima.
- Konfirmasi: qty 0 sampai qty pesan per barang, tidak boleh semuanya nol. Setelah pembeli memilih tanggal, konfirmasi tidak bisa diubah.
- Alokasi stok (halaman tim, assets/po-tm-calc.js): PO dikonfirmasi menahan stok sebesar qty konfirmasi; PO baru dibagi urut waktu unggah. Barcode yang tidak ada di daftar harga ditandai belum dipetakan.
- Pembeli tidak pernah melihat stok, harga, atau catatan tim.

## Teknis

- Server: foto-server/POTM.gs (satu proyek dengan Foto Toko dan Trading Term). Tab di Sheet PUSAT: PO_TM_PEMBELI, PO_TM, PO_TM_BARIS (dibuat otomatis).
- Link: token acak 64 heksa per pembeli, dibuat dan dicabut pemilik dari po-tm.html. Token tidak pernah di repo.
- Akses tim: pemilik (semua, membuat pembeli dan link), Supervisor dan akun DT (DT sendiri). Akun salesman ditolak.
- Halaman: po-toko.html (pembeli), po-tm.html (tim, menu Alat > PO Toko Modern).
- Stok dari STOK_GUDANG DT terbaru; pemetaan barcode ke SKU dari HARGA_PL.
- Tes: tests/potm-server.test.mjs, tests/potm-calc.test.mjs, tests/ui/potm.test.mjs.

## Belum ada

- Pengecekan harga (file pembeli tidak memuat harga) dan jumlah rupiah PO.
- Pemberitahuan otomatis ke pembeli (WhatsApp). Pembeli membuka link untuk melihat status.
- Pembeli kedua dan seterusnya cukup ditambah dari po-tm.html; tidak ada perubahan kode.
