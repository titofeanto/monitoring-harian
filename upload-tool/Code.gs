/**
 * Upload Data Monitoring Harian — tool update data mentah per DT.
 *
 * Proyek Apps Script TERPISAH dari API baca (google-apps-script/Code.gs), tapi
 * terpasang di Sheet PUSAT yang sama supaya bisa membaca tab DAFTAR_DT. Tujuannya:
 * upload file mentah (.xlsx / .csv) -> dicek -> ditulis ke tab yang sesuai di Sheet
 * DT yang dipilih, lalu tiap kotak menampilkan indikator merah / kuning / hijau
 * (belum ada, perlu update, sudah update). Tidak perlu tempel manual lagi.
 *
 * SETUP: lihat README.md di folder ini. Ringkasnya: Deploy > Web app,
 * Execute as: Me, Who has access: Only myself. Drive API (v3) sudah aktif lewat
 * appsscript.json (dibutuhkan untuk membaca .xlsx: dikonversi sementara jadi
 * Google Sheet lalu dihapus lagi).
 *
 * Per Sheet DT, tool ini menambah tab bantu (tidak dibaca API live):
 *   (Log) Riwayat Upload   1 baris terbaru per kotak
 *   (Backup) <TAB>         isi tab SEBELUM upload terakhir (1 generasi), tersembunyi
 */

// URL Web App API baca (sama dengan assets/config.js). Dipakai untuk menghapus
// cache 5 menit API setelah upload, supaya hasilnya langsung terlihat di web app.
const API_URL = 'https://script.google.com/macros/s/AKfycbzu8lO0vIulHD3ihJv4k7jAPT1WiCblCx7Su3eV93ymMd_awmDXUu3sa32aDXT3mssdiA/exec';
const REG_TAB = 'DAFTAR_DT';
const LOG_TAB = '(Log) Riwayat Upload';
const LOG_HEADER = ['Box Key', 'Label', 'Waktu Upload (Server)', 'Jumlah Baris', 'Info Tambahan', 'Tanggal Pembanding (ISO)', 'Nilai Pembanding'];
const BACKUP_PREFIX = '(Backup) ';
const HASIL_TAB = 'HASIL_PERHITUNGAN';
const WRITE_CHUNK = 5000;
const DROP_RATIO = 0.5;

/**
 * Daftar kotak. required = daftar grup nama kolom (tiap grup = nama alternatif).
 * mode: replace = ganti seluruh tab; raw = tempel apa adanya (header dicari di maxScan
 * baris pertama); upsert = ganti hanya baris yang periodenya ada di file.
 * kind menentukan aturan indikator di statusFor_.
 */
const SPECS = [
  {
    key: 'DMS_EXTRACT', label: 'Extract DMS (MTD)', group: 'daily', kind: 'dms', mode: 'replace', accept: '.xlsx,.csv',
    desc: 'Extract DMS bulan berjalan. Harus kumulatif dari tanggal 1 sampai hari ini, bukan cuma data hari baru.',
    replaceWarn: 'Mengganti TOTAL isi DMS_EXTRACT. File yang cuma berisi 1-2 hari akan menghapus tanggal lainnya. Kalau file berisi bulan yang lebih baru, isi bulan lama diarsipkan otomatis dulu. File bulan yang lebih lama hanya diarsipkan, tab bulan berjalan tidak diubah.',
    required: [['Salesman', 'DSR Code (Hygiene)'], ['GSV'], ['Sub_division', 'Category'], ['Outlet', 'Kode Outlet Bersih'],
      ['SKUCode', 'SKU Code'], ['TotalQuantity(PCS)', 'TotalQuantity (PCS)'], ['INVDate', 'InvDate', 'Tanggal']],
    dateCol: ['INVDate', 'InvDate', 'Tanggal'], sumCol: ['GSV'], configKey: 'tanggal_data', distCol: ['DistID'],
    // INVDate tetap teks dd/MM/yyyy (web app membaca harinya dari teks itu, dan Sheets tidak boleh menebak dd/MM vs MM/dd).
    textCols: [['Outlet', 'Kode Outlet Bersih'], ['SKUCode', 'SKU Code'], ['Salesman', 'DSR Code (Hygiene)'], ['INVDate', 'InvDate', 'Tanggal']],
    // Export DMS memakai format angka Inggris ("-780,048.00") sebagai teks; diubah jadi angka asli.
    numCols: [['GSV'], ['TotalQuantity(PCS)', 'TotalQuantity (PCS)'], ['Case'], ['Dozen'], ['Pieces'], ['Weight'], ['PriceCase'], ['Discount'], ['Tax'], ['Net']],
    longCodeCols: [['Outlet', 'Kode Outlet Bersih']],
  },
  {
    key: 'NGDMS_ASRT', label: 'Report NGDMS (Assortment)', group: 'daily', kind: 'report', mode: 'raw', maxScan: 25, accept: '.xlsx',
    desc: 'Report "NGDMS CR E2E and E2S Salesman View", apa adanya termasuk baris tahun/bulan di atas header.',
    replaceWarn: 'Mengganti total isi NGDMS_ASRT.',
    required: [['Salesman'], ['E2E Target'], ['E2S Target'], ['E2E Achieved'], ['E2S Achieved']],
    needsDate: true, dateOptional: true, dateLabel: 'Report ditarik tanggal (kosongkan = otomatis dari file)', staleDays: 2,
    configKey: 'ngdms_tanggal_data', distCol: ['Distributor'],
  },
  {
    key: 'TARGET', label: 'Target SS & Assortment', group: 'monthly', kind: 'periode', mode: 'upsert', accept: '.xlsx,.csv',
    desc: 'Target per DSR per periode. Baris periode yang sama ditimpa, periode lain (bulan sebelumnya) tetap aman.',
    required: [['periode'], ['kode_dsr'], ['target_ss_bw'], ['target_ss_pc'], ['target_ss_hc'], ['target_ss_fo']],
    upsertCol: ['periode'], textCols: [['periode']],
  },
  {
    key: 'NORMS_SKU', label: 'Norms SKU (SOQ)', group: 'monthly', kind: 'monthly', mode: 'replace', accept: '.xlsx,.csv',
    desc: 'File target SOQ bulan ini. Boleh satu file berisi dua DT (kolom DT Key): baris DT lain dilewati. Format lama (LEVEL-9, Target SOQ) dan baru (Basepack, #Norms_Qty) sama-sama dibaca.',
    replaceWarn: 'Mengganti total isi NORMS_SKU.',
    required: [['OutletCode'], ['LEVEL-9', 'Basepack'], ['PACKTYPE'], ['SUB DIVISION2'], ['Target SOQ (in pcs)', 'Target SOQ', 'SOQ', '#Norms_Qty (in pcs)']],
    textCols: [['OutletCode'], ['LEVEL-9']], longCodeCols: [['OutletCode']],
  },
  {
    key: 'OUTLET_MASTER', label: 'Outlet Master', group: 'ref', kind: 'ref', mode: 'replace', accept: '.xlsx,.csv',
    desc: 'Export Outlet Master DMS.',
    replaceWarn: 'Mengganti total isi OUTLET_MASTER.',
    required: [['Outlet Code'], ['Outlet Name'], ['Salesman'], ['PJP Day'], ['Outlet Type Desc'], ['Outlet sub-Type Description', 'Outlet Sub-Type Description', 'Outlet Sub Type Desc', 'Outlet sub-Type Desc']],
    textCols: [['Outlet Code']], longCodeCols: [['Outlet Code']],
  },
  {
    key: 'SKU_FOKUS', label: 'SKU Fokus', group: 'ref', kind: 'ref', mode: 'replace', accept: '.xlsx,.csv',
    desc: 'SKU Fokus per channel.', replaceWarn: 'Mengganti total isi SKU_FOKUS.',
    required: [['channel'], ['LEVEL-9']], textCols: [['LEVEL-9']],
  },
  {
    // Halaman Kunjungan Toko. Jenis ditulis seragam (COTC, MM, BANDED, FOKUS, THEMATIC) lewat adaptSkuKpi_, jadi upsert per jenis:
    // file yang hanya berisi SKU Fokus tidak menghapus COTC, Market Maker, dan Banded. NPD (Perfect Store) = Market Maker.
    key: 'SKU_KPI', label: 'Daftar SKU KPI', group: 'ref', kind: 'ref', mode: 'upsert', accept: '.xlsx,.csv',
    desc: 'COTC, Market Maker (NPD Perfect Store disebut Market Maker), Banded, SKU Fokus, dan NPD Thematic per channel (Outlet Type) atau sub-type toko. Kolom jenis, channel, dan LEVEL-9; nama dan berlaku_sd boleh kosong. Kolom LEVEL-9 boleh berisi kode LEVEL-9 (insentif Jasper) atau barcode (Perfect Store): dikenali otomatis per baris lewat Master Produk, jadi upload Product Hierarchy dulu. NPD insentif Jasper (reguler dan thematic) datang dari kotak Daftar NPD Jasper. Hanya jenis yang ada di file yang diganti, jenis lain tetap. Baris sub-type mengalahkan baris type untuk jenis yang sama.',
    required: [['jenis'], ['channel'], ['LEVEL-9', 'Basepack', 'Barcode']], upsertCol: ['jenis'], textCols: [['LEVEL-9', 'Basepack', 'Barcode']],
  },
  {
    // Daftar NPD insentif Jasper per bulan. File DT SKU Distribution (satu sheet per bulan, contoh DEC-26) diubah dulu oleh adaptSkuNpd_
    // jadi satu baris per SKU x tipe toko. Hanya channel LMT dan RSM Banusra Papua. Upsert per bulan: bulan lain tidak berubah.
    key: 'SKU_NPD', label: 'Daftar NPD Jasper', group: 'monthly', kind: 'periode', mode: 'upsert', accept: '.xlsx', noun: 'daftar NPD',
    desc: 'File DT SKU Distribution (sheet bulan terbaru, contoh DEC-26). Dipakai baris channel LMT yang berlaku untuk RSM Banusra Papua, per tipe toko. Pilih file yang sama di kotak tiap DT. Bulan yang sama ditimpa, bulan lain tetap.',
    required: [['bulan'], ['jenis'], ['subtype'], ['LEVEL-9'], ['moq'], ['insentif']],
    upsertCol: ['bulan'], textCols: [['bulan'], ['LEVEL-9'], ['sku_kode']], maxScan: 3,
  },
  {
    key: 'DSR', label: 'Daftar DSR', group: 'ref', kind: 'ref', mode: 'replace', accept: '.xlsx,.csv',
    desc: 'kode_dsr, nama_dsr, channel.', replaceWarn: 'Mengganti total isi DSR.',
    required: [['kode_dsr'], ['nama_dsr'], ['channel']],
  },
  {
    key: 'KPI', label: 'KPI', group: 'ref', kind: 'ref', mode: 'replace', accept: '.xlsx,.csv',
    desc: 'Komponen KPI, bobot, tier, jasper.', replaceWarn: 'Mengganti total isi KPI.',
    required: [['id'], ['nama'], ['tipe'], ['bobot']],
  },
  {
    key: 'HARI_LIBUR', label: 'Hari Libur', group: 'ref', kind: 'libur', mode: 'replace', accept: '.xlsx,.csv',
    desc: 'Libur nasional + cuti bersama setahun (tanggal, keterangan, jenis). Isi ulang tiap awal tahun.',
    replaceWarn: 'Mengganti total isi HARI_LIBUR.',
    required: [['tanggal']], dateCol: ['tanggal'],
  },
];

// ====================== PURE HELPERS (dites di luar Apps Script) ======================

function pad2_(n) { return (n < 10 ? '0' : '') + n; }

function normHdr_(c) { return String(c === null || c === undefined ? '' : c).replace(/\s+/g, ' ').trim().toLowerCase(); }

/** Date / 'yyyy-MM-dd...' / 'dd/MM/yyyy' -> 'yyyy-MM-dd', selain itu ''. */
function normDate_(v) {
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return '';
    return v.getFullYear() + '-' + pad2_(v.getMonth() + 1) + '-' + pad2_(v.getDate());
  }
  if (v === null || v === undefined) return '';
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/.exec(s);
  if (m) return m[3] + '-' + pad2_(+m[2]) + '-' + pad2_(+m[1]);
  return '';
}

/** Nilai sel periode: 'YYYY-MM' (Date hasil auto-convert Sheets ikut dikembalikan ke teks). */
function normPeriode_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.getFullYear() + '-' + pad2_(v.getMonth() + 1);
  const s = String(v === null || v === undefined ? '' : v).trim();
  const m = /^(\d{4})-(\d{1,2})/.exec(s);
  return m ? m[1] + '-' + pad2_(+m[2]) : s;
}

const BULAN_ID_SHORT_ = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function fmtDateID_(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? (+m[3]) + ' ' + BULAN_ID_SHORT_[+m[2]] + ' ' + m[1] : String(iso || '');
}
function fmtPeriodeID_(p) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(p || ''));
  return m ? BULAN_ID_SHORT_[+m[2]] + ' ' + m[1] : String(p || '');
}

function isoToUtc_(iso) { const p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
function utcToIso_(ms) { const d = new Date(ms); return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate()); }
function daysBetween_(fromIso, toIso) { return Math.round((isoToUtc_(toIso) - isoToUtc_(fromIso)) / 86400000); }

/** Tanggal data yang seharusnya sudah ada: hari ini kalau hari kerja, kalau Minggu/libur mundur ke hari kerja terakhir. */
function expectedDate_(todayIso, libur) {
  let ms = isoToUtc_(todayIso);
  for (let i = 0; i < 14; i++) {
    const iso = utcToIso_(ms);
    if (new Date(ms).getUTCDay() !== 0 && !(libur && libur[iso])) return iso;
    ms -= 86400000;
  }
  return todayIso;
}

function colIdx_(headerRow, alts) {
  const want = alts.map(normHdr_);
  for (let c = 0; c < headerRow.length; c++) if (want.indexOf(normHdr_(headerRow[c])) >= 0) return c;
  return -1;
}

/** Cari baris header di maxScan baris pertama. Hasil: {ok, rowIdx, missing:[nama pertama grup yang tidak ketemu]}. */
function findHeader_(rows, spec) {
  const maxScan = Math.min(spec.maxScan || 3, rows.length);
  let best = { ok: false, rowIdx: -1, found: -1, missing: spec.required.map(g => g[0]) };
  for (let r = 0; r < maxScan; r++) {
    const missing = spec.required.filter(g => colIdx_(rows[r], g) < 0).map(g => g[0]);
    const found = spec.required.length - missing.length;
    if (!missing.length) return { ok: true, rowIdx: r, missing: [] };
    if (found > best.found) best = { ok: false, rowIdx: r, found: found, missing: missing };
  }
  return best;
}

function maxDateOf_(values) {
  let max = '';
  for (let i = 0; i < values.length; i++) { const d = normDate_(values[i]); if (d && d > max) max = d; }
  return max;
}
function sumOf_(values) {
  let s = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    s += typeof v === 'number' ? v : (parseFloat(String(v === null || v === undefined ? '' : v).replace(/,/g, '.')) || 0);
  }
  return s;
}
function distinctPeriodes_(values) {
  const set = {};
  values.forEach(v => { const p = normPeriode_(v); if (p) set[p] = true; });
  return Object.keys(set).sort();
}
function countLongNumbers_(values) {
  let n = 0;
  values.forEach(v => { if (typeof v === 'number' && v > 1e14) n++; });
  return n;
}

/** Fakta sebuah tab/file dari array 2D (kolom data dibaca langsung, bukan baca ulang dari Sheet). */
function factsFromRows_(rows, spec) {
  const f = { exists: true, rows: 0, headerOk: false, missing: [], dataDate: '', sumValue: null, periodes: [], longNumbers: 0 };
  const nonEmpty = rows.filter(r => r.some(c => c !== '' && c !== null && c !== undefined));
  if (!nonEmpty.length) return f;
  const h = findHeader_(nonEmpty, spec);
  f.headerOk = h.ok; f.missing = h.missing;
  if (!h.ok) return f;
  const data = nonEmpty.slice(h.rowIdx + 1);
  f.rows = data.length;
  const hdr = nonEmpty[h.rowIdx];
  const col = alts => { const i = colIdx_(hdr, alts); return i < 0 ? [] : data.map(r => r[i]); };
  if (spec.dateCol) f.dataDate = maxDateOf_(col(spec.dateCol));
  if (spec.sumCol) f.sumValue = sumOf_(col(spec.sumCol));
  if (spec.upsertCol) f.periodes = distinctPeriodes_(col(spec.upsertCol));
  (spec.longCodeCols || []).forEach(g => { f.longNumbers += countLongNumbers_(col(g)); });
  return f;
}

// ---- Daftar SKU KPI: status per flag (COTC, Market Maker, Banded, SKU Fokus; NPD dan NPD Thematic insentif Jasper dari kotak Daftar NPD Jasper) ----
// Satu upload hanya mengganti jenis yang ada di file, jadi waktu upload dicatat per flag di log dengan kunci 'SKU_KPI:<JENIS>'.
const SKU_KPI_FLAGS = [['COTC', 'COTC'], ['MM', 'Market Maker'], ['BANDED', 'Banded'], ['FOKUS', 'SKU Fokus']];
/** Pure. aoa = isi tab SKU_KPI (baris 1 = header) -> { JENIS: jumlah baris }. Jenis dibakukan lewat jenisKpi_ (sama dengan adaptSkuKpi_; NPD lama dihitung Market Maker). */
function skuKpiHitung_(aoa) {
  const out = {}; if (!aoa || aoa.length < 2) return out;
  const c = colIdx_(aoa[0].map(x => String(x).trim()), ['jenis']); if (c < 0) return out;
  aoa.slice(1).forEach(r => { const j = jenisKpi_(r[c]); if (j) out[j] = (out[j] || 0) + 1; });
  return out;
}
/** Pure. aoa = isi tab SKU_NPD, periode = 'YYYY-MM' -> { NPD: n, THEMATIC: n } (baris periode itu; BIG BETS = thematic). */
function skuNpdHitung_(aoa, periode) {
  const out = { NPD: 0, THEMATIC: 0 }; if (!aoa || aoa.length < 2) return out;
  const h = aoa[0].map(x => String(x).trim()), cB = colIdx_(h, ['bulan']), cJ = colIdx_(h, ['jenis']); if (cB < 0 || cJ < 0) return out;
  aoa.slice(1).forEach(r => { if (periode && normPeriode_(r[cB]) !== periode) return; const j = String(r[cJ]).trim().toUpperCase(); if (j === 'BIG BETS') out.THEMATIC++; else if (j === 'NPD') out.NPD++; });
  return out;
}
// ---- Kosongkan satu flag Daftar SKU KPI ----
const KOSONG_FLAG = ['COTC', 'MM', 'BANDED', 'FOKUS', 'THEMATIC', 'NPD'];
/** Pure. aoa = isi tab SKU_KPI (header di baris 1), jenis = COTC, MM, BANDED, FOKUS, atau THEMATIC -> { rows, dibuang }. Jenis dibaca lewat jenisKpi_ (NPD lama = MM). */
function kpiBuangJenis_(aoa, jenis) {
  if (!aoa || !aoa.length) return { rows: aoa || [], dibuang: 0 };
  const c = colIdx_(aoa[0].map(x => String(x).trim()), ['jenis']); if (c < 0) return { rows: aoa, dibuang: 0 };
  const keep = aoa.slice(1).filter(r => jenisKpi_(r[c]) !== jenis);
  return { rows: [aoa[0]].concat(keep), dibuang: aoa.length - 1 - keep.length };
}
/** Pure. aoa = isi tab SKU_NPD, periode = 'YYYY-MM', jenis = 'NPD' atau 'THEMATIC' (BIG BETS) -> { rows, dibuang }. Hanya baris periode itu; bulan lain tidak disentuh. */
function npdBuangJenis_(aoa, periode, jenis) {
  if (!aoa || !aoa.length) return { rows: aoa || [], dibuang: 0 };
  const h = aoa[0].map(x => String(x).trim()), cB = colIdx_(h, ['bulan']), cJ = colIdx_(h, ['jenis']); if (cB < 0 || cJ < 0 || !periode) return { rows: aoa, dibuang: 0 };
  const want = jenis === 'THEMATIC' ? 'BIG BETS' : 'NPD';
  const keep = aoa.slice(1).filter(r => !(normPeriode_(r[cB]) === periode && String(r[cJ]).trim().toUpperCase() === want));
  return { rows: [aoa[0]].concat(keep), dibuang: aoa.length - 1 - keep.length };
}
/** Tulis ulang satu tab hasil penyaringan (format sama dengan upsertByPeriode_: kolom teks tetap teks). */
function tulisUlangTab_(ss, spec, aoa) {
  const sh = ss.getSheetByName(spec.key); if (!sh) return;
  const hdr = aoa[0].map(c => String(c).trim());
  sh.clearContents();
  ensureGrid_(sh, aoa.length, hdr.length);
  sh.getRange(1, 1, aoa.length, hdr.length).setNumberFormat('General');
  textColIndexes_(spec, hdr, false).forEach(ci => sh.getRange(1, ci + 1, aoa.length, 1).setNumberFormat('@'));
  sh.getRange(1, 1, aoa.length, hdr.length).setValues(aoa);
}
/**
 * Kosongkan satu flag di satu DT. COTC, MM, BANDED, FOKUS, THEMATIC: baris jenis itu dihapus dari tab SKU_KPI. THEMATIC dan NPD juga: baris bulan aktif jenis itu dihapus
 * dari tab SKU_NPD (bulan lain tidak diubah). Isi tab dicadangkan dulu, jadi "Batalkan upload terakhir" di kotak itu memulihkannya.
 * Hasil { ok, dibuang: { kpi, npd }, sisaFokus } (sisaFokus = baris kotak SKU Fokus lama yang masih terbaca bila FOKUS dikosongkan).
 */
function kosongkanFlagKpi(dtKode, jenis) {
  jenis = String(jenis || '');
  if (KOSONG_FLAG.indexOf(jenis) < 0) throw new Error('Flag tidak dikenal: ' + jenis);
  const r = resolveDt_(dtKode), lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.openById(r.sheet_id), logMap = readLogMap_(ss), periode = normPeriode_(readConfigMap_(ss).periode), nm = (SKU_KPI_FLAGS.filter(f => f[0] === jenis)[0] || [0, jenis === 'NPD' ? 'NPD' : 'NPD Thematic'])[1];
    const out = { ok: true, dibuang: { kpi: 0, npd: 0 }, sisaFokus: 0, flag: nm };
    if (jenis !== 'NPD') {
      const spec = SPECS.filter(x => x.key === 'SKU_KPI')[0], sh = ss.getSheetByName('SKU_KPI');
      if (sh && sh.getLastRow() >= 2) {
        const b = kpiBuangJenis_(sh.getDataRange().getValues(), jenis);
        if (b.dibuang > 0) { backupTab_(ss, 'SKU_KPI', logMap['SKU_KPI'] || null); tulisUlangTab_(ss, spec, b.rows); recordLog_(ss, 'SKU_KPI', spec.label, b.rows.length - 1, 'Flag ' + nm + ' dikosongkan (' + b.dibuang + ' baris)', ''); }
        out.dibuang.kpi = b.dibuang;
      }
    }
    if (jenis === 'NPD' || jenis === 'THEMATIC') {
      const spec = SPECS.filter(x => x.key === 'SKU_NPD')[0], sh = ss.getSheetByName('SKU_NPD');
      if (sh && sh.getLastRow() >= 2) {
        if (!periode) throw new Error('CONFIG periode belum diisi, bulan daftar NPD tidak diketahui.');
        const b = npdBuangJenis_(sh.getDataRange().getValues(), periode, jenis);
        if (b.dibuang > 0) { backupTab_(ss, 'SKU_NPD', logMap['SKU_NPD'] || null); tulisUlangTab_(ss, spec, b.rows); recordLog_(ss, 'SKU_NPD', spec.label, b.rows.length - 1, nm + ' ' + fmtPeriodeID_(periode) + ' dikosongkan (' + b.dibuang + ' baris)', ''); }
        out.dibuang.npd = b.dibuang;
      }
    }
    if (jenis === 'FOKUS') out.sisaFokus = readFacts_(ss, SPECS.filter(x => x.key === 'SKU_FOKUS')[0] || { key: 'SKU_FOKUS' }).rows;
    clearWebCache_(r.dt_kode);
    return out;
  } finally { lock.releaseLock(); }
}

/**
 * Pure. counts = hasil skuKpiHitung_, logMap = hasil readLogMap_, fokusRows = jumlah baris tab SKU_FOKUS (SKU Fokus lama dipakai bila SKU_KPI tidak punya jenis FOKUS),
 * npd = hasil skuNpdHitung_ untuk periode aktif (atau null bila tab tidak ada). NPD (insentif Jasper) wajib; NPD Thematic opsional, tidak setiap bulan ada.
 * Hasil { flags: [{ key, label, rows, ts (ms atau null), ada, via, opsional }], ada: n, belum: [label], level, text }.
 */
