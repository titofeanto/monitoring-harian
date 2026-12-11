/**
 * Checklist SSTD Perfect Store untuk toko supermarket (LMT SPM): Supervisor menilai tiap panel kategori (SOS dan ketentuan SSTD),
 * memberi tugas perombakan lewat mekanisme tugas 6P (token, foto before/after), dan pemilik melihat rekap per kategori.
 * Satu proyek dengan Foto Toko (Code.gs) dan 6P (P6.gs): memakai akun DAFTAR_DT, daftar toko SBA App, TUGAS_6P, dan folder Drive 6P.
 *
 * Tab Sheet PUSAT (dibuat otomatis):
 *   KONFIG_SSTD     panel, panel_label, sub, sub_label, target_sos, cek (JSON daftar ketentuan SSTD), contoh. Isi awal dari PANEL_SSTD_BAWAAN
 *                   (berkas KonfigSSTD.gs saat deploy, tidak di repo). Tanpa berkas itu, hanya nama panel dan target kosong.
 *   PENILAIAN_SSTD  satu baris per tanggal, toko, panel, dengan foto rak wajib. Hari lain = baris baru.
 *
 * Endpoint (dirutekan dari Code.gs): GET ?view=sstd&code=&dt=&tgl=   POST simpanSstd, buatTugasSstd (code)
 * Tugas memakai TUGAS_6P dengan kategori 'sstd_<panel>' dan p_gagal berisi '<sub>.sos' atau '<sub>.cek'.
 */
const SSTD_ATURAN_LOLOS = 6;   // minimal 6 dari 10 panel sesuai (SOS tercapai dan minimal 1 ketentuan SSTD) untuk lolos visibility SPM
const H_SSTD = {
  KONFIG_SSTD: ['panel', 'panel_label', 'sub', 'sub_label', 'target_sos', 'cek', 'contoh'],
  PENILAIAN_SSTD: ['tanggal', 'dt_kode', 'toko_id', 'panel', 'detail', 'sesuai', 'sos_ok', 'sstd_ok', 'kendala', 'catatan', 'file_id', 'dinilai_oleh', 'pada'],
};
/** Bentuk dasar di repo: hanya nama panel dan sub. Target SOS dan teks ketentuan datang dari KonfigSSTD.gs (deploy saja). */
const PANEL_SSTD_DASAR = [
  ['hair_care', 'Hair Care', 'hair_care', 'Hair Care'], ['body_face', 'Body Care + Face Care', 'body_care', 'Body Care'], ['body_face', 'Body Care + Face Care', 'face_care', 'Face Care'],
  ['dishwash', 'Dishwash', 'dishwash', 'Dishwash'], ['fabric_cleaning_cleaners', 'Fabric Cleaning + Cleaners', 'fabric_cleaning', 'Fabric Cleaning'],
  ['fabric_cleaning_cleaners', 'Fabric Cleaning + Cleaners', 'cleaners', 'Cleaners'], ['fabric_enhancers', 'Fabric Enhancers', 'fabric_enhancers', 'Fabric Enhancers'],
  ['soya_sauces', 'Soya Sauces', 'soya_sauces', 'Soya Sauces'], ['soup_juice_tea', 'Soup Stock + Juice + Tea', 'soup', 'Soup Stock'], ['soup_juice_tea', 'Soup Stock + Juice + Tea', 'juice', 'Juice'],
  ['soup_juice_tea', 'Soup Stock + Juice + Tea', 'tea', 'Tea'], ['toothpaste', 'Toothpaste', 'toothpaste', 'Toothpaste'], ['skin_cleansing', 'Skin Cleansing', 'skin_cleansing', 'Skin Cleansing'],
  ['deodorants', 'Deodorants', 'deodorants', 'Deodorants']].map(r => r.concat(['', '[]', '']));

