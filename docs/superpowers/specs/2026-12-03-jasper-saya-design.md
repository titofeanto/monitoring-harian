# Jasper Saya (AGUS: apa gunanya untuk saya)

Tanggal: 2026-12-03. Status: dibangun atas permintaan pemilik, menunggu persetujuan deploy.

## Maksud

Salesman bekerja untuk Jasper (insentif). KPI Great Sales bukan Jasper, tetapi membuat Jasper lebih mudah.
Halaman ini menunjukkan insentif sekarang, langkah terdekat yang menambah insentif, lalu setiap KPI Great Sales beserta komponen Jasper yang dibantunya.

## Isi (tab "Jasper Saya" di Monitoring Harian, `assets/jasper.js`)

1. Insentif sampai hari ini dan batas atas bila semua JUARA. Rumus sama dengan Ringkasan (`calc`).
2. Kerjakan dulu: paling banyak tiga langkah dari `stepsOf`, satu per komponen.
3. Jasper: Kehadiran (syarat dasar), SSV, Pasti Untung Pasti Laku, SKU Fokus, Penyetaraan kuartal (opsional).
4. Great Sales: Perfect Store, Banded, Weekly FOP, Assortment, BU Partnership, Aktivitas tematik. Tiap baris menyebut "Membantu: komponen Jasper" dan tautan ke daftar tokonya.
5. Kirim ke WhatsApp dan salin teks per salesman.

## Sumber data

- Insentif, SSV, norms, kuartal: model Monitoring Harian.
- KPI Great Sales per salesman: `?view=rank`. Hanya dipakai bila bulannya sama dengan periode Monitoring.
- Kehadiran: `?view=hadir`, dicocokkan lewat kode atau nama salesman. Aturan sama dengan halaman Kehadiran.

Server: `computeDsrR2g_` menambah hitungan SKU Fokus.

## Pemetaan (dikonfirmasi pemilik 2026-12-02)

- Perfect Store membantu BU Partnership (tambahan insentif). Banded, Weekly FOP, dan BU Partnership membantu SSV. Assortment membantu Pasti Untung Pasti Laku dan SKU Fokus.
- "SKU TOP 100" yang dimaksud pemilik adalah SKU Fokus. Ranking menerima hitungan SKU Fokus per salesman (`komponen.fokus`), di luar persen Red to Green.
- Perfect Store = AVA: Availability, Visibility, Activity.
- Kalimat manfaat tiap KPI ada di satu tempat: `JALUR` di `assets/util.js`. Semua halaman memakainya.

## Keputusan Claude

- Komponen file Perfect Stores dikelompokkan: Availability = COTC dan NPD, Visibility = SOS dan SSTD, Activity = Banded.
- Aktivitas tematik memakai NPD Thematic (Big Bets).

## Belum ada

- BU Partnership: target AOE dan OT per toko.
- Availability langsung dari SBA Logbook COTC, dokumentasi visibility mingguan, kelengkapan promo, dan audit foto.
- Pengumuman penyetaraan kuartal. Halaman hanya menghitung aktual dibanding target 3 bulan.
