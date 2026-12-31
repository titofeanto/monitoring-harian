/**
 * Monitoring Harian — API baca-saja data mentah, banyak DT.
 *
 * Skrip ini terpasang di Sheet PUSAT (hanya pemilik). Tab DAFTAR_DT berisi
 * satu baris per kode akses:
 *   kode_akses | peran (dt / spv / pusat) | dt_kode | nama_dt | sheet_id | aktif | jabatan (opsional)
 *   jabatan hanya label yang tampil di halaman; hak akses tetap ditentukan peran.
 *   peran sales = satu salesman (kolom kode_dsr wajib, dt_kode dan sheet_id disalin dari baris DT): hanya
 *   halaman Monitoring Harian, dan server hanya mengirim baris miliknya (lihat respondSales_). Semua endpoint lain
 *   (view=gs/stok/rank/..., POST, foto-server) menolak kode ini karena findMe_ tidak mengenalinya.
 *   peran spv = Supervisor DT: melihat data yang sama dengan DT-nya, tetapi barisnya bukan DT tersendiri
 *   (jangan pakai peran dt untuk baris supervisor). dt_kode, nama_dt, sheet_id disalin dari baris DT.
 * Tiap DT punya Sheet data mentah sendiri (sheet_id), diisi admin DT itu.
 * Sheet DT harus dibagikan ke akun pemilik skrip ini.
 *
 * Deploy sebagai Web App: Execute as Me, Who has access Anyone.
 *
 * Endpoint baca (GET):
 *   GET ?code=<kode DT>                  -> data mentah Sheet DT itu
 *   GET ?code=<kode pusat>               -> daftar DT
 *   GET ?code=<kode pusat>&dt=<dt_kode>  -> data mentah satu DT
 *   tambah &cek=1                        -> jumlah baris per tab saja
 *   tambah &view=gs                      -> KPI Great Sales (tab GS_* di Sheet pusat,
 *                                           diisi tool upload); kode DT hanya melihat toko DT-nya
 *   tambah &view=stok                    -> Cek Stok & harga naik (tab STOK_GUDANG per DT + HARGA_PL
 *                                           di Sheet pusat, diisi tool upload); kode DT hanya melihat stok DT-nya
 *
 * Endpoint tulis (POST, body JSON):
 *   {action:'simpanHasil', code, dt?, periode:'YYYY-MM', rows:[...]}
 *   Menulis HANYA ke tab HASIL_PERHITUNGAN (audit trail hasil hitung web
 *   app, dipakai juga sebagai riwayat aktual bulanan untuk rekap kuartal
 *   SS). Baris lama dengan periode yang sama ditimpa (upsert), tab lain
 *   tidak pernah disentuh dari endpoint ini.
 *
 *   {action:'simpanStok', token, dt, tanggal:'YYYY-MM-DD', rows:[[sku,karton,lusin,pcs,isi],...]}
 *   Dikirim otomatis oleh SBA Logbook App tiap stock distributor diunggah. Menggantikan HANYA baris DT itu
 *   di tab STOK_GUDANG. Tanpa token (repo SBA publik): dijaga validasi. DT yang tidak ada di DAFTAR_DT, laporan
 *   yang lebih lama dari yang tersimpan, dan laporan dengan jumlah SKU < 50% dari sebelumnya diabaikan
 *   (balasan skipped). Isi tab sebelum ditimpa disalin ke tab tersembunyi "(Backup) STOK_GUDANG".
 *   tambah &view=poidm                  -> halaman PO IDM (PO, kirim, stok, harga, PLU_MAP, Barkos satu DT berhak). DT berhak =
 *                                           Script Property PO_IDM_DTS (dt_kode dipisah koma; kosong = tidak ada). Kode DT hanya
 *                                           DT-nya; kode pusat memilih lewat &dt=.
 *
 *   {action:'simpanItemAktif', code, rows:[{plu,deskripsi,status,frac,supplier,barcode}]}   hanya pusat; ganti total IDM_ITEM_AKTIF
 *     (daftar SKU aktif IDM satu cabang). view=poidm mengirim itemAktif, jualMgg (pcs/minggu per SKU DT, Januari s.d. bulan tertutup
 *     terakhir), jualPeriode dan barkosHist. Tambah &hal=stok: hierList/hierSku (product hierarchy) dan idmOmzet (GSV toko IDM per brand).
 *   {action:'simpanPoIdm', code, dt?, kodeZip, po:[PoRecord]}      PO baru saja; no_po yang sudah ada dilewati
 *   {action:'konfirmasiKirimPo', code, dt?, no_po, mode:'lengkap'|'sebagian'|'kosong'|'batal', lines?:[{plu,qty}]}   batal hanya pusat;
 *     kosong = PO Mati dikonfirmasi tidak terpenuhi (stok kosong), hanya untuk PO yang sudah lewat tgl_expired
 *   {action:'simpanPluMap', code, rows:[[plu,barcode,material,deskripsi]]}      pusat saja, ganti total; baris dari web (petakanPlu)
 *     yang PLU-nya tidak ada di file tetap disimpan
 *   {action:'petakanPlu', code, dt?, plu, jenis:'uli'|'non_uli'|'batal', barcode?, sku?, nama?}   DT berhak atau pusat;
 *     uli = tambah/perbarui mapping PLU ke barcode; non_uli = tandai bukan barang Unilever (dikeluarkan dari hitungan);
 *     batal = hapus tanda non_uli; hapus = buang satu mapping manual (PLU + barcode). uli dengan lama = ubah mapping manual berbarcode itu
 *   {action:'petakanPlu', code, dt?, jenis:'non_uli', items:[{plu, nama?}]}   tandai banyak PLU sekaligus (maks 500);
 *     PLU yang sudah dipetakan ke barang Unilever dilewati (balasan dilewati)
 *   {action:'tandaiJenisPo', code, dt?, items:[no_po], jenis:'reguler'|'cmo'|'lain'|'batal'}   DT berhak atau pusat (maks 200 PO);
 *     tanda manual jenis PO untuk PO yang umurnya bukan 6-7 hari (reguler) atau 1-2 hari (CMO); batal = kembali ke jenis dari umur
 *   {action:'simpanHargaIdm', code, tanggal, rows:[[sku,barcode,isi,mulai,harga]]}   pusat saja, ganti total
 *   {action:'simpanBarkos', code, dt?, minggu, sumber?:'idm'|'cf', rows:[{cab,plu,desc,barcode,stock_oh,stock_it,remarks_cf,lama}]}   minggu dan versi sama ditimpa
 *   Skrip hanya menyimpan dan membaca; halaman yang menghitung. Kolom "oleh" berisi peran:dt_kode saja, tidak pernah kode akses.
 *
 * Skrip sendiri tidak menghitung pencapaian/insentif: halaman web yang
 * menghitung, skrip ini hanya membaca data mentah dan menyimpan hasilnya
 * balik ke Sheet supaya bisa dicek manual.
 */

const REG_TAB = 'DAFTAR_DT';
const HASIL_TAB = 'HASIL_PERHITUNGAN';
const HASIL_HEADER = [
  'periode', 'kode_dsr', 'nama_dsr',
  'ss_bw_target', 'ss_bw_aktual', 'ss_pc_target', 'ss_pc_aktual', 'ss_hc_target', 'ss_hc_aktual', 'ss_fo_target', 'ss_fo_aktual',
  'ss_target', 'ss_aktual', 'ach_ss',
  'asrt_target', 'asrt_aktual', 'ach_asrt',
  'eco_pjp', 'eco_tx', 'ach_eco',
  'skor', 'band', 'insentif_jasper', 'insentif_add', 'insentif_sku', 'insentif_total',
  'disimpan_pada',
];
const HASIL_MAX_ROWS = 500; // batas wajar jumlah DSR per DT dalam satu simpan

// Tab tabel biasa: header di baris 1. Dikirim sebagai array 2D (baris 1 = header).
const TABLE_TABS = ['TARGET', 'DMS_EXTRACT', 'NORMS_SKU', 'SKU_FOKUS', 'DSR', 'OUTLET_MASTER', 'KPI', 'MASTER_PRODUK', 'HARI_LIBUR'];
// Tab tabel yang boleh belum ada di Sheet DT (fitur Kunjungan Toko, Des 2026): tidak ada = kosong, bukan galat.
// SKU_KPI: jenis | channel | LEVEL-9 | nama | berlaku_sd. TREND_OUTLET: outlet | bulan | sku (kode SKU dipisah koma), diisi tool upload.
// SS_BULANAN: periode | kode_dsr | ss_bw | ss_pc | ss_hc | ss_fo | ss_total, ditulis tool upload saat extract DMS pindah bulan (arsip).
// SKU_NPD (Jasper): bulan | jenis | channel | subtype | LEVEL-9 | nama | moq | insentif | sku_kode, satu baris per SKU x tipe toko, diisi tool upload dari file DT SKU Distribution.
const OPTIONAL_TABS = ['SKU_KPI', 'TREND_OUTLET', 'SS_BULANAN', 'SKU_NPD'];
// Tab yang ditempel apa adanya dari report; halaman mencari baris header sendiri.
const RAW_TABS = ['NGDMS_ASRT'];

// Extract DMS bisa punya puluhan kolom. Hanya kolom ini yang dikirim supaya respons tetap kecil.
const DMS_COLUMNS = ['Salesman', 'DSR Code (Hygiene)', 'Sub_division', 'Category', 'GSV', 'Outlet', 'Kode Outlet Bersih',
  'Outlet Name', 'OutletName', 'SubChannel', 'Sub Channel', 'SKUCode', 'SKU Code', 'TotalQuantity(PCS)',
  'TotalQuantity (PCS)', 'INVDate', 'InvDate', 'Tanggal'];

// Cache mengurangi beban baca Sheet saat beberapa orang buka bersamaan.
const CACHE_TTL_SEC = 300;
const CACHE_KEY = 'raw_v5';
const CHUNK = 90000; // batas satu item CacheService 100 KB

function doGet(e) {
  try {
    // &admin=clearCache&dt=<dt_kode> (atau tanpa dt untuk semua DT): paksa baca ulang Sheet
    // sebelum cache 5 menit habis sendiri. Hanya jalan dengan kode akses peran pusat.
    if (e.parameter && e.parameter.admin === 'clearCache') {
      const regC = readRegistry_();
      const meC = regC.find(x => x.kode_akses === String(e.parameter.code || '').trim());
      if (!meC || meC.peran !== 'pusat') { noteBadCode_(); return jsonOut({ error: 'invalid_code' }); }
      const targets = regC.filter(x => x.peran === 'dt' && x.sheet_id && (!e.parameter.dt || x.dt_kode === e.parameter.dt));
      targets.forEach(x => cacheClearKey_(CACHE_KEY + '_' + x.sheet_id));
      return jsonOut({ ok: true, cleared: targets.map(x => x.dt_kode) });
    }
    // &admin=snapshot&dt=<dt_kode>: simpan rekap bulanan dari DMS Extract DT itu (dipanggil tool upload setelah upload DMS).
    if (e.parameter && e.parameter.admin === 'snapshot') {
      const regS = readRegistry_();
      const meS = regS.find(x => x.kode_akses === String(e.parameter.code || '').trim());
      if (!meS || meS.peran !== 'pusat') { noteBadCode_(); return jsonOut({ error: 'invalid_code' }); }
      const lockS = LockService.getScriptLock();
      lockS.waitLock(30000);
      try {
        const ssS = SpreadsheetApp.getActiveSpreadsheet();
        const tokoS = readObjs_(ssS, 'GS_TOKO'), skuS = readObjs_(ssS, 'GS_BANDED_SKU').map(b => ({ channel: str_(b.channel), sku_kode: str_(b.sku_kode), sku_nama: str_(b.sku_nama) }));
        const cfgS = readGsCfg_(ssS);
        const outS = regS.filter(x => x.peran === 'dt' && x.sheet_id && (!e.parameter.dt || x.dt_kode === e.parameter.dt)).map(x => snapshotDt_(ssS, x, tokoS, skuS, cfgS));
        return jsonOut({ ok: true, saved: outS });
      } finally { lockS.releaseLock(); }
    }
    if (((e.parameter || {}).view) === 'status') return jsonOut(readStatus_()); // publik: dibaca semua aplikasi untuk spanduk maintenance
    const p = e.parameter || {};
    const code = String(p.code || '').trim();
    if (!code) return jsonOut({ error: 'missing_code' });

    const reg = readRegistry_();
    const sales = findSales_(reg, code);
    if (sales && p.view === 'hadir') return jsonMe_(sales, respondHadir_(sales, reg, ''));   // Kehadiran: hanya hasil salesman itu sendiri
    if (sales) return p.view ? jsonOut({ error: 'forbidden', message: 'Akun salesman hanya membuka Monitoring Harian dan Kehadiran.' }) : jsonMe_(sales, respondSales_(sales, String(p.periode || '').trim()));
    const me = findMe_(reg, code);
    if (!me) { noteBadCode_(); return jsonOut({ error: 'invalid_code' }); }
    if (p.view === 'gs') return jsonMe_(me, respondGs_(me, reg, String(p.dt || '').trim()));
    if (p.view === 'stok') return jsonMe_(me, respondStok_(me, reg, String(p.dt || '').trim()));
    if (p.view === 'hadir') return jsonMe_(me, respondHadir_(me, reg, String(p.dt || '').trim()));
    if (p.view === 'rank') return jsonMe_(me, respondRank_(me, reg, String(p.toko || '').trim()));   // ranking bersama: peran apa pun, lintas DT (hanya bidang aman, lihat rankPublicRow_)
    if (p.view === 'banding') return jsonMe_(me, respondBanding_(me, reg, String(p.dt || '').trim()));   // pembanding HO vs JJ: DT sendiri, atau pusat per DT
    if (p.view === 'poidm') return jsonMe_(me, respondPoIdm_(me, reg, String(p.dt || '').trim(), String(p.hal || '')));   // halaman PO IDM: hanya DT di PO_IDM_DTS
    if (p.view === 'taktis') return jsonMe_(me, respondTaktis_(me, reg));   // Distribusi SKU dan brief taktis: pusat semua DT, akun DT hanya DT sendiri
    if (p.view === 'kategori') return jsonMe_(me, respondKategori_(me, reg));   // menu Kategori (plan 034): peran pusat semua DT, peran dt hanya DT sendiri

    if (me.peran === 'pusat') {
      const dts = reg.filter(r => r.peran === 'dt' && r.sheet_id);
      const want = String(p.dt || '').trim();
      if (!want) return jsonMe_(me, { mode: 'pusat', dts: dts.map(r => ({ kode: r.dt_kode, nama: r.nama_dt })) });
      const r = dts.find(x => x.dt_kode === want);
      if (!r) return jsonMe_(me, { error: 'unknown_dt' });
      return jsonMe_(me, respond_(r, p));
    }
    if (!me.sheet_id) return jsonMe_(me, { error: 'server_error', message: 'sheet_id kosong di DAFTAR_DT' });
    return jsonMe_(me, respond_(me, p));
  } catch (err) {
    return jsonOut({ error: 'server_error', message: String(err) });
  }
}

/** Pemilik kode akses. Selain pusat selalu dibatasi ke DT-nya (peran dt), jadi peran yang salah ketik tidak membuka semua DT. */
function findMe_(reg, code) {
  const r = reg.find(x => x.kode_akses === code);
  if (r && isSalesPeran_(r.peran)) return null;   // akun salesman hanya lewat findSales_ (Monitoring Harian, data terbatas)
  if (!r || r.peran === 'pusat') return r;
  const spv = r.peran === 'spv';
  return Object.assign({}, r, { peran: 'dt', spv: spv, jabatan: r.jabatan || (spv ? 'Supervisor' : '') });
}

const isSalesPeran_ = v => v === 'sales' || v === 'salesman';
/** Akun salesman: baris peran sales dengan kode_dsr, dt_kode, dan sheet_id terisi. Selain itu null. */
function findSales_(reg, code) {
  const r = reg.find(x => x.kode_akses === code);
  if (!r || !isSalesPeran_(r.peran)) return null;
  return Object.assign({}, r, { peran: 'sales', jabatan: r.jabatan || 'Salesman' });
}

const kodeNum_ = v => { const n = parseInt(String(v === null || v === undefined ? '' : v).trim(), 10); return isFinite(n) ? String(n) : ''; };
const namaKey_ = v => String(v === null || v === undefined ? '' : v).trim().toUpperCase().replace(/\s+/g, ' ');

/**
 * Data mentah untuk satu salesman. Pure (selain getPayload_): payload dari cache DT yang sama, lalu disaring:
 * DSR/TARGET/HASIL_PERHITUNGAN baris kode_dsr sendiri; DMS_EXTRACT baris Salesman sendiri; OUTLET_MASTER toko atas namanya
 * (ditambah toko pasangan dari CONFIG dsr_berbagi_toko, supaya halaman bisa menerapkan aturan toko bersama); NORMS_SKU dan
 * TREND_OUTLET hanya toko itu; NGDMS_ASRT baris judul + baris Salesman sendiri. Tab referensi (produk, SKU, KPI, libur) utuh.
 */
function respondSales_(me, periode) {
  if (!me.sheet_id || !kodeNum_(me.kode_dsr)) return { error: 'server_error', message: 'Baris salesman di DAFTAR_DT belum lengkap (kode_dsr, dt_kode, sheet_id).' };
  return salesView_(getPayloadFor_(me.sheet_id, periode), me);
}
function salesView_(payload, me) {
  const kode = kodeNum_(me.kode_dsr), t = payload.tabs, cfg = payload.config || {};
  const col = (aoa, names) => { if (!aoa || !aoa.length) return -1; const h = aoa[0].map(x => String(x).replace(/\s+/g, ' ').trim().toLowerCase()); for (let i = 0; i < names.length; i++) { const k = h.indexOf(names[i].toLowerCase()); if (k >= 0) return k; } return -1; };
  const keep = (aoa, test) => !aoa || !aoa.length ? [] : [aoa[0]].concat(aoa.slice(1).filter(test));
  const dK = col(t.DSR, ['kode_dsr']), dN = col(t.DSR, ['nama_dsr']);
  const namaOf = k => { const r = (t.DSR || []).slice(1).find(x => kodeNum_(x[dK]) === k); return r ? namaKey_(r[dN]) : ''; };
  const nama = namaOf(kode);
  if (!nama) return { error: 'server_error', message: 'Kode salesman ' + kode + ' tidak ada di tab DSR DT ini.' };
  const mitraKode = String(cfg.dsr_berbagi_toko || '').split(/[,;]/).map(x => x.split(/[-:/]/).map(kodeNum_)).filter(x => x.length === 2 && x.indexOf(kode) >= 0).map(x => x[0] === kode ? x[1] : x[0]).filter(namaOf);
  const mitra = mitraKode.map(namaOf).filter(Boolean);
  const dtk = String(me.dt_kode || ''), suffix = v => { const f = String(v === null || v === undefined ? '' : v).trim(); return dtk && f.indexOf(dtk) === 0 && f.length > dtk.length ? f.slice(dtk.length) : f; };
  const oC = col(t.OUTLET_MASTER, ['Outlet Code']), oS = col(t.OUTLET_MASTER, ['Salesman']), oE = col(t.OUTLET_MASTER, ['Emp Code']);
  // Pemilik baris Outlet Master: Emp Code (= kode salesman) bila cocok dengan tab DSR, selain itu nama. Sama dengan aturan di assets/app.js.
  const dsrAda = Object.create(null); (t.DSR || []).slice(1).forEach(r => { const k = kodeNum_(r[dK]); if (k) dsrAda[k] = true; });
  const kodeDariNama = Object.create(null); (t.DSR || []).slice(1).forEach(r => { const k = kodeNum_(r[dK]); if (k && namaKey_(r[dN])) kodeDariNama[namaKey_(r[dN])] = k; });
  const pemilik = r => { const e = oE >= 0 ? kodeNum_(r[oE]) : ''; return e && dsrAda[e] ? e : (oS >= 0 ? kodeDariNama[namaKey_(r[oS])] || '' : ''); };
  const own = Object.create(null), pasang = Object.create(null);
  (t.OUTLET_MASTER || []).slice(1).forEach(r => { const p = pemilik(r); if (p === kode) own[suffix(r[oC])] = true; else if (mitraKode.indexOf(p) >= 0) pasang[suffix(r[oC])] = true; });
  const eK = col(t.DMS_EXTRACT, ['Salesman', 'DSR Code (Hygiene)']), eO = col(t.DMS_EXTRACT, ['Outlet', 'Kode Outlet Bersih']);
  const dms = eK < 0 ? keep(t.DMS_EXTRACT, () => false) : keep(t.DMS_EXTRACT, r => kodeNum_(r[eK]) === kode);
  dms.slice(1).forEach(r => { if (eO >= 0 && String(r[eO]).trim()) own[String(r[eO]).trim()] = true; });
  const toko = Object.assign(Object.create(null), own, pasang);
  const tK = col(t.TARGET, ['kode_dsr']), hK = col(t.HASIL_PERHITUNGAN, ['kode_dsr']);
  const nO = col(t.NORMS_SKU, ['OutletCode']), trO = col(t.TREND_OUTLET, ['outlet']), sbK = col(t.SS_BULANAN, ['kode_dsr']);
  const tabs = Object.assign({}, t, {
    // Baris DSR pasangan ikut dengan channel '-' (nonaktif): halaman butuh namanya untuk aturan toko bersama, tanpa kartu atau angka.
    DSR: keep(t.DSR, r => kodeNum_(r[dK]) === kode || mitra.indexOf(namaKey_(r[dN])) >= 0).map((r, i) => i === 0 || kodeNum_(r[dK]) === kode ? r : r.map((c, j) => j === col(t.DSR, ['channel']) ? '-' : c)),
    TARGET: tK < 0 ? keep(t.TARGET, () => false) : keep(t.TARGET, r => kodeNum_(r[tK]) === kode),
    HASIL_PERHITUNGAN: hK < 0 ? keep(t.HASIL_PERHITUNGAN, () => false) : keep(t.HASIL_PERHITUNGAN, r => kodeNum_(r[hK]) === kode),
    DMS_EXTRACT: dms,
    OUTLET_MASTER: oS < 0 && oE < 0 ? keep(t.OUTLET_MASTER, () => false) : keep(t.OUTLET_MASTER, r => { const p = pemilik(r); return p === kode || mitraKode.indexOf(p) >= 0; }),
    NORMS_SKU: nO < 0 ? keep(t.NORMS_SKU, () => false) : keep(t.NORMS_SKU, r => toko[String(r[nO]).trim().replace(/^B/i, '')]),
    TREND_OUTLET: trO < 0 ? keep(t.TREND_OUTLET, () => false) : keep(t.TREND_OUTLET, r => toko[String(r[trO]).trim()]),
    SS_BULANAN: sbK < 0 ? keep(t.SS_BULANAN, () => false) : keep(t.SS_BULANAN, r => kodeNum_(r[sbK]) === kode),
    NGDMS_ASRT: ngdmsSales_(t.NGDMS_ASRT, kode, nama),
  });
  const configOut = Object.assign({}, cfg); delete configOut.kode_akses;
  return { mode: 'dt', dt: { kode: me.dt_kode, nama: me.nama_dt }, sales: { kode: kode }, dtTotal: dtTotalCached_(payload, me), builtAt: payload.builtAt, config: configOut, tabs: tabs, catatan: payload.catatan || { tanggalRusak: 0 }, arsip: payload.arsip || [], periodeLihat: payload.periodeLihat || '', stokDt: stokKunjungan_(me.dt_kode) };
}
/** Total DT untuk akun salesman, di-cache 5 menit per DT dan versi data supaya hitung ulang tidak dilakukan tiap buka. */
function dtTotalCached_(payload, me) {
  const key = 'dtt:' + String(me.sheet_id).slice(-8) + ':' + String(payload.periodeLihat || '') + ':' + String(payload.builtAt || '');
  try { const c = CacheService.getScriptCache().get(key); if (c) return JSON.parse(c); } catch (e) { /* cache gagal, hitung ulang */ }
  const v = dtTotal_(payload);
  try { if (v) CacheService.getScriptCache().put(key, JSON.stringify(v), 300); } catch (e) { /* abaikan */ }
  return v;
}
/** Report NGDMS apa adanya: baris di atas header (tahun, bulan, distributor) tetap, baris salesman lain dibuang. */
function ngdmsSales_(aoa, kode, nama) {
  if (!aoa || !aoa.length) return [];
  const norm = x => String(x === null || x === undefined ? '' : x).replace(/\s+/g, ' ').trim().toLowerCase();
  const h = aoa.findIndex(r => r.some(c => norm(c) === 'salesman') && r.some(c => norm(c) === 'e2e target'));
  if (h < 0) return aoa.slice(0, 1).map(r => r.map(() => ''));
  const sK = aoa[h].findIndex(c => norm(c) === 'salesman'), sN = aoa[h].findIndex(c => norm(c) === 'salesman name');
  return aoa.slice(0, h + 1).concat(aoa.slice(h + 1).filter(r => kodeNum_(r[sK]) === kode || (sN >= 0 && namaKey_(r[sN]) === nama)));
}

/** Baris aktif tab DAFTAR_DT di Sheet pusat. */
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
    jabatan: col('jabatan') < 0 ? '' : String(r[col('jabatan')] || '').trim().slice(0, 40),
    kode_dsr: col('kode_dsr') < 0 ? '' : String(r[col('kode_dsr')] || '').trim(),
  })).filter(r => r.kode_akses && r.aktif)
    // Baris supervisor yang telanjur diisi peran dt tidak boleh menggandakan DT-nya.
    .map(r => r.peran === 'dt' && /^(supervisor|spv)\b/i.test(r.jabatan) ? Object.assign(r, { peran: 'spv' }) : r);
}

function respond_(r, p) {
  const payload = getPayloadFor_(r.sheet_id, String(p.periode || '').trim());
  // ?cek=1: ringkasan jumlah baris saja, untuk mengecek Sheet tanpa mengunduh semua data.
  if (p.cek) {
    const rows = Object.create(null);
    Object.keys(payload.tabs).forEach(n => { rows[n] = Math.max(0, payload.tabs[n].length - 1); });
    return { dt: r.dt_kode, builtAt: payload.builtAt, ms: payload.ms, bytes: JSON.stringify(payload).length, rows: rows };
  }
  const configOut = Object.assign({}, payload.config);
  delete configOut.kode_akses;
  return { mode: 'dt', dt: { kode: r.dt_kode, nama: r.nama_dt }, builtAt: payload.builtAt, config: configOut, tabs: payload.tabs, catatan: payload.catatan || { tanggalRusak: 0 }, arsip: payload.arsip || [], periodeLihat: payload.periodeLihat || '', stokDt: stokKunjungan_(r.dt_kode) };
}

/**
 * Stok gudang terbaru dan intransit satu DT untuk halaman Kunjungan Toko. Dibaca dari Sheet pusat di luar cache payload DT
 * (stok berubah tiap hari), dengan cache sendiri 5 menit. Hanya data yang dipakai halaman: tanpa harga atau biaya.
 * Balikan { tanggal, stok: [[sku, karton, lusin, pcs, isi]], intransit: { pada, shipments, rows } | null } atau null bila gagal dibaca,
 * supaya halaman tetap jalan tanpa info stok.
 */
function stokKunjungan_(dt) {
  dt = str_(dt); if (!dt) return null;
  const key = 'kjstok_' + dt;
  try {
    const hit = cacheGet_(key); if (hit) return hit;
    const ss = SpreadsheetApp.getActiveSpreadsheet(), iso = v => cellText_(v, ss, 'yyyy-MM-dd').slice(0, 10);
    const all = readObjs_(ss, 'STOK_GUDANG').filter(r => str_(r.dt_kode) === dt);
    let tanggal = ''; all.forEach(r => { const t = iso(r.tanggal); if (t > tanggal) tanggal = t; });
    const stok = all.filter(r => iso(r.tanggal) === tanggal).map(r => [str_(r.sku), poNum_(r.karton), poNum_(r.lusin), poNum_(r.pcs), poNum_(r.isi) || 1]);
    const it = intransitOf_(ss, dt, iso);
    let intransit = null;
    if (it) { const on = it.shipments.filter(s => !s[6]), ok = Object.create(null); on.forEach(s => { ok[s[0]] = true; }); intransit = { pada: it.pada, shipments: on, rows: it.rows.filter(r => ok[r[0]]) }; }
    const out = { tanggal: tanggal, stok: stok, intransit: intransit };
    cachePut_(key, out);
    return out;
  } catch (e) { return null; }
}

/** String aman: null/undefined (kolom hilang atau header berganti nama) jadi '' bukan teks "undefined". */
function str_(v) { return v === null || v === undefined ? '' : String(v); }

/** Angka dari sel; kosong, teks bukan angka, atau galat rumus (#N/A) jadi null, tidak pernah NaN. */
function numOrNull_(v) { if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return null; const n = +v; return isFinite(n) ? n : null; }

/** Teks sel: Date (sel tanggal/jam yang diketik tangan jadi Date di Sheet) diformat dengan zona Sheet, bukan String(Date). */
function cellText_(v, ss, fmt) { return v instanceof Date ? Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), fmt) : str_(v); }

/** Tanggal yang sah: teks yyyy-MM-dd dengan bulan 1-12 dan hari 1-31. Selain itu (teks bebas, "31/31/2026", "2026-13-01", HTML) = false. */
function validDay_(t) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t));
  return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31;
}
/** Periode bulan yang sah: yyyy-MM dengan bulan 1-12. */
function validMonth_(t) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(t)); }

/** Siapa yang masuk, untuk keterangan "Masuk sebagai" di halaman. Tidak pernah berisi kode akses atau sheet_id. */
function masukOf_(me) {
  const m = { peran: me.peran, jabatan: me.jabatan || '', dt_kode: me.dt_kode || '', nama_dt: me.nama_dt || '' };
  if (me.peran === 'sales') m.kode_dsr = kodeNum_(me.kode_dsr);
  return m;
}
/** jsonOut untuk balasan setelah kode dikenali: menambah bidang masuk. Balasan bukan objek biasa dibiarkan. */
function jsonMe_(me, obj) {
  return jsonOut(obj && typeof obj === 'object' && !Array.isArray(obj) && !obj.error ? Object.assign({}, obj, { masuk: masukOf_(me) }) : obj);
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Kode akses salah: hitung per 10 menit. Mulai ambang tarpit, balasan ditahan 2 detik (hanya jalur kode salah,
// pengguna dengan kode benar tidak terkena). Mulai ambang waspada, tulis peringatan ke log eksekusi sekali per jam.
const BAD_WINDOW_SEC = 600, BAD_TARPIT_AT = 20, BAD_ALERT_AT = 50;
function noteBadCode_() {
  const cache = CacheService.getScriptCache();
  const n = (+cache.get('bad_code') || 0) + 1;   // tidak atomik, cukup untuk hitungan kasar
  cache.put('bad_code', String(n), BAD_WINDOW_SEC);
  if (n >= BAD_ALERT_AT && !cache.get('bad_code_alert')) {
    cache.put('bad_code_alert', '1', 3600);
    console.warn('Kode akses salah: ' + n + ' percobaan dalam 10 menit terakhir.');
  }
  if (n >= BAD_TARPIT_AT) Utilities.sleep(2000);
}

/** Jalankan manual dari editor: cek kekuatan kode akses. Tidak pernah mencetak nilai kode. */
function auditKodeAkses() {
  const reg = readRegistry_(), seen = Object.create(null);
  reg.forEach(r => { seen[r.kode_akses] = (seen[r.kode_akses] || 0) + 1; });
  reg.forEach(r => {
    const k = r.kode_akses, flags = [];
    if (k.length < 10) flags.push('pendek (' + k.length + ' karakter)');
    if (/^\d+$/.test(k)) flags.push('hanya angka');
    if (seen[k] > 1) flags.push('dipakai ' + seen[k] + ' baris');
    Logger.log((r.peran === 'pusat' ? 'pusat' : 'dt ' + r.dt_kode) + ': ' + (flags.length ? flags.join(', ') : 'ok (' + k.length + ' karakter)'));
  });
}

function getPayload_(sheetId) {
  const key = CACHE_KEY + '_' + sheetId;
  const cached = cacheGet_(key);
  if (cached) return cached;

  const t0 = Date.now();
  const ss = SpreadsheetApp.openById(sheetId);
  const tz = ss.getSpreadsheetTimeZone();
  const tabs = {};
  let tanggalRusak = 0;
  TABLE_TABS.forEach(name => {
    let aoa = readTab_(ss, name, tz);
    if (name === 'DMS_EXTRACT') { aoa = pickColumns_(aoa, DMS_COLUMNS); const f = dropBadDmsDates_(aoa); aoa = f.aoa; tanggalRusak = f.rusak; }
    tabs[name] = aoa;
  });
  OPTIONAL_TABS.forEach(name => { tabs[name] = ss.getSheetByName(name) ? readTab_(ss, name, tz) : []; });
  RAW_TABS.forEach(name => { tabs[name] = readTab_(ss, name, tz); });
  tabs.MASTER_PRODUK = trimProduk_(tabs.MASTER_PRODUK, [tabs.NORMS_SKU, tabs.SKU_FOKUS, tabs.SKU_KPI, tabs.SKU_NPD], skuDipakai_(tabs.DMS_EXTRACT, tabs.TREND_OUTLET));
  tabs.HASIL_PERHITUNGAN = readHasilTab_(ss);

  const payload = { config: readConfig_(ss, tz), tabs: tabs, builtAt: new Date().toISOString(), ms: Date.now() - t0, catatan: { tanggalRusak: tanggalRusak }, arsip: arsipList_(ss) };
  cachePut_(key, payload);
  return payload;
}

// ====================== ARSIP BULAN LALU (feedback Jasper tanggal 22) ======================
// Tool upload menyalin extract DMS, Norms SKU, dan report NGDMS bulan lama ke tab tersembunyi "(Arsip) DMS_YYYY-MM", "(Arsip) NORMS_YYYY-MM",
// "(Arsip) NGDMS_YYYY-MM" saat bulan berganti. &periode=YYYY-MM membuat halaman memakai arsip itu: semua hitungan sama, hanya tab bulanan diganti.
const ARSIP_DMS_ = '(Arsip) DMS_', ARSIP_NORMS_ = '(Arsip) NORMS_', ARSIP_NGDMS_ = '(Arsip) NGDMS_';
/** Bulan yang punya arsip extract, terbaru dulu. */
function arsipList_(ss) {
  try { return ss.getSheets().map(sh => sh.getName()).filter(n => n.indexOf(ARSIP_DMS_) === 0).map(n => n.slice(ARSIP_DMS_.length)).filter(validMonth_).sort().reverse(); } catch (e) { return []; }   // daftar arsip hanya tambahan, jangan menggagalkan data utama
}
/** Payload bulan berjalan (cache) atau, bila periode diminta dan arsipnya ada, payload bulan itu. Periode tak berarsip = galat jelas. */
function getPayloadFor_(sheetId, periode) {
  const live = getPayload_(sheetId);
  if (!periode) return live;
  if (!validMonth_(periode)) throw new Error('periode tidak sah');
  if ((live.arsip || []).indexOf(periode) < 0) throw new Error('Arsip ' + periode + ' tidak ada. Upload extract DMS bulan itu lewat tool upload.');
  const key = CACHE_KEY + '_arsip_' + sheetId + '_' + periode, hit = cacheGet_(key);
  if (hit) return hit;
  const ss = SpreadsheetApp.openById(sheetId), tz = ss.getSpreadsheetTimeZone(), opt = n => ss.getSheetByName(n) ? readTab_(ss, n, tz) : [];
  const f = dropBadDmsDates_(readTab_(ss, ARSIP_DMS_ + periode, tz));
  const tabs = Object.assign({}, live.tabs, { DMS_EXTRACT: f.aoa, NORMS_SKU: opt(ARSIP_NORMS_ + periode), NGDMS_ASRT: opt(ARSIP_NGDMS_ + periode) });
  // MASTER_PRODUK live sudah dipangkas untuk norms bulan berjalan: untuk arsip dibaca penuh lalu dipangkas ulang.
  tabs.MASTER_PRODUK = trimProduk_(readTab_(ss, 'MASTER_PRODUK', tz), [tabs.NORMS_SKU, tabs.SKU_FOKUS, tabs.SKU_KPI], skuDipakai_(tabs.DMS_EXTRACT, tabs.TREND_OUTLET));
  let tgl = ''; { const h = tabs.DMS_EXTRACT[0] || [], c = h.indexOf('INVDate'); tabs.DMS_EXTRACT.slice(1).forEach(r => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(r[c])); const d = m ? m[3] + '-' + m[2] + '-' + m[1] : ''; if (d > tgl) tgl = d; }); }
  const config = Object.assign({}, live.config, { periode: periode, tanggal_data: tgl, ngdms_tanggal_data: tabs.NGDMS_ASRT.length ? tgl : '' });
  const out = Object.assign({}, live, { config: config, tabs: tabs, catatan: { tanggalRusak: f.rusak }, periodeLihat: periode });
  cachePut_(key, out);
  return out;
}

