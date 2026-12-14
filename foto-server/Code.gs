/**
 * Foto toko (Visibility, Banded, Promo): penerima foto dari web app dan antrean cek Supervisor.
 *
 * Proyek Apps Script TERPISAH dari server utama, supaya izin Google Drive tidak menyentuh server data.
 * Deploy sebagai Web App: Execute as Me, Who has access Anyone. Foto disimpan di folder Drive milik pemilik
 * (privat, dibuat otomatis, id-nya di Script Properties FOTO_FOLDER_ID). Tidak pernah dibagikan.
 *
 * Script Properties yang harus ada:
 *   PUSAT_ID  id Sheet PUSAT. Dibaca: tab DAFTAR_DT (kode akses). Ditulis: tab FOTO_TOKO (dibuat otomatis).
 * Kode akses dan peran memakai DAFTAR_DT yang sama dengan server utama (dt, spv, pusat).
 *
 * Aturan:
 *   - Toko hanya dari daftar SBA App (data/stores.json di Perfect-Stores), disaring ke DT akun itu.
 *   - Satu foto terbaru per toko per jenis. Foto baru menggantikan yang lama dan memasukkan yang lama ke tempat sampah Drive.
 *   - Foto baru selalu berstatus "menunggu"; hanya akun spv atau pusat yang boleh menilai (lolos / ulang).
 *   - Nama salesman pada foto hanya label isian pengirim, bukan bukti identitas (satu kode dipakai satu DT).
 *
 * Endpoint:
 *   GET  ?view=foto&code=<kode>[&dt=<dt_kode>]            -> toko, foto terbaru per toko, rekap minggu ini
 *   GET  ?view=fotoimg&code=<kode>&toko=<id>&jenis=<j>[&dt=]  -> {data: "data:image/jpeg;base64,..."}
 *   POST {action:'unggahFoto', code, dt?, toko, jenis, salesman, foto:'data:image/jpeg;base64,...'}
 *   POST {action:'nilaiFoto', code, dt?, toko, jenis, file_id, hasil:'lolos'|'ulang', alasan?}   (spv / pusat saja)
 *   Penilaian 6P, tugas, laporan: lihat P6.gs. Checklist SSTD Perfect Store (view sstd; simpanSstd, buatTugasSstd): lihat SSTD.gs.
 *   Trading Term toko (view tt, ttbukti, tttoko; simpanFakturTT, simpanKlaimTT, simpanBayarTT, linkTT): lihat TT.gs.
 *
 * Jalankan SEKALI dari editor setelah push: izinkan() untuk menyetujui izin Drive, lalu cekPengaturan().
 */
const REG_TAB = 'DAFTAR_DT', FOTO_TAB = 'FOTO_TOKO', TZ = 'Asia/Jayapura';
const JENIS = { pajangan: 'Pajangan', banded: 'Banded', promo: 'Promo' };
const FOTO_HEAD = ['dt_kode', 'toko_id', 'jenis', 'file_id', 'diunggah_pada', 'salesman', 'status', 'alasan', 'dinilai_pada', 'dinilai_oleh'];
const STORE_URL = 'https://titofeanto.github.io/Perfect-Stores/data/stores.json';
const MAX_BYTES = 700 * 1024;      // foto dikecilkan di HP; di atas ini ditolak
const MAX_NAMA = 40, MAX_ALASAN = 140;

