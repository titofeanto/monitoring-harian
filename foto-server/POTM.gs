/**
 * PO toko modern (TMJS di DT Timika dan pembeli sejenis): pembeli unggah PO Excel lewat link, tim cek stok dan konfirmasi,
 * pembeli memilih tanggal kirim. Dipakai satu proyek dengan Foto Toko (Code.gs) dan Trading Term (TT.gs).
 *
 * Data di Sheet PUSAT (tab dibuat otomatis): PO_TM_PEMBELI, PO_TM, PO_TM_BARIS. Server hanya menyimpan dan membaca;
 * alokasi stok dihitung halaman (assets/po-tm-calc.js). Tidak ada data nyata di repo publik.
 *
 * Akses:
 *   pusat  semua pembeli; satu-satunya yang membuat pembeli dan membuat/mencabut link.
 *   dt/spv pembeli dengan dt_kode = DT-nya: lihat PO, konfirmasi, tandai kirim, batalkan.
 *   sales  ditolak (findMe_ tidak mengenali).
 *   link   ?view=potoko&t=<token 64 hex>: tanpa kode akses; hanya PO pembeli itu; tanpa stok, harga, catatan tim.
 *
 * Endpoint:
 *   GET  ?view=potm&code=[&dt=]            GET ?view=potoko&t=
 *   POST potmKonfirmasi {code, dt, no_po, baris:[{no, qty_konfirm, ket}], catatan_tim}
 *   POST potmKirim {code, dt, no_po}        POST potmBatal {code, dt, no_po, alasan}
 *   POST potmPembeli {code, dt, pembeli_id, nama}       POST potmLink {code, dt, pembeli_id, cabut?}
 *   POST potokoUnggah {t, file_nama, catatan, baris:[{barcode, nama, qty, satuan}]}
 *   POST potokoPilih {t, no_po, tanggal}    POST potokoBatal {t, no_po}
 */
const HPO = {
  PO_TM_PEMBELI: ['pembeli_id', 'nama', 'dt_kode', 'token', 'token_aktif', 'dibuat_pada'],
  PO_TM: ['no_po', 'pembeli_id', 'dt_kode', 'dibuat_pada', 'file_nama', 'status', 'tanggal_opsi', 'tanggal_pilih', 'dikonfirmasi_pada', 'dikirim_pada', 'catatan_pembeli', 'catatan_tim', 'alasan_batal', 'sidik'],
  PO_TM_BARIS: ['no_po', 'no', 'barcode', 'nama', 'qty', 'satuan', 'qty_konfirm', 'ket'],
};
// diterima -> dikonfirmasi -> tanggal_dipilih -> dikirim; batal dari diterima, dikonfirmasi, tanggal_dipilih.
const PO_HARI_KIRIM = [1, 3, 5];   // Senin, Rabu, Jumat; pembeli memilih satu dari tiga tanggal terdekat
const PO_MAX_BARIS = 500, PO_MAX_QTY = 100000, PO_DOBEL_MENIT = 30;
const PO_HARI_NAMA = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

// ---------- Sheet ----------
function poTab_(name) {
  const ss = pusat_();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); jadiTeks_(sh); sh.getRange(1, 1, 1, HPO[name].length).setValues([HPO[name]]); }
  return sh;
}
/** Baris tab sebagai objek string dengan nomor baris Sheet (r). Header dari baris 1 Sheet. */
function poRows_(name) {
  const v = poTab_(name).getDataRange().getValues();
  if (!v.length) return [];
  const h = v[0].map(x => String(x).trim());
  return v.slice(1).map((r, i) => { const o = { r: i + 2 }; HPO[name].forEach(k => { const j = h.indexOf(k), x = j < 0 ? '' : r[j]; o[k] = String(x == null ? '' : x).trim(); }); return o; }).filter(o => o[HPO[name][0]]);
}
const poBaris_ = (name, o) => HPO[name].map(k => o[k] == null ? '' : String(o[k]));
function poTulisBaris_(name, o) { poTab_(name).getRange(o.r, 1, 1, HPO[name].length).setValues([poBaris_(name, o)]); }
function poTambah_(name, o) { poTab_(name).appendRow(poBaris_(name, o)); }
function pasangPoTm() { Object.keys(HPO).forEach(poTab_); Logger.log('Tab PO toko modern siap: ' + Object.keys(HPO).join(', ')); }
const poTeks_ = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
function poKunci_(fn) { const lock = LockService.getScriptLock(); lock.waitLock(30000); try { return fn(); } finally { lock.releaseLock(); } }