/** Isi tab sebagai array 2D. Tanggal jadi teks yyyy-MM-dd, baris kosong dibuang. */
function readTab_(ss, name, tz) {
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Tab tidak ditemukan: ' + name);
  return sh.getDataRange().getValues()
    .map(row => row.map(c => cell_(c, tz)))
    .filter(row => row.some(c => c !== ''));
}

function cell_(c, tz) {
  if (c instanceof Date) return Utilities.formatDate(c, tz, 'yyyy-MM-dd');
  if (c === null || c === undefined) return '';
  return c;
}

/** Buang baris DMS yang tanggal INVDate-nya terisi tetapi bukan tanggal sah (teks, bulan di luar 1-12). Sel tanggal kosong dibiarkan. Mengembalikan {aoa, rusak}. */
function dropBadDmsDates_(aoa) {
  if (!aoa.length) return { aoa: aoa, rusak: 0 };
  const hdr = aoa[0].map(h => String(h).trim()), c = ['INVDate', 'InvDate', 'Tanggal'].map(n => hdr.indexOf(n)).filter(i => i >= 0)[0];
  if (c === undefined) return { aoa: aoa, rusak: 0 };
  let rusak = 0;
  const out = aoa.filter((row, i) => {
    if (!i) return true;
    const t = String(row[c] === null || row[c] === undefined ? '' : row[c]).trim();
    if (t === '' || asrtIso_(t)) return true;
    rusak++; return false;
  });
  return { aoa: out, rusak: rusak };
}

function pickColumns_(aoa, wanted) {
  if (!aoa.length) return aoa;
  const hdr = aoa[0].map(h => String(h).trim());
  const idx = hdr.map((h, i) => wanted.indexOf(h) >= 0 ? i : -1).filter(i => i >= 0);
  return aoa.map(row => idx.map(i => row[i]));
}

/**
 * MASTER_PRODUK berisi puluhan ribu SKU. Halaman hanya butuh basepack yang
 * dipakai di NORMS_SKU dan SKU_FOKUS, jadi baris lain tidak dikirim.
 */
/** Kode SKU di extract (kolom SKUCode) dan di trend per outlet (kolom sku, dipisah koma): BU-nya dibutuhkan halaman Kunjungan. */
function skuDipakai_(dms, trend) {
  const used = Object.create(null);
  const ambil = (t, names, split) => {
    if (!t || !t.length) return;
    const h = t[0].map(x => String(x).trim()), i = names.map(n => h.indexOf(n)).find(k => k >= 0);
    if (i === undefined || i < 0) return;
    t.slice(1).forEach(r => { String(r[i]).split(split ? ',' : '\u0000').forEach(k => { k = k.trim(); if (k) used[k] = true; }); });
  };
  ambil(dms, ['SKUCode', 'SKU Code'], false);
  ambil(trend, ['sku'], true);
  return used;
}

function trimProduk_(produk, users, skuUsed) {
  if (produk.length < 2) return produk;
  const used = Object.create(null);
  users.forEach(t => {
    if (!t.length) return;
    const i = t[0].map(h => String(h).trim()).indexOf('LEVEL-9');
    if (i >= 0) t.slice(1).forEach(r => { const v = String(r[i]).trim(); if (v) used[v] = true; });
  });
  const hd = produk[0].map(h => String(h).trim()), j = hd.indexOf('LEVEL-9'), k = hd.indexOf('SKUCode'), cb = hd.indexOf('barcode'), cp = hd.indexOf('parent_barcode');
  if (j < 0) return produk;
  // Kolom LEVEL-9 di daftar SKU boleh berisi barcode (Perfect Store): baris master yang barcode atau parent barcode-nya dipakai ikut disimpan supaya halaman bisa memetakannya ke LEVEL-9.
  const bc = v => !!((cb >= 0 && String(v[cb]).trim() && used[String(v[cb]).trim()]) || (cp >= 0 && String(v[cp]).trim() && used[String(v[cp]).trim()]));
  return [produk[0]].concat(produk.slice(1).filter(r => used[String(r[j]).trim()] || (skuUsed && k >= 0 && skuUsed[String(r[k]).trim()]) || bc(r)));
}

/** Tab CONFIG: kolom key dan value, header di baris 1. */
function readConfig_(ss, tz) {
  const obj = {};
  readTab_(ss, 'CONFIG', tz).slice(1).forEach(row => {
    const k = String(row[0] || '').trim();
    if (k) obj[k] = row[1];
  });
  return obj;
}

/* Cache dipecah per 90 KB karena satu item CacheService maksimal 100 KB. */
function cachePut_(key, payload) {
  try {
    const s = JSON.stringify(payload), parts = {};
    const n = Math.ceil(s.length / CHUNK);
    for (let i = 0; i < n; i++) parts[key + '_' + i] = s.slice(i * CHUNK, (i + 1) * CHUNK);
    parts[key + '_n'] = String(n);
    CacheService.getScriptCache().putAll(parts, CACHE_TTL_SEC);
  } catch (err) {
    // Terlalu besar untuk cache: tidak apa-apa, request berikutnya membaca Sheet lagi.
  }
}

function cacheGet_(key) {
  const cache = CacheService.getScriptCache();
  const n = +cache.get(key + '_n');
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + '_' + i);
  const got = cache.getAll(keys);
  if (keys.some(k => got[k] == null)) return null;
  try { return JSON.parse(keys.map(k => got[k]).join('')); } catch (err) { return null; }
}

function cacheClearKey_(key) {
  const cache = CacheService.getScriptCache();
  const n = +cache.get(key + '_n') || 0;
  const keys = [key + '_n'];
  for (let i = 0; i < n; i++) keys.push(key + '_' + i);
  cache.removeAll(keys);
}

/**
 * Jalankan manual dari editor Apps Script (pilih fungsi ini, klik Run) untuk
 * memaksa data dibaca ulang sebelum cache 5 menit habis. Berguna setelah
 * menempel extract DMS baru.
 */
function clearCache() {
  const cache = CacheService.getScriptCache();
  readRegistry_().filter(r => r.sheet_id).forEach(r => {
    const key = CACHE_KEY + '_' + r.sheet_id;
    const n = +cache.get(key + '_n') || 0;
    const keys = [key + '_n'];
    for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    cache.removeAll(keys);
  });
}

/**
 * Jalankan manual dari editor untuk mengecek semua tab terbaca, tanpa deploy.
 * Lihat hasilnya di Execution log: jumlah baris per tab dan header-nya.
 */
function testRead() {
  clearCache();
  readRegistry_().filter(r => r.sheet_id).forEach(r => {
    const p = getPayload_(r.sheet_id);
    Logger.log('== ' + r.dt_kode + ' ' + r.nama_dt);
    Object.keys(p.tabs).forEach(name => {
      Logger.log(name + ': ' + Math.max(0, p.tabs[name].length - 1) + ' baris');
    });
  });
}

/* ---------- To-do kunjungan toko (akun salesman) ----------
   Centang DSR hanya rekap sementara; hasil resmi tetap dari extract DMS. Satu baris per tanggal|dsr|toko.
   tugas = kunci tugas tetap dipisah koma, sku = kunci SKU (JENIS:kode) dipisah koma. Baris tanpa isi dihapus. */
const TODO_TAB = 'TODO_KUNJUNGAN';
const TODO_HEADER = ['tanggal', 'kode_dsr', 'dt_kode', 'toko', 'tugas', 'sku', 'pada'];
const TODO_TUGAS = ['pajangan', 'stok', 'harga', 'promo'];
const TODO_MAX_ROWS = 40, TODO_MAX_SKU = 80, TODO_SIMPAN_HARI = 45, TODO_MUNDUR_HARI = 14;
/** Akun salesman dari kode akses, atau { error }. */
function todoAuth_(body) {
  const me = findSales_(readRegistry_(), String((body && body.code) || '').trim());
  const dsr = me ? kodeNum_(me.kode_dsr) : '';
  if (!me || !dsr) return { error: 'forbidden', message: 'To-do kunjungan hanya untuk akun salesman.' };
  return { me: me, dsr: dsr };
}
const todoList_ = v => String(v === null || v === undefined ? '' : v).split(',').map(x => x.trim()).filter(Boolean);
function simpanTodo_(body) {
  const a = todoAuth_(body); if (a.error) return a;
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) return { error: 'bad_request', message: 'rows kosong.' };
  if (rows.length > TODO_MAX_ROWS) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + TODO_MAX_ROWS + ').' };
  const hari = Utilities.formatDate(new Date(), PO_TZ, 'yyyy-MM-dd'), batasAtas = poShift_(hari, 1), batasBawah = poShift_(hari, -TODO_MUNDUR_HARI);
  const bersih = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], n = 'Baris ' + (i + 1) + ': ';
    if (!r || typeof r !== 'object') return { error: 'bad_request', message: n + 'bukan objek.' };
    const tgl = String(r.tanggal || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || tgl > batasAtas || tgl < batasBawah) return { error: 'bad_request', message: n + 'tanggal di luar rentang.' };
    const toko = String(r.toko || '').trim();
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(toko)) return { error: 'bad_request', message: n + 'kode toko tidak valid.' };
    const tugas = Array.isArray(r.tugas) ? r.tugas.map(String) : [], sku = Array.isArray(r.sku) ? r.sku.map(String) : [];
    if (tugas.some(t => TODO_TUGAS.indexOf(t) < 0)) return { error: 'bad_request', message: n + 'tugas tidak dikenal.' };
    if (sku.length > TODO_MAX_SKU || sku.some(k => !/^[A-Z]+:[A-Za-z0-9_.-]{1,20}$/.test(k))) return { error: 'bad_request', message: n + 'SKU tidak valid.' };
    bersih.push({ tanggal: tgl, toko: toko, tugas: TODO_TUGAS.filter(t => tugas.indexOf(t) >= 0), sku: sku.filter((k, j) => sku.indexOf(k) === j) });
  }
  const pada = poNow_(), lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), potong = poShift_(hari, -TODO_SIMPAN_HARI);
    const ada = readObjs_(ss, TODO_TAB).filter(r => String(r.tanggal) >= potong);
    const kunci = (t, d, k) => t + '|' + d + '|' + k, baru = {};
    bersih.forEach(b => { baru[kunci(b.tanggal, a.dsr, b.toko)] = b; });
    const out = ada.filter(r => !(kunci(String(r.tanggal), String(r.kode_dsr), String(r.toko)) in baru)).map(r => TODO_HEADER.map(h => r[h]));
    Object.keys(baru).forEach(k => { const b = baru[k]; if (b.tugas.length || b.sku.length) out.push([b.tanggal, a.dsr, a.me.dt_kode || '', b.toko, b.tugas.join(','), b.sku.join(','), pada]); });
    writeObjs_(ss, TODO_TAB, TODO_HEADER, out);
  } finally { lock.releaseLock(); }
  return { ok: true, rows: bersih.length };
}
function muatTodo_(body) {
  const a = todoAuth_(body); if (a.error) return a;
  const rows = readObjs_(SpreadsheetApp.getActiveSpreadsheet(), TODO_TAB).filter(r => String(r.kode_dsr) === a.dsr)
    .map(r => ({ tanggal: String(r.tanggal), toko: String(r.toko), tugas: todoList_(r.tugas).filter(t => TODO_TUGAS.indexOf(t) >= 0), sku: todoList_(r.sku), pada: String(r.pada || '') }));
  return { ok: true, rows: rows };
}

// ====================== BRIEF JASPER (baca) ======================
// Brief diunggah lewat tool upload ke tab BRIEF_JASPER (Sheet pusat): halaman PDF jadi gambar JPEG dalam potongan teks per peran (sr, dss, om).
// Setiap akun hanya menerima halaman peran miliknya: akun salesman = sr; akun DT = dss dan om (OM tidak punya akun sendiri di JJ, jadi akun DT membaca keduanya); pusat melihat ketiganya. Isi brief memuat nilai insentif internal: hanya keluar lewat kode akses, tanpa cache.
const BRIEF_TAB = 'BRIEF_JASPER';
/** Pure. Peran brief yang boleh dibuka akun: salesman = sr; semua akun DT = dss dan om (halaman terpisah, OM tidak punya akun sendiri); pusat = ketiganya. */
function briefPeranOf_(me) {
  if (isSalesPeran_(me && me.peran)) return ['sr'];
  if (me && me.peran === 'pusat') return ['sr', 'dss', 'om'];
  return ['dss', 'om'];
}
/** Pure. rows = objek baris tab; hasil { label, diunggah, tersedia: { sr, dss, om }, halaman: [{ halaman, img }] } untuk satu peran (halaman urut, bagian disambung). */
function briefRakit_(rows, peran) {
  const tersedia = { sr: {}, dss: {}, om: {} }, mine = {}; let label = '', diunggah = '';
  rows.forEach(r => {
    const p = String(r.peran); if (!tersedia[p]) return;
    tersedia[p][String(r.urut)] = 1;
    if (String(r.label)) label = String(r.label); if (String(r.diunggah) > diunggah) diunggah = String(r.diunggah);
    if (p === peran) { const u = mine[String(r.urut)] = mine[String(r.urut)] || { halaman: String(r.halaman), bag: [] }; u.bag[+r.bagian] = String(r.data); }
  });
  const halaman = Object.keys(mine).map(Number).sort((a, b) => a - b).map(u => ({ halaman: mine[u].halaman, img: mine[u].bag.join('') })).filter(h => h.img.indexOf('data:image/jpeg;base64,') === 0);
  return { label: label, diunggah: diunggah, tersedia: { sr: Object.keys(tersedia.sr).length, dss: Object.keys(tersedia.dss).length, om: Object.keys(tersedia.om).length }, halaman: halaman };
}
function muatBrief_(body) {
  const reg = readRegistry_(), code = String((body && body.code) || '').trim();
  const me = code ? (findSales_(reg, code) || findMe_(reg, code)) : null;
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  const boleh = briefPeranOf_(me), want = String((body && body.peran) || '');
  const peran = boleh.indexOf(want) >= 0 ? want : boleh[0];
  const out = briefRakit_(readObjs_(SpreadsheetApp.getActiveSpreadsheet(), BRIEF_TAB), peran);
  out.tersedia = Object.keys(out.tersedia).filter(p => boleh.indexOf(p) >= 0 && out.tersedia[p] > 0).reduce((o, p) => { o[p] = out.tersedia[p]; return o; }, {});
  return Object.assign({ ok: true, peran: peran, boleh: boleh }, out);
}

function doPost(e) {
  try {
    let body;
    try { body = JSON.parse((e.postData && e.postData.contents) || '{}'); }
    catch (err) { return jsonOut({ error: 'bad_request', message: 'Body bukan JSON valid.' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonOut({ error: 'bad_request', message: 'Body harus objek JSON.' });

    if (body.action === 'simpanStok') return jsonOut(simpanStok_(body));
    if (body.action === 'simpanTodo') return jsonOut(simpanTodo_(body));
    if (body.action === 'muatTodo') return jsonOut(muatTodo_(body));
    if (body.action === 'muatBrief') return jsonOut(muatBrief_(body));
    if (body.action === 'cekKodeAdmin') return jsonOut(adminAuth_(String(body.kode || '')) || { ok: true });
    if (body.action === 'setStatus') return jsonOut(setStatus_(body));
    if (body.action === 'gantiKodeAdmin') return jsonOut(gantiKodeAdmin_(body));
    if (body.action === 'klaimKodeAdmin') return jsonOut(klaimKodeAdmin_(body));
    if (body.action === 'muatKategori') return jsonOut(muatKategori_(body));
    if (body.action === 'simpanPoIdm') return jsonOut(simpanPoIdm_(body));
    if (body.action === 'konfirmasiKirimPo') return jsonOut(konfirmasiKirimPo_(body));
    if (body.action === 'simpanPluMap') return jsonOut(simpanPluMap_(body));
    if (body.action === 'petakanPlu') return jsonOut(petakanPlu_(body));
    if (body.action === 'tandaiJenisPo') return jsonOut(tandaiJenisPo_(body));
    if (body.action === 'simpanHargaIdm') return jsonOut(simpanHargaIdm_(body));
    if (body.action === 'simpanBarkos') return jsonOut(simpanBarkos_(body));
    if (body.action === 'simpanItemAktif') return jsonOut(simpanItemAktif_(body));
    if (body.action === 'simpanIntransit') return jsonOut(simpanIntransit_(body));
    if (body.action === 'tandaiIntransit') return jsonOut(tandaiIntransit_(body));
    if (body.action !== 'simpanHasil') return jsonOut({ error: 'unknown_action' });

    const target = resolveTarget_(String(body.code || '').trim(), String(body.dt || '').trim());
    if (target.error) return jsonOut(target);

    const periode = String(body.periode || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periode)) return jsonOut({ error: 'bad_request', message: 'periode harus format YYYY-MM.' });
    const rows = Array.isArray(body.rows) ? body.rows : null;
    if (!rows || !rows.length) return jsonOut({ error: 'bad_request', message: 'rows kosong.' });
    if (rows.length > HASIL_MAX_ROWS) return jsonOut({ error: 'bad_request', message: 'rows terlalu banyak (maks ' + HASIL_MAX_ROWS + ').' });

    const saved = upsertHasil_(target.sheet_id, periode, rows);
    clearCacheFor_(target.sheet_id);
    return jsonOut({ ok: true, dt: target.dt_kode, periode: periode, saved: saved });
  } catch (err) {
    return jsonOut({ error: 'server_error', message: String(err) });
  }
}

/** Sama seperti logika akses GET (kode DT langsung, atau kode pusat + &dt=), dipakai bersama doGet/doPost. */
function resolveTarget_(code, dtWanted) {
  if (!code) return { error: 'missing_code' };
  const reg = readRegistry_();
  const me = findMe_(reg, code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  if (me.peran === 'pusat') {
    if (!dtWanted) return { error: 'bad_request', message: 'Kode pusat wajib menyertakan dt.' };
    const r = reg.find(x => x.peran === 'dt' && x.dt_kode === dtWanted && x.sheet_id);
    if (!r) return { error: 'unknown_dt' };
    return r;
  }
  if (!me.sheet_id) return { error: 'server_error', message: 'sheet_id kosong di DAFTAR_DT' };
  return me;
}

/** Tab HASIL_PERHITUNGAN, dibuat otomatis dengan header kalau belum ada. */
function ensureHasilTab_(ss) {
  let sh = ss.getSheetByName(HASIL_TAB);
  if (!sh) {
    sh = ss.insertSheet(HASIL_TAB);
    sh.getRange(1, 1, 1, HASIL_HEADER.length).setValues([HASIL_HEADER]);
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Isi tab HASIL_PERHITUNGAN sebagai array 2D, dibuat dulu kalau belum ada. */
function readHasilTab_(ss) {
  const sh = ensureHasilTab_(ss);
  return sh.getDataRange().getValues().filter(row => row.some(c => c !== ''));
}

/**
 * Timpa (upsert) baris HASIL_PERHITUNGAN untuk satu periode: baris lama
 * dengan periode itu dibuang, baris baru dari web app ditulis. Periode
 * lain (bulan-bulan sebelumnya) tidak disentuh, jadi jadi riwayat bulanan
 * untuk rekap kuartal. Dikunci supaya dua penyimpanan bersamaan tidak
 * saling menimpa.
 */
function upsertHasil_(sheetId, periode, rows) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.openById(sheetId);
    const sh = ensureHasilTab_(ss);
    const values = sh.getDataRange().getValues();
    const header = values[0].map(h => String(h).trim());
    const col = n => header.indexOf(n);
    const pCol = col('periode');
    const kept = values.slice(1).filter(r => String(r[pCol]) !== periode);

    const now = new Date().toISOString();
    const fresh = rows.map(row => HASIL_HEADER.map(key => {
      if (key === 'periode') return periode;
      if (key === 'disimpan_pada') return now;
      const v = row[key];
      return v === undefined || v === null ? '' : v;
    }));

    const all = kept.concat(fresh);
    sh.clearContents();
    sh.getRange(1, 1, 1, HASIL_HEADER.length).setValues([HASIL_HEADER]);
    if (all.length) sh.getRange(2, 1, all.length, HASIL_HEADER.length).setValues(all);
    return fresh.length;
  } finally {
    lock.releaseLock();
  }
}

/** Bersihkan cache satu Sheet DT saja (dipanggil setelah menyimpan hasil). */
function clearCacheFor_(sheetId) {
  const cache = CacheService.getScriptCache();
  const key = CACHE_KEY + '_' + sheetId;
  const n = +cache.get(key + '_n') || 0;
  const keys = [key + '_n'];
  for (let i = 0; i < n; i++) keys.push(key + '_' + i);
  cache.removeAll(keys);
}

/**
 * Cek Stok: stok gudang per DT (STOK_GUDANG) + daftar harga lama/baru (HARGA_PL), digabung di halaman.
 * Kode DT hanya menerima stok DT-nya; kode pusat menerima semua DT (atau satu DT lewat &dt=).
 * Biaya beli / MAP tidak pernah disimpan di tab ini.
 */
function respondStok_(me, reg, dtWanted) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const harga = readObjs_(ss, 'HARGA_PL');
  if (!harga.length) return { error: 'no_data', message: 'Daftar harga belum diupload.' };
  let stok = readObjs_(ss, 'STOK_GUDANG');
  let dts = reg.filter(x => x.peran === 'dt' && x.sheet_id);
  if (me.peran === 'dt') dts = dts.filter(x => x.dt_kode === me.dt_kode);
  else if (dtWanted) dts = dts.filter(x => x.dt_kode === dtWanted);
  const ok = Object.create(null); dts.forEach(x => { ok[x.dt_kode] = true; });
  stok = stok.filter(r => ok[String(r.dt_kode)]);
  if (!stok.length) return { error: 'no_data', message: 'Stok gudang belum diupload untuk DT ini.' };
  const iso = v => v instanceof Date ? Utilities.formatDate(v, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(v);
  const tanggal = Object.create(null);
  stok.forEach(r => { tanggal[String(r.dt_kode)] = iso(r.tanggal); });
  const jualObjs = readObjs_(ss, 'JUAL_SKU').filter(r => ok[String(r.dt_kode)]);
  return {
    mode: 'stok',
    dts: dts.filter(x => tanggal[x.dt_kode]).map(x => ({ kode: x.dt_kode, nama: x.nama_dt, tanggal: tanggal[x.dt_kode] })),
    stok: stok.map(r => [str_(r.dt_kode), str_(r.sku), +r.karton || 0, +r.lusin || 0, +r.pcs || 0, +r.isi || 1, +r.rpp || 0]),
    jual: jualObjs.map(r => [str_(r.dt_kode), str_(r.sku), str_(r.bkt), cellText_(r.mulai, ss, 'yyyy-MM'), str_(r.v)]),
    flags: readObjs_(ss, 'SKU_FLAG').map(r => [str_(r.barcode), str_(r.flag), str_(r.plu), str_(r.ket)]),
    harga: harga.map(r => ({ sku: str_(r.sku), bc: str_(r.barcode), brand: str_(r.brand), nama: str_(r.nama), kemasan: str_(r.kemasan),
      isi: +r.isi || 1, mulai: iso(r.mulai || ''), hNew: numOrNull_(r.h_new), hOld: numOrNull_(r.h_old),
      sNew: numOrNull_(r.s_new), sOld: numOrNull_(r.s_old) })),
    hargaTanggal: harga.length ? String(harga[0].tanggal_pl || '') : '',
    wcWarn: { ambang: STOK_WC_WARN, perDt: stokWcPerDt_(dts, stok, harga, jualObjs, tanggal, iso) },
  };
}

/**
 * Kehadiran salesman: kunjungan pertama per hari (tab KEHADIRAN) dan nama salesman (tab SALES_MASTER) di Sheet pusat.
 * Kode DT hanya melihat salesman DT-nya; kode pusat melihat semua DT (atau satu DT lewat &dt=). Akun salesman hanya melihat barisnya sendiri
 * (kode_dsr dinormalkan, '021' = '21'). Akun DT dan Pusat juga menerima `dsr` = [[dt_kode, kode]] salesman terdaftar (tab DSR tiap DT, channel '-' tidak
 * dihitung) supaya halaman bisa memisahkan salesman yang tidak di bawah supervisi DSS; DT yang gagal dibaca masuk `dsrGagal` (dianggap terdaftar semua).
 */
function respondHadir_(me, reg, dtWanted) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const saya = me.peran === 'sales' ? kodeNum_(me.kode_dsr) : '';
  let dts = reg.filter(x => x.peran === 'dt' && x.sheet_id);
  if (me.peran === 'dt' || saya) dts = dts.filter(x => x.dt_kode === me.dt_kode);
  else if (dtWanted) dts = dts.filter(x => x.dt_kode === dtWanted);
  const ok = Object.create(null); dts.forEach(x => { ok[x.dt_kode] = true; });
  const read = (name, n) => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return [];
    return sh.getRange(2, 1, sh.getLastRow() - 1, n).getValues().filter(r => r.some(c => c !== '') && ok[String(r[0])]);
  };
  const mine = r => !saya || kodeNum_(r[1]) === saya;
  const allRows = read('KEHADIRAN', 6).filter(mine);
  const rows = allRows.filter(r => validDay_(cellText_(r[2], ss, 'yyyy-MM-dd')));
  const tanggalRusak = allRows.length - rows.length;
  if (!rows.length) return { error: 'no_data', message: 'Data kehadiran belum diupload untuk DT ini.' };
  const out = {
    mode: 'hadir', catatan: { tanggalRusak: tanggalRusak },
    dts: dts.map(x => ({ kode: x.dt_kode, nama: x.nama_dt })),
    sales: read('SALES_MASTER', 3).filter(mine).map(r => [String(r[0]), String(r[1]), String(r[2] || '')]),
    rows: rows.map(r => [str_(r[0]), str_(r[1]), cellText_(r[2], ss, 'yyyy-MM-dd'), cellText_(r[3], ss, 'HH:mm'), +r[4] ? 1 : 0, +r[5] || 1]),
  };
  if (saya) { out.saya = saya; return out; }
  out.dsr = []; out.dsrGagal = [];
  dts.forEach(x => {
    try {
      const t = getPayload_(x.sheet_id).tabs.DSR || [];
      const h = t.length ? t[0].map(c => String(c).trim().toLowerCase()) : [], cK = h.indexOf('kode_dsr'), cC = h.indexOf('channel');
      if (cK < 0) { out.dsrGagal.push(x.dt_kode); return; }
      t.slice(1).forEach(r => { const k = rankSmCode_(r[cK]); if (k && !(cC >= 0 && String(r[cC]).trim() === '-')) out.dsr.push([x.dt_kode, k]); });
    } catch (err) { out.dsrGagal.push(x.dt_kode); }
  });
  return out;
}

/**
 * KPI Great Sales: scorecard (riwayat per tanggal) + daftar toko snapshot terakhir dari tab
 * GS_SCORECARD / GS_OUTLET di Sheet pusat. Kode DT (atau kode pusat + &dt=) hanya menerima toko
 * distributornya sendiri; daftar SKU Banded selalu ikut karena berlaku untuk semua DT.
 */
function respondGs_(me, reg, dtWanted) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const read = name => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return [];
    const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim());
    return v.slice(1).filter(r => r.some(c => c !== '')).map(r => {
      const o = {}; h.forEach((k, i) => { o[k] = r[i] instanceof Date ? Utilities.formatDate(r[i], ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : r[i]; }); return fillCols_(o, name);
    });
  };
  const scorecard = read('GS_SCORECARD');
  if (!scorecard.length) return { error: 'no_data', message: 'Data Great Sales belum diupload.' };
  let outlets = read('GS_OUTLET');
  let scope = null;
  if (me.peran === 'dt') scope = me;
  else if (dtWanted) scope = reg.find(x => x.peran === 'dt' && x.dt_kode === dtWanted) || null;
  if (scope) {
    const word = (scope.nama_dt.toUpperCase().replace(/^(PT|CV)\.?\s+/, '').split(/\s+/)[0] || '');
    const mine = o => String(o.dist_kode) === scope.dt_kode || (word.length >= 4 && String(o.dist_nama).toUpperCase().indexOf(word) >= 0);
    outlets = outlets.filter(o => o.jenis === 'BANDED_SKU' || mine(o));
  }
  // Perfect Stores: snapshot per toko + target per DT (GS_TARGET) + riwayat mingguan. DT hanya melihat distributornya sendiri.
  let psStores = read('GS_PS'), psTargets = read('GS_TARGET'), psHist = read('GS_PS_HIST');
  if (scope) {
    const own = o => String(o.dist_kode) === scope.dt_kode;
    psStores = psStores.filter(own); psTargets = psTargets.filter(own); psHist = psHist.filter(own);
  }
  // Assortment per channel dari DMS Extract tiap DT dalam cakupan, plus target (GS_ASRT_TARGET).
  const asrtDts = reg.filter(x => x.peran === 'dt' && x.sheet_id && (!scope || x.dt_kode === scope.dt_kode));
  const asrt = { moq: ASRT_MOQ, perDt: [], targets: readAsrtTargets_(ss).filter(t => !scope || t.dist_kode === scope.dt_kode) };
  asrtDts.forEach(x => {
    try { asrt.perDt.push(asrtForDt_(x)); } catch (err) { asrt.perDt.push({ dist_kode: x.dt_kode, dist_nama: x.nama_dt, error: String(err) }); }
  });
  // Weekly FOP & Banded: daftar toko monitoring + SKU banded + config, dihitung dari DMS Extract tiap DT dalam cakupan.
  const toko = read('GS_TOKO').filter(t => !scope || String(t.dist_kode) === scope.dt_kode);
  const bandedSku = read('GS_BANDED_SKU').map(b => ({ channel: str_(b.channel), sku_kode: str_(b.sku_kode), sku_nama: str_(b.sku_nama) }));
  const cfg = readGsCfg_(ss);
  const histAll = read('GS_BULANAN').filter(h => !scope || String(h.dist_kode) === scope.dt_kode);
  const hist = histAll.filter(h => validMonth_(h.periode));
  const tanggalRusak = histAll.length - hist.length;
  const mon = { catatan: { tanggalRusak: tanggalRusak }, cfg: cfg, hasList: toko.length > 0, bandedSku: bandedSku, perDt: [], noDt: [], manual: read('GS_MANUAL').slice(-60), recap: monRecap_(hist, read('GS_BULANAN_ASRT').filter(a => validMonth_(a.periode) && (!scope || String(a.dist_kode) === scope.dt_kode)), bandedSku, cfg) };
  if (toko.length) {
    const kodes = Object.create(null); toko.forEach(t => { kodes[String(t.dist_kode)] = t.dist_nama; });
    asrtDts.forEach(x => {
      if (!kodes[String(x.dt_kode)]) return;
      try { mon.perDt.push(monForDt_(x, toko, bandedSku, cfg, hist)); } catch (err) { mon.perDt.push({ dist_kode: x.dt_kode, dist_nama: x.nama_dt, error: String(err) }); }
    });
    const have = Object.create(null); asrtDts.forEach(x => { have[String(x.dt_kode)] = true; });
    Object.keys(kodes).filter(k => !have[k]).forEach(k => mon.noDt.push({ dist_kode: k, dist_nama: kodes[k], stores: toko.filter(t => String(t.dist_kode) === k).length }));
  }
  // Ranking sales per BU (FOP, Banded, Assortment) dari DT dalam cakupan; DT yang gagal tidak menggagalkan yang lain.
  const rankRes = asrtDts.map(x => salesRankForDt_(x, cfg, 'pilihan'));
  const ranking = rankSales_(rankRes, cfg.rank_min_toko);
  ranking.perDt = rankRes.map(d => ({ dist_kode: d.dist_kode, dist_nama: d.dist_nama, stores: d.stores || 0, status: d.error ? 'error' : d.bulan ? 'ok' : 'tanpa_data', error: d.error || '' }));
  const dts = me.peran === 'pusat' ? reg.filter(r => r.peran === 'dt' && r.sheet_id).map(r => ({ kode: r.dt_kode, nama: r.nama_dt })) : null;
  return { mode: 'gs', peran: me.peran, scope: scope ? { kode: scope.dt_kode, nama: scope.nama_dt } : null, dts: dts, scorecard: scorecard, outlets: outlets, ps: { stores: psStores, targets: psTargets, hist: psHist }, asrt: asrt, mon: mon, ranking: ranking,
    live: computeGsLive_({ scorecard: scorecard, ps: { stores: psStores, targets: psTargets }, asrt: asrt, mon: mon, scoped: !!scope }) };
}

// ====================== KPI & SKOR GREAT SALES (satu sumber logika) ======================
const GS_BULAN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const GS_ASRT_CH = [['SPM', 'LOCAL SUPERMARKET', 'ASRT_SPM'], ['MINIS', 'LOCAL MINIS', 'ASRT_MINIS']];

/** Parser angka sama dengan browser lama: koma dibuang, parseFloat, NaN jadi null. Bukan asrtNum_. */
function gsNum_(v) { const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isNaN(n) ? null : n; }
/** '2026-11-12' -> '12 Nov 2026'. */
function gsTgl_(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m && GS_BULAN[+m[2]] ? (+m[3]) + ' ' + GS_BULAN[+m[2]] + ' ' + m[1] : String(iso || ''); }
function gsLevel_(aktual, target) {
  const a = gsNum_(aktual), t = gsNum_(target);
  if (a == null || !t) return 'amber';
  if (a >= t) return 'green';
  return a >= t * 0.8 ? 'amber' : 'red';
}
function gsSetKpi_(k, aktual, catatan) {
  k.aktual = aktual;
  k.poin = k.target ? k.bobot * Math.min(aktual / k.target, 1) : null;
  k.hilang = k.poin == null ? 0 : k.bobot - k.poin;
  k.catatan = catatan;
}

/**
 * Satu-satunya tempat KPI Great Sales dihitung dan diberi poin/level. Pure (tanpa layanan Apps Script); diuji di tests/gslive.test.mjs.
 * in_ = { scorecard, ps:{stores,targets}, asrt:{perDt,targets}, mon:{cfg,hasList,perDt,manual}, scoped }.
 * Per toko (FOP, Banded, Assortment) tidak dihitung ulang di sini: hasil monForDt_/asrtForDt_ dipakai apa adanya.
 */