function doGet(e) {
  try {
    const p = (e && e.parameter) || {}, code = String(p.code || '').trim();
    if (p.view === 'tugas') return jsonOut_(respondTugas_(p.t));   // link tugas: tanpa kode akses, hanya token
    if (p.view === 'tugasimg') return jsonOut_(respondTugasImg_(p.t, String(p.jenis || '')));
    if (p.view === 'tttoko') return jsonOut_(respondTTToko_(p.t));   // link toko Trading Term: tanpa kode akses, hanya token
    if (p.view === 'potoko') return jsonOut_(respondPoToko_(p.t));   // link pembeli PO toko modern: tanpa kode akses, hanya token
    if (p.view === 'potm') return jsonOut_(respondPoTm_(code, p.dt));
    if (p.view === 'tt') return jsonOut_(respondTT_(code));
    if (p.view === 'ttbukti') return jsonOut_(respondTTBukti_(code, p.id));
    if (!code) return jsonOut_({ error: 'missing_code' });
    const reg = readReg_(), me = findMe_(reg, code);
    if (!me) { noteBadCode_(); return jsonOut_({ error: 'invalid_code' }); }
    const sc = scopeDt_(me, reg, String(p.dt || '').trim());
    if (sc.error) return jsonMe_(me, sc);
    if (p.view === 'p6') return jsonMe_(me, respondP6_(me, sc, reg, String(p.tgl || '')));
    if (p.view === 'p6img') return jsonMe_(me, respondP6Img_(sc, p.file));
    if (p.view === 'sstd') return jsonMe_(me, respondSstd_(me, sc, reg, String(p.tgl || '')));
    if (p.view === 'foto') return jsonMe_(me, respondFoto_(me, sc, reg));
    if (p.view === 'fotoimg') return jsonMe_(me, respondFotoImg_(sc, String(p.toko || ''), String(p.jenis || '')));
    return jsonOut_({ error: 'unknown_view' });
  } catch (err) { return jsonOut_({ error: 'server_error', message: String(err) }); }
}