function skuKpiStatus_(counts, logMap, fokusRows, npd) {
  const flags = SKU_KPI_FLAGS.map(f => {
    const n = counts[f[0]] || 0, lg = logMap['SKU_KPI:' + f[0]], via = !n && f[0] === 'FOKUS' && fokusRows > 0 ? 'SKU_FOKUS' : '';
    return { key: f[0], label: f[1], rows: n, ts: lg && lg.ts ? lg.ts.getTime() : null, ada: n > 0 || !!via, via: via, opsional: false };
  });
  const nl = logMap['SKU_NPD'], nts = nl && nl.ts ? nl.ts.getTime() : null, nn = (npd && npd.NPD) || 0, nt = ((npd && npd.THEMATIC) || 0) + (counts.THEMATIC || 0);
  flags.push({ key: 'NPD', label: 'NPD insentif Jasper', rows: nn, ts: nts, ada: nn > 0, via: 'SKU_NPD', opsional: false });
  flags.push({ key: 'THEMATIC', label: 'NPD Thematic', rows: nt, ts: counts.THEMATIC ? ((logMap['SKU_KPI:THEMATIC'] || {}).ts ? logMap['SKU_KPI:THEMATIC'].ts.getTime() : null) : nts, ada: nt > 0, via: counts.THEMATIC ? '' : 'SKU_NPD', opsional: true });
  const wajib = flags.filter(f => !f.opsional), belum = wajib.filter(f => !f.ada).map(f => f.label), ada = wajib.length - belum.length;
  const total = flags.reduce((a, f) => a + (f.via === 'SKU_NPD' ? 0 : f.rows), 0), thematic = flags[flags.length - 1];
  if (!ada && !thematic.ada) return { flags: flags, ada: 0, belum: belum, level: 'red', text: 'Belum ada daftar flag yang diupload' };
  return { flags: flags, ada: ada, belum: belum, level: belum.length ? 'amber' : 'green',
    text: 'Terisi ' + ada + ' dari ' + wajib.length + ' flag (' + total + ' baris SKU KPI)' + (belum.length ? '. Belum ada: ' + belum.join(', ') : '') + (thematic.ada ? '. NPD Thematic ada' : '. NPD Thematic tidak ada (opsional)') };
}
/**
 * Indikator satu kotak. f = fakta tab sekarang, log = catatan upload terakhir lewat tool (atau null),
 * ctx = {today, expected, periode, config:{ngdms_tanggal_data}}.
 * level: red = belum ada / salah, amber = perlu update, green = sudah update.
 */
function statusFor_(spec, f, log, ctx) {
  if (!f.exists || f.rows <= 0) return { level: 'red', text: 'Kosong, belum pernah diisi' };
  if (!f.headerOk) return { level: 'red', text: 'Header tidak sesuai, kolom tidak ketemu: ' + f.missing.join(', ') };
  switch (spec.kind) {
    case 'dms': {
      if (!f.dataDate) return { level: 'amber', text: 'Tanggal INVDate tidak terbaca' };
      if (ctx.periode && f.dataDate.slice(0, 7) !== ctx.periode) {
        return { level: 'red', text: 'Isinya bulan ' + fmtPeriodeID_(f.dataDate.slice(0, 7)) + ', padahal CONFIG periode ' + fmtPeriodeID_(ctx.periode) };
      }
      if (f.dataDate < ctx.expected) return { level: 'amber', text: 'Belum update hari ini, data baru s.d. ' + fmtDateID_(f.dataDate), dataDate: f.dataDate };
      return { level: 'green', text: 'Sudah update, data s.d. ' + fmtDateID_(f.dataDate), dataDate: f.dataDate };
    }
    case 'report': {
      const d = normDate_(log && log.compare) || normDate_(ctx.config && ctx.config.ngdms_tanggal_data);
      if (!d) return { level: 'amber', text: 'Tanggal report belum diketahui' };
      const lag = daysBetween_(d, ctx.expected);
      if (lag > (spec.staleDays || 0)) return { level: 'amber', text: 'Report tanggal ' + fmtDateID_(d) + ', terlambat ' + lag + ' hari', dataDate: d };
      return { level: 'green', text: 'Report tanggal ' + fmtDateID_(d), dataDate: d };
    }
    case 'periode': {
      if (ctx.periode && f.periodes.indexOf(ctx.periode) < 0) {
        return { level: 'red', text: 'Belum ada ' + (spec.noun || 'target') + ' periode ' + fmtPeriodeID_(ctx.periode) + ' (ada: ' + (f.periodes.map(fmtPeriodeID_).join(', ') || '-') + ')' };
      }
      return { level: 'green', text: (spec.noun ? spec.noun.charAt(0).toUpperCase() + spec.noun.slice(1) : 'Target') + ' periode ' + fmtPeriodeID_(ctx.periode) + ' sudah ada' };
    }
    case 'monthly': {
      if (!log || !log.ts) return { level: 'amber', text: 'Terisi, tapi belum pernah diupload lewat tool ini (kapan updatenya tidak diketahui)' };
      const m = normDate_(log.ts).slice(0, 7);
      if (ctx.periode && m < ctx.periode) return { level: 'amber', text: 'Belum diupdate untuk ' + fmtPeriodeID_(ctx.periode) + ' (upload terakhir ' + fmtPeriodeID_(m) + ')' };
      return { level: 'green', text: 'Sudah diupdate bulan ini' };
    }
    case 'libur': {
      const year = ctx.today.slice(0, 4);
      if (!f.dataDate || f.dataDate.slice(0, 4) < year) return { level: 'amber', text: 'Daftar libur tahun ' + year + ' belum diisi' };
      return { level: 'green', text: 'Libur tahun ' + year + ' sudah ada (' + f.rows + ' tanggal)' };
    }
    default:
      return { level: 'green', text: 'Terisi (' + f.rows + ' baris)' };
  }
}

/** Peringatan lintas kotak: periode CONFIG ketinggalan, hasil bulan lalu belum disimpan. */
function globalChecks_(ctx, hasilPeriodes) {
  const out = [];
  const cur = ctx.today.slice(0, 7);
  if (!ctx.periode) {
    out.push({ level: 'red', text: 'CONFIG periode kosong atau tidak terbaca.' });
  } else if (ctx.periode < cur) {
    out.push({ level: 'amber', text: 'CONFIG periode masih ' + fmtPeriodeID_(ctx.periode) + ', bulan sekarang ' + fmtPeriodeID_(cur) + '. Ganti periode (dan hk_total) di tab CONFIG setelah hasil bulan lama disimpan.' });
    if (hasilPeriodes.indexOf(ctx.periode) < 0) {
      out.push({ level: 'red', text: 'Hasil ' + fmtPeriodeID_(ctx.periode) + ' belum disimpan ke HASIL_PERHITUNGAN. Klik "Simpan hasil ke Sheet" di web app sebelum ganti periode, kalau tidak bulan itu tidak bisa direkap kuartal.' });
    }
  }
  return out;
}

/**
 * Peringatan validitas upload (tidak memblokir): tanggal mundur, jumlah baris / nilai anjlok,
 * bulan tidak cocok CONFIG, kode outlet jadi angka. prev = fakta tab SEBELUM ditimpa, nw = fakta file baru.
 */
function uploadWarnings_(spec, nw, prev, ctx, newCompareIso, prevLog) {
  const w = [];
  const prevRows = prev && prev.exists && prev.headerOk ? prev.rows : 0;
  if (spec.mode === 'replace' || spec.mode === 'raw') {
    if (prevRows >= 10 && nw.rows < prevRows * DROP_RATIO) {
      w.push('Jumlah baris turun lebih dari separuh: ' + nw.rows + ' baris, sebelumnya ' + prevRows + '. Kemungkinan file tidak lengkap / terpotong.');
    }
  }
  if (spec.kind === 'dms') {
    if (prev && prev.dataDate && nw.dataDate && nw.dataDate <= prev.dataDate) {
      w.push('Tanggal data terakhir file ini (' + fmtDateID_(nw.dataDate) + ') tidak lebih baru dari isi sebelumnya (' + fmtDateID_(prev.dataDate) + '). Kemungkinan file lama terupload lagi.');
    }
    if (nw.dataDate && ctx.periode && nw.dataDate.slice(0, 7) !== ctx.periode) {
      w.push('File berisi bulan ' + fmtPeriodeID_(nw.dataDate.slice(0, 7)) + ', sedangkan CONFIG periode ' + fmtPeriodeID_(ctx.periode) + '. Samakan dulu periode di tab CONFIG.');
    }
    if (prev && prev.sumValue > 0 && nw.sumValue !== null && nw.sumValue < prev.sumValue * DROP_RATIO && prev.dataDate && nw.dataDate && nw.dataDate.slice(0, 7) === prev.dataDate.slice(0, 7)) {
      w.push('Total GSV turun lebih dari separuh padahal bulan sama: ' + nw.sumValue.toFixed(0) + ', sebelumnya ' + prev.sumValue.toFixed(0) + '.');
    }
    if (!nw.dataDate) w.push('Kolom tanggal (INVDate) tidak terbaca, indikator "hari ini" tidak bisa dihitung.');
  }
  if (spec.kind === 'report' && newCompareIso && prevLog && prevLog.compare && newCompareIso <= prevLog.compare) {
    w.push('Tanggal report (' + fmtDateID_(newCompareIso) + ') tidak lebih baru dari upload sebelumnya (' + fmtDateID_(prevLog.compare) + ').');
  }
  if (spec.kind === 'periode' && ctx.periode && nw.periodes.indexOf(ctx.periode) < 0) {
    w.push('File tidak berisi periode ' + fmtPeriodeID_(ctx.periode) + ' (isi: ' + (nw.periodes.map(fmtPeriodeID_).join(', ') || '-') + '). Target bulan berjalan tetap tidak ada.');
  }
  if (nw.longNumbers > 0) {
    w.push(nw.longNumbers + ' kode outlet tersimpan sebagai angka di file sumber, digit belakangnya mungkin sudah hilang. Export ulang dengan kolom kode berformat teks.');
  }
  return w;
}

/**
 * Export DMS sering berupa SATU kolom berisi baris ber-pemisah ";" (sel tunggal per baris).
 * Kalau semua baris tak kosong hanya punya sel pertama dan isinya mengandung ";", pecah per ";".
 */
function unpackDelimited_(rows) {
  const ne = rows.filter(r => r.some(c => c !== '' && c !== null && c !== undefined));
  if (!ne.length) return rows;
  const single = ne.every(r => String(r[0] === null || r[0] === undefined ? '' : r[0]) !== '' && r.slice(1).every(c => c === '' || c === null || c === undefined));
  if (!single || String(ne[0][0]).indexOf(';') < 0) return rows;
  return ne.map(r => String(r[0]).split(';'));
}

/** "-780,048.00" -> -780048; nilai lain dibiarkan. */
function englishNumber_(v) {
  if (typeof v !== 'string') return v;
  const t = v.trim();
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) || /^-?\d+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  return v;
}

/** rows[0] = header. Ubah kolom numCols dari teks angka Inggris jadi angka asli. */
function applyNumCols_(rows, spec) {
  if (!spec.numCols || !rows.length) return rows;
  const idx = spec.numCols.map(g => colIdx_(rows[0], g)).filter(i => i >= 0);
  for (let r = 1; r < rows.length; r++) idx.forEach(i => { if (i < rows[r].length) rows[r][i] = englishNumber_(rows[r][i]); });
  return rows;
}

/** Distributor di file harus sama dengan kode DT (hanya dicek kalau dt_kode berupa angka). */
function distMismatch_(rows, spec, dtKode) {
  if (!spec.distCol || !/^\d+$/.test(String(dtKode))) return '';
  const c = colIdx_(rows[0], spec.distCol);
  if (c < 0) return '';
  const found = {};
  rows.slice(1).forEach(r => { const v = String(r[c] === null || r[c] === undefined ? '' : r[c]).trim(); if (v) found[v] = true; });
  const bad = Object.keys(found).filter(v => v !== String(dtKode));
  return bad.length ? 'File ini berisi distributor ' + bad.join(', ') + ', bukan DT ' + dtKode + '. Pilih DT yang benar atau ganti file. Upload dibatalkan, data tidak diubah.' : '';
}

/** "Execution Date & Time: 22/10/2026 06:05:27" di sheet mana pun -> 'yyyy-MM-dd'. */
function findExecutionDate_(sheets) {
  const names = Object.keys(sheets);
  for (let i = 0; i < names.length; i++) {
    const rows = sheets[names[i]];
    for (let r = 0; r < Math.min(rows.length, 40); r++) {
      for (let c = 0; c < rows[r].length; c++) {
        const m = /Execution Date\s*&\s*Time\s*:\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4})/i.exec(String(rows[r][c]));
        if (m) return normDate_(m[1]);
      }
    }
  }
  return '';
}

/** Tahun/bulan di baris judul atas header NGDMS (sama cara baca dengan app.js parseNgdms) -> 'YYYY-MM'. */
function reportPeriod_(rows, headerRowIdx) {
  let year = '', month = '';
  for (let i = 0; i < headerRowIdx; i++) {
    rows[i].forEach(c => {
      const t = String(c === null || c === undefined ? '' : c).trim();
      if (!year && /^\d{4}$/.test(t)) year = t;
      else if (year && !month && /^\d{1,2}$/.test(t)) month = pad2_(+t);
    });
  }
  return year && month ? year + '-' + month : '';
}

// ====================== WEB APP ENTRY ======================

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Upload Data - Monitoring Harian')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function publicSpecs_() {
  return SPECS.map(s => ({
    key: s.key, label: s.label, group: s.group, desc: s.desc, accept: s.accept, replaceWarn: s.replaceWarn || '',
    needsDate: !!s.needsDate, dateOptional: !!s.dateOptional, dateLabel: s.dateLabel || '', mode: s.mode,
  }));
}

/** Dipanggil Index.html saat dibuka: daftar DT dari DAFTAR_DT + daftar kotak. */
function getInit() {
  const dts = readRegistry_().filter(r => r.peran === 'dt' && r.sheet_id).map(r => ({ kode: r.dt_kode, nama: r.nama_dt }));
  return { dts: dts, specs: publicSpecs_(), today: todayIso_() };
}

function getStatus(dtKode) {
  const r = resolveDt_(dtKode);
  const ss = SpreadsheetApp.openById(r.sheet_id);
  const config = readConfigMap_(ss);
  const libur = readLiburMap_(ss);
  const today = todayIso_();
  const ctx = { today: today, expected: expectedDate_(today, libur), periode: normPeriode_(config.periode), config: config };
  const logMap = readLogMap_(ss);
  const boxes = SPECS.map(spec => {
    const f = readFacts_(ss, spec);
    const lg = logMap[spec.key] || null;
    let st = statusFor_(spec, f, lg, ctx), flags = null;
    if (spec.key === 'SKU_KPI' && f.exists && f.headerOk && f.rows > 0) {
      const npdSh = ss.getSheetByName('SKU_NPD'), fs = skuKpiStatus_(skuKpiHitung_(ss.getSheetByName('SKU_KPI').getDataRange().getValues()), logMap, readFacts_(ss, SPECS.filter(x => x.key === 'SKU_FOKUS')[0] || { key: 'SKU_FOKUS' }).rows, skuNpdHitung_(npdSh ? npdSh.getDataRange().getValues() : [], ctx.periode));
      flags = fs.flags; st = { level: fs.level, text: fs.text };
    }
    return {
      flags: flags, key: spec.key, level: st.level, text: st.text, rows: f.rows,
      lastUpload: lg && lg.ts ? lg.ts.getTime() : null, lastRows: lg ? lg.rows : null, lastInfo: lg ? lg.info : '',
      hasBackup: !!ss.getSheetByName(BACKUP_PREFIX + spec.key) && !!logMap['bk:' + spec.key],
      backupTs: logMap['bk:' + spec.key] && logMap['bk:' + spec.key].ts ? logMap['bk:' + spec.key].ts.getTime() : null,
      backupRows: logMap['bk:' + spec.key] ? logMap['bk:' + spec.key].rows : null,
    };
  });
  return {
    dt: { kode: r.dt_kode, nama: r.nama_dt }, today: today, expected: ctx.expected, periode: ctx.periode,
    global: globalChecks_(ctx, readHasilPeriodes_(ss)), boxes: boxes,
  };
}

/** Upload satu kotak: base64 file + tanggal (hanya kotak needsDate). */
function processUpload(dtKode, key, base64, filename, dateStr) {
  const spec = SPECS.filter(s => s.key === key)[0];
  if (!spec) throw new Error('Kotak tidak dikenal: ' + key);
  if (spec.needsDate && !spec.dateOptional && !/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) {
    throw new Error('Tanggal wajib diisi (' + (spec.dateLabel || 'tanggal data') + ').');
  }
  const r = resolveDt_(dtKode);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const isCsv = /\.csv$/i.test(filename || '');
    let sheets;
    if (isCsv) {
      const text = Utilities.newBlob(Utilities.base64Decode(base64)).getDataAsString('UTF-8');
      const first = text.split(/\r?\n/)[0] || '';
      const semi = first.split(';').length > first.split(',').length;
      sheets = { csv: Utilities.parseCsv(text, semi ? ';' : ',') };
    } else {
      sheets = xlsxBase64ToSheets_(base64, filename);
    }
    Object.keys(sheets).forEach(n => { sheets[n] = unpackDelimited_(sheets[n]); });
    let catatanNpd = [];
    if (key === 'SKU_NPD') { const a = adaptSkuNpd_(sheets); catatanNpd = a.catatan || []; sheets = { npd: a }; }
    const picked = pickSheet_(sheets, spec);
    if (spec.needsDate) {
      const detected = findExecutionDate_(sheets);
      if (detected && dateStr && detected !== dateStr) {
        throw new Error('Tanggal yang Anda isi (' + fmtDateID_(dateStr) + ') beda dari Execution Date di file (' + fmtDateID_(detected) + '). Kosongkan tanggal supaya otomatis, atau pakai file yang benar.');
      }
      if (!dateStr) dateStr = detected;
      if (!dateStr) throw new Error('Execution Date tidak ditemukan di file, isi tanggal secara manual.');
    }
    const ss = SpreadsheetApp.openById(r.sheet_id);
    const config = readConfigMap_(ss);
    const today = todayIso_();
    const ctx = { today: today, expected: expectedDate_(today, readLiburMap_(ss)), periode: normPeriode_(config.periode), config: config };

    let rows = picked.rows;
    if (spec.mode !== 'raw') rows = rows.slice(picked.header.rowIdx); // buang baris judul di atas header
    rows = rows.filter(row => row.some(c => c !== '' && c !== null && c !== undefined));
    let catatanNorms = [];
    if (key === 'NORMS_SKU') { rows = adaptNorms_(rows, r.dt_kode); catatanNorms = rows.catatan || []; }
    if (key === 'SKU_KPI') rows = adaptSkuKpi_(rows);
    if (spec.mode !== 'raw') {
      const mism = distMismatch_(rows, spec, r.dt_kode);
      if (mism) throw new Error(mism);
      applyNumCols_(rows, spec);
    } else {
      const mism = distMismatch_(rows.slice(picked.header.rowIdx), spec, r.dt_kode);
      if (mism) throw new Error(mism);
    }
    const nw = factsFromRows_(rows, spec);
    if (nw.rows <= 0) {
      throw new Error('Tidak ada baris data yang terbaca dari file ini (0 baris). Upload dibatalkan, data di tab ' + spec.key + ' tidak diubah.');
    }
    const prev = readFacts_(ss, spec);
    const prevLog = readLogMap_(ss)[spec.key] || null;
    let arsipLine = '';
    if (key === 'DMS_EXTRACT' && nw.dataDate && prev.dataDate) {
      const bBaru = nw.dataDate.slice(0, 7), bLama = prev.dataDate.slice(0, 7);
      if (bBaru < bLama) {
        // File bulan lebih lama: hanya diarsipkan, isi tab bulan berjalan tidak diubah.
        const a = simpanArsipBulan_(ss, bBaru, rows);
        recordLog_(ss, 'ARSIP_DMS', 'Arsip extract bulan lalu', a.rows, 'Arsip ' + fmtPeriodeID_(bBaru) + ', ' + a.dsr + ' salesman', '');
        clearWebCache_(r.dt_kode);
        return { ok: true, key: key, rowsWritten: a.rows, info: 'Disimpan sebagai arsip ' + fmtPeriodeID_(bBaru) + ' (' + a.dsr + ' salesman). Data ' + fmtPeriodeID_(bLama) + ' di tab tidak diubah.', warnings: [], cacheCleared: true, sheetUsed: picked.name, snapshot: null, arsip: bBaru };
      }
      if (bBaru > bLama) {
        // Pindah bulan: salin dulu isi bulan lama sebelum ditimpa.
        const sh = ss.getSheetByName(spec.key), a = simpanArsipBulan_(ss, bLama, sh.getDataRange().getValues());
        arsipLine = 'Data ' + fmtPeriodeID_(bLama) + ' diarsipkan otomatis (' + a.rows + ' baris, ' + a.dsr + ' salesman).';
      }
    }
    if (key === 'NGDMS_ASRT') {
      // Report NGDMS punya periode di baris judul. Periode lebih baru: isi lama diarsipkan dulu. Periode lebih lama: hanya diarsipkan.
      const rpBaru = reportPeriod_(rows, picked.header.rowIdx), old = ss.getSheetByName(key) && ss.getSheetByName(key).getLastRow() >= 2 ? ss.getSheetByName(key).getDataRange().getValues() : [];
      const hOld = old.length ? findHeader_(old, spec) : null, rpLama = hOld && hOld.ok ? reportPeriod_(old, hOld.rowIdx) : '';
      if (rpBaru && rpLama && rpBaru < rpLama) {
        const n = tulisArsipRows_(ss, ARSIP_NGDMS_ + rpBaru, rows);
        clearWebCache_(r.dt_kode);
        return { ok: true, key: key, rowsWritten: n, info: 'Disimpan sebagai arsip ' + fmtPeriodeID_(rpBaru) + '. Report ' + fmtPeriodeID_(rpLama) + ' di tab tidak diubah.', warnings: [], cacheCleared: true, sheetUsed: picked.name, snapshot: null, arsip: rpBaru };
      }
      if (rpBaru && rpLama && rpBaru > rpLama) { salinTabKeArsip_(ss, key, ARSIP_NGDMS_ + rpLama); arsipLine = 'Report ' + fmtPeriodeID_(rpLama) + ' diarsipkan otomatis.'; }
    }
    if (key === 'NORMS_SKU' && ctx.periode) {
      // Norms tidak punya tanggal: bulannya dicatat di CONFIG norms_bulan (dari CONFIG periode saat diupload).
      const tag = String(config.norms_bulan || '').trim(), sh = ss.getSheetByName(key);
      if (tag && tag < ctx.periode && sh && sh.getLastRow() >= 2) { salinTabKeArsip_(ss, key, ARSIP_NORMS_ + tag); arsipLine = 'Norms ' + fmtPeriodeID_(tag) + ' diarsipkan otomatis.'; }
    }
    const warnings = uploadWarnings_(spec, nw, prev, ctx, spec.needsDate ? dateStr : '', prevLog);
    catatanNorms.forEach(c => warnings.push(c));
    catatanNpd.forEach(c => warnings.push(c));
    if (key === 'SKU_KPI') skuKpiKenali_(ss, rows).forEach(c => warnings.push(c));
    if (spec.kind === 'report') {
      const rp = reportPeriod_(rows, picked.header.rowIdx);
      if (rp && ctx.periode && rp !== ctx.periode) warnings.push('Report berisi periode ' + fmtPeriodeID_(rp) + ', sedangkan CONFIG periode ' + fmtPeriodeID_(ctx.periode) + '.');
    }

    backupTab_(ss, spec.key, prevLog);
    let written;
    // Jenis NPD lama (Perfect Store) sudah jadi Market Maker: baris NPD yang tersisa di tab ikut diganti supaya tidak ada daftar ganda.
    if (spec.mode === 'upsert') written = upsertByPeriode_(ss, spec, rows, key === 'SKU_KPI' ? nw.periodes.concat(['NPD']) : nw.periodes);
    else written = writeTab_(ss, spec, rows, isCsv);

    let compare = '';
    if (spec.kind === 'dms') compare = nw.dataDate;
    else if (spec.needsDate) compare = dateStr;
    if (spec.configKey && compare) setConfigValue_(ss, spec.configKey, compare);
    if (key === 'NORMS_SKU' && ctx.periode) setConfigValue_(ss, 'norms_bulan', ctx.periode);
    const info = infoLine_(spec, nw, compare) + (arsipLine ? '. ' + arsipLine : '');
    recordLog_(ss, spec.key, spec.label, written, info, compare);
    if (key === 'SKU_KPI') { const per = skuKpiHitung_(rows); Object.keys(per).forEach(j => recordLog_(ss, 'SKU_KPI:' + j, 'SKU KPI ' + j, per[j], '', '')); }
    const cacheCleared = clearWebCache_(r.dt_kode);
    const snapshot = spec.key === 'DMS_EXTRACT' && cacheCleared ? snapshotLines_(snapshotViaApi_(r.dt_kode)) : null;
    return { ok: true, key: key, rowsWritten: written, info: info, warnings: warnings, cacheCleared: cacheCleared, sheetUsed: picked.name, snapshot: snapshot };
  } finally {
    lock.releaseLock();
  }
}