function computeGsLive_(in_) {
  const scorecard = in_.scorecard || [], ps = in_.ps || {}, asrt = in_.asrt || {}, mon = in_.mon || {};
  // snapshot per tanggal: {tanggal: {kpi: baris}}
  const by = Object.create(null);
  scorecard.forEach(r => { const t = str_(r.tanggal); (by[t] = by[t] || {})[r.kpi] = r; });
  const snaps = Object.keys(by).sort().map(t => ({ tanggal: t, rows: by[t] }));
  const cur = snaps[snaps.length - 1], prev = snaps.length > 1 ? snaps[snaps.length - 2] : null;
  if (!cur) return null;

  const kp = Object.values(cur.rows).filter(r => ['SCORE', 'RANK', 'FOP_WEEK'].indexOf(r.kpi) < 0).map(r => {
    const bobot = gsNum_(r.bobot) || 0, poin = gsNum_(r.poin);
    return { kpi: r.kpi, label: r.label, target: gsNum_(r.target), aktual: gsNum_(r.aktual), bobot: bobot, poin: poin, hilang: poin == null ? 0 : bobot - poin, catatan: r.catatan };
  }).sort((a, b) => b.hilang - a.hilang);

  // Rank & %DR isian manual mingguan: entri terbaru dan sebelumnya (hanya yang punya rank).
  const man = (mon.manual || []).filter(x => gsNum_(x.rank) != null).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
  const mm = { cur: man[man.length - 1] || null, prev: man.length > 1 ? man[man.length - 2] : null };

  // PS dari upload mingguan
  let sm = null;
  const st = ps.stores || [];
  if (st.length) {
    const tg = (ps.targets || []).reduce((a, t) => ({ full: a.full + (gsNum_(t.target_full) || 0), lite: a.lite + (gsNum_(t.target_lite) || 0) }), { full: 0, lite: 0 });
    const full = st.filter(o => o.status === 'PS FULL').length, lite = st.filter(o => o.status === 'PS LITE').length;
    sm = { stores: st.length, full: full, lite: lite, perfect: full + lite, target: tg.full + tg.lite, tFull: tg.full, tLite: tg.lite, tanggal: String(st[0].tanggal) };
  }

  // Assortment per channel dari DMS Extract
  let as = null;
  const adts = (asrt.perDt || []).filter(d => !d.error);
  if (adts.length) {
    as = {};
    GS_ASRT_CH.forEach(c => {
      let lines = 0, outlets = 0, target = 0;
      adts.forEach(d => { const x = d.channels && d.channels[c[0]]; if (x) { lines += x.lines; outlets += x.outlets; } });
      (asrt.targets || []).forEach(t => { if (t.channel === c[1]) target += gsNum_(t.target_lines) || 0; });
      as[c[0]] = { lines: lines, outlets: outlets, target: target, pct: target > 0 ? lines / target : null, perOutlet: outlets ? lines / outlets : 0 };
    });
  }

  // Weekly FOP & Banded dari daftar toko monitoring
  const mdts = (mon.perDt || []).filter(d => !d.error && !d.noData && d.groups);
  const monLive = !!(mon.hasList && mdts.length);
  let ms = null;
  if (monLive) {
    ms = { bulan: '', tanggal: '', week: null, qLabel: '', qMonths: [], fop: {}, banded: {} };
    mdts.forEach(d => { if (d.tanggalData > ms.tanggal) { ms.tanggal = d.tanggalData; ms.bulan = d.bulan; ms.week = d.week; ms.qLabel = d.qLabel; ms.qMonths = d.qMonths || []; } });
    ['SPM', 'MINIS'].forEach(g => {
      const stores = [];
      mdts.forEach(d => (d.groups[g] || []).forEach(o => stores.push(o)));
      const w = stores.filter(o => o.status === 'WEEKLY').length, h = stores.filter(o => o.bHit).length;
      ms.fop[g] = { n: stores.length, weekly: w, pct: stores.length ? w / stores.length : null };
      ms.banded[g] = { n: stores.length, hit: h, pct: stores.length ? h / stores.length : null };
    });
  }

  // KPI yang dihitung ulang dari data kita, bukan angka HO
  let changed = false;
  if (sm && sm.target) {
    const k = kp.find(x => x.kpi === 'PS');
    if (k) { gsSetKpi_(k, sm.perfect / sm.target, 'Dihitung dari upload Perfect Stores ' + gsTgl_(sm.tanggal) + ': ' + sm.perfect + ' dari target ' + sm.target + ' toko perfect'); changed = true; }
  }
  if (as) GS_ASRT_CH.forEach(c => {
    const a = as[c[0]], k = kp.find(x => x.kpi === c[2]);
    if (k && a.pct != null) { gsSetKpi_(k, a.pct, 'Dihitung dari Extract DMS: ' + a.lines + ' lines dari target ' + a.target); changed = true; }
  });
  if (ms) [['FOP_SPM', 'fop', 'SPM'], ['FOP_MINIS', 'fop', 'MINIS'], ['BANDED_SPM', 'banded', 'SPM'], ['BANDED_MINIS', 'banded', 'MINIS']].forEach(c => {
    const k = kp.find(x => x.kpi === c[0]), a = ms[c[1]][c[2]];
    if (!k || a.pct == null) return;
    gsSetKpi_(k, a.pct, c[1] === 'fop' ? 'Dihitung dari Extract DMS ' + gsTgl_(ms.tanggal) + ': ' + a.weekly + ' dari ' + a.n + ' toko monitoring WEEKLY'
      : 'EVB ' + ms.qLabel + ' dari Extract DMS ' + gsTgl_(ms.tanggal) + ': ' + a.hit + ' dari ' + a.n + ' toko tercapai');
    changed = true;
  });
  const dr = kp.find(x => x.kpi === 'DR');
  if (dr) {
    dr.weekly = true;
    if (mm.cur && gsNum_(mm.cur.dr) != null) { gsSetKpi_(dr, gsNum_(mm.cur.dr), 'Isian manual ' + gsTgl_(mm.cur.tanggal)); changed = true; }
    else dr.catatan = (dr.catatan ? dr.catatan + ' · ' : '') + 'belum diisi di tool upload, memakai angka file';
  }
  if (changed) kp.sort((a, b) => b.hilang - a.hilang);
  kp.forEach(k => { k.level = gsLevel_(k.aktual, k.target); });

  const score = changed ? kp.reduce((a, x) => a + (x.poin || 0), 0) : null;
  const scoreHo = gsNum_(cur.rows.SCORE && cur.rows.SCORE.aktual);
  const recalculated = score != null && !in_.scoped;
  const fw = cur.rows.FOP_WEEK;
  return {
    tanggal: cur.tanggal,
    kpis: kp,
    score: score,
    scoreShown: recalculated ? score : scoreHo,
    recalculated: recalculated,
    rank: mm.cur ? gsNum_(mm.cur.rank) : gsNum_(cur.rows.RANK && cur.rows.RANK.aktual),
    prevRank: mm.cur ? (mm.prev ? gsNum_(mm.prev.rank) : null) : (prev ? gsNum_(prev.rows.RANK && prev.rows.RANK.aktual) : null),
    fopWeek: fw && fw.aktual !== undefined && fw.aktual !== null ? fw.aktual : '',
    history: snaps.map(s => ({ tanggal: s.tanggal, rank: s.rows.RANK ? s.rows.RANK.aktual : null, score: s.rows.SCORE ? (gsNum_(s.rows.SCORE.aktual) || 0) : null })),
    summary: { ps: sm, asrt: as, mon: ms },
    monLive: monLive,
  };
}

// ====================== ASSORTMENT PER CHANNEL (dari DMS Extract) ======================
// Satu "line" = satu base pack (LEVEL-9 di MASTER_PRODUK) yang terbeli satu toko dalam bulan data.
// Dihitung kalau qty bersih (pembelian dikurangi retur) bulan itu minimal ASRT_MOQ pcs. Base pack yang sama
// tidak dihitung dua kali di toko yang sama, jadi assortment hanya naik kalau toko membeli base pack baru.
// Channel toko dari OUTLET_MASTER (Outlet Type Desc). Toko di extract yang tidak ada di OUTLET_MASTER dilaporkan.

const ASRT_MOQ = 3;
const ASRT_TARGET_TAB = 'GS_ASRT_TARGET';
const ASRT_CH = { SPM: 'LOCAL SUPERMARKET', MINIS: 'LOCAL MINIS' };

function asrtChannelOf_(typeDesc) {
  const t = String(typeDesc || '').toUpperCase();
  if (t.indexOf('SUPERMARKET') >= 0 || /\bSPM\b/.test(t)) return 'SPM';
  if (t.indexOf('MINIS') >= 0) return 'MINIS';
  return t ? 'LAIN' : '';
}

// ====================== Banded dan FOP dari referensi sendiri (rancangan 2026-12-13) ======================
// Toko dan daftar basepack Banded dibentuk dari OUTLET_MASTER + SKU_KPI per DT, bukan dari data HO bulanan.

function rankColIdx_(hdr, alts) {
  const h = (hdr || []).map(x => String(x).replace(/\s+/g, ' ').trim().toLowerCase());
  for (let i = 0; i < alts.length; i++) { const k = h.indexOf(alts[i].toLowerCase()); if (k >= 0) return k; }
  return -1;
}

/**
 * Pure. Toko aktif grup SPM/MINIS satu DT, tiap toko dengan daftar basepack Banded-nya.
 * in_ = { outletMaster, skuKpi (array 2D, baris 1 header), produk (MASTER_PRODUK, opsional), cfg, dtKode, tanggal 'YYYY-MM-DD' }
 * Kolom LEVEL-9 di SKU_KPI boleh berisi LEVEL-9, barcode produk, atau barcode parent (dipetakan lewat produk, urutan sama dengan halaman: LEVEL-9 dikenal, barcode produk, barcode parent).
 * return { stores: [{ o, g: 'SPM'|'MINIS', pilihan, bp: [basepack] }], alasan: ['daftar_banded_kosong'|'tanpa_toko_pilihan'] }
 * pilihan = nilai kolom Remark (bila ada, kalau tidak Banner Desc) cocok dengan cfg.remark_spm / remark_minis.
 * Daftar bp: baris BANDED yang channel-nya persis sub-type toko; kalau tidak ada, persis Outlet Type; kalau tidak ada,
 * baris yang channel-nya berdiri untuk grup toko (asrtChannelOf_). Baris dengan berlaku_sd < tanggal dilewati.
 */
function rankStoresFromRef_(in_) {
  const om = in_.outletMaster || [], kpi = in_.skuKpi || [], cfg = in_.cfg || {}, dtKode = in_.dtKode, tanggal = in_.tanggal || '';
  const up = v => String(v === null || v === undefined ? '' : v).trim().toUpperCase();
  const alasan = [], stores = [];
  const rows = [], kenal = Object.create(null), bc2bp = Object.create(null), pbc2bp = Object.create(null);
  const pr = in_.produk || [];
  if (pr.length) {
    const pB = rankColIdx_(pr[0], ['LEVEL-9']), pBc = rankColIdx_(pr[0], ['barcode']), pPb = rankColIdx_(pr[0], ['parent_barcode']);
    if (pB >= 0) pr.slice(1).forEach(r => {
      const bp = String(r[pB] === undefined ? '' : r[pB]).trim(); if (!bp) return;
      kenal[bp] = true;
      const bc = pBc >= 0 ? String(r[pBc] === undefined ? '' : r[pBc]).trim() : '', pb = pPb >= 0 ? String(r[pPb] === undefined ? '' : r[pPb]).trim() : '';
      if (bc && !bc2bp[bc]) bc2bp[bc] = bp;
      if (pb) { const l = pbc2bp[pb] = pbc2bp[pb] || []; if (l.indexOf(bp) < 0) l.push(bp); }
    });
  }
  const resolveBp = v => kenal[v] ? [v] : bc2bp[v] ? [bc2bp[v]] : pbc2bp[v] ? pbc2bp[v] : [v];
  if (kpi.length) {
    const j = rankColIdx_(kpi[0], ['jenis']), c = rankColIdx_(kpi[0], ['channel']), b = rankColIdx_(kpi[0], ['LEVEL-9', 'basepack']), d = rankColIdx_(kpi[0], ['berlaku_sd', 'berlaku s/d']);
    if (j >= 0 && c >= 0 && b >= 0) kpi.slice(1).forEach(r => {
      if (up(r[j]) !== 'BANDED') return;
      const bp = String(r[b] === undefined ? '' : r[b]).trim(), ch = up(r[c]); if (!bp || !ch) return;
      const sd = d >= 0 ? asrtIso_(r[d]) : '';
      if (sd && tanggal && sd < tanggal) return;
      resolveBp(bp).forEach(x => rows.push({ ch: ch, grp: asrtChannelOf_(ch), bp: x }));
    });
  }
  if (!rows.length) alasan.push('daftar_banded_kosong');
  if (om.length) {
    const cC = rankColIdx_(om[0], ['Outlet Code']), cT = rankColIdx_(om[0], ['Outlet Type Desc']), cS = rankColIdx_(om[0], ['Outlet sub-Type Description', 'Outlet Sub-Type Description', 'Outlet Sub Type Desc']),
      cA = rankColIdx_(om[0], ['Active']);
    let cR = rankColIdx_(om[0], ['Remark']); if (cR < 0) cR = rankColIdx_(om[0], ['Banner Desc']);
    const remarkOf = { SPM: monList_(cfg.remark_spm), MINIS: monList_(cfg.remark_minis) };
    const cache = Object.create(null);
    if (cC >= 0 && cT >= 0) om.slice(1).forEach(r => {
      let o = String(r[cC] === undefined ? '' : r[cC]).trim(); if (!o) return;
      if (dtKode && o.indexOf(dtKode) === 0 && o.length > dtKode.length) o = o.slice(dtKode.length);
      if (cA >= 0 && ['ACTIVE', 'Y', 'YES', '1', 'TRUE'].indexOf(up(r[cA])) < 0) return;
      const grp = asrtChannelOf_(r[cT]); if (grp !== 'SPM' && grp !== 'MINIS') return;
      const type = up(r[cT]), sub = cS >= 0 ? up(r[cS]) : '', key = grp + '|' + type + '|' + sub;
      if (!cache[key]) {
        let pick = sub ? rows.filter(x => x.ch === sub) : [];
        if (!pick.length) pick = rows.filter(x => x.ch === type);
        if (!pick.length) pick = rows.filter(x => x.grp === grp);
        const seen = Object.create(null);
        cache[key] = pick.filter(x => !seen[x.bp] && (seen[x.bp] = true)).map(x => x.bp);
      }
      const rm = cR >= 0 ? up(r[cR]) : '';
      stores.push({ o: o, g: grp, pilihan: !!rm && remarkOf[grp].indexOf(rm) >= 0, bp: cache[key].slice() });
    });
  }
  if (!stores.some(s => s.pilihan)) alasan.push('tanpa_toko_pilihan');
  return { stores: stores, alasan: alasan };
}

/**
 * Pure. Basepack yang sudah dibeli tiap toko di bulan-bulan sebelum bulan data dalam kuartal yang sama (dari TREND_OUTLET:
 * outlet | bulan | sku, SKU dipisah koma). Bulan data sendiri diambil dari extract, jadi tidak dibaca di sini.
 * return { prior: { outlet: { basepack: true } }, lengkap } ; lengkap = setiap bulan kuartal sebelum bulan data ada di trend.
 */
function rankPriorFromTrend_(in_) {
  const bulan = in_.bulan, dtKode = in_.dtKode, tr = in_.trend || [], produk = in_.produk || [];
  const sku2bp = Object.create(null);
  if (produk.length) {
    const pS = rankColIdx_(produk[0], ['SKUCode']), pB = rankColIdx_(produk[0], ['LEVEL-9']);
    if (pS >= 0 && pB >= 0) produk.slice(1).forEach(r => { const a = String(r[pS]).trim(), b = String(r[pB]).trim(); if (a && b) sku2bp[a] = b; });
  }
  const prior = Object.create(null), ada = Object.create(null);
  if (tr.length) {
    const cO = rankColIdx_(tr[0], ['outlet']), cB = rankColIdx_(tr[0], ['bulan']), cK = rankColIdx_(tr[0], ['sku']);
    if (cO >= 0 && cB >= 0 && cK >= 0) tr.slice(1).forEach(r => {
      const p = String(r[cB]).trim().slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(p) || p >= bulan || monQuarter_(p) !== monQuarter_(bulan)) return;
      ada[p] = true;
      let o = String(r[cO]).trim(); if (!o) return;
      if (dtKode && o.indexOf(dtKode) === 0 && o.length > dtKode.length) o = o.slice(dtKode.length);
      String(r[cK] === undefined ? '' : r[cK]).split(',').forEach(k => { const bp = sku2bp[k.trim()]; if (bp) { prior[o] = prior[o] || {}; prior[o][bp] = true; } });
    });
  }
  const y = +bulan.slice(0, 4), m = +bulan.slice(5, 7), q0 = Math.floor((m - 1) / 3) * 3 + 1;
  let lengkap = true;
  for (let k = q0; k < m; k++) if (!ada[y + '-' + (k < 10 ? '0' : '') + k]) lengkap = false;
  return { prior: prior, lengkap: lengkap };
}

/** 'dd/MM/yyyy' atau 'yyyy-MM-dd' -> 'yyyy-MM-dd' ('' kalau tidak terbaca). */
function asrtIso_(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  let iso = '';
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) iso = m[1] + '-' + m[2] + '-' + m[3];
  else { m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); if (m) iso = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
  return validDay_(iso) ? iso : '';   // bulan di luar 1-12 atau hari di luar 1-31 = bukan tanggal (T-02)
}

function asrtNum_(v) {
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v === null || v === undefined ? '' : v).replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
}

/**
 * Pure. dms / produk / outletMaster = array 2D (baris 1 = header). Hasil:
 * {bulan, tanggalData, channels:{SPM|MINIS|LAIN:{outlets, lines, perOutlet, low:[...]}}, unmapped:[...]}.
 * outlets = toko yang transaksi di bulan data (qty bersih positif), lines = jumlah (toko x base pack) yang tercapai.
 */
function computeAsrt_(dms, produk, outletMaster, dtKode, moq) {
  const need = moq || ASRT_MOQ;
  const col = (hdr, alts) => { const h = hdr.map(x => String(x).replace(/\s+/g, ' ').trim().toLowerCase()); for (let i = 0; i < alts.length; i++) { const k = h.indexOf(alts[i].toLowerCase()); if (k >= 0) return k; } return -1; };
  const sku2bp = Object.create(null);
  if (produk.length) {
    const cS = col(produk[0], ['SKUCode']), cB = col(produk[0], ['LEVEL-9']);
    if (cS >= 0 && cB >= 0) produk.slice(1).forEach(r => { const a = String(r[cS]).trim(), b = String(r[cB]).trim(); if (a && b) sku2bp[a] = b; });
  }
  const chOf = Object.create(null), nameOf = Object.create(null), registered = Object.create(null);
  let masterRows = 0;
  if (outletMaster.length) {
    const h = outletMaster[0], cC = col(h, ['Outlet Code']), cN = col(h, ['Outlet Name']), cT = col(h, ['Outlet Type Desc']);
    outletMaster.slice(1).forEach(r => {
      let c = String(r[cC] === undefined ? '' : r[cC]).trim(); if (!c) return;
      if (dtKode && c.indexOf(dtKode) === 0 && c.length > dtKode.length) c = c.slice(dtKode.length);
      chOf[c] = asrtChannelOf_(r[cT]); nameOf[c] = String(r[cN] === undefined ? '' : r[cN]).trim();
      masterRows++;
      if (chOf[c]) registered[chOf[c]] = (registered[chOf[c]] || 0) + 1;
    });
  }
  const out = { bulan: '', tanggalData: '', channels: { SPM: null, MINIS: null, LAIN: null }, unmapped: [], noProduk: 0, rows: 0, masterRows: masterRows };
  if (!dms.length) return out;
  const cO = col(dms[0], ['Outlet', 'Kode Outlet Bersih']), cON = col(dms[0], ['Outlet Name', 'OutletName']), cK = col(dms[0], ['SKUCode', 'SKU Code']),
    cQ = col(dms[0], ['TotalQuantity(PCS)', 'TotalQuantity (PCS)']), cD = col(dms[0], ['INVDate', 'InvDate', 'Tanggal']), cG = col(dms[0], ['GSV']), cS = col(dms[0], ['Salesman', 'DSR Code (Hygiene)']);
  if (cO < 0 || cK < 0 || cQ < 0) return out;
  const body = dms.slice(1);
  let maxIso = '';
  body.forEach(r => { const d = cD >= 0 ? asrtIso_(r[cD]) : ''; if (d > maxIso) maxIso = d; });
  const bulan = maxIso.slice(0, 7);
  out.bulan = bulan; out.tanggalData = maxIso;
  const net = Object.create(null), seen = Object.create(null), gsv = Object.create(null);
  body.forEach(r => {
    const d = cD >= 0 ? asrtIso_(r[cD]) : '';
    if (bulan && d && d.slice(0, 7) !== bulan) return; // hanya bulan data terbaru
    const o = String(r[cO]).trim(); if (!o) return;
    out.rows++;
    const nm = cON >= 0 ? String(r[cON]).trim() : '';
    const rec = seen[o] = seen[o] || { nama: nm, sm: cS >= 0 ? String(r[cS]).trim() : '', gsv: 0, last: '' };
    if (!rec.nama) rec.nama = nm;
    if (cG >= 0) rec.gsv += asrtNum_(r[cG]);
    if (d > rec.last) rec.last = d;
    const bp = sku2bp[String(r[cK]).trim()];
    if (!bp) { out.noProduk++; return; }
    const k = o + '|' + bp;
    net[k] = (net[k] || 0) + asrtNum_(r[cQ]);
  });
  const lines = Object.create(null), active = Object.create(null);
  Object.keys(net).forEach(k => {
    const o = k.slice(0, k.indexOf('|'));
    if (net[k] > 0) active[o] = true;
    if (net[k] >= need) lines[o] = (lines[o] || 0) + 1;
  });
  const agg = Object.create(null);
  Object.keys(seen).forEach(o => {
    const ch = chOf[o];
    if (ch === undefined) { out.unmapped.push({ outlet: o, nama: seen[o].nama, salesman: seen[o].sm, gsv: Math.round(seen[o].gsv), terakhir: seen[o].last, lines: lines[o] || 0 }); return; }
    if (!ch) return;
    const a = agg[ch] = agg[ch] || { outlets: 0, lines: 0, list: [] };
    if (!active[o]) return;
    a.outlets++; a.lines += lines[o] || 0;
    a.list.push({ outlet: o, nama: nameOf[o] || seen[o].nama, lines: lines[o] || 0 });
  });
  Object.keys(agg).forEach(ch => {
    const a = agg[ch];
    a.list.sort((x, y) => x.lines - y.lines);
    out.channels[ch] = { outlets: a.outlets, lines: a.lines, perOutlet: a.outlets ? a.lines / a.outlets : 0, low: a.list.slice(0, 10), registered: registered[ch] || 0 };
  });
  Object.keys(registered).forEach(ch => { if (!out.channels[ch]) out.channels[ch] = { outlets: 0, lines: 0, perOutlet: 0, low: [], registered: registered[ch] }; });
  out.unmapped.sort((x, y) => y.gsv - x.gsv);
  return out;
}