// ---------- fungsi murni ----------
/** 'YYYY-MM-DD' + n hari. */
function poTambahHari_(iso, n) {
  const p = iso.split('-'), t = Date.UTC(+p[0], +p[1] - 1, +p[2]) + n * 86400000, d = new Date(t);
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}
const poHariKe_ = iso => { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay(); };
/** Tiga tanggal terdekat yang jatuh pada Senin, Rabu, atau Jumat, mulai besok. */
function poTanggalOpsi_(hariIniIso) {
  const out = [];
  for (let i = 1; out.length < 3 && i < 15; i++) { const t = poTambahHari_(hariIniIso, i); if (PO_HARI_KIRIM.indexOf(poHariKe_(t)) >= 0) out.push(t); }
  return out;
}
/**
 * Bersihkan baris PO dari Excel pembeli. Baris kosong dilewati. Satuan hanya CTN (karton). Barcode 8 sampai 14 digit.
 * Barcode yang sama dijumlahkan (ket "digabung"). Hasil {baris, salah:[{no, alasan}], digabung}.
 */
function poBarisBersih_(baris) {
  const salah = [], per = {}, urut = []; let digabung = 0;
  (Array.isArray(baris) ? baris : []).forEach((b, i) => {
    const n = i + 1, bc = String(b && b.barcode != null ? b.barcode : '').replace(/\s+/g, '').replace(/\.0+$/, ''), nama = poTeks_(b && b.nama, 120), sat = String((b && b.satuan) || 'CTN').trim().toUpperCase();
    const kosong = !bc && !nama && (b == null || b.qty == null || String(b.qty).trim() === '');
    if (kosong) return;
    const q = Number(String(b && b.qty != null ? b.qty : '').replace(',', '.'));
    if (!/^\d{8,14}$/.test(bc)) { salah.push({ no: n, alasan: 'Barcode tidak sah (8 sampai 14 angka)' }); return; }
    if (!isFinite(q) || q <= 0 || q !== Math.floor(q) || q > PO_MAX_QTY) { salah.push({ no: n, alasan: 'Qty harus bilangan bulat positif' }); return; }
    if (['CTN', 'KARTON', 'CS', 'DUS'].indexOf(sat) < 0) { salah.push({ no: n, alasan: 'Satuan harus CTN (karton), bukan ' + sat }); return; }
    if (per[bc]) { per[bc].qty += q; per[bc].ket = 'digabung'; digabung++; return; }
    per[bc] = { barcode: bc, nama: nama || bc, qty: q, satuan: 'CTN', ket: '' }; urut.push(per[bc]);
  });
  return { baris: urut.map((o, i) => Object.assign({ no: i + 1 }, o)), salah: salah, digabung: digabung };
}
/** Sidik isi PO (barcode:qty terurut), untuk mencegah unggah dobel. */
function poSidik_(baris) {
  const s = baris.map(b => b.barcode + ':' + b.qty).sort().join(',');
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s)).replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
}
/** 'TMJS-20261212-143055' (waktu WIT); bila sudah ada diberi akhiran -2, -3. */
function poNomor_(pembeliId, wit, ada) {
  const dasar = pembeliId + '-' + wit.slice(0, 10).replace(/-/g, '') + '-' + wit.slice(11, 19).replace(/:/g, '');
  let n = dasar, i = 1; while (ada[n]) n = dasar + '-' + (++i);
  return n;
}
const poMenitSelisih_ = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 60000);

