/**
 * Penilaian 6P, tugas perombakan, dan laporan harian Supervisor DT (SOP harian, tahap 2).
 * Satu proyek dengan Foto Toko (Code.gs): memakai akun DAFTAR_DT, daftar toko SBA App, dan folder Drive yang sama.
 *
 * Tab Sheet PUSAT (dibuat otomatis):
 *   KONFIG_6P     kategori, label, aktif, target_sos. Isi awal dari KATEGORI_6P_BAWAAN (berkas Konfig.gs saat deploy, tidak di repo).
 *   PENILAIAN_6P  satu baris per tanggal, toko, kategori, dengan foto rak wajib. Hari lain = baris baru, jadi penilaian lama tidak bisa diubah.
 *   TUGAS_6P      tugas perombakan ke salesman atau SBA; dibuka lewat token di link, tanpa login.
 *   LAPORAN_6P    satu baris per tanggal per DT saat Supervisor membagikan laporan.
 *   LIBUR_6P      tanggal libur (laporan tidak wajib). Minggu otomatis tidak wajib.
 *
 * Endpoint (dirutekan dari Code.gs):
 *   GET  ?view=p6&code=&dt=&tgl=          GET ?view=tugas&t=          GET ?view=tugasimg&t=&jenis=     GET ?view=p6img&code=&dt=&file=
 *   POST simpanPenilaian, buatTugas, kirimLaporan (code)            POST unggahTugas (t)
 *
 * Jalankan sekali dari editor setelah push: pasang6p() (membuat tab). Foto > 90 hari dibuang otomatis sekali sehari saat view=p6 dibuka.
 */
const P6 = ['product', 'pack', 'price', 'placement', 'preposition', 'promo'];
const P6_LABEL = { product: 'Product', pack: 'Pack', price: 'Price', placement: 'Placement', preposition: 'Preposition', promo: 'Promo' };
const KAT_6P = [['leaf', 'Leaf & Instant Tea', false], ['seasonings', 'Seasonings'], ['bouillons', 'Bouillons'], ['beverages', 'Soy & Fruit Beverages'],
  ['skin_cleansing', 'Skin Cleansing'], ['toothbrush', 'Toothbrush'], ['toothpaste', 'Toothpaste'], ['deodorants', 'Deodorants'], ['baby_care', 'Baby Care'],
  ['body_care', 'Body Care'], ['face_care', 'Face Care'], ['hair_care', 'Hair Care'], ['fabric_enhancers', 'Fabric Enhancers'], ['fabric_cleaning', 'Fabric Cleaning'],
  ['dishwash', 'Dishwash'], ['cleaners', 'Cleaners']];
const KENDALA_6P = [['stok_kosong', 'Stok DT kosong'], ['nego_pic', 'Perlu nego dengan PIC toko'], ['kompetitor', 'Pajangan disewa kompetitor'], ['lain', 'Lainnya']];
const CH_6P = 'LMT SPM', BATAS_JAM = 24, TOKEN_HARI = 7, SIMPAN_HARI = 90, MAX_CATATAN = 200, MAX_CATATAN_P = 120, MAX_RINGKAS = 2000;
const H6 = {
  KONFIG_6P: ['kategori', 'label', 'aktif', 'target_sos'],
  PETA_6P: ['category', 'kategori6'],   // diisi pemilik: Category Key (GS_KAT_PRODUK) -> kunci kategori 6P
  PENILAIAN_6P: ['tanggal', 'dt_kode', 'toko_id', 'kategori', 'product', 'pack', 'price', 'facing_ul', 'facing_total', 'sos', 'placement', 'preposition', 'promo', 'skor', 'kendala', 'catatan', 'file_id', 'dinilai_oleh', 'pada', 'catatan_p', 'sku_product', 'sku_pack'],
  TUGAS_6P: ['token', 'dt_kode', 'toko_id', 'kategori', 'p_gagal', 'penerima_jenis', 'penerima_nama', 'dibuat_pada', 'batas', 'before_file_id', 'before_pada', 'after_file_id', 'after_pada', 'dibuat_oleh', 'arahan'],
  LAPORAN_6P: ['tanggal', 'dt_kode', 'dikirim_pada', 'oleh', 'ringkasan'],
  LIBUR_6P: ['tanggal', 'ket'],
};