function readAsrtTargets_(ss) {
  const sh = ss.getSheetByName(ASRT_TARGET_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().filter(r => String(r[0]).trim()).map(r => ({
    dist_kode: String(r[0]).trim(), dist_nama: String(r[1]).trim(), channel: String(r[2]).trim(), target_lines: asrtNum_(r[3]),
  }));
}

const ASRT_TREND_TAB = 'GS_TREND_ASRT';
const ASRT_BASE_FROM = '2025-10', ASRT_BASE_TO = '2025-12';

/** Baca GS_TREND_ASRT (dist_kode | outlet_kode | periode | lines). Tab tidak ada atau kosong = []. */
function readTrendAsrt_(ss) {
  const sh = ss.getSheetByName(ASRT_TREND_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().filter(r => String(r[0]).trim() && String(r[1]).trim()).map(r => ({
    dist_kode: String(r[0]).trim(), outlet_kode: String(r[1]).trim(), periode: String(r[2]).trim().slice(0, 7), lines: asrtNum_(r[3]),
  }));
}

/** Pure. Baseline per toko = rata-rata lines bulan yang ADA barisnya di rentang [from, to]. -> { 'dist|outlet': {baseline, bulan} }. */
function asrtBaseline_(trendRows, from, to) {
  const lo = from || ASRT_BASE_FROM, hi = to || ASRT_BASE_TO, acc = Object.create(null);
  (trendRows || []).forEach(r => {
    if (r.periode < lo || r.periode > hi) return;
    const k = r.dist_kode + '|' + r.outlet_kode, a = acc[k] = acc[k] || { sum: 0, per: {} };
    if (a.per[r.periode]) return; // satu baris per bulan; duplikat diabaikan
    a.per[r.periode] = 1; a.sum += r.lines;
  });
  const out = {};
  Object.keys(acc).forEach(k => { const n = Object.keys(acc[k].per).length; out[k] = { baseline: acc[k].sum / n, bulan: n }; });
  return out;
}

/** Pure. Target per toko = baseline x (1 + growth), hanya toko dengan baseline > 0. */
function asrtTargetPerToko_(baselineMap, growth) {
  const g = typeof growth === 'number' ? growth : GS_CFG_DEFAULT.asrt_growth, out = Object.create(null);
  Object.keys(baselineMap || {}).forEach(k => { if (baselineMap[k].baseline > 0) out[k] = baselineMap[k].baseline * (1 + g); });
  return out;
}

/** Pure. Skor Assortment untuk sekumpulan toko. Hanya toko bertarget masuk target/aktual; tanpa pembatas per toko. */
function asrtScoreForStores_(storeKeys, linesByStore, targetMap) {
  const res = { target: 0, aktual: 0, tokoTarget: 0, tokoNaik: 0, tanpaBaseline: 0, pct: null };
  (storeKeys || []).forEach(k => {
    if (!(k in targetMap)) { res.tanpaBaseline++; return; }
    const l = linesByStore[k] || 0;
    res.target += targetMap[k]; res.aktual += l; res.tokoTarget++;
    if (l >= targetMap[k]) res.tokoNaik++;
  });
  res.pct = res.target > 0 ? res.aktual / res.target : null;
  return res;
}

/** Baseline + target dari tab tren. Tab kosong/tidak ada -> { aktif:false }. */
function asrtTrendInfo_(ss, growth) {
  const base = asrtBaseline_(readTrendAsrt_(ss));
  if (!Object.keys(base).length) return { aktif: false };
  return { aktif: true, baseline: base, target: asrtTargetPerToko_(base, growth) };
}

/** Assortment satu DT (cache 5 menit). MASTER_PRODUK dibaca penuh karena payload hanya memuat SKU yang dipakai norms/fokus. */
function asrtForDt_(r) {
  const payload = getPayload_(r.sheet_id);
  const key = 'asrt_v2_' + r.sheet_id + '_' + payload.builtAt;
  const hit = cacheGet_(key);
  if (hit) return hit;
  const ss = SpreadsheetApp.openById(r.sheet_id);
  const sh = ss.getSheetByName('MASTER_PRODUK');
  const produk = sh ? sh.getDataRange().getValues() : [];
  const res = computeAsrt_(payload.tabs.DMS_EXTRACT || [], produk, payload.tabs.OUTLET_MASTER || [], r.dt_kode, ASRT_MOQ);
  res.dist_kode = r.dt_kode; res.dist_nama = r.nama_dt;
  cachePut_(key, res);
  return res;
}

// ====================== RANKING SALES PER BU (FOP, Banded, Assortment) ======================
// Tiga papan peringkat terpisah per BU (Sub_division DMS), tanpa skor gabungan. Toko diatribusikan ke salesman yang
// qty bersih BU itu terbanyak di bulan data (seri: kode lebih kecil). computeSalesRank_ menghitung per salesman satu DT,
// rankSales_ menyusun papan dari banyak DT. Aturan FOP/Banded/Assortment sama dengan computeMon_/computeAsrt_,
// hanya dibatasi ke BU yang bersangkutan.

const RANK_BU = [['FOODS', 'Foods'], ['HOME CARE', 'Home Care'], ['PERSONAL CARE', 'Personal Care'], ['BEAUTY & WELLBEING', 'Beauty & Wellbeing']];

/** Nama BU dirapikan (huruf besar, spasi tunggal); '' kalau bukan salah satu dari empat BU. */
function rankBuOf_(v) {
  const s = String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase();
  return RANK_BU.some(b => b[0] === s) ? s : '';
}

/** Kode salesman DMS tanpa nol di depan ('021' -> '21'), sama dengan kodeOf di assets/app.js untuk kode angka. */
function rankSmCode_(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  return /^\d+$/.test(s) ? String(parseInt(s, 10)) : s;
}

/** true kalau kode a lebih kecil dari b (angka dibandingkan sebagai angka). */
function rankCodeLess_(a, b) {
  return /^\d+$/.test(a) && /^\d+$/.test(b) ? +a < +b : a < b;
}

/**
 * Pure. Peringkat salesman per BU untuk Weekly FOP, Banded, Assortment, satu DT, bulan data terbaru.
 * in_ = { dms, produk, outletMaster, dsr, stores, bandedSku, cfg, hist, dtKode, moq }
 *   dms, produk, outletMaster, dsr = array 2D (baris 1 header) seperti tab Sheet DT
 *   stores = [{o, g:'SPM'|'MINIS', bp:[basepack Banded toko itu]}] dari rankStoresFromRef_ (sudah disaring varian);
 *   prior = { outlet: { basepack: true } } dari rankPriorFromTrend_; cfg = GS_CONFIG (banded_spm, banded_minis, fop_weekly)
 * return { bulan, tanggalData,
 *   bu: { '<BU>': { label, sales: [{ kode, nama, tokoFop, fop:{n,weekly,pct,spmN,spmWeekly}, tokoBanded, banded:{n,hit,pct}, tokoAsrt, asrt:{toko,lines,perToko} }],
 *                   belumTransaksi } },
 *   catatan: { bandedTanpaBu, salesTanpaNama } }
 */
function computeSalesRank_(in_) {
  const col = (hdr, alts) => { const h = hdr.map(x => String(x).replace(/\s+/g, ' ').trim().toLowerCase()); for (let i = 0; i < alts.length; i++) { const k = h.indexOf(alts[i].toLowerCase()); if (k >= 0) return k; } return -1; };
  const dms = in_.dms || [], produk = in_.produk || [], outletMaster = in_.outletMaster || [], dsr = in_.dsr || [];
  const stores = in_.stores || [], prior = in_.prior || {}, cfg = in_.cfg || {};
  const moq = in_.moq || ASRT_MOQ, dtKode = in_.dtKode;
  const out = { bulan: '', tanggalData: '', bu: {}, catatan: { bandedTanpaBu: 0, salesTanpaNama: 0 }, total: { stores: [], names: {}, inactive: {} } };
  if (!dms.length) return out;
  const cO = col(dms[0], ['Outlet', 'Kode Outlet Bersih']), cK = col(dms[0], ['SKUCode', 'SKU Code']), cQ = col(dms[0], ['TotalQuantity(PCS)', 'TotalQuantity (PCS)']),
    cD = col(dms[0], ['INVDate', 'InvDate', 'Tanggal']), cS = col(dms[0], ['Salesman', 'DSR Code (Hygiene)']), cB = col(dms[0], ['Sub_division']);
  if (cO < 0 || cQ < 0 || cD < 0 || cS < 0 || cB < 0) return out;
  const body = dms.slice(1);
  let maxIso = '';
  body.forEach(r => { const d = asrtIso_(r[cD]); if (d > maxIso) maxIso = d; });
  if (!maxIso) return out;
  const bulan = maxIso.slice(0, 7);
  out.bulan = bulan; out.tanggalData = maxIso;

  // MASTER_PRODUK: basepack dan BU per SKU
  const sku2bp = Object.create(null), sku2bu = Object.create(null);
  if (produk.length) {
    const pS = col(produk[0], ['SKUCode']), pB = col(produk[0], ['LEVEL-9']), pU = col(produk[0], ['BU']);
    produk.slice(1).forEach(r => {
      const a = pS >= 0 ? String(r[pS]).trim() : ''; if (!a) return;
      const b = pB >= 0 ? String(r[pB]).trim() : ''; if (b) sku2bp[a] = b;
      const u = pU >= 0 ? rankBuOf_(r[pU]) : ''; if (u) sku2bu[a] = u;
    });
  }
  // Identitas salesman: nama dari tab DSR, channel '-' = nonaktif
  const nameOf = Object.create(null), inactive = Object.create(null);
  if (dsr.length) {
    const dK = col(dsr[0], ['kode_dsr']), dN = col(dsr[0], ['nama_dsr']), dC = col(dsr[0], ['channel']);
    dsr.slice(1).forEach(r => {
      const k = dK >= 0 ? rankSmCode_(r[dK]) : ''; if (!k) return;
      if (dN >= 0 && String(r[dN]).trim()) nameOf[k] = String(r[dN]).trim();
      if (dC >= 0 && String(r[dC]).trim() === '-') inactive[k] = true;
    });
  }
  // Channel toko dari OUTLET_MASTER (kode berawalan kode DT dipotong, seperti computeAsrt_)
  const chOf = Object.create(null);
  if (outletMaster.length) {
    const cC = col(outletMaster[0], ['Outlet Code']), cT = col(outletMaster[0], ['Outlet Type Desc']);
    if (cC >= 0) outletMaster.slice(1).forEach(r => {
      let c = String(r[cC] === undefined ? '' : r[cC]).trim(); if (!c) return;
      if (dtKode && c.indexOf(dtKode) === 0 && c.length > dtKode.length) c = c.slice(dtKode.length);
      chOf[c] = asrtChannelOf_(cT >= 0 ? r[cT] : '');
    });
  }
  // Toko yang dihitung: sudah ditentukan pemanggil (rankStoresFromRef_). Daftar basepack Banded melekat di tiap toko.
  const monitored = stores.map(x => ({ o: String(x.o).trim(), g: x.g, bp: x.bp || [] }));

  // Satu putaran baris DMS bulan data
  const att = Object.create(null), wk = Object.create(null), bpNet = Object.create(null);
  const attAll = Object.create(null), wkAll = Object.create(null), bpAll = Object.create(null);   // gabungan semua BU, untuk skor total DSR (plan 022)
  const add = (root, a, b, c, q) => { const x = root[a] = root[a] || {}, y = x[b] = x[b] || {}; y[c] = (y[c] || 0) + q; };
  body.forEach(r => {
    const d = asrtIso_(r[cD]); if (!d || d.slice(0, 7) !== bulan) return;
    const o = String(r[cO]).trim(); if (!o) return;
    const q = asrtNum_(r[cQ]), k = cK >= 0 ? String(r[cK]).trim() : '';
    const smAll = rankSmCode_(r[cS]);
    if (smAll) { const y = attAll[o] = attAll[o] || {}; y[smAll] = (y[smAll] || 0) + q; }
    { const y = wkAll[o] = wkAll[o] || {}, w = monIsoWeek_(d); y[w] = (y[w] || 0) + q; }
    if (k && sku2bp[k]) { const y = bpAll[o] = bpAll[o] || {}; y[sku2bp[k]] = (y[sku2bp[k]] || 0) + q; }
    const bu = rankBuOf_(r[cB]); if (!bu) return;
    const sm = rankSmCode_(r[cS]);
    if (sm) add(att, bu, o, sm, q);
    add(wk, bu, o, monIsoWeek_(d), q);
    if (k && sku2bp[k]) add(bpNet, bu, o, sku2bp[k], q);
  });

  const need = Math.max(1, Math.round(cfg.fop_weekly || 3));
  // BU sebuah basepack = BU SKU pertama yang memetakannya (MASTER_PRODUK)
  const bp2bu = Object.create(null); Object.keys(sku2bp).forEach(k => { if (sku2bu[k] && !bp2bu[sku2bp[k]]) bp2bu[sku2bp[k]] = sku2bu[k]; });
  const tanpaBu = Object.create(null); monitored.forEach(m => m.bp.forEach(b => { if (!bp2bu[b]) tanpaBu[b] = true; }));
  out.catatan.bandedTanpaBu = Object.keys(tanpaBu).length;
  out.catatan.tokoTanpaDaftar = monitored.filter(m => !m.bp.length).length;
  const namedSeen = Object.create(null);

  RANK_BU.forEach(def => {
    const bu = def[0];
    if (!att[bu]) return;
    // atribusi: qty bersih terbanyak (harus positif), seri -> kode lebih kecil
    const owner = Object.create(null);
    Object.keys(att[bu]).forEach(o => {
      let best = '', bq = 0;
      Object.keys(att[bu][o]).forEach(sm => { const q = att[bu][o][sm]; if (q > bq || (q === bq && q > 0 && rankCodeLess_(sm, best))) { best = sm; bq = q; } });
      if (best) owner[o] = best;
    });
    const sales = Object.create(null);
    const entry = sm => sales[sm] = sales[sm] || { kode: sm, nama: nameOf[sm] || sm, tokoFop: 0, fop: { n: 0, weekly: 0, pct: null, spmN: 0, spmWeekly: 0 }, tokoBanded: 0, banded: { n: 0, hit: 0, pct: null }, tokoAsrt: 0, asrt: { toko: 0, lines: 0, perToko: 0 } };
    let belum = 0;
    monitored.forEach(m => {
      const sm = owner[m.o]; if (!sm) { belum++; return; }
      const e = entry(sm);
      // FOP: minggu ISO dari baris BU ini dengan qty bersih positif
      const ws = Object.keys((wk[bu] && wk[bu][m.o]) || {}).filter(w => wk[bu][m.o][w] > 0).length;
      e.tokoFop++; e.fop.n++;
      if (m.g === 'SPM') e.fop.spmN++;
      if (ws >= need) { e.fop.weekly++; if (m.g === 'SPM') e.fop.spmWeekly++; }
      // Banded: hanya basepack banded BU ini dari daftar toko; terbeli = qty bersih bulan data > 0 atau ada di riwayat kuartal
      const list = m.bp.filter(b => bp2bu[b] === bu);
      if (!list.length) return;
      const bought = list.filter(b => ((bpAll[m.o] || {})[b] || 0) > 0 || (prior[m.o] && prior[m.o][b])).length;
      const thr = m.g === 'SPM' ? cfg.banded_spm : cfg.banded_minis;
      e.tokoBanded++; e.banded.n++;
      if (Math.round(bought / list.length * 1000) / 1000 >= thr) e.banded.hit++;
    });
    // Assortment: toko SPM/MINIS di OUTLET_MASTER, aktif = ada basepack BU ini dengan qty bersih positif
    Object.keys(owner).forEach(o => {
      if (chOf[o] !== 'SPM' && chOf[o] !== 'MINIS') return;
      const bps = (bpNet[bu] && bpNet[bu][o]) || {}, keys = Object.keys(bps);
      if (!keys.some(b => bps[b] > 0)) return;
      const e = entry(owner[o]);
      e.tokoAsrt++; e.asrt.toko++; e.asrt.lines += keys.filter(b => bps[b] >= moq).length;
    });
    const list = Object.keys(sales).filter(sm => !inactive[sm]).sort((a, b) => (rankCodeLess_(a, b) ? -1 : 1)).map(sm => {
      const e = sales[sm];
      e.fop.pct = e.fop.n ? e.fop.weekly / e.fop.n : null;
      e.banded.pct = e.banded.n ? e.banded.hit / e.banded.n : null;
      e.asrt.perToko = e.asrt.toko ? e.asrt.lines / e.asrt.toko : 0;
      if (!nameOf[sm]) namedSeen[sm] = true;
      return e;
    });
    out.bu[bu] = { label: def[1], sales: list, belumTransaksi: belum };
  });
  out.catatan.salesTanpaNama = Object.keys(namedSeen).length;

  // Atribusi TOTAL (semua BU digabung): salesman dengan qty bersih total terbanyak (seri: kode lebih kecil).
  // Per toko dikeluarkan hanya angka ringkas; PS dan target Assortment ditempel kemudian oleh computeDsrTotals_.
  const grpOf = Object.create(null), bpOf = Object.create(null); monitored.forEach(m => { grpOf[m.o] = m.g; bpOf[m.o] = m.bp; });
  Object.keys(attAll).forEach(o => {
    let best = '', bq = 0;
    Object.keys(attAll[o]).forEach(sm => { const q = attAll[o][sm]; if (q > bq || (q === bq && q > 0 && rankCodeLess_(sm, best))) { best = sm; bq = q; } });
    if (!best) return;
    const g = grpOf[o] || '';
    const wks = Object.keys(wkAll[o] || {}).filter(w => wkAll[o][w] > 0).length;
    let bh = null;
    if (g) {
      const list = bpOf[o] || [];
      if (list.length) {
        const bought = list.filter(b => ((bpAll[o] || {})[b] || 0) > 0 || (prior[o] && prior[o][b])).length;
        const thr = g === 'SPM' ? cfg.banded_spm : cfg.banded_minis;
        bh = Math.round(bought / list.length * 1000) / 1000 >= thr ? 1 : 0;
      }
    }
    const bps = bpAll[o] || {}, bk = Object.keys(bps);
    const ln = bk.some(b => bps[b] > 0) ? bk.filter(b => bps[b] >= moq).length : 0;
    out.total.stores.push({ o: o, sm: best, g: g, wk: wks, bh: bh, ln: ln });
    out.total.names[best] = nameOf[best] || best;
    if (inactive[best]) out.total.inactive[best] = true;
  });
  return out;
}

/**
 * Pure. perDt = array keluaran computeSalesRank_ (masing-masing boleh membawa dist_kode/dist_nama; yang punya `error` dilewati).
 * Salesman satu DT tidak digabung dengan DT lain (tiap baris papan membawa dt_kode). Hasil:
 * { bulan, tanggalData, minToko, catatan, bu: { '<BU>': { label, fop:[...], banded:[...], asrt:[...], belumCukup:{fop,banded,asrt}, belumTransaksi } } }
 * Baris papan: { rank, kode, nama, dt_kode, dt_nama, n, nilai, ... } (FOP: weekly, spm:{weekly,n}; Banded: hit; Assortment: lines, toko).
 * Urut: nilai menurun, lalu jumlah toko menurun, lalu nama. Seri nilai berbagi peringkat (1, 2, 2, 4).
 * Salesman dengan n < minToko tidak diberi peringkat (masuk belumCukup). n = 0 tidak ditampilkan di KPI itu.
 */
function rankSales_(perDt, minToko) {
  const min = typeof minToko === 'number' && !isNaN(minToko) ? minToko : 5;
  const out = { bulan: '', tanggalData: '', minToko: min, catatan: { bandedTanpaBu: 0, salesTanpaNama: 0 }, bu: {} };
  const pick = {
    fop: s => ({ n: s.tokoFop, nilai: s.fop.pct, ex: { weekly: s.fop.weekly, spm: { weekly: s.fop.spmWeekly, n: s.fop.spmN } } }),
    banded: s => ({ n: s.tokoBanded, nilai: s.banded.pct, ex: { hit: s.banded.hit } }),
    asrt: s => ({ n: s.tokoAsrt, nilai: s.asrt.perToko, ex: { lines: s.asrt.lines, toko: s.asrt.toko } }),
  };
  const raw = Object.create(null);
  (perDt || []).forEach(d => {
    if (!d || d.error || !d.bu) return;
    if (d.tanggalData > out.tanggalData) { out.tanggalData = d.tanggalData; out.bulan = d.bulan; }
    out.catatan.bandedTanpaBu = Math.max(out.catatan.bandedTanpaBu, (d.catatan && d.catatan.bandedTanpaBu) || 0);
    out.catatan.salesTanpaNama += (d.catatan && d.catatan.salesTanpaNama) || 0;
    RANK_BU.forEach(def => {
      const b = d.bu[def[0]]; if (!b) return;
      const t = raw[def[0]] = raw[def[0]] || { label: def[1], rows: { fop: [], banded: [], asrt: [] }, belumTransaksi: 0 };
      t.belumTransaksi += b.belumTransaksi || 0;
      b.sales.forEach(s => Object.keys(pick).forEach(kpi => {
        const p = pick[kpi](s); if (!(p.n > 0)) return;
        t.rows[kpi].push(Object.assign({ rank: null, kode: s.kode, nama: s.nama, dt_kode: d.dist_kode || '', dt_nama: d.dist_nama || '', n: p.n, nilai: p.nilai }, p.ex));
      }));
    });
  });
  const same = (a, b) => Math.abs(a - b) < 1e-9;
  RANK_BU.forEach(def => {
    const t = raw[def[0]]; if (!t) return;
    const res = { label: t.label, fop: [], banded: [], asrt: [], belumCukup: { fop: [], banded: [], asrt: [] }, belumTransaksi: t.belumTransaksi };
    Object.keys(pick).forEach(kpi => {
      const rows = t.rows[kpi].sort((a, b) => (same(a.nilai, b.nilai) ? 0 : b.nilai - a.nilai) || b.n - a.n || (a.nama < b.nama ? -1 : a.nama > b.nama ? 1 : 0));
      let prev = null;
      rows.forEach(r => {
        if (r.n < min) { res.belumCukup[kpi].push(r); return; }
        const i = res[kpi].length;
        r.rank = prev && same(prev.nilai, r.nilai) ? prev.rank : i + 1;
        res[kpi].push(r); prev = r;
      });
      rankWithinDt_(res[kpi]);
    });
    out.bu[def[0]] = res;
  });
  return out;
}

/**
 * Pure. rows = baris papan yang sudah berperingkat gabungan (rank != null), urut nilai menurun. Menambah `rankDt` pada tiap baris:
 * peringkat di antara baris DT yang sama saja (nilai sama berbagi peringkat: 1, 2, 2, 4). Baris tanpa rank (belum cukup toko) tidak disentuh.
 */
function rankWithinDt_(rows, field) {
  const f = field || 'nilai', per = Object.create(null);
  (rows || []).forEach(r => {
    if (r.rank == null) return;
    const t = per[r.dt_kode] = per[r.dt_kode] || { n: 0, prev: null };
    t.n++;
    r.rankDt = t.prev && Math.abs(t.prev[f] - r[f]) < 1e-9 ? t.prev.rankDt : t.n;
    t.prev = r;
  });
  return rows;
}

// ====================== SKOR TOTAL PER DSR (5 KPI berbobot) ======================
// Ranking antar DSR dari lima KPI Great Sales: Perfect Store, Weekly FOP, Assortment, Banded, R2G. Semua BU digabung;
// toko diatribusikan ke salesman dengan qty bersih total terbanyak (computeSalesRank_().total). Skor total
// = jumlah(bobot x min(capaian, 1)) / jumlah bobot x 100, hanya atas KPI yang punya data (bobot dinormalisasi ulang).
// Bobot dari GS_CONFIG (rank_w_*). Perhitungan hanya di server; halaman hanya menampilkan.

const RANK_KPI = ['ps', 'fop', 'asrt', 'banded', 'r2g'];
const RANK_TOTAL_MIN_KPI = 3;

// ----- R2G: port rumus assets/app.js (buildModel/parseNgdms). Jika rumus Monitoring Harian berubah, ubah juga di sini. -----
const R2G_BU_MAP = { 'BEAUTY & WELLBE': 'bw', 'BEAUTY & WELLBEING': 'bw', 'PERSONAL CARE': 'pc', 'HOME CARE': 'hc', 'FOODS': 'fo', BW: 'bw', PC: 'pc', HC: 'hc', FO: 'fo' };
function r2gStr_(v) { return String(v === null || v === undefined ? '' : v).trim(); }
function r2gNum_(v) { if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(String(v === null || v === undefined ? '' : v).replace(/,/g, '').trim()); return isFinite(n) ? n : 0; }
function r2gKode_(v) { const n = parseInt(r2gStr_(v), 10); return isFinite(n) ? String(n) : ''; }
function r2gNorm_(s) { return r2gStr_(s).toUpperCase().replace(/\s+/g, ' '); }
function r2gHdr_(s) { return r2gStr_(s).replace(/\s+/g, ' ').toLowerCase(); }
function r2gBu_(s) { return R2G_BU_MAP[r2gStr_(s).toUpperCase()] || null; }
function r2gTable_(aoa) {
  const hdr = ((aoa || [])[0] || []).map(r2gStr_);
  return { hdr: hdr, rows: (aoa || []).slice(1), col: function () { for (let i = 0; i < arguments.length; i++) { const k = hdr.indexOf(arguments[i]); if (k >= 0) return k; } return -1; } };
}
function r2gAt_(r, i) { return i < 0 ? '' : r[i]; }

/** Pure. Sama dengan parseNgdms di assets/app.js. */
function r2gParseNgdms_(aoa) {
  const need = ['salesman', 'e2e target', 'e2s target', 'e2e achieved', 'e2s achieved'];
  let hi = -1, ix = {};
  for (let i = 0; i < Math.min((aoa || []).length, 20); i++) {
    const m = {}; (aoa[i] || []).forEach((c, j) => { const k = r2gHdr_(c); if (k && !(k in m)) m[k] = j; });
    if (need.every(k => k in m)) { hi = i; ix = m; break; }
  }
  if (hi < 0) return null;
  const get = (r, k) => ix[k] == null ? '' : r[ix[k]];
  const byCode = Object.create(null);
  for (let i = hi + 1; i < aoa.length; i++) {
    const r = aoa[i] || [];
    const kode = r2gKode_(get(r, 'salesman')); if (!kode) continue;
    const o = byCode[kode] = byCode[kode] || { kode: kode, nama: '', e2eT: 0, e2sT: 0, e2eA: 0, e2sA: 0 };
    if (!o.nama) o.nama = r2gStr_(get(r, 'salesman name'));
    o.e2eT += r2gNum_(get(r, 'e2e target')); o.e2sT += r2gNum_(get(r, 'e2s target'));
    o.e2eA += r2gNum_(get(r, 'e2e achieved')); o.e2sA += r2gNum_(get(r, 'e2s achieved'));
  }
  return { rows: Object.keys(byCode).map(k => byCode[k]) };
}

/**
 * Pure. R2G per DSR aktif satu DT, rumus identik dengan Monitoring Harian (assets/app.js buildModel):
 *  - SS: jumlah GSV baris DMS_EXTRACT yang BU-nya dikenal / jumlah target_ss_bw+pc+hc+fo periode aktif (tab TARGET)
 *  - E2E, E2S: achieved / target dari NGDMS_ASRT (cocok ke DSR lewat nama dulu, kode sebagai cadangan)
 *  - Pasti Laku (Everbilled + Redlines) dan Pasti Untung (Width + NPD): norms SKU tercapai / total (NORMS_SKU, qty DMS >= Target SOQ)
 * in_ = { tabs: {DSR, TARGET, DMS_EXTRACT, MASTER_PRODUK, OUTLET_MASTER, NORMS_SKU, SKU_FOKUS, NGDMS_ASRT}, config: {dt_kode, periode} }
 * -> { periode, dsr: { '<kode>': { kode, nama, ss:{target,aktual,pct}, e2e:{t,a,pct}, e2s:{t,a,pct}, pastiUntung:{tot,ach,pct}, pastiLaku:{tot,ach,pct}, fokus:{tot,ach,pct} (di luar pct R2G), pct, nKomp } } }
 * pct komponen = capaian apa adanya (null kalau tanpa target); pct R2G = rata-rata sederhana komponen yang punya target, tiap komponen dibatasi 1.
 */
function computeDsrR2g_(in_) {
  const T = (in_ && in_.tabs) || {}, cfg = (in_ && in_.config) || {};
  const dtKode = r2gStr_(cfg.dt_kode);
  const tD = r2gTable_(T.DSR), dK = tD.col('kode_dsr'), dN = tD.col('nama_dsr'), dC = tD.col('channel');
  const active = tD.rows.map(r => ({ kode: r2gKode_(r2gAt_(r, dK)), nama: r2gStr_(r2gAt_(r, dN)), ch: r2gStr_(r2gAt_(r, dC)) || 'GT' })).filter(d => d.kode && d.ch !== '-').sort((a, b) => +a.kode - +b.kode);
  const dsrByKode = k => active.find(d => d.kode === String(k));
  const byName = n => active.find(d => r2gNorm_(d.nama) === r2gNorm_(n));
  const out = { periode: '', dsr: {} };

  // TARGET: baris periode aktif (cfg.periode, atau periode terbaru di tab)
  const tT = r2gTable_(T.TARGET), tp = tT.col('periode'), perKey = v => r2gStr_(v).slice(0, 7);
  let periode = perKey(cfg.periode);
  if (!periode) periode = tT.rows.map(r => perKey(r2gAt_(r, tp))).sort().pop() || '';
  out.periode = periode;
  const tgt = Object.create(null);
  tT.rows.forEach(r => {
    const per = perKey(r2gAt_(r, tp)), k = r2gKode_(r2gAt_(r, tT.col('kode_dsr'))); if (per !== periode || !k) return;
    tgt[k] = { bw: r2gNum_(r2gAt_(r, tT.col('target_ss_bw'))), pc: r2gNum_(r2gAt_(r, tT.col('target_ss_pc'))), hc: r2gNum_(r2gAt_(r, tT.col('target_ss_hc'))), fo: r2gNum_(r2gAt_(r, tT.col('target_ss_fo'))) };
  });
  const tgtSs = k => tgt[k] || { bw: 0, pc: 0, hc: 0, fo: 0 };
  const buCoverage = k => ['bw', 'pc', 'hc', 'fo'].filter(b => tgtSs(k)[b] > 0);

  // MASTER_PRODUK
  const tP = r2gTable_(T.MASTER_PRODUK), pS = tP.col('SKUCode'), pB = tP.col('LEVEL-9'), pU = tP.col('BU');
  const sku2base = Object.create(null), base2bu = Object.create(null);
  tP.rows.forEach(r => {
    const sku = r2gStr_(r2gAt_(r, pS)), bp = r2gStr_(r2gAt_(r, pB)); if (!bp) return;
    if (sku) sku2base[sku] = bp;
    const bu = r2gBu_(r2gAt_(r, pU)); if (bu) base2bu[bp] = bu;
  });

  // OUTLET_MASTER -> pjp[kodeToko] = daftar pemilik
  const tO = r2gTable_(T.OUTLET_MASTER), oE = tO.col('Emp Code'), oC = tO.col('Outlet Code'), oN = tO.col('Outlet Name'), oS = tO.col('Salesman'), oT = tO.col('Outlet Type Desc'), oU = tO.col('Outlet sub-Type Description', 'Outlet Sub-Type Description', 'Outlet Sub Type Desc');
  const pjp = Object.create(null);
  tO.rows.forEach(r => {
    const full = r2gStr_(r2gAt_(r, oC)); if (!full) return;
    const suffix = dtKode && full.indexOf(dtKode) === 0 && full.length > dtKode.length ? full.slice(dtKode.length) : full;
    const emp = oE >= 0 ? dsrByKode(r2gKode_(r2gAt_(r, oE))) : null;   // Emp Code = kode salesman, sama dengan assets/app.js
    const rec = { kode: suffix, nama: r2gStr_(r2gAt_(r, oN)), sm: emp ? emp.nama : r2gStr_(r2gAt_(r, oS)), ch: r2gStr_(r2gAt_(r, oT)), sub: r2gStr_(r2gAt_(r, oU)) };
    pjp[suffix] = pjp[suffix] || [];
    if (!pjp[suffix].some(x => x.sm === rec.sm)) pjp[suffix].push(rec);
  });

  // DMS_EXTRACT: SS aktual (hanya baris ber-BU dikenal), pemilik per BU (baris terakhir menang), qty per basepack per toko
  const tE = r2gTable_(T.DMS_EXTRACT);
  const cK = tE.col('Salesman', 'DSR Code (Hygiene)'), cBu = tE.col('Sub_division', 'Category'), cG = tE.col('GSV'), cO = tE.col('Outlet', 'Kode Outlet Bersih'), cON = tE.col('Outlet Name', 'OutletName'), cSku = tE.col('SKUCode', 'SKU Code'), cQty = tE.col('TotalQuantity(PCS)', 'TotalQuantity (PCS)'), cCh = tE.col('SubChannel', 'Sub Channel');
  const ssAct = Object.create(null), ownerByBu = Object.create(null), qtyBy = Object.create(null), outlets = Object.create(null);
  if (cK >= 0 && cG >= 0) tE.rows.forEach(r => {
    const kode = r2gKode_(r[cK]); if (!kode) return;
    const d = dsrByKode(kode); if (!d) return;
    const b = r2gBu_(r2gAt_(r, cBu)), g = typeof r[cG] === 'number' ? r[cG] : parseFloat(r2gStr_(r[cG]).replace(/,/g, '.')) || 0;
    ssAct[kode] = ssAct[kode] || { bw: 0, pc: 0, hc: 0, fo: 0 }; if (b) ssAct[kode][b] += g;
    const ok = r2gStr_(r2gAt_(r, cO));
    if (ok) {
      const key = ok + '||' + kode;
      outlets[key] = outlets[key] || { kode: ok, nama: r2gStr_(r2gAt_(r, cON)), sm: d.nama, ch: r2gStr_(r2gAt_(r, cCh)) };
      if (b) (ownerByBu[ok] = ownerByBu[ok] || {})[b] = kode;
    }
    if (cSku >= 0 && cQty >= 0 && ok) {
      const bp = sku2base[r2gStr_(r[cSku])];
      if (bp) { const q = r2gNum_(r[cQty]); qtyBy[ok] = qtyBy[ok] || {}; qtyBy[ok][bp] = (qtyBy[ok][bp] || 0) + q; }
    }
  });
  // Toko dari extract yang belum ada di Outlet Master ikut dihitung sebagai toko DSR itu
  Object.keys(outlets).forEach(key => {
    const o = outlets[key];
    pjp[o.kode] = pjp[o.kode] || [];
    if (!pjp[o.kode].some(x => x.sm === o.sm)) pjp[o.kode].push({ kode: o.kode, nama: o.nama, sm: o.sm, ch: o.ch, sub: '' });
  });
  function ownerFor(suffix, bu) {
    if (bu && ownerByBu[suffix] && ownerByBu[suffix][bu]) return ownerByBu[suffix][bu];
    const owners = (pjp[suffix] || []).map(o => byName(o.sm)).filter(Boolean);
    if (bu) { const m = owners.find(d => buCoverage(d.kode).indexOf(bu) >= 0); if (m) return m.kode; }
    return owners.length === 1 ? owners[0].kode : null;
  }

  // NGDMS_ASRT: cocokkan ke DSR lewat nama dulu, kode salesman sebagai cadangan
  const ng = r2gParseNgdms_(T.NGDMS_ASRT), asrt = Object.create(null);
  if (ng) ng.rows.forEach(r => {
    const d = byName(r.nama) || dsrByKode(r.kode); if (!d) return;
    const o = asrt[d.kode] = asrt[d.kode] || { e2eT: 0, e2sT: 0, e2eA: 0, e2sA: 0 };
    o.e2eT += r.e2eT; o.e2sT += r.e2sT; o.e2eA += r.e2eA; o.e2sA += r.e2sA;
  });

  // NORMS_SKU: Pasti Laku = Everbilled + Redlines; Pasti Untung = Width + NPD
  const iq = Object.create(null); active.forEach(d => { iq[d.kode] = { pastiLaku: { tot: 0, ach: 0 }, pastiUntung: { tot: 0, ach: 0 }, fokus: { tot: 0, ach: 0 } }; });
  const tN = r2gTable_(T.NORMS_SKU), nPt = tN.col('PACKTYPE'), nOut = tN.col('OutletCode'), nSku = tN.col('LEVEL-9'), nSub = tN.col('SUB DIVISION2'), nSoq = tN.col('Target SOQ (in pcs)', 'Target SOQ', 'SOQ');
  const soqBy = Object.create(null);   // SOQ per toko per basepack (terbesar), dipakai SKU Fokus: sama dengan assets/app.js
  if (!(tN.rows.length && (nPt < 0 || nOut < 0 || nSoq < 0))) tN.rows.forEach(r => {
    const suffix = r2gStr_(r[nOut]).replace(/^B/i, ''); if (!suffix) return;
    const pt = r2gStr_(r[nPt]), sku = r2gStr_(r2gAt_(r, nSku)), soq = r2gNum_(r[nSoq]);
    if (soq > 0 && sku) { const m = soqBy[suffix] = soqBy[suffix] || Object.create(null); if (!(m[sku] >= soq)) m[sku] = soq; }
    const kode = ownerFor(suffix, r2gBu_(r2gAt_(r, nSub)) || base2bu[sku]);
    if (!kode || !iq[kode]) return;
    const qty = (qtyBy[suffix] && qtyBy[suffix][sku]) || 0, ach = soq > 0 && qty >= soq, b = iq[kode];
    if (pt === 'Everbilled' || pt === 'Redlines') { b.pastiLaku.tot++; if (ach) b.pastiLaku.ach++; }
    else if (pt === 'Width' || pt === 'NPD') { b.pastiUntung.tot++; if (ach) b.pastiUntung.ach++; }
  });

  // SKU_FOKUS (Jasper, tidak ikut pct R2G): daftar per channel atau sub channel toko; hanya basepack yang pernah terbeli di toko itu yang dihitung
  const tF = r2gTable_(T.SKU_FOKUS), fC = tF.col('channel'), fB = tF.col('LEVEL-9'), fokusBy = Object.create(null);
  tF.rows.forEach(r => { const ch = r2gStr_(r2gAt_(r, fC)), bp = r2gStr_(r2gAt_(r, fB)); if (ch && bp) (fokusBy[ch] = fokusBy[ch] || []).push(bp); });
  Object.keys(pjp).forEach(suffix => {
    const lists = []; pjp[suffix].forEach(p => [p.ch, p.sub].forEach(c => { if (c && fokusBy[c] && lists.indexOf(c) < 0) lists.push(c); }));
    lists.forEach(ch => fokusBy[ch].forEach(bp => {
      const qty = qtyBy[suffix] && qtyBy[suffix][bp];   // penyebut = seluruh daftar SKU Fokus toko, SKU yang belum pernah terbeli ikut sebagai belum tercapai (sama dengan app.js)
      const kode = ownerFor(suffix, base2bu[bp]); if (!kode || !iq[kode]) return;
      if (qty === undefined) { iq[kode].fokus.tot++; return; }
      const soq = (soqBy[suffix] && soqBy[suffix][bp]) || 0;   // Fokus dapat insentif per SOQ; tanpa SOQ di norms, aturan lama qty > 0
      iq[kode].fokus.tot++; if (soq > 0 ? qty >= soq : qty > 0) iq[kode].fokus.ach++;
    }));
  });

  active.forEach(d => {
    const k = d.kode, t = tgtSs(k), a = ssAct[k] || { bw: 0, pc: 0, hc: 0, fo: 0 }, as = asrt[k], q = iq[k];
    const sum = o => o.bw + o.pc + o.hc + o.fo;
    const ratio = (x, y) => y > 0 ? x / y : null;
    const ss = { target: sum(t), aktual: sum(a) }; ss.pct = ratio(ss.aktual, ss.target);
    const e2e = { t: as ? as.e2eT : 0, a: as ? as.e2eA : 0 }; e2e.pct = ratio(e2e.a, e2e.t);
    const e2s = { t: as ? as.e2sT : 0, a: as ? as.e2sA : 0 }; e2s.pct = ratio(e2s.a, e2s.t);
    const pu = { tot: q.pastiUntung.tot, ach: q.pastiUntung.ach }; pu.pct = ratio(pu.ach, pu.tot);
    const pl = { tot: q.pastiLaku.tot, ach: q.pastiLaku.ach }; pl.pct = ratio(pl.ach, pl.tot);
    const fk = { tot: q.fokus.tot, ach: q.fokus.ach }; fk.pct = ratio(fk.ach, fk.tot);
    const ada = [ss.pct, e2e.pct, e2s.pct, pu.pct, pl.pct].filter(v => v !== null);
    out.dsr[k] = { kode: k, nama: d.nama, ss: ss, e2e: e2e, e2s: e2s, pastiUntung: pu, pastiLaku: pl, fokus: fk, nKomp: ada.length,
      pct: ada.length ? ada.reduce((s, v) => s + Math.min(v, 1), 0) / ada.length : null };
  });
  return out;
}

/** R2G satu DT dari payload Monitoring Harian (cache mengikuti builtAt payload). Gagal -> {} supaya KPI itu tanpa data, bukan galat. */
function r2gForDt_(r) {
  try {
    const payload = getPayload_(r.sheet_id);
    const key = 'r2g_v2_' + r.sheet_id + '_' + payload.builtAt;
    const hit = cacheGet_(key);
    if (hit) return hit;
    const res = computeDsrR2g_({ tabs: payload.tabs, config: payload.config });
    cachePut_(key, res);
    return res;
  } catch (err) {
    return { periode: '', dsr: {}, error: true };
  }
}

/** Pure. Target KPI dari snapshot terbaru GS_SCORECARD (kolom target); tidak ada -> 1 (100%). { fopSPM, fopMINIS, bandedSPM, bandedMINIS }. */
function rankTargetsFromScorecard_(scorecard) {
  const def = { fopSPM: 1, fopMINIS: 1, bandedSPM: 1, bandedMINIS: 1 };
  let last = '';
  (scorecard || []).forEach(r => { const t = String(r.tanggal); if (t > last) last = t; });
  const map = { FOP_SPM: 'fopSPM', FOP_MINIS: 'fopMINIS', BANDED_SPM: 'bandedSPM', BANDED_MINIS: 'bandedMINIS' };
  (scorecard || []).forEach(r => {
    if (String(r.tanggal) !== last || !(r.kpi in map)) return;
    const v = gsNum_(r.target); if (v != null && v > 0) def[map[r.kpi]] = v;
  });
  return def;
}

/**
 * Pure. Skor total per DSR (belum diperingkat).
 * in_ = { dts: [{ dist_kode, dist_nama, total:{stores:[{o,sm,g,wk,bh,ln}], names, inactive}, ps:{outlet:'PS FULL'|'PS LITE'|...},
 *                 asrtTarget:{'dist|outlet': targetLines}, r2g:{ '<kode>': hasil computeDsrR2g_ } }],
 *         cfg: {rank_w_*, fop_weekly}, targets: hasil rankTargetsFromScorecard_ }
 * -> baris { kode, nama, dt_kode, dt_nama, n, skor (0-100 atau null), peringkatLayak, kpiAda,
 *            kpi: { ps|fop|asrt|banded|r2g: { pct, capaian, skor (0-100, dibatasi), bobot, tanpaData, n, detail } } }
 */
function computeDsrTotals_(in_) {
  const cfg = in_.cfg || {}, tg = Object.assign({ fopSPM: 1, fopMINIS: 1, bandedSPM: 1, bandedMINIS: 1 }, in_.targets || {});
  const w = k => { const v = cfg['rank_w_' + k]; return typeof v === 'number' && isFinite(v) && v >= 0 ? v : GS_CFG_DEFAULT['rank_w_' + k]; };
  const need = Math.max(1, Math.round(cfg.fop_weekly || GS_CFG_DEFAULT.fop_weekly));
  const rows = [];
  (in_.dts || []).forEach(d => {
    if (!d || d.error || !d.total) return;
    const psMap = d.ps || {}, tmap = d.asrtTarget || {}, r2gAll = (d.r2g && d.r2g.dsr) || {};
    const per = Object.create(null);
    (d.total.stores || []).forEach(s => { (per[s.sm] = per[s.sm] || []).push(s); });
    Object.keys(per).forEach(sm => {
      if (d.total.inactive && d.total.inactive[sm]) return;
      const mine = per[sm], mk = Object.create(null);
      const kpi = {};
      const mkKpi = (key, capaian, pct, n, detail) => {
        const no = capaian === null || capaian === undefined || !isFinite(capaian);
        kpi[key] = { pct: no ? null : pct, capaian: no ? null : capaian, skor: no ? null : Math.min(capaian, 1) * 100, bobot: w(key), tanpaData: no, n: n, detail: detail };
      };
      // PS: Full = 1, Lite = 0,5; hanya toko yang ada di laporan PS DT ini
      const psS = mine.filter(s => psMap[s.o] !== undefined);
      const full = psS.filter(s => psMap[s.o] === 'PS FULL').length, lite = psS.filter(s => psMap[s.o] === 'PS LITE').length;
      const psV = psS.length ? (full + 0.5 * lite) / psS.length : null;
      mkKpi('ps', psV, psV, psS.length, { full: full, lite: lite });
      // FOP: toko monitoring milik DSR yang order >= fop_weekly minggu; target dari scorecard (rata-rata berbobot jumlah toko SPM/MINIS)
      const fS = mine.filter(s => s.g);
      const weekly = fS.filter(s => s.wk >= need).length;
      const fT = fS.length ? fS.reduce((a, s) => a + (s.g === 'SPM' ? tg.fopSPM : tg.fopMINIS), 0) / fS.length : null;
      const fV = fS.length ? weekly / fS.length : null;
      mkKpi('fop', fV === null ? null : fV / fT, fV, fS.length, { weekly: weekly, target: fT });
      // Banded: toko monitoring dengan daftar SKU banded channel-nya
      const bS = mine.filter(s => s.g && s.bh !== null && s.bh !== undefined);
      const hit = bS.filter(s => s.bh === 1).length;
      const bT = bS.length ? bS.reduce((a, s) => a + (s.g === 'SPM' ? tg.bandedSPM : tg.bandedMINIS), 0) / bS.length : null;
      const bV = bS.length ? hit / bS.length : null;
      mkKpi('banded', bV === null ? null : bV / bT, bV, bS.length, { hit: hit, target: bT });
      // Assortment: aktual / target (+15% vs baseline) atas toko bertarget milik DSR
      const keys = [], lines = Object.create(null);
      mine.forEach(s => { const k = d.dist_kode + '|' + s.o; keys.push(k); lines[k] = s.ln; });
      const as = asrtScoreForStores_(keys, lines, tmap);
      mkKpi('asrt', as.pct, as.pct, as.tokoTarget, { lines: as.aktual, target: as.target, tokoNaik: as.tokoNaik, tanpaBaseline: as.tanpaBaseline });
      // R2G
      const rr = r2gAll[sm];
      const rV = rr && rr.pct !== null && rr.pct !== undefined ? rr.pct : null;
      mkKpi('r2g', rV, rV, rr ? rr.nKomp : 0, { komponen: rr ? { ss: { pct: rr.ss.pct }, e2e: { pct: rr.e2e.pct, a: rr.e2e.a, t: rr.e2e.t }, e2s: { pct: rr.e2s.pct, a: rr.e2s.a, t: rr.e2s.t },
        pastiUntung: { pct: rr.pastiUntung.pct, a: rr.pastiUntung.ach, t: rr.pastiUntung.tot }, pastiLaku: { pct: rr.pastiLaku.pct, a: rr.pastiLaku.ach, t: rr.pastiLaku.tot }, fokus: rr.fokus ? { pct: rr.fokus.pct, a: rr.fokus.ach, t: rr.fokus.tot } : null } : null });
      // skor total: bobot dinormalisasi atas KPI yang punya data
      let sw = 0, sp = 0, ada = 0;
      RANK_KPI.forEach(k => { const x = kpi[k]; if (x.tanpaData) return; ada++; sw += x.bobot; sp += x.bobot * Math.min(x.capaian, 1); });
      const layak = ada >= RANK_TOTAL_MIN_KPI && sw > 0;
      mine.forEach(s => { if (s.g || psMap[s.o] !== undefined || (d.dist_kode + '|' + s.o) in tmap) mk[s.o] = 1; });
      rows.push({ kode: sm, nama: (d.total.names && d.total.names[sm]) || sm, dt_kode: d.dist_kode || '', dt_nama: d.dist_nama || '', n: Object.keys(mk).length,
        skor: layak ? sp / sw * 100 : null, peringkatLayak: layak, kpiAda: ada, kpi: kpi });
    });
  });
  return rows;
}

/**
 * Pure. Memberi peringkat: urut skor menurun, jumlah toko menurun, nama; skor kembar berbagi peringkat (1, 2, 2, 4).
 * DSR dengan n < minToko atau peringkatLayak=false masuk belumCukup (tanpa peringkat). rankDt = peringkat di DT yang sama.
 * -> { rows, belumCukup }
 */
function rankTotal_(rows, minToko) {
  const min = typeof minToko === 'number' && !isNaN(minToko) ? minToko : 5;
  const same = (a, b) => Math.abs(a - b) < 1e-9;
  const ok = [], low = [];
  (rows || []).forEach(r => { (r.peringkatLayak && r.skor !== null && r.n >= min ? ok : low).push(r); });
  const cmpName = (a, b) => (a.nama < b.nama ? -1 : a.nama > b.nama ? 1 : 0);
  ok.sort((a, b) => (same(a.skor, b.skor) ? 0 : b.skor - a.skor) || b.n - a.n || cmpName(a, b));
  let prev = null;
  ok.forEach((r, i) => { r.rank = prev && same(prev.skor, r.skor) ? prev.rank : i + 1; prev = r; });
  low.forEach(r => { r.rank = null; });
  low.sort((a, b) => b.n - a.n || cmpName(a, b));
  rankWithinDt_(ok, 'skor');
  return { rows: ok, belumCukup: low };
}

/** Pure. KPI mana saja yang punya data pada minimal satu DSR (untuk kolom yang ditampilkan). */
function rankTotalAktif_(rows) {
  return RANK_KPI.filter(k => (rows || []).some(r => r.kpi && r.kpi[k] && !r.kpi[k].tanpaData));
}

/** Pure. Satu-satunya bentuk detail KPI yang boleh keluar: pct, skor, bobot, hitungan ringkas tingkat DSR. Tanpa toko, SKU, omzet. */
function rankKpiPublic_(kpi) {
  const o = {};
  RANK_KPI.forEach(k => {
    const x = (kpi || {})[k]; if (!x) return;
    const d = x.detail || {};
    const e = { pct: x.pct, skor: x.skor, bobot: x.bobot, tanpaData: !!x.tanpaData, n: x.n };
    if (k === 'ps') { e.full = d.full; e.lite = d.lite; }
    else if (k === 'fop') { e.weekly = d.weekly; e.target = d.target; }
    else if (k === 'banded') { e.hit = d.hit; e.target = d.target; }
    else if (k === 'asrt') { e.lines = d.lines; e.target = d.target === undefined ? undefined : Math.round(d.target * 10) / 10; e.tokoNaik = d.tokoNaik; e.tanpaBaseline = d.tanpaBaseline; }
    else if (k === 'r2g') {
      const c = d.komponen;
      e.komponen = c ? { ss: { pct: c.ss.pct }, e2e: { pct: c.e2e.pct, a: c.e2e.a, t: c.e2e.t }, e2s: { pct: c.e2s.pct, a: c.e2s.a, t: c.e2s.t },
        pastiUntung: { pct: c.pastiUntung.pct, a: c.pastiUntung.a, t: c.pastiUntung.t }, pastiLaku: { pct: c.pastiLaku.pct, a: c.pastiLaku.a, t: c.pastiLaku.t } } : null;
      if (c && c.fokus) e.komponen.fokus = { pct: c.fokus.pct, a: c.fokus.a, t: c.fokus.t };
    }
    o[k] = e;
  });
  return o;
}

/**
 * Pure. Satu-satunya pintu data ranking lintas DT: hanya bidang ini yang boleh keluar ke akun mana pun.
 * Dilarang: nama/kode toko, SKU, omzet, kode akses. Tambah bidang baru HANYA setelah persetujuan pemilik.
 */
function rankPublicRow_(r) {
  const o = { rank: r.rank == null ? null : r.rank, rankDt: r.rankDt == null ? null : r.rankDt, kode: String(r.kode), nama: String(r.nama), dt_kode: String(r.dt_kode), dt_nama: String(r.dt_nama), n: +r.n || 0, nilai: r.nilai };
  if (r.weekly !== undefined) o.weekly = r.weekly;
  if (r.spm) o.spm = { weekly: r.spm.weekly, n: r.spm.n };
  if (r.hit !== undefined) o.hit = r.hit;
  if (r.lines !== undefined) o.lines = r.lines;
  if (r.toko !== undefined) o.toko = r.toko;   // jumlah toko aktif (angka), bukan daftar toko
  if (r.skor !== undefined) {   // baris skor total DSR (plan 022)
    delete o.nilai;
    o.skor = r.skor;
    o.kpi = rankKpiPublic_(r.kpi);
  }
  return o;
}

/** Varian toko Ranking: salesman selalu 'semua' (memaksimalkan semua outlet); peran lain bawaan 'pilihan' (toko pilihan HO). */
function rankVariantFor_(me, toko) {
  if (me && me.peran === 'sales') return 'semua';
  return String(toko || '') === 'semua' ? 'semua' : 'pilihan';
}

/** Ranking bersama semua DT untuk akun mana pun (sudah lolos kode akses di doGet). Tanpa filter cakupan, tapi hanya bidang aman. */
function respondRank_(me, reg, toko) {
  const mine = me.peran === 'dt' ? me.dt_kode : '';
  const variant = rankVariantFor_(me, toko);
  const hit = cacheGet_('respondrank_v4_' + variant);
  if (hit) return Object.assign({ mode: 'rank', peran: me.peran, me: { dt_kode: mine } }, hit);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cfg = readGsCfg_(ss);
  const dts = reg.filter(x => x.peran === 'dt' && x.sheet_id);
  const rankRes = dts.map(x => salesRankForDt_(x, cfg, variant));
  const rk = rankSales_(rankRes, cfg.rank_min_toko);
  const bu = Object.create(null);
  Object.keys(rk.bu).forEach(k => {
    const b = rk.bu[k];
    bu[k] = { label: b.label, fop: b.fop.map(rankPublicRow_), banded: b.banded.map(rankPublicRow_), asrt: b.asrt.map(rankPublicRow_),
      belumCukup: { fop: b.belumCukup.fop.map(rankPublicRow_), banded: b.belumCukup.banded.map(rankPublicRow_), asrt: b.belumCukup.asrt.map(rankPublicRow_) }, belumTransaksi: b.belumTransaksi };
  });
  const body = { toko: variant, tanggalData: rk.tanggalData, bulan: rk.bulan, minToko: rk.minToko,
    dts: rankRes.map(d => ({ kode: d.dist_kode, nama: d.dist_nama, status: d.error ? 'error' : d.bulan ? 'ok' : 'tanpa_data', alasan: d.alasan || [], riwayatLengkap: d.riwayatLengkap !== false })), bu: bu,
    total: rankTotalForRes_(ss, dts, rankRes, cfg) };
  if (!rankRes.some(d => d.error)) cachePut_('respondrank_v4_' + variant, body);   // hasil dengan DT galat tidak disimpan, supaya pulih begitu DT itu normal
  return Object.assign({ mode: 'rank', peran: me.peran, me: { dt_kode: mine } }, body);
}

// ====================== Pembanding HO vs JJ ======================
// Data HO (GS_SCORECARD) hanya pembanding. Angka JJ (varian toko pilihan) dihitung dari extract; selisihnya dipakai pemilik untuk feedback ke HO.
const BANDING_KPI = [['FOP_SPM', 'Weekly FOP SPM', 'fop', 'SPM'], ['FOP_MINIS', 'Weekly FOP Minis', 'fop', 'MINIS'], ['BANDED_SPM', 'Banded SPM', 'banded', 'SPM'], ['BANDED_MINIS', 'Banded Minis', 'banded', 'MINIS']];

/**
 * Pure. in_ = { jj: hasil salesRankForDt_ varian pilihan (grupN, grupBandedN, total.stores[{g,wk,bh}], bulan, tanggalData), scorecard: [{tanggal,kpi,aktual}], need }
 * return { bulan, tanggalData, rows: [{ kpi, label, jj:{hit,n,pct}, ho:{pct,tanggal}|null, selisih (poin persentase, JJ dikurangi HO)|null, perhatian (selisih >= 5 poin) }] }
 */
function bandingHoJj_(in_) {
  const jj = in_.jj || {}, need = in_.need || 3, st = (jj.total && jj.total.stores) || [], ho = Object.create(null);
  (in_.scorecard || []).forEach(r => {
    const k = String(r.kpi || '').trim(), t = String(r.tanggal || ''), v = gsNum_(r.aktual); if (v === null) return;
    if (!ho[k] || t >= ho[k].tanggal) ho[k] = { pct: v > 1 ? v / 100 : v, tanggal: t };
  });
  const rows = BANDING_KPI.map(c => {
    const own = st.filter(s => s.g === c[3]);
    const hit = c[2] === 'fop' ? own.filter(s => s.wk >= need).length : own.filter(s => s.bh === 1).length;
    const n = ((c[2] === 'fop' ? jj.grupN : jj.grupBandedN) || {})[c[3]] || 0, pct = n ? hit / n : null, h = ho[c[0]] || null;
    const selisih = pct !== null && h ? Math.round((pct - h.pct) * 1000) / 10 : null;
    return { kpi: c[0], label: c[1], jj: { hit: hit, n: n, pct: pct }, ho: h, selisih: selisih, perhatian: selisih !== null && Math.abs(selisih) >= 5 };
  });
  return { bulan: jj.bulan || '', tanggalData: jj.tanggalData || '', rows: rows };
}

/** Respons ?view=banding: peran dt = DT sendiri, pusat = DT pilihan (dt=). GS_SCORECARD tidak punya kolom DT, jadi dianggap milik DT yang dibandingkan. */
function respondBanding_(me, reg, dtWanted) {
  const kode = me.peran === 'dt' ? me.dt_kode : dtWanted;
  const x = reg.find(r => r.peran === 'dt' && r.sheet_id && r.dt_kode === kode);
  if (!x) return { error: 'bad_request', message: 'Pilih DT yang dibandingkan.' };
  const ss = SpreadsheetApp.getActiveSpreadsheet(), cfg = readGsCfg_(ss);
  const jj = salesRankForDt_(x, cfg, 'pilihan');
  if (jj.error) return { error: 'server_error', message: 'Hitungan JJ untuk DT ini gagal.' };
  const sh = ss.getSheetByName('GS_SCORECARD'), score = [];
  if (sh && sh.getLastRow() > 1) {
    const v = sh.getDataRange().getValues(), h = v[0].map(c => String(c).trim());
    v.slice(1).forEach(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i] instanceof Date ? Utilities.formatDate(r[i], ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : r[i]; }); score.push(o); });
  }
  const out = bandingHoJj_({ jj: jj, scorecard: score, need: Math.max(1, Math.round(cfg.fop_weekly || 3)) });
  return Object.assign({ mode: 'banding', dt: { kode: x.dt_kode, nama: x.nama_dt }, adaHo: score.length > 0, alasan: jj.alasan || [] }, out);
}