function doPost(e) {
  try {
    let body;
    try { body = JSON.parse((e.postData && e.postData.contents) || '{}'); } catch (err) { return jsonOut_({ error: 'bad_request', message: 'Body bukan JSON valid.' }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonOut_({ error: 'bad_request', message: 'Body harus objek JSON.' });
    if (body.action === 'unggahFoto') return jsonOut_(unggahFoto_(body));
    if (body.action === 'nilaiFoto') return jsonOut_(nilaiFoto_(body));
    if (body.action === 'unggahPajangan') return jsonOut_(unggahPajangan_(body));
    if (body.action === 'muatPajangan') return jsonOut_(muatPajangan_(body));
    if (body.action === 'muatP6') return jsonOut_(muatP6_(body));
    if (body.action === 'simpanPenilaian') return jsonOut_(simpanPenilaian_(body));
    if (body.action === 'buatTugas') return jsonOut_(buatTugas_(body));
    if (body.action === 'simpanSstd') return jsonOut_(simpanSstd_(body));
    if (body.action === 'buatTugasSstd') return jsonOut_(buatTugasSstd_(body));
    if (body.action === 'unggahTugas') return jsonOut_(unggahTugas_(body));
    if (body.action === 'kirimLaporan') return jsonOut_(kirimLaporan_(body));
    if (body.action === 'simpanTaktis') return jsonOut_(simpanTaktis_(body));
    if (body.action === 'hapusTaktis') return jsonOut_(hapusTaktis_(body));
    if (body.action === 'simpanFakturTT') return jsonOut_(simpanFakturTT_(body));
    if (body.action === 'simpanKlaimTT') return jsonOut_(simpanKlaimTT_(body));
    if (body.action === 'simpanBayarTT') return jsonOut_(simpanBayarTT_(body));
    if (body.action === 'linkTT') return jsonOut_(linkTT_(body));
    if (body.action === 'potokoUnggah') return jsonOut_(poTokoUnggah_(body));
    if (body.action === 'potokoPilih') return jsonOut_(poTokoPilih_(body));
    if (body.action === 'potokoBatal') return jsonOut_(poTokoBatal_(body));
    if (body.action === 'potmKonfirmasi') return jsonOut_(potmKonfirmasi_(body));
    if (body.action === 'potmKirimCatat') return jsonOut_(potmKirimCatat_(body));
    if (body.action === 'potmRencana') return jsonOut_(potmRencana_(body));
    if (body.action === 'potmBatal') return jsonOut_(potmBatal_(body));
    if (body.action === 'potmPembeli') return jsonOut_(potmPembeli_(body));
    if (body.action === 'potmLink') return jsonOut_(potmLink_(body));
    return jsonOut_({ error: 'unknown_action' });
  } catch (err) { return jsonOut_({ error: 'server_error', message: String(err) }); }
}

// ---------- akun ----------
function readReg_() {
  const sh = pusat_().getSheetByName(REG_TAB);
  if (!sh) throw new Error('Tab tidak ditemukan: ' + REG_TAB);
  const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim()), col = n => h.indexOf(n);
  return v.slice(1).map(r => ({
    kode_akses: String(r[col('kode_akses')] || '').trim(),
    peran: String(r[col('peran')] || 'dt').trim().toLowerCase(),
    dt_kode: String(r[col('dt_kode')] || '').trim(),
    nama_dt: String(r[col('nama_dt')] || '').trim(),
    aktif: String(r[col('aktif')]).toUpperCase() !== 'FALSE',
    jabatan: col('jabatan') < 0 ? '' : String(r[col('jabatan')] || '').trim().slice(0, 40),
    kode_dsr: col('kode_dsr') < 0 ? '' : String(r[col('kode_dsr')] || '').trim(),
  })).filter(r => r.kode_akses && r.aktif)
    .map(r => r.peran === 'dt' && /^(supervisor|spv)\b/i.test(r.jabatan) ? Object.assign(r, { peran: 'spv' }) : r);
}
/** Sama dengan server utama: selain pusat selalu dibatasi ke DT-nya; spv ditandai spv. */
function findMe_(reg, code) {
  const r = reg.find(x => x.kode_akses === code);
  if (r && (r.peran === 'sales' || r.peran === 'salesman')) return null;   // akun salesman hanya untuk Monitoring Harian (server utama)
  if (!r || r.peran === 'pusat') return r;
  const spv = r.peran === 'spv';
  return Object.assign({}, r, { peran: 'dt', spv: spv, jabatan: r.jabatan || (spv ? 'Supervisor' : '') });
}
function masukOf_(me) { return { peran: me.peran, jabatan: me.jabatan || '', dt_kode: me.dt_kode || '', nama_dt: me.nama_dt || '' }; }
function jsonMe_(me, obj) { return jsonOut_(obj && typeof obj === 'object' && !obj.error ? Object.assign({}, obj, { masuk: masukOf_(me) }) : obj); }
function jsonOut_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function noteBadCode_() {
  const c = CacheService.getScriptCache(), n = (+c.get('bad_code') || 0) + 1;
  c.put('bad_code', String(n), 600);
  if (n >= 20) Utilities.sleep(2000);
}
/** DT yang dilihat: akun DT/spv = DT sendiri; pusat memilih dengan dt (bawaan DT pertama). */
function scopeDt_(me, reg, dtWanted) {
  if (me.peran === 'pusat') {
    const dts = reg.filter(r => r.peran === 'dt' && r.dt_kode);
    const k = dtWanted || (dts[0] && dts[0].dt_kode), r = dts.find(x => x.dt_kode === k);
    return r ? { dt_kode: r.dt_kode, nama_dt: r.nama_dt, dts: dts.map(x => ({ kode: x.dt_kode, nama: x.nama_dt })) } : { error: 'unknown_dt' };
  }
  if (dtWanted && dtWanted !== me.dt_kode) return { error: 'forbidden', message: 'Akun ini hanya untuk DT sendiri.' };
  if (!me.dt_kode) return { error: 'forbidden', message: 'Akun ini belum punya DT.' };
  return { dt_kode: me.dt_kode, nama_dt: me.nama_dt };
}
const bolehNilai_ = me => me.peran === 'pusat' || !!me.spv;

// ---------- toko dari daftar SBA App ----------
const norm_ = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
/** Toko SBA milik satu DT: distributor memuat dt_kode, atau memuat salah satu kata (4+ huruf) nama DT. Murni, diuji. */
function tokoUntukDt_(stores, dt) {
  const kode = norm_(dt.dt_kode), words = norm_(dt.nama_dt).split(' ').filter(w => w.length >= 4 && w !== 'DIST' && w !== 'DISTRIBUTOR');
  return (Array.isArray(stores) ? stores : []).filter(s => {
    const d = ' ' + norm_(s.distributor) + ' ';
    return s && s.id && ((kode && d.indexOf(' ' + kode + ' ') >= 0) || words.some(w => d.indexOf(w) >= 0));
  }).map(s => ({ id: String(s.id), nama: String(s.name || ''), area: String(s.area || ''), channel: String(s.scopeChannel || '') }));
}
function stores_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('stores_v1');
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* ambil ulang */ } }
  const res = UrlFetchApp.fetch(STORE_URL, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() !== 200) throw new Error('Daftar toko SBA App tidak terbaca (' + res.getResponseCode() + ')');
  const txt = res.getContentText(), arr = JSON.parse(txt);
  if (!Array.isArray(arr)) throw new Error('Daftar toko SBA App bukan array');
  if (txt.length < 90000) cache.put('stores_v1', txt, 6 * 3600);
  return arr;
}