const NPD_REGION = 'RSM BANUSRA PAPUA';
const NPD_BULAN_ = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, MEI: 5, JUN: 6, JUL: 7, AUG: 8, AGU: 8, SEP: 9, OCT: 10, OKT: 10, NOV: 11, DEC: 12, DES: 12 };

/**
 * Daftar NPD Jasper: file DT SKU Distribution (satu sheet per bulan, nama sheet seperti DEC-26) -> baris datar
 * bulan | jenis | channel | subtype | LEVEL-9 | nama | moq | insentif | sku_kode, satu baris per SKU x tipe toko bertanda 1.
 * Hanya sheet bulan terbaru, hanya CHANNEL FOR = LMT, hanya SKU yang berlaku untuk RSM Banusra Papua. rows.catatan = ringkasan yang dilewati.
 */
function adaptSkuNpd_(sheets) {
  let best = null;
  Object.keys(sheets).forEach(n => {
    const m = /^\s*([A-Za-z]{3})[-\s'](\d{2})\s*$/.exec(n), mo = m && NPD_BULAN_[m[1].toUpperCase()];
    if (!mo) return;
    const idx = (2000 + +m[2]) * 12 + mo;
    if (!best || idx > best.idx) best = { idx: idx, name: n, ym: (2000 + +m[2]) + '-' + pad2_(mo) };
  });
  if (!best) throw new Error('Sheet bulan (contoh DEC-26) tidak ditemukan. Pakai file DT SKU Distribution. Upload dibatalkan, data tidak diubah.');
  const rows = sheets[best.name], txt = v => String(v === null || v === undefined ? '' : v).trim();
  const hi = rows.findIndex((r, i) => i < 8 && colIdx_(r, ['SKU TARGET CODE']) >= 0 && colIdx_(r, ['CHANNEL FOR']) >= 0);
  if (hi < 0) throw new Error('Header SKU TARGET CODE dan CHANNEL FOR tidak ditemukan di sheet ' + best.name + '. Upload dibatalkan, data tidak diubah.');
  const h = rows[hi];
  const col = { sku: colIdx_(h, ['SKU TARGET CODE']), nama: colIdx_(h, ['SKU TARGET DESC']), bp: colIdx_(h, ['Basepack Target Code']), moq: colIdx_(h, ['MOQ (incentive)', 'MOQ']),
    jenis: colIdx_(h, ['CLUSTER/TYPE']), ins: colIdx_(h, ['INCENTIVE/ ASSORTMENT', 'INCENTIVE/ASSORTMENT']), ch: colIdx_(h, ['CHANNEL FOR']), reg: colIdx_(h, [NPD_REGION]) };
  const hilang = Object.keys(col).filter(k => col[k] < 0 && k !== 'nama');
  if (hilang.length) throw new Error('Kolom tidak ketemu di sheet ' + best.name + ': ' + hilang.map(k => ({ sku: 'SKU TARGET CODE', bp: 'Basepack Target Code', moq: 'MOQ (incentive)', jenis: 'CLUSTER/TYPE', ins: 'INCENTIVE/ ASSORTMENT', ch: 'CHANNEL FOR', reg: NPD_REGION })[k]).join(', ') + '. Upload dibatalkan, data tidak diubah.');
  const subs = [];
  for (let c = col.ch + 1; c < h.length; c++) { const t = txt(h[c]); if (t && !/^RSM /i.test(t) && c !== col.reg) subs.push({ c: c, nama: t.toUpperCase() }); }
  const aktif = v => txt(v) === '1';
  const out = [['bulan', 'jenis', 'channel', 'subtype', 'LEVEL-9', 'nama', 'moq', 'insentif', 'sku_kode']];
  let gt = 0, bukanPapua = 0, tanpaSub = 0, salah = 0;
  rows.slice(hi + 1).forEach(r => {
    const sku = txt(r[col.sku]); if (!sku) return;
    if (txt(r[col.ch]).toUpperCase() !== 'LMT') { gt++; return; }
    if (!aktif(r[col.reg])) { bukanPapua++; return; }
    const moq = gsNum_(r[col.moq]), ins = gsNum_(r[col.ins]), bp = txt(r[col.bp]);
    if (!bp || !(moq > 0) || !(ins >= 0)) { salah++; return; }
    const jenis = txt(r[col.jenis]).toUpperCase().replace(/^NPD REGULAR$/, 'NPD');
    const mine = subs.filter(x => aktif(r[x.c]));
    if (!mine.length) { tanpaSub++; return; }
    mine.forEach(x => out.push([best.ym, jenis, 'LMT', x.nama, bp, txt(r[col.nama]) || txt(r[col.sku]), moq, ins, sku]));
  });
  const catatan = ['Sheet ' + best.name + ' dipakai (bulan terbaru di file), bulan ' + fmtPeriodeID_(best.ym) + '.'];
  if (gt) catatan.push(gt + ' SKU channel selain LMT dilewati.');
  if (bukanPapua) catatan.push(bukanPapua + ' SKU LMT tidak berlaku untuk ' + NPD_REGION + ', dilewati.');
  if (tanpaSub) catatan.push(tanpaSub + ' SKU LMT tidak bertanda 1 di tipe toko mana pun, dilewati.');
  if (salah) catatan.push(salah + ' SKU LMT dilewati karena kode basepack, MOQ, atau insentif kosong atau bukan angka.');
  out.catatan = catatan;
  return out;
}

/**
 * Norms SKU: samakan format baru dengan format yang dibaca aplikasi.
 * Basepack ("kode-nama") menjadi LEVEL-9 (kode saja), #Norms_Qty (in pcs) menjadi Target SOQ (in pcs).
 * Kalau ada kolom DT Key ("kode-nama DT"), hanya baris DT ini yang dipakai. rows[0] = header.
 */
function adaptNorms_(rows, dtKode) {
  const hdr = rows[0].slice(), txt = v => String(v === null || v === undefined ? '' : v).trim();
  const cB = colIdx_(hdr, ['Basepack']), cL = colIdx_(hdr, ['LEVEL-9']), cN = colIdx_(hdr, ['#Norms_Qty (in pcs)']), cS = colIdx_(hdr, ['Target SOQ (in pcs)', 'Target SOQ', 'SOQ']), cD = colIdx_(hdr, ['DT Key']);
  let out = rows.map(r => r.slice()); const catatan = [];
  if (cL < 0 && cB >= 0) {
    out[0][cB] = 'LEVEL-9'; let tanpa = 0;
    for (let i = 1; i < out.length; i++) { const t = txt(out[i][cB]); if (t.indexOf('-') < 0) tanpa++; out[i][cB] = t.split('-')[0].trim(); }
    if (tanpa) catatan.push(tanpa + ' baris Basepack tanpa tanda "-", disimpan apa adanya sebagai LEVEL-9 dan mungkin tidak cocok dengan MASTER_PRODUK.');
  }
  if (cS < 0 && cN >= 0) out[0][cN] = 'Target SOQ (in pcs)';
  const kode = r => txt(r[cD]).split('-')[0].trim();
  if (cD >= 0 && out.slice(1).some(r => kode(r))) {
    const keep = out.slice(1).filter(r => kode(r) === String(dtKode));
    if (!keep.length) {
      const ada = {}; out.slice(1).forEach(r => { if (kode(r)) ada[kode(r)] = true; });
      throw new Error('File ini tidak berisi data DT ' + dtKode + '. DT di file: ' + Object.keys(ada).join(', ') + '. Upload dibatalkan, data tidak diubah.');
    }
    out = [out[0]].concat(keep);
  }
  out.catatan = catatan;
  return out;
}

function infoLine_(spec, nw, compare) {
  if (spec.kind === 'dms' && nw.dataDate) return 'Data s.d. ' + fmtDateID_(nw.dataDate);
  if (spec.needsDate && compare) return 'Report tanggal ' + fmtDateID_(compare);
  if (spec.kind === 'periode') return 'Periode ' + nw.periodes.map(fmtPeriodeID_).join(', ');
  return '';
}

/** Kembalikan tab ke isi SEBELUM upload terakhir (1 generasi). */
function restoreFromBackup(dtKode, key) {
  const spec = SPECS.filter(s => s.key === key)[0];
  if (!spec) throw new Error('Kotak tidak dikenal: ' + key);
  const r = resolveDt_(dtKode);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.openById(r.sheet_id);
    const bk = ss.getSheetByName(BACKUP_PREFIX + key);
    const sh = ss.getSheetByName(key);
    if (!bk || !sh) throw new Error('Belum ada backup untuk kotak ini. Backup dibuat otomatis mulai upload berikutnya.');
    const lastRow = bk.getLastRow(), lastCol = bk.getLastColumn();
    if (lastRow < 1 || lastCol < 1) throw new Error('Backup kotak ini kosong, tidak ada yang bisa dipulihkan.');
    sh.clearContents();
    ensureGrid_(sh, lastRow, lastCol);
    bk.getRange(1, 1, lastRow, lastCol).copyTo(sh.getRange(1, 1));
    const logMap = readLogMap_(ss);
    const bl = logMap['bk:' + key];
    if (bl) {
      upsertLogRow_(ss, [key, bl.label, bl.ts, bl.rows, bl.info, bl.compare, '']);
      deleteLogRow_(ss, 'bk:' + key);
    }
    const spec2 = SPECS.filter(s => s.key === key)[0];
    if (spec2.configKey && bl && bl.compare) setConfigValue_(ss, spec2.configKey, bl.compare);
    clearWebCache_(r.dt_kode);
    return { ok: true, rowsWritten: bl ? bl.rows : null };
  } finally {
    lock.releaseLock();
  }
}

// ====================== REGISTRY, CONFIG, LOG ======================

function todayIso_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }

function readRegistry_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(REG_TAB);
  if (!sh) throw new Error('Tab tidak ditemukan: ' + REG_TAB);
  const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim());
  const col = n => h.indexOf(n);
  return v.slice(1).map(r => ({
    kode_akses: String(r[col('kode_akses')] || '').trim(),
    peran: String(r[col('peran')] || 'dt').trim().toLowerCase(),
    dt_kode: String(r[col('dt_kode')] || '').trim(),
    nama_dt: String(r[col('nama_dt')] || '').trim(),
    sheet_id: String(r[col('sheet_id')] || '').trim(),
    aktif: String(r[col('aktif')]).toUpperCase() !== 'FALSE',
  })).filter(r => r.kode_akses && r.aktif);
}

function resolveDt_(dtKode) {
  const r = readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id && x.dt_kode === String(dtKode || '').trim())[0];
  if (!r) throw new Error('DT tidak ditemukan di DAFTAR_DT: ' + dtKode);
  return r;
}

/** Tab CONFIG: kolom key | value. Nilai Date dikembalikan sebagai 'yyyy-MM-dd'. */
function readConfigMap_(ss) {
  const sh = ss.getSheetByName('CONFIG');
  const out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(row => {
    const k = String(row[0] || '').trim();
    if (k) out[k] = row[1] instanceof Date ? normDate_(row[1]) : row[1];
  });
  return out;
}

function setConfigValue_(ss, key, value) {
  const sh = ss.getSheetByName('CONFIG');
  if (!sh) return;
  const last = sh.getLastRow();
  const keys = last >= 2 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => String(r[0] || '').trim()) : [];
  const idx = keys.indexOf(key);
  const rowNo = idx >= 0 ? idx + 2 : last + 1;
  if (idx < 0) sh.getRange(rowNo, 1).setValue(key);
  sh.getRange(rowNo, 2).setNumberFormat('@').setValue(String(value));
}

function readLiburMap_(ss) {
  const out = {};
  const sh = ss.getSheetByName('HARI_LIBUR');
  if (!sh || sh.getLastRow() < 2) return out;
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const c = colIdx_(hdr, ['tanggal']);
  if (c < 0) return out;
  sh.getRange(2, c + 1, sh.getLastRow() - 1, 1).getValues().forEach(r => { const d = normDate_(r[0]); if (d) out[d] = true; });
  return out;
}

function readHasilPeriodes_(ss) {
  const sh = ss.getSheetByName(HASIL_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const c = colIdx_(hdr, ['periode']);
  if (c < 0) return [];
  return distinctPeriodes_(sh.getRange(2, c + 1, sh.getLastRow() - 1, 1).getValues().map(r => r[0]));
}

function ensureLogSheet_(ss) {
  let sh = ss.getSheetByName(LOG_TAB);
  if (!sh) {
    sh = ss.insertSheet(LOG_TAB);
    sh.getRange(1, 1, 1, LOG_HEADER.length).setValues([LOG_HEADER]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function readLogMap_(ss) {
  const out = {};
  const sh = ss.getSheetByName(LOG_TAB);
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, LOG_HEADER.length).getValues().forEach(r => {
    if (!r[0]) return;
    out[r[0]] = { label: r[1], ts: r[2] instanceof Date ? r[2] : null, rows: r[3], info: r[4] || '', compare: normDate_(r[5]) || String(r[5] || '') };
  });
  return out;
}

function upsertLogRow_(ss, rowVals) {
  const sh = ensureLogSheet_(ss);
  const last = sh.getLastRow();
  const keys = last >= 2 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => r[0]) : [];
  const idx = keys.indexOf(rowVals[0]);
  const padded = rowVals.slice(); while (padded.length < LOG_HEADER.length) padded.push('');
  sh.getRange(1, 6, Math.max(sh.getLastRow(), 2), 1).setNumberFormat('@'); // tanggal pembanding tetap teks
  sh.getRange(idx >= 0 ? idx + 2 : last + 1, 1, 1, LOG_HEADER.length).setValues([padded]);
}

function deleteLogRow_(ss, key) {
  const sh = ss.getSheetByName(LOG_TAB);
  if (!sh || sh.getLastRow() < 2) return;
  const keys = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => r[0]);
  const idx = keys.indexOf(key);
  if (idx >= 0) sh.deleteRow(idx + 2);
}

function recordLog_(ss, key, label, rows, info, compareIso) {
  try { upsertLogRow_(ss, [key, label, new Date(), rows, info || '', compareIso || '']); } catch (e) { /* log hanya bantu tampilan */ }
}

// ====================== BACA FILE ======================

/** .xlsx (base64) -> Google Sheet sementara -> {namaSheet: array2D}, lalu file sementara dihapus. */
function xlsxBase64ToSheets_(base64, filename) {
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), MimeType.MICROSOFT_EXCEL, filename || 'upload.xlsx');
  const file = Drive.Files.create({ name: 'TMP_IMPORT_' + new Date().getTime() + '_' + (filename || ''), mimeType: MimeType.GOOGLE_SHEETS }, blob);
  try {
    const tmp = SpreadsheetApp.openById(file.id);
    const tz = tmp.getSpreadsheetTimeZone();
    const out = {};
    tmp.getSheets().forEach(sh => {
      out[sh.getName()] = sh.getDataRange().getValues().map(row => row.map(c => {
        if (!(c instanceof Date)) return c;
        const hasTime = c.getHours() + c.getMinutes() + c.getSeconds() > 0;
        return Utilities.formatDate(c, tz, hasTime ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
      }));
    });
    return out;
  } finally {
    try { Drive.Files.remove(file.id); } catch (e) { /* bukan fatal */ }
  }
}

/** Sheet pertama (urutan file) yang headernya cocok. Kalau tidak ada, error dengan kolom yang kurang. */
function pickSheet_(sheets, spec) {
  const names = Object.keys(sheets);
  let best = null;
  for (let i = 0; i < names.length; i++) {
    const rows = sheets[names[i]].filter(r => r.some(c => c !== '' && c !== null && c !== undefined));
    if (!rows.length) continue;
    const h = findHeader_(rows, spec);
    if (h.ok) return { name: names[i], rows: rows, header: h };
    if (!best || h.missing.length < best.missing.length) best = { name: names[i], missing: h.missing };
  }
  throw new Error('File yang diupload sepertinya BUKAN file untuk kotak "' + spec.label + '" atau formatnya berubah. ' +
    (best ? 'Kolom tidak ketemu: ' + best.missing.join(', ') + '. ' : 'File kosong. ') +
    'Upload dibatalkan, data di tab ' + spec.key + ' tidak diubah.');
}

// ====================== TULIS KE SHEET DT ======================

function ensureGrid_(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
}

function padRows_(rows, w) {
  return rows.map(r => { const x = r.slice(); while (x.length < w) x.push(''); return x; });
}

// ====================== ARSIP BULANAN EXTRACT DMS ======================
// Extract DMS diganti total tiap upload dan sebulan sekali berpindah bulan. Supaya angka bulan lalu (Jasper, rekap kuartal, SS per
// BU) tidak hilang: (1) saat file bulan lebih baru masuk, isi tab bulan lama disalin ke tab tersembunyi "(Arsip) DMS_YYYY-MM"
// dan rekap SS per salesman per BU ditulis ke tab SS_BULANAN; (2) file bulan lebih lama dari isi tab (extract Okt/Nov yang
// diupload belakangan) hanya diarsipkan, tab bulan berjalan tidak diubah. Arsip tidak pernah dihapus tool ini.
const ARSIP_PREFIX = '(Arsip) DMS_', ARSIP_NORMS_ = '(Arsip) NORMS_', ARSIP_NGDMS_ = '(Arsip) NGDMS_';
const SS_BULANAN_TAB = 'SS_BULANAN';
const SS_BULANAN_HEADER = ['periode', 'kode_dsr', 'ss_bw', 'ss_pc', 'ss_hc', 'ss_fo', 'ss_total', 'disimpan_pada'];
const ARSIP_KOLOM = [['Salesman', 'DSR Code (Hygiene)'], ['SalesmaneNama'], ['Sub_division'], ['Category'], ['GSV'], ['Outlet', 'Kode Outlet Bersih'], ['Outlet Name', 'OutletName'], ['SKUCode', 'SKU Code'], ['TotalQuantity(PCS)', 'TotalQuantity (PCS)'], ['INVDate', 'InvDate', 'Tanggal']];
const BU_ARSIP = { 'BEAUTY & WELLBE': 'bw', 'BEAUTY & WELLBEING': 'bw', 'PERSONAL CARE': 'pc', 'HOME CARE': 'hc', 'FOODS': 'fo', BW: 'bw', PC: 'pc', HC: 'hc', FO: 'fo' };

/** Salin isi sebuah tab apa adanya (nilai dan format) ke tab arsip tersembunyi. */
function salinTabKeArsip_(ss, srcName, arsipName) {
  const src = ss.getSheetByName(srcName), lastRow = src ? src.getLastRow() : 0, lastCol = src ? src.getLastColumn() : 0;
  if (lastRow < 1 || lastCol < 1) return 0;
  let a = ss.getSheetByName(arsipName);
  if (!a) { a = ss.insertSheet(arsipName); a.hideSheet(); }
  a.clearContents();
  ensureGrid_(a, lastRow, lastCol);
  src.getRange(1, 1, lastRow, lastCol).copyTo(a.getRange(1, 1));
  return lastRow - 1;
}
/** Isi sebuah array 2D (file bulan lama) sebagai tab arsip tersembunyi, semua kolom teks supaya kode panjang tidak berubah. */
function tulisArsipRows_(ss, arsipName, rows) {
  const w = rows.reduce((m, r) => Math.max(m, r.length), 1), all = padRows_(rows, w);
  let a = ss.getSheetByName(arsipName);
  if (!a) { a = ss.insertSheet(arsipName); a.hideSheet(); }
  a.clearContents();
  ensureGrid_(a, all.length, w);
  a.getRange(1, 1, all.length, w).setNumberFormat('@');
  for (let i = 0; i < all.length; i += WRITE_CHUNK) { const c = all.slice(i, i + WRITE_CHUNK); a.getRange(i + 1, 1, c.length, w).setValues(c); }
  return all.length - 1;
}
/** Bulan 'YYYY-MM' dari tanggal terbesar di kolom INVDate sebuah array 2D (baris 1 = header). '' bila tidak terbaca. */
function bulanExtract_(aoa) {
  if (!aoa || aoa.length < 2) return '';
  const c = colIdx_(aoa[0], ['INVDate', 'InvDate', 'Tanggal']);
  return c < 0 ? '' : maxDateOf_(aoa.slice(1).map(r => r[c])).slice(0, 7);
}
/** Hanya kolom yang dipakai web, tanggal jadi teks dd/MM/yyyy seperti tab asli. Kolom yang tidak ada diisi kosong. */
function arsipKolom_(aoa) {
  const idx = ARSIP_KOLOM.map(g => colIdx_(aoa[0], g)), dI = ARSIP_KOLOM.length - 1;
  const head = ARSIP_KOLOM.map(g => g[0]);
  const body = aoa.slice(1).filter(r => r.some(c => c !== '' && c !== null && c !== undefined)).map(r => idx.map((i, k) => {
    if (i < 0) return '';
    const v = r[i];
    if (k === dI) { const d = normDate_(v); return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : (v === null || v === undefined ? '' : String(v)); }
    return v === null || v === undefined ? '' : v;
  }));
  return [head].concat(body);
}
/** Rekap SS per kode salesman per BU untuk satu periode dari array 2D extract. Baris di luar periode (bila tanggal terbaca) dilewati. */
function ssBulananRows_(aoa, periode, waktu) {
  const h = aoa[0], cS = colIdx_(h, ['Salesman', 'DSR Code (Hygiene)']), cB = colIdx_(h, ['Sub_division', 'Category']), cG = colIdx_(h, ['GSV']), cD = colIdx_(h, ['INVDate', 'InvDate', 'Tanggal']);
  if (cS < 0 || cG < 0) return [];
  const per = {};
  aoa.slice(1).forEach(r => {
    const k = kodeNumU_(r[cS]); if (!k) return;
    if (cD >= 0) { const d = normDate_(r[cD]); if (d && d.slice(0, 7) !== periode) return; }
    const g = typeof r[cG] === 'number' ? r[cG] : Number(String(englishNumber_(r[cG])).replace(/,/g, '')) || 0;
    const o = per[k] = per[k] || { bw: 0, pc: 0, hc: 0, fo: 0 };
    const b = cB >= 0 ? BU_ARSIP[String(r[cB] === null || r[cB] === undefined ? '' : r[cB]).trim().toUpperCase()] : '';
    if (b) o[b] += g;
  });
  return Object.keys(per).sort((a, b) => +a - +b).map(k => { const o = per[k]; return [periode, k, o.bw, o.pc, o.hc, o.fo, o.bw + o.pc + o.hc + o.fo, waktu || '']; });
}
/** Tulis tab arsip bulan itu dan baris SS_BULANAN (baris periode yang sama diganti, periode lain tetap). Mengembalikan {rows, dsr}. */
function simpanArsipBulan_(ss, periode, aoa) {
  const arsip = arsipKolom_(aoa), nama = ARSIP_PREFIX + periode;
  let sh = ss.getSheetByName(nama);
  if (!sh) { sh = ss.insertSheet(nama); sh.hideSheet(); }
  sh.clearContents();
  ensureGrid_(sh, arsip.length, arsip[0].length);
  sh.getRange(1, 1, arsip.length, arsip[0].length).setNumberFormat('General');
  [0, 5, 7, 9].forEach(ci => sh.getRange(1, ci + 1, arsip.length, 1).setNumberFormat('@'));   // kode salesman, outlet, SKU, tanggal tetap teks; GSV dan qty angka
  for (let i = 0; i < arsip.length; i += WRITE_CHUNK) { const c = arsip.slice(i, i + WRITE_CHUNK); sh.getRange(i + 1, 1, c.length, arsip[0].length).setValues(c); }
  const waktu = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
  const baru = ssBulananRows_(arsip, periode, waktu);
  const lama = readTextTab_(ss, SS_BULANAN_TAB, SS_BULANAN_HEADER).filter(r => normPeriode_(r[0]) !== periode);
  writeTextTab_(ss, SS_BULANAN_TAB, SS_BULANAN_HEADER, lama.concat(baru).sort((a, b) => String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : +a[1] - +b[1]));
  return { rows: arsip.length - 1, dsr: baru.length };
}

/** Salin isi tab SEBELUM ditimpa ke "(Backup) <tab>" (tersembunyi), plus catatan upload lamanya. */
function backupTab_(ss, key, prevLog) {
  try {
    const sh = ss.getSheetByName(key);
    if (!sh) return;
    const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
    if (lastRow < 1 || lastCol < 1) return;
    let bk = ss.getSheetByName(BACKUP_PREFIX + key);
    if (!bk) { bk = ss.insertSheet(BACKUP_PREFIX + key); bk.hideSheet(); }
    bk.clearContents();
    ensureGrid_(bk, lastRow, lastCol);
    sh.getRange(1, 1, lastRow, lastCol).copyTo(bk.getRange(1, 1));
    const nowFacts = prevLog || { label: key, ts: null, rows: lastRow - 1, info: '', compare: '' };
    upsertLogRow_(ss, ['bk:' + key, nowFacts.label, nowFacts.ts || '', nowFacts.rows, nowFacts.info, nowFacts.compare]);
  } catch (e) { /* jaring pengaman tambahan, jangan menggagalkan upload yang valid */ }
}