/** Skor total DSR (plan 022) untuk respons view=rank: gabungan hasil per DT + PS + target Assortment + R2G, lalu diperingkat. */
function rankTotalForRes_(ss, dts, rankRes, cfg) {
  const ps = readObjs_(ss, 'GS_PS'), latest = Object.create(null);
  ps.forEach(r => { const k = String(r.dist_kode).trim() + '|' + String(r.outlet_kode).trim(); const t = String(r.tanggal); if (!(k in latest) || t >= latest[k].t) latest[k] = { t: t, st: String(r.status).trim() }; });
  const trend = asrtTrendInfo_(ss, cfg.asrt_growth);
  const targets = rankTargetsFromScorecard_(readObjs_(ss, 'GS_SCORECARD'));
  const byDt = Object.create(null); dts.forEach(x => { byDt[x.dt_kode] = x; });
  const inDts = rankRes.map(d => {
    if (d.error) return { error: true };
    const pre = String(d.dist_kode).trim() + '|', myPs = Object.create(null), myTarget = Object.create(null);
    Object.keys(latest).forEach(k => { if (k.indexOf(pre) === 0) myPs[k.slice(pre.length)] = latest[k].st; });
    if (trend.aktif) Object.keys(trend.target).forEach(k => { if (k.indexOf(pre) === 0) myTarget[k] = trend.target[k]; });
    return { dist_kode: d.dist_kode, dist_nama: d.dist_nama, total: d.total, ps: myPs, asrtTarget: myTarget, r2g: byDt[d.dist_kode] ? r2gForDt_(byDt[d.dist_kode]) : {} };
  });
  const rows = computeDsrTotals_({ dts: inDts, cfg: cfg, targets: targets });
  const rk = rankTotal_(rows, cfg.rank_min_toko);
  const bobot = Object.create(null); RANK_KPI.forEach(k => { const v = cfg['rank_w_' + k]; bobot[k] = typeof v === 'number' && isFinite(v) && v >= 0 ? v : GS_CFG_DEFAULT['rank_w_' + k]; });
  return { bobot: bobot, aktif: rankTotalAktif_(rows), rows: rk.rows.map(rankPublicRow_), belumCukup: rk.belumCukup.map(rankPublicRow_) };
}

/** Fingerprint pendek input yang memengaruhi hasil tetapi bukan bagian kunci cache DMS (daftar toko, SKU banded, config, riwayat). */
function rankSig_(parts) {
  const s = JSON.stringify(parts); let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Tanggal data terbaru ('YYYY-MM-DD') di array DMS_EXTRACT 2D; '' bila tidak ada. */
function rankMaxDate_(dms) {
  if (!dms || !dms.length) return '';
  const h = dms[0].map(x => String(x).replace(/\s+/g, ' ').trim().toLowerCase());
  let c = -1; ['invdate', 'tanggal'].forEach(n => { if (c < 0) c = h.indexOf(n); });
  if (c < 0) return '';
  let max = ''; for (let i = 1; i < dms.length; i++) { const d = asrtIso_(dms[i][c]); if (d > max) max = d; }
  return max;
}

/**
 * Ranking satu DT (cache 5 menit). variant 'pilihan' = hanya toko ber-remark pilihan HO, 'semua' = semua toko aktif SPM/MINIS.
 * Toko dan daftar Banded dari OUTLET_MASTER + SKU_KPI, riwayat kuartal dari TREND_OUTLET (payload DT utuh, bukan versi salesman).
 * Gagal -> { dist_kode, dist_nama, error } supaya DT lain tetap jalan.
 */
function salesRankForDt_(r, cfg, variant) {
  try {
    const payload = getPayload_(r.sheet_id), T = payload.tabs;
    const key = 'rank_v3_' + r.sheet_id + '_' + payload.builtAt + '_' + variant + '_' + rankSig_([T.SKU_KPI || [], cfg]);
    const hit = cacheGet_(key);
    if (hit) return hit;
    const tanggal = rankMaxDate_(T.DMS_EXTRACT);
    const sh = SpreadsheetApp.openById(r.sheet_id).getSheetByName('MASTER_PRODUK');
    const produk = sh ? sh.getDataRange().getValues() : [];
    const ref = rankStoresFromRef_({ outletMaster: T.OUTLET_MASTER || [], skuKpi: T.SKU_KPI || [], produk: produk, cfg: cfg, dtKode: r.dt_kode, tanggal: tanggal });
    const pr = tanggal ? rankPriorFromTrend_({ trend: T.TREND_OUTLET || [], produk: produk, bulan: tanggal.slice(0, 7), dtKode: r.dt_kode }) : { prior: {}, lengkap: true };
    const stores = variant === 'pilihan' ? ref.stores.filter(x => x.pilihan) : ref.stores;
    const res = computeSalesRank_({ dms: T.DMS_EXTRACT || [], produk: produk, outletMaster: T.OUTLET_MASTER || [], dsr: T.DSR || [],
      stores: stores, prior: pr.prior, cfg: cfg, dtKode: r.dt_kode, moq: ASRT_MOQ });
    res.dist_kode = r.dt_kode; res.dist_nama = r.nama_dt; res.stores = stores.length;
    res.grupN = { SPM: stores.filter(x => x.g === 'SPM').length, MINIS: stores.filter(x => x.g === 'MINIS').length };
    res.grupBandedN = { SPM: stores.filter(x => x.g === 'SPM' && x.bp.length).length, MINIS: stores.filter(x => x.g === 'MINIS' && x.bp.length).length };
    res.alasan = ref.alasan.filter(a => variant === 'pilihan' || a !== 'tanpa_toko_pilihan'); res.riwayatLengkap = pr.lengkap;
    cachePut_(key, res);
    return res;
  } catch (err) {
    return { dist_kode: r.dt_kode, dist_nama: r.nama_dt, error: String(err) };
  }
}

// ====================== WEEKLY FOP & BANDED (dari DMS Extract + daftar toko monitoring) ======================
// Daftar toko (GS_TOKO) dan SKU banded (GS_BANDED_SKU) diisi lewat tool upload dari file referensi.
// Toko yang dihitung = toko ACTIVE dengan REMARK yang ada di GS_CONFIG (remark_spm / remark_minis); toko lain
// (mis. OTHERS) tidak dihitung. Daftar yang sama dipakai untuk Weekly FOP dan Banded.
//  - Weekly FOP: minggu (ISO, dihitung per bulan data) yang qty bersihnya positif. 3 minggu = WEEKLY, 2 = BIWEEKLY, 1 = MONTHLY.
//    Minggu yang melewati pergantian bulan dihitung di kedua bulan, sama dengan kolom 05.2026 / 05.20261 di file HO.
//  - Banded: toko tercapai kalau SKU banded channel-nya yang sudah dibeli (qty bersih bulan data > 0) >= ambang
//    (banded_spm / banded_minis di GS_CONFIG).

const GS_CFG_DEFAULT = { remark_spm: 'LOCAL SPM', remark_minis: 'TOP 1000 LOCAL MINIS, LOCAL MINIS', banded_spm: 0.8, banded_minis: 0.7, fop_weekly: 3, fop_biweekly: 2, rank_min_toko: 5, asrt_growth: 0.15,
  // Bobot skor total DSR (plan 022): sama dengan bobot scorecard HO (PS 10; FOP 8+8; ASRT 8+8; BANDED 6+6; R2G 12). Dapat diubah lewat GS_CONFIG.
  rank_w_ps: 10, rank_w_fop: 16, rank_w_asrt: 16, rank_w_banded: 12, rank_w_r2g: 12 };

function monIsoWeek_(iso) {
  const p = iso.split('-'), ms = Date.UTC(+p[0], +p[1] - 1, +p[2]), d = new Date(ms);
  const day = d.getUTCDay() || 7;
  const thu = new Date(ms + (4 - day) * 86400000);
  const y0 = Date.UTC(thu.getUTCFullYear(), 0, 1);
  return Math.ceil(((thu.getTime() - y0) / 86400000 + 1) / 7);
}

/** '2026-10' -> '2026-Q4'. */
function monQuarter_(p) { return String(p).slice(0, 4) + '-Q' + Math.ceil(+String(p).slice(5, 7) / 3); }

/**
 * Pure. Minggu ISO yang memuat minimal satu hari di bulan 'YYYY-MM', urut kalender:
 * [{ w, from, to, workdays }]. from/to = hari pertama/terakhir minggu itu DI DALAM bulan; workdays = hari Senin-Sabtu
 * di rentang itu (libur nasional tidak dikurangi).
 */
function monWeeksOfMonth_(bulan) {
  const y = +bulan.slice(0, 4), m = +bulan.slice(5, 7), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const res = [], idx = Object.create(null);
  for (let d = 1; d <= last; d++) {
    const iso = bulan + '-' + (d < 10 ? '0' : '') + d, w = monIsoWeek_(iso), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (!(w in idx)) { idx[w] = res.length; res.push({ w: w, from: iso, to: iso, workdays: 0 }); }
    const e = res[idx[w]]; e.to = iso; if (dow !== 0) e.workdays++;
  }
  return res;
}

function monList_(v) { return String(v === null || v === undefined ? '' : v).split(',').map(s => s.trim().toUpperCase()).filter(Boolean); }

/** Config GS_CONFIG (key | value | keterangan) digabung dengan nilai awal. */
function readGsCfg_(ss) {
  const cfg = {}; Object.keys(GS_CFG_DEFAULT).forEach(k => { cfg[k] = GS_CFG_DEFAULT[k]; });
  const sh = ss.getSheetByName('GS_CONFIG');
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => {
      const k = String(r[0]).trim(); if (!(k in GS_CFG_DEFAULT) || String(r[1]).trim() === '') return;
      cfg[k] = typeof GS_CFG_DEFAULT[k] === 'number' ? asrtNum_(String(r[1]).replace(',', '.')) : String(r[1]).trim();
    });
  }
  return cfg;
}

/**
 * Pure. dms = array 2D (baris 1 = header); stores = [{outlet_kode, outlet_nama, remark, status, channel}] milik satu DT;
 * bandedSku = [{channel:'SPM'|'MINIS', sku_kode, sku_nama}]. Hasil per grup SPM / MINIS.
 */
function computeMon_(dms, stores, bandedSku, cfg, hist) {
  const col = (hdr, alts) => { const h = hdr.map(x => String(x).replace(/\s+/g, ' ').trim().toLowerCase()); for (let i = 0; i < alts.length; i++) { const k = h.indexOf(alts[i].toLowerCase()); if (k >= 0) return k; } return -1; };
  const remarkOf = { SPM: monList_(cfg.remark_spm), MINIS: monList_(cfg.remark_minis) };
  const groupOf = s => { const r = String(s.remark || '').trim().toUpperCase(); return remarkOf.SPM.indexOf(r) >= 0 ? 'SPM' : remarkOf.MINIS.indexOf(r) >= 0 ? 'MINIS' : ''; };
  const out = { bulan: '', tanggalData: '', week: null, qLabel: '', qMonths: [], groups: { SPM: [], MINIS: [] }, excluded: 0, inactive: 0, rows: 0 };
  const monitored = [];
  stores.forEach(s => {
    if (String(s.status || '').trim().toUpperCase() === 'INACTIVE') { out.inactive++; return; }
    const g = groupOf(s); if (!g) { out.excluded++; return; }
    monitored.push({ s: s, g: g });
  });
  if (!dms.length) { out.noData = true; return out; }
  const cO = col(dms[0], ['Outlet', 'Kode Outlet Bersih']), cK = col(dms[0], ['SKUCode', 'SKU Code']),
    cQ = col(dms[0], ['TotalQuantity(PCS)', 'TotalQuantity (PCS)']), cD = col(dms[0], ['INVDate', 'InvDate', 'Tanggal']);
  if (cO < 0 || cQ < 0 || cD < 0) { out.noData = true; return out; }
  const body = dms.slice(1);
  let maxIso = '';
  body.forEach(r => { const d = asrtIso_(r[cD]); if (d > maxIso) maxIso = d; });
  if (!maxIso) { out.noData = true; return out; }
  const bulan = maxIso.slice(0, 7);
  out.bulan = bulan; out.tanggalData = maxIso; out.week = monIsoWeek_(maxIso);
  out.monthWeeks = monWeeksOfMonth_(bulan);
  out.bySku = { SPM: [], MINIS: [] };
  const weekPos = out.monthWeeks.map(x => x.w), curPos = weekPos.indexOf(out.week);
  if (curPos < 0) throw new Error('computeMon_: minggu data ' + out.week + ' tidak ada di monthWeeks ' + bulan);
  // EVB kuartal: SKU banded yang pernah dibeli di bulan-bulan sebelumnya dalam kuartal yang sama (dari rekap GS_BULANAN) + bulan data ini.
  const prior = Object.create(null), qHave = Object.create(null);
  (hist || []).forEach(h => {
    if (String(h.periode) >= bulan || monQuarter_(h.periode) !== monQuarter_(bulan)) return;
    qHave[h.periode] = true;
    const o = String(h.outlet_kode).trim(); prior[o] = prior[o] || {};
    String(h.banded_sku || '').split(',').forEach(k => { k = k.trim(); if (k) prior[o][k] = true; });
  });
  out.qLabel = monQuarter_(bulan).split('-')[1] + ' ' + bulan.slice(0, 4);
  out.qMonths = Object.keys(qHave).sort().concat(bulan);
  const wk = Object.create(null), sku = Object.create(null);
  body.forEach(r => {
    const d = asrtIso_(r[cD]); if (!d || d.slice(0, 7) !== bulan) return;
    const o = String(r[cO]).trim(); if (!o) return;
    out.rows++;
    const q = asrtNum_(r[cQ]), w = monIsoWeek_(d);
    (wk[o] = wk[o] || {})[w] = ((wk[o] || {})[w] || 0) + q;
    if (cK >= 0) { const k = String(r[cK]).trim(); if (k) (sku[o] = sku[o] || {})[k] = ((sku[o] || {})[k] || 0) + q; }
  });
  const need = Math.max(1, Math.round(cfg.fop_weekly)), mid = Math.max(1, Math.round(cfg.fop_biweekly));
  const skusOf = g => bandedSku.filter(b => b.channel === g);
  monitored.forEach(m => {
    const o = str_(m.s.outlet_kode).trim();
    const ws = Object.keys(wk[o] || {}).filter(w => wk[o][w] > 0).map(Number);
    const n = ws.length;
    const list = skusOf(m.g), month = list.filter(b => ((sku[o] || {})[b.sku_kode] || 0) > 0);
    const bought = list.filter(b => ((sku[o] || {})[b.sku_kode] || 0) > 0 || (prior[o] && prior[o][b.sku_kode]));
    const thr = m.g === 'SPM' ? cfg.banded_spm : cfg.banded_minis;
    const share = list.length ? bought.length / list.length : null;
    // Minggu order (urut kalender) dan peluang WEEKLY: 'open' = minggu tersisa (dari minggu data terbaru) yang belum order.
    const wks = weekPos.filter(w => ws.indexOf(w) >= 0), needMore = Math.max(need - n, 0);
    let open = 0;
    for (let i = curPos; i < out.monthWeeks.length; i++) if (out.monthWeeks[i].workdays >= 1 && wks.indexOf(out.monthWeeks[i].w) < 0) open++;
    const risk = n >= need ? 'AMAN' : open < needMore ? 'GAGAL' : open === needMore ? 'KRITIS' : 'BIASA';
    out.groups[m.g].push({
      outlet_kode: o, outlet_nama: m.s.outlet_nama, remark: m.s.remark, weeks: n,
      status: n >= need ? 'WEEKLY' : n >= mid ? 'BIWEEKLY' : n >= 1 ? 'MONTHLY' : 'BELUM ORDER',
      weekNow: ws.indexOf(out.week) >= 0 ? 1 : 0, lastWeek: n ? Math.max.apply(null, ws) : '',
      bTotal: list.length, bBought: bought.length, bMonth: month.length, bSkus: month.map(b => b.sku_kode), bShare: share,
      bHit: share !== null && Math.round(share * 1000) / 1000 >= thr ? 1 : 0,
      bMiss: list.filter(b => bought.indexOf(b) < 0).map(b => b.sku_kode),
      wks: wks, needMore: needMore, open: open, risk: risk,
    });
  });
  // Ringkasan per SKU banded per channel: berapa toko yang sudah membelinya (bulan ini / kuartal) dari total toko.
  ['SPM', 'MINIS'].forEach(g => {
    const sts = out.groups[g];
    out.bySku[g] = skusOf(g).map(b => ({
      sku_kode: b.sku_kode, sku_nama: b.sku_nama, total: sts.length,
      bought: sts.length - sts.filter(x => x.bMiss.indexOf(b.sku_kode) >= 0).length,
      month: sts.filter(x => x.bSkus.indexOf(b.sku_kode) >= 0).length,
    })).sort((x, y) => x.bought - y.bought || (x.sku_kode < y.sku_kode ? -1 : x.sku_kode > y.sku_kode ? 1 : 0));
  });
  return out;
}

/** Pure. TREND_OUTLET (outlet | bulan | sku dipisah koma) -> baris riwayat untuk computeMon_. */
function monHistFromTrend_(trend, dtKode) {
  if (!trend || !trend.length) return [];
  const cO = rankColIdx_(trend[0], ['outlet']), cB = rankColIdx_(trend[0], ['bulan']), cK = rankColIdx_(trend[0], ['sku']);
  if (cO < 0 || cB < 0 || cK < 0) return [];
  return trend.slice(1).map(r => {
    let o = String(r[cO]).trim();
    if (dtKode && o.indexOf(dtKode) === 0 && o.length > dtKode.length) o = o.slice(dtKode.length);
    return { periode: String(r[cB]).trim().slice(0, 7), outlet_kode: o, banded_sku: String(r[cK] === undefined ? '' : r[cK]) };
  }).filter(h => h.outlet_kode && /^\d{4}-\d{2}$/.test(h.periode));
}

/** Hitungan satu DT dari DMS_EXTRACT-nya (tokonya sesuai dist_kode di GS_TOKO). */
function monForDt_(r, toko, bandedSku, cfg, hist) {
  const mine = toko.filter(t => String(t.dist_kode).trim() === String(r.dt_kode).trim());
  if (!mine.length) return { dist_kode: r.dt_kode, dist_nama: r.nama_dt, stores: 0 };
  const payload = getPayload_(r.sheet_id);
  // Banded per kuartal: bulan sebelumnya diambil dari rekap GS_BULANAN dan TREND_OUTLET (rekap bisa kosong).
  const lama = (hist || []).filter(h => String(h.dist_kode) === String(r.dt_kode)).concat(monHistFromTrend_(payload.tabs.TREND_OUTLET, r.dt_kode));
  const res = computeMon_(payload.tabs.DMS_EXTRACT || [], mine, bandedSku, cfg, lama);
  res.dist_kode = r.dt_kode; res.dist_nama = r.nama_dt; res.stores = mine.length;
  return res;
}


// ====================== REKAP BULANAN (disimpan otomatis) ======================
// Tiap upload DMS memicu admin=snapshot: hasil bulan data disimpan ke GS_BULANAN (per toko: minggu order, status FOP,
// SKU banded yang dibeli) dan GS_BULANAN_ASRT (assortment per DT x channel). final=1 kalau data sudah sampai hari kerja
// terakhir bulan itu (bukan Minggu, bukan HARI_LIBUR); selain itu draft yang ditimpa tiap upload. Snapshot yang datanya
// lebih lama dari yang tersimpan tidak menimpa. Bulan-bulan tersimpan dipakai untuk EVB kuartal (SKU banded yang pernah dibeli).

const BUL_TAB = 'GS_BULANAN';
const BUL_ASRT_TAB = 'GS_BULANAN_ASRT';
const BUL_HEADER = ['periode', 'dist_kode', 'dist_nama', 'outlet_kode', 'outlet_nama', 'grup', 'remark', 'minggu', 'status_fop', 'banded_sku', 'data_sampai', 'final', 'disimpan'];
const BUL_ASRT_HEADER = ['periode', 'dist_kode', 'dist_nama', 'channel', 'outlet_aktif', 'lines', 'terdaftar', 'data_sampai', 'final', 'disimpan'];

/** Hari kerja terakhir bulan 'YYYY-MM' (bukan Minggu, bukan di daftar libur). libur = array 2D tab HARI_LIBUR (baris 1 header). */
function monLastWorkingDay_(bulan, libur) {
  const off = Object.create(null); (libur || []).slice(1).forEach(r => { const d = asrtIso_(r[0]); if (d) off[d] = true; });
  const y = +bulan.slice(0, 4), m = +bulan.slice(5, 7), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = last; d >= 1; d--) {
    const iso = bulan + '-' + (d < 10 ? '0' : '') + d, dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (dow !== 0 && !off[iso]) return iso;
  }
  return bulan + '-01';
}

function readObjs_(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim());
  return v.slice(1).filter(r => r.some(c => c !== '')).map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return fillCols_(o, name); });
}

/** Kolom wajib per tab Sheet pusat (sama dengan penulisnya di tool upload dan Code.gs ini). */
function tabCols_(name) {
  switch (name) {
    case 'GS_SCORECARD': return ['tanggal', 'kpi', 'label', 'target', 'bobot', 'aktual', 'poin', 'catatan'];
    case 'GS_TOKO': return ['tanggal', 'dist_kode', 'dist_nama', 'outlet_kode', 'outlet_nama', 'channel', 'subchannel', 'remark', 'status'];
    case 'GS_PS': return ['tanggal', 'periode', 'dist_kode', 'dist_nama', 'outlet_kode', 'outlet_nama', 'channel', 'status', 'total_kpi', 'cotc', 'npd', 'sos', 'sstd', 'banded', 's_cotc', 's_npd', 's_sos', 's_sstd', 's_banded'];
    case 'GS_PS_HIST': return ['tanggal', 'dist_kode', 'target', 'full', 'lite', 'perfect'];
    case 'GS_TARGET': return ['dist_kode', 'dist_nama', 'target_full', 'target_lite'];
    case 'GS_MANUAL': return ['tanggal', 'rank', 'dr', 'waktu'];
    case 'GS_OUTLET': return ['tanggal', 'jenis', 'dist_kode', 'dist_nama', 'outlet_kode', 'outlet_nama', 'channel', 'remark', 'v1', 'v2', 'v3', 'status', 'detail'];
    case 'GS_BANDED_SKU': return ['channel', 'sku_kode', 'sku_nama'];
    case 'GS_BULANAN': return BUL_HEADER;
    case 'GS_BULANAN_ASRT': return BUL_ASRT_HEADER;
    default: return [];
  }
}

/** Kolom wajib yang hilang (header berganti nama atau terhapus) diisi '' supaya hilir tidak menulis teks 'undefined'. */
function fillCols_(o, name) { tabCols_(name).forEach(k => { if (!(k in o)) o[k] = ''; }); return o; }

function writeObjs_(ss, name, header, rows) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clearContents();
  const all = [header].concat(rows);
  if (sh.getMaxRows() < all.length) sh.insertRowsAfter(sh.getMaxRows(), all.length - sh.getMaxRows());
  sh.getRange(1, 1, all.length, header.length).setNumberFormat('@');
  sh.getRange(1, 1, all.length, header.length).setValues(all.map(r => r.map(v => String(v === null || v === undefined ? '' : v))));
}