// ---------- tab ----------
function tab6_(name) {
  const ss = pusat_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    jadiTeks_(sh);
    sh.getRange(1, 1, 1, H6[name].length).setValues([H6[name]]);
    if (name === 'KONFIG_6P') {
      const awal = typeof KATEGORI_6P_BAWAAN !== 'undefined' && Array.isArray(KATEGORI_6P_BAWAAN) ? KATEGORI_6P_BAWAAN
        : KAT_6P.map(k => [k[0], k[1], k[2] !== false, '']);
      if (awal.length) sh.getRange(2, 1, awal.length, 4).setValues(awal);
    }
  }
  return sh;
}
/** Baris tab sebagai objek string, dengan nomor baris (r). */
function rows6_(name) {
  const h = H6[name], v = tab6_(name).getDataRange().getValues();
  return v.slice(1).map((r, i) => { const o = { r: i + 2 }; h.forEach((k, j) => { const x = r[j]; o[k] = x instanceof Date ? Utilities.formatDate(x, TZ, k === 'tanggal' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss") : String(x == null ? '' : x); }); return o; })
    .filter(o => o[h[0]]);
}
function tulis6_(name, o) {
  const sh = tab6_(name), row = H6[name].map(k => o[k] == null ? '' : o[k]);
  if (o.r) sh.getRange(o.r, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
}
const tgl6_ = v => String(v || '').slice(0, 10);
const isBool_ = v => v === true || v === false;

/** Kategori dari KONFIG_6P: [{k, label, aktif, target}]. target = angka persen atau null. */
function kategori6_() {
  return rows6_('KONFIG_6P').map(o => ({ k: o.kategori, label: o.label || o.kategori, aktif: String(o.aktif).toUpperCase() !== 'FALSE', target: o.target_sos === '' || isNaN(+o.target_sos) ? null : +o.target_sos }));
}

// ---------- hitungan murni (diuji) ----------
/** SOS persen dari facing; null bila tidak sah. */
function sos6_(ul, total) {
  ul = +ul; total = +total;
  if (!isFinite(ul) || !isFinite(total) || total <= 0 || ul < 0 || ul > total) return null;
  return Math.round(ul / total * 1000) / 10;
}
/** Tambah jam ke waktu ISO lokal (tanpa zona). */
function isoTambah_(iso, jam) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(String(iso || ''));
  if (!m) return '';
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + jam * 3600e3).toISOString().slice(0, 19);
}
/** baru | before | selesai | terlambat. Terlambat = belum ada foto after dan waktu sudah lewat batas. */
function statusTugas6_(t, now) {
  if (t.after_file_id) return 'selesai';
  if (now > t.batas) return 'terlambat';
  return t.before_file_id ? 'before' : 'baru';
}
/** Laporan wajib: bukan Minggu dan bukan tanggal libur. */
function wajib6_(tgl, libur) {
  const d = new Date(Date.UTC(+tgl.slice(0, 4), +tgl.slice(5, 7) - 1, +tgl.slice(8, 10)));
  return d.getUTCDay() !== 0 && !(libur || []).includes(tgl);
}
function hariMundur_(tgl, n) {
  const d = new Date(Date.UTC(+tgl.slice(0, 4), +tgl.slice(5, 7) - 1, +tgl.slice(8, 10)));
  const out = [];
  for (let i = 0; i < n; i++) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); }
  return out;
}

// ---------- akses ----------
function masuk6_(code, dtWanted) {
  code = String(code || '').trim();
  if (!code) return { error: 'missing_code' };
  const reg = readReg_(), me = findMe_(reg, code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  const sc = scopeDt_(me, reg, String(dtWanted || '').trim());
  if (sc.error) return sc;
  return { me: me, sc: sc, reg: reg };
}
const toko6_ = sc => tokoUntukDt_(stores_(), sc).filter(t => t.channel === CH_6P);

// ---------- GET ----------
/** Kode SKU (kolom sku GS_KAT_PRODUK) -> kunci kategori 6P aktif, lewat category dan PETA_6P (category -> kategori6). Huruf besar kecil dan spasi tepi diabaikan.
 *  Hanya kode yang diminta client (kunci) yang dikembalikan: GS_KAT_PRODUK memuat seluruh hierarki produk, jadi respons tetap kecil. Tanpa kunci: kosong. */
function petaSku6_(kunci) {
  const norm = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
  const aktif = {}; kategori6_().forEach(k => { if (k.aktif) aktif[k.k] = true; });
  const peta = {}; rows6_('PETA_6P').forEach(o => { if (aktif[o.kategori6]) peta[norm(o.category)] = o.kategori6; });
  const minta = {}; (Array.isArray(kunci) ? kunci : []).slice(0, 5000).forEach(k => { if (typeof k === 'string' && k.length <= 40) minta[k] = true; });
  const sh = pusat_().getSheetByName('GS_KAT_PRODUK'), out = {};
  if (!sh || !Object.keys(minta).length || !Object.keys(peta).length) return out;
  const v = sh.getDataRange().getValues(), h = v[0] || [], iS = h.indexOf('sku'), iC = h.indexOf('category');
  if (iS < 0 || iC < 0) return out;
  v.slice(1).forEach(r => { const k = peta[norm(r[iC])], sku = String(r[iS] == null ? '' : r[iS]).trim(); if (k && sku && minta[sku]) out[sku] = k; });
  return out;
}
function respondP6_(me, sc, reg, tglWanted, opsi) {
  opsi = opsi || {};
  const now = nowWit_(), hariIni = now.slice(0, 10), tgl = /^\d{4}-\d{2}-\d{2}$/.test(tglWanted || '') ? tglWanted : hariIni;
  const kat = kategori6_(), boleh = boleh6_(me);
  const penilaian = rows6_('PENILAIAN_6P').filter(o => o.dt_kode === sc.dt_kode && o.tanggal === tgl).map(nilaiOut_);
  const batasLama = hariMundur_(hariIni, 14).pop();
  const tugas = rows6_('TUGAS_6P').filter(t => t.dt_kode === sc.dt_kode && !/^sstd_/.test(t.kategori) && (tgl6_(t.dibuat_pada) >= batasLama || !t.after_file_id))   // tugas SSTD tampil di bagian SSTD (view=sstd)
    .map(t => tugasOut_(t, now, boleh));
  const lap = rows6_('LAPORAN_6P').find(o => o.dt_kode === sc.dt_kode && o.tanggal === tgl);
  const out = { mode: 'p6', dt: { kode: sc.dt_kode, nama: sc.nama_dt }, dts: sc.dts || null, tgl: tgl, hari_ini: hariIni, boleh_nilai: boleh, boleh_spv: bolehNilai_(me),
    kategori: kat.filter(k => k.aktif).map(k => ({ k: k.k, label: k.label, target: k.target })), p6: P6.map(p => ({ k: p, label: P6_LABEL[p] })),
    kendala: KENDALA_6P.map(k => ({ k: k[0], label: k[1] })), toko: opsi.tanpaToko ? [] : toko6_(sc).map(t => ({ id: t.id, nama: t.nama, area: t.area })),
    penilaian: penilaian, peta: petaSku6_(opsi.kunci), tugas: tugas, laporan: lap ? { dikirim_pada: lap.dikirim_pada } : null };
  if (me.peran === 'pusat') out.rekap = rekap6_(reg, now);
  bersihkanHarian6p_();
  return out;
}
/** POST muatP6: data 6P untuk Kunjungan Toko (tanpa daftar toko SBA App). kunci = kode SKU/parent yang dicari di peta kategori. */
function muatP6_(body) {
  const a = masuk6_(body.code, body.dt); if (a.error) return a;
  const out = respondP6_(a.me, a.sc, a.reg, String(body.tgl || ''), { kunci: body.kunci, tanpaToko: true });
  return Object.assign({ masuk: masukOf_(a.me) }, out);
}
function nilaiOut_(o) {
  const b = v => String(v).toUpperCase() === 'TRUE';
  return { toko_id: o.toko_id, kategori: o.kategori, product: b(o.product), pack: b(o.pack), price: b(o.price), placement: b(o.placement), preposition: b(o.preposition), promo: b(o.promo),
    facing_ul: +o.facing_ul || 0, facing_total: +o.facing_total || 0, sos: o.sos === '' ? null : +o.sos, skor: +o.skor || 0, kendala: o.kendala, catatan: o.catatan, catatan_p: catatanP_(o.catatan_p), sku_product: buktiOut_(o.sku_product), sku_pack: buktiOut_(o.sku_pack), file_id: o.file_id, pada: o.pada };
}
/** Catatan per P: teks JSON di sheet -> objek {product: '...'} hanya untuk kunci P yang dikenal. */
function catatanP_(raw) {
  let o = {};
  try { o = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (e) { o = {}; }
  const out = {};
  P6.forEach(k => { const v = o && typeof o[k] === 'string' ? o[k].replace(/\s+/g, ' ').trim().slice(0, MAX_CATATAN_P) : ''; if (v) out[k] = v; });
  return out;
}
/** Bukti silang SKU Product atau Pack: {ada: kode[], total: n}. null bila tidak ada atau total 0 (pakai isian manual); {error} bila tidak sah. */
const MAX_SKU_6P = 500;
function buktiSku_(raw) {
  if (raw == null || raw === '') return null;
  const total = raw && +raw.total, ada = raw && raw.ada;
  if (!Array.isArray(ada) || !Number.isInteger(total) || total < 0 || total > 5000 || ada.length > MAX_SKU_6P) return { error: 'bad_request', message: 'Bukti SKU tidak sah.' };
  const uniq = [], seen = {};
  for (const k of ada) {
    if (typeof k !== 'string' || !/^[A-Za-z0-9_.-]{1,30}$/.test(k)) return { error: 'bad_request', message: 'Kode SKU tidak sah.' };
    if (!seen[k]) { seen[k] = 1; uniq.push(k); }
  }
  return total === 0 ? null : { ada: uniq, total: total };
}
const buktiOut_ = raw => { try { const o = JSON.parse(raw || 'null'); return o && Array.isArray(o.ada) ? o : null; } catch (e) { return null; } };
function tugasOut_(t, now, denganToken) {
  const o = { toko_id: t.toko_id, kategori: t.kategori, p_gagal: t.p_gagal ? t.p_gagal.split(',') : [], penerima_jenis: t.penerima_jenis, penerima_nama: t.penerima_nama,
    dibuat_pada: t.dibuat_pada, batas: t.batas, arahan: t.arahan || '', before: t.before_file_id || '', before_pada: t.before_pada, after: t.after_file_id || '', after_pada: t.after_pada, status: statusTugas6_(t, now) };
  if (denganToken) o.token = t.token;
  return o;
}
/** Rekap pusat: 7 hari terakhir per DT. */
function rekap6_(reg, now) {
  const hari = hariMundur_(now.slice(0, 10), 7), libur = rows6_('LIBUR_6P').map(o => tgl6_(o.tanggal));
  const pen = rows6_('PENILAIAN_6P'), lap = rows6_('LAPORAN_6P'), tug = rows6_('TUGAS_6P');
  return reg.filter(r => r.peran === 'dt' && r.dt_kode).map(r => {
    const dt = r.dt_kode, mine = tug.filter(t => t.dt_kode === dt);
    const selesai = (toko, kat, sejak) => mine.some(t => t.toko_id === toko && t.kategori === kat && t.after_file_id && tgl6_(t.dibuat_pada) >= sejak);
    const kendala = pen.filter(o => o.dt_kode === dt && o.kendala && +o.skor < 6 && o.tanggal >= hari[hari.length - 1] && !selesai(o.toko_id, o.kategori, o.tanggal));
    return { dt_kode: dt, nama: r.nama_dt, terlambat: mine.filter(t => statusTugas6_(t, now) === 'terlambat').length, kendala_terbuka: kendala.length,
      hari: hari.map(tgl => {
        const p = pen.filter(o => o.dt_kode === dt && o.tanggal === tgl), l = lap.find(o => o.dt_kode === dt && o.tanggal === tgl);
        const toko = {}; p.forEach(o => { toko[o.toko_id] = true; });
        return { tgl: tgl, wajib: wajib6_(tgl, libur), dikirim_pada: l ? l.dikirim_pada : '', toko: Object.keys(toko).length, skor_rata: p.length ? Math.round(p.reduce((n, o) => n + (+o.skor || 0), 0) / p.length * 10) / 10 : null };
      }) };
  }).filter((x, i, a) => a.findIndex(y => y.dt_kode === x.dt_kode) === i);
}

function respondTugas_(token) {
  const t = cariTugas_(token);
  if (t.error) return t;
  if (/^sstd_/.test(t.kategori)) return respondTugasSstd_(t);   // panel SSTD: lihat SSTD.gs
  const kat = kategori6_().find(k => k.k === t.kategori), toko = tokoUntukDt_(stores_(), { dt_kode: t.dt_kode, nama_dt: '' }).find(x => x.id === t.toko_id);
  const o = tugasOut_(t, nowWit_(), false), p = nilaiTugas_(t), kd = p && KENDALA_6P.find(k => k[0] === p.kendala);
  return { mode: 'tugas', toko: toko ? toko.nama : t.toko_id, kategori: kat ? kat.label : t.kategori, p_gagal: o.p_gagal.map(x => P6_LABEL[x] || x), p_gagal_k: o.p_gagal, penerima_jenis: o.penerima_jenis,
    penerima_nama: o.penerima_nama, batas: o.batas, status: o.status, before: !!o.before, after: !!o.after, arahan: t.arahan || '',
    nilai: p ? { skor: +p.skor || 0, sos: p.sos === '' ? null : +p.sos, target: kat ? kat.target : null, facing_ul: +p.facing_ul || 0, facing_total: +p.facing_total || 0,
      kendala: kd ? kd[1] : '', catatan: p.catatan || '', catatan_p: catatanP_(p.catatan_p), foto: !!p.file_id, dinilai_pada: p.pada } : null };
}
/** Penilaian yang melahirkan tugas: toko dan kategori sama, tanggal tugas dibuat. */
function nilaiTugas_(t) {
  if (/^sstd_/.test(t.kategori)) return nilaiTugasSstd_(t);
  return rows6_('PENILAIAN_6P').find(o => o.dt_kode === t.dt_kode && o.toko_id === t.toko_id && o.kategori === t.kategori && o.tanggal === tgl6_(t.dibuat_pada)) || null;
}
/** Tugas dari token; menolak token salah dan token kedaluwarsa (foto after + 7 hari). */
function cariTugas_(token) {
  token = String(token || '');
  if (!/^[a-f0-9]{32,64}$/.test(token)) return { error: 'not_found', message: 'Link tugas tidak valid.' };
  const t = rows6_('TUGAS_6P').find(x => x.token === token);
  if (!t) return { error: 'not_found', message: 'Link tugas tidak valid.' };
  if (t.after_pada && nowWit_() > isoTambah_(t.after_pada, TOKEN_HARI * 24)) return { error: 'expired', message: 'Tugas ini sudah selesai dan link sudah ditutup.' };
  return t;
}
function respondTugasImg_(token, jenis) {
  const t = cariTugas_(token);
  if (t.error) return t;
  const p = jenis === 'spv' ? nilaiTugas_(t) : null;   // foto rak saat Supervisor menilai
  const id = jenis === 'before' ? t.before_file_id : jenis === 'after' ? t.after_file_id : p ? p.file_id : '';
  if (!id) return { error: 'not_found', message: 'Foto belum ada.' };
  return { mode: 'tugasimg', data: 'data:image/jpeg;base64,' + Utilities.base64Encode(driveBaca_(id)) };
}
/** Foto penilaian atau tugas milik DT akun itu. */
function respondP6Img_(sc, file) {
  file = String(file || '');
  const milik = file && (rows6_('PENILAIAN_6P').some(o => o.dt_kode === sc.dt_kode && o.file_id === file) || fotoSstdMilik_(sc.dt_kode, file) ||
    rows6_('TUGAS_6P').some(t => t.dt_kode === sc.dt_kode && (t.before_file_id === file || t.after_file_id === file)));
  if (!milik) return { error: 'not_found', message: 'Foto tidak ada.' };
  return { mode: 'p6img', data: 'data:image/jpeg;base64,' + Utilities.base64Encode(driveBaca_(file)) };
}

// ---------- POST ----------
function simpanPenilaian_(body) {
  const a = masuk6_(body.code, body.dt); if (a.error) return a;
  if (!boleh6_(a.me)) return { error: 'forbidden', message: 'Hanya akun DT atau pusat yang menilai 6P.' };
  const kat = kategori6_().find(k => k.k === String(body.kategori || ''));
  if (!kat || !kat.aktif) return { error: 'bad_request', message: 'Kategori tidak aktif.' };
  if (kat.target == null) return { error: 'bad_request', message: 'Target SOS kategori ini belum diisi di KONFIG_6P.' };
  const tokoId = String(body.toko || '');
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(tokoId)) return { error: 'bad_request', message: 'Kode toko tidak sah.' };   // kode Outlet Master; dt_kode dari akun membatasi baris ke DT sendiri
  const p5 = ['product', 'pack', 'price', 'preposition', 'promo'];
  if (!p5.every(p => isBool_(body[p]))) return { error: 'bad_request', message: 'Isi Ya atau Tidak untuk semua P.' };
  const ul = +body.facing_ul, total = +body.facing_total, sos = sos6_(ul, total);
  if (!Number.isInteger(ul) || !Number.isInteger(total) || total > 9999 || sos == null) return { error: 'bad_request', message: 'Facing tidak sah: total harus lebih dari 0 dan facing Unilever tidak lebih dari total.' };
  const kendala = String(body.kendala || '');
  if (kendala && !KENDALA_6P.some(k => k[0] === kendala)) return { error: 'bad_request', message: 'Kendala tidak dikenal.' };
  const catP = catatanP_(body.catatan_p);
  const bProd = buktiSku_(body.sku_product), bPack = buktiSku_(body.sku_pack);
  if (bProd && bProd.error) return bProd;
  if (bPack && bPack.error) return bPack;
  const lolosSku = b => b.ada.length >= b.total;
  if (bProd) body.product = lolosSku(bProd);   // silang SKU menentukan Product dan Pack; isian manual hanya bila kategori tanpa daftar SKU
  if (bPack) body.pack = lolosSku(bPack);
  let foto = null;
  if (body.foto) { foto = bacaFoto_(body.foto); if (foto.error) return foto; }
  const placement = sos >= kat.target, skor = p5.filter(p => body[p]).length + (placement ? 1 : 0);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const pada = nowWit_(), tgl = pada.slice(0, 10);
    const old = rows6_('PENILAIAN_6P').find(o => o.tanggal === tgl && o.dt_kode === a.sc.dt_kode && o.toko_id === tokoId && o.kategori === kat.k);
    if (!foto && !(old && old.file_id)) return { error: 'bad_request', message: 'Foto rak wajib untuk setiap penilaian.' };   // ubah di hari yang sama boleh memakai foto yang sudah ada
    let fileId = old ? old.file_id : '';
    if (foto) {
      fileId = drive6Simpan_(Utilities.base64Decode(foto.b64), a.sc.dt_kode + '_' + tokoId + '_' + kat.k + '_6p_' + pada.replace(/\D/g, '') + '.jpg');
      if (old && old.file_id) { try { driveBuang_(old.file_id); } catch (e) { /* sudah hilang */ } }
    }
    tulis6_('PENILAIAN_6P', { r: old ? old.r : 0, tanggal: tgl, dt_kode: a.sc.dt_kode, toko_id: tokoId, kategori: kat.k, product: body.product, pack: body.pack, price: body.price,
      facing_ul: ul, facing_total: total, sos: sos, placement: placement, preposition: body.preposition, promo: body.promo, skor: skor, kendala: kendala,
      catatan: String(body.catatan || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CATATAN), file_id: fileId, dinilai_oleh: oleh6_(a.me), pada: pada, catatan_p: Object.keys(catP).length ? JSON.stringify(catP) : '', sku_product: bProd ? JSON.stringify(bProd) : '', sku_pack: bPack ? JSON.stringify(bPack) : '' });
    return { ok: true, skor: skor, sos: sos, placement: placement, file_id: fileId };
  } finally { lock.releaseLock(); }
}
/** Menilai 6P: pusat dan semua akun DT (DSS, OM, supervisor). Akun salesman sudah ditolak findMe_. Foto Toko dan SSTD tetap memakai bolehNilai_. */
const boleh6_ = me => me.peran === 'pusat' || me.peran === 'dt';
const oleh6_ = me => me.peran === 'pusat' ? 'pusat' : (me.spv ? 'spv:' : 'dt:') + me.dt_kode;

function buatTugas_(body) {
  const a = masuk6_(body.code, body.dt); if (a.error) return a;
  if (!boleh6_(a.me)) return { error: 'forbidden', message: 'Hanya akun DT atau pusat yang membuat tugas.' };
  const jenis = String(body.penerima_jenis || ''), nama = String(body.penerima_nama || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAMA);
  if (jenis !== 'salesman' && jenis !== 'sba') return { error: 'bad_request', message: 'Pilih penerima: salesman atau SBA.' };
  if (!nama) return { error: 'bad_request', message: 'Isi nama penerima.' };
  const arahan = String(body.arahan || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CATATAN);
  const now = nowWit_(), tokoId = String(body.toko || ''), kat = String(body.kategori || '');
  const p = rows6_('PENILAIAN_6P').find(o => o.tanggal === now.slice(0, 10) && o.dt_kode === a.sc.dt_kode && o.toko_id === tokoId && o.kategori === kat);
  if (!p) return { error: 'bad_request', message: 'Nilai kategori ini dulu hari ini.' };
  if (+p.skor >= 6) return { error: 'bad_request', message: 'Skor sudah 6, tidak perlu tugas.' };
  const gagal = P6.filter(k => String(p[k]).toUpperCase() !== 'TRUE');
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const batas = isoTambah_(now, BATAS_JAM);
    tulis6_('TUGAS_6P', { token: token, dt_kode: a.sc.dt_kode, toko_id: tokoId, kategori: kat, p_gagal: gagal.join(','), penerima_jenis: jenis, penerima_nama: nama, arahan: arahan,
      dibuat_pada: now, batas: batas, dibuat_oleh: oleh6_(a.me) });
    return { ok: true, token: token, batas: batas };
  } finally { lock.releaseLock(); }
}

function unggahTugas_(body) {
  const jenis = String(body.jenis || '');
  if (jenis !== 'before' && jenis !== 'after') return { error: 'bad_request', message: 'Jenis foto harus before atau after.' };
  const foto = bacaFoto_(body.foto); if (foto.error) return foto;
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const t = cariTugas_(body.t); if (t.error) return t;
    if (jenis === 'after' && !t.before_file_id) return { error: 'bad_request', message: 'Kirim foto before dulu.' };
    const pada = nowWit_(), lama = t[jenis + '_file_id'];
    const id = drive6Simpan_(Utilities.base64Decode(foto.b64), t.dt_kode + '_' + t.toko_id + '_' + t.kategori + '_' + jenis + '_' + pada.replace(/\D/g, '') + '.jpg');
    t[jenis + '_file_id'] = id; t[jenis + '_pada'] = pada;
    tulis6_('TUGAS_6P', t);
    if (lama) { try { driveBuang_(lama); } catch (e) { /* sudah hilang */ } }
    return { ok: true, status: statusTugas6_(t, pada) };
  } finally { lock.releaseLock(); }
}