function textColIndexes_(spec, header, isCsv) {
  const groups = (spec.textCols || []).slice();
  if (isCsv && spec.dateCol) groups.push(spec.dateCol); // CSV: tanggal dd/MM/yyyy jangan ditebak Sheets
  return groups.map(g => colIdx_(header, g)).filter(i => i >= 0);
}

/** Ganti seluruh isi tab. rows[0] = header (raw: baris judul di atas header ikut). Mengembalikan jumlah baris data. */
function writeTab_(ss, spec, rows, isCsv) {
  const sh = ss.getSheetByName(spec.key) || ss.insertSheet(spec.key);
  const w = rows.reduce((m, r) => Math.max(m, r.length), 1);
  const all = padRows_(rows, w);
  const h = findHeader_(all, spec);
  const hdrIdx = h.ok ? h.rowIdx : 0;
  sh.clearContents();
  /* Aturan validasi lama (misalnya daftar pilihan di kolom C dari susunan kolom lama) tetap menempel setelah clearContents
     dan membuat Sheets menolak isi baru ("violates the data validation rules"). Tab ini hanya data mentah, jadi dibersihkan. */
  try { sh.getRange(1, 1, Math.max(sh.getMaxRows(), all.length), Math.max(sh.getMaxColumns(), w)).clearDataValidations(); } catch (e) { /* tanpa validasi tidak ada yang perlu dibersihkan */ }
  ensureGrid_(sh, all.length, w);
  sh.getRange(1, 1, all.length, w).setNumberFormat('General');
  textColIndexes_(spec, all[hdrIdx], isCsv).forEach(ci => sh.getRange(1, ci + 1, all.length, 1).setNumberFormat('@'));
  for (let i = 0; i < all.length; i += WRITE_CHUNK) {
    const chunk = all.slice(i, i + WRITE_CHUNK);
    sh.getRange(i + 1, 1, chunk.length, w).setValues(chunk);
  }
  return all.length - hdrIdx - 1;
}

/** TARGET: buang baris lama yang periodenya ada di file, tambahkan baris baru. Periode lain tidak disentuh. */
function upsertByPeriode_(ss, spec, rows, newPeriodes) {
  const sh = ss.getSheetByName(spec.key) || ss.insertSheet(spec.key);
  const fileHdr = rows[0].map(c => String(c).trim());
  let oldVals = sh.getLastRow() >= 1 && sh.getLastColumn() >= 1 ? sh.getDataRange().getValues() : [];
  oldVals = oldVals.filter(r => r.some(c => c !== ''));
  let hdr = oldVals.length ? oldVals[0].map(c => String(c).trim()) : fileHdr.slice();
  fileHdr.forEach(h => { if (hdr.indexOf(h) < 0) hdr.push(h); });
  const pOld = colIdx_(hdr, spec.upsertCol);
  const kept = oldVals.slice(1).filter(r => newPeriodes.indexOf(normPeriode_(r[pOld])) < 0)
    .map(r => hdr.map((h, i) => (i < r.length ? r[i] : '')));
  const fresh = rows.slice(1).map(r => hdr.map(h => { const i = fileHdr.indexOf(h); return i >= 0 && i < r.length ? r[i] : ''; }));
  const all = [hdr].concat(kept, fresh);
  sh.clearContents();
  ensureGrid_(sh, all.length, hdr.length);
  sh.getRange(1, 1, all.length, hdr.length).setNumberFormat('General');
  textColIndexes_(spec, hdr, false).forEach(ci => sh.getRange(1, ci + 1, all.length, 1).setNumberFormat('@'));
  sh.getRange(1, 1, all.length, hdr.length).setValues(all);
  return fresh.length;
}

/** Hapus cache 5 menit API baca supaya web app langsung melihat data baru. Gagal = tidak fatal. */
function clearWebCache_(dtKode) {
  try {
    const pusat = readRegistry_().filter(r => r.peran === 'pusat')[0];
    if (!pusat) return false;
    const url = API_URL + '?admin=clearCache&code=' + encodeURIComponent(pusat.kode_akses) + '&dt=' + encodeURIComponent(dtKode);
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
    return res.getResponseCode() === 200 && JSON.parse(res.getContentText()).ok === true;
  } catch (e) {
    return false;
  }
}

// ====================== READ FAKTA TAB (untuk indikator) ======================

/** Fakta tab sekarang. Hanya kolom yang perlu (tanggal / GSV / periode) yang dibaca penuh, supaya tab besar tetap cepat. */
function readFacts_(ss, spec) {
  const f = { exists: false, rows: 0, headerOk: false, missing: [], dataDate: '', sumValue: null, periodes: [], longNumbers: 0 };
  const sh = ss.getSheetByName(spec.key);
  if (!sh) return f;
  f.exists = true;
  const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return f;
  const head = sh.getRange(1, 1, Math.min(spec.maxScan || 3, lastRow), lastCol).getValues();
  const h = findHeader_(head, spec);
  f.headerOk = h.ok; f.missing = h.missing;
  if (!h.ok) { f.rows = Math.max(0, lastRow - 1); return f; }
  const first = h.rowIdx + 2; // baris sheet pertama setelah header
  f.rows = Math.max(0, lastRow - first + 1);
  if (f.rows === 0) return f;
  const hdr = head[h.rowIdx];
  const read = alts => {
    const c = colIdx_(hdr, alts);
    return c < 0 ? [] : sh.getRange(first, c + 1, f.rows, 1).getValues().map(r => r[0]);
  };
  if (spec.dateCol) f.dataDate = maxDateOf_(read(spec.dateCol));
  if (spec.sumCol) f.sumValue = sumOf_(read(spec.sumCol));
  if (spec.upsertCol) f.periodes = distinctPeriodes_(read(spec.upsertCol));
  return f;
}

// ====================== KPI GREAT SALES (scorecard AAM) ======================
// File "Monitoring DAILY KPI GREAT SALES.xlsx": sheet Summary ScoreCard (nilai resmi HO + rank),
// plus sheet pendukung (Perfect Stores, Weekly FOP, Banded) untuk daftar toko yang perlu dikejar.
// Ditulis ke Sheet PUSAT: GS_SCORECARD (riwayat per tanggal upload) dan GS_OUTLET (snapshot terakhir).

const GS_SCORE_TAB = 'GS_SCORECARD';
const GS_OUT_TAB = 'GS_OUTLET';
const GS_SCORE_HEADER = ['tanggal', 'kpi', 'label', 'target', 'bobot', 'aktual', 'poin', 'catatan'];
const GS_OUT_HEADER = ['tanggal', 'jenis', 'dist_kode', 'dist_nama', 'outlet_kode', 'outlet_nama', 'channel', 'remark', 'v1', 'v2', 'v3', 'status', 'detail'];
// Urutan kolom B..J di Summary ScoreCard.
const GS_KPI_KEYS = ['PS', 'FOP_SPM', 'FOP_MINIS', 'ASRT_SPM', 'ASRT_MINIS', 'BANDED_SPM', 'BANDED_MINIS', 'DR', 'R2G'];
const GS_PS_COMPONENTS = [
  ['COTC', 'Store Compliance COTC'], ['NPD', 'Store Compliance NPD'], ['SOS', 'Store Compliance SOS Category'],
  ['SSTD', 'Store Compliance SSTD Category'], ['Banded', 'Store Compliance Banded EVB'],
];
const BULAN_EN_ = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function gsNum_(v) {
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v === null || v === undefined ? '' : v).replace(/,/g, ''));
  return isNaN(n) ? null : n;
}
function gsStr_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
/** "15168386-ADITAMA CITRA PAPUA GT" -> ["15168386", "ADITAMA CITRA PAPUA GT"]. */
function gsSplitCode_(v) {
  const s = gsStr_(v), i = s.indexOf('-');
  return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()];
}
/** Minggu ISO 'yyyy-MM-dd' (sama dengan penomoran kolom "WW.2026" di sheet Weekly FOP). */
function isoWeek_(iso) {
  const ms = isoToUtc_(iso), d = new Date(ms);
  const day = d.getUTCDay() || 7;
  const thu = new Date(ms + (4 - day) * 86400000);
  const y0 = Date.UTC(thu.getUTCFullYear(), 0, 1);
  return Math.ceil(((thu.getTime() - y0) / 86400000 + 1) / 7);
}

/** Baris -> object per nama header (baris header = baris pertama yang berisi semua kolom wajib). */
function gsTable_(rows, required) {
  const h = findHeader_(rows, { required: required.map(x => [x]), maxScan: 5 });
  if (!h.ok) return null;
  const hdr = rows[h.rowIdx].map(gsStr_);
  return rows.slice(h.rowIdx + 1).map(r => { const o = {}; hdr.forEach((k, i) => { if (k && !(k in o)) o[k] = r[i]; }); return o; });
}

/** Pure: sheets {nama: array2D} -> {kpis:[...], score, rank, outlets:[...], warnings:[]}. */
function parseGreatSales_(sheets, todayIso) {
  const sc = sheets['Summary ScoreCard'];
  if (!sc) throw new Error('Sheet "Summary ScoreCard" tidak ditemukan. Pastikan file yang diupload adalah Monitoring DAILY KPI GREAT SALES.');
  const rowOf = label => sc.filter(r => normHdr_(r[0]) === label)[0];
  const hi = sc.findIndex(r => normHdr_(r[0]) === 'd/aam name');
  const tRow = rowOf('target'), bRow = rowOf('bobot nilai'), kRow = rowOf('keterangan') || [];
  if (hi < 0 || !tRow || !bRow || !sc[hi + 1]) throw new Error('Format Summary ScoreCard berubah (baris Target / Bobot nilai / D/AAM NAME tidak ketemu). Upload DIBATALKAN.');
  const hdr = sc[hi], val = sc[hi + 1];
  const cScore = colIdx_(hdr, ['SCORE']), cRank = colIdx_(hdr, ['RANK']);
  const kpis = GS_KPI_KEYS.map((key, i) => {
    const c = i + 1, target = gsNum_(tRow[c]), bobot = gsNum_(bRow[c]), aktual = gsNum_(val[c]);
    const poin = target > 0 && aktual !== null && bobot !== null ? bobot * Math.min(aktual / target, 1) : null;
    return { kpi: key, label: gsStr_(hdr[c]), target: target, bobot: bobot, aktual: aktual, poin: poin, catatan: gsStr_(kRow[c]) };
  });
  const score = cScore >= 0 ? gsNum_(val[cScore]) : null, rank = cRank >= 0 ? gsNum_(val[cRank]) : null;
  const warnings = [];
  const sumPoin = kpis.reduce((s, k) => s + (k.poin || 0), 0);
  if (score !== null && Math.abs(sumPoin - score) > 0.5) {
    warnings.push('Total poin hitungan ulang (' + sumPoin.toFixed(2) + ') beda dari SCORE di file (' + score.toFixed(2) + '). Rumus skor HO mungkin berubah.');
  }

  const outlets = [];
  let fopWeek = null;
  const ps = sheets['Perfect Stores'] && gsTable_(sheets['Perfect Stores'], ['Distributor Code&Name', 'Store Name', 'Status PS']);
  if (ps) ps.forEach(o => {
    if (!gsStr_(o['Store Name'])) return;
    const d = gsSplitCode_(o['Distributor Code&Name']), s = gsSplitCode_(o['Store Name']);
    const missing = GS_PS_COMPONENTS.filter(p => gsStr_(o[p[1]]) !== '' && gsNum_(o[p[1]]) === 0).map(p => p[0]);
    outlets.push({ jenis: 'PS', dist_kode: d[0], dist_nama: d[1], outlet_kode: s[0], outlet_nama: s[1], channel: gsStr_(o['Scope Channel']),
      remark: gsStr_(o['Remarks']), v1: gsStr_(o['Total Achieve KPI']), v2: gsNum_(o['Perfect Store']) === 1 ? 1 : 0, v3: '',
      status: gsStr_(o['Status PS']), detail: missing.join(', ') });
  });
  else warnings.push('Sheet "Perfect Stores" tidak terbaca, daftar toko PS kosong.');

  const fop = sheets['Weekly FOP'];
  if (fop && fop.length > 1) {
    const h = fop[0].map(gsStr_);
    const col = n => h.indexOf(n);
    const janIdx = h.map((x, i) => x.toUpperCase() === 'JAN' ? i : -1).filter(i => i >= 0);
    const month = +todayIso.slice(5, 7) - 1, year = todayIso.slice(0, 4), week = isoWeek_(todayIso);
    const weekCols = [];
    h.forEach((x, i) => { const m = /^(\d{1,2})\.(\d{4})\d?$/.exec(x); if (m && m[2] === year) weekCols.push([+m[1], i]); });
    if (janIdx.length < 3 || col('Outlet') < 0) warnings.push('Kolom bulan / Outlet di sheet "Weekly FOP" tidak lengkap, daftar FOP mungkin tidak akurat.');
    fop.slice(1).forEach(r => {
      if (!gsStr_(r[col('Outlet')]) || gsStr_(r[col('STATUS')]).toUpperCase() !== 'ACTIVE') return;
      const byWeek = {};
      weekCols.forEach(wc => { const n = gsNum_(r[wc[1]]) || 0; byWeek[wc[0]] = (byWeek[wc[0]] || 0) + n; });
      const ordered = Object.keys(byWeek).filter(k => byWeek[k] > 0).map(Number);
      if (ordered.length) fopWeek = Math.max(fopWeek || 0, Math.max.apply(null, ordered));
      outlets.push({ jenis: 'FOP', dist_kode: gsStr_(r[col('Distributor')]), dist_nama: gsStr_(r[col('Distributor Name')]),
        outlet_kode: gsStr_(r[col('Outlet')]), outlet_nama: gsStr_(r[col('Outlet Name')]), channel: gsStr_(r[col('Channel')]),
        remark: gsStr_(r[col('REMARK')]),
        v1: janIdx.length >= 1 ? (gsNum_(r[janIdx[0] + month]) || 0) : '',  // jumlah minggu ada order bulan ini
        v2: (byWeek[week] || 0) > 0 ? 1 : 0,                                  // sudah order minggu ini
        v3: ordered.length ? Math.max.apply(null, ordered) : '',             // minggu terakhir ada order
        status: janIdx.length >= 2 ? gsStr_(r[janIdx[1] + month]) : '',       // WEEKLY / BIWEEKLY / MONTHLY
        detail: janIdx.length >= 3 ? gsStr_(r[janIdx[2] + month]) : '' });
    });
  } else warnings.push('Sheet "Weekly FOP" tidak terbaca, daftar FOP kosong.');

  [['Banded SPM', 'SPM'], ['Banded Local Minis', 'LOCAL MINIS']].forEach(b => {
    (sheets[b[0]] || []).slice(1).forEach(r => {
      const s = gsSplitCode_(r[0]);
      if (s[0]) outlets.push({ jenis: 'BANDED_SKU', dist_kode: '', dist_nama: '', outlet_kode: s[0], outlet_nama: s[1], channel: b[1], remark: '', v1: '', v2: '', v3: '', status: '', detail: '' });
    });
  });
  const bo = sheets['LIST OUTLET MONITORING BANDED'] && gsTable_(sheets['LIST OUTLET MONITORING BANDED'], ['Distributor', 'Outlet', 'Outlet Name']);
  if (bo) bo.forEach(o => {
    if (!gsStr_(o['Outlet'])) return;
    outlets.push({ jenis: 'BANDED_OUTLET', dist_kode: gsStr_(o['Distributor']), dist_nama: gsStr_(o['Distributor Name']), outlet_kode: gsStr_(o['Outlet']),
      outlet_nama: gsStr_(o['Outlet Name']), channel: gsStr_(o['Channel']), remark: gsStr_(o['REMARK']), v1: '', v2: '', v3: '', status: gsStr_(o['Subchannel']), detail: '' });
  });
  // fopWeek = minggu terakhir yang ada order di file; kalau < minggu berjalan, data FOP belum sampai minggu ini.
  return { kpis: kpis, score: score, rank: rank, outlets: outlets, warnings: warnings, fopWeek: fopWeek, week: isoWeek_(todayIso) };
}

/** Upload file Great Sales -> GS_SCORECARD (upsert tanggal hari ini) + GS_OUTLET (ganti total). */
function processGreatSales(base64, filename) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheets = xlsxBase64ToSheets_(base64, filename);
    const today = todayIso_();
    const gs = parseGreatSales_(sheets, today);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const prev = readGsScorecard_(ss);
    const last = prev.length ? prev[prev.length - 1] : null;

    const scoreRows = gs.kpis.map(k => [today, k.kpi, k.label, k.target, k.bobot, k.aktual, k.poin, k.catatan])
      .concat([[today, 'SCORE', 'SCORE', '', 100, gs.score, gs.score, ''], [today, 'RANK', 'RANK', '', '', gs.rank, '', ''],
        [today, 'FOP_WEEK', 'Minggu data FOP terakhir', '', '', gs.fopWeek, '', 'Minggu berjalan ' + gs.week]]);
    let sh = ss.getSheetByName(GS_SCORE_TAB) || ss.insertSheet(GS_SCORE_TAB);
    let old = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, GS_SCORE_HEADER.length).getValues() : [];
    old = old.filter(r => normDate_(r[0]) && normDate_(r[0]) !== today).map(r => { r[0] = normDate_(r[0]); return r; });
    const allScore = [GS_SCORE_HEADER].concat(old, scoreRows);
    sh.clearContents();
    ensureGrid_(sh, allScore.length, GS_SCORE_HEADER.length);
    sh.getRange(1, 1, allScore.length, 1).setNumberFormat('@');
    sh.getRange(1, 1, allScore.length, GS_SCORE_HEADER.length).setValues(allScore);

    const outRows = [GS_OUT_HEADER].concat(gs.outlets.map(o => GS_OUT_HEADER.map(k => k === 'tanggal' ? today : (o[k] === null || o[k] === undefined ? '' : o[k]))));
    sh = ss.getSheetByName(GS_OUT_TAB) || ss.insertSheet(GS_OUT_TAB);
    sh.clearContents();
    ensureGrid_(sh, outRows.length, GS_OUT_HEADER.length);
    sh.getRange(1, 1, outRows.length, GS_OUT_HEADER.length).setNumberFormat('@');
    sh.getRange(1, 1, outRows.length, GS_OUT_HEADER.length).setValues(outRows.map(r => r.map(v => String(v))));

    const warnings = gs.warnings.slice();
    if (last && last.tanggal !== today && last.rank !== null && gs.rank !== null && gs.rank > last.rank) {
      warnings.push('Rank turun dari ' + last.rank + ' (' + fmtDateID_(last.tanggal) + ') ke ' + gs.rank + '.');
    }
    return { ok: true, score: gs.score, rank: gs.rank, prevRank: last && last.tanggal !== today ? last.rank : null,
      outlets: gs.outlets.length, warnings: warnings };
  } finally {
    lock.releaseLock();
  }
}

/** Riwayat {tanggal, score, rank} per tanggal upload, urut lama -> baru. */
function readGsScorecard_(ss) {
  const sh = ss.getSheetByName(GS_SCORE_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  const by = {};
  sh.getRange(2, 1, sh.getLastRow() - 1, GS_SCORE_HEADER.length).getValues().forEach(r => {
    const t = normDate_(r[0]); if (!t) return;
    const o = by[t] = by[t] || { tanggal: t, score: null, rank: null };
    if (r[1] === 'SCORE') o.score = gsNum_(r[5]);
    if (r[1] === 'RANK') o.rank = gsNum_(r[5]);
  });
  return Object.keys(by).sort().map(k => by[k]);
}

/** Indikator kotak Great Sales di halaman upload: hijau kalau sudah diupload hari kerja ini. */
function getGreatSalesStatus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hist = readGsScorecard_(ss);
  const today = todayIso_();
  if (!hist.length) return { level: 'red', text: 'Belum pernah diupload', history: [] };
  const last = hist[hist.length - 1];
  const prev = hist.length > 1 ? hist[hist.length - 2] : null;
  const trend = prev && prev.rank !== null && last.rank !== null ? (last.rank < prev.rank ? ' (naik dari ' + prev.rank + ')' : last.rank > prev.rank ? ' (turun dari ' + prev.rank + ')' : ' (tetap)') : '';
  const base = 'Rank ' + last.rank + trend + ' · score ' + (last.score === null ? '-' : last.score.toFixed(2)) + ' · data ' + fmtDateID_(last.tanggal);
  // Scorecard nasional terbit sebulan sekali: hijau bila sudah ada data bulan ini (atau bulan lalu selama 5 hari pertama bulan).
  const d0 = String(today).slice(0, 7), dm = +String(today).slice(8, 10);
  const need = dm <= 5 ? (function (y, m) { return m === 1 ? (y - 1) + '-12' : y + '-' + ('0' + (m - 1)).slice(-2); })(+d0.slice(0, 4), +d0.slice(5, 7)) : d0;
  const telat = String(last.tanggal).slice(0, 7) < need;
  return { level: telat ? 'amber' : 'green', text: (telat ? 'Belum update bulan ini. ' : '') + base, history: hist.slice(-14) };
}

// ====================== PERFECT STORES (upload mingguan) ======================
// File: sheet "Perfect Stores" apa adanya (satu baris per toko). Status PS dari HO (PS FULL / PS LITE /
// NOT PERFECT) dipakai apa adanya; 5 flag compliance disimpan untuk menunjukkan apa yang kurang.
// Target toko perfect per DT (Full + Lite) angka HO, disimpan di GS_TARGET dan bisa diubah di tool.

const PS_TAB = 'GS_PS';
const PS_HIST_TAB = 'GS_PS_HIST';
const PS_TARGET_TAB = 'GS_TARGET';
const PS_HEADER = ['tanggal', 'periode', 'dist_kode', 'dist_nama', 'outlet_kode', 'outlet_nama', 'channel', 'status', 'total_kpi',
  'cotc', 'npd', 'sos', 'sstd', 'banded', 's_cotc', 's_npd', 's_sos', 's_sstd', 's_banded'];
const PS_HIST_HEADER = ['tanggal', 'dist_kode', 'target', 'full', 'lite', 'perfect'];
const PS_TARGET_HEADER = ['dist_kode', 'dist_nama', 'target_full', 'target_lite'];
// Nilai awal dari dashboard HO (Okt 2026); selanjutnya diubah lewat tool.
const PS_TARGET_SEED = [['15168386', 'ADITAMA CITRA PAPUA GT', 0, 13], ['18078740', 'PT SWIKIE INDAH PRATAMA', 1, 3], ['15168388', 'PT.ADITAMA CITRA PAPUA - LMT - TIMIKA', 0, 2]];
const PS_FLAGS = [['cotc', 'Store Compliance COTC'], ['npd', 'Store Compliance NPD'], ['sos', 'Store Compliance SOS Category'],
  ['sstd', 'Store Compliance SSTD Category'], ['banded', 'Store Compliance Banded EVB']];
const PS_SCORES = [['s_cotc', 'Score COTC'], ['s_npd', 'Score NPD'], ['s_sos', 'Score SOS'], ['s_sstd', 'Score SSTD'], ['s_banded', 'Score Banded']];

/** Pure: sheets {nama: array2D} -> {stores:[...], periode, warnings}. Baris "Total" dibuang. */
function parsePerfectStores_(sheets) {
  const names = Object.keys(sheets);
  let rows = null;
  const pref = sheets['Perfect Stores'];
  const cands = (pref ? [pref] : []).concat(names.map(n => sheets[n]));
  for (let i = 0; i < cands.length && !rows; i++) rows = gsTable_(cands[i], ['Distributor Code&Name', 'Store Name', 'Status PS']);
  if (!rows) throw new Error('Kolom Distributor Code&Name, Store Name, dan Status PS tidak ditemukan. Pastikan file berisi sheet Perfect Stores.');
  const hdrKey = (o, prefix) => Object.keys(o).filter(k => normHdr_(k).indexOf(normHdr_(prefix)) === 0)[0];
  const warnings = [];
  const stores = [];
  let periode = '';
  rows.forEach(o => {
    const name = gsStr_(o['Store Name']);
    if (!name || normHdr_(o['Month']) === 'total') return;
    const d = gsSplitCode_(o['Distributor Code&Name']), s = gsSplitCode_(name);
    const st = gsStr_(o['Status PS']).toUpperCase();
    const status = st === 'PS FULL' || st === 'PS LITE' ? st : 'NOT PERFECT';
    if (!periode) periode = normPeriode_(o['Month']);
    const rec = { periode: periode, dist_kode: d[0], dist_nama: d[1], outlet_kode: s[0], outlet_nama: s[1],
      channel: gsStr_(o['Scope Channel']), status: status, total_kpi: gsStr_(o['Total Achieve KPI']) };
    PS_FLAGS.forEach(f => { const k = hdrKey(o, f[1]); const v = k ? gsNum_(o[k]) : null; rec[f[0]] = v === null ? '' : (v >= 1 ? 1 : 0); });
    PS_SCORES.forEach(f => { const k = hdrKey(o, f[1]); const v = k ? gsNum_(o[k]) : null; rec[f[0]] = v === null ? '' : v; });
    stores.push(rec);
  });
  if (!stores.length) throw new Error('Tidak ada baris toko yang terbaca dari file Perfect Stores.');
  return { stores: stores, periode: periode, warnings: warnings };
}