/** Pure. Baris snapshot dari hasil computeMon_ (mon) dan computeAsrt_ (asrt) satu DT. */
function snapshotRows_(r, mon, asrt, libur, stamp) {
  const bulan = (mon && mon.bulan) || (asrt && asrt.bulan) || '';
  const sampai = (mon && mon.tanggalData) || (asrt && asrt.tanggalData) || '';
  if (!bulan || !sampai) return null;
  const lastWd = monLastWorkingDay_(bulan, libur), final = sampai >= lastWd ? 1 : 0;
  const stores = [];
  if (mon) ['SPM', 'MINIS'].forEach(g => mon.groups[g].forEach(o => {
    stores.push([bulan, r.dt_kode, r.nama_dt, o.outlet_kode, o.outlet_nama, g, o.remark, o.weeks, o.status, (o.bSkus || []).join(','), sampai, final, stamp]);
  }));
  const as = [];
  if (asrt) ['SPM', 'MINIS'].forEach(g => { const c = asrt.channels && asrt.channels[g]; if (c) as.push([bulan, r.dt_kode, r.nama_dt, g, c.outlets, c.lines, c.registered || 0, sampai, final, stamp]); });
  return { bulan: bulan, sampai: sampai, final: final, lastWd: lastWd, stores: stores, asrt: as };
}

/** Simpan snapshot satu DT. Hasil: {dist_kode, dist_nama, status: 'final'|'draft'|'dilewati'|'kosong'|'error', ...}. */
function snapshotDt_(ss, r, toko, bandedSku, cfg) {
  const info = { dist_kode: r.dt_kode, dist_nama: r.nama_dt };
  try {
    const payload = getPayload_(r.sheet_id), dms = payload.tabs.DMS_EXTRACT || [];
    if (dms.length < 2) { info.status = 'kosong'; return info; }
    const mine = toko.filter(t => String(t.dist_kode).trim() === String(r.dt_kode).trim());
    const hist = readObjs_(ss, BUL_TAB).filter(h => String(h.dist_kode) === String(r.dt_kode));
    const mon = mine.length ? computeMon_(dms, mine, bandedSku, cfg, hist) : null;
    const asrt = asrtForDt_(r);
    const stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm');
    const snap = snapshotRows_(r, mon && !mon.noData ? mon : null, asrt, payload.tabs.HARI_LIBUR, stamp);
    if (!snap) { info.status = 'kosong'; return info; }
    Object.assign(info, { periode: snap.bulan, dataSampai: snap.sampai, hariKerjaTerakhir: snap.lastWd, stores: snap.stores.length, asrtRows: snap.asrt.length });
    const old = readObjs_(ss, BUL_TAB).filter(h => String(h.periode) === snap.bulan && String(h.dist_kode) === String(r.dt_kode));
    const oldSampai = old.reduce((a, h) => String(h.data_sampai) > a ? String(h.data_sampai) : a, '');
    const oldAsrt = readObjs_(ss, BUL_ASRT_TAB).filter(h => String(h.periode) === snap.bulan && String(h.dist_kode) === String(r.dt_kode));
    const oldSampai2 = oldAsrt.reduce((a, h) => String(h.data_sampai) > a ? String(h.data_sampai) : a, oldSampai);
    if (oldSampai2 && oldSampai2 > snap.sampai) { info.status = 'dilewati'; info.tersimpanSampai = oldSampai2; return info; }
    const keep = (name, header) => readObjs_(ss, name).filter(h => !(String(h.periode) === snap.bulan && String(h.dist_kode) === String(r.dt_kode))).map(h => header.map(k => h[k]));
    writeObjs_(ss, BUL_TAB, BUL_HEADER, keep(BUL_TAB, BUL_HEADER).concat(snap.stores));
    writeObjs_(ss, BUL_ASRT_TAB, BUL_ASRT_HEADER, keep(BUL_ASRT_TAB, BUL_ASRT_HEADER).concat(snap.asrt));
    info.status = snap.final ? 'final' : 'draft';
    if (!mine.length) info.catatan = 'Daftar toko monitoring belum ada, hanya assortment yang tersimpan.';
    return info;
  } catch (err) {
    info.status = 'error'; info.error = String(err); return info;
  }
}

/** Pure. Rekap per periode x grup untuk halaman: FOP, Banded bulan itu, EVB kuartal berjalan, dan assortment per channel. */
function monRecap_(hist, asrtRows, bandedSku, cfg) {
  const total = { SPM: 0, MINIS: 0 }; bandedSku.forEach(b => { total[b.channel] = (total[b.channel] || 0) + 1; });
  const thr = { SPM: cfg.banded_spm, MINIS: cfg.banded_minis };
  const periodes = Object.create(null);
  hist.forEach(h => { (periodes[h.periode] = periodes[h.periode] || []).push(h); });
  const out = [];
  Object.keys(periodes).sort().forEach(p => {
    const q = monQuarter_(p);
    ['SPM', 'MINIS'].forEach(g => {
      const rows = periodes[p].filter(h => h.grup === g);
      if (!rows.length) return;
      const skus = h => String(h.banded_sku || '').split(',').map(x => x.trim()).filter(Boolean);
      const evb = Object.create(null);
      Object.keys(periodes).filter(x => monQuarter_(x) === q && x <= p).forEach(x => periodes[x].filter(h => h.grup === g).forEach(h => {
        const k = h.dist_kode + '|' + h.outlet_kode; evb[k] = evb[k] || {}; skus(h).forEach(c => { evb[k][c] = true; });
      }));
      const hit = n => total[g] > 0 && Math.round(n / total[g] * 1000) / 1000 >= thr[g];
      out.push({ periode: p, grup: g, toko: rows.length,
        weekly: rows.filter(h => h.status_fop === 'WEEKLY').length,
        bandedBulan: rows.filter(h => hit(skus(h).length)).length,
        evbQ: rows.filter(h => hit(Object.keys(evb[h.dist_kode + '|' + h.outlet_kode] || {}).length)).length,
        sampai: rows.reduce((a, h) => String(h.data_sampai) > a ? String(h.data_sampai) : a, ''),
        final: rows.every(h => String(h.final) === '1') ? 1 : 0, disimpan: rows[0].disimpan });
    });
  });
  const asrt = asrtRows.map(a => ({ periode: a.periode, dist_kode: a.dist_kode, dist_nama: a.dist_nama, channel: a.channel, outlet_aktif: a.outlet_aktif, lines: a.lines, terdaftar: a.terdaftar, sampai: a.data_sampai, final: a.final }));
  return { fop: out, asrt: asrt };
}

const STOK_TAB = 'STOK_GUDANG';
const STOK_HEADER = ['dt_kode', 'tanggal', 'sku', 'karton', 'lusin', 'pcs', 'isi', 'rpp'];
const STOK_MAX_ROWS = 8000;
const STOK_MIN_INTERVAL_SEC = 20;  // jarak minimum dua penyimpanan untuk DT yang sama
const STOK_WC_WARN = 100;          // peringatan bila week cover satu parent SKU >= 100 minggu
const STOK_WC_MAX_WARN = 20;       // maksimum jumlah peringatan di balasan
const STOK_BACKUP_TAB = '(Backup) STOK_GUDANG';

/** Terima stock gudang satu DT dari SBA Logbook App. Mengganti baris DT itu saja di STOK_GUDANG. */
function simpanStok_(body) {
  const dt = String(body.dt || '').trim();
  const reg = readRegistry_().find(r => r.peran === 'dt' && r.dt_kode === dt && r.sheet_id);
  if (!reg) return { ok: true, skipped: true, reason: 'DT ' + dt + ' tidak terdaftar di Monitoring Daily, data tidak dikirim.' };
  const tanggal = String(body.tanggal || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return { error: 'bad_request', message: 'tanggal harus format YYYY-MM-DD.' };
  const batas = Utilities.formatDate(new Date(Date.now() + 86400000), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (tanggal > batas) return { ok: true, skipped: true, reason: 'Tanggal laporan ' + tanggal + ' ada di masa depan, data tidak dikirim.' };
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) return { error: 'bad_request', message: 'rows kosong.' };
  if (rows.length > STOK_MAX_ROWS) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + STOK_MAX_ROWS + ').' };
  const clean = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], sku = String(r[0] || '').trim();
    if (!/^\d+$/.test(sku)) continue;
    clean.push([dt, tanggal, sku, +r[1] || 0, +r[2] || 0, +r[3] || 0, +r[4] || 1, Math.max(0, +r[5] || 0)]);
  }
  if (!clean.length) return { error: 'bad_request', message: 'Tidak ada baris SKU yang valid.' };
  const cache = CacheService.getScriptCache(), rk = 'stok_rl_' + dt;
  if (cache.get(rk)) return { ok: true, skipped: true, reason: 'Terlalu sering mengirim stok untuk DT ' + dt + ', coba lagi sebentar lagi.' };
  cache.put(rk, '1', STOK_MIN_INTERVAL_SEC);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tz = ss.getSpreadsheetTimeZone();
    const all = readObjs_(ss, STOK_TAB).map(o => STOK_HEADER.map(k => o[k] instanceof Date ? Utilities.formatDate(o[k], tz, 'yyyy-MM-dd') : o[k]));
    const keep = all.filter(r => String(r[0]) !== dt), prev = all.filter(r => String(r[0]) === dt);
    if (prev.length) {
      const prevTgl = String(prev[0][1]);
      if (tanggal < prevTgl) return { ok: true, skipped: true, reason: 'Laporan tanggal ' + tanggal + ' lebih lama dari yang tersimpan (' + prevTgl + '), data tidak dikirim.' };
      if (prev.length >= 100 && clean.length < prev.length * 0.5) {
        return { ok: true, skipped: true, reason: 'Jumlah SKU (' + clean.length + ') kurang dari separuh data tersimpan (' + prev.length + '), data tidak dikirim. Upload manual di tool Monitoring jika memang benar.' };
      }
    }
    const bak = ss.getSheetByName(STOK_BACKUP_TAB) || ss.insertSheet(STOK_BACKUP_TAB);
    if (all.length) { writeObjs_(ss, STOK_BACKUP_TAB, STOK_HEADER, all); bak.hideSheet(); }
    writeObjs_(ss, STOK_TAB, STOK_HEADER, keep.concat(clean));
  } finally { lock.releaseLock(); }
  const out = { ok: true, dt: dt, dtNama: reg.nama_dt, rows: clean.length, tanggal: tanggal, wcWarn: STOK_WC_WARN, warnings: [] };
  try { out.warnings = stokWcWarningsForDt_(reg, tanggal, clean); } catch (err) { out.warningsError = String(err); }
  return out;
}

/**
 * Pure. Week cover per parent SKU (LEVEL-9). Stok dijumlah dalam pcs per parent dulu, baru dibagi rata-rata penjualan per minggu.
 * Aturan penjualan meniru assets/stok.js (monthly/metrics): qty karton = GSV ribuan x 1000 / (harga / 1.11), rata-rata 13 minggu
 * = jumlah 3 bulan terakhir (sampai bulan terakhir data jual DT) / (hari / 7), semua bucket dijumlah.
 * in_ = { stok:[{sku,karton,lusin,pcs,isi}], harga:[{sku,isi,mulai,h_new,h_old}], jual:[{sku,bkt,mulai,v}], parentOf:{sku:level9}, today:'YYYY-MM-DD' }
 * return [{ parent, skus, stokPcs, ratePcsMgg, wc }] untuk parent dengan rate > 0, urut wc menurun.
 */
/**
 * Rata-rata jual per SKU dalam pcs per minggu: GSV JUAL_SKU dibagi harga karton ex PPN HARGA_PL, dikali isi.
 * Periode bawaan 3 bulan terakhir data DT; in_.tahun (mis. 2025) = Januari s.d. Desember tahun itu;
 * in_.dari/in_.sampai = indeks bulan (tahun*12 + bulan0), sampai dipotong ke bulan terakhir data.
 * in_ = { harga, jual, stok, today, tahun?, dari?, sampai? }. SKU tanpa harga tidak masuk.
 */
function jualMggPerSku_(in_) {
  const today = String(in_.today || '');
  const hargaBy = Object.create(null);
  (in_.harga || []).forEach(h => { const k = String(h.sku); if (!hargaBy[k]) hargaBy[k] = h; });
  const isiOf = Object.create(null);
  (in_.stok || []).forEach(s => { isiOf[String(s.sku)] = +s.isi || 1; });
  // Bulan terakhir data jual DT (JL) dan deret bulanan per SKU (semua bucket dijumlah)
  let JL = -1;
  const rec = [];
  (in_.jual || []).forEach(r => {
    const p = String(r.mulai).split('-'), i0 = +p[0] * 12 + (+p[1]) - 1, v = String(r.v).split(',').map(Number);
    rec.push({ sku: String(r.sku), i0: i0, v: v });
    JL = Math.max(JL, i0 + v.length - 1);
  });
  const rateOf = Object.create(null);   // sku -> pcs per minggu
  if (JL < 0) return rateOf;
  const monthDays = idx => new Date(Date.UTC(Math.floor(idx / 12), idx % 12 + 1, 0)).getUTCDate();
  const tahun = +in_.tahun || 0, rentang = in_.dari != null && in_.sampai != null;
  const I0 = rentang ? +in_.dari : tahun ? tahun * 12 : JL - 2, I1 = rentang ? Math.min(+in_.sampai, JL) : tahun ? tahun * 12 + 11 : JL;
  if (I1 < I0) return rateOf;
  let hari = 0;
  for (let i = I0; i <= I1; i++) hari += monthDays(i);
  const minggu = hari / 7;
  rec.forEach(r => {
    const h = hargaBy[r.sku];
    if (!h) return;
    const hNew = +h.h_new || 0, hOld = +h.h_old || 0;
    const hp = (h.mulai && String(h.mulai) > today) ? (hOld || hNew) : (hNew || hOld);
    if (!hp) return;
    const price = hp / 1.11, isi = +h.isi || isiOf[r.sku] || 1;
    let kartonTot = 0;
    r.v.forEach((g, k) => { const idx = r.i0 + k; if (idx >= I0 && idx <= I1) kartonTot += (+g || 0) * 1000 / price; });
    rateOf[r.sku] = (rateOf[r.sku] || 0) + kartonTot / minggu * (isiOf[r.sku] || isi);
  });
  return rateOf;
}

function computeStokWc_(in_) {
  const parentOf = in_.parentOf || {};
  const par = sku => parentOf[sku] || sku;
  if (!(in_.jual || []).length) return [];
  const rateOf = jualMggPerSku_(in_);
  const by = Object.create(null);
  const slot = sku => { const p = par(sku); return by[p] || (by[p] = { parent: p, skus: [], stokPcs: 0, ratePcsMgg: 0, wc: null }); };
  (in_.stok || []).forEach(s => {
    const sku = String(s.sku), g = slot(sku);
    g.skus.push(sku);
    g.stokPcs += (+s.karton || 0) * (+s.isi || 1) + (+s.lusin || 0) * 12 + (+s.pcs || 0);
  });
  Object.keys(rateOf).forEach(sku => { slot(sku).ratePcsMgg += rateOf[sku]; });
  return Object.keys(by).map(k => by[k]).filter(g => g.ratePcsMgg > 0)
    .map(g => { g.wc = g.stokPcs / g.ratePcsMgg; return g; })
    .sort((a, b) => b.wc - a.wc);
}

/** Bentuk HARGA_PL (baris readObjs_) untuk computeStokWc_. */
function stokWcHarga_(rows, iso) {
  return rows.map(r => ({ sku: String(r.sku), isi: +r.isi || 1, mulai: iso(r.mulai), h_new: r.h_new === '' ? null : +r.h_new, h_old: r.h_old === '' ? null : +r.h_old }));
}

/** Inti peringatan WC: baca MASTER_PRODUK Sheet DT (LEVEL-9), hitung lewat computeStokWc_, saring >= STOK_WC_WARN. stok = [{sku,karton,lusin,pcs,isi}]. */
function stokWcWarnCore_(reg, stok, harga, jual) {
  const parentOf = Object.create(null);
  const sh = SpreadsheetApp.openById(reg.sheet_id).getSheetByName('MASTER_PRODUK');
  const produk = sh ? sh.getDataRange().getValues() : [];
  if (produk.length) {
    const h = produk[0].map(x => String(x).replace(/\s+/g, ' ').trim().toLowerCase());
    const cS = h.indexOf('skucode'), cB = h.indexOf('level-9');
    if (cS >= 0 && cB >= 0) produk.slice(1).forEach(r => { const a = String(r[cS]).trim(), b = String(r[cB]).trim(); if (a && b) parentOf[a] = b; });
  }
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return computeStokWc_({ stok: stok, harga: harga, jual: jual, parentOf: parentOf, today: today })
    .filter(g => g.wc >= STOK_WC_WARN).slice(0, STOK_WC_MAX_WARN)
    .map(g => ({ parent: g.parent, skus: g.skus, stokPcs: g.stokPcs, ratePcsMgg: Math.round(g.ratePcsMgg * 10) / 10, wc: Math.round(g.wc * 10) / 10 }));
}

/** Peringatan WC besar untuk laporan stok yang baru disimpan. Hanya parent dengan WC >= STOK_WC_WARN, maks STOK_WC_MAX_WARN. */
function stokWcWarningsForDt_(reg, tanggal, clean) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone();
  const iso = v => v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v || '');
  const harga = stokWcHarga_(readObjs_(ss, 'HARGA_PL'), iso);
  const jual = readObjs_(ss, 'JUAL_SKU').filter(r => String(r.dt_kode) === reg.dt_kode).map(r => ({ sku: String(r.sku), bkt: String(r.bkt), mulai: String(r.mulai), v: String(r.v) }));
  const stok = clean.map(r => ({ sku: String(r[2]), karton: r[3], lusin: r[4], pcs: r[5], isi: r[6] }));
  return stokWcWarnCore_(reg, stok, harga, jual);
}

/**
 * Peringatan WC untuk stok TERSIMPAN tiap DT di Cek Stok. perDt[dt] = daftar peringatan, atau { error } bila DT itu gagal.
 * Cache 5 menit per DT (kunci memuat dt_kode, tanggal stok, tanggal daftar harga).
 */
function stokWcPerDt_(dts, stokObjs, hargaObjs, jualObjs, tanggal, iso) {
  const harga = stokWcHarga_(hargaObjs, iso), hTgl = hargaObjs.length ? String(hargaObjs[0].tanggal_pl || '') : '';
  const perDt = Object.create(null);
  dts.forEach(reg => {
    const dt = String(reg.dt_kode);
    if (!tanggal[dt]) return;
    try {
      const key = 'stokwc_v1_' + dt + '_' + tanggal[dt] + '_' + hTgl;
      const hit = cacheGet_(key);
      if (hit) { perDt[dt] = hit.list; return; }
      const stok = stokObjs.filter(r => String(r.dt_kode) === dt).map(r => ({ sku: String(r.sku), karton: +r.karton || 0, lusin: +r.lusin || 0, pcs: +r.pcs || 0, isi: +r.isi || 1 }));
      const jual = jualObjs.filter(r => String(r.dt_kode) === dt).map(r => ({ sku: String(r.sku), bkt: String(r.bkt), mulai: String(r.mulai), v: String(r.v) }));
      const list = stokWcWarnCore_(reg, stok, harga, jual);
      cachePut_(key, { list: list });
      perDt[dt] = list;
    } catch (err) { perDt[dt] = { error: String(err) }; }
  });
  return perDt;
}


// ---- Status aplikasi (spanduk maintenance) ----
// Dibaca publik lewat ?view=status oleh Monitoring Daily, Cek Stok, dan SBA Logbook. Diubah lewat admin-status.html
// dengan kode admin. Kode TIDAK disimpan di repo: hanya hash-nya di Script property ADMIN_HASH.
const STATUS_PROP = 'STATUS_JSON';
const ADMIN_PROP = 'ADMIN_HASH';
const ADMIN_SALT = 'mh-admin-v1:';

function adminHash_(kode) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, ADMIN_SALT + String(kode)));
}

function readStatus_() {
  let s = {};
  try { s = JSON.parse(PropertiesService.getScriptProperties().getProperty(STATUS_PROP) || '{}'); } catch (err) { s = {}; }
  return { mode: 'status', aktif: !!s.aktif, blokir: !!s.blokir, judul: String(s.judul || ''), pesan: String(s.pesan || ''), ts: s.ts || '' };
}

/** null kalau kode benar; kalau salah, objek error. Salah >= 5: tebakan diperlambat; >= 25 dalam 15 menit: semua ditolak. Kode benar tetap diterima di bawah batas keras. */
const ADM_SOFT_LOCK = 5, ADM_HARD_LOCK = 25;   // tebakan salah per 15 menit
function adminAuth_(kode) {
  const cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties();
  const fails = +(cache.get('adm_fail') || 0);
  if (fails >= ADM_HARD_LOCK) return { error: 'terkunci', message: 'Terlalu banyak kode salah. Coba lagi 15 menit lagi.' };
  const h = props.getProperty(ADMIN_PROP);
  if (!h) return { error: 'belum_diatur', message: 'Kode admin belum diatur.' };
  if (adminHash_(kode) !== h) {
    cache.put('adm_fail', String(fails + 1), 900);
    if (fails + 1 >= ADM_SOFT_LOCK) Utilities.sleep(2000);   // perlambat tebakan, tanpa menolak kode benar
    return { error: 'invalid_code', message: 'Kode admin salah.' };
  }
  cache.remove('adm_fail');
  return null;
}

function setStatus_(body) {
  const bad = adminAuth_(String(body.kode || ''));
  if (bad) return bad;
  const mode = String(body.mode || '');
  if (['mati', 'banner', 'blokir'].indexOf(mode) < 0) return { error: 'bad_request', message: 'mode harus mati, banner, atau blokir.' };
  const st = { aktif: mode !== 'mati', blokir: mode === 'blokir', judul: String(body.judul || '').slice(0, 60), pesan: String(body.pesan || '').slice(0, 300), ts: new Date().toISOString() };
  if (st.aktif && !st.pesan.trim()) return { error: 'bad_request', message: 'Pesan wajib diisi.' };
  PropertiesService.getScriptProperties().setProperty(STATUS_PROP, JSON.stringify(st));
  return readStatus_();
}

function gantiKodeAdmin_(body) {
  const bad = adminAuth_(String(body.kode || ''));
  if (bad) return bad;
  const baru = String(body.kodeBaru || '');
  if (baru.length < 8) return { error: 'bad_request', message: 'Kode baru minimal 8 karakter.' };
  PropertiesService.getScriptProperties().setProperty(ADMIN_PROP, adminHash_(baru));
  return { ok: true };
}

/** Pengaturan kode admin pertama kali. Hanya jalan selama ADMIN_HASH belum ada; sesudahnya ditolak (pakai gantiKodeAdmin). */
function klaimKodeAdmin_(body) {
  const props = PropertiesService.getScriptProperties(), lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (props.getProperty(ADMIN_PROP)) return { error: 'sudah_diatur', message: 'Kode admin sudah diatur. Pakai Ganti kode.' };
    const baru = String(body.kodeBaru || '');
    if (baru.length < 8) return { error: 'bad_request', message: 'Kode minimal 8 karakter.' };
    props.setProperty(ADMIN_PROP, adminHash_(baru));
    return { ok: true };
  } finally { lock.releaseLock(); }
}


// ====================== MENU KATEGORI (plan 034) ======================
// Analisa toko per Category Key. Rumus sama dengan halaman By Category v3 di Power BI. Data dari tiga tab Sheet pusat
// (GS_KAT_BULAN, GS_KAT_MINGGU, GS_KAT_PRODUK); format di docs/format-data-kategori.md. Server menghitung pra-agregat per
// (toko, category, brand) dan klien (assets/kat-calc.js) menjumlahkan sesuai filter.

const KAT_CACHE = 'kategori_v3_';   // naikkan versi bila bentuk respons berubah
const KAT_NONE = 'Tanpa kategori';
const KAT_FIELDS = ['t', 'b', 'fy', 'ly', 'ty', 'r13', 'r5', 'lw', 'l2w', 'l3w', 'lm', 'l2m', 'l3m', 'l3', 'mty0', 'mty1', 'mty2', 'mty3', 'mty4', 'mty5', 'mty6', 'mty7', 'mty8', 'mty9', 'mty10', 'mty11',
  'mly0', 'mly1', 'mly2', 'mly3', 'mly4', 'mly5', 'mly6', 'mly7', 'mly8', 'mly9', 'mly10', 'mly11', 'c3'];   // c3 = qty karton 3 bulan terakhir (sama rentangnya dengan l3), untuk RR in CS dan W.C

function katIso_(ms) { const d = new Date(ms); return d.getUTCFullYear() + '-' + (d.getUTCMonth() < 9 ? '0' : '') + (d.getUTCMonth() + 1) + '-' + (d.getUTCDate() < 10 ? '0' : '') + d.getUTCDate(); }
function katMs_(iso) { const p = String(iso).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }

/**
 * Pure. Gabungkan baris bulan dan baris potongan minggu menjadi pra-agregat per seri (dt, toko, division, category, brand).
 * in_ = { bulan: [{periode:'YYYY-MM', dt, o, div, cat, br, v}], minggu: [{awal, akhir:'YYYY-MM-DD', dt, o, div, cat, br, v}] }  (sudah tervalidasi, v angka)
 * Aturan (dua sumber tidak dijumlah untuk hari yang sama):
 *   ty  = baris bulan tahun cutoff (sebelum bulan cutoff) + baris minggu dengan awal sesudah akhir bulan penuh terakhir, sampai cutoff
 *   ly  = baris bulan tahun lalu sebelum bulan cutoff + baris minggu dengan awal >= awal bulan cutoff tahun lalu dan akhir <= LY_END
 *   fy  = semua baris bulan tahun lalu
 *   r13, r5, wk[LW,L2W,L3W] = baris minggu saja; m[LM,L2M,L3M] dari mty/mly (bulan cutoff sendiri dari baris minggu)
 * return null bila tanpa baris minggu, atau { dataUntil, cutoff, lyEnd, hkTy, hkLy, lewatCutoff, mingguLintasBulan, bulanTerlalu, series:[...] }
 */
function computeKategori_(in_) {
  const bulan = in_.bulan || [], minggu = in_.minggu || [], DAY = 86400000;
  let until = '';
  minggu.forEach(r => { if (r.akhir > until) until = r.akhir; });
  // Mode bulanan: tanpa baris minggu, cutoff = akhir bulan terakhir di GS_KAT_BULAN (bulan itu dianggap penuh).
  // RR 13, RR 5, LW, L2W, L3W tidak bisa dihitung (tetap 0, klien menampilkan "–"); YTD LY = bulan yang sama tahun lalu.
  let bulanan = false;
  if (!until) {
    let maxP = '';
    bulan.forEach(r => { if (r.periode > maxP) maxP = r.periode; });
    if (!maxP) return null;
    bulanan = true;
    until = katIso_(Date.UTC(+maxP.slice(0, 4), +maxP.slice(5, 7), 0));
  }
  const um = katMs_(until), cut = bulanan ? um : um - new Date(um).getUTCDay() * DAY, cd = new Date(cut), cy = cd.getUTCFullYear(), cm = cd.getUTCMonth();
  const cutIso = katIso_(cut), lyEnd = bulanan ? Date.UTC(cy - 1, cm + 1, 0) : cut - 364 * DAY, lyEndIso = katIso_(lyEnd);
  const hkTy = Math.round((cut - Date.UTC(cy, 0, 1)) / DAY) + 1, hkLy = Math.round((lyEnd - Date.UTC(cy - 1, 0, 1)) / DAY) + 1;
  const lfmEnd = katIso_(Date.UTC(cy, cm, 0)), lyMonthStart = katIso_(Date.UTC(cy - 1, cm, 1));
  const monthEnd = cut === Date.UTC(cy, cm + 1, 0);
  const from13 = katIso_(cut - 90 * DAY), from5 = katIso_(cut - 34 * DAY), fromLw = katIso_(cut - 6 * DAY), fromL2 = katIso_(cut - 13 * DAY), fromL3 = katIso_(cut - 20 * DAY);
  const map = Object.create(null), order = [];
  const slot = r => {
    const k = r.dt + '\u0001' + r.o + '\u0001' + r.div + '\u0001' + r.cat + '\u0001' + r.br;
    let x = map[k];
    if (!x) { x = map[k] = { dt: r.dt, o: r.o, division: r.div, category: r.cat, brand: r.br, fy: 0, ly: 0, ty: 0, r13: 0, r5: 0, wk: [0, 0, 0], m: [0, 0, 0], l3: 0, mty: new Array(12).fill(0), mly: new Array(12).fill(0), mtyc: new Array(12).fill(0), mlyc: new Array(12).fill(0) }; order.push(x); }
    return x;
  };
  let bulanTerlalu = 0, lewatCutoff = 0, lintas = 0;
  bulan.forEach(r => {
    const y = +r.periode.slice(0, 4), m = +r.periode.slice(5, 7) - 1;
    if (y === cy - 1) { const x = slot(r); x.fy += r.v; x.mly[m] += r.v; x.mlyc[m] += r.c || 0; if (m < cm || (bulanan && m === cm)) x.ly += r.v; }
    else if (y === cy) { if (m > cm || (m === cm && !bulanan)) { bulanTerlalu++; return; } const x = slot(r); x.ty += r.v; x.mty[m] += r.v; x.mtyc[m] += r.c || 0; }
  });
  minggu.forEach(r => {
    if (r.awal.slice(0, 7) !== r.akhir.slice(0, 7)) { lintas++; return; }
    if (r.awal > cutIso) { lewatCutoff++; return; }
    if (r.akhir > cutIso) { lintas++; return; }
    const x = slot(r);
    if (r.awal > lfmEnd && +r.awal.slice(0, 4) === cy) { x.ty += r.v; x.mty[+r.awal.slice(5, 7) - 1] += r.v; x.mtyc[+r.awal.slice(5, 7) - 1] += r.c || 0; }
    if (r.awal >= lyMonthStart && r.akhir <= lyEndIso) x.ly += r.v;
    if (r.awal >= from13) x.r13 += r.v;
    if (r.awal >= from5) x.r5 += r.v;
    if (r.awal >= fromLw) x.wk[0] += r.v; else if (r.awal >= fromL2) x.wk[1] += r.v; else if (r.awal >= fromL3) x.wk[2] += r.v;
  });
  const base = monthEnd ? cm : cm - 1;
  const mval = (x, i) => i >= 0 ? x.mty[i] : x.mly[12 + i];
  const series = [];
  order.forEach(x => {
    x.m = [mval(x, base), mval(x, base - 1), mval(x, base - 2)];
    x.l3 = mval(x, cm) + mval(x, cm - 1) + mval(x, cm - 2);
    const cval = i => i >= 0 ? x.mtyc[i] : x.mlyc[12 + i];
    x.c3 = Math.round((cval(cm) + cval(cm - 1) + cval(cm - 2)) * 100) / 100;
    const rd = v => Math.round(v);
    ['fy', 'ly', 'ty', 'r13', 'r5', 'l3'].forEach(k => { x[k] = rd(x[k]); });
    x.wk = x.wk.map(rd); x.m = x.m.map(rd); x.mty = x.mty.map(rd); x.mly = x.mly.map(rd);
    const all = [x.fy, x.ly, x.ty, x.r13, x.r5, x.l3].concat(x.wk, x.m, x.mty, x.mly);
    if (all.some(v => v !== 0)) series.push(x);
  });
  return { dataUntil: until, cutoff: cutIso, lyEnd: lyEndIso, hkTy: hkTy, hkLy: hkLy, bulanan: bulanan, lewatCutoff: lewatCutoff, mingguLintasBulan: lintas, bulanTerlalu: bulanTerlalu, series: series };
}

/**
 * Menu Kategori. Peran pusat: semua DT. Peran dt: hanya DT sendiri (respons memuat nama toko). Kode akses tidak pernah ada di respons.
 * Respons: { mode:'kategori', cutoff, dataUntil, lyEnd, hkTy, hkLy, dts, salesmen:[{kode,nama,dt}], tokos:[{id,nama,dt,ch,sm}], brands:[{division,category,brand}],
 *   fields, r:[[t,b,fy,ly,ty,r13,r5,lw,l2w,l3w,lm,l2m,l3m,l3,mty x12,mly x12, c3]], stok:{tanggal:{dt:iso}, rows:[[dt,division,category,brand,cs]]}|null, catatan }
 */
