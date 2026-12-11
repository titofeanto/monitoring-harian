/**
 * Trading Term (TT) toko modern: plan setahun, faktur UID, klaim promo toko, pembayaran, link baca-saja per grup.
 * Rancangan: docs/superpowers/specs/2026-12-10-trading-term-design.md.
 *
 * Data di Google Sheet TERPISAH "Trading Term" (Script Property TT_ID), bukan Sheet PUSAT, dan tidak pernah di repo.
 * Server hanya menyimpan dan membaca; halaman yang menghitung (assets/tt-calc.js).
 *
 * Akses:
 *   pusat  semua grup; satu-satunya yang menambah/mengubah pembayaran dan membuat/mencabut link toko.
 *   spv    grup dengan dt_kode = DT-nya; boleh upload UID dan klaim untuk DT sendiri.
 *   dt     (akun salesman/DT) ditolak.
 *   link   ?view=tttoko&t=<token 64 hex>: tanpa kode akses, satu grup, tanpa catatan internal dan bukti bayar.
 *
 * Endpoint:
 *   GET  ?view=tt&code=                    GET ?view=ttbukti&code=&id=          GET ?view=tttoko&t=
 *   POST simpanFakturTT {code, dt, bulan, faktur[]}       POST simpanKlaimTT {code, grup_id, outlet_kode, program, periode_awal, periode_akhir, baris[]}
 *   POST simpanBayarTT {code, grup_id, id?, hapus?, kode, kuartal, brief, mekanisme, nominal, tgl_tanda_terima, status, tgl_potong, bukti?}
 *   POST linkTT {code, grup_id, cabut?}
 * Jalankan sekali dari editor setelah TT_ID diisi: pasangTT() (membuat tab yang belum ada).
 */
const HTT = {
  TT_GRUP: ['grup_id', 'nama', 'dt_kode', 'tahun', 'token_toko', 'token_aktif', 'dibuat_pada', 'catatan_data'],
  TT_OUTLET: ['grup_id', 'outlet_kode', 'nama_outlet', 'aktif'],
  TT_PLAN: ['grup_id', 'tahun', 'kode', 'komponen', 'induk', 'fy', 'q1', 'q2', 'q3', 'q4', 'mekanisme', 'catatan_internal', 'tampil_toko', 'cara_bayar'],
  TT_TARGET: ['grup_id', 'tahun', 'bu', 'fy_lalu', 'fy', 'q1', 'q2', 'q3', 'q4'],
  TT_FAKTUR: ['dt_kode', 'bulan', 'tgl', 'no_faktur', 'outlet_kode', 'billing_type', 'gross', 'promosi_barang', 'promosi_uang', 'discount', 'ppn', 'nilai_faktur', 'no_faktur_pajak', 'diunggah_pada'],
  TT_KLAIM: ['batch_id', 'grup_id', 'outlet_kode', 'program', 'periode_awal', 'periode_akhir', 'bulan_pakai', 'barcode', 'nama_barang', 'qty_promo', 'nilai_promo', 'total_promo', 'dicek', 'diunggah_pada'],
  TT_BAYAR: ['id', 'grup_id', 'kode', 'kuartal', 'brief', 'mekanisme', 'nominal', 'tgl_tanda_terima', 'status', 'tgl_potong', 'bukti_file_id', 'dibuat_pada', 'dibuat_oleh'],
};
const TT_STATUS = ['diajukan', 'sudah dipotong'];
const TT_MAX_BUKTI = 2 * 1024 * 1024, TT_MAX_FAKTUR = 5000, TT_MAX_KLAIM = 3000;
const TT_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