// ---- Format baru (2026-12): file rapi dari Power BI lewat Copilot, sheet Outlet PS + Detail SKU + Outlet x Category ----
// Satu baris per toko target (termasuk yang belum diaudit). Status PS, Achieve 1/0 dan Score tiap komponen dari Power BI apa adanya.
// SKU tidak tersedia disimpan di PS_SKU dan ringkasan per kategori di PS_KAT, untuk dorongan penjualan ke toko yang belum perfect.
const PS_SKU_TAB = 'PS_SKU';
const PS_KAT_TAB = 'PS_KAT';
const PS_SKU_HEADER = ['tanggal', 'dist_kode', 'outlet_kode', 'kpi', 'category', 'sku_kode', 'sku_nama'];
const PS_KAT_HEADER = ['tanggal', 'dist_kode', 'outlet_kode', 'kpi', 'category', 'dicek', 'tersedia'];
const PS2_REQUIRED = ['Kode DT', 'Kode Outlet', 'Status Audit', 'Status PS'];
const PS2_COMP = [['cotc', 'COTC'], ['npd', 'NPD'], ['sos', 'SOS'], ['sstd', 'SSTD'], ['banded', 'Banded EVB']];

/** Sheet pertama yang punya header format baru (sheet "Outlet PS" diperiksa lebih dulu), atau null. */
function psV2Rows_(sheets, required, preferred) {
  const names = Object.keys(sheets);
  const cands = (sheets[preferred] ? [sheets[preferred]] : []).concat(names.filter(n => n !== preferred).map(n => sheets[n]));
  for (let i = 0; i < cands.length; i++) { const t = gsTable_(cands[i], required); if (t) return t; }
  return null;
}
function isPsV2_(sheets) { return !!psV2Rows_(sheets, PS2_REQUIRED, 'Outlet PS'); }

/** Pure: sheets -> {stores, periode, tanggal, warnings, sku:[...]|null, kat:[...]|null, audited}. Hanya SKU Hitung=1 (duplikat Power BI dibuang). */
function parsePerfectStoresV2_(sheets) {
  const rows = psV2Rows_(sheets, PS2_REQUIRED, 'Outlet PS');
  if (!rows) return null;
  const warnings = [], stores = [], seen = {};
  let tanggal = '', periode = '', audited = 0, dupe = 0;
  const flagMismatch = [];
  rows.forEach(o => {
    const kode = gsStr_(o['Kode Outlet']);
    if (!kode || normHdr_(o['Nama Outlet']) === 'total') return;
    if (seen[gsStr_(o['Kode DT']) + '|' + kode]) { dupe++; return; }
    seen[gsStr_(o['Kode DT']) + '|' + kode] = true;
    const audit = normHdr_(o['Status Audit']) === 'sudah audit';
    const st = gsStr_(o['Status PS']).toUpperCase();
    const status = !audit ? 'BELUM AUDIT' : (st === 'PS FULL' || st === 'PS LITE' ? st : 'NOT PERFECT');
    if (audit) audited++;
    const d = normDate_(o['Data s/d']); if (d && d > tanggal) tanggal = d;
    if (!periode) periode = normPeriode_(o['Periode']);
    const kpi = gsNum_(o['Total KPI Achieve']);
    const rec = { periode: periode, dist_kode: gsStr_(o['Kode DT']), dist_nama: gsStr_(o['Nama Distributor']), outlet_kode: kode, outlet_nama: gsStr_(o['Nama Outlet']),
      channel: gsStr_(o['Scope Channel'] !== undefined ? o['Scope Channel'] : o['Channel']), status: status, total_kpi: audit && kpi !== null ? kpi + 'P' : '' };
    PS2_COMP.forEach(c => {
      const a = audit ? gsNum_(o[c[1] + ' Achieve']) : null, sc = audit ? gsNum_(o[c[1] + ' Score']) : null;
      rec[c[0]] = a === null ? '' : (a >= 1 ? 1 : 0);
      rec['s_' + c[0]] = sc === null ? '' : sc;
    });
    if (audit && (status === 'PS FULL' || status === 'PS LITE') && gsNum_(o['Flag PS (1/0)']) === 0) flagMismatch.push(rec.outlet_nama);
    stores.push(rec);
  });
  if (!stores.length) throw new Error('Tidak ada baris toko yang terbaca dari sheet Outlet PS.');
  if (dupe) warnings.push(dupe + ' baris toko kembar (DT dan kode sama) dilewati, yang pertama dipakai.');
  if (flagMismatch.length) warnings.push('Status PS perfect tapi Flag PS 0 di file: ' + flagMismatch.slice(0, 5).join(', ') + (flagMismatch.length > 5 ? ' dan ' + (flagMismatch.length - 5) + ' lain' : '') + '. Status PS dari file dipakai apa adanya.');
  if (!tanggal) warnings.push('Kolom "Data s/d" kosong, tanggal upload hari ini dipakai sebagai tanggal data.');

  const known = {}; stores.forEach(r => { known[r.dist_kode + '|' + r.outlet_kode] = r; });
  let sku = null, kat = null;
  const det = psV2Rows_(sheets, ['Kode DT', 'Kode Outlet', 'KPI', 'Category', 'SKU Code', 'Available (1/0)'], 'Detail SKU');
  if (det) {
    sku = []; const dt = {};
    det.forEach(o => {
      const kodeO = gsStr_(o['Kode Outlet']); if (!kodeO) return;
      if (String(o['Hitung (1=unik)']) === '0') return;
      if (gsNum_(o['Available (1/0)']) !== 0) return;
      const k = gsStr_(o['Kode DT']) + '|' + kodeO;
      if (!known[k]) { dt[k] = true; return; }
      sku.push({ dist_kode: gsStr_(o['Kode DT']), outlet_kode: kodeO, kpi: gsStr_(o['KPI']).toUpperCase(), category: gsStr_(o['Category']), sku_kode: gsStr_(o['SKU Code']), sku_nama: gsStr_(o['SKU Name']) });
    });
    const orphan = Object.keys(dt).length;
    if (orphan) warnings.push(orphan + ' toko di Detail SKU tidak ada di sheet Outlet PS (kode toko beda). Baris SKU toko itu dilewati.');
  } else warnings.push('Sheet Detail SKU tidak ditemukan, daftar SKU tidak tersedia tidak diubah.');
  const cat = psV2Rows_(sheets, ['Kode DT', 'Kode Outlet', 'KPI', 'Category', 'SKU Dicek', 'Tersedia'], 'Outlet x Category');
  if (cat) {
    kat = [];
    cat.forEach(o => {
      const kodeO = gsStr_(o['Kode Outlet']); if (!kodeO || !known[gsStr_(o['Kode DT']) + '|' + kodeO]) return;
      kat.push({ dist_kode: gsStr_(o['Kode DT']), outlet_kode: kodeO, kpi: gsStr_(o['KPI']).toUpperCase(), category: gsStr_(o['Category']), dicek: gsNum_(o['SKU Dicek']) || 0, tersedia: gsNum_(o['Tersedia']) || 0 });
    });
  }
  if (sku) {
    const withSku = {}; sku.forEach(r => { withSku[r.dist_kode + '|' + r.outlet_kode] = true; });
    const auditedNoDetail = stores.filter(r => r.status !== 'BELUM AUDIT' && kat && !kat.some(k => k.dist_kode === r.dist_kode && k.outlet_kode === r.outlet_kode)).length;
    if (kat && auditedNoDetail) warnings.push(auditedNoDetail + ' toko yang sudah diaudit tidak punya baris di Outlet x Category.');
  }
  return { stores: stores, periode: periode, tanggal: tanggal, warnings: warnings, sku: sku, kat: kat, audited: audited };
}

/** Pure: ringkasan per distributor {dist_kode: {nama, stores, full, lite, perfect}}. */
function summarizePs_(stores) {
  const by = {};
  stores.forEach(s => {
    const o = by[s.dist_kode] = by[s.dist_kode] || { kode: s.dist_kode, nama: s.dist_nama, stores: 0, full: 0, lite: 0, perfect: 0 };
    o.stores++;
    if (s.status === 'PS FULL') { o.full++; o.perfect++; }
    if (s.status === 'PS LITE') { o.lite++; o.perfect++; }
  });
  return by;
}

function readPsTargets_(ss) {
  let sh = ss.getSheetByName(PS_TARGET_TAB);
  if (!sh) {
    sh = ss.insertSheet(PS_TARGET_TAB);
    const seed = [PS_TARGET_HEADER].concat(PS_TARGET_SEED);
    sh.getRange(1, 1, seed.length, PS_TARGET_HEADER.length).setNumberFormat('@');
    sh.getRange(1, 1, seed.length, PS_TARGET_HEADER.length).setValues(seed.map(r => r.map(v => String(v))));
  }
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, PS_TARGET_HEADER.length).getValues()
    .filter(r => gsStr_(r[0])).map(r => ({ dist_kode: gsStr_(r[0]), dist_nama: gsStr_(r[1]), target_full: gsNum_(r[2]) || 0, target_lite: gsNum_(r[3]) || 0 }));
}

function writeText_(sh, rows) {
  sh.clearContents();
  ensureGrid_(sh, rows.length, rows[0].length);
  sh.getRange(1, 1, rows.length, rows[0].length).setNumberFormat('@');
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows.map(r => r.map(v => String(v === null || v === undefined ? '' : v))));
}

function getPsTargets() { return readPsTargets_(SpreadsheetApp.getActiveSpreadsheet()); }

/** list: [{dist_kode, dist_nama, target_full, target_lite}] -> ganti seluruh GS_TARGET. */
function savePsTargets(list) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    readPsTargets_(ss);
    const clean = (list || []).map(t => {
      const f = Math.round(Number(t.target_full)), l = Math.round(Number(t.target_lite));
      if (!gsStr_(t.dist_kode) || !(f >= 0) || !(l >= 0)) throw new Error('Target harus angka 0 atau lebih untuk tiap DT.');
      return [gsStr_(t.dist_kode), gsStr_(t.dist_nama), f, l];
    });
    writeText_(ss.getSheetByName(PS_TARGET_TAB), [PS_TARGET_HEADER].concat(clean));
    return { ok: true, targets: readPsTargets_(ss) };
  } finally {
    lock.releaseLock();
  }
}

/** Upload mingguan Perfect Stores -> GS_PS (ganti total) + GS_PS_HIST (upsert tanggal hari ini). */
function processPerfectStores(base64, filename) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheets = xlsxBase64ToSheets_(base64, filename);
    const v2 = parsePerfectStoresV2_(sheets);
    const ps = v2 || parsePerfectStores_(sheets);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const realToday = todayIso_();
    const today = (v2 && v2.tanggal) || realToday;   // format baru: tanggal data dari kolom "Data s/d", bukan tanggal upload
    const warnings = ps.warnings.slice();
    if (today > realToday) warnings.push('Tanggal data di file (' + fmtDateID_(today) + ') lebih baru dari hari ini. Cek file.');
    if (ps.periode && ps.periode !== realToday.slice(0, 7) + '-01' && ps.periode !== realToday.slice(0, 7)) {
      warnings.push('File berisi periode ' + fmtPeriodeID_(ps.periode) + ', bukan bulan ini.');
    }
    const targets = readPsTargets_(ss);
    const sum = summarizePs_(ps.stores);
    const known = {}; targets.forEach(t => { known[t.dist_kode] = true; });
    const added = Object.keys(sum).filter(k => !known[k]);
    if (added.length) {
      const all = targets.map(t => [t.dist_kode, t.dist_nama, t.target_full, t.target_lite]).concat(added.map(k => [k, sum[k].nama, 0, 0]));
      writeText_(ss.getSheetByName(PS_TARGET_TAB), [PS_TARGET_HEADER].concat(all));
      warnings.push('Distributor baru di file: ' + added.map(k => k + ' ' + sum[k].nama).join(', ') + '. Isi targetnya di kartu Perfect Stores.');
    }
    const prevSh = ss.getSheetByName(PS_TAB);
    if (v2 && prevSh && prevSh.getLastRow() > 1) {
      const prevDate = normDate_(prevSh.getRange(2, 1).getValue());
      if (prevDate && prevDate > today) warnings.push('Data di file (' + fmtDateID_(today) + ') lebih lama dari data yang sudah tersimpan (' + fmtDateID_(prevDate) + '). Data lama ditimpa.');
    }
    const prevPerfect = prevSh && prevSh.getLastRow() > 1
      ? prevSh.getRange(2, 8, prevSh.getLastRow() - 1, 1).getValues().filter(r => r[0] === 'PS FULL' || r[0] === 'PS LITE').length : null;
    const rows = [PS_HEADER].concat(ps.stores.map(s => PS_HEADER.map(k => k === 'tanggal' ? today : s[k])));
    writeText_(prevSh || ss.insertSheet(PS_TAB), rows);

    const hsh = ss.getSheetByName(PS_HIST_TAB) || ss.insertSheet(PS_HIST_TAB);
    let old = hsh.getLastRow() > 1 ? hsh.getRange(2, 1, hsh.getLastRow() - 1, PS_HIST_HEADER.length).getValues() : [];
    old = old.filter(r => normDate_(r[0]) && normDate_(r[0]) !== today).map(r => { r[0] = normDate_(r[0]); return r; });
    const tmap = {}; readPsTargets_(ss).forEach(t => { tmap[t.dist_kode] = t.target_full + t.target_lite; });
    const hist = Object.keys(sum).map(k => [today, k, tmap[k] || 0, sum[k].full, sum[k].lite, sum[k].perfect]);
    writeText_(hsh, [PS_HIST_HEADER].concat(old, hist));

    let skuInfo = null;
    if (v2 && v2.sku) {
      writeText_(ss.getSheetByName(PS_SKU_TAB) || ss.insertSheet(PS_SKU_TAB), [PS_SKU_HEADER].concat(v2.sku.map(r => PS_SKU_HEADER.map(k => k === 'tanggal' ? today : r[k]))));
      if (v2.kat) writeText_(ss.getSheetByName(PS_KAT_TAB) || ss.insertSheet(PS_KAT_TAB), [PS_KAT_HEADER].concat(v2.kat.map(r => PS_KAT_HEADER.map(k => k === 'tanggal' ? today : r[k]))));
      const tokoSku = {}; v2.sku.forEach(r => { tokoSku[r.dist_kode + '|' + r.outlet_kode] = true; });
      skuInfo = { sku: v2.sku.length, toko: Object.keys(tokoSku).length };
    }

    const tot = Object.keys(sum).reduce((a, k) => ({ perfect: a.perfect + sum[k].perfect, full: a.full + sum[k].full, lite: a.lite + sum[k].lite, target: a.target + (tmap[k] || 0) }),
      { perfect: 0, full: 0, lite: 0, target: 0 });
    if (prevPerfect !== null && tot.perfect < prevPerfect) warnings.push('Toko perfect TURUN dari ' + prevPerfect + ' ke ' + tot.perfect + ' dibanding upload sebelumnya.');
    return { ok: true, stores: ps.stores.length, audited: v2 ? v2.audited : null, tanggal: today, skuInfo: skuInfo, perfect: tot.perfect, full: tot.full, lite: tot.lite, target: tot.target,
      prevPerfect: prevPerfect, perDt: Object.keys(sum).map(k => sum[k]), warnings: warnings };
  } finally {
    lock.releaseLock();
  }
}

function getPsStatus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(PS_TAB);
  const targets = readPsTargets_(ss);
  if (!sh || sh.getLastRow() < 2) return { level: 'red', text: 'Belum pernah diupload', targets: targets };
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, PS_HEADER.length).getValues();
  const date = normDate_(v[0][0]), sum = summarizePs_(v.map(r => ({ dist_kode: r[2], dist_nama: r[3], status: r[7] })));
  const tgt = targets.reduce((a, t) => a + t.target_full + t.target_lite, 0);
  const per = Object.keys(sum).reduce((a, k) => a + sum[k].perfect, 0);
  const age = daysBetween_(date, todayIso_());
  const pct = tgt > 0 ? ' (' + (per / tgt * 100).toFixed(1).replace('.', ',') + '%)' : '';
  return { level: age > 10 ? 'red' : age > 7 ? 'amber' : 'green',
    text: per + ' dari target ' + tgt + ' toko perfect' + pct + ' · data ' + fmtDateID_(date) + (age > 7 ? ' · sudah ' + age + ' hari, update mingguan' : ''), targets: targets };
}

// ====================== TARGET ASSORTMENT PER DT & CHANNEL ======================
// Target = total lines (toko x base pack) per channel per DT, dari rata-rata Q4 2025. Dibaca live API (view=gs).

const ASRT_TARGET_TAB = 'GS_ASRT_TARGET';
const ASRT_TARGET_HEADER = ['dist_kode', 'dist_nama', 'channel', 'target_lines'];
const ASRT_CHANNELS = ['LOCAL SUPERMARKET', 'LOCAL MINIS'];

/** Baris target per DT terdaftar x channel; yang belum pernah diisi muncul dengan 0. */
function getAsrtTargets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(ASRT_TARGET_TAB);
  const have = {};
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().forEach(r => { have[gsStr_(r[0]) + '|' + gsStr_(r[2])] = gsNum_(r[3]) || 0; });
  }
  const out = [];
  readRegistry_().filter(r => r.peran === 'dt' && r.sheet_id).forEach(r => {
    ASRT_CHANNELS.forEach(ch => out.push({ dist_kode: r.dt_kode, dist_nama: r.nama_dt, channel: ch, target_lines: have[r.dt_kode + '|' + ch] || 0 }));
  });
  return out;
}

function saveAsrtTargets(list) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const rows = (list || []).map(t => {
      const n = Math.round(Number(t.target_lines));
      if (!gsStr_(t.dist_kode) || ASRT_CHANNELS.indexOf(t.channel) < 0 || !(n >= 0)) throw new Error('Target harus angka 0 atau lebih.');
      return [gsStr_(t.dist_kode), gsStr_(t.dist_nama), t.channel, n];
    });
    writeText_(ss.getSheetByName(ASRT_TARGET_TAB) || ss.insertSheet(ASRT_TARGET_TAB), [ASRT_TARGET_HEADER].concat(rows));
    return { ok: true, targets: getAsrtTargets() };
  } finally {
    lock.releaseLock();
  }
}

// ====================== REFERENSI GREAT SALES: DAFTAR TOKO MONITORING + SKU BANDED ======================
// Weekly FOP dan Banded dihitung live oleh API dari DMS Extract. Dua daftar ini yang menentukan "toko mana" dan "SKU mana".
// File: workbook yang sama dengan Monitoring DAILY KPI GREAT SALES (sheet Weekly FOP / LIST OUTLET MONITORING BANDED untuk toko,
// Banded SPM / Banded Local Minis untuk SKU). Bagian yang tidak ada di file tidak mengubah data lama.

const GS_TOKO_TAB = 'GS_TOKO';
const GS_BSKU_TAB = 'GS_BANDED_SKU';
const GS_CFG_TAB = 'GS_CONFIG';
const GS_MANUAL_TAB = 'GS_MANUAL';
const GS_TOKO_HEADER = ['tanggal', 'dist_kode', 'dist_nama', 'outlet_kode', 'outlet_nama', 'channel', 'subchannel', 'remark', 'status'];
const GS_BSKU_HEADER = ['tanggal', 'channel', 'sku_kode', 'sku_nama'];
const GS_CFG_HEADER = ['key', 'value', 'keterangan'];
const GS_MANUAL_HEADER = ['tanggal', 'rank', 'dr', 'waktu'];
// Sama dengan GS_CFG_DEFAULT di API (Code.gs live); nilai di tab GS_CONFIG menang.
const GS_CFG_DEFS = [
  ['remark_spm', 'LOCAL SPM', 'REMARK toko yang dihitung sebagai Supermarket (pisahkan koma)'],
  ['remark_minis', 'TOP 1000 LOCAL MINIS, LOCAL MINIS', 'REMARK toko yang dihitung sebagai Local Minis (pisahkan koma)'],
  ['fop_weekly', 3, 'Minggu order dalam sebulan supaya toko dihitung WEEKLY'],
  ['fop_biweekly', 2, 'Minggu order supaya toko dihitung BIWEEKLY (di bawahnya MONTHLY)'],
  ['banded_spm', 0.8, 'Ambang toko SPM tercapai Banded: bagian SKU banded SPM yang sudah dibeli bulan ini (0-1)'],
  ['banded_minis', 0.7, 'Ambang toko Local Minis tercapai Banded (0-1)'],
];

function gsChannelOf_(v, fallbackName) {
  const t = (String(v || '') + ' ' + String(fallbackName || '')).toUpperCase();
  return t.indexOf('MINIS') >= 0 ? 'MINIS' : t.indexOf('SPM') >= 0 || t.indexOf('SUPERMARKET') >= 0 ? 'SPM' : '';
}

/** Pure: sheets {nama: array2D} -> {stores, skus, storeSheet, warnings}. */
function parseGsRef_(sheets) {
  const warnings = [], stores = [], skus = [];
  const names = Object.keys(sheets);
  let rows = null, storeSheet = '';
  const order = ['Weekly FOP', 'LIST OUTLET MONITORING BANDED'].filter(n => sheets[n]).concat(names);
  for (let i = 0; i < order.length && !rows; i++) {
    rows = gsTable_(sheets[order[i]], ['Distributor', 'Outlet', 'Outlet Name', 'REMARK']);
    if (rows) storeSheet = order[i];
  }
  if (rows) {
    const seen = {};
    rows.forEach(o => {
      const code = gsStr_(o['Outlet']); if (!code || seen[code]) return;
      seen[code] = true;
      stores.push({ dist_kode: gsStr_(o['Distributor']), dist_nama: gsStr_(o['Distributor Name']), outlet_kode: code, outlet_nama: gsStr_(o['Outlet Name']),
        channel: gsStr_(o['Channel']), subchannel: gsStr_(o['Subchannel']), remark: gsStr_(o['REMARK']).toUpperCase(),
        status: gsStr_(o['STATUS']) ? gsStr_(o['STATUS']).toUpperCase() : 'ACTIVE' });
    });
  }
  names.filter(n => /banded/i.test(n) && !/outlet|monitoring/i.test(n)).forEach(n => {
    const r = sheets[n];
    const h = findHeader_(r, { required: [['LIST SKU']], maxScan: 5 });
    if (!h.ok) return;
    const cS = colIdx_(r[h.rowIdx], ['LIST SKU']), cC = colIdx_(r[h.rowIdx], ['CHANNEL']);
    r.slice(h.rowIdx + 1).forEach(row => {
      const s = gsStr_(row[cS]); if (!s) return;
      const m = /^(\d+)\s*-\s*(.*)$/.exec(s);
      const ch = gsChannelOf_(cC >= 0 ? row[cC] : '', n);
      if (!m || !ch) { warnings.push('Baris SKU banded tidak terbaca di sheet "' + n + '": ' + s.slice(0, 40)); return; }
      skus.push({ channel: ch, sku_kode: m[1], sku_nama: m[2].trim() });
    });
  });
  if (!stores.length && !skus.length) throw new Error('Tidak ada daftar toko (kolom Distributor, Outlet, Outlet Name, REMARK) maupun daftar SKU banded (kolom LIST SKU) di file ini.');
  return { stores: stores, skus: skus, storeSheet: storeSheet, warnings: warnings };
}

function readGsConfig_(ss) {
  let sh = ss.getSheetByName(GS_CFG_TAB);
  if (!sh) { sh = ss.insertSheet(GS_CFG_TAB); writeText_(sh, [GS_CFG_HEADER].concat(GS_CFG_DEFS)); }
  const have = {};
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { have[gsStr_(r[0])] = r[1]; });
  const out = {};
  GS_CFG_DEFS.forEach(d => { const v = have[d[0]]; out[d[0]] = v === undefined || gsStr_(v) === '' ? d[1] : (typeof d[1] === 'number' ? gsNum_(String(v).replace(',', '.')) : gsStr_(v)); });
  return out;
}

function getGsConfig() { return readGsConfig_(SpreadsheetApp.getActiveSpreadsheet()); }

