# Checklist SSTD Perfect Store (bagian dari Penilaian 6P)

Bukan alat terpisah: Checklist SSTD tampil di halaman **Penilaian 6P** (`penilaian.html`) saat Supervisor menilai satu toko supermarket (LMT SPM). Setelah memilih toko, kartu "Checklist SSTD" muncul di bawah kategori 6P dengan 10 panel Perfect Store. Akun salesman tidak melihat bagian ini dan tidak ada menu baru. Supervisor dan pusat juga melihat rekap per kategori di bagian bawah halaman, dan tugas SSTD di kartu sendiri.

Server: `foto-server/SSTD.gs`, satu proyek dengan Foto Toko dan `P6.gs`. `assets/sstd.js` menumpang di `assets/p6.js` lewat peristiwa `p6:state` (kode akses, DT, toko terpilih); tugas SSTD tidak ikut daftar tugas 6P dan Laporan sore (belum).

## Aturan

- Satu panel punya satu atau beberapa bagian (misalnya Body Care dan Face Care dalam satu panel). Tiap bagian punya target SOS dan beberapa ketentuan SSTD.
- Bagian **sesuai** bila SOS (facing Unilever dibagi total facing) mencapai target **dan** minimal satu ketentuan SSTD dijawab Ya.
- Panel **sesuai** bila semua bagiannya sesuai.
- Toko **lolos visibility SPM** bila minimal 6 dari 10 panel sesuai (`SSTD_ATURAN_LOLOS`). Penggabungan SOS dan SSTD per panel adalah pembacaan saya atas kalimat aturan di checklist; belum dikonfirmasi pemilik.
- Foto rak wajib untuk tiap penilaian. Satu penilaian per tanggal, toko, dan panel; ubah di hari yang sama menimpa, hari lain baris baru.
- Rekap memakai penilaian terbaru tiap toko dan panel dalam bulan berjalan.
- Tugas: tombol muncul untuk panel yang belum sesuai. Tugas memakai tab `TUGAS_6P` dengan `kategori = sstd_<panel>` dan `p_gagal` berisi `<bagian>.sos` atau `<bagian>.cek`. Link tugas, foto before/after, batas 24 jam, dan pengingat sama dengan tugas 6P; halaman tugas menampilkan SOS sekarang dan ketentuan yang belum dipenuhi.

## Data

| Tab (Sheet PUSAT) | Isi |
|---|---|
| `KONFIG_SSTD` | `panel, panel_label, sub, sub_label, target_sos, cek (JSON daftar ketentuan), contoh`. Satu baris per bagian. |
| `PENILAIAN_SSTD` | Hasil per tanggal, DT, toko, panel: `detail` (JSON per bagian: facing, SOS, jawaban, sesuai), `sesuai`, `sos_ok`, `sstd_ok`, kendala, catatan, foto. |

Target SOS dan teks ketentuan SSTD **tidak ada di repo**. Repo hanya memuat nama panel dan bagian (`PANEL_SSTD_DASAR` di `SSTD.gs`). Isi lengkap datang dari berkas `KonfigSSTD.gs` (`PANEL_SSTD_BAWAAN`) yang hanya dipakai saat deploy dan mengisi tab `KONFIG_SSTD` sekali, saat tab dibuat. Mengubah checklist bulan berikutnya: ubah baris di tab `KONFIG_SSTD` (atau hapus tab, ganti `KonfigSSTD.gs`, jalankan `pasangSstd()`).

## Deploy

1. Salin `KonfigSSTD.gs` (bukan dari repo) ke folder clasp foto-server bersama `Code.gs`, `P6.gs`, `SSTD.gs`, `TT.gs`; `clasp push`, `clasp deploy` ke deployment foto-server yang sama.
2. Jalankan `pasangSstd()` sekali dari editor. Log harus menulis `Panel SSTD: 10, bagian: 14, tanpa target: 0`.
3. Push Pages.