function respondKategori_(me, reg) {
  const scope = me.peran === 'dt' ? me.dt_kode : 'ALL';
  const hit = cacheGet_(KAT_CACHE + scope);
  if (hit) return Object.assign({ mode: 'kategori', peran: me.peran, me: { dt_kode: me.peran === 'dt' ? me.dt_kode : '' } }, hit);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const bulanRaw = readObjs_(ss, 'GS_KAT_BULAN'), mingguRaw = readObjs_(ss, 'GS_KAT_MINGGU');
  // GS_KAT_MINGGU boleh kosong (mode bulanan, lihat computeKategori_); GS_KAT_BULAN wajib.
  if (!bulanRaw.length) return { error: 'no_data', tab: ['GS_KAT_BULAN'], message: 'Data Kategori belum diisi. Isi tab GS_KAT_BULAN di Sheet pusat.' };

  const allDts = reg.filter(x => x.peran === 'dt');
  const known = Object.create(null), mine = Object.create(null), dtOf = Object.create(null);
  allDts.forEach(x => { known[x.dt_kode] = true; if (me.peran !== 'dt' || x.dt_kode === me.dt_kode) { mine[x.dt_kode] = true; dtOf[x.dt_kode] = x; } });
  const tokoRows = readObjs_(ss, 'GS_TOKO'), tokoOf = Object.create(null);
  tokoRows.forEach(t => { tokoOf[String(t.dist_kode).trim() + '|' + String(t.outlet_kode).trim()] = t; });
  // Toko yang tidak ada di GS_TOKO tetap dipakai bila baris data membawa outlet_nama (ekspor Power BI); channel dari kolom channel.
  bulanRaw.concat(mingguRaw).forEach(r => {
    const k = String(r.dist_kode).trim() + '|' + String(r.outlet_kode).trim(), nm = str_(r.outlet_nama).trim();
    if (!tokoOf[k] && nm) tokoOf[k] = { outlet_nama: nm, channel: str_(r.channel).trim() };
  });
  const cat = { tanggalRusak: 0, gsvRusak: 0, tokoTakDikenal: 0, dtTakDikenal: 0 };
  const norm = (r, mkDates) => {
    const dt = String(r.dist_kode).trim(), o = String(r.outlet_kode).trim();
    if (!known[dt]) { cat.dtTakDikenal++; return null; }
    if (!mine[dt]) return null;
    const d = mkDates(r); if (!d) { cat.tanggalRusak++; return null; }
    const v = numOrNull_(r.gsv); if (v === null) { cat.gsvRusak++; return null; }
    if (!tokoOf[dt + '|' + o]) { cat.tokoTakDikenal++; return null; }
    if (v === 0) return null;
    const c = str_(r.category).trim();
    return Object.assign(d, { dt: dt, o: o, div: str_(r.division).trim() || KAT_NONE, cat: c || KAT_NONE, br: str_(r.brand).trim() || KAT_NONE, v: v, c: numOrNull_(r.cs) || 0 });
  };
  const bulan = [], minggu = [];
  bulanRaw.forEach(r => { const x = norm(r, q => { const p = cellText_(q.periode, ss, 'yyyy-MM'); return validMonth_(p) ? { periode: p } : null; }); if (x) bulan.push(x); });
  mingguRaw.forEach(r => {
    const x = norm(r, q => { const a = cellText_(q.awal, ss, 'yyyy-MM-dd'), b = cellText_(q.akhir, ss, 'yyyy-MM-dd'); return validDay_(a) && validDay_(b) && a <= b ? { awal: a, akhir: b } : null; });
    if (x) minggu.push(x);
  });
  const res = computeKategori_({ bulan: bulan, minggu: minggu });
  if (!res) return { error: 'no_data', tab: ['GS_KAT_BULAN', 'GS_KAT_MINGGU'], message: 'Data Kategori belum diisi. Tab GS_KAT_BULAN dan GS_KAT_MINGGU tidak punya baris yang sah.' };

  // Indeks toko dan brand (bilangan bulat) supaya respons kecil.
  const tokoIdx = Object.create(null), brandIdx = Object.create(null), tokos = [], brands = [], salesmen = [], tidakAda = [];
  res.series.forEach(x => {
    const tk = x.dt + '|' + x.o;
    if (tokoIdx[tk] === undefined) { const t = tokoOf[tk]; tokoIdx[tk] = tokos.length; tokos.push({ id: x.o, nama: str_(t.outlet_nama).trim(), dt: x.dt, ch: str_(t.channel).trim(), sm: -1 }); }
    const bk = x.division + '\u0001' + x.category + '\u0001' + x.brand;
    if (brandIdx[bk] === undefined) { brandIdx[bk] = brands.length; brands.push({ division: x.division, category: x.category, brand: x.brand }); }
  });
  // Salesman per toko: atribusi yang sama dengan ranking (qty bersih terbanyak, computeSalesRank_ lewat salesRankForDt_, cache bersama).
  try {
    const cfg = readGsCfg_(ss), smIdx = Object.create(null);
    allDts.filter(x => mine[x.dt_kode] && x.sheet_id).forEach(x => {
      const rk = salesRankForDt_(x, cfg, 'semua');
      if (!rk || rk.error || !rk.total) { tidakAda.push(x.dt_kode); return; }
      const names = rk.total.names || {};
      (rk.total.stores || []).forEach(s => {
        const ti = tokoIdx[x.dt_kode + '|' + String(s.o).trim()]; if (ti === undefined) return;
        const k = x.dt_kode + '|' + s.sm;
        if (smIdx[k] === undefined) { smIdx[k] = salesmen.length; salesmen.push({ kode: String(s.sm), nama: String(names[s.sm] || s.sm), dt: x.dt_kode }); }
        tokos[ti].sm = smIdx[k];
      });
    });
  } catch (err) { allDts.forEach(x => { if (mine[x.dt_kode] && tidakAda.indexOf(x.dt_kode) < 0) tidakAda.push(x.dt_kode); }); }

  const rows = res.series.map(x => [tokoIdx[x.dt + '|' + x.o], brandIdx[x.division + '\u0001' + x.category + '\u0001' + x.brand], x.fy, x.ly, x.ty, x.r13, x.r5].concat(x.wk, x.m, [x.l3], x.mty, x.mly, [x.c3]));
  const st = katStok_(ss, mine, cat);
  const body = {
    cutoff: res.cutoff, dataUntil: res.dataUntil, lyEnd: res.lyEnd, hkTy: res.hkTy, hkLy: res.hkLy, bulanan: res.bulanan,
    dts: allDts.filter(x => mine[x.dt_kode]).map(x => ({ kode: x.dt_kode, nama: x.nama_dt })),
    salesmen: salesmen, tokos: tokos, brands: brands, fields: KAT_FIELDS, r: rows, stok: st,
    catatan: { tanggalRusak: cat.tanggalRusak, gsvRusak: cat.gsvRusak, tokoTakDikenal: cat.tokoTakDikenal, dtTakDikenal: cat.dtTakDikenal, mingguLintasBulan: res.mingguLintasBulan,
      lewatCutoff: res.lewatCutoff, bulanTerlalu: res.bulanTerlalu, skuTanpaKategori: cat.skuTanpaKategori || 0, salesmanTidakTersedia: tidakAda },
  };
  cachePut_(KAT_CACHE + scope, body);
  return Object.assign({ mode: 'kategori', peran: me.peran, me: { dt_kode: me.peran === 'dt' ? me.dt_kode : '' } }, body);
}

const KAT_TABS = ['GS_KAT_BULAN', 'GS_KAT_MINGGU', 'GS_KAT_PRODUK'];
const KAT_LOAD_MAX = 20000;
/**
 * POST action 'muatKategori' (kode peran pusat saja): isi tab GS_KAT_* di Sheet pusat per potongan.
 * body = { code, tab, header:[...], rows:[[...]], mulai:true (kosongkan tab lalu tulis header), selesai:true (hapus cache Kategori) }
 */
function muatKategori_(body) {
  const reg = readRegistry_(), me = reg.find(x => x.kode_akses === String(body.code || '').trim());
  if (!me || me.peran !== 'pusat') { noteBadCode_(); return { error: 'invalid_code' }; }
  const tab = String(body.tab || '');
  if (KAT_TABS.indexOf(tab) < 0) return { error: 'bad_request', message: 'tab harus salah satu dari ' + KAT_TABS.join(', ') };
  const header = Array.isArray(body.header) ? body.header.map(h => String(h).trim()) : null, rows = Array.isArray(body.rows) ? body.rows : [];
  if (!header || !header.length || header.length > 20) return { error: 'bad_request', message: 'header tidak sah' };
  if (rows.length > KAT_LOAD_MAX) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + KAT_LOAD_MAX + ' per potongan)' };
  if (rows.some(r => !Array.isArray(r) || r.length !== header.length)) return { error: 'bad_request', message: 'setiap baris harus sepanjang header' };
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(tab);
    if (!sh) sh = ss.insertSheet(tab);
    if (body.mulai) {
      sh.clearContents();
      sh.getRange(1, 1, 1, header.length).setValues([header]);
      sh.setFrozenRows(1);
    } else {
      const cur = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(h => String(h).trim());
      if (cur.slice(0, header.length).join('|') !== header.join('|')) return { error: 'bad_request', message: 'header berbeda dengan isi tab; kirim potongan pertama dengan mulai:true' };
    }
    // Teks diawali apostrof supaya kode toko 18 digit dan periode YYYY-MM tidak diubah Sheets menjadi angka atau tanggal.
    const clean = rows.map(r => r.map(c => typeof c === 'number' && isFinite(c) ? c : "'" + String(c == null ? '' : c).replace(/^'+/, '')));
    if (clean.length) {
      const start = sh.getLastRow() + 1;
      if (sh.getMaxRows() < start + clean.length - 1) sh.insertRowsAfter(sh.getMaxRows(), start + clean.length - 1 - sh.getMaxRows());
      sh.getRange(start, 1, clean.length, header.length).setValues(clean);
    }
    if (body.selesai) { cacheClearKey_(KAT_CACHE + 'ALL'); reg.filter(x => x.peran === 'dt').forEach(x => cacheClearKey_(KAT_CACHE + x.dt_kode)); }
    return { ok: true, tab: tab, ditulis: clean.length, total: sh.getLastRow() - 1 };
  } finally { lock.releaseLock(); }
}

/** Stok SOH ekuivalen karton per DT x category dari STOK_GUDANG terbaru per DT, dipetakan SKU -> category lewat GS_KAT_PRODUK. null bila tak bisa dipetakan. */
function katStok_(ss, mine, cat) {
  const produk = readObjs_(ss, 'GS_KAT_PRODUK'), stok = readObjs_(ss, 'STOK_GUDANG').filter(r => mine[String(r.dt_kode)]);
  if (!produk.length || !stok.length) return null;
  const catOf = Object.create(null);   // sku -> 'division\u0001category\u0001brand'
  produk.forEach(p => { const k = str_(p.sku).trim(); if (k) catOf[k] = [str_(p.division).trim() || KAT_NONE, str_(p.category).trim() || KAT_NONE, str_(p.brand).trim() || KAT_NONE].join('\u0001'); });
  const iso = v => cellText_(v, ss, 'yyyy-MM-dd'), tanggal = Object.create(null);
  stok.forEach(r => { const dt = String(r.dt_kode), t = iso(r.tanggal); if (!tanggal[dt] || t > tanggal[dt]) tanggal[dt] = t; });
  const sum = Object.create(null), tanpa = Object.create(null);
  stok.forEach(r => {
    const dt = String(r.dt_kode); if (iso(r.tanggal) !== tanggal[dt]) return;
    const isi = +r.isi || 1, cs = ((+r.karton || 0) * isi + (+r.lusin || 0) * 12 + (+r.pcs || 0)) / isi;   // konversi sama dengan computeStokWc_ (pcs total / isi)
    const sku = str_(r.sku).trim(), c = catOf[sku] || [KAT_NONE, KAT_NONE, KAT_NONE].join('\u0001');
    if (!catOf[sku] && cs > 0) tanpa[sku] = true;
    sum[dt + '\u0001' + c] = (sum[dt + '\u0001' + c] || 0) + cs;
  });
  cat.skuTanpaKategori = Object.keys(tanpa).length;
  // rows: [dt, division, category, brand, cs]
  return { tanggal: tanggal, rows: Object.keys(sum).sort().map(k => { const p = k.split('\u0001'); return [p[0], p[1], p[2], p[3], Math.round(sum[k] * 10) / 10]; }) };
}

// ====== PO IDM ======
// Halaman PO IDM (spec docs/superpowers/specs/2026-11-27-po-idm-design.md): skrip hanya menyimpan dan membaca, perhitungan di halaman.
const PO_TABS = { po: 'PO_IDM', dtl: 'PO_IDM_DTL', kirim: 'PO_IDM_KIRIM', map: 'PLU_MAP', harga: 'HARGA_IDM', barkos: 'BARKOS', jenis: 'PO_IDM_JENIS', item: 'IDM_ITEM_AKTIF', it: 'INTRANSIT', itm: 'INTRANSIT_MASUK' };
const PO_HEADERS = {
  PO_IDM: ['no_po', 'dt_kode', 'kode_zip', 'tgl_po', 'tgl_expired', 'div', 'top', 'krm_ke', 'total', 'diunggah_pada', 'diunggah_oleh', 'revisi_dari'],
  PO_IDM_DTL: ['no_po', 'plu', 'barcode_po', 'nama', 'isi', 'qty_ctn', 'fr', 'hrg_sat', 'diskon', 'disc_rinci', 'ppn', 'jumlah'],
  PO_IDM_KIRIM: ['no_po', 'plu', 'qty_kirim_ctn', 'mode', 'oleh', 'pada'],
  PLU_MAP: ['plu', 'barcode', 'material', 'deskripsi', 'diunggah_pada', 'jenis', 'oleh'],
  HARGA_IDM: ['sku', 'barcode', 'isi', 'mulai', 'harga', 'tanggal_pl'],
  PO_IDM_JENIS: ['no_po', 'dt_kode', 'jenis', 'oleh', 'pada'],
  BARKOS: ['minggu', 'cab', 'plu', 'desc', 'barcode', 'stock_oh', 'stock_it', 'remarks_cf', 'lama', 'diunggah_pada', 'dt_kode', 'sumber'],
  IDM_ITEM_AKTIF: ['plu', 'deskripsi', 'status', 'frac', 'supplier', 'barcode', 'diunggah_pada', 'oleh'],
  INTRANSIT: ['dt_kode', 'shipment', 'status', 'tgl_kirim', 'eta', 'rencana', 'material', 'deskripsi', 'qty_ctn', 'diunggah_pada', 'diunggah_oleh'],
  INTRANSIT_MASUK: ['dt_kode', 'shipment', 'oleh', 'pada'],
};
const PO_MAX_IT = 5000;
const PO_MAX_PO = 300, PO_MAX_LINES = 6000, PO_MAX_MAP = 20000, PO_MAX_BARKOS = 2000, PO_MAX_ITEM = 3000, PO_WINDOW_DAYS = 60, PO_BARKOS_HIST = 12;
const PO_TZ = 'Asia/Jayapura';   // WIT: "hari ini" halaman PO IDM
const PO_FORBIDDEN = 'Halaman ini belum tersedia untuk DT Anda.';

/** Hari ini di WIT, YYYY-MM-DD. */
function poToday_() { return Utilities.formatDate(new Date(), PO_TZ, 'yyyy-MM-dd'); }
/** Waktu sekarang di WIT, ISO dengan offset. */
function poNow_() { return Utilities.formatDate(new Date(), PO_TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"); }
/** YYYY-MM-DD digeser n hari (kalender UTC murni). */
function poShift_(iso, n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
/** dt_kode yang berhak (Script Property PO_IDM_DTS, dipisah koma). Kosong = tidak ada. */
function poDts_() {
  return String(PropertiesService.getScriptProperties().getProperty('PO_IDM_DTS') || '').split(',').map(x => x.trim()).filter(Boolean);
}
/** Cakupan DT untuk halaman PO IDM: { dt_kode, nama_dt } atau { error }. */
function poIdmScope_(me, reg, dtWanted) {
  const allowed = poDts_(), forbidden = { error: 'forbidden', message: PO_FORBIDDEN };
  const find = k => reg.find(x => x.peran === 'dt' && x.dt_kode === k && x.sheet_id);
  if (me.peran === 'pusat') {
    const k = dtWanted || allowed.find(a => find(a));
    if (!k || allowed.indexOf(k) < 0) return forbidden;
    const r = find(k);
    return r ? { dt_kode: r.dt_kode, nama_dt: r.nama_dt } : { error: 'unknown_dt' };
  }
  if (dtWanted && dtWanted !== me.dt_kode) return forbidden;
  if (!me.dt_kode || allowed.indexOf(me.dt_kode) < 0) return forbidden;
  return { dt_kode: me.dt_kode, nama_dt: me.nama_dt };
}
/** Cek kode akses (POST) + cakupan. Hasil { me, reg, scope } atau { error }. needScope=false: hanya pusat yang lolos (tanpa dt). */
function poIdmAuth_(body, pusatSaja) {
  const code = String(body.code || '').trim();
  if (!code) return { error: 'missing_code' };
  const reg = readRegistry_(), me = findMe_(reg, code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  if (pusatSaja) return me.peran === 'pusat' ? { me, reg } : { error: 'forbidden', message: 'Hanya kode pusat yang boleh melakukan ini.' };
  const scope = poIdmScope_(me, reg, String(body.dt || '').trim());
  return scope.error ? scope : { me, reg, scope };
}
/** Penanda pelaku: peran:dt_kode saja, tidak pernah kode akses. */
function poOleh_(me) { return me.peran === 'pusat' ? 'pusat:' : 'dt:' + me.dt_kode; }
/** Baris tab (readObjs_) sebagai array sesuai header; tanggal Date dijadikan teks. */
function poRowsOf_(ss, tab) {
  const h = PO_HEADERS[tab];
  return readObjs_(ss, tab).map(o => h.map(k => o[k] instanceof Date ? Utilities.formatDate(o[k], PO_TZ, 'yyyy-MM-dd') : (o[k] === undefined || o[k] === null ? '' : o[k])));
}
const poNum_ = v => { const n = numOrNull_(v); return n === null ? 0 : n; };
const poFin_ = v => typeof v === 'number' ? isFinite(v) && v >= 0 : (typeof v === 'string' && v.trim() !== '' && isFinite(+v) && +v >= 0);
const poTxt_ = (v, max) => str_(v).slice(0, max || 200);

function idmKeluargaSku_(rows, needed) {
  const header = rows[0] || [];
  const skuCol = rankColIdx_(header, ['SKUCode']);
  const parent = rankColIdx_(header, ['parent_sku']);
  const pack = rankColIdx_(header, ['LEVEL-9', 'basepack']);
  const barcode = rankColIdx_(header, ['barcode']);
  const nama = [rankColIdx_(header, ['parent_desc']), rankColIdx_(header, ['nama_basepack'])];
  const result = Object.create(null);
  const code = value => {
    const id = String(value == null ? '' : value).trim();
    return /^(0+|-+|#?N\/A|NULL|LAINNYA|UNKNOWN)$/i.test(id) ? '' : id;
  };
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i], sku = code(row[skuCol]);
    if (!sku || !needed.has(sku)) continue;
    const entry = [code(row[parent]), code(row[pack]), code(row[barcode])];
    if (entry[0] || entry[1]) result[sku] = entry.concat(nama.map(i => i < 0 ? '' : code(row[i])).find(Boolean) || '');
  }
  return result;
}

/**
 * Pure. Versi tiap baris Barkos (satu DT): kolom sumber bila terisi; baris lama tanpa sumber ditebak per minggu:
 * report IDM punya hari tidak ada BPB dan tanpa Remarks CF, selain itu CF ULI. rows = objek { minggu, lama, remarks_cf, sumber }.
 */
function barkosSumber_(rows) {
  const w = Object.create(null);
  rows.forEach(r => { if (str_(r.sumber)) return; const k = String(+r.minggu), x = w[k] || (w[k] = { lama: false, rem: false }); if (str_(r.lama)) x.lama = true; if (str_(r.remarks_cf)) x.rem = true; });
  return rows.map(r => str_(r.sumber) || (w[String(+r.minggu)].lama && !w[String(+r.minggu)].rem ? 'idm' : 'cf'));
}
/** Pure. { idm|cf: { pada, barkos: { minggu, sumber, rows }, hist: [{ minggu, pada, plu }] } }, hanya versi yang ada isinya. */
function barkosPerVersi_(bk) {
  const src = barkosSumber_(bk), out = {};
  ['idm', 'cf'].forEach(v => {
    const mine = bk.filter((r, i) => src[i] === v && +r.minggu > 0);
    if (!mine.length) return;
    // Barkos terbaru = unggahan terakhir (diunggah_pada), bukan nomor minggu terbesar: nomor minggu tidak punya tahun (W1 Januari harus menang atas W52 Desember)
    let minggu = 0, terbaru = '';
    mine.forEach(r => { const t = str_(r.diunggah_pada), m = +r.minggu; if (t > terbaru || (t === terbaru && m > minggu)) { terbaru = t; minggu = m; } });
    // Riwayat untuk tren: per minggu tersimpan, urut waktu unggah, maks PO_BARKOS_HIST terakhir
    const hist = Object.create(null);
    mine.forEach(r => { const m = +r.minggu, t = str_(r.diunggah_pada), h = hist[m] || (hist[m] = { minggu: m, pada: '', plu: [] }); if (t > h.pada) h.pada = t; h.plu.push(str_(r.plu)); });
    out[v] = { pada: terbaru,
      barkos: { minggu: minggu, sumber: v, rows: mine.filter(r => +r.minggu === minggu).map(r => ({ cab: str_(r.cab), plu: str_(r.plu), desc: str_(r.desc), barcode: str_(r.barcode),
        stock_oh: numOrNull_(r.stock_oh), stock_it: numOrNull_(r.stock_it), remarks_cf: str_(r.remarks_cf), lama: numOrNull_(r.lama) })) },
      hist: Object.keys(hist).map(k => hist[k]).sort((a, b) => a.pada < b.pada ? -1 : a.pada > b.pada ? 1 : a.minggu - b.minggu).slice(-PO_BARKOS_HIST) };
  });
  return out;
}

function respondPoIdm_(me, reg, dtWanted, hal) {
  const sc = poIdmScope_(me, reg, dtWanted);
  if (sc.error) return sc;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const today = poToday_(), batas = poShift_(today, -PO_WINDOW_DAYS);
  const iso = v => cellText_(v, ss, 'yyyy-MM-dd');
  const hdr = readObjs_(ss, PO_TABS.po).filter(r => str_(r.dt_kode) === sc.dt_kode && iso(r.tgl_expired) >= batas);
  const ok = Object.create(null); hdr.forEach(r => { ok[str_(r.no_po)] = true; });
  const lines = Object.create(null);
  readObjs_(ss, PO_TABS.dtl).forEach(r => {
    const no = str_(r.no_po); if (!ok[no]) return;
    (lines[no] = lines[no] || []).push({ plu: str_(r.plu), barcode_po: str_(r.barcode_po), nama: str_(r.nama), isi: poNum_(r.isi), qty_ctn: poNum_(r.qty_ctn), fr: poNum_(r.fr),
      hrg_sat: poNum_(r.hrg_sat), diskon: poNum_(r.diskon), disc_rinci: str_(r.disc_rinci), ppn: poNum_(r.ppn), jumlah: poNum_(r.jumlah) });
  });
  const po = hdr.map(r => ({ no_po: str_(r.no_po), dt_kode: str_(r.dt_kode), kode_zip: str_(r.kode_zip), tgl_po: iso(r.tgl_po), tgl_expired: iso(r.tgl_expired), div: str_(r.div),
    top: poNum_(r.top), krm_ke: str_(r.krm_ke), total: numOrNull_(r.total), diunggah_pada: str_(r.diunggah_pada), diunggah_oleh: str_(r.diunggah_oleh), revisi_dari: str_(r.revisi_dari), lines: lines[str_(r.no_po)] || [] }));
  // kirim: grup baris terbaru (pada terbesar) per no_po; baris satu konfirmasi berbagi pada
  const kRows = readObjs_(ss, PO_TABS.kirim).filter(r => ok[str_(r.no_po)]), latest = Object.create(null);
  kRows.forEach(r => { const no = str_(r.no_po), p = str_(r.pada); if (!(no in latest) || p > latest[no]) latest[no] = p; });
  // edit = berapa kali konfirmasi PO diubah sesudah konfirmasi pertama (jumlah grup pada - 1)
  const grup = Object.create(null); kRows.forEach(r => { const no = str_(r.no_po); (grup[no] = grup[no] || Object.create(null))[str_(r.pada)] = true; });
  const kirim = Object.create(null);
  kRows.forEach(r => {
    const no = str_(r.no_po); if (str_(r.pada) !== latest[no]) return;
    const k = kirim[no] || (kirim[no] = { mode: str_(r.mode), oleh: str_(r.oleh), pada: str_(r.pada), edit: Object.keys(grup[no]).length - 1, lines: {} });
    if (str_(r.plu)) k.lines[str_(r.plu)] = poNum_(r.qty_kirim_ctn);
  });
  // jenis: tanda manual jenis PO (reguler/cmo/lain) per no_po; tanpa tanda = halaman menentukan dari umur PO
  const jenis = Object.create(null);
  readObjs_(ss, PO_TABS.jenis).forEach(r => { const no = str_(r.no_po); if (ok[no] && str_(r.dt_kode) === sc.dt_kode) jenis[no] = str_(r.jenis); });
  // stok: laporan terbaru DT ini
  const stokAll = readObjs_(ss, 'STOK_GUDANG').filter(r => str_(r.dt_kode) === sc.dt_kode);
  let stokTanggal = '';
  stokAll.forEach(r => { const t = iso(r.tanggal); if (t > stokTanggal) stokTanggal = t; });
  const stok = stokAll.filter(r => iso(r.tanggal) === stokTanggal).map(r => [str_(r.sku), poNum_(r.karton), poNum_(r.lusin), poNum_(r.pcs), poNum_(r.isi) || 1]);
  const skuBc = {}, hargaObjs = readObjs_(ss, PO_TABS.harga);
  readObjs_(ss, 'HARGA_PL').forEach(r => { if (str_(r.sku) && str_(r.barcode)) skuBc[str_(r.sku)] = str_(r.barcode); });
  hargaObjs.forEach(r => { if (str_(r.sku) && str_(r.barcode)) skuBc[str_(r.sku)] = str_(r.barcode); });
  const harga = hargaObjs.map(r => [str_(r.sku), str_(r.barcode), poNum_(r.isi), iso(r.mulai), poNum_(r.harga)]);
  // pluMap: [plu, barcode, jenis 'uli'|'non_uli', nama, sku, oleh, pada]. oleh terisi = ditandai manual dari halaman (bukan dari file master).
  const pluMap = readObjs_(ss, PO_TABS.map).map(r => [str_(r.plu), str_(r.jenis) === 'non_uli' ? '' : str_(r.barcode), str_(r.jenis) === 'non_uli' ? 'non_uli' : 'uli',
    str_(r.deskripsi), str_(r.material), str_(r.oleh), cellText_(r.diunggah_pada, ss, "yyyy-MM-dd'T'HH:mm:ss")]);
  // Barkos dua versi: report IDM dan report CF ULI, masing-masing dengan minggu terbaru dan riwayat sendiri. barkos/barkosHist = versi yang terakhir diunggah.
  const barkosVersi = barkosPerVersi_(readObjs_(ss, PO_TABS.barkos).filter(r => str_(r.dt_kode) === sc.dt_kode));
  const versiBaru = Object.keys(barkosVersi).sort((a, b) => barkosVersi[a].pada < barkosVersi[b].pada ? 1 : -1)[0];
  const barkos = versiBaru ? barkosVersi[versiBaru].barkos : null, barkosHist = versiBaru ? barkosVersi[versiBaru].hist : [];
  // Stock SKU aktif: daftar item aktif IDM (unggahan pusat) dan rata-rata jual DT per SKU (pcs/minggu) dari Januari tahun berjalan
  // sampai bulan tertutup terakhir (bulan sebelum bulan ini), dipotong ke bulan terakhir data JUAL_SKU. jualPeriode memberi rentang
  // nyata supaya halaman bisa mengingatkan bila data belum sampai closing bulan lalu.
  const itemObjs = readObjs_(ss, PO_TABS.item), itemAktif = itemObjs.map(r => [str_(r.plu), str_(r.deskripsi), str_(r.status), str_(r.frac), str_(r.supplier), str_(r.barcode)]);
  const itemPada = itemObjs.reduce((m, r) => { const t = cellText_(r.diunggah_pada, ss, "yyyy-MM-dd'T'HH:mm:ss"); return t > m ? t : m; }, '');   // kapan daftar terakhir diganti
  const jualMgg = Object.create(null), tutupAbs = +today.slice(0, 4) * 12 + (+today.slice(5, 7)) - 2, dariAbs = Math.floor(tutupAbs / 12) * 12;
  const ym = i => Math.floor(i / 12) + '-' + (i % 12 < 9 ? '0' : '') + (i % 12 + 1);
  let jualPeriode = null;
  if (itemAktif.length) {
    const jual = readObjs_(ss, 'JUAL_SKU').filter(r => str_(r.dt_kode) === sc.dt_kode).map(r => ({ sku: str_(r.sku), bkt: str_(r.bkt), mulai: str_(r.mulai), v: str_(r.v) }));
    const base = { harga: stokWcHarga_(readObjs_(ss, 'HARGA_PL'), iso), jual: jual, stok: stok.map(x => ({ sku: x[0], isi: x[4] })), today: today };
    let JL = -1;
    jual.forEach(r => { const p = String(r.mulai).split('-'); JL = Math.max(JL, +p[0] * 12 + (+p[1]) - 1 + String(r.v).split(',').length - 1); });
    const sampai = Math.min(tutupAbs, JL);
    if (sampai >= dariAbs) {
      const rate = jualMggPerSku_(Object.assign({ dari: dariAbs, sampai: tutupAbs }, base));
      Object.keys(rate).forEach(k => { if (rate[k] > 0) jualMgg[k] = Math.round(rate[k] * 10) / 10; });
    }
    jualPeriode = { dari: ym(dariAbs), sampai: sampai >= dariAbs ? ym(sampai) : '', tutup: ym(tutupAbs) };
  }
  const intransit = intransitOf_(ss, sc.dt_kode, iso);
  const dts = me.peran === 'pusat' ? poDts_().map(k => reg.find(x => x.peran === 'dt' && x.dt_kode === k && x.sheet_id)).filter(Boolean).map(x => ({ kode: x.dt_kode, nama: x.nama_dt })) : [];
  const out = { mode: 'poidm', peran: me.peran, dt: { kode: sc.dt_kode, nama: sc.nama_dt }, dts: dts, today: today, stokTanggal: stokTanggal,
    po: po, kirim: kirim, stok: stok, skuBc: skuBc, harga: harga, pluMap: pluMap, barkos: barkos, barkosVersi: barkosVersi, jenis: jenis, barkosHist: barkosHist, itemAktif: itemAktif, itemPada: itemPada, jualMgg: jualMgg, jualPeriode: jualPeriode, intransit: intransit };
  if (hal === 'stok' && itemAktif.length) { try { Object.assign(out, idmRingkasData_(ss, reg, sc, tutupAbs)); } catch (err) { out.ringkasError = String(err); } }
  if ((hal === 'stok' && itemAktif.length) || (hal === 'barkos' && barkos)) {
    try {
      const dt = reg.find(r => r.peran === 'dt' && r.dt_kode === sc.dt_kode);
      const master = SpreadsheetApp.openById(dt.sheet_id).getSheetByName('MASTER_PRODUK');
      const needed = new Set(Object.keys(skuBc));
      stok.forEach(row => needed.add(String(row[0])));
      if (intransit) intransit.rows.forEach(row => needed.add(String(row[1])));
      out.keluargaSku = idmKeluargaSku_(master.getDataRange().getValues(), needed);
      if (!Object.keys(out.keluargaSku).length) out.keluargaError = true;
    } catch (err) {
      out.keluargaError = true;
    }
  }
  return out;
}

/**
 * Data ringkasan Stock SKU Aktif per BU > kategori > brand (hanya halaman Stock, ?hal=stok):
 *   hierList + hierSku {sku: indeks}: [division, category, brand] dari GS_KAT_PRODUK (baris LAINNYA dianggap belum terpetakan).
 *   brandKat [[division, category, brand]] dan skuBrand {sku: brand pricelist}: bahan halaman menebak SKU/PLU tanpa hierarki.
 *   idmOmzet: GSV toko IDM DT ini (nama toko memuat IDM atau INDOMARET, mis. DC IDM PRISMATAMA) per brand, Januari tahun berjalan
 *         sampai bulan tertutup terakhir yang datanya penuh. Sumber = data Dashboard Performa (respondKategori_, cache bersama).
 */
function idmRingkasData_(ss, reg, sc, tutupAbs) {
  const k = respondKategori_({ peran: 'dt', dt_kode: sc.dt_kode }, reg);
  const hierList = [], hierIdx = Object.create(null), hierSku = Object.create(null), brandKat = [], brandSeen = Object.create(null), skuBrand = Object.create(null);
  const kosong = v => { const n = str_(v).trim().toUpperCase(); return !n || n === 'LAINNYA' || n === KAT_NONE.toUpperCase(); };
  const tambahBrand = h => { const key = h.join('\u0001').toUpperCase(); if (!brandSeen[key]) { brandSeen[key] = true; brandKat.push(h); } };
  readObjs_(ss, 'GS_KAT_PRODUK').forEach(p => {
    const sku = str_(p.sku).trim(), h = [str_(p.division).trim(), str_(p.category).trim(), str_(p.brand).trim()];
    if (!sku || kosong(h[0]) || kosong(h[1]) || kosong(h[2])) return;   // LAINNYA = belum terpetakan, bukan BU
    const key = h.join('\u0001'); if (hierIdx[key] === undefined) { hierIdx[key] = hierList.length; hierList.push(h); }
    hierSku[sku] = hierIdx[key]; tambahBrand(h);
  });
  ((k && k.brands) || []).forEach(b => { const h = [str_(b.division).trim(), str_(b.category).trim(), str_(b.brand).trim()]; if (!kosong(h[0]) && !kosong(h[1]) && !kosong(h[2])) tambahBrand(h); });
  // Brand pricelist hanya untuk SKU tanpa hierarki; kategorinya ditentukan halaman (satu brand bisa banyak kategori)
  readObjs_(ss, 'HARGA_PL').forEach(r => { const sku = str_(r.sku).trim(), b = str_(r.brand).trim(); if (sku && b && hierSku[sku] === undefined) skuBrand[sku] = b; });
  const res = { hierList: hierList, hierSku: hierSku, brandKat: brandKat, skuBrand: skuBrand, idmOmzet: null };
  if (!k || k.error || !k.r) return res;
  // Bulan penuh terakhir menurut dataUntil; rentang = Januari tahun bulan tertutup s.d. min(bulan tertutup, bulan penuh terakhir)
  const du = String(k.dataUntil || ''), dy = +du.slice(0, 4), dm = +du.slice(5, 7) - 1, dd = +du.slice(8, 10);
  const endOfMonth = new Date(Date.UTC(dy, dm + 1, 0)).getUTCDate();
  const penuhAbs = dy * 12 + dm - (dd >= endOfMonth ? 0 : 1);
  const sampai = Math.min(tutupAbs, penuhAbs), dari = Math.floor(tutupAbs / 12) * 12, cy = +String(k.cutoff).slice(0, 4);
  const ym = i => Math.floor(i / 12) + '-' + (i % 12 < 9 ? '0' : '') + (i % 12 + 1);
  const toko = [], tokoOk = Object.create(null);
  k.tokos.forEach((t, i) => { if (t.dt === sc.dt_kode && /\bIDM\b|INDOMARET/i.test(t.nama)) { tokoOk[i] = true; toko.push(t.nama); } });
  const f0 = k.fields.indexOf(Math.floor(dari / 12) === cy ? 'mty0' : 'mly0'), sum = Object.create(null);
  if (sampai >= dari && f0 >= 0 && Math.floor(dari / 12) >= cy - 1) {
    k.r.forEach(row => { if (!tokoOk[row[0]]) return; let v = 0; for (let i = dari; i <= sampai; i++) v += +row[f0 + (i - dari)] || 0; if (v) sum[row[1]] = (sum[row[1]] || 0) + v; });
  }
  res.idmOmzet = { dari: ym(dari), sampai: sampai >= dari ? ym(sampai) : '', tutup: ym(tutupAbs), dataUntil: du, toko: toko,
    rows: Object.keys(sum).map(i => { const b = k.brands[i]; return [b.division, b.category, b.brand, Math.round(sum[i])]; }).sort((a, b) => b[3] - a[3]) };
  return res;
}

/** Nomor PO apa adanya dari file IDM (tanpa aturan format), cukup tidak kosong dan wajar panjangnya. */
const poNoOk_ = no => { const s = str_(no).trim(); return s !== '' && s.length <= 40; };
/** Nomor PO lama yang digantikan PO revisi ('' bila bukan revisi atau menunjuk dirinya sendiri). */
const poRevisi_ = (v, no) => { const s = str_(v).trim().toUpperCase(); return /^[A-Z0-9]{6,20}$/.test(s) && s !== str_(no).trim().toUpperCase() ? s : ''; };
/** Satu PoRecord terbaca utuh? true bila no_po ada, tanggal, angka (finite >= 0), dan minimal satu baris benar. */
function poRecordOk_(p) {
  if (!p || typeof p !== 'object' || !poNoOk_(p.no_po)) return false;
  if (!validDay_(p.tgl_po) || !validDay_(p.tgl_expired)) return false;
  if (!poFin_(p.top) || !(p.total === null || p.total === undefined || p.total === '' || poFin_(p.total))) return false;
  if (!Array.isArray(p.lines) || !p.lines.length) return false;
  return p.lines.every(l => l && typeof l === 'object' && str_(l.plu).trim() !== '' && ['isi', 'qty_ctn', 'fr', 'hrg_sat', 'diskon', 'ppn', 'jumlah'].every(k => poFin_(l[k])));
}

function simpanPoIdm_(body) {
  const a = poIdmAuth_(body, false); if (a.error) return a;
  const po = body.po;
  if (!Array.isArray(po) || !po.length) return { error: 'bad_request', message: 'po kosong.' };
  if (po.length > PO_MAX_PO) return { error: 'bad_request', message: 'po terlalu banyak (maks ' + PO_MAX_PO + ').' };
  if (po.reduce((n, p) => n + (p && Array.isArray(p.lines) ? p.lines.length : 0), 0) > PO_MAX_LINES) return { error: 'bad_request', message: 'baris PO terlalu banyak (maks ' + PO_MAX_LINES + ').' };
  const kodeZip = poTxt_(body.kodeZip, 100), oleh = poOleh_(a.me), dt = a.scope.dt_kode;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), pada = poNow_();
    const poAll = poRowsOf_(ss, PO_TABS.po), dtlAll = poRowsOf_(ss, PO_TABS.dtl);
    const ada = Object.create(null); poAll.forEach(r => { ada[str_(r[0])] = r; });
    const iRev = PO_HEADERS.PO_IDM.indexOf('revisi_dari');
    let baru = 0, sudahAda = 0, revisiBaru = 0; const ditolak = [];
    po.forEach(p => {
      if (!poRecordOk_(p)) { ditolak.push(str_(p && p.no_po).slice(0, 20)); return; }
      p.no_po = str_(p.no_po).trim();
      const rev = poRevisi_(p.revisi_dari, p.no_po);
      if (ada[p.no_po]) {   // PO yang sudah tersimpan tanpa penanda revisi dilengkapi saat zipnya diunggah ulang
        sudahAda++;
        const r = ada[p.no_po];
        if (rev && str_(r[1]) === dt && !str_(r[iRev])) { r[iRev] = rev; revisiBaru++; }
        return;
      }
      baru++;
      const row = [p.no_po, dt, kodeZip, p.tgl_po, p.tgl_expired, poTxt_(p.div), +p.top, poTxt_(p.krm_ke), p.total === null || p.total === undefined || p.total === '' ? '' : +p.total, pada, oleh, rev];
      ada[p.no_po] = row; poAll.push(row);
      p.lines.forEach(l => dtlAll.push([p.no_po, poTxt_(l.plu, 40).trim(), poTxt_(l.barcode_po, 40), poTxt_(l.nama), +l.isi, +l.qty_ctn, +l.fr, +l.hrg_sat, +l.diskon, poTxt_(l.disc_rinci), +l.ppn, +l.jumlah]));
    });
    if (baru || revisiBaru) writeObjs_(ss, PO_TABS.po, PO_HEADERS.PO_IDM, poAll);
    if (baru) writeObjs_(ss, PO_TABS.dtl, PO_HEADERS.PO_IDM_DTL, dtlAll);
    return { ok: true, baru: baru, sudahAda: sudahAda, ditolak: ditolak };
  } finally { lock.releaseLock(); }
}

function konfirmasiKirimPo_(body) {
  const a = poIdmAuth_(body, false); if (a.error) return a;
  const no = str_(body.no_po).trim(), mode = str_(body.mode);
  if (['lengkap', 'sebagian', 'kosong', 'batal'].indexOf(mode) < 0) return { error: 'bad_request', message: 'mode harus lengkap, sebagian, kosong, atau batal.' };
  if (mode === 'batal' && a.me.peran !== 'pusat') return { error: 'forbidden', message: 'Hanya kode pusat yang boleh membatalkan konfirmasi.' };
  if (!poNoOk_(no)) return { error: 'bad_request', message: 'no_po kosong.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hdr = poRowsOf_(ss, PO_TABS.po).find(r => str_(r[0]) === no);
    if (!hdr) return { error: 'bad_request', message: 'PO tidak ditemukan.' };
    if (str_(hdr[1]) !== a.scope.dt_kode) return { error: 'forbidden', message: 'PO ini bukan milik DT Anda.' };
    if (mode !== 'batal') {   // PO yang sudah ada revisinya adalah PO mati: tidak boleh dikonfirmasi lagi (mencegah dobel proses)
      const iRev = PO_HEADERS.PO_IDM.indexOf('revisi_dari');
      const ganti = poRowsOf_(ss, PO_TABS.po).find(r => str_(r[1]) === a.scope.dt_kode && str_(r[iRev]).toUpperCase() === no.toUpperCase());
      if (ganti) return { error: 'bad_request', message: 'PO ' + no + ' sudah diganti PO ' + str_(ganti[0]) + '. Jangan diproses; konfirmasi di PO ' + str_(ganti[0]) + '.' };
    }
    const qtyOf = Object.create(null);   // plu -> total qty PO
    poRowsOf_(ss, PO_TABS.dtl).forEach(r => { if (str_(r[0]) === no) qtyOf[str_(r[1])] = (qtyOf[str_(r[1])] || 0) + poNum_(r[5]); });
    const pada = poNow_(), oleh = poOleh_(a.me), out = [];
    if (mode === 'kosong' && !(poToday_() > cellText_(hdr[4], ss, 'yyyy-MM-dd'))) return { error: 'bad_request', message: 'PO ' + no + ' belum lewat tanggal expired. Tidak terpenuhi hanya untuk PO Mati.' };
    if (mode === 'batal') out.push([no, '', '', 'batal', oleh, pada]);
    else if (mode === 'kosong') Object.keys(qtyOf).forEach(plu => out.push([no, plu, 0, 'kosong', oleh, pada]));
    else if (mode === 'lengkap') Object.keys(qtyOf).forEach(plu => out.push([no, plu, qtyOf[plu], 'lengkap', oleh, pada]));
    else {
      const ls = body.lines;
      if (!Array.isArray(ls)) return { error: 'bad_request', message: 'lines wajib untuk kirim sebagian.' };
      const seen = Object.create(null);
      for (let i = 0; i < ls.length; i++) {
        const l = ls[i], plu = l && str_(l.plu).trim();
        if (!plu || !(plu in qtyOf)) return { error: 'bad_request', message: 'PLU ' + poTxt_(plu, 20) + ' tidak ada di PO.' };
        if (seen[plu]) return { error: 'bad_request', message: 'PLU ' + plu + ' dobel.' };
        const q = l.qty;
        if (typeof q !== 'number' || !isFinite(q) || q !== Math.floor(q) || q < 0 || q > qtyOf[plu]) return { error: 'bad_request', message: 'qty PLU ' + plu + ' harus bilangan bulat 0 sampai ' + qtyOf[plu] + '.' };
        seen[plu] = true; out.push([no, plu, q, 'sebagian', oleh, pada]);
      }
      if (Object.keys(qtyOf).some(plu => !seen[plu])) return { error: 'bad_request', message: 'Setiap PLU di PO wajib diisi.' };
    }
    // Tambah baris di bawah isi lama (tanpa hapus-tulis ulang) supaya riwayat kirim tidak hilang bila penulisan gagal.
    const hdrK = PO_HEADERS.PO_IDM_KIRIM, sh = ss.getSheetByName(PO_TABS.kirim) || ss.insertSheet(PO_TABS.kirim);
    if (sh.getLastRow() < 1) {
      sh.getRange(1, 1, 1, hdrK.length).setNumberFormat('@');
      sh.getRange(1, 1, 1, hdrK.length).setValues([hdrK]);
      sh.setFrozenRows(1);
    }
    const start = sh.getLastRow() + 1;
    if (sh.getMaxRows() < start + out.length - 1) sh.insertRowsAfter(sh.getMaxRows(), start + out.length - 1 - sh.getMaxRows());
    sh.getRange(start, 1, out.length, hdrK.length).setNumberFormat('@');
    sh.getRange(start, 1, out.length, hdrK.length).setValues(out.map(r => r.map(v => String(v === null || v === undefined ? '' : v))));
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function simpanPluMap_(body) {
  const a = poIdmAuth_(body, true); if (a.error) return a;
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) return { error: 'bad_request', message: 'rows kosong.' };
  if (rows.length > PO_MAX_MAP) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + PO_MAX_MAP + ').' };
  const pada = poNow_(), out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!Array.isArray(r) || !/^\d{8}$/.test(str_(r[0]).trim()) || !str_(r[1]).trim()) return { error: 'bad_request', message: 'Baris ' + (i + 1) + ' tidak valid (PLU 8 digit dan barcode wajib).' };
    out.push([str_(r[0]).trim(), poTxt_(r[1], 40).trim(), poTxt_(r[2], 60), poTxt_(r[3]), pada]);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let kept = 0;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), diFile = Object.create(null);
    out.forEach(r => { diFile[r[0]] = true; });
    // Mapping dan tanda non ULI dari web (oleh terisi) untuk PLU yang tidak ada di file tetap disimpan
    poRowsOf_(ss, PO_TABS.map).forEach(r => { if (str_(r[6]) && !diFile[str_(r[0])]) { out.push(r); kept++; } });
    writeObjs_(ss, PO_TABS.map, PO_HEADERS.PLU_MAP, out);
  } finally { lock.releaseLock(); }
  return { ok: true, rows: out.length - kept, dariWeb: kept };
}