function saveGsConfig(cfg) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const rows = GS_CFG_DEFS.map(d => {
      let v = cfg[d[0]];
      if (typeof d[1] === 'number') {
        v = gsNum_(String(v).replace(',', '.'));
        const ok = d[0].indexOf('banded') === 0 ? v !== null && v > 0 && v <= 1 : v !== null && v >= 1 && v <= 6 && v === Math.round(v);
        if (!ok) throw new Error(d[0].indexOf('banded') === 0 ? 'Ambang banded harus antara 0 dan 1 (contoh 0,8).' : 'Jumlah minggu harus bilangan bulat 1 sampai 6.');
      } else {
        v = gsStr_(v);
        if (!v) throw new Error('Daftar REMARK tidak boleh kosong.');
      }
      return [d[0], v, d[2]];
    });
    if (rows[2][1] < rows[3][1]) throw new Error('Minggu WEEKLY tidak boleh lebih kecil dari BIWEEKLY.');
    writeText_(ss.getSheetByName(GS_CFG_TAB) || ss.insertSheet(GS_CFG_TAB), [GS_CFG_HEADER].concat(rows));
    return { ok: true, cfg: readGsConfig_(ss) };
  } finally {
    lock.releaseLock();
  }
}

function summarizeGsRef_(ss) {
  const sh = ss.getSheetByName(GS_TOKO_TAB), sk = ss.getSheetByName(GS_BSKU_TAB);
  const stores = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, GS_TOKO_HEADER.length).getValues() : [];
  const skus = sk && sk.getLastRow() > 1 ? sk.getRange(2, 1, sk.getLastRow() - 1, GS_BSKU_HEADER.length).getValues() : [];
  return { stores: stores, skus: skus };
}

/** Hitung toko per grup (SPM / MINIS / tidak dihitung) berdasarkan config; dipakai kartu status dan hasil upload. */
function gsRefCounts_(stores, cfg) {
  const spm = String(cfg.remark_spm).toUpperCase().split(',').map(s => s.trim()), mini = String(cfg.remark_minis).toUpperCase().split(',').map(s => s.trim());
  const c = { SPM: 0, MINIS: 0, excluded: 0, inactive: 0, excludedBy: {} };
  stores.forEach(r => {
    const remark = String(r.remark === undefined ? r[7] : r.remark).toUpperCase().trim(), status = String(r.status === undefined ? r[8] : r.status).toUpperCase();
    if (status === 'INACTIVE') { c.inactive++; return; }
    if (spm.indexOf(remark) >= 0) c.SPM++; else if (mini.indexOf(remark) >= 0) c.MINIS++;
    else { c.excluded++; c.excludedBy[remark || '(kosong)'] = (c.excludedBy[remark || '(kosong)'] || 0) + 1; }
  });
  return c;
}

function processGsRef(base64, filename) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheets = xlsxBase64ToSheets_(base64, filename);
    const ref = parseGsRef_(sheets);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const today = todayIso_(), warnings = ref.warnings.slice();
    const cfg = readGsConfig_(ss);
    const before = summarizeGsRef_(ss);
    const done = [];
    if (ref.stores.length) {
      const rows = [GS_TOKO_HEADER].concat(ref.stores.map(s => [today, s.dist_kode, s.dist_nama, s.outlet_kode, s.outlet_nama, s.channel, s.subchannel, s.remark, s.status]));
      writeText_(ss.getSheetByName(GS_TOKO_TAB) || ss.insertSheet(GS_TOKO_TAB), rows);
      const c = gsRefCounts_(ref.stores, cfg);
      done.push(ref.stores.length + ' toko dari sheet "' + ref.storeSheet + '": dihitung ' + c.SPM + ' SPM + ' + c.MINIS + ' Local Minis; nonaktif ' + c.inactive + '; tidak dihitung ' + c.excluded + (c.excluded ? ' (' + Object.keys(c.excludedBy).map(k => k + ' ' + c.excludedBy[k]).join(', ') + ')' : ''));
      if (c.excluded && !(c.SPM + c.MINIS)) warnings.push('Tidak ada toko dengan REMARK yang cocok dengan config. Cek remark_spm / remark_minis.');
      const reg = {}; readRegistry_().forEach(r => { if (r.peran === 'dt' && r.sheet_id) reg[String(r.dt_kode)] = true; });
      const unk = {}; ref.stores.forEach(s => { if (!reg[s.dist_kode]) unk[s.dist_kode + ' ' + s.dist_nama] = true; });
      if (Object.keys(unk).length) warnings.push('Distributor ini belum terdaftar di DAFTAR_DT, tokonya tidak bisa dihitung dari DMS: ' + Object.keys(unk).join(', ') + '.');
    }
    if (ref.skus.length) {
      writeText_(ss.getSheetByName(GS_BSKU_TAB) || ss.insertSheet(GS_BSKU_TAB), [GS_BSKU_HEADER].concat(ref.skus.map(k => [today, k.channel, k.sku_kode, k.sku_nama])));
      const n = { SPM: 0, MINIS: 0 }; ref.skus.forEach(k => { n[k.channel]++; });
      done.push('SKU banded: ' + n.SPM + ' SPM, ' + n.MINIS + ' Local Minis');
    }
    if (!ref.stores.length) warnings.push('Daftar toko tidak ada di file ini, daftar toko lama tetap dipakai.');
    if (!ref.skus.length) warnings.push('Daftar SKU banded tidak ada di file ini, daftar SKU lama tetap dipakai.');
    if (before.stores.length && ref.stores.length && ref.stores.length < before.stores.length * 0.8) warnings.push('Jumlah toko turun dari ' + before.stores.length + ' ke ' + ref.stores.length + '. Pastikan file lengkap.');
    return { ok: true, done: done, warnings: warnings };
  } finally {
    lock.releaseLock();
  }
}

function getGsRefStatus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = readGsConfig_(ss), s = summarizeGsRef_(ss);
  if (!s.stores.length) return { level: 'red', text: 'Belum ada daftar toko monitoring', cfg: cfg };
  const c = gsRefCounts_(s.stores, cfg), date = normDate_(s.stores[0][0]);
  const n = { SPM: 0, MINIS: 0 }; s.skus.forEach(r => { n[String(r[1])] = (n[String(r[1])] || 0) + 1; });
  const miss = !s.skus.length ? ' · SKU banded belum ada' : '';
  const rekap = readRekapStatus_(ss);
  return { level: !s.skus.length ? 'amber' : 'green', cfg: cfg, rekap: rekap,
    text: 'Dihitung ' + c.SPM + ' toko SPM + ' + c.MINIS + ' Local Minis · SKU banded ' + n.SPM + ' SPM / ' + n.MINIS + ' Minis · daftar ' + fmtDateID_(date) + miss };
}

// ====================== RANK & %DR (isian manual mingguan) ======================
/** rank bilangan bulat >= 1; drPct persen 0-100 (boleh koma). Satu baris per tanggal, hari yang sama ditimpa. */
function saveManualKpi(rank, drPct) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const r = gsNum_(String(rank).replace(',', '.')), d = gsNum_(String(drPct).replace(',', '.'));
    if (r === null || r < 1 || r !== Math.round(r)) throw new Error('Rank harus bilangan bulat 1 atau lebih.');
    if (d === null || d < 0 || d > 100) throw new Error('%DR harus angka 0 sampai 100.');
    const ss = SpreadsheetApp.getActiveSpreadsheet(), today = todayIso_();
    const sh = ss.getSheetByName(GS_MANUAL_TAB) || ss.insertSheet(GS_MANUAL_TAB);
    let old = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, GS_MANUAL_HEADER.length).getValues() : [];
    old = old.filter(x => normDate_(x[0]) && normDate_(x[0]) !== today).map(x => [normDate_(x[0]), x[1], x[2], x[3]]);
    const now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
    writeText_(sh, [GS_MANUAL_HEADER].concat(old, [[today, r, d / 100, now]]));
    return { ok: true, status: getManualStatus() };
  } finally {
    lock.releaseLock();
  }
}

function getManualStatus() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(GS_MANUAL_TAB);
  if (!sh || sh.getLastRow() < 2) return { level: 'red', text: 'Belum pernah diisi', rank: '', dr: '' };
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, GS_MANUAL_HEADER.length).getValues().filter(r => normDate_(r[0]));
  const l = v[v.length - 1], date = normDate_(l[0]), age = daysBetween_(date, todayIso_());
  const drTxt = (gsNum_(l[2]) * 100).toFixed(1).replace('.', ',') + '%';
  return { level: age > 10 ? 'red' : age > 7 ? 'amber' : 'green', rank: l[1], dr: Math.round(gsNum_(l[2]) * 1000) / 10,
    text: 'Rank ' + l[1] + ' · %DR ' + drTxt + ' · diisi ' + fmtDateID_(date) + (age > 7 ? ' · sudah ' + age + ' hari, update mingguan' : '') };
}


// ====================== REKAP BULANAN OTOMATIS ======================
// Setelah upload DMS, API menyimpan hasil bulan data (FOP, SKU banded, assortment) ke GS_BULANAN / GS_BULANAN_ASRT.
// FINAL kalau data sudah sampai hari kerja terakhir bulan itu; selain itu draft yang ditimpa tiap upload.

/** Panggil admin=snapshot di API live. dtKode kosong = semua DT. Hasil: array {status, periode, ...} atau {error}. */
function snapshotViaApi_(dtKode) {
  try {
    const pusat = readRegistry_().filter(r => r.peran === 'pusat')[0];
    if (!pusat) return { error: 'kode pusat tidak ada di DAFTAR_DT' };
    const url = API_URL + '?admin=snapshot&code=' + encodeURIComponent(pusat.kode_akses) + '&dt=' + encodeURIComponent(dtKode || '');
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
    const j = JSON.parse(res.getContentText());
    return j.ok ? j.saved : { error: j.error || ('HTTP ' + res.getResponseCode()) };
  } catch (e) {
    return { error: String(e) };
  }
}

/** Pure. Hasil snapshotViaApi_ -> {lines:[teks], final:bool, ok:bool}. */
function snapshotLines_(saved) {
  if (!saved || saved.error) return { ok: false, final: false, lines: ['Rekap bulanan gagal disimpan: ' + (saved && saved.error || 'tidak ada jawaban') + '. Upload DMS tetap berhasil; coba Simpan rekap sekarang di baris Toko monitoring.'] };
  const lines = []; let final = false;
  saved.forEach(x => {
    const nm = (x.dist_nama || x.dist_kode) + ' ' + (x.periode ? fmtPeriodeID_(x.periode) : '');
    if (x.status === 'final') { final = true; lines.push('Rekap final tersimpan: ' + nm + ', data sampai ' + fmtDateID_(x.dataSampai) + (x.catatan ? '. ' + x.catatan : '')); }
    else if (x.status === 'draft') lines.push('Rekap ' + nm + ' diperbarui sebagai draft (data sampai ' + fmtDateID_(x.dataSampai) + '). Final setelah data sampai ' + fmtDateID_(x.hariKerjaTerakhir) + ', hari kerja terakhir bulan itu.');
    else if (x.status === 'dilewati') lines.push('Rekap ' + nm + ' tidak ditimpa: yang tersimpan lebih lengkap (sampai ' + fmtDateID_(x.tersimpanSampai) + ').');
    else if (x.status === 'kosong') lines.push('Rekap ' + (x.dist_nama || x.dist_kode) + ' dilewati: DMS Extract kosong.');
    else if (x.status === 'error') lines.push('Rekap ' + (x.dist_nama || x.dist_kode) + ' gagal: ' + x.error);
  });
  return { ok: true, final: final, lines: lines };
}

/** Tombol manual di kartu Daftar toko: simpan rekap semua DT dari DMS yang sekarang ada. */
function saveRekapNow() {
  return snapshotLines_(snapshotViaApi_(''));
}

/** Ringkasan rekap tersimpan untuk kartu status: ['Okt 2026 final (sampai 31 Okt)', ...]. */
function readRekapStatus_(ss) {
  const sh = ss.getSheetByName('GS_BULANAN'), sa = ss.getSheetByName('GS_BULANAN_ASRT');
  const by = {};
  [sh, sa].forEach((t, i) => {
    if (!t || t.getLastRow() < 2) return;
    const hdr = t.getRange(1, 1, 1, t.getLastColumn()).getValues()[0].map(String);
    const cP = hdr.indexOf('periode'), cS = hdr.indexOf('data_sampai'), cF = hdr.indexOf('final');
    t.getRange(2, 1, t.getLastRow() - 1, hdr.length).getValues().forEach(r => {
      const p = String(r[cP]); if (!p) return;
      const o = by[p] = by[p] || { sampai: '', final: true };
      if (String(r[cS]) > o.sampai) o.sampai = String(r[cS]);
      if (String(r[cF]) !== '1') o.final = false;
    });
  });
  return Object.keys(by).sort().map(p => fmtPeriodeID_(p) + (by[p].final ? ' final' : ' draft') + ' (sampai ' + fmtDateID_(by[p].sampai) + ')');
}

// ====================== CEK STOK & HARGA NAIK ======================
// Dua file, diparse di browser (Index.html) lalu dikirim sebagai baris bersih:
//  - Daftar harga Unilever (sheet HARGA BARU + HARGA LAMA) -> HARGA_PL, ganti total, berlaku untuk semua DT.
//  - Distributor Stock Report per DT -> STOK_GUDANG, hanya baris DT itu yang diganti.
// Halaman cek-stok.html membaca keduanya lewat API (?view=stok). Nilai beli / MAP tidak pernah dikirim.

const HARGA_TAB = 'HARGA_PL';
const HARGA_HEADER = ['sku', 'barcode', 'brand', 'nama', 'kemasan', 'isi', 'mulai', 'h_new', 'h_old', 's_new', 's_old', 'tanggal_pl'];
const STOK_TAB = 'STOK_GUDANG';
const STOK_HEADER = ['dt_kode', 'tanggal', 'sku', 'karton', 'lusin', 'pcs', 'isi', 'rpp'];
const JUAL_TAB = 'JUAL_SKU';
const JUAL_HEADER = ['dt_kode', 'sku', 'bkt', 'mulai', 'v'];
const FLAG_TAB = 'SKU_FLAG';
const FLAG_HEADER = ['barcode', 'flag', 'plu', 'ket'];

function writeTextTab_(ss, name, header, rows) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  const all = [header].concat(rows.map(r => r.map(v => String(v === null || v === undefined ? '' : v))));
  ensureGrid_(sh, all.length, header.length);
  sh.getRange(1, 1, all.length, header.length).setNumberFormat('@');
  sh.getRange(1, 1, all.length, header.length).setValues(all);
}

function readTextTab_(ss, name, header) {
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, header.length).getValues().filter(r => r.some(c => c !== ''));
}

/** Jenis SKU KPI ke bentuk baku. Sama dengan jenisOf di assets/kunjungan-calc.js. Tidak dikenal = ''. */
function jenisKpi_(v) {
  const t = String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase().replace(/^SKU\s+/, '');
  if (t === 'COTC') return t;
  // NPD di Perfect Store dinamai Market Maker (keputusan pemilik 2026-12-14): jenis NPD lama dibaca sebagai MM. NPD Jasper (insentif) datang dari kotak Daftar NPD Jasper.
  if (t === 'MM' || t === 'NPD' || t === 'MARKET MAKER' || t === 'MARKET MAKING') return 'MM';
  if (t === 'BANDED' || t === 'BANDED PACK') return 'BANDED';
  if (t === 'FOKUS' || t === 'FOCUS') return 'FOKUS';
  if (t === 'THEMATIC' || t === 'NPD THEMATIC' || t === 'BIG BETS' || t === 'BIG BET') return 'THEMATIC';
  return '';
}
/**
 * Pure. rows = hasil adaptSkuKpi_ (kolom LEVEL-9 berisi LEVEL-9 atau barcode), master = isi tab MASTER_PRODUK (baris 1 = header, boleh kosong).
 * Hasil: daftar peringatan (teks) tentang nilai yang tidak dikenal sebagai LEVEL-9 maupun barcode. Kolom barcode di Master Produk (dari Product Hierarchy) wajib
 * ada supaya barcode bisa dipetakan; bila belum ada tetapi file berisi barcode, peringatannya menyuruh upload ulang Product Hierarchy.
 */
function skuKpiKenali_(ss, rows, masterAoa) {
  const out = [], master = masterAoa || (ss && ss.getSheetByName('MASTER_PRODUK') ? ss.getSheetByName('MASTER_PRODUK').getDataRange().getValues() : []);
  if (!master.length || !rows || rows.length < 2) return out;
  const mh = master[0].map(x => String(x).trim()), cL = mh.indexOf('LEVEL-9'), cB = mh.indexOf('barcode'), cP = mh.indexOf('parent_barcode');
  const l9 = {}, bc = {}; master.slice(1).forEach(r => { if (cL >= 0) l9[String(r[cL]).trim()] = 1; if (cB >= 0 && String(r[cB]).trim()) bc[String(r[cB]).trim()] = 1; if (cP >= 0 && String(r[cP]).trim()) bc[String(r[cP]).trim()] = 1; });
  const h = rows[0].map(x => String(x).trim()), c = h.indexOf('LEVEL-9'); if (c < 0) return out;
  const seen = {}, tidak = []; let nL = 0, nB = 0;
  rows.slice(1).forEach(r => { const v = String(r[c]).trim(); if (!v || seen[v]) return; seen[v] = 1; if (l9[v]) nL++; else if (bc[v]) nB++; else tidak.push(v); });
  if (nB) out.push(nB + ' nilai dikenali sebagai barcode dan dipetakan ke LEVEL-9 lewat Master Produk.');
  if (tidak.length) {
    const angka = tidak.filter(v => /^\d{8,14}$/.test(v)).length;
    out.push(tidak.length + ' nilai tidak dikenali sebagai LEVEL-9 maupun barcode, SKU itu tidak tampil di Kunjungan Toko. Contoh: ' + tidak.slice(0, 3).join(', ') + '.' + (cB < 0 && angka ? ' Master Produk belum punya kolom barcode: upload ulang Product Hierarchy.' : ''));
  }
  return out;
}

/** rows = header + data (header di baris 1). Jenis dibakukan; baris tanpa jenis, channel, atau LEVEL-9 dibuang; jenis tak dikenal menggagalkan upload. */
function adaptSkuKpi_(rows) {
  // Kolom LEVEL-9 boleh berisi kode LEVEL-9 (basepack) atau barcode, dan boleh diberi judul "LEVEL-9", "Basepack", atau "Barcode": judulnya dibakukan jadi LEVEL-9,
  // artinya (LEVEL-9 atau barcode) dikenali per baris oleh halaman (assets/app.js) lewat Master Produk.
  const h = rows[0].map(c => String(c).trim()), j = colIdx_(h, ['jenis']), c = colIdx_(h, ['channel']), b = colIdx_(h, ['LEVEL-9', 'Basepack', 'Barcode']);
  const salah = {}, hdr = rows[0].slice(); hdr[b] = 'LEVEL-9';
  const out = [hdr];
  rows.slice(1).forEach(r => {
    const ch = String(r[c] === null || r[c] === undefined ? '' : r[c]).trim(), bp = String(r[b] === null || r[b] === undefined ? '' : r[b]).trim();
    if (!ch || !bp) return;
    const k = jenisKpi_(r[j]);
    if (!k) { salah[String(r[j] || '(kosong)').trim() || '(kosong)'] = 1; return; }
    const x = r.slice(); x[j] = k; x[c] = ch; x[b] = bp; out.push(x);
  });
  const s = Object.keys(salah);
  if (s.length) throw new Error('Kolom jenis tidak dikenal: ' + s.slice(0, 5).join(', ') + '. Pakai COTC, Market Maker (NPD lama dibaca Market Maker), Banded, SKU Fokus, atau NPD Thematic. Upload dibatalkan, data tidak diubah.');
  return out;
}

// ====================== PRODUCT HIERARCHY + DATA KATEGORI DARI TREND ======================
// Dashboard Performa (menu Kategori) dulu diisi dari ekspor Power BI ke GS_KAT_BULAN. Sekarang sumbernya file Trend Sales yang sama
// dengan trend penjualan: SKU dipetakan ke Division, Category, dan Brand lewat file ULI Product Hierarchy (GS_KAT_PRODUK), lalu
// dijumlah per toko x brand x bulan ke GS_KAT_BULAN. Hanya bulan yang sudah tutup; bulan berjalan belum lengkap jadi dilewati.
const KAT_PRODUK_TAB = 'GS_KAT_PRODUK', KAT_PRODUK_HEADER = ['sku', 'category', 'brand', 'division'];
const KAT_BULAN_TAB = 'GS_KAT_BULAN', KAT_BULAN_HEADER = ['periode', 'dist_kode', 'outlet_kode', 'division', 'category', 'brand', 'gsv', 'outlet_nama', 'channel'];
const MASTER_PRODUK_HEADER = ['SKUCode', 'LEVEL-9', 'BU', 'nama_basepack', 'parent_sku', 'parent_desc', 'barcode', 'parent_barcode', 'category', 'division'];
/**
 * Pure. rows = [[sku, brand, category, division, level9, basepack, subdivision, parentSku, parentDesc, barcode, parentBarcode]] dari halaman upload (file ULI Product Hierarchy; empat kolom terakhir boleh kosong).
 * Hasil: baris GS_KAT_PRODUK (sku, category, brand, division) dan baris MASTER_PRODUK (SKUCode, LEVEL-9, BU = SUB DIVISION2, nama_basepack, parent_sku, parent_desc, barcode = Product (PC), parent_barcode).
 * SKU dobel dan SKU tanpa kode dibuang; MASTER_PRODUK hanya untuk baris yang punya LEVEL-9.
 */
function produkHierBaris_(rows) {
  const kat = [], master = [], seen = {};
  rows.forEach(r => {
    const t = i => String(r[i] === null || r[i] === undefined ? '' : r[i]).trim(), sku = t(0);
    if (!sku || seen[sku]) return; seen[sku] = 1;
    kat.push([sku, t(2), t(1), t(3)]);
    if (t(4)) master.push([sku, t(4), t(6), t(5), t(7), t(8), t(9), t(10), t(2), t(3)]);   // category (Oral Care, Skin Cleansing, ...) dan division ikut supaya halaman bisa menyaring per kategori SKU
  });
  return { kat: kat, master: master };
}
/** rows dari halaman upload. Mengganti seluruh GS_KAT_PRODUK (Sheet pusat) dan MASTER_PRODUK di Sheet tiap DT: satu file untuk dua keperluan. */
const PH_INFO_TAB = 'PH_INFO';
function saveProdukHier(rows, tanggal) {
  if (!Array.isArray(rows) || rows.length < 1000) throw new Error('Product Hierarchy terlalu sedikit (' + (rows ? rows.length : 0) + ' SKU). Upload dibatalkan.');
  const h = produkHierBaris_(rows);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    writeTextTab_(SpreadsheetApp.getActiveSpreadsheet(), KAT_PRODUK_TAB, KAT_PRODUK_HEADER, h.kat);
    // Tanggal data di file ("Last updated") dan kapan diupload, untuk keterangan di kotak Product Hierarchy.
    writeTextTab_(SpreadsheetApp.getActiveSpreadsheet(), PH_INFO_TAB, ['key', 'value'], [['tanggal_file', /^\d{4}-\d{2}-\d{2}$/.test(String(tanggal || '')) ? String(tanggal) : ''], ['diupload', todayIso_()]]);
    const dts = {}, gagal = {};
    readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).forEach(x => {
      try {
        const ss = SpreadsheetApp.openById(x.sheet_id), lama = ss.getSheetByName('MASTER_PRODUK');
        if (lama && lama.getLastRow() > 1000 && h.master.length < (lama.getLastRow() - 1) * 0.5) throw new Error('Hasil ' + h.master.length + ' SKU, Master Produk lama ' + (lama.getLastRow() - 1) + ' SKU. Tidak diganti.');
        backupTab_(ss, 'MASTER_PRODUK', null);
        writeTextTab_(ss, 'MASTER_PRODUK', MASTER_PRODUK_HEADER, h.master);
        clearWebCache_(x.dt_kode);
        dts[x.nama_dt || x.dt_kode] = h.master.length;
      } catch (e) { gagal[x.nama_dt || x.dt_kode] = String(e && e.message || e); }
    });
    return { ok: true, rows: h.kat.length, master: h.master.length, dts: dts, gagal: gagal };
  } finally { lock.releaseLock(); }
}
// ====================== BRIEF JASPER ======================
// Kotak "Brief Jasper": browser mengubah halaman PDF brief menjadi gambar JPEG, server menyimpannya di tab BRIEF_JASPER (Sheet pusat, hanya pemilik)
// dalam potongan teks base64 (batas sel 50.000 karakter). API utama (muatBrief_) menyajikan hanya halaman milik peran pemanggil: sr (salesman SR LMT), dss, dan om. Halaman DSS dan OM terpisah, tetapi keduanya dibaca akun DT (OM tidak punya akun sendiri di JJ).
// Isi brief memuat nilai insentif internal, jadi tidak boleh masuk repo publik dan hanya keluar lewat kode akses.
const BRIEF_TAB = 'BRIEF_JASPER', BRIEF_HEADER = ['peran', 'urut', 'bagian', 'jumlah', 'data', 'label', 'halaman', 'diunggah'];
const BRIEF_PERAN = ['sr', 'dss', 'om'], BRIEF_PERAN_NAMA = { sr: 'Salesman', dss: 'DSS', om: 'OM' };
const BRIEF_CHUNK = 45000, BRIEF_MAX_HAL = 6, BRIEF_MAX_CHAR = 700000;
/** Pure. Teks data URL JPEG dipotong jadi bagian <= BRIEF_CHUNK karakter. */
function briefPotong_(dataUrl) {
  const out = []; for (let i = 0; i < dataUrl.length; i += BRIEF_CHUNK) out.push(dataUrl.slice(i, i + BRIEF_CHUNK)); return out;
}
/** Pure. rows = baris tab (array) -> { label, diunggah, jumlah: { sr, dss, om } } (jumlah halaman per peran). */
function briefRingkas_(rows) {
  const jml = { sr: {}, dss: {}, om: {} }; let label = '', diunggah = '';
  rows.forEach(r => { const p = String(r[0]); if (!jml[p]) return; jml[p][String(r[1])] = 1; if (String(r[5])) label = String(r[5]); if (String(r[7]) > diunggah) diunggah = String(r[7]); });
  return { label: label, diunggah: diunggah, jumlah: { sr: Object.keys(jml.sr).length, dss: Object.keys(jml.dss).length, om: Object.keys(jml.om).length } };
}
/** Satu halaman brief (gambar JPEG data URL) untuk satu peran. mulai = true menghapus brief lama dulu (halaman pertama dari unggahan baru). */
function saveBriefHalaman(peran, urut, halaman, dataUrl, label, mulai) {
  peran = String(peran || ''); urut = parseInt(urut, 10);
  if (BRIEF_PERAN.indexOf(peran) < 0) throw new Error('Peran brief tidak dikenal.');
  if (!(urut >= 0 && urut < BRIEF_MAX_HAL)) throw new Error('Maksimal ' + BRIEF_MAX_HAL + ' halaman per peran.');
  dataUrl = String(dataUrl || '');
  if (dataUrl.indexOf('data:image/jpeg;base64,') !== 0) throw new Error('Halaman harus gambar JPEG.');
  if (dataUrl.length > BRIEF_MAX_CHAR) throw new Error('Gambar halaman terlalu besar (' + Math.round(dataUrl.length / 1000) + ' KB). Pecah ke halaman lain atau perkecil.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let rows = mulai ? [] : readTextTab_(ss, BRIEF_TAB, BRIEF_HEADER).filter(r => !(String(r[0]) === peran && String(r[1]) === String(urut)));
    const bag = briefPotong_(dataUrl), now = todayIso_();
    bag.forEach((t, i) => rows.push([peran, urut, i, bag.length, t, String(label || '').slice(0, 40), String(halaman || '').slice(0, 10), now]));
    writeTextTab_(ss, BRIEF_TAB, BRIEF_HEADER, rows);
    return { ok: true, bagian: bag.length };
  } finally { lock.releaseLock(); }
}
function getBriefStatus() {
  const r = briefRingkas_(readTextTab_(SpreadsheetApp.getActiveSpreadsheet(), BRIEF_TAB, BRIEF_HEADER)), n = r.jumlah;
  if (!(n.sr + n.dss + n.om)) return { level: 'red', text: 'Belum diupload. Salesman, DSS, dan OM belum punya brief di JJ.', label: '' };
  const kurang = BRIEF_PERAN.filter(p => !n[p]).map(p => BRIEF_PERAN_NAMA[p]);
  return { level: kurang.length ? 'amber' : 'green', label: r.label, text: (r.label ? r.label + ': ' : '') + BRIEF_PERAN.map(p => BRIEF_PERAN_NAMA[p] + ' ' + n[p] + ' halaman').join(', ') + (r.diunggah ? ', diupload ' + fmtDateID_(r.diunggah) : '') + (kurang.length ? '. Belum ada untuk ' + kurang.join(', ') : '') };
}