// ---------- akses ----------
function poMe_(code, dtWanted) {
  code = String(code || '').trim();
  if (!code) return { error: 'missing_code' };
  const reg = readReg_(), me = findMe_(reg, code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  const sc = scopeDt_(me, reg, String(dtWanted || '').trim());
  if (sc.error) return sc;
  return { me: me, sc: sc, pusat: me.peran === 'pusat' };
}
function poPembeliDt_(sc) { return poRows_('PO_TM_PEMBELI').filter(p => p.dt_kode === sc.dt_kode); }
const poLinkHidup_ = p => p.token_aktif === 'Y' && /^[a-f0-9]{64}$/.test(p.token);
function poPembeliToken_(token) {
  token = String(token || '');
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return poRows_('PO_TM_PEMBELI').find(p => poLinkHidup_(p) && p.token === token) || null;
}
const poMati_ = { error: 'link_mati', message: 'Link tidak berlaku. Minta link baru ke tim Unilever.' };
function poDataPo_(po, baris, publik) {
  const o = { no_po: po.no_po, pembeli_id: po.pembeli_id, dibuat_pada: po.dibuat_pada, file_nama: po.file_nama, status: po.status,
    tanggal_opsi: po.tanggal_opsi ? po.tanggal_opsi.split(',') : [], tanggal_pilih: po.tanggal_pilih, dikonfirmasi_pada: po.dikonfirmasi_pada, dikirim_pada: po.dikirim_pada,
    catatan_pembeli: po.catatan_pembeli, alasan_batal: po.alasan_batal,
    baris: baris.map(b => ({ no: +b.no, barcode: b.barcode, nama: b.nama, qty: +b.qty, satuan: b.satuan, qty_konfirm: b.qty_konfirm === '' ? null : +b.qty_konfirm, ket: b.ket })) };
  if (!publik) o.catatan_tim = po.catatan_tim;
  return o;
}
const poBarisPer_ = rows => { const m = {}; rows.forEach(b => { (m[b.no_po] = m[b.no_po] || []).push(b); }); Object.keys(m).forEach(k => m[k].sort((a, b) => +a.no - +b.no)); return m; };

// ---------- baca ----------
function respondPoToko_(token) {
  const p = poPembeliToken_(token);
  if (!p) return poMati_;
  const per = poBarisPer_(poRows_('PO_TM_BARIS'));
  const po = poRows_('PO_TM').filter(x => x.pembeli_id === p.pembeli_id).sort((a, b) => a.dibuat_pada < b.dibuat_pada ? 1 : -1).slice(0, 60);
  return { mode: 'potoko', pembeli: { nama: p.nama }, hari: PO_HARI_KIRIM.map(h => PO_HARI_NAMA[h]), po: po.map(x => poDataPo_(x, per[x.no_po] || [], true)) };
}
function respondPoTm_(code, dtWanted) {
  const a = poMe_(code, dtWanted); if (a.error) return a;
  const pembeli = poPembeliDt_(a.sc), ids = {}; pembeli.forEach(p => { ids[p.pembeli_id] = p; });
  const per = poBarisPer_(poRows_('PO_TM_BARIS'));
  const po = poRows_('PO_TM').filter(x => ids[x.pembeli_id]).sort((x, y) => x.dibuat_pada < y.dibuat_pada ? 1 : -1).slice(0, 200);
  const ss = pusat_(), baca = n => { const sh = ss.getSheetByName(n); return sh && sh.getLastRow() > 1 ? sh.getDataRange().getValues() : []; };
  const tabel = v => { if (!v.length) return []; const h = v[0].map(x => String(x).trim()); return v.slice(1).map(r => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; }); };
  const stok = tabel(baca('STOK_GUDANG')).filter(r => String(r.dt_kode).trim() === a.sc.dt_kode).map(r => [String(r.sku).trim(), +r.karton || 0, +r.lusin || 0, +r.pcs || 0, +r.isi || 0]);
  const tglStok = tabel(baca('STOK_GUDANG')).filter(r => String(r.dt_kode).trim() === a.sc.dt_kode).map(r => r.tanggal instanceof Date ? Utilities.formatDate(r.tanggal, TZ, 'yyyy-MM-dd') : String(r.tanggal).slice(0, 10)).sort().pop() || '';
  const produk = tabel(baca('HARGA_PL')).map(r => [String(r.barcode).trim(), String(r.sku).trim(), +r.isi || 0, String(r.nama || '').trim()]).filter(r => r[0] && r[1]);
  return { mode: 'potm', dt: { kode: a.sc.dt_kode, nama: a.sc.nama_dt }, dts: a.sc.dts || null, hariIni: nowWit_().slice(0, 10), hari: PO_HARI_KIRIM.map(h => PO_HARI_NAMA[h]),
    pembeli: pembeli.map(p => ({ pembeli_id: p.pembeli_id, nama: p.nama, link: poLinkHidup_(p), token: a.pusat && poLinkHidup_(p) ? p.token : '' })),
    po: po.map(x => poDataPo_(x, per[x.no_po] || [], false)), stok: stok, tglStok: tglStok, produk: produk, bolehLink: a.pusat };
}