// ---------- Sheet ----------
function ttSs_() {
  // TT_ID_BAWAAN hanya ada di berkas Konfig.gs saat deploy, tidak di repo publik.
  const id = PropertiesService.getScriptProperties().getProperty('TT_ID') || (typeof TT_ID_BAWAAN === 'string' ? TT_ID_BAWAAN : '');
  if (!id) throw new Error('Script Property TT_ID belum diisi');
  return SpreadsheetApp.openById(id);
}
function ttTab_(name) {
  const ss = ttSs_();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); jadiTeks_(sh); sh.getRange(1, 1, 1, HTT[name].length).setValues([HTT[name]]); }
  return sh;
}
/** Baris tab sebagai objek string (header dari baris 1 Sheet, jadi kolom boleh digeser pemilik). */
function ttRows_(name) {
  const v = ttTab_(name).getDataRange().getValues();
  if (!v.length) return [];
  const h = v[0].map(x => String(x).trim());
  return v.slice(1).map(r => { const o = {}; HTT[name].forEach(k => { const j = h.indexOf(k), x = j < 0 ? '' : r[j];
    o[k] = x instanceof Date ? Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : String(x == null ? '' : x).trim(); }); return o; })
    .filter(o => o[HTT[name][0]]);
}
/** Tulis ulang seluruh isi tab (header kanonik + baris). Sel dibuat teks dulu supaya kode 18 digit tidak jadi angka. */
function ttTulisSemua_(name, rows) {
  const sh = ttTab_(name), h = HTT[name], v = [h].concat(rows.map(o => h.map(k => o[k] == null ? '' : String(o[k]))));
  sh.clearContents();
  const rg = sh.getRange(1, 1, v.length, h.length);
  rg.setNumberFormat('@'); rg.setValues(v);
}
function pasangTT() { Object.keys(HTT).forEach(ttTab_); Logger.log('Tab Trading Term siap: ' + Object.keys(HTT).join(', ')); }