function getProdukHierStatus() {
  const n = readTextTab_(SpreadsheetApp.getActiveSpreadsheet(), KAT_PRODUK_TAB, KAT_PRODUK_HEADER).length;
  if (n < 1000) return { level: 'red', text: 'Belum diupload. Dashboard Performa dan Master Produk butuh ini.' };
  const kurang = [];
  readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).forEach(x => {
    try { const sh = SpreadsheetApp.openById(x.sheet_id).getSheetByName('MASTER_PRODUK'); if (!sh || sh.getLastRow() < 1000) kurang.push(x.nama_dt || x.dt_kode); } catch (e) { kurang.push(x.nama_dt || x.dt_kode); }
  });
  const info = {}; readTextTab_(SpreadsheetApp.getActiveSpreadsheet(), PH_INFO_TAB, ['key', 'value']).forEach(r => { info[String(r[0])] = String(r[1]); });
  const tf = info.tanggal_file || '', ket = (tf ? 'data per ' + fmtDateID_(tf) : 'tanggal data tidak tercatat') + (info.diupload ? ', diupload ' + fmtDateID_(info.diupload) : '');
  const umur = tf ? Math.round((Date.parse(todayIso_()) - Date.parse(tf)) / 86400000) : 0;
  if (kurang.length) return { level: 'amber', text: n + ' SKU, ' + ket + '. Master Produk belum terisi: ' + kurang.join(', ') + '. Upload ulang file ini.' };
  if (umur > 90) return { level: 'amber', text: n + ' SKU, ' + ket + '. Sudah ' + umur + ' hari, upload Product Hierarchy terbaru.' };
  return { level: 'green', text: n + ' SKU, ' + ket + '. Dipakai Dashboard Performa dan Master Produk semua DT' };
}
/**
 * Pure. rows = [[dt, outlet, 'YYYY-MM', sku, gsv, nama, subchannel]], produk = {sku: [division, category, brand]}, bulanMaks = bulan terakhir yang
 * boleh masuk ('YYYY-MM', bulan berjalan tidak ikut). Hasil: baris GS_KAT_BULAN, bulan per DT, dan hitungan SKU tanpa kategori.
 */
function katAgregasi_(rows, produk, bulanMaks) {
  const agg = {}, nama = {}, bulanDt = {}, tanpa = {}, lewat = {};
  let nol = 0;
  rows.forEach(r => {
    const dt = String(r[0]).trim(), o = String(r[1]).trim(), ym = String(r[2]).trim(), sku = String(r[3]).trim(), v = Number(r[4]);
    if (!dt || !o || !/^\d{4}-\d{2}$/.test(ym) || !isFinite(v)) return;
    if (bulanMaks && ym > bulanMaks) { lewat[ym] = 1; return; }
    (bulanDt[dt] = bulanDt[dt] || {})[ym] = 1;
    const h = produk[sku] || null; if (!h) tanpa[sku] = 1;
    const k = [ym, dt, o, h ? h[0] : '', h ? h[1] : '', h ? h[2] : ''].join('\u0001');
    agg[k] = (agg[k] || 0) + v;
    if (!nama[dt + '|' + o]) nama[dt + '|' + o] = [String(r[5] || '').trim(), String(r[6] || '').trim()];
  });
  const out = [];
  Object.keys(agg).forEach(k => {
    const v = Math.round(agg[k]); if (v === 0) { nol++; return; }
    const p = k.split('\u0001'), nm = nama[p[1] + '|' + p[2]] || ['', ''];
    out.push([p[0], p[1], p[2], p[3], p[4], p[5], v, nm[0], nm[1]]);
  });
  const kunci = r => r.slice(0, 6).join('\u0001');
  out.sort((a, b) => kunci(a) < kunci(b) ? -1 : kunci(a) > kunci(b) ? 1 : 0);
  return { rows: out, bulanDt: Object.keys(bulanDt).reduce((o, d) => { o[d] = Object.keys(bulanDt[d]).sort(); return o; }, {}), skuTanpa: Object.keys(tanpa), bulanLewat: Object.keys(lewat).sort(), nol: nol };
}
/** Pure. lama = baris GS_KAT_BULAN sekarang; baris DT x bulan yang ada di bulanDt diganti baris baru, sisanya tetap. */
function katGabung_(lama, baru, bulanDt) {
  const ym = v => v instanceof Date ? v.getFullYear() + '-' + pad2_(v.getMonth() + 1) : String(v).trim().slice(0, 7);
  const ada = {}; Object.keys(bulanDt).forEach(d => bulanDt[d].forEach(m => { ada[d + '|' + m] = 1; }));
  return lama.filter(r => !ada[String(r[1]).trim() + '|' + ym(r[0])]).concat(baru);
}
/** Isi GS_KAT_BULAN sekarang dibaca per nama kolom (tab lama dari ekspor Power BI boleh berbeda urutan atau punya kolom lain). */
function readKatBulan_(ss) {
  const sh = ss.getSheetByName(KAT_BULAN_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim()), idx = KAT_BULAN_HEADER.map(n => h.indexOf(n));
  if (idx[0] < 0 || idx[1] < 0 || idx[2] < 0 || idx[6] < 0) throw new Error('Tab GS_KAT_BULAN punya header yang tidak dikenali. Dibatalkan, data tidak diubah.');
  return v.slice(1).filter(r => r.some(c => c !== '')).map(r => idx.map((i, k) => i < 0 ? '' : (k === 6 ? r[i] : (r[i] instanceof Date ? r[i].getFullYear() + '-' + pad2_(r[i].getMonth() + 1) : String(r[i] === null || r[i] === undefined ? '' : r[i])))));
}
function writeKatBulan_(ss, rows) {
  const sh = ss.getSheetByName(KAT_BULAN_TAB) || ss.insertSheet(KAT_BULAN_TAB);
  sh.clearContents();
  const all = [KAT_BULAN_HEADER].concat(rows), w = KAT_BULAN_HEADER.length;
  ensureGrid_(sh, all.length, w);
  sh.getRange(1, 1, all.length, w).setNumberFormat('@');
  sh.getRange(2, 7, Math.max(1, all.length - 1), 1).setNumberFormat('General');
  for (let i = 0; i < all.length; i += WRITE_CHUNK) { const c = all.slice(i, i + WRITE_CHUNK); sh.getRange(i + 1, 1, c.length, w).setValues(c); }
}
/** rows dari file Trend Sales (browser): [[dt, outlet, 'YYYY-MM', sku, gsv rupiah, nama, subchannel]]. */
function saveJualKategori(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada baris penjualan untuk Dashboard Performa.');
  const ss = SpreadsheetApp.getActiveSpreadsheet(), reg = {};
  readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).forEach(x => { reg[String(x.dt_kode)] = true; });
  const produk = {}; readTextTab_(ss, KAT_PRODUK_TAB, KAT_PRODUK_HEADER).forEach(r => { produk[String(r[0]).trim()] = [String(r[3]).trim(), String(r[1]).trim(), String(r[2]).trim()]; });
  if (Object.keys(produk).length < 1000) throw new Error('Product Hierarchy belum diupload. Upload kotak Product Hierarchy dulu, lalu ulangi trend penjualan.');
  const ini = todayIso_().slice(0, 7), maks = (function (y, m) { return m === 1 ? (y - 1) + '-12' : y + '-' + pad2_(m - 1); })(+ini.slice(0, 4), +ini.slice(5, 7));
  const mine = rows.filter(r => reg[String(r[0]).trim()]);
  const a = katAgregasi_(mine, produk, maks);
  if (!a.rows.length) throw new Error('Tidak ada bulan tutup yang bisa disimpan. Bulan berjalan tidak dipakai.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const lama = readKatBulan_(ss), gab = katGabung_(lama, a.rows, a.bulanDt);
    if (lama.length >= 100 && gab.length < lama.length * 0.5) throw new Error('Hasil gabungan hanya ' + gab.length + ' baris dari ' + lama.length + ' baris lama. Dibatalkan, data tidak diubah.');
    writeKatBulan_(ss, gab);
    return { ok: true, rows: a.rows.length, total: gab.length, bulanDt: a.bulanDt, skuTanpa: a.skuTanpa.length, bulanLewat: a.bulanLewat };
  } finally { lock.releaseLock(); }
}

// ====================== AKUN SALESMAN (halaman Kunjungan Toko) ======================
// Baris DAFTAR_DT peran sales: server utama hanya mengirim data salesman itu (respondSales_ di google-apps-script/Code.gs).
// Kode dibuat acak di sini dan hanya dikembalikan sekali ke pemilik di halaman tool; tidak pernah dicatat di log.
// Kode otomatis mudah diingat: dua kata pendek + empat angka, mis. "kopibatu-4827" (sekitar 650 juta kemungkinan; server juga
// memperlambat dan mencatat percobaan kode salah). Kode buatan sendiri minimal 8 karakter, ada huruf dan angka.
const KATA_KODE_ = ['kopi', 'batu', 'ikan', 'sagu', 'pala', 'padi', 'laut', 'bukit', 'angin', 'hujan', 'bulan', 'bintang', 'api', 'tanah', 'kayu', 'daun', 'madu', 'garam', 'jahe', 'kelapa', 'pisang', 'mangga', 'jeruk', 'tebu', 'rusa', 'burung', 'kuda', 'sapi', 'rajawali', 'kasuari', 'perahu', 'layar', 'pantai', 'karang', 'sungai', 'danau', 'rimba', 'lembah', 'puncak', 'fajar', 'senja', 'embun', 'petir', 'awan', 'pelangi', 'cahaya', 'bayang', 'gunung', 'pulau', 'tanjung', 'teluk', 'kebun', 'ladang', 'sawah', 'jagung', 'keladi', 'nanas', 'sirih', 'cengkeh', 'kemiri', 'vanili', 'kakao'];
function angkaAcak_(n) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now());
  let r = []; for (let i = 0; i < n; i++) r.push(((b[i] % 256) + 256) % 256);
  return r;
}
function kodeAcak_() {
  const r = angkaAcak_(8), d = angkaAcak_(4).map(x => x % 10).join('');
  const k = i => KATA_KODE_[(r[i] * 256 + r[i + 1]) % KATA_KODE_.length];
  return k(0) + k(2) + '-' + d;
}
/** Kode buatan pemilik: kosong = otomatis. Selain itu minimal 8 karakter, ada huruf dan angka, tanpa spasi. */
function kodeSendiriValid_(v) {
  const t = String(v === null || v === undefined ? '' : v).trim();
  if (!t) return '';
  if (t.length < 8) throw new Error('Kode minimal 8 karakter.');
  if (t.length > 40 || /\s/.test(t)) throw new Error('Kode tidak boleh memakai spasi dan maksimal 40 karakter.');
  if (!/[A-Za-z]/.test(t) || !/\d/.test(t)) throw new Error('Kode harus memuat huruf dan angka, misalnya sagu-resta-21.');
  return t;
}
const kodeNumU_ = v => { const n = parseInt(String(v === null || v === undefined ? '' : v).trim(), 10); return isFinite(n) ? String(n) : ''; };
/** Isi mentah DAFTAR_DT (termasuk baris nonaktif) + indeks kolom; kolom kode_dsr ditambahkan bila belum ada. */
function regMentah_(tambahKolom) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(REG_TAB);
  if (!sh) throw new Error('Tab tidak ditemukan: ' + REG_TAB);
  let v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim());
  if (tambahKolom && h.indexOf('kode_dsr') < 0) { sh.getRange(1, h.length + 1).setValue('kode_dsr'); v = sh.getDataRange().getValues(); h = v[0].map(x => String(x).trim()); }
  const c = n => h.indexOf(n);
  return { sh, v, h, c };
}
/** DSR aktif (channel bukan '-') di Sheet satu DT: [{kode, nama}]. */
function dsrDt_(sheetId) {
  const sh = SpreadsheetApp.openById(sheetId).getSheetByName('DSR');
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim()), k = h.indexOf('kode_dsr'), n = h.indexOf('nama_dsr'), ch = h.indexOf('channel');
  return v.slice(1).filter(r => kodeNumU_(r[k]) && String(ch < 0 ? '' : r[ch]).trim() !== '-').map(r => ({ kode: kodeNumU_(r[k]), nama: String(r[n] || '').trim() }));
}
/** Untuk panel "Akun salesman": per DT daftar DSR, status akun (aktif / mati / belum), dan pasangan toko bersama. Tanpa kode akses. */
function getSalesAkun() {
  const R = regMentah_(false), out = [];
  readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).forEach(x => {
    const akun = {};
    R.v.slice(1).forEach(r => {
      const peran = String(r[R.c('peran')] || '').trim().toLowerCase();
      if ((peran !== 'sales' && peran !== 'salesman') || String(r[R.c('dt_kode')]).trim() !== x.dt_kode || R.c('kode_dsr') < 0) return;
      const k = kodeNumU_(r[R.c('kode_dsr')]), on = String(r[R.c('aktif')]).toUpperCase() !== 'FALSE' && String(r[R.c('kode_akses')] || '').trim();
      if (k && (on || !akun[k])) akun[k] = on ? 'aktif' : 'mati';
    });
    const cfg = readConfigMap_(SpreadsheetApp.openById(x.sheet_id));
    out.push({ kode: x.dt_kode, nama: x.nama_dt, pasangan: String(cfg.dsr_berbagi_toko || ''), dsr: dsrDt_(x.sheet_id).map(d => Object.assign(d, { akun: akun[d.kode] || '' })) });
  });
  const n = out.reduce((s, d) => s + d.dsr.filter(x => x.akun === 'aktif').length, 0);
  return { level: n ? 'green' : 'amber', text: n ? n + ' akun salesman aktif' : 'Belum ada akun salesman', dts: out };
}
/** Buat (atau ganti) kode akses satu salesman. Baris lama salesman itu dimatikan. Balasan berisi kode, satu kali. */
function buatKodeSales(dtKode, kodeDsr, kodeSendiri) {
  const sendiri = kodeSendiriValid_(kodeSendiri), k = kodeNumU_(kodeDsr), dt = readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id && x.dt_kode === String(dtKode || '').trim())[0];
  if (!dt) throw new Error('DT tidak ditemukan di DAFTAR_DT.');
  const d = dsrDt_(dt.sheet_id).filter(x => x.kode === k)[0];
  if (!d) throw new Error('Kode salesman ' + kodeDsr + ' tidak ada di tab DSR DT ini.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const R = regMentah_(true), ada = {};
    R.v.slice(1).forEach(r => { ada[String(r[R.c('kode_akses')] || '').trim()] = true; });
    if (sendiri && ada[sendiri]) throw new Error('Kode itu sudah dipakai akun lain. Pilih kode lain.');
    let kode = sendiri || kodeAcak_(); while (!sendiri && ada[kode]) kode = kodeAcak_();
    R.v.slice(1).forEach((r, i) => {
      const peran = String(r[R.c('peran')] || '').trim().toLowerCase();
      if ((peran === 'sales' || peran === 'salesman') && String(r[R.c('dt_kode')]).trim() === dt.dt_kode && kodeNumU_(r[R.c('kode_dsr')]) === k) R.sh.getRange(i + 2, R.c('aktif') + 1).setValue(false);
    });
    const isi = { kode_akses: kode, peran: 'sales', dt_kode: dt.dt_kode, nama_dt: dt.nama_dt, sheet_id: dt.sheet_id, aktif: true, jabatan: 'Salesman', kode_dsr: k };
    const baris = R.h.map(h => h in isi ? isi[h] : '');
    const no = R.sh.getLastRow() + 1;
    R.sh.getRange(no, 1, 1, baris.length).setNumberFormat('@').setValues([baris.map(x => typeof x === 'boolean' ? x : String(x))]);
    R.sh.getRange(no, R.c('aktif') + 1).setNumberFormat('General').setValue(true);
    return { ok: true, kode: kode, nama: d.nama, dt: dt.nama_dt };
  } finally { lock.releaseLock(); }
}
/** Matikan semua kode salesman itu (kolom aktif = FALSE). */
function matikanKodeSales(dtKode, kodeDsr) {
  const k = kodeNumU_(kodeDsr), lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const R = regMentah_(false); let n = 0;
    if (R.c('kode_dsr') < 0) return { ok: true, n: 0 };
    R.v.slice(1).forEach((r, i) => {
      const peran = String(r[R.c('peran')] || '').trim().toLowerCase();
      if ((peran === 'sales' || peran === 'salesman') && String(r[R.c('dt_kode')]).trim() === String(dtKode) && kodeNumU_(r[R.c('kode_dsr')]) === k && String(r[R.c('aktif')]).toUpperCase() !== 'FALSE') { R.sh.getRange(i + 2, R.c('aktif') + 1).setValue(false); n++; }
    });
    return { ok: true, n: n };
  } finally { lock.releaseLock(); }
}
/** Pasangan salesman berbagi toko, mis. "21-22" atau "21-22, 31-32". Kosong = tidak ada pasangan. Ditulis ke CONFIG dsr_berbagi_toko Sheet DT. */
function pasanganValid_(teks, dsrKode) {
  const t = String(teks || '').trim();
  if (!t) return '';
  const p = t.split(/[,;]/).map(x => x.trim()).filter(Boolean).map(x => x.split(/\s*[-:/]\s*/).map(kodeNumU_));
  const salah = p.filter(x => x.length !== 2 || !x[0] || !x[1] || x[0] === x[1]);
  if (salah.length) throw new Error('Tulis pasangan seperti 21-22. Beberapa pasangan dipisah koma.');
  const tak = [].concat.apply([], p).filter(k => dsrKode.indexOf(k) < 0);
  if (tak.length) throw new Error('Kode salesman tidak ada di tab DSR: ' + tak.join(', ') + '.');
  return p.map(x => x.join('-')).join(', ');
}
function simpanPasangan(dtKode, teks) {
  const dt = readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id && x.dt_kode === String(dtKode || '').trim())[0];
  if (!dt) throw new Error('DT tidak ditemukan di DAFTAR_DT.');
  const v = pasanganValid_(teks, dsrDt_(dt.sheet_id).map(d => d.kode));
  const ss = SpreadsheetApp.openById(dt.sheet_id);
  if (!ss.getSheetByName('CONFIG')) throw new Error('Tab CONFIG tidak ada di Sheet DT.');
  setConfigValue_(ss, 'dsr_berbagi_toko', v);
  clearWebCache_(dt.dt_kode);
  return { ok: true, nilai: v, dt: dt.nama_dt };
}

// ====================== TREND PER OUTLET (halaman Kunjungan Toko) ======================
// Dari file Trend Sales yang sama dengan JUAL_SKU, ditulis ke tab TREND_OUTLET di Sheet tiap DT: outlet | bulan | sku
// (kode SKU dengan nilai bersih > 0, dipisah koma). Bulan di file mengganti bulan yang sama; disimpan 13 bulan terakhir
// (cukup untuk bulan yang sama tahun lalu).
const TREND_OUTLET_TAB = 'TREND_OUTLET', TREND_OUTLET_HEADER = ['outlet', 'bulan', 'sku'], TREND_OUTLET_BULAN = 13;
/** Pure. lama/baru = [[outlet, 'YYYY-MM', 'sku,sku']]. Bulan yang ada di baru mengganti bulan itu di lama; hasil urut bulan lalu outlet, maksimal 13 bulan terakhir. */
function trendOutletGabung_(lama, baru) {
  const ym = v => v instanceof Date ? v.getFullYear() + '-' + pad2_(v.getMonth() + 1) : String(v).trim().slice(0, 7);
  const ganti = {}; baru.forEach(r => { ganti[ym(r[1])] = true; });
  const all = lama.filter(r => !ganti[ym(r[1])]).map(r => [String(r[0]).trim(), ym(r[1]), String(r[2])]).concat(baru.map(r => [String(r[0]).trim(), ym(r[1]), String(r[2])]))
    .filter(r => r[0] && /^\d{4}-\d{2}$/.test(r[1]) && r[2]);
  const bulan = Object.keys(all.reduce((o, r) => { o[r[1]] = 1; return o; }, {})).sort();
  const simpan = {}; bulan.slice(-TREND_OUTLET_BULAN).forEach(b => { simpan[b] = true; });
  return all.filter(r => simpan[r[1]]).sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
}
/** rows = [[dt_kode, outlet, 'YYYY-MM', 'sku,sku']] dari halaman upload (file Trend Sales). Ditulis per DT terdaftar. */
function saveJualOutlet(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada baris trend per outlet.');
  const reg = readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const hasil = {};
    reg.forEach(x => {
      const mine = rows.filter(r => String(r[0]) === String(x.dt_kode)).map(r => [r[1], r[2], r[3]]);
      if (!mine.length) return;
      const ss = SpreadsheetApp.openById(x.sheet_id);
      const gab = trendOutletGabung_(readTextTab_(ss, TREND_OUTLET_TAB, TREND_OUTLET_HEADER), mine);
      writeTextTab_(ss, TREND_OUTLET_TAB, TREND_OUTLET_HEADER, gab);
      clearWebCache_(x.dt_kode);
      hasil[x.nama_dt || x.dt_kode] = mine.length;
    });
    return { ok: true, dts: hasil };
  } finally { lock.releaseLock(); }
}

const HARGA_RIWAYAT_TAB = 'HARGA_RIWAYAT';
const HARGA_RIWAYAT_HEADER = ['sku', 'barcode', 'brand', 'nama', 'kemasan', 'isi', 'mulai', 'h_ppn', 'h_tanpa', 's_ppn', 'sumber', 'tanggal_pl', 'dicatat'];
const HARGA_IDM_TAB = 'HARGA_IDM';
const HARGA_IDM_HEADER = ['sku', 'barcode', 'isi', 'mulai', 'harga', 'tanggal_pl'];