// ---------- pembeli (link) ----------
function poTokoUnggah_(b) {
  const p = poPembeliToken_(b.t); if (!p) return poMati_;
  const bersih = poBarisBersih_(b.baris);
  if (bersih.salah.length) return { error: 'bad_request', message: 'Ada ' + bersih.salah.length + ' baris yang tidak sah. Perbaiki file lalu unggah ulang.', salah: bersih.salah.slice(0, 30) };
  if (!bersih.baris.length) return { error: 'bad_request', message: 'Tidak ada baris PO yang terbaca.' };
  if (bersih.baris.length > PO_MAX_BARIS) return { error: 'bad_request', message: 'Terlalu banyak baris (maks ' + PO_MAX_BARIS + ').' };
  return poKunci_(() => {
    const wit = nowWit_(), sidik = poSidik_(bersih.baris), semua = poRows_('PO_TM');
    const kembar = semua.find(x => x.pembeli_id === p.pembeli_id && x.sidik === sidik && x.status !== 'batal' && poMenitSelisih_(wit, x.dibuat_pada) < PO_DOBEL_MENIT);
    if (kembar) return { error: 'dobel', message: 'PO dengan isi yang sama baru saja diterima (' + kembar.no_po + '). Tidak dibuat ulang.', no_po: kembar.no_po };
    const ada = {}; semua.forEach(x => { ada[x.no_po] = true; });
    const no = poNomor_(p.pembeli_id, wit, ada);
    poTambah_('PO_TM', { no_po: no, pembeli_id: p.pembeli_id, dt_kode: p.dt_kode, dibuat_pada: wit, file_nama: poTeks_(b.file_nama, 80), status: 'diterima', catatan_pembeli: poTeks_(b.catatan, 200), sidik: sidik });
    bersih.baris.forEach(r => poTambah_('PO_TM_BARIS', { no_po: no, no: r.no, barcode: r.barcode, nama: r.nama, qty: r.qty, satuan: r.satuan, qty_konfirm: '', ket: r.ket }));
    return { ok: true, no_po: no, baris: bersih.baris.length, total_qty: bersih.baris.reduce((s, r) => s + r.qty, 0), digabung: bersih.digabung };
  });
}
function poTokoPilih_(b) {
  const p = poPembeliToken_(b.t); if (!p) return poMati_;
  return poKunci_(() => {
    const po = poRows_('PO_TM').find(x => x.no_po === String(b.no_po) && x.pembeli_id === p.pembeli_id);
    if (!po) return { error: 'not_found', message: 'PO tidak ada.' };
    if (po.status !== 'dikonfirmasi' && po.status !== 'tanggal_dipilih') return { error: 'status', message: 'Tanggal kirim bisa dipilih setelah PO dikonfirmasi tim.' };
    const t = String(b.tanggal || '');
    if (po.tanggal_opsi.split(',').indexOf(t) < 0) return { error: 'bad_request', message: 'Tanggal itu bukan salah satu pilihan.' };
    po.tanggal_pilih = t; po.status = 'tanggal_dipilih'; poTulisBaris_('PO_TM', po);
    return { ok: true, tanggal_pilih: t };
  });
}
function poTokoBatal_(b) {
  const p = poPembeliToken_(b.t); if (!p) return poMati_;
  return poKunci_(() => {
    const po = poRows_('PO_TM').find(x => x.no_po === String(b.no_po) && x.pembeli_id === p.pembeli_id);
    if (!po) return { error: 'not_found', message: 'PO tidak ada.' };
    if (po.status !== 'diterima') return { error: 'status', message: 'PO yang sudah dikonfirmasi tim hanya bisa dibatalkan lewat tim Unilever.' };
    po.status = 'batal'; po.alasan_batal = 'Dibatalkan pembeli'; poTulisBaris_('PO_TM', po);
    return { ok: true };
  });
}