// ---------- tab ----------
function tabS_(name) {
  const ss = pusat_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    jadiTeks_(sh);
    sh.getRange(1, 1, 1, H_SSTD[name].length).setValues([H_SSTD[name]]);
    if (name === 'KONFIG_SSTD') {
      const awal = typeof PANEL_SSTD_BAWAAN !== 'undefined' && Array.isArray(PANEL_SSTD_BAWAAN) && PANEL_SSTD_BAWAAN.length ? PANEL_SSTD_BAWAAN : PANEL_SSTD_DASAR;
      sh.getRange(2, 1, awal.length, 7).setValues(awal.map(r => r.map(x => typeof x === 'string' ? x : JSON.stringify(x))));
    }
  }
  return sh;
}
function rowsS_(name) {
  const h = H_SSTD[name], v = tabS_(name).getDataRange().getValues();
  return v.slice(1).map((r, i) => { const o = { r: i + 2 }; h.forEach((k, j) => { const x = r[j]; o[k] = x instanceof Date ? Utilities.formatDate(x, TZ, k === 'tanggal' ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm:ss") : String(x == null ? '' : x); }); return o; })
    .filter(o => o[h[0]]);
}
function tulisS_(name, o) {
  const sh = tabS_(name), row = H_SSTD[name].map(k => o[k] == null ? '' : o[k]);
  if (o.r) sh.getRange(o.r, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
}
const jsonS_ = (raw, dasar) => { try { const x = JSON.parse(raw || ''); return x == null ? dasar : x; } catch (e) { return dasar; } };

/** Panel dari KONFIG_SSTD: [{k, label, subs:[{k, label, target, cek:[teks], contoh}]}] menurut urutan baris. */
function panelSstd_() {
  const out = [];
  rowsS_('KONFIG_SSTD').forEach(o => {
    let p = out.find(x => x.k === o.panel);
    if (!p) { p = { k: o.panel, label: o.panel_label || o.panel, subs: [] }; out.push(p); }
    const cek = jsonS_(o.cek, []);
    p.subs.push({ k: o.sub, label: o.sub_label || o.sub, target: o.target_sos === '' || isNaN(+o.target_sos) ? null : +o.target_sos,
      cek: Array.isArray(cek) ? cek.map(String) : [], contoh: o.contoh || '' });
  });
  return out;
}

// ---------- hitungan murni (diuji) ----------
/** items = [{sub, facing_ul, facing_total, cek:[bool]}] -> {subs:[...], sesuai, sos_ok, sstd_ok} atau {error}. Satu item per sub panel. */
function hitungSstd_(panel, items) {
  if (!Array.isArray(items) || items.length !== panel.subs.length) return { error: 'Isi semua bagian panel ini.' };
  const subs = [];
  for (let i = 0; i < panel.subs.length; i++) {
    const s = panel.subs[i], it = items.find(x => x && x.sub === s.k);
    if (!it) return { error: 'Bagian ' + s.label + ' belum diisi.' };
    if (s.target == null) return { error: 'Target SOS ' + s.label + ' belum diisi di KONFIG_SSTD.' };
    const ul = +it.facing_ul, total = +it.facing_total, sos = sos6_(ul, total);
    if (!Number.isInteger(ul) || !Number.isInteger(total) || total > 9999 || sos == null) return { error: s.label + ': facing tidak sah. Total harus lebih dari 0 dan facing Unilever tidak lebih dari total.' };
    if (!Array.isArray(it.cek) || it.cek.length !== s.cek.length || !it.cek.every(isBool_)) return { error: s.label + ': isi Ya atau Tidak untuk semua ketentuan SSTD.' };
    const sosOk = sos >= s.target, cekOk = it.cek.some(x => x === true);
    subs.push({ sub: s.k, facing_ul: ul, facing_total: total, sos: sos, sos_ok: sosOk, cek: it.cek.slice(), cek_ok: cekOk, sesuai: sosOk && cekOk });
  }
  return { subs: subs, sesuai: subs.every(x => x.sesuai), sos_ok: subs.every(x => x.sos_ok), sstd_ok: subs.every(x => x.cek_ok) };
}
/** Penilaian terbaru per toko dan panel dalam satu bulan (tanggal 'yyyy-MM'). */
function terbaruSstd_(rows, dt, bulan) {
  const m = {};
  rows.filter(o => o.dt_kode === dt && o.tanggal.slice(0, 7) === bulan).forEach(o => {
    const k = o.toko_id + '|' + o.panel;
    if (!m[k] || o.tanggal > m[k].tanggal || (o.tanggal === m[k].tanggal && o.pada > m[k].pada)) m[k] = o;
  });
  return m;
}
/** Rekap per panel: berapa toko dinilai dan sesuai bulan ini, plus toko yang lolos (>= SSTD_ATURAN_LOLOS panel sesuai). */
function rekapSstd_(panels, tokoList, rows, dt, bulan) {
  const t = terbaruSstd_(rows, dt, bulan);
  const perPanel = panels.map(p => {
    const dinilai = tokoList.filter(x => t[x.id + '|' + p.k]);
    return { k: p.k, label: p.label, dinilai: dinilai.length, sesuai: dinilai.filter(x => t[x.id + '|' + p.k].sesuai === 'true').length, toko: tokoList.length };
  });
  const perToko = tokoList.map(x => {
    const s = panels.filter(p => t[x.id + '|' + p.k] && t[x.id + '|' + p.k].sesuai === 'true').length, d = panels.filter(p => t[x.id + '|' + p.k]).length;
    const st = {}; panels.forEach(p => { const o = t[x.id + '|' + p.k]; if (o) st[p.k] = { sesuai: o.sesuai === 'true', tanggal: o.tanggal }; });
    return { id: x.id, nama: x.nama, dinilai: d, sesuai: s, lolos: s >= SSTD_ATURAN_LOLOS, status: st };
  });
  return { bulan: bulan, panel: perPanel, toko: perToko, lolos: perToko.filter(x => x.lolos).length };
}

// ---------- GET ----------
function respondSstd_(me, sc, reg, tglWanted) {
  const now = nowWit_(), hariIni = now.slice(0, 10), tgl = /^\d{4}-\d{2}-\d{2}$/.test(tglWanted || '') ? tglWanted : hariIni;
  const panels = panelSstd_(), boleh = bolehNilai_(me), tokoList = toko6_(sc).map(t => ({ id: t.id, nama: t.nama, area: t.area }));
  const semua = rowsS_('PENILAIAN_SSTD');
  const penilaian = semua.filter(o => o.dt_kode === sc.dt_kode && o.tanggal === tgl).map(o => ({ toko_id: o.toko_id, panel: o.panel, detail: jsonS_(o.detail, []), sesuai: o.sesuai === 'true',
    sos_ok: o.sos_ok === 'true', sstd_ok: o.sstd_ok === 'true', kendala: o.kendala, catatan: o.catatan, file_id: o.file_id, pada: o.pada }));
  const now7 = hariMundur_(hariIni, 14).pop();
  const tugas = rows6_('TUGAS_6P').filter(t => t.dt_kode === sc.dt_kode && /^sstd_/.test(t.kategori) && (tgl6_(t.dibuat_pada) >= now7 || !t.after_file_id)).map(t => tugasOut_(t, now, boleh));
  const out = { mode: 'sstd', dt: { kode: sc.dt_kode, nama: sc.nama_dt }, dts: sc.dts || null, tgl: tgl, hari_ini: hariIni, boleh_nilai: boleh, aturan_lolos: SSTD_ATURAN_LOLOS,
    panel: panels, kendala: KENDALA_6P.map(k => ({ k: k[0], label: k[1] })), toko: tokoList, penilaian: penilaian, tugas: tugas,
    rekap: rekapSstd_(panels, tokoList, semua, sc.dt_kode, tgl.slice(0, 7)) };
  if (me.peran === 'pusat') out.rekap_dt = reg.filter(r => r.peran === 'dt' && r.dt_kode).filter((x, i, a) => a.findIndex(y => y.dt_kode === x.dt_kode) === i).map(r => {
    const tk = tokoUntukDt_(stores_(), { dt_kode: r.dt_kode, nama_dt: r.nama_dt }).filter(t => t.channel === CH_6P);
    return { dt_kode: r.dt_kode, nama: r.nama_dt, rekap: rekapSstd_(panels, tk, semua, r.dt_kode, tgl.slice(0, 7)) };
  });
  return out;
}

// ---------- POST ----------
function simpanSstd_(body) {
  const a = masuk6_(body.code, body.dt); if (a.error) return a;
  if (!bolehNilai_(a.me)) return { error: 'forbidden', message: 'Hanya Supervisor atau pusat yang menilai SSTD.' };
  const panel = panelSstd_().find(p => p.k === String(body.panel || ''));
  if (!panel) return { error: 'bad_request', message: 'Panel tidak dikenal.' };
  const tokoId = String(body.toko || '');
  if (!toko6_(a.sc).some(t => t.id === tokoId)) return { error: 'bad_toko', message: 'Toko ini bukan toko supermarket SBA App untuk DT Anda.' };
  const h = hitungSstd_(panel, body.items);
  if (h.error) return { error: 'bad_request', message: h.error };
  const kendala = String(body.kendala || '');
  if (kendala && !KENDALA_6P.some(k => k[0] === kendala)) return { error: 'bad_request', message: 'Kendala tidak dikenal.' };
  let foto = null;
  if (body.foto) { foto = bacaFoto_(body.foto); if (foto.error) return foto; }
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const pada = nowWit_(), tgl = pada.slice(0, 10);
    const old = rowsS_('PENILAIAN_SSTD').find(o => o.tanggal === tgl && o.dt_kode === a.sc.dt_kode && o.toko_id === tokoId && o.panel === panel.k);
    if (!foto && !(old && old.file_id)) return { error: 'bad_request', message: 'Foto rak wajib untuk setiap penilaian.' };
    let fileId = old ? old.file_id : '';
    if (foto) {
      fileId = drive6Simpan_(Utilities.base64Decode(foto.b64), a.sc.dt_kode + '_' + tokoId + '_sstd_' + panel.k + '_' + pada.replace(/\D/g, '') + '.jpg');
      if (old && old.file_id) { try { driveBuang_(old.file_id); } catch (e) { /* sudah hilang */ } }
    }
    tulisS_('PENILAIAN_SSTD', { r: old ? old.r : 0, tanggal: tgl, dt_kode: a.sc.dt_kode, toko_id: tokoId, panel: panel.k, detail: JSON.stringify(h.subs), sesuai: h.sesuai, sos_ok: h.sos_ok, sstd_ok: h.sstd_ok,
      kendala: kendala, catatan: String(body.catatan || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CATATAN), file_id: fileId, dinilai_oleh: oleh6_(a.me), pada: pada });
    return { ok: true, sesuai: h.sesuai, sos_ok: h.sos_ok, sstd_ok: h.sstd_ok, subs: h.subs, file_id: fileId };
  } finally { lock.releaseLock(); }
}

function buatTugasSstd_(body) {
  const a = masuk6_(body.code, body.dt); if (a.error) return a;
  if (!bolehNilai_(a.me)) return { error: 'forbidden', message: 'Hanya Supervisor atau pusat yang membuat tugas.' };
  const jenis = String(body.penerima_jenis || ''), nama = String(body.penerima_nama || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAMA);
  if (jenis !== 'salesman' && jenis !== 'sba') return { error: 'bad_request', message: 'Pilih penerima: salesman atau SBA.' };
  if (!nama) return { error: 'bad_request', message: 'Isi nama penerima.' };
  const arahan = String(body.arahan || '').replace(/\s+/g, ' ').trim().slice(0, MAX_CATATAN);
  const now = nowWit_(), tokoId = String(body.toko || ''), panel = String(body.panel || '');
  const p = rowsS_('PENILAIAN_SSTD').find(o => o.tanggal === now.slice(0, 10) && o.dt_kode === a.sc.dt_kode && o.toko_id === tokoId && o.panel === panel);
  if (!p) return { error: 'bad_request', message: 'Nilai panel ini dulu hari ini.' };
  if (p.sesuai === 'true') return { error: 'bad_request', message: 'Panel ini sudah sesuai, tidak perlu tugas.' };
  const gagal = [];
  jsonS_(p.detail, []).forEach(s => { if (!s.sos_ok) gagal.push(s.sub + '.sos'); if (!s.cek_ok) gagal.push(s.sub + '.cek'); });
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const batas = isoTambah_(now, BATAS_JAM);
    tulis6_('TUGAS_6P', { token: token, dt_kode: a.sc.dt_kode, toko_id: tokoId, kategori: 'sstd_' + panel, p_gagal: gagal.join(','), penerima_jenis: jenis, penerima_nama: nama, arahan: arahan,
      dibuat_pada: now, batas: batas, dibuat_oleh: oleh6_(a.me) });
    return { ok: true, token: token, batas: batas };
  } finally { lock.releaseLock(); }
}

// ---------- tugas SSTD (dipakai respondTugas_ dan respondTugasImg_ di P6.gs) ----------
/** Isi halaman tugas untuk panel SSTD: tiap bagian yang gagal dengan angka SOS dan ketentuan yang belum dipenuhi. */
function respondTugasSstd_(t) {
  const panel = panelSstd_().find(p => 'sstd_' + p.k === t.kategori), toko = tokoUntukDt_(stores_(), { dt_kode: t.dt_kode, nama_dt: '' }).find(x => x.id === t.toko_id);
  const p = nilaiTugasSstd_(t), det = p ? jsonS_(p.detail, []) : [], o = tugasOut_(t, nowWit_(), false), kd = p && KENDALA_6P.find(k => k[0] === p.kendala);
  const items = [];
  (panel ? panel.subs : []).forEach(s => {
    const d = det.find(x => x.sub === s.k); if (!d) return;
    if (!d.sos_ok) items.push({ judul: s.label + ': SOS', detail: 'Sekarang ' + d.facing_ul + ' dari ' + d.facing_total + ' facing (SOS ' + String(d.sos).replace('.', ',') + ' %), target ' + String(s.target).replace('.', ',') + ' %. Tambah facing Unilever, menggantikan facing lain.' });
    if (!d.cek_ok) items.push({ judul: s.label + ': ketentuan SSTD', detail: 'Penuhi minimal satu: ' + s.cek.join(' atau ') + '.' + (s.contoh ? ' Contoh: ' + s.contoh : '') });
  });
  return { mode: 'tugas', toko: toko ? toko.nama : t.toko_id, kategori: 'SSTD · ' + (panel ? panel.label : t.kategori), p_gagal: items.map(x => x.judul), p_gagal_k: o.p_gagal, penerima_jenis: o.penerima_jenis,
    penerima_nama: o.penerima_nama, batas: o.batas, status: o.status, before: !!o.before, after: !!o.after, arahan: t.arahan || '', sstd: { items: items },
    nilai: p ? { skor: null, sos: null, target: null, facing_ul: 0, facing_total: 0, kendala: kd ? kd[1] : '', catatan: p.catatan || '', catatan_p: {}, foto: !!p.file_id, dinilai_pada: p.pada } : null };
}
function nilaiTugasSstd_(t) {
  const panel = String(t.kategori).replace(/^sstd_/, '');
  return rowsS_('PENILAIAN_SSTD').find(o => o.dt_kode === t.dt_kode && o.toko_id === t.toko_id && o.panel === panel && o.tanggal === tgl6_(t.dibuat_pada)) || null;
}
/** Foto SSTD milik DT akun itu (untuk view=p6img). */
const fotoSstdMilik_ = (dt, file) => rowsS_('PENILAIAN_SSTD').some(o => o.dt_kode === dt && o.file_id === file);
/** Buang foto SSTD yang lebih tua dari 90 hari; dipanggil dari bersihkan6p. */
function bersihkanSstd_() {
  const batas = isoTambah_(nowWit_(), -SIMPAN_HARI * 24);
  rowsS_('PENILAIAN_SSTD').forEach(o => { if (o.file_id && o.pada < batas) { try { driveBuang_(o.file_id); } catch (e) { /* sudah hilang */ } o.file_id = ''; tulisS_('PENILAIAN_SSTD', o); } });
}
/** Jalankan dari editor setelah push (dan setelah mengubah KonfigSSTD.gs): membuat tab SSTD. Untuk memuat ulang isi bawaan, kosongkan KONFIG_SSTD (hapus tab) lalu jalankan lagi. */
function pasangSstd() {
  Object.keys(H_SSTD).forEach(n => { tabS_(n).getRange(1, 1, 1, H_SSTD[n].length).setValues([H_SSTD[n]]); });
  const p = panelSstd_();
  Logger.log('Panel SSTD: ' + p.length + ', bagian: ' + p.reduce((n, x) => n + x.subs.length, 0) + ', tanpa target: ' + p.reduce((n, x) => n + x.subs.filter(s => s.target == null).length, 0));
}
