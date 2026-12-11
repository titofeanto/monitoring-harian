# Format file Perfect Stores (dari Power BI lewat Copilot)

File mingguan untuk kotak "Perfect Store" di tool upload. Satu file memuat semua DT. Baris judul atau peringatan di atas header boleh ada (maksimal 5 baris). Nama kolom dicocokkan tanpa membedakan huruf besar kecil.

## Sheet `Outlet PS` (wajib)

Satu baris per toko target, termasuk toko yang belum diaudit bulan ini.

| Kolom | Isi |
|---|---|
| `Data s/d` | Tanggal data terakhir di Power BI, `yyyy-mm-dd`. Dipakai sebagai tanggal upload. |
| `Periode` | `yyyy-mm` |
| `Kode DT`, `Nama Distributor` | Kode DT angka |
| `Kode Outlet` | Teks, kode apa adanya (termasuk akhiran `-2` dan seterusnya untuk cabang) |
| `Nama Outlet`, `Channel` | |
| `Status Audit` | `Sudah audit` atau `Belum audit` |
| `Status PS` | `PS FULL`, `PS LITE`, `NOT PERFECT`, atau `Belum audit` |
| `Total KPI Achieve`, `Target KPI` | Angka, dari Total KPI PS Corporate |
| `Flag PS (1/0)` | 1 bila perfect. Hanya untuk pemeriksaan, status memakai `Status PS`. |
| `<Komponen> Score`, `<Komponen> Achieve` | Komponen: `COTC`, `NPD`, `SOS`, `SSTD`, `Banded EVB`. Achieve 1 atau 0, kosong bila tidak berlaku atau belum audit. `SSTD` kosong untuk LMT FG. |

Kolom lain (`Kurang ...`, `Komponen Kurang`, info SKU) boleh ada dan diabaikan.

## Sheet `Detail SKU` (dianjurkan)

Satu baris per toko x KPI (`COTC` atau `NPD`) x SKU. Kolom wajib: `Kode DT`, `Kode Outlet`, `KPI`, `Category`, `SKU Code`, `SKU Name`, `Available (1/0)`, `Hitung (1=unik)`. Baris `Hitung` = 0 (duplikat dari Power BI) dilewati. Hanya baris `Available` = 0 yang disimpan.

## Sheet `Outlet x Category` (dianjurkan)

Kolom wajib: `Kode DT`, `Kode Outlet`, `KPI`, `Category`, `SKU Dicek`, `Tersedia`.

## Yang diperiksa saat upload

- Status perfect tapi `Flag PS (1/0)` = 0: peringatan, `Status PS` tetap dipakai.
- Kode toko kembar dalam satu DT: baris kedua dilewati.
- Kode toko di `Detail SKU` yang tidak ada di `Outlet PS`: dilewati dan dihitung.
- `Data s/d` kosong: tanggal hari upload dipakai. Lebih baru dari hari ini atau lebih lama dari data tersimpan: peringatan.
- Perfect turun dibanding upload sebelumnya: peringatan.