// ---------- tim ----------
function poTmPo_(a, noPo) {
  const po = poRows_('PO_TM').find(x => x.no_po === String(noPo));
  if (!po) return { error: 'not_found', message: 'PO tidak ada.' };
  const ids = {}; poPembeliDt_(a.sc).forEach(p => { ids[p.pembeli_id] = true; });
  if (!ids[po.pembeli_id]) return { error: 'forbidden', message: 'PO ini bukan milik DT Anda.' };
  return { po: po };
}
function potmKonfirmasi_(b) {
  const a = poMe_(b.code, b.dt); if (a.error) return a;
  return poKunci_(() => {
    const c = poTmPo_(a, b.no_po); if (c.error) return c;
    const po = c.po;
    if (po.status !== 'diterima' && po.status !== 'dikonfirmasi') return { error: 'status', message: 'PO ini sudah ' + (po.status === 'tanggal_dipilih' ? 'dipilih tanggal kirimnya' : po.status) + ', konfirmasi tidak bisa diubah.' };
    const baris = poRows_('PO_TM_BARIS').filter(x => x.no_po === po.no_po), input = {};
    (Array.isArray(b.baris) ? b.baris : []).forEach(x => { input[String(x.no)] = x; });
    let total = 0;
    for (let i = 0; i < baris.length; i++) {
      const x = input[baris[i].no], q = x ? Number(x.qty_konfirm) : NaN;
      if (!x || !isFinite(q) || q < 0 || q !== Math.floor(q) || q > +baris[i].qty) return { error: 'bad_request', message: 'Qty konfirmasi baris ' + baris[i].no + ' harus bilangan bulat 0 sampai ' + baris[i].qty + '.' };
      total += q;
    }
    if (!total) return { error: 'bad_request', message: 'Semua qty konfirmasi nol. Pakai Batalkan PO kalau memang tidak bisa dipenuhi.' };
    baris.forEach(r => { const x = input[r.no]; r.qty_konfirm = String(Number(x.qty_konfirm)); r.ket = poTeks_(x.ket, 80) || (r.ket === 'digabung' ? 'digabung' : ''); poTulisBaris_('PO_TM_BARIS', r); });
    const wit = nowWit_();
    po.status = 'dikonfirmasi'; po.dikonfirmasi_pada = wit; po.tanggal_opsi = poTanggalOpsi_(wit.slice(0, 10)).join(','); po.tanggal_pilih = '';
    po.catatan_tim = poTeks_(b.catatan_tim, 200); poTulisBaris_('PO_TM', po);
    return { ok: true, status: po.status, tanggal_opsi: po.tanggal_opsi.split(','), total_konfirm: total };
  });
}
function potmKirim_(b) {
  const a = poMe_(b.code, b.dt); if (a.error) return a;
  return poKunci_(() => {
    const c = poTmPo_(a, b.no_po); if (c.error) return c;
    if (c.po.status !== 'tanggal_dipilih') return { error: 'status', message: 'Tandai dikirim setelah pembeli memilih tanggal kirim.' };
    c.po.status = 'dikirim'; c.po.dikirim_pada = nowWit_(); poTulisBaris_('PO_TM', c.po);
    return { ok: true };
  });
}
function potmBatal_(b) {
  const a = poMe_(b.code, b.dt); if (a.error) return a;
  const alasan = poTeks_(b.alasan, 160); if (!alasan) return { error: 'bad_request', message: 'Tulis alasan agar pembeli tahu.' };
  return poKunci_(() => {
    const c = poTmPo_(a, b.no_po); if (c.error) return c;
    if (c.po.status === 'dikirim' || c.po.status === 'batal') return { error: 'status', message: 'PO ini sudah ' + c.po.status + '.' };
    c.po.status = 'batal'; c.po.alasan_batal = alasan; poTulisBaris_('PO_TM', c.po);
    return { ok: true };
  });
}
function potmPembeli_(b) {
  const a = poMe_(b.code, b.dt); if (a.error) return a;
  if (!a.pusat) return { error: 'forbidden', message: 'Hanya pemilik yang membuat pembeli.' };
  const id = String(b.pembeli_id || '').trim().toUpperCase(), nama = poTeks_(b.nama, 80);
  if (!/^[A-Z0-9]{2,10}$/.test(id) || !nama) return { error: 'bad_request', message: 'Isi kode pembeli (2 sampai 10 huruf atau angka, mis. TMJS) dan nama.' };
  return poKunci_(() => {
    const ada = poRows_('PO_TM_PEMBELI').find(p => p.pembeli_id === id);
    if (ada) { if (ada.dt_kode !== a.sc.dt_kode) return { error: 'forbidden', message: 'Kode pembeli itu dipakai DT lain.' }; ada.nama = nama; poTulisBaris_('PO_TM_PEMBELI', ada); return { ok: true, baru: false }; }
    poTambah_('PO_TM_PEMBELI', { pembeli_id: id, nama: nama, dt_kode: a.sc.dt_kode, token: '', token_aktif: 'N', dibuat_pada: nowWit_() });
    return { ok: true, baru: true };
  });
}
function potmLink_(b) {
  const a = poMe_(b.code, b.dt); if (a.error) return a;
  if (!a.pusat) return { error: 'forbidden', message: 'Hanya pemilik yang membuat atau mencabut link.' };
  return poKunci_(() => {
    const p = poRows_('PO_TM_PEMBELI').find(x => x.pembeli_id === String(b.pembeli_id) && x.dt_kode === a.sc.dt_kode);
    if (!p) return { error: 'not_found', message: 'Pembeli belum dibuat.' };
    if (b.cabut) p.token_aktif = 'N'; else { p.token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase(); p.token_aktif = 'Y'; }
    poTulisBaris_('PO_TM_PEMBELI', p);
    return { ok: true, token: p.token_aktif === 'Y' ? p.token : '' };
  });
}
