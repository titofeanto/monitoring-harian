/**
 * Brief taktis (Distribusi SKU): pusat menambah, mengubah, menghapus brief dari halaman distribusi.html.
 * Rancangan: docs/superpowers/specs/2026-12-14-distribusi-sku-taktis-design.md. Dibaca dan dihitung server utama (?view=taktis).
 *
 * Tab Sheet PUSAT (dibuat otomatis):
 *   BRIEF_TAKTIS      id, nama, mulai, selesai (yyyy-MM-dd), target_pct, catatan, dibuat_oleh, dibuat_pada
 *   BRIEF_TAKTIS_SKU  brief_id, kode_input (SKUCode, parent SKU, barcode, parent barcode, atau LEVEL-9), nama
 * Endpoint: POST simpanTaktis {code, id?, nama, mulai, selesai, target_pct, catatan, kode[]}   POST hapusTaktis {code, id}
 * Hanya peran pusat. Kode disimpan sebagai teks supaya barcode panjang tidak terpotong.
 */
const H_TAKTIS = {
  BRIEF_TAKTIS: ['id', 'nama', 'mulai', 'selesai', 'target_pct', 'catatan', 'dibuat_oleh', 'dibuat_pada'],
  BRIEF_TAKTIS_SKU: ['brief_id', 'kode_input', 'nama'],
};
const TAKTIS_MAKS_KODE = 300;

function tabK_(name) {
  const ss = pusat_();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); jadiTeks_(sh); sh.getRange(1, 1, 1, H_TAKTIS[name].length).setValues([H_TAKTIS[name]]); }
  return sh;
}
function barisK_(name) {
  const h = H_TAKTIS[name], v = tabK_(name).getDataRange().getValues();
  return v.slice(1).map(r => { const o = {}; h.forEach((k, j) => { const x = r[j]; o[k] = x instanceof Date ? Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : String(x == null ? '' : x).trim(); }); return o; }).filter(o => o[h[0]]);
}
function tulisSemuaK_(name, rows) {
  const sh = tabK_(name), h = H_TAKTIS[name], v = [h].concat(rows.map(o => h.map(k => o[k] == null ? '' : String(o[k]))));
  sh.clearContents();
  const rg = sh.getRange(1, 1, v.length, h.length); rg.setNumberFormat('@'); rg.setValues(v);
}
const hariSahK_ = t => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t)); return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31; };

/** Pure. Memeriksa isian brief. Balikan { brief: {nama, mulai, selesai, target_pct, catatan}, kode: [..] } atau { error, message }. */
function taktisCek_(b) {
  const nama = String(b.nama == null ? '' : b.nama).replace(/\s+/g, ' ').trim();
  if (!nama || nama.length > 80) return { error: 'bad_request', message: 'Nama brief wajib diisi, maksimal 80 huruf.' };
  const mulai = String(b.mulai || ''), selesai = String(b.selesai || '');
  if (!hariSahK_(mulai) || !hariSahK_(selesai)) return { error: 'bad_request', message: 'Tanggal mulai dan berakhir harus tanggal yang sah.' };
  if (mulai > selesai) return { error: 'bad_request', message: 'Tanggal mulai tidak boleh setelah tanggal berakhir.' };
  const pct = Number(b.target_pct);
  if (!isFinite(pct) || pct < 1 || pct > 100) return { error: 'bad_request', message: 'Target distribusi harus 1 sampai 100 persen.' };
  if (!Array.isArray(b.kode)) return { error: 'bad_request', message: 'Daftar kode SKU tidak valid.' };
  const kode = [], seen = {};
  for (const raw of b.kode) {
    const k = String(raw == null ? '' : raw).trim();
    if (!k) continue;
    if (!/^[A-Za-z0-9._-]{3,40}$/.test(k)) return { error: 'bad_request', message: 'Kode SKU "' + k.slice(0, 20) + '" tidak valid. Pakai huruf, angka, titik, minus.' };
    if (!seen[k]) { seen[k] = true; kode.push(k); }
  }
  if (!kode.length) return { error: 'bad_request', message: 'Tambahkan minimal satu kode SKU.' };
  if (kode.length > TAKTIS_MAKS_KODE) return { error: 'bad_request', message: 'Maksimal ' + TAKTIS_MAKS_KODE + ' kode SKU per brief.' };
  return { brief: { nama: nama, mulai: mulai, selesai: selesai, target_pct: Math.round(pct * 10) / 10, catatan: String(b.catatan == null ? '' : b.catatan).replace(/\s+/g, ' ').trim().slice(0, 300) }, kode: kode };
}
function taktisPusat_(code) {
  code = String(code || '').trim();
  if (!code) return { error: 'missing_code' };
  const me = findMe_(readReg_(), code);
  if (!me) { noteBadCode_(); return { error: 'invalid_code' }; }
  if (me.peran !== 'pusat') return { error: 'forbidden', message: 'Brief taktis hanya diubah akun pusat.' };
  return { me: me };
}
function simpanTaktis_(b) {
  const a = taktisPusat_(b.code); if (a.error) return a;
  const c = taktisCek_(b); if (c.error) return c;
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const lama = barisK_('BRIEF_TAKTIS'), id = String(b.id || '').trim();
    if (id && !lama.some(x => x.id === id)) return { error: 'not_found', message: 'Brief tidak ditemukan.' };
    const bid = id || 'T' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    const baris = Object.assign({ id: bid, dibuat_oleh: a.me.nama_dt || 'pusat', dibuat_pada: Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm') }, c.brief);
    const sisa = lama.filter(x => x.id !== bid);
    if (id) { const o = lama.find(x => x.id === id); baris.dibuat_oleh = o.dibuat_oleh; baris.dibuat_pada = o.dibuat_pada; }
    tulisSemuaK_('BRIEF_TAKTIS', sisa.concat([baris]));
    tulisSemuaK_('BRIEF_TAKTIS_SKU', barisK_('BRIEF_TAKTIS_SKU').filter(x => x.brief_id !== bid).concat(c.kode.map(k => ({ brief_id: bid, kode_input: k, nama: '' }))));
    return { ok: true, id: bid, kode: c.kode.length };
  } finally { lock.releaseLock(); }
}
function hapusTaktis_(b) {
  const a = taktisPusat_(b.code); if (a.error) return a;
  const id = String(b.id || '').trim(); if (!id) return { error: 'bad_request', message: 'Brief tidak dipilih.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const lama = barisK_('BRIEF_TAKTIS');
    if (!lama.some(x => x.id === id)) return { error: 'not_found', message: 'Brief tidak ditemukan.' };
    tulisSemuaK_('BRIEF_TAKTIS', lama.filter(x => x.id !== id));
    tulisSemuaK_('BRIEF_TAKTIS_SKU', barisK_('BRIEF_TAKTIS_SKU').filter(x => x.brief_id !== id));
    return { ok: true };
  } finally { lock.releaseLock(); }
}