// ---------- akses ----------
function ttMe_(code) {
  code = String(code || '').trim();
  if (!code) return { error: 'missing_code' };
  const me = findMe_(readReg_(), code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  if (me.peran !== 'pusat' && !me.spv) return { error: 'forbidden', message: 'Trading Term hanya untuk pemilik dan Supervisor.' };
  return { me: me };
}
const ttBoleh_ = (me, g) => !!g && (me.peran === 'pusat' || g.dt_kode === me.dt_kode);
function ttGrupBoleh_(me, grupId) {
  const g = ttRows_('TT_GRUP').find(x => x.grup_id === String(grupId || ''));
  if (!g) return { error: 'not_found', message: 'Grup tidak ditemukan.' };
  if (!ttBoleh_(me, g)) return { error: 'forbidden', message: 'Grup ini bukan milik DT Anda.' };
  return { g: g };
}
/** Data mentah satu grup untuk tahun grup itu. */
function ttDataGrup_(g, tab) {
  const outlets = tab.outlet.filter(o => o.grup_id === g.grup_id).map(o => o.outlet_kode), th = String(g.tahun), set = {};
  outlets.forEach(o => { set[o] = true; });
  return {
    plan: tab.plan.filter(p => p.grup_id === g.grup_id && p.tahun === th),
    target: tab.target.filter(p => p.grup_id === g.grup_id && p.tahun === th),
    faktur: tab.faktur.filter(f => set[f.outlet_kode] && f.bulan.slice(0, 4) === th),
    klaim: tab.klaim.filter(k => k.grup_id === g.grup_id && k.bulan_pakai.slice(0, 4) === th),
    bayar: tab.bayar.filter(b => b.grup_id === g.grup_id),
  };
}
const ttSemuaTab_ = () => ({ outlet: ttRows_('TT_OUTLET').filter(o => String(o.aktif).toUpperCase() !== 'N' && o.aktif !== 'FALSE'), plan: ttRows_('TT_PLAN'), target: ttRows_('TT_TARGET'),
  faktur: ttRows_('TT_FAKTUR'), klaim: ttRows_('TT_KLAIM'), bayar: ttRows_('TT_BAYAR') });

// ---------- GET ----------
function respondTT_(code) {
  const a = ttMe_(code); if (a.error) return a;
  const me = a.me, tab = ttSemuaTab_(), pusat = me.peran === 'pusat';
  const grup = ttRows_('TT_GRUP').filter(g => ttBoleh_(me, g));
  const data = {}, link = {};
  grup.forEach(g => { data[g.grup_id] = ttDataGrup_(g, tab); if (pusat) link[g.grup_id] = g.token_aktif === 'Y' ? g.token_toko : ''; });
  const out = { mode: 'tt', boleh_bayar: pusat, grup: grup.map(g => ({ grup_id: g.grup_id, nama: g.nama, dt_kode: g.dt_kode, tahun: +g.tahun, catatan_data: g.catatan_data || '',
    outlet: tab.outlet.filter(o => o.grup_id === g.grup_id).map(o => ({ kode: o.outlet_kode, nama: o.nama_outlet })) })), data: data };
  if (pusat) out.link = link;
  return Object.assign(out, { masuk: masukOf_(me) });
}
function respondTTBukti_(code, id) {
  const a = ttMe_(code); if (a.error) return a;
  const b = ttRows_('TT_BAYAR').find(x => x.id === String(id || ''));
  if (!b || !b.bukti_file_id) return { error: 'not_found', message: 'Bukti tidak ditemukan.' };
  const ok = ttGrupBoleh_(a.me, b.grup_id); if (ok.error) return ok;
  const f = DriveApp.getFileById(b.bukti_file_id).getBlob();
  return { mode: 'ttbukti', data: 'data:' + (f.getContentType ? f.getContentType() : 'image/jpeg') + ';base64,' + Utilities.base64Encode(f.getBytes()) };
}
function respondTTToko_(token) {
  token = String(token || '');
  const mati = { error: 'not_found', message: 'Link tidak berlaku.' };
  if (!/^[a-f0-9]{64}$/.test(token)) return mati;
  const g = ttRows_('TT_GRUP').find(x => x.token_toko === token && x.token_aktif === 'Y');
  if (!g) return mati;
  const d = ttDataGrup_(g, ttSemuaTab_());
  d.plan = d.plan.filter(p => p.tampil_toko === 'Y').map(p => { const o = Object.assign({}, p); delete o.catatan_internal; return o; });
  d.bayar = d.bayar.map(b => ({ id: b.id, kode: b.kode, kuartal: b.kuartal, brief: b.brief, mekanisme: b.mekanisme, nominal: b.nominal, status: b.status, tgl_potong: b.tgl_potong, tgl_tanda_terima: b.tgl_tanda_terima }));
  d.faktur = d.faktur.map(f => ({ bulan: f.bulan, tgl: f.tgl, no_faktur: f.no_faktur, no_faktur_pajak: f.no_faktur_pajak, outlet_kode: f.outlet_kode, billing_type: f.billing_type,
    gross: f.gross, promosi_uang: f.promosi_uang, discount: f.discount, promosi_barang: f.promosi_barang, ppn: f.ppn, nilai_faktur: f.nilai_faktur }));
  const outlet = ttRows_('TT_OUTLET').filter(o => o.grup_id === g.grup_id && String(o.aktif).toUpperCase() !== 'N' && o.aktif !== 'FALSE').map(o => ({ kode: o.outlet_kode, nama: o.nama_outlet }));
  return { mode: 'tttoko', grup: { nama: g.nama, tahun: +g.tahun, outlet: outlet }, data: d };
}

// ---------- POST ----------
const ttIso_ = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const ttNum_ = v => { const n = Number(v); return isFinite(n) ? n : NaN; };
const ttTeks_ = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
function ttKunci_(fn) { const lock = LockService.getScriptLock(); lock.waitLock(30000); try { return fn(); } finally { lock.releaseLock(); } }

function simpanFakturTT_(b) {
  const a = ttMe_(b.code); if (a.error) return a;
  const me = a.me, dt = String(b.dt || ''), bulan = String(b.bulan || '');
  if (!/^\d{4}-\d{2}$/.test(bulan)) return { error: 'bad_request', message: 'Bulan tidak valid.' };
  if (me.peran !== 'pusat' && dt !== me.dt_kode) return { error: 'forbidden', message: 'File UID ini bukan milik DT Anda.' };
  const fk = Array.isArray(b.faktur) ? b.faktur : null;
  if (!fk || fk.length > TT_MAX_FAKTUR) return { error: 'bad_request', message: 'Daftar faktur tidak valid.' };
  const grupDt = ttRows_('TT_GRUP').filter(g => g.dt_kode === dt).map(g => g.grup_id), set = {};
  ttRows_('TT_OUTLET').filter(o => grupDt.indexOf(o.grup_id) >= 0).forEach(o => { set[o.outlet_kode] = true; });
  if (!grupDt.length) return { error: 'bad_request', message: 'Belum ada grup Trading Term untuk DT ini.' };
  const pada = nowWit_(), baru = []; let dibuang = 0;
  for (const f of fk) {
    const o = { dt_kode: dt, bulan: bulan, tgl: String(f.tgl || ''), outlet_kode: ttTeks_(f.outlet_kode, 20), diunggah_pada: pada };
    if (!ttIso_(o.tgl) || o.tgl.slice(0, 7) !== bulan) return { error: 'bad_request', message: 'Ada faktur di luar bulan ' + bulan + '.' };
    if (!set[o.outlet_kode]) { dibuang++; continue; }
    ['no_faktur', 'billing_type', 'no_faktur_pajak'].forEach(k => { o[k] = ttTeks_(f[k], 60); });
    for (const k of ['gross', 'promosi_barang', 'promosi_uang', 'discount', 'ppn', 'nilai_faktur']) { const n = ttNum_(f[k] || 0); if (isNaN(n)) return { error: 'bad_request', message: 'Angka faktur tidak valid.' }; o[k] = n; }
    baru.push(o);
  }
  return ttKunci_(() => {
    const lama = ttRows_('TT_FAKTUR').filter(x => !(x.dt_kode === dt && x.bulan === bulan));
    ttTulisSemua_('TT_FAKTUR', lama.concat(baru));
    return { ok: true, disimpan: baru.length, dibuang: dibuang };
  });
}

function simpanKlaimTT_(b) {
  const a = ttMe_(b.code); if (a.error) return a;
  const ok = ttGrupBoleh_(a.me, b.grup_id); if (ok.error) return ok;
  const g = ok.g, outlet = String(b.outlet_kode || ''), program = ttTeks_(b.program, 40), aw = String(b.periode_awal || ''), ak = String(b.periode_akhir || '');
  if (!ttRows_('TT_OUTLET').some(o => o.grup_id === g.grup_id && o.outlet_kode === outlet)) return { error: 'bad_request', message: 'Outlet bukan milik grup ini.' };
  if (!program) return { error: 'bad_request', message: 'Isi nama program.' };
  if (!ttIso_(aw) || !ttIso_(ak) || ak < aw) return { error: 'bad_request', message: 'Periode tidak valid.' };
  const rows = Array.isArray(b.baris) ? b.baris : null;
  if (!rows || !rows.length || rows.length > TT_MAX_KLAIM) return { error: 'bad_request', message: 'Daftar klaim kosong atau terlalu panjang.' };
  const batch = [outlet, program, aw, ak].join('|'), pada = nowWit_(), baru = [];
  for (const r of rows) {
    const bc = ttTeks_(r.barcode, 20), t = ttNum_(r.total_promo), q = ttNum_(r.qty_promo || 0), n = ttNum_(r.nilai_promo || 0);
    if (!/^[A-Za-z0-9]+$/.test(bc) || isNaN(t) || isNaN(q) || isNaN(n)) return { error: 'bad_request', message: 'Baris klaim tidak valid (' + bc + ').' };
    baru.push({ batch_id: batch, grup_id: g.grup_id, outlet_kode: outlet, program: program, periode_awal: aw, periode_akhir: ak, bulan_pakai: aw.slice(0, 7),
      barcode: bc, nama_barang: ttTeks_(r.nama_barang, 80), qty_promo: q, nilai_promo: n, total_promo: t, dicek: r.dicek === 'Y' ? 'Y' : '', diunggah_pada: pada });
  }
  return ttKunci_(() => {
    const lama = ttRows_('TT_KLAIM').filter(x => x.batch_id !== batch);
    ttTulisSemua_('TT_KLAIM', lama.concat(baru));
    return { ok: true, disimpan: baru.length, batch_id: batch };
  });
}

function simpanBayarTT_(b) {
  const a = ttMe_(b.code); if (a.error) return a;
  if (a.me.peran !== 'pusat') return { error: 'forbidden', message: 'Pembayaran hanya diisi pemilik.' };
  const ok = ttGrupBoleh_(a.me, b.grup_id); if (ok.error) return ok;
  const g = ok.g, semua = ttRows_('TT_BAYAR'), lama = b.id ? semua.find(x => x.id === String(b.id) && x.grup_id === g.grup_id) : null;
  if (b.id && !lama) return { error: 'not_found', message: 'Pembayaran tidak ditemukan.' };
  if (b.hapus) {
    if (!lama) return { error: 'bad_request', message: 'Pilih pembayaran yang dihapus.' };
    return ttKunci_(() => { ttTulisSemua_('TT_BAYAR', ttRows_('TT_BAYAR').filter(x => x.id !== lama.id)); if (lama.bukti_file_id) { try { driveBuang_(lama.bukti_file_id); } catch (e) { /* sudah hilang */ } } return { ok: true, dihapus: lama.id }; });
  }
  const kode = String(b.kode || ''), kodePlan = ttRows_('TT_PLAN').filter(p => p.grup_id === g.grup_id).map(p => p.kode);
  if (kode !== 'ADD' && kodePlan.indexOf(kode) < 0) return { error: 'bad_request', message: 'Komponen tidak ada di plan grup ini.' };
  const kuartal = +b.kuartal, nominal = ttNum_(b.nominal), status = String(b.status || '');
  if (!(kuartal >= 1 && kuartal <= 4)) return { error: 'bad_request', message: 'Pilih kuartal 1-4.' };
  if (isNaN(nominal) || nominal <= 0) return { error: 'bad_request', message: 'Nominal harus lebih dari 0.' };
  if (TT_STATUS.indexOf(status) < 0) return { error: 'bad_request', message: 'Status tidak valid.' };
  const tt = String(b.tgl_tanda_terima || ''), tp = String(b.tgl_potong || '');
  if ((tt && !ttIso_(tt)) || (tp && !ttIso_(tp))) return { error: 'bad_request', message: 'Tanggal tidak valid.' };
  const brief = ttTeks_(b.brief, 200);
  if (!brief) return { error: 'bad_request', message: 'Isi keterangan pembayaran.' };
  let bukti = null;
  if (b.bukti) {
    const m = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.bukti));
    if (!m) return { error: 'bad_request', message: 'Bukti harus foto (JPG/PNG) atau PDF.' };
    const bytes = Utilities.base64Decode(m[2]);
    if (bytes.length > TT_MAX_BUKTI) return { error: 'too_large', message: 'Bukti lebih dari 2 MB.' };
    bukti = { bytes: bytes, mime: m[1] };
  }
  return ttKunci_(() => {
    const o = lama ? Object.assign({}, lama) : { id: Utilities.getUuid().replace(/-/g, '').slice(0, 12), grup_id: g.grup_id, dibuat_pada: nowWit_(), dibuat_oleh: 'pusat', bukti_file_id: '' };
    Object.assign(o, { kode: kode, kuartal: kuartal, brief: brief, mekanisme: ttTeks_(b.mekanisme, 300), nominal: nominal, tgl_tanda_terima: tt, status: status, tgl_potong: tp });
    if (bukti) {
      const id = ttBuktiFolder_().createFile(Utilities.newBlob(bukti.bytes, bukti.mime, 'TT ' + g.grup_id + ' ' + o.id + '.' + TT_MIME[bukti.mime])).getId();
      if (o.bukti_file_id) { try { driveBuang_(o.bukti_file_id); } catch (e) { /* sudah hilang */ } }
      o.bukti_file_id = id;
    }
    const sisa = ttRows_('TT_BAYAR').filter(x => x.id !== o.id);
    ttTulisSemua_('TT_BAYAR', sisa.concat([o]));
    return { ok: true, id: o.id, bukti_file_id: o.bukti_file_id };
  });
}
function ttBuktiFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('TT_BUKTI_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* dibuat ulang */ } }
  const f = driveFolder_().createFolder('Bukti Trading Term');
  props.setProperty('TT_BUKTI_FOLDER_ID', f.getId());
  return f;
}

function linkTT_(b) {
  const a = ttMe_(b.code); if (a.error) return a;
  if (a.me.peran !== 'pusat') return { error: 'forbidden', message: 'Link toko hanya dibuat pemilik.' };
  const ok = ttGrupBoleh_(a.me, b.grup_id); if (ok.error) return ok;
  return ttKunci_(() => {
    const gs = ttRows_('TT_GRUP'), g = gs.find(x => x.grup_id === ok.g.grup_id);
    if (b.cabut) { g.token_aktif = 'N'; } else { g.token_toko = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase(); g.token_aktif = 'Y'; }
    ttTulisSemua_('TT_GRUP', gs);
    return { ok: true, token: g.token_aktif === 'Y' ? g.token_toko : '' };
  });
}