// ---------- minggu (Senin sampai Minggu, WIT) ----------
function seninOf_(iso) {
  const d = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const nowWit_ = () => Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss");

// ---------- tab FOTO_TOKO ----------
function pusat_() {
  // PUSAT_ID_BAWAAN hanya ada di berkas Konfig.gs saat deploy, tidak di repo publik.
  const id = PropertiesService.getScriptProperties().getProperty('PUSAT_ID') ||
    (typeof PUSAT_ID_BAWAAN === 'string' ? PUSAT_ID_BAWAAN : '');
  if (!id) throw new Error('Script Property PUSAT_ID belum diisi');
  return SpreadsheetApp.openById(id);
}
function fotoSheet_() {
  const ss = pusat_();
  let sh = ss.getSheetByName(FOTO_TAB);
  if (!sh) { sh = ss.insertSheet(FOTO_TAB); jadiTeks_(sh); sh.getRange(1, 1, 1, FOTO_HEAD.length).setValues([FOTO_HEAD]); }
  return sh;
}
/** Semua sel jadi teks: id toko SBA 18 digit dan tanggal tidak diubah Sheets menjadi angka atau Date. */
function jadiTeks_(sh) { sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@'); }
/** Semua baris foto sebagai objek, dengan nomor baris Sheet (r) untuk pembaruan. */
function fotoRows_(sh) {
  const v = sh.getDataRange().getValues();
  return v.slice(1).map((r, i) => { const o = { r: i + 2 }; FOTO_HEAD.forEach((h, k) => { o[h] = String(r[k] == null ? '' : r[k]); }); return o; }).filter(o => o.toko_id);
}
const fotoOf_ = o => ({ file_id: o.file_id, pada: o.diunggah_pada, salesman: o.salesman, status: o.status, alasan: o.alasan, dinilai_pada: o.dinilai_pada });

/** Hitungan rekap minggu ini per jenis. Murni, diuji. foto = {'tokoId|jenis': {pada, status}}. */
function rekapFoto_(toko, foto, senin) {
  const out = {};
  Object.keys(JENIS).forEach(j => {
    const r = { toko: toko.length, ada: 0, menunggu: 0, lolos: 0, ulang: 0, belum: 0 };
    toko.forEach(t => {
      const f = foto[t.id + '|' + j];
      if (!f || String(f.pada).slice(0, 10) < senin) { r.belum++; return; }   // foto lama dari minggu lalu dianggap belum
      r.ada++; r[f.status === 'lolos' ? 'lolos' : f.status === 'ulang' ? 'ulang' : 'menunggu']++;
    });
    out[j] = r;
  });
  return out;
}

function respondFoto_(me, sc, reg) {
  const toko = tokoUntukDt_(stores_(), sc), ids = {};
  toko.forEach(t => { ids[t.id] = true; });
  const foto = {};
  fotoRows_(fotoSheet_()).filter(o => o.dt_kode === sc.dt_kode && ids[o.toko_id]).forEach(o => { foto[o.toko_id + '|' + o.jenis] = fotoOf_(o); });
  const senin = seninOf_(nowWit_().slice(0, 10));
  return { mode: 'foto', dt: { kode: sc.dt_kode, nama: sc.nama_dt }, dts: sc.dts || null, senin: senin, jenis: Object.keys(JENIS).map(k => ({ k: k, label: JENIS[k] })),
    boleh_nilai: bolehNilai_(me), toko: toko, foto: foto, rekap: rekapFoto_(toko, foto, senin) };
}

function respondFotoImg_(sc, toko, jenis) {
  if (!JENIS[jenis]) return { error: 'bad_request', message: 'jenis tidak dikenal.' };
  const o = fotoRows_(fotoSheet_()).find(x => x.dt_kode === sc.dt_kode && x.toko_id === toko && x.jenis === jenis);
  if (!o || !o.file_id) return { error: 'not_found', message: 'Foto tidak ada.' };
  return { mode: 'fotoimg', file_id: o.file_id, data: 'data:image/jpeg;base64,' + Utilities.base64Encode(driveBaca_(o.file_id)) };
}

/** Pecah dataURL jpeg: {bytes} atau {error}. Murni, diuji. */
function bacaFoto_(dataUrl) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return { error: 'bad_request', message: 'Foto harus JPEG.' };
  const approx = Math.floor(m[1].length * 3 / 4);
  if (approx > MAX_BYTES) return { error: 'bad_request', message: 'Foto terlalu besar (maks ' + Math.round(MAX_BYTES / 1024) + ' KB). Ambil ulang.' };
  if (approx < 500) return { error: 'bad_request', message: 'Foto kosong.' };
  return { b64: m[1] };
}

function unggahFoto_(body) {
  const code = String(body.code || '').trim();
  if (!code) return { error: 'missing_code' };
  const reg = readReg_(), me = findMe_(reg, code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  const sc = scopeDt_(me, reg, String(body.dt || '').trim());
  if (sc.error) return sc;
  const jenis = String(body.jenis || ''), tokoId = String(body.toko || ''), nama = String(body.salesman || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAMA);
  if (!JENIS[jenis]) return { error: 'bad_request', message: 'jenis tidak dikenal.' };
  if (!nama) return { error: 'bad_request', message: 'Isi nama salesman.' };
  const foto = bacaFoto_(body.foto); if (foto.error) return foto;
  if (!tokoUntukDt_(stores_(), sc).some(t => t.id === tokoId)) return { error: 'bad_toko', message: 'Toko ini tidak ada di daftar SBA App untuk DT Anda.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const sh = fotoSheet_(), old = fotoRows_(sh).find(o => o.dt_kode === sc.dt_kode && o.toko_id === tokoId && o.jenis === jenis);
    const pada = nowWit_();
    const fileId = driveSimpan_(Utilities.base64Decode(foto.b64), sc.dt_kode + '_' + tokoId + '_' + jenis + '_' + pada.replace(/\D/g, '') + '.jpg');   // simpan baru dulu: gagal tidak menghilangkan yang lama
    const row = [sc.dt_kode, tokoId, jenis, fileId, pada, nama, 'menunggu', '', '', ''];
    if (old) { sh.getRange(old.r, 1, 1, FOTO_HEAD.length).setValues([row]); try { driveBuang_(old.file_id); } catch (e) { /* sudah hilang */ } }
    else sh.appendRow(row);
    return { ok: true, pada: pada, status: 'menunggu' };
  } finally { lock.releaseLock(); }
}

// ---------- foto pajangan sebelum dan sesudah (akun salesman, to-do kunjungan di Monitoring Harian) ----------
/* Satu foto per tanggal|DSR|toko|tipe (sebelum atau sesudah); foto baru menggantikan dan membuang yang lama. Toko = kode Outlet Master,
   bukan id toko SBA, jadi tidak lewat daftar SBA. Hanya akun salesman; Supervisor belum melihatnya (data tersimpan untuk nanti). */
const PJG_TAB = 'PAJANGAN_FOTO';
const PJG_HEAD = ['dt_kode', 'kode_dsr', 'tanggal', 'toko', 'tipe', 'file_id', 'diunggah_pada'];
const PJG_TIPE = ['sebelum', 'sesudah'], PJG_MUNDUR_HARI = 14;
function pjgSales_(body) {
  const code = String((body && body.code) || '').trim();
  if (!code) return { error: 'missing_code' };
  const r = readReg_().find(x => x.kode_akses === code);
  if (!r) { noteBadCode_(); return { error: 'invalid_code' }; }
  const dsr = parseInt(r.kode_dsr, 10);
  if ((r.peran !== 'sales' && r.peran !== 'salesman') || !isFinite(dsr) || !r.dt_kode) return { error: 'forbidden', message: 'Foto pajangan hanya untuk akun salesman.' };
  return { dt_kode: r.dt_kode, dsr: String(dsr) };
}
function pjgSheet_() {
  const ss = pusat_();
  let sh = ss.getSheetByName(PJG_TAB);
  if (!sh) { sh = ss.insertSheet(PJG_TAB); jadiTeks_(sh); sh.getRange(1, 1, 1, PJG_HEAD.length).setValues([PJG_HEAD]); }
  return sh;
}
function pjgRows_(sh) {
  return sh.getDataRange().getValues().slice(1).map((r, i) => { const o = { r: i + 2 }; PJG_HEAD.forEach((h, k) => { o[h] = String(r[k] == null ? '' : r[k]); }); return o; }).filter(o => o.toko);
}
function unggahPajangan_(body) {
  const a = pjgSales_(body); if (a.error) return a;
  const hari = nowWit_().slice(0, 10), shift = n => new Date(Date.parse(hari + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const tgl = String(body.tanggal || ''), toko = String(body.toko || '').trim(), tipe = String(body.tipe || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || tgl > shift(1) || tgl < shift(-PJG_MUNDUR_HARI)) return { error: 'bad_request', message: 'tanggal di luar rentang.' };
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(toko)) return { error: 'bad_request', message: 'kode toko tidak valid.' };
  if (PJG_TIPE.indexOf(tipe) < 0) return { error: 'bad_request', message: 'tipe harus sebelum atau sesudah.' };
  const foto = bacaFoto_(body.foto); if (foto.error) return foto;
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const sh = pjgSheet_(), old = pjgRows_(sh).find(o => o.dt_kode === a.dt_kode && o.kode_dsr === a.dsr && o.tanggal === tgl && o.toko === toko && o.tipe === tipe);
    const pada = nowWit_();
    const fileId = driveSimpan_(Utilities.base64Decode(foto.b64), a.dt_kode + '_' + a.dsr + '_' + toko + '_' + tgl + '_' + tipe + '_' + pada.replace(/\D/g, '') + '.jpg');
    const row = [a.dt_kode, a.dsr, tgl, toko, tipe, fileId, pada];
    if (old) { sh.getRange(old.r, 1, 1, PJG_HEAD.length).setValues([row]); try { driveBuang_(old.file_id); } catch (e) { /* sudah hilang */ } }
    else sh.appendRow(row);
    return { ok: true, pada: pada };
  } finally { lock.releaseLock(); }
}
/** Foto pajangan milik DSR itu dalam PJG_MUNDUR_HARI hari terakhir: [{tanggal, toko, tipe, pada}]. Tanpa isi foto. */
function muatPajangan_(body) {
  const a = pjgSales_(body); if (a.error) return a;
  const hari = nowWit_().slice(0, 10), dari = new Date(Date.parse(hari + 'T00:00:00Z') - PJG_MUNDUR_HARI * 86400000).toISOString().slice(0, 10);
  return { ok: true, rows: pjgRows_(pjgSheet_()).filter(o => o.dt_kode === a.dt_kode && o.kode_dsr === a.dsr && o.tanggal >= dari).map(o => ({ tanggal: o.tanggal, toko: o.toko, tipe: o.tipe, pada: o.diunggah_pada })) };
}

function nilaiFoto_(body) {
  const code = String(body.code || '').trim();
  if (!code) return { error: 'missing_code' };
  const reg = readReg_(), me = findMe_(reg, code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  if (!bolehNilai_(me)) return { error: 'forbidden', message: 'Hanya Supervisor atau pusat yang boleh menilai foto.' };
  const sc = scopeDt_(me, reg, String(body.dt || '').trim());
  if (sc.error) return sc;
  const hasil = String(body.hasil || ''), alasan = String(body.alasan || '').replace(/\s+/g, ' ').trim().slice(0, MAX_ALASAN);
  if (hasil !== 'lolos' && hasil !== 'ulang') return { error: 'bad_request', message: 'hasil harus lolos atau ulang.' };
  if (hasil === 'ulang' && !alasan) return { error: 'bad_request', message: 'Tulis alasan agar salesman tahu apa yang diperbaiki.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const sh = fotoSheet_(), o = fotoRows_(sh).find(x => x.dt_kode === sc.dt_kode && x.toko_id === String(body.toko || '') && x.jenis === String(body.jenis || ''));
    if (!o) return { error: 'not_found', message: 'Foto tidak ada.' };
    if (o.file_id !== String(body.file_id || '')) return { error: 'changed', message: 'Salesman baru saja mengganti foto ini. Muat ulang lalu nilai foto yang baru.' };
    const pada = nowWit_(), oleh = (me.peran === 'pusat' ? 'pusat' : 'spv:' + me.dt_kode);
    sh.getRange(o.r, 7, 1, 4).setValues([[hasil, hasil === 'ulang' ? alasan : '', pada, oleh]]);
    return { ok: true, status: hasil, dinilai_pada: pada };
  } finally { lock.releaseLock(); }
}

// ---------- Drive (lapisan tipis, diganti palsu di tes) ----------
function driveFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('FOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* dibuat ulang */ } }
  const f = DriveApp.createFolder('Foto Toko Jendela Jasper');
  props.setProperty('FOTO_FOLDER_ID', f.getId());
  return f;
}
function driveSimpan_(bytes, nama) { return driveFolder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', nama)).getId(); }
function driveBuang_(id) { DriveApp.getFileById(id).setTrashed(true); }
function driveBaca_(id) { return DriveApp.getFileById(id).getBlob().getBytes(); }

/** Jalankan sekali dari editor setelah push: memunculkan dialog izin Drive, lalu membuat folder. */
function izinkan() { Logger.log('Folder foto: ' + driveFolder_().getName()); }
/** Jalankan dari editor: cek pengaturan tanpa mencetak kode akses. */
function cekPengaturan() {
  const reg = readReg_(), stores = stores_();
  reg.filter(r => r.peran === 'dt').forEach(r => Logger.log('dt ' + r.dt_kode + ': ' + tokoUntukDt_(stores, r).length + ' toko di daftar SBA App'));
  Logger.log('Daftar SBA App: ' + stores.length + ' toko. Folder: ' + driveFolder_().getName());
}