/**
 * Satu daftar harga untuk seluruh JJ. Riwayat per SKU per tanggal mulai; baseline = harga yang berlaku hari upload.
 * lama: baris HARGA_RIWAYAT (objek). baru: baris file {sku, barcode, brand, nama, kemasan, isi, mulai, h_new, h_new_t, s_new, h_old, h_old_t, s_old, o_mulai}.
 * Aturan:
 *  - Baris file dengan mulai <= hari = harga berlaku hari ini; baris riwayat SKU itu yang mulainya sesudah tanggal itu dibuang (koreksi).
 *  - Baris file dengan mulai > hari = perubahan ke depan. Baseline hari ini diambil dari riwayat JJ; bila belum ada, dari HARGA LAMA file.
 *  - Perubahan ke depan dari upload lama yang tidak ada lagi di file dibuang (file terbaru yang menentukan masa depan).
 *  - SKU yang tidak ada di file tetap disimpan (PO lama masih bisa memakainya).
 * Hasil: riwayat (semua baris), pl (HARGA_PL: h_old = berlaku hari ini, h_new + mulai = perubahan terdekat, atau sama bila tidak ada),
 * idm (HARGA_IDM: semua baris riwayat, harga tanpa PPN, dipilih PO IDM menurut tanggal PO).
 */
function hargaGabung_(lama, baru, hari, tanggalPl, dicatat) {
  const num = v => (v === '' || v == null || !isFinite(+v)) ? '' : +v;
  const tgl = v => String(v == null ? '' : v).slice(0, 10);
  const per = Object.create(null);
  (lama || []).forEach(r => { const k = String(r.sku); if (k) (per[k] = per[k] || []).push(Object.assign({}, r, { mulai: tgl(r.mulai) })); });
  const info = { basisLama: 0, maju: Object.create(null) };
  (baru || []).forEach(n => {
    const k = String(n.sku); if (!k) return;
    const m = tgl(n.mulai), baris = (per[k] || []).filter(r => r.mulai <= hari);
    const row = { sku: k, barcode: n.barcode, brand: n.brand, nama: n.nama, kemasan: n.kemasan, isi: n.isi, mulai: m, h_ppn: num(n.h_new), h_tanpa: num(n.h_new_t), s_ppn: num(n.s_new), sumber: 'file', tanggal_pl: tanggalPl || '', dicatat: dicatat };
    if (m <= hari) {
      per[k] = baris.filter(r => r.mulai < m).concat([row]);
    } else {
      if (!baris.length && num(n.h_old) !== '') {
        const om = tgl(n.o_mulai); info.basisLama++;
        baris.push({ sku: k, barcode: n.barcode, brand: n.brand, nama: n.nama, kemasan: n.kemasan, isi: n.isi, mulai: om && om <= hari ? om : '', h_ppn: num(n.h_old), h_tanpa: num(n.h_old_t), s_ppn: num(n.s_old), sumber: 'HARGA LAMA', tanggal_pl: tanggalPl || '', dicatat: dicatat });
      }
      per[k] = baris.concat([row]);
    }
  });
  const riwayat = [], pl = [], idm = [];
  Object.keys(per).sort().forEach(k => {
    const l = per[k].sort((a, b) => a.mulai < b.mulai ? -1 : a.mulai > b.mulai ? 1 : 0);
    l.forEach(r => { riwayat.push(r); if (r.h_tanpa !== '' && r.barcode) idm.push([k, r.barcode, r.isi, r.mulai || '2000-01-01', r.h_tanpa, r.tanggal_pl]); });
    const kini = l.filter(r => r.mulai <= hari).pop() || null, depan = l.find(r => r.mulai > hari) || null, nx = depan || kini, ref = l[l.length - 1];
    pl.push([k, ref.barcode, ref.brand, ref.nama, ref.kemasan, ref.isi, nx.mulai, nx.h_ppn, kini ? kini.h_ppn : '', nx.s_ppn, kini ? kini.s_ppn : '', tanggalPl || '']);
    if (kini && depan && depan.h_ppn !== '' && kini.h_ppn !== '') {
      const d = info.maju[depan.mulai] = info.maju[depan.mulai] || { mulai: depan.mulai, naik: 0, turun: 0 };
      if (depan.h_ppn - kini.h_ppn > 0.5) d.naik++; else if (kini.h_ppn - depan.h_ppn > 0.5) d.turun++;
    } else if (!kini && depan) { const d = info.maju[depan.mulai] = info.maju[depan.mulai] || { mulai: depan.mulai, naik: 0, turun: 0 }; d.baru = (d.baru || 0) + 1; }
  });
  return { riwayat: riwayat, pl: pl, idm: idm, basisLama: info.basisLama, maju: Object.keys(info.maju).sort().map(t => info.maju[t]) };
}

/** rows: baris file (lihat hargaGabung_). Menggabung ke HARGA_RIWAYAT, lalu menulis ulang HARGA_PL dan HARGA_IDM dari riwayat. */
function saveHargaPL(rows, tanggalPl) {
  if (!Array.isArray(rows) || rows.length < 100) throw new Error('Daftar harga terlalu sedikit (' + (rows ? rows.length : 0) + ' baris). Upload dibatalkan.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), hari = todayIso_();
    const lama = readTextTab_(ss, HARGA_RIWAYAT_TAB, HARGA_RIWAYAT_HEADER).map(r => { const o = {}; HARGA_RIWAYAT_HEADER.forEach((k, i) => { o[k] = r[i] instanceof Date ? Utilities.formatDate(r[i], Session.getScriptTimeZone(), 'yyyy-MM-dd') : r[i]; }); return o; });
    const g = hargaGabung_(lama, rows, hari, tanggalPl, hari);
    writeTextTab_(ss, HARGA_RIWAYAT_TAB, HARGA_RIWAYAT_HEADER, g.riwayat.map(r => HARGA_RIWAYAT_HEADER.map(k => r[k])));
    writeTextTab_(ss, HARGA_TAB, HARGA_HEADER, g.pl);
    writeTextTab_(ss, HARGA_IDM_TAB, HARGA_IDM_HEADER, g.idm);
    return { ok: true, rows: g.pl.length, hari: hari, maju: g.maju, basisLama: g.basisLama, naik: g.maju.reduce((t, d) => t + d.naik, 0) };
  } finally { lock.releaseLock(); }
}

/** rows: [[sku, karton, lusin, pcs, isi, rpp]] untuk satu DT. rpp = rata-rata jual per minggu (karton), 13 minggu. */
function saveStokGudang(dtKode, tanggal, rows) {
  const dt = resolveDt_(dtKode);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tanggal))) throw new Error('Tanggal laporan stok tidak terbaca.');
  if (!Array.isArray(rows) || rows.length < 10) throw new Error('Laporan stok terlalu sedikit (' + (rows ? rows.length : 0) + ' baris). Upload dibatalkan.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const keep = readTextTab_(ss, STOK_TAB, STOK_HEADER).filter(r => String(r[0]) !== dt.dt_kode);
    const mine = rows.map(r => [dt.dt_kode, tanggal, r[0], r[1], r[2], r[3], r[4], r[5] || 0]);
    writeTextTab_(ss, STOK_TAB, STOK_HEADER, keep.concat(mine));
    return { ok: true, dt: dt.nama_dt, rows: mine.length };
  } finally { lock.releaseLock(); }
}

// ---- Kehadiran salesman (laporan Sales Person Visit Summary) ----
// Per DT x salesman x tanggal: jam kunjungan pertama, geo code compliance kunjungan itu, dan jumlah kunjungan.
// Hijau = kunjungan pertama sebelum 09.00 dan geo code compliance 1. Aturan itu diterapkan di halaman kehadiran.html.
const HADIR_TAB = 'KEHADIRAN';
const HADIR_HEADER = ['dt_kode', 'sales_id', 'tanggal', 'jam', 'geo', 'kunjungan'];
const SALES_TAB = 'SALES_MASTER';
const SALES_HEADER = ['dt_kode', 'sales_id', 'nama'];

/** rows: [[dt_kode, sales_id, 'yyyy-MM-dd', 'HH:mm', geo(0/1), jumlah_kunjungan]]. Mengganti semua baris DT+tanggal yang ada di file. */
function saveKehadiran(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada baris kunjungan yang terbaca. Upload dibatalkan.');
  const nama = {};
  readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).forEach(x => { nama[x.dt_kode] = x.nama_dt; });
  const ok = rows.filter(r => nama[String(r[0])] && String(r[1]) && /^\d{4}-\d{2}-\d{2}$/.test(String(r[2])) && /^\d{2}:\d{2}$/.test(String(r[3])));
  if (!ok.length) throw new Error('Tidak ada baris untuk DT yang terdaftar di DAFTAR_DT.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const pair = {}; ok.forEach(r => { pair[String(r[0]) + '|' + String(r[2])] = 1; });
    const keep = readTextTab_(ss, HADIR_TAB, HADIR_HEADER).filter(r => !pair[String(r[0]) + '|' + String(r[2])]);
    writeTextTab_(ss, HADIR_TAB, HADIR_HEADER, keep.concat(ok.map(r => [String(r[0]), String(r[1]), String(r[2]), String(r[3]), +r[4] ? 1 : 0, +r[5] || 1])));
    const master = readTextTab_(ss, SALES_TAB, SALES_HEADER), have = {};
    master.forEach(r => { have[String(r[0]) + '|' + String(r[1])] = 1; });
    const baru = [];
    ok.forEach(r => { const k = String(r[0]) + '|' + String(r[1]); if (!have[k]) { have[k] = 1; baru.push([String(r[0]), String(r[1]), '']); } });
    if (baru.length) writeTextTab_(ss, SALES_TAB, SALES_HEADER, master.concat(baru));
    const per = {}, tg = ok.map(r => String(r[2])).sort();
    ok.forEach(r => { per[r[0]] = (per[r[0]] || 0) + 1; });
    return { ok: true, rows: ok.length, dropped: rows.length - ok.length, dts: Object.keys(per).map(k => nama[k] + ' ' + per[k]), dari: tg[0], sampai: tg[tg.length - 1], baru: baru.length };
  } finally { lock.releaseLock(); }
}

/** Nama salesman untuk satu DT. rows: [[sales_id, nama]]. Menimpa nama id yang sama; id lain tidak berubah. */
function saveSalesNama(dtKode, rows) {
  const dt = resolveDt_(dtKode);
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tidak ada nama yang terbaca.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const master = readTextTab_(ss, SALES_TAB, SALES_HEADER), idx = {};
    master.forEach((r, i) => { idx[String(r[0]) + '|' + String(r[1])] = i; });
    let n = 0;
    rows.forEach(r => {
      const id = String(r[0] || '').trim(), nm = String(r[1] || '').trim().slice(0, 60);
      if (!id || !nm) return;
      const k = dt.dt_kode + '|' + id;
      if (idx[k] === undefined) { idx[k] = master.length; master.push([dt.dt_kode, id, nm]); } else master[idx[k]][2] = nm;
      n++;
    });
    writeTextTab_(ss, SALES_TAB, SALES_HEADER, master);
    return { ok: true, dt: dt.nama_dt, rows: n };
  } finally { lock.releaseLock(); }
}

/**
 * Daftar SKU per channel (flag SAT / IDM) untuk analisa stok. Mengganti semua baris flag itu saja, flag lain tidak disentuh.
 * rows: [{barcode, plu, ket}]. ket = catatan singkat (mis. "Pareto"), dipakai sebagai badge di halaman Cek Stok.
 */
function saveSkuFlag(flag, rows) {
  if (flag !== 'SAT' && flag !== 'IDM' && flag !== 'HM') throw new Error('Flag harus SAT, IDM, atau HM (Hypermart).');
  if (!Array.isArray(rows) || rows.length < 10) throw new Error('Daftar SKU ' + flag + ' terlalu sedikit (' + (rows ? rows.length : 0) + ' baris). Upload dibatalkan.');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const keep = readTextTab_(ss, FLAG_TAB, FLAG_HEADER).filter(r => String(r[1]) !== flag);
    const seen = {}, mine = [];
    rows.forEach(r => {
      const bc = String(r.barcode || '').replace(/\D/g, '').replace(/^0+/, '');
      if (!bc || seen[bc]) return;
      seen[bc] = true; mine.push([bc, flag, String(r.plu || ''), String(r.ket || '')]);
    });
    writeTextTab_(ss, FLAG_TAB, FLAG_HEADER, keep.concat(mine));
    return { ok: true, flag: flag, rows: mine.length };
  } finally { lock.releaseLock(); }
}

/**
 * Riwayat penjualan bulanan (GSV, ribuan rupiah) per DT x SKU x bucket (SAT, IDM, GT, LMT, LAIN), dari compile Trend Sales.
 * rows: [[dt_kode, sku, bkt, mulai 'YYYY-MM', 'v1,v2,...' satu angka per bulan berurutan]].
 * Digabung ke data lama: bulan yang ada di file menggantikan bulan yang sama untuk DT yang ada di file; bulan lain tidak diubah.
 */
function jualIdx_(ym) {
  const t = Object.prototype.toString.call(ym) === '[object Date]' ? Utilities.formatDate(ym, Session.getScriptTimeZone(), 'yyyy-MM') : String(ym), p = t.split('-');
  return /^\d{4}$/.test(p[0]) && +p[1] >= 1 && +p[1] <= 12 ? +p[0] * 12 + (+p[1]) - 1 : NaN;
}
function jualYm_(i) { return Math.floor(i / 12) + '-' + pad2_(i % 12 + 1); }
/** {kode_dt: {'YYYY-MM': total ribuan}} dari baris JUAL_SKU. */
function jualRingkas_(rows) {
  const o = {};
  rows.forEach(r => {
    const i0 = jualIdx_(r[3]); if (isNaN(i0)) return;
    const d = o[String(r[0])] = o[String(r[0])] || {};
    String(r[4]).split(',').forEach((v, q) => { const ym = jualYm_(i0 + q); d[ym] = (d[ym] || 0) + (+v || 0); });
  });
  return o;
}
/** Gabung baris baru ke baris lama. Hasil: baris dengan rentang bulan seragam. */
function jualGabung_(lama, baru) {
  // Rentang bulan yang diganti dihitung per DT: bulan pertama sampai terakhir yang punya angka di file.
  const rg = {};
  baru.forEach(r => {
    const i0 = jualIdx_(r[3]); if (isNaN(i0)) return;
    String(r[4]).split(',').forEach((v, q) => { if (+v) { const g = rg[String(r[0])] = rg[String(r[0])] || { lo: Infinity, hi: -Infinity }; g.lo = Math.min(g.lo, i0 + q); g.hi = Math.max(g.hi, i0 + q); } });
  });
  const m = {};
  const tarik = (r, timpa) => {
    const i0 = jualIdx_(r[3]); if (isNaN(i0)) return;
    const k = [r[0], r[1], r[2]].map(String).join('|'), o = m[k] = m[k] || {}, g = rg[String(r[0])];
    String(r[4]).split(',').forEach((v, q) => { const i = i0 + q; if (timpa ? (g && i >= g.lo && i <= g.hi) : !(g && i >= g.lo && i <= g.hi)) o[i] = +v || 0; });
  };
  lama.forEach(r => tarik(r, false));
  baru.forEach(r => tarik(r, true));
  let a = Infinity, z = -Infinity;
  Object.keys(m).forEach(k => Object.keys(m[k]).forEach(i => { if (m[k][i]) { a = Math.min(a, +i); z = Math.max(z, +i); } }));
  if (a === Infinity) return [];
  const mulai = jualYm_(a), out = [];
  Object.keys(m).forEach(k => {
    const v = []; let ada = false;
    for (let i = a; i <= z; i++) { const x = m[k][i] || 0; if (x) ada = true; v.push(x); }
    if (ada) { const p = k.split('|'); out.push([p[0], p[1], p[2], mulai, v.join(',')]); }
  });
  return out;
}
/** Ringkasan data jual yang sudah tersimpan per DT terdaftar, untuk pemeriksaan sebelum upload. */
function getJualRingkas() {
  const reg = {}; readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).forEach(x => { reg[String(x.dt_kode)] = x.nama_dt; });
  const r = jualRingkas_(readTextTab_(SpreadsheetApp.getActiveSpreadsheet(), JUAL_TAB, JUAL_HEADER)), dts = {};
  Object.keys(reg).forEach(k => { dts[k] = { nama: reg[k], bln: r[k] || {} }; });
  return { dts: dts };
}
function saveJualSku(rows) {
  if (!Array.isArray(rows) || rows.length < 50) throw new Error('Data penjualan terlalu sedikit (' + (rows ? rows.length : 0) + ' baris). Upload dibatalkan.');
  const reg = {}; readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).forEach(x => { reg[String(x.dt_kode)] = x.nama_dt; });
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const out = rows.filter(r => reg[String(r[0])]);
    if (!out.length) throw new Error('Tidak ada DT di file yang terdaftar di Monitoring Daily.');
    const dts = {}; out.forEach(r => { dts[reg[String(r[0])]] = (dts[reg[String(r[0])]] || 0) + 1; });
    const lama = readTextTab_(ss, JUAL_TAB, JUAL_HEADER), before = jualRingkas_(lama);
    const bulanFile = {}; out.forEach(r => { const i0 = jualIdx_(r[3]); String(r[4]).split(',').forEach((v, q) => { if (+v) bulanFile[String(r[0]) + '|' + jualYm_(i0 + q)] = 1; }); });
    const ganti = {}, baru = {};
    Object.keys(bulanFile).forEach(k => { const p = k.split('|'); ((before[p[0]] && before[p[0]][p[1]]) ? ganti : baru)[p[1]] = 1; });
    const gab = jualGabung_(lama, out);
    if (!gab.length || (lama.length && gab.length < lama.length * 0.5)) throw new Error('Hasil gabungan hanya ' + gab.length + ' baris dari ' + lama.length + ' baris lama. Upload dibatalkan, data tidak diubah.');
    writeTextTab_(ss, JUAL_TAB, JUAL_HEADER, gab);
    return { ok: true, rows: out.length, total: gab.length, dropped: rows.length - out.length, dts: dts, ganti: Object.keys(ganti).sort(), baru: Object.keys(baru).sort(),
      dari: gab.length ? gab[0][3] : '', sampai: gab.length ? jualYm_(jualIdx_(gab[0][3]) + String(gab[0][4]).split(',').length - 1) : '' };
  } finally { lock.releaseLock(); }
}

/**
 * Pure. Bulan terakhir di GS_KAT_BULAN per DT (Dashboard Performa). pairs = [[periode ('YYYY-MM' atau tanggal), dist_kode]], dts = [{kode, nama}],
 * tutup = bulan tutup terakhir ('YYYY-MM'). Kuning bila ada DT yang belum memuat bulan tutup itu, merah bila tab kosong.
 */
function katStatus_(pairs, dts, tutup) {
  const ym = v => v instanceof Date ? v.getFullYear() + '-' + pad2_(v.getMonth() + 1) : String(v).trim().slice(0, 7), maks = {};
  (pairs || []).forEach(p => { const m = ym(p[0]), d = String(p[1]).trim(); if (/^\d{4}-\d{2}$/.test(m) && (!maks[d] || m > maks[d])) maks[d] = m; });
  if (!Object.keys(maks).length) return { level: 'red', text: 'Dashboard Performa: belum ada data. Upload Product Hierarchy lalu Trend penjualan.' };
  const baris = dts.map(d => maks[d.kode] ? d.nama + ' sampai ' + fmtPeriodeID_(maks[d.kode]) : d.nama + ' belum ada'), kurang = dts.some(d => !maks[d.kode] || maks[d.kode] < tutup);
  return kurang ? { level: 'amber', text: 'Dashboard Performa: ' + baris.join(', ') + '. Bulan tutup ' + fmtPeriodeID_(tutup) + ' belum masuk, upload ulang Trend penjualan.' }
    : { level: 'green', text: 'Dashboard Performa: ' + baris.join(', ') + '.' };
}
/** Periode dan DT dari GS_KAT_BULAN (hanya dua kolom pertama yang dibutuhkan, tanpa memuat seluruh tab). */
function readKatPairs_(ss) {
  const sh = ss.getSheetByName(KAT_BULAN_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim()), cP = h.indexOf('periode') + 1, cD = h.indexOf('dist_kode') + 1;
  if (!cP || !cD) return [];
  const n = sh.getLastRow() - 1, P = sh.getRange(2, cP, n, 1).getValues(), D = sh.getRange(2, cD, n, 1).getValues();
  return P.map((r, i) => [r[0], D[i][0]]);
}
/** Status dua kotak di halaman upload. */
function getStokStatus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const h = readTextTab_(ss, HARGA_TAB, HARGA_HEADER);
  const today = todayIso_(), expected = expectedDate_(today, {});
  const harga = h.length
    ? { level: 'green', text: h.length + ' SKU · daftar harga ' + (h[0][11] || '-') + (() => { const tg = v => v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(v).slice(0, 10); const d = h.filter(r => tg(r[6]) > today && String(r[7]) !== String(r[8])).map(r => tg(r[6])).sort(); return d.length ? ' · perubahan berikutnya ' + d[0] + ' (' + d.filter(x => x === d[0]).length + ' SKU)' : ' · tidak ada perubahan ke depan'; })() }
    : { level: 'red', text: 'Belum pernah diupload' };
  const byDt = {};
  readTextTab_(ss, STOK_TAB, STOK_HEADER).forEach(r => {
    const d = r[1] instanceof Date ? Utilities.formatDate(r[1], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[1]);
    const o = byDt[r[0]] = byDt[r[0]] || { tanggal: d, n: 0 }; o.n++;
  });
  const stok = readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).map(x => {
    const o = byDt[x.dt_kode];
    if (!o) return { kode: x.dt_kode, nama: x.nama_dt, level: 'red', text: 'Belum pernah diupload' };
    return { kode: x.dt_kode, nama: x.nama_dt, level: o.tanggal < expected ? 'amber' : 'green', text: o.n + ' SKU · stok per ' + fmtDateID_(o.tanggal) };
  });
  const fl = { SAT: 0, IDM: 0, HM: 0 };
  readTextTab_(ss, FLAG_TAB, FLAG_HEADER).forEach(r => { if (fl[r[1]] !== undefined) fl[r[1]]++; });
  const flag = { level: fl.SAT && fl.IDM ? 'green' : 'red', text: 'SAT ' + fl.SAT + ' SKU · IDM ' + fl.IDM + ' SKU · Hypermart ' + fl.HM + ' SKU' };
  const jl = readTextTab_(ss, JUAL_TAB, JUAL_HEADER);
  let jualAkhir = '';
  jl.forEach(r => { const n = String(r[4]).split(',').length, m = String(r[3]).split('-'), e = utcToIso_(Date.UTC(+m[0], +m[1] - 1 + n - 1, 1)).slice(0, 7); if (e > jualAkhir) jualAkhir = e; });
  // Kuning bila belum memuat bulan tertutup terakhir (bulan sebelum bulan ini)
  const tutup = utcToIso_(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).slice(0, 7);
  const jual = !jl.length ? { level: 'red', text: 'Belum pernah diupload' } : jualAkhir < tutup
    ? { level: 'amber', text: 'Data sampai ' + fmtPeriodeID_(jualAkhir) + ', closing ' + fmtPeriodeID_(tutup) + ' belum masuk' } : { level: 'green', text: 'Data sampai ' + fmtPeriodeID_(jualAkhir) };
  if (jl.length) {   // kartu Trend penjualan juga memberi tahu bulan terakhir di Dashboard Performa, supaya beda dengan data trend langsung terlihat
    let kat; try { kat = katStatus_(readKatPairs_(ss), readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).map(x => ({ kode: String(x.dt_kode), nama: x.nama_dt })), tutup); } catch (e) { kat = null; }
    if (kat) { jual.text += '\n' + kat.text; if (kat.level === 'amber' || kat.level === 'red') jual.level = jual.level === 'red' ? 'red' : 'amber'; }
  }
  const hl = readTextTab_(ss, HADIR_TAB, HADIR_HEADER), hd = {};
  hl.forEach(r => { const k = String(r[0]); if (!hd[k] || String(r[2]) > hd[k]) hd[k] = String(r[2]); });
  const hadirDt = readRegistry_().filter(x => x.peran === 'dt' && x.sheet_id).map(x => ({ kode: x.dt_kode, nama: x.nama_dt, tgl: hd[x.dt_kode] || '' }));
  const hadirLv = !hl.length ? 'red' : hadirDt.some(d => !d.tgl) ? 'red' : hadirDt.some(d => d.tgl < expected) ? 'amber' : 'green';
  const hadir = { level: hadirLv, text: hl.length ? hadirDt.map(d => d.nama + ': ' + (d.tgl ? 'data s.d. ' + fmtDateID_(d.tgl) : 'belum ada')).join('\n') : 'Belum pernah diupload',
    dts: hadirDt.map(d => ({ kode: d.kode, nama: d.nama })) };
  return { harga: harga, stok: stok, flag: flag, jual: jual, hadir: hadir };
}