/** Tandai banyak PLU non ULI dalam satu tulis. */
function nonUliMassal_(a, body) {
  if (str_(body.jenis) !== 'non_uli') return { error: 'bad_request', message: 'items hanya untuk jenis non_uli.' };
  const items = body.items;
  if (!items.length || items.length > 500) return { error: 'bad_request', message: 'items harus 1 sampai 500.' };
  const want = Object.create(null);
  for (let i = 0; i < items.length; i++) {
    const plu = poTxt_(items[i] && items[i].plu, 40).trim();
    if (!plu) return { error: 'bad_request', message: 'PLU kosong di baris ' + (i + 1) + '.' };
    want[plu] = poTxt_(items[i].nama).trim();
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), rows = poRowsOf_(ss, PO_TABS.map), pada = poNow_(), oleh = poOleh_(a.me);
    const uli = Object.create(null); rows.forEach(r => { if (str_(r[5]) !== 'non_uli') uli[str_(r[0])] = true; });
    const dilewati = Object.keys(want).filter(p => uli[p]), ok = Object.keys(want).filter(p => !uli[p]);
    const rest = rows.filter(r => !(str_(r[0]) in want && !uli[str_(r[0])]));
    ok.forEach(p => rest.push([p, '', '', want[p], pada, 'non_uli', oleh]));
    if (ok.length) writeObjs_(ss, PO_TABS.map, PO_HEADERS.PLU_MAP, rest);
    return { ok: true, jenis: 'non_uli', n: ok.length, dilewati: dilewati };
  } finally { lock.releaseLock(); }
}

/** Mapping satu PLU dari halaman PO IDM (DT berhak atau pusat). Lihat dokumentasi action petakanPlu di atas. */
function petakanPlu_(body) {
  const a = poIdmAuth_(body, false); if (a.error) return a;
  if (Array.isArray(body.items)) return nonUliMassal_(a, body);
  const plu = poTxt_(body.plu, 40).trim(), jenis = str_(body.jenis);
  if (!plu) return { error: 'bad_request', message: 'PLU kosong.' };
  if (['uli', 'non_uli', 'batal', 'hapus'].indexOf(jenis) < 0) return { error: 'bad_request', message: 'jenis harus uli, non_uli, batal, atau hapus.' };
  const barcode = poTxt_(body.barcode, 40).trim(), sku = poTxt_(body.sku, 60).trim(), nama = poTxt_(body.nama).trim();
  if ((jenis === 'uli' || jenis === 'hapus') && !barcode) return { error: 'bad_request', message: 'Barcode wajib diisi.' };
  const lama = poTxt_(body.lama, 40).trim();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), rows = poRowsOf_(ss, PO_TABS.map), pada = poNow_(), oleh = poOleh_(a.me);
    const isNon = r => str_(r[5]) === 'non_uli';
    const mine = rows.filter(r => str_(r[0]) === plu), rest = rows.filter(r => str_(r[0]) !== plu);
    let keep;
    if (jenis === 'uli') {
      keep = mine.filter(r => !isNon(r) && str_(r[1]) !== barcode && !(lama && str_(r[6]) && str_(r[1]) === lama));
      keep.push([plu, barcode, sku, nama, pada, 'uli', oleh]);
    } else if (jenis === 'non_uli') {
      if (mine.some(r => !isNon(r))) return { error: 'bad_request', message: 'PLU ' + plu + ' sudah dipetakan ke barang Unilever.' };
      keep = [[plu, '', sku, nama, pada, 'non_uli', oleh]];
    } else if (jenis === 'hapus') {
      // hanya baris yang ditandai manual (oleh terisi); baris dari file master diubah lewat unggah master
      keep = mine.filter(r => !(str_(r[6]) && !isNon(r) && str_(r[1]) === barcode));
      if (keep.length === mine.length) return { error: 'bad_request', message: 'Mapping manual PLU ' + plu + ' tidak ditemukan.' };
    } else {
      keep = mine.filter(r => !isNon(r));
    }
    writeObjs_(ss, PO_TABS.map, PO_HEADERS.PLU_MAP, rest.concat(keep));
  } finally { lock.releaseLock(); }
  return { ok: true, plu: plu, jenis: jenis };
}

/** Tanda manual jenis PO dari halaman PO IDM (DT berhak atau pusat). Hanya PO milik DT sendiri. */
function tandaiJenisPo_(body) {
  const a = poIdmAuth_(body, false); if (a.error) return a;
  const jenis = str_(body.jenis), items = body.items;
  if (['reguler', 'cmo', 'lain', 'batal'].indexOf(jenis) < 0) return { error: 'bad_request', message: 'jenis harus reguler, cmo, lain, atau batal.' };
  if (!Array.isArray(items) || !items.length || items.length > 200) return { error: 'bad_request', message: 'items harus 1 sampai 200 no_po.' };
  const nos = Object.create(null);
  for (let i = 0; i < items.length; i++) { const no = str_(items[i]).trim(); if (!poNoOk_(no)) return { error: 'bad_request', message: 'no_po kosong di baris ' + (i + 1) + '.' }; nos[no] = true; }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), dt = a.scope.dt_kode, milik = Object.create(null);
    poRowsOf_(ss, PO_TABS.po).forEach(r => { if (str_(r[0]) in nos) milik[str_(r[0])] = str_(r[1]); });
    const asing = Object.keys(nos).filter(no => milik[no] !== dt);
    if (asing.length) return { error: 'forbidden', message: 'PO tidak ditemukan atau bukan milik DT Anda: ' + asing.join(', ') + '.' };
    const pada = poNow_(), oleh = poOleh_(a.me);
    const rows = poRowsOf_(ss, PO_TABS.jenis).filter(r => !(str_(r[0]) in nos && str_(r[1]) === dt));
    if (jenis !== 'batal') Object.keys(nos).forEach(no => rows.push([no, dt, jenis, oleh, pada]));
    writeObjs_(ss, PO_TABS.jenis, PO_HEADERS.PO_IDM_JENIS, rows);
    return { ok: true, jenis: jenis, n: Object.keys(nos).length };
  } finally { lock.releaseLock(); }
}

function simpanHargaIdm_(body) {
  const a = poIdmAuth_(body, true); if (a.error) return a;
  const tanggal = str_(body.tanggal);
  if (!validDay_(tanggal)) return { error: 'bad_request', message: 'tanggal harus format YYYY-MM-DD.' };
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) return { error: 'bad_request', message: 'rows kosong.' };
  if (rows.length > PO_MAX_MAP) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + PO_MAX_MAP + ').' };
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!Array.isArray(r) || !str_(r[0]).trim() || !str_(r[1]).trim() || !poFin_(r[2]) || !validDay_(r[3]) || !poFin_(r[4])) return { error: 'bad_request', message: 'Baris ' + (i + 1) + ' tidak valid.' };
    out.push([poTxt_(r[0], 40).trim(), poTxt_(r[1], 40).trim(), +r[2], str_(r[3]), +r[4], tanggal]);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { writeObjs_(SpreadsheetApp.getActiveSpreadsheet(), PO_TABS.harga, PO_HEADERS.HARGA_IDM, out); } finally { lock.releaseLock(); }
  return { ok: true, rows: out.length };
}

/** Daftar item aktif IDM (sheet satu cabang, mis. SORONG) dari web. Hanya pusat. Mengganti total tab IDM_ITEM_AKTIF. */
function simpanItemAktif_(body) {
  const a = poIdmAuth_(body, true); if (a.error) return a;
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) return { error: 'bad_request', message: 'rows kosong.' };
  if (rows.length > PO_MAX_ITEM) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + PO_MAX_ITEM + ').' };
  const pada = poNow_(), out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || typeof r !== 'object' || !/^\d{8}$/.test(str_(r.plu).trim())) return { error: 'bad_request', message: 'Baris ' + (i + 1) + ' tidak valid (PLU 8 digit wajib).' };
    const st = str_(r.status).trim().toUpperCase();
    out.push([str_(r.plu).trim(), poTxt_(r.deskripsi), st === 'Y' || st === 'N' ? st : '', poTxt_(r.frac, 20), poTxt_(r.supplier, 80), poTxt_(r.barcode, 40).trim(), pada, 'pusat']);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { writeObjs_(SpreadsheetApp.getActiveSpreadsheet(), PO_TABS.item, PO_HEADERS.IDM_ITEM_AKTIF, out); } finally { lock.releaseLock(); }
  return { ok: true, rows: out.length };
}

/**
 * Intransit DT (file Detention Dry, dibaca di halaman): { pada, shipments: [[no, status, tgl_kirim, eta, rencana, ctn, masuk]], rows: [[no, material, qty_ctn]] }.
 * masuk = shipment sudah di-uncheck (barang dianggap sudah masuk stok, tidak dihitung). null bila belum ada unggahan.
 */
function intransitOf_(ss, dt, iso) {
  const rows = readObjs_(ss, PO_TABS.it).filter(r => str_(r.dt_kode) === dt);
  if (!rows.length) return null;
  const masuk = Object.create(null);
  readObjs_(ss, PO_TABS.itm).forEach(r => { if (str_(r.dt_kode) === dt) masuk[str_(r.shipment)] = true; });
  const sh = Object.create(null), order = [];
  let pada = '';
  rows.forEach(r => {
    const no = str_(r.shipment), q = poNum_(r.qty_ctn);
    if (str_(r.diunggah_pada) > pada) pada = str_(r.diunggah_pada);
    if (!sh[no]) { sh[no] = [no, str_(r.status), iso(r.tgl_kirim), iso(r.eta), str_(r.rencana), 0, !!masuk[no]]; order.push(no); }
    sh[no][5] += q;
  });
  return { pada: pada, shipments: order.map(k => sh[k]), rows: rows.map(r => [str_(r.shipment), str_(r.material), poNum_(r.qty_ctn)]) };
}
/** Ganti intransit satu DT. Centang "sudah masuk" untuk shipment yang tidak ada lagi di file dihapus. */
function simpanIntransit_(body) {
  const a = poIdmAuth_(body, false); if (a.error) return a;
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) return { error: 'bad_request', message: 'rows kosong.' };
  if (rows.length > PO_MAX_IT) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + PO_MAX_IT + ').' };
  const dt = a.scope.dt_kode, pada = poNow_(), oleh = poOleh_(a.me), out = [], ada = Object.create(null);
  const tg = v => /^\d{4}-\d{2}-\d{2}$/.test(str_(v)) ? str_(v) : '';
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], no = r && str_(r.shipment).trim(), mat = r && str_(r.material).trim(), q = r && r.qty_ctn;
    if (!r || typeof r !== 'object' || !/^\d{6,12}$/.test(no) || !/^\d{4,12}$/.test(mat) || typeof q !== 'number' || !isFinite(q) || q < 0)
      return { error: 'bad_request', message: 'Baris ' + (i + 1) + ' tidak valid (shipment, material, qty karton).' };
    ada[no] = true;
    out.push([dt, no, poTxt_(r.status, 60), tg(r.tgl_kirim), tg(r.eta), poTxt_(r.rencana, 80), mat, poTxt_(r.deskripsi, 120), q, pada, oleh]);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    writeObjs_(ss, PO_TABS.it, PO_HEADERS.INTRANSIT, poRowsOf_(ss, PO_TABS.it).filter(r => str_(r[0]) !== dt).concat(out));
    writeObjs_(ss, PO_TABS.itm, PO_HEADERS.INTRANSIT_MASUK, poRowsOf_(ss, PO_TABS.itm).filter(r => str_(r[0]) !== dt || ada[str_(r[1])]));
  } finally { lock.releaseLock(); }
  return { ok: true, rows: out.length, shipments: Object.keys(ada).length };
}
/** Centang bersama: masuk=true -> shipment tidak dihitung lagi (sudah masuk stok); false -> dihitung lagi. */
function tandaiIntransit_(body) {
  const a = poIdmAuth_(body, false); if (a.error) return a;
  const dt = a.scope.dt_kode, no = str_(body.shipment).trim();
  if (typeof body.masuk !== 'boolean') return { error: 'bad_request', message: 'masuk harus true atau false.' };
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!readObjs_(ss, PO_TABS.it).some(r => str_(r.dt_kode) === dt && str_(r.shipment) === no)) return { error: 'bad_request', message: 'Shipment tidak ada di intransit DT ini.' };
    const keep = poRowsOf_(ss, PO_TABS.itm).filter(r => !(str_(r[0]) === dt && str_(r[1]) === no));
    if (body.masuk) keep.push([dt, no, poOleh_(a.me), poNow_()]);
    writeObjs_(ss, PO_TABS.itm, PO_HEADERS.INTRANSIT_MASUK, keep);
  } finally { lock.releaseLock(); }
  return { ok: true };
}

function simpanBarkos_(body) {
  const a = poIdmAuth_(body, false); if (a.error) return a;
  const minggu = body.minggu;
  if (typeof minggu !== 'number' || !isFinite(minggu) || minggu !== Math.floor(minggu) || minggu < 1 || minggu > 53) return { error: 'bad_request', message: 'minggu harus bilangan bulat 1 sampai 53.' };
  const rows = body.rows;
  if (!Array.isArray(rows) || !rows.length) return { error: 'bad_request', message: 'rows kosong.' };
  if (rows.length > PO_MAX_BARKOS) return { error: 'bad_request', message: 'rows terlalu banyak (maks ' + PO_MAX_BARKOS + ').' };
  if (body.sumber !== undefined && ['idm', 'cf'].indexOf(body.sumber) < 0) return { error: 'bad_request', message: 'sumber harus idm atau cf.' };
  const pada = poNow_(), dt = a.scope.dt_kode, out = [];
  const numOrEmpty = v => { const n = numOrNull_(v); return n === null ? '' : n; };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r || typeof r !== 'object' || !/^\d{8}$/.test(str_(r.plu).trim())) return { error: 'bad_request', message: 'Baris ' + (i + 1) + ' tidak valid (PLU 8 digit wajib).' };
    out.push([minggu, poTxt_(r.cab, 10), str_(r.plu).trim(), poTxt_(r.desc), poTxt_(r.barcode, 40), numOrEmpty(r.stock_oh), numOrEmpty(r.stock_it), poTxt_(r.remarks_cf), numOrEmpty(r.lama), pada, dt, '']);
  }
  const obj = r => ({ minggu: r[0], remarks_cf: r[7], lama: r[8], sumber: r[11] }), sumber = body.sumber || barkosSumber_(out.map(obj))[0];
  out.forEach(r => { r[11] = sumber; });
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const lama = poRowsOf_(ss, PO_TABS.barkos), milik = lama.filter(r => str_(r[10]) === dt), src = barkosSumber_(milik.map(obj));
    milik.forEach((r, i) => { r[11] = src[i]; });   // baris lama tanpa versi ikut ditulis versinya
    const keep = lama.filter(r => !(String(+r[0]) === String(minggu) && str_(r[10]) === dt && r[11] === sumber));
    writeObjs_(ss, PO_TABS.barkos, PO_HEADERS.BARKOS, keep.concat(out));
  } finally { lock.releaseLock(); }
  return { ok: true, rows: out.length };
}


// ====================== DISTRIBUSI SKU dan BRIEF TAKTIS ======================
// Rancangan: docs/superpowers/specs/2026-12-14-distribusi-sku-taktis-design.md.
// Brief (tab BRIEF_TAKTIS dan BRIEF_TAKTIS_SKU di Sheet pusat) ditulis foto-server (TAKTIS.gs); di sini hanya dibaca dan dihitung.

/**
 * Pure. Memetakan kode masukan pemilik ke SKUCode lewat MASTER_PRODUK. Urutan cocok: SKUCode, parent_sku, barcode, parent_barcode, LEVEL-9.
 * Balikan { item: [{ kode, nama, barcode, sku: [SKUCode] }], tidakCocok: [kode] }. Kode ganda dibuang, spasi dipotong.
 */
function taktisPeta_(produk, kodeList) {
  const out = { item: [], tidakCocok: [] }, h = produk && produk.length ? produk[0] : [], seen = Object.create(null);
  const col = ['SKUCode', 'parent_sku', 'barcode', 'parent_barcode', 'LEVEL-9'].map(n => rankColIdx_(h, [n]));
  const cNama = rankColIdx_(h, ['nama_basepack']), cDesc = rankColIdx_(h, ['parent_desc']), cBc = rankColIdx_(h, ['barcode']), cPb = rankColIdx_(h, ['parent_barcode']);
  const t = (r, c) => c < 0 || r[c] === undefined || r[c] === null ? '' : String(r[c]).trim();
  const idx = col.map(() => Object.create(null));
  (produk || []).slice(1).forEach(r => col.forEach((c, i) => { const v = t(r, c); if (v) (idx[i][v] = idx[i][v] || []).push(r); }));
  (kodeList || []).forEach(raw => {
    const k = String(raw === undefined || raw === null ? '' : raw).trim(); if (!k || seen[k]) return; seen[k] = true;
    let hit = null; for (let i = 0; i < idx.length && !hit; i++) if (idx[i][k]) hit = idx[i][k];
    if (!hit) { out.tidakCocok.push(k); return; }
    const sku = []; hit.forEach(r => { const s = t(r, col[0]); if (s && sku.indexOf(s) < 0) sku.push(s); });
    out.item.push({ kode: k, nama: t(hit[0], cDesc) || t(hit[0], cNama) || k, barcode: t(hit[0], cBc) || t(hit[0], cPb), sku: sku });
  });
  return out;
}

/**
 * Pure. Siapa saja yang sudah membeli tiap SKU brief di satu DT. Toko = toko aktif Outlet Master. Pembelian = qty bersih lebih dari 0
 * (retur mengurangi). Bulan yang ada di DMS_EXTRACT dihitung per tanggal (dipotong ke periode); bulan lain dalam periode dibaca dari
 * TREND_OUTLET per bulan (sebuah bulan dihitung bila beririsan dengan periode). Balikan:
 * { bulan: ['YYYY-MM'], sumber: { bulan: 'dms'|'trend'|'kosong' }, tokos: [{ o, nama, g, ch, sm, pjp }], item: [{ kode, nama, barcode, n, m: [bitmask bulan per toko] }], tidakCocok }
 * g = SPM | MINIS | COSM | LAIN. Bit ke-i = bulan ke-i pada daftar bulan.
 */
function taktisHitung_(in_) {
  const mulai = String(in_.mulai || ''), selesai = String(in_.selesai || '');
  if (!validDay_(mulai) || !validDay_(selesai) || mulai > selesai) return { error: 'periode_tidak_valid' };
  const bulan = []; { let y = +mulai.slice(0, 4), m = +mulai.slice(5, 7); const ye = +selesai.slice(0, 4), me = +selesai.slice(5, 7);
    while ((y < ye || (y === ye && m <= me)) && bulan.length < 24) { bulan.push(y + '-' + (m < 10 ? '0' : '') + m); m++; if (m > 12) { m = 1; y++; } } }
  const bi = Object.create(null); bulan.forEach((b, i) => { bi[b] = i; });
  const peta = taktisPeta_(in_.produk, in_.kodeList), dtKode = String(in_.dtKode || '');
  const norm = c => { c = String(c === undefined || c === null ? '' : c).trim(); return dtKode && c.indexOf(dtKode) === 0 && c.length > dtKode.length ? c.slice(dtKode.length) : c; };
  const up = v => String(v === undefined || v === null ? '' : v).trim().toUpperCase();
  const tokos = [], tIdx = Object.create(null), om = in_.outletMaster || [];
  if (om.length) {
    const h = om[0], cC = rankColIdx_(h, ['Outlet Code']), cN = rankColIdx_(h, ['Outlet Name']), cS = rankColIdx_(h, ['Salesman']), cP = rankColIdx_(h, ['PJP Day']),
      cT = rankColIdx_(h, ['Outlet Type Desc']), cU = rankColIdx_(h, ['Outlet sub-Type Description', 'Outlet Sub-Type Description', 'Outlet Sub Type Description']), cA = rankColIdx_(h, ['Active']);
    const v = (r, c) => c < 0 || r[c] === undefined || r[c] === null ? '' : String(r[c]).trim();
    if (cC >= 0) om.slice(1).forEach(r => {
      const o = norm(r[cC]); if (!o || tIdx[o] !== undefined) return;
      if (cA >= 0 && ['ACTIVE', 'Y', 'YES', '1', 'TRUE'].indexOf(up(r[cA])) < 0) return;
      const tipe = up(v(r, cT)) + ' ' + up(v(r, cU)), g = /COSMETIC/.test(tipe) ? 'COSM' : asrtChannelOf_(v(r, cT)) || 'LAIN';
      tIdx[o] = tokos.length; tokos.push({ o: o, nama: v(r, cN), g: g === 'LAIN' || g === 'SPM' || g === 'MINIS' || g === 'COSM' ? g : 'LAIN', ch: v(r, cU) || v(r, cT), sm: v(r, cS), pjp: v(r, cP) });
    });
  }
  const item = peta.item.map(x => ({ kode: x.kode, nama: x.nama, barcode: x.barcode, n: x.sku.length, sku: x.sku, m: tokos.map(() => 0), _set: x.sku.reduce((a, s) => { a[s] = true; return a; }, Object.create(null)) }));
  const skuItem = Object.create(null); item.forEach((x, i) => Object.keys(x._set).forEach(s => { (skuItem[s] = skuItem[s] || []).push(i); }));
  // DMS: qty bersih per toko, SKUCode, bulan
  let sampai = '';
  const dmsBulan = Object.create(null), net = Object.create(null), dms = in_.dms || [];
  if (dms.length) {
    const h = dms[0], cO = rankColIdx_(h, ['Outlet', 'Kode Outlet Bersih']), cK = rankColIdx_(h, ['SKUCode', 'SKU Code']), cQ = rankColIdx_(h, ['TotalQuantity(PCS)', 'TotalQuantity (PCS)']), cD = rankColIdx_(h, ['INVDate', 'InvDate', 'Tanggal']);
    if (cO >= 0 && cK >= 0 && cQ >= 0 && cD >= 0) dms.slice(1).forEach(r => {
      const d = asrtIso_(r[cD]); if (!d) return; dmsBulan[d.slice(0, 7)] = true; if (d > sampai) sampai = d;
      if (d < mulai || d > selesai) return;
      const k = String(r[cK]).trim(); if (!skuItem[k]) return;
      const o = norm(r[cO]); if (tIdx[o] === undefined) return;
      const key = o + '|' + d.slice(0, 7) + '|' + k; net[key] = (net[key] || 0) + asrtNum_(r[cQ]);
    });
  }
  Object.keys(net).forEach(key => {
    if (net[key] <= 0) return;
    const p = key.split('|'), b = bi[p[1]]; if (b === undefined) return;
    const ti = tIdx[p[0]]; skuItem[p[2]].forEach(i => { item[i].m[ti] |= (1 << b); });
  });
  // TREND_OUTLET untuk bulan yang tidak ada di DMS
  const trendBulan = Object.create(null), tr = in_.trend || [];
  if (tr.length) {
    const h = tr[0], cO = rankColIdx_(h, ['outlet']), cB = rankColIdx_(h, ['bulan']), cK = rankColIdx_(h, ['sku']);
    if (cO >= 0 && cB >= 0 && cK >= 0) tr.slice(1).forEach(r => {
      const b = String(r[cB]).trim().slice(0, 7); if (bi[b] === undefined) return;
      trendBulan[b] = true; if (dmsBulan[b]) return;
      const ti = tIdx[norm(r[cO])]; if (ti === undefined) return;
      String(r[cK] === undefined ? '' : r[cK]).split(',').forEach(s => { (skuItem[s.trim()] || []).forEach(i => { item[i].m[ti] |= (1 << bi[b]); }); });
    });
  }
  const sumber = {}; bulan.forEach(b => { sumber[b] = dmsBulan[b] ? 'dms' : trendBulan[b] ? 'trend' : 'kosong'; });
  return { bulan: bulan, sumber: sumber, sampai: sampai, tokos: tokos, item: item.map(x => ({ kode: x.kode, nama: x.nama, barcode: x.barcode, n: x.n, sku: x.sku, m: x.m })), tidakCocok: peta.tidakCocok };
}


const TAKTIS_CACHE = 'taktis_v2_';   // naikkan versi bila bentuk respons berubah
/** Brief taktis dari Sheet pusat: [{ id, nama, mulai, selesai, target_pct, catatan, kode: [kode masukan] }]. Tab belum ada = daftar kosong. */
function taktisBrief_(ss) {
  const hdr = readObjs_(ss, 'BRIEF_TAKTIS'), sku = readObjs_(ss, 'BRIEF_TAKTIS_SKU'), by = Object.create(null);
  sku.forEach(r => { const id = str_(r.brief_id); if (id) (by[id] = by[id] || []).push(str_(r.kode_input)); });
  return hdr.filter(r => str_(r.id)).map(r => ({ id: str_(r.id), nama: str_(r.nama), mulai: cellText_(r.mulai, ss, 'yyyy-MM-dd').slice(0, 10), selesai: cellText_(r.selesai, ss, 'yyyy-MM-dd').slice(0, 10),
    target_pct: numOrNull_(r.target_pct) || 90, catatan: str_(r.catatan), kode: by[str_(r.id)] || [] }));
}
const taktisSig_ = b => { let h = 0; const s = [b.id, b.mulai, b.selesai, b.kode.join(',')].join('|'); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h >>> 0); };
/**
 * Respons ?view=taktis: brief dan hasil per brief per DT (pusat semua DT, akun DT hanya DT sendiri), plus stok DT dan intransit untuk SKU brief.
 * Gagal satu DT tidak menggagalkan DT lain: ditulis di galat[dt].
 */
function respondTaktis_(me, reg) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), briefs = taktisBrief_(ss);
  const dts = reg.filter(x => x.peran === 'dt' && x.sheet_id && (me.peran !== 'dt' || x.dt_kode === me.dt_kode));
  const out = { mode: 'taktis', peran: me.peran, me: { dt_kode: me.peran === 'dt' ? me.dt_kode : '' }, briefs: briefs, dts: dts.map(x => ({ kode: x.dt_kode, nama: x.nama_dt })), hasil: {}, stok: {}, galat: {} };
  briefs.forEach(b => { out.hasil[b.id] = {}; });
  if (!briefs.length) return out;
  dts.forEach(x => {
    try {
      const payload = getPayload_(x.sheet_id), T = payload.tabs; let produk = null; const pakai = Object.create(null);
      briefs.forEach(b => {
        const key = TAKTIS_CACHE + x.sheet_id + '_' + payload.builtAt + '_' + taktisSig_(b);
        let res = cacheGet_(key);
        if (!res) {
          if (produk === null) { const sh = SpreadsheetApp.openById(x.sheet_id).getSheetByName('MASTER_PRODUK'); produk = sh ? sh.getDataRange().getValues() : []; }
          res = taktisHitung_({ dms: T.DMS_EXTRACT || [], trend: T.TREND_OUTLET || [], produk: produk, outletMaster: T.OUTLET_MASTER || [], dsr: T.DSR || [], kodeList: b.kode, mulai: b.mulai, selesai: b.selesai, dtKode: x.dt_kode });
          cachePut_(key, res);
        }
        out.hasil[b.id][x.dt_kode] = res;
        (res.item || []).forEach(i => (i.sku || []).forEach(k => { pakai[k] = true; }));
      });
      const st = stokKunjungan_(x.dt_kode);
      if (st) {
        const it = st.intransit;
        out.stok[x.dt_kode] = { tanggal: st.tanggal, stok: st.stok.filter(r => pakai[String(r[0])]),
          intransit: it ? { shipments: it.shipments, rows: it.rows.filter(r => pakai[String(r[1])]) } : null };
      }
    } catch (err) { out.galat[x.dt_kode] = String(err); }
  });
  return out;
}