function kirimLaporan_(body) {
  const a = masuk6_(body.code, body.dt); if (a.error) return a;
  if (!boleh6_(a.me)) return { error: 'forbidden', message: 'Hanya akun DT atau pusat yang mengirim laporan.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const now = nowWit_(), tgl = now.slice(0, 10);
    const old = rows6_('LAPORAN_6P').find(o => o.tanggal === tgl && o.dt_kode === a.sc.dt_kode);
    const row = { r: old ? old.r : 0, tanggal: tgl, dt_kode: a.sc.dt_kode, dikirim_pada: old ? old.dikirim_pada : now, oleh: oleh6_(a.me), ringkasan: String(body.ringkasan || '').slice(0, MAX_RINGKAS) };
    tulis6_('LAPORAN_6P', row);
    return { ok: true, dikirim_pada: row.dikirim_pada };
  } finally { lock.releaseLock(); }
}

// ---------- Drive dan perawatan ----------
function drive6Folder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('FOTO6P_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* dibuat ulang */ } }
  const f = driveFolder_().createFolder('6P');
  props.setProperty('FOTO6P_FOLDER_ID', f.getId());
  return f;
}
function drive6Simpan_(bytes, nama) { return drive6Folder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', nama)).getId(); }

/** Buang foto 6P yang lebih tua dari 90 hari (pemicu harian). Baris tetap ada, kolom file dikosongkan. */
function bersihkan6p() {
  const batas = isoTambah_(nowWit_(), -SIMPAN_HARI * 24);
  const buang = id => { if (id) { try { driveBuang_(id); } catch (e) { /* sudah hilang */ } } };
  rows6_('PENILAIAN_6P').forEach(o => { if (o.file_id && o.pada < batas) { buang(o.file_id); o.file_id = ''; tulis6_('PENILAIAN_6P', o); } });
  bersihkanSstd_();
  rows6_('TUGAS_6P').forEach(t => {
    let ubah = false;
    ['before', 'after'].forEach(j => { if (t[j + '_file_id'] && t[j + '_pada'] < batas) { buang(t[j + '_file_id']); t[j + '_file_id'] = ''; ubah = true; } });
    if (ubah) tulis6_('TUGAS_6P', t);
  });
}
/** Bersihkan sekali sehari saat halaman dibuka (tanpa pemicu waktu, jadi tidak perlu izin ScriptApp baru). */
function bersihkanHarian6p_() {
  const c = CacheService.getScriptCache();
  if (c.get('bersih6p')) return;
  c.put('bersih6p', '1', 21600);
  try { bersihkan6p(); } catch (e) { /* dicoba lagi lain kali */ }
}
/** Jalankan SEKALI dari editor: buang penilaian dan tugas 6P lama (toko SBA App). Hanya jalan bila konfirmasi persis 'BUANG'.
 *  Isi lama disalin dulu ke tab PENILAIAN_6P_LAMA_<tanggal> dan TUGAS_6P_LAMA_<tanggal>. Tugas SSTD (kategori berawalan sstd_) di TUGAS_6P tetap ada.
 *  Foto di Drive tidak dihapus (baris cadangan masih memuat id file), jadi pembersih 90 hari tidak menyentuhnya lagi. */
function buang6pLama(konfirmasi) {
  if (konfirmasi !== 'BUANG') throw new Error("Pembuangan tidak jalan. Jalankan buang6pLama('BUANG') untuk mengonfirmasi.");
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const ss = pusat_(), cap = nowWit_().slice(0, 10).replace(/-/g, ''), hasil = {};
    ['PENILAIAN_6P', 'TUGAS_6P'].forEach(n => {
      const sh = tab6_(n), v = sh.getDataRange().getValues(), h = H6[n], iKat = h.indexOf('kategori');
      let nama = n + '_LAMA_' + cap; if (ss.getSheetByName(nama)) nama += '_' + nowWit_().slice(11, 19).replace(/:/g, '');
      const cad = ss.insertSheet(nama), w = Math.max.apply(null, v.map(r => r.length).concat([1]));
      if (v.length > cad.getMaxRows()) cad.insertRowsAfter(cad.getMaxRows(), v.length - cad.getMaxRows());
      cad.getRange(1, 1, v.length, w).setValues(v.map(r => r.concat(Array(w - r.length).fill(''))));
      const tetap = n === 'TUGAS_6P' ? v.slice(1).filter(r => /^sstd_/.test(String(r[iKat]))) : [];
      sh.clearContents();
      sh.getRange(1, 1, 1 + tetap.length, h.length).setValues([h].concat(tetap.map(r => r.slice(0, h.length).concat(Array(Math.max(0, h.length - r.length)).fill('')))));
      hasil[n === 'PENILAIAN_6P' ? 'penilaian' : 'tugas'] = Math.max(0, v.length - 1 - tetap.length);
    });
    Logger.log('Dibuang: ' + hasil.penilaian + ' penilaian, ' + hasil.tugas + ' tugas 6P. Cadangan ada di tab *_LAMA_' + cap + '.');
    return hasil;
  } finally { lock.releaseLock(); }
}
/** Jalankan sekali dari editor setelah push: membuat tab 6P dan menjadikan tab Foto Toko teks. */
function pasang6p() {
  Object.keys(H6).forEach(n => { tab6_(n).getRange(1, 1, 1, H6[n].length).setValues([H6[n]]); });   // kolom baru (mis. arahan) mendapat judul
  jadiTeks_(fotoSheet_());   // Foto Toko: kolom id toko jadi teks untuk baris berikutnya
  const ids = {}; stores_().forEach(s => { ids[String(s.id)] = true; });
  const foto = fotoRows_(fotoSheet_());
  Logger.log('Foto Toko: ' + foto.length + ' baris, id toko tidak cocok daftar SBA: ' + foto.filter(o => !ids[o.toko_id]).length);
  Logger.log('Tab 6P siap. Kategori aktif: ' + kategori6_().filter(k => k.aktif).length + ', tanpa target: ' + kategori6_().filter(k => k.aktif && k.target == null).length);
}
