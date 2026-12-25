/* DIHASILKAN dari assets/app.js (Bagian 1) oleh google-apps-script/gen-model.mjs. Jangan ubah tangan: ubah app.js lalu jalankan ulang generator. */
const MODEL_ENGINE_ = (function () {
  const window = { MHUtil: { esc: s => String(s) } };
  const Intl = { NumberFormat: function () { return { format: n => String(n) }; } };
const idn = new Intl.NumberFormat('id-ID');
const idn1 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const esc = window.MHUtil.esc;
const rp = v => { if (v == null || isNaN(v)) return '–'; const a = Math.abs(v), s = v < 0 ? '-' : ''; return a >= 1e9 ? s + 'Rp ' + idn.format(+(a / 1e9).toFixed(2)) + ' M' : a >= 1e6 ? s + 'Rp ' + idn1.format(a / 1e6) + ' Jt' : s + 'Rp ' + idn.format(Math.round(a)); };
const rpFull = v => (v == null || isNaN(v)) ? '–' : (v < 0 ? '-' : '') + 'Rp ' + idn.format(Math.abs(Math.round(v)));
const pct = v => isFinite(v) ? idn1.format(v * 100) + ' %' : '–';
const num = v => { if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(String(v ?? '').replace(/,/g, '').trim()); return isFinite(n) ? n : 0; };
const str = v => String(v ?? '').trim();
const kodeOf = v => { const n = parseInt(str(v), 10); return isFinite(n) ? String(n) : ''; };
const normName = s => str(s).toUpperCase().replace(/\s+/g, ' ');
const hdrKey = s => str(s).replace(/\s+/g, ' ').toLowerCase();
const perKey = v => str(v).slice(0, 7); // '2026-09' atau '2026-09-01' (tanggal dari Sheet) -> '2026-09'

const BU = ['bw', 'pc', 'hc', 'fo'];
const BU_LONG = { bw: 'Beauty & Wellbeing', pc: 'Personal Care', hc: 'Home Care', fo: 'Foods' };
const BU_MAP = { 'BEAUTY & WELLBE': 'bw', 'BEAUTY & WELLBEING': 'bw', 'PERSONAL CARE': 'pc', 'HOME CARE': 'hc', 'FOODS': 'fo', BW: 'bw', PC: 'pc', HC: 'hc', FO: 'fo' };
const toBu = s => BU_MAP[str(s).toUpperCase()] || null;
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const bulanOf = p => { const m = /^(\d{4})-(\d{2})$/.exec(p); return m ? MONTHS[+m[2] - 1] + ' ' + m[1] : ''; };
/** '2026-09' + delta bulan (boleh negatif) -> '2026-07'. Dipakai untuk rekap kuartal (3 bulan berjalan). */
const shiftPeriode = (p, delta) => {
  const m = /^(\d{4})-(\d{2})$/.exec(p); if (!m) return '';
  let idx = (+m[1]) * 12 + (+m[2] - 1) + delta;
  const y = Math.floor(idx / 12), mo = idx - y * 12;
  return y + '-' + String(mo + 1).padStart(2, '0');
};
const DAY_ID = { Monday: 'Senin', Tuesday: 'Selasa', Wednesday: 'Rabu', Thursday: 'Kamis', Friday: 'Jumat', Saturday: 'Sabtu', Sunday: 'Minggu' };

const TL = { juara: 'JUARA', achieve: 'ACHIEVE', bawah: 'BATAS BAWAH', none: 'BELUM' };
const TIER_FACTOR = { juara: 1, achieve: .85, bawah: .5, none: 0 };
const PT_LBL = { Everbilled: 'Everbilled', Redlines: 'Redlines', Width: 'Width (Pasti Untung)', NPD: 'NPD Regular', 'Big Bets': 'NPD Thematic' };
const CAT_TO_CODE = { 'SKU Fokus': 'F', 'NPD Regular': 'N', 'NPD Thematic': 'B' };
const CODE_TO_CAT = { F: 'SKU Fokus', N: 'NPD Regular', B: 'NPD Thematic' };
// Tuas simulator untuk tiap tipe komponen KPI. bp ikut tuas eco: toko baru transaksi menambah keduanya.
const LEVER = { ss_total: 'ss', asrt: 'asrt', eco: 'eco', bp: 'eco' };

/** Tabel 2D (baris 1 = header) -> { rows, col(...nama) }. Kolom dicari lewat nama header. */
function table(aoa) {
  const hdr = ((aoa || [])[0] || []).map(str);
  return {
    hdr,
    rows: (aoa || []).slice(1),
    col: (...names) => { for (const n of names) { const i = hdr.indexOf(n); if (i >= 0) return i; } return -1; },
  };
}
const at = (r, i) => i < 0 ? '' : r[i];

/** Tanggal invoice -> 'YYYY-MM-DD': '16/09/2026' (dd/MM/yyyy, format DMS), '2026-09-16', atau Date. Tidak dikenal = ''. */
function isoOf(v) {
  if (v instanceof Date) return isNaN(v) ? '' : v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
  const s = str(v); let m;
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return m[1] + '-' + m[2] + '-' + m[3];
  return '';
}

/** Hari dari tanggal invoice: '16/09/2026', '2026-09-16', atau Date. */
function dayOf(v) {
  const s = str(v); if (!s) return null;
  if (s.includes('/')) { const d = parseInt(s.split('/')[0], 10); return isNaN(d) ? null : d; }
  const m = /^\d{4}-\d{2}-(\d{2})/.exec(s); if (m) return +m[1];
  const dt = new Date(s); return isNaN(dt) ? null : dt.getDate();
}

function tierOf(ach, tiers) {
  if (!isFinite(ach)) return 'none';
  // Batas 0 atau kosong = tier itu tidak ada (misalnya brief hanya punya Achieve dan Batas bawah), bukan "semua orang lolos".
  if (tiers.juara > 0 && ach >= tiers.juara) return 'juara';
  if (tiers.achieve > 0 && ach >= tiers.achieve) return 'achieve';
  if (tiers.bawah > 0 && ach >= tiers.bawah) return 'bawah';
  return 'none';
}

/** Report NGDMS ditempel apa adanya: cari baris header di 20 baris pertama. */
function parseNgdms(aoa) {
  const need = ['salesman', 'e2e target', 'e2s target', 'e2e achieved', 'e2s achieved'];
  let hi = -1, ix = {};
  for (let i = 0; i < Math.min((aoa || []).length, 20); i++) {
    const m = {}; (aoa[i] || []).forEach((c, j) => { const k = hdrKey(c); if (k && !(k in m)) m[k] = j; });
    if (need.every(k => k in m)) { hi = i; ix = m; break; }
  }
  if (hi < 0) return null;
  const get = (r, k) => ix[k] == null ? '' : r[ix[k]];
  let dist = '', distName = ''; const byCode = {};
  for (let i = hi + 1; i < aoa.length; i++) {
    const r = aoa[i] || [];
    const d = str(get(r, 'distributor')); if (d) dist = d;
    const dn = str(get(r, 'distributor name')); if (dn) distName = dn;
    const kode = kodeOf(get(r, 'salesman')); if (!kode) continue;
    const o = byCode[kode] = byCode[kode] || { kode, nama: '', outlets: 0, e2eT: 0, e2sT: 0, e2eA: 0, e2sA: 0 };
    if (!o.nama) o.nama = str(get(r, 'salesman name'));
    o.outlets += num(get(r, 'no of active outlets')); o.e2eT += num(get(r, 'e2e target')); o.e2sT += num(get(r, 'e2s target'));
    o.e2eA += num(get(r, 'e2e achieved')); o.e2sA += num(get(r, 'e2s achieved'));
  }
  let year = '', month = '';
  for (let i = 0; i < hi; i++) (aoa[i] || []).forEach(c => { const t = str(c); if (!year && /^\d{4}$/.test(t)) year = t; else if (year && !month && /^\d{1,2}$/.test(t)) month = t.padStart(2, '0'); });
  return { dist, distName, period: year && month ? year + '-' + month : '', rows: Object.values(byCode) };
}

/**
 * payload = respons Apps Script: { config, tabs: { TARGET, DMS_EXTRACT, NORMS_SKU, SKU_FOKUS,
 * NGDMS_ASRT, DSR, OUTLET_MASTER, KPI, MASTER_PRODUK } }, tiap tab array 2D.
 */
function buildModel(payload, now) {
  const cfg = payload.config || {}, T = payload.tabs || {}, warn = [], note = [];
  const dtKode = str(cfg.dt_kode);

  /* DSR */
  const tD = table(T.DSR), dK = tD.col('kode_dsr'), dN = tD.col('nama_dsr'), dC = tD.col('channel');
  const dsrAll = tD.rows.map(r => ({ kode: kodeOf(at(r, dK)), nama: str(at(r, dN)), ch: str(at(r, dC)) || 'GT' })).filter(d => d.kode);
  const active = dsrAll.filter(d => d.ch !== '-').sort((a, b) => +a.kode - +b.kode);
  const dsrByKode = k => active.find(d => d.kode === String(k));
  const byName = n => active.find(d => normName(d.nama) === normName(n));
  if (!active.length) warn.push('Tab DSR kosong atau semua nonaktif.');

  /* TARGET: satu baris per DSR per periode. tgtAllByPeriode menyimpan SEMUA periode yang ada di
     tab (dipakai untuk rekap kuartal); tgt/tgtSs tetap hanya periode aktif, seperti sebelumnya. */
  const tT = table(T.TARGET), tp = tT.col('periode');
  let periode = perKey(cfg.periode);
  if (!periode) periode = tT.rows.map(r => perKey(at(r, tp))).sort().pop() || '';
  const tgtAllByPeriode = {};
  tT.rows.forEach(r => {
    const per = perKey(at(r, tp)); const k = kodeOf(at(r, tT.col('kode_dsr'))); if (!per || !k) return;
    (tgtAllByPeriode[per] = tgtAllByPeriode[per] || {})[k] = {
      bw: num(at(r, tT.col('target_ss_bw'))), pc: num(at(r, tT.col('target_ss_pc'))), hc: num(at(r, tT.col('target_ss_hc'))), fo: num(at(r, tT.col('target_ss_fo'))), asrt: num(at(r, tT.col('target_assortment'))),
    };
  });
  const tgt = tgtAllByPeriode[periode] || {};
  if (!Object.keys(tgt).length) warn.push(`Tab TARGET tidak punya baris untuk periode ${periode || '(kosong)'}.`);
  const tgtSs = k => tgt[k] || { bw: 0, pc: 0, hc: 0, fo: 0, asrt: 0 };
  const buCoverage = k => BU.filter(b => tgtSs(k)[b] > 0);

  /* HASIL_PERHITUNGAN: riwayat hasil hitung bulan-bulan sebelumnya yang sudah disimpan lewat
     tombol "Simpan hasil ke Sheet". Dipakai sebagai sumber aktual untuk bulan yang sudah tutup
     di rekap kuartal SS (bulan berjalan tetap dihitung live dari DMS_EXTRACT di bawah). */
  const tH = table(T.HASIL_PERHITUNGAN);
  const hCol = n => tH.col(n);
  const histByPeriode = {}, riwayat = {};
  tH.rows.forEach(r => {
    const per = str(at(r, hCol('periode'))), k = kodeOf(at(r, hCol('kode_dsr'))); if (!per || !k) return;
    const baca = n => str(at(r,hCol(n))) === '' ? null : num(at(r,hCol(n)));
    (riwayat[k] ||= {})[per] = { inc:baca('insentif_total'), target:baca('ss_target'), eco:baca('ach_eco'), asrt:baca('ach_asrt') };
    (histByPeriode[per] = histByPeriode[per] || {})[k] = {
      bw: num(at(r, hCol('ss_bw_aktual'))), pc: num(at(r, hCol('ss_pc_aktual'))), hc: num(at(r, hCol('ss_hc_aktual'))), fo: num(at(r, hCol('ss_fo_aktual'))),
      total: num(at(r, hCol('ss_aktual'))), disimpanPada: str(at(r, hCol('disimpan_pada'))),
    };
  });

  /* SS_BULANAN: rekap SS per salesman per BU bulan lalu, ditulis tool upload saat extract pindah bulan atau extract lama diarsipkan.
     Dari data mentah dan kode salesman, jadi lebih pasti daripada HASIL_PERHITUNGAN (hanya ada kalau tombol simpan diketuk). */
  const tSb = table(T.SS_BULANAN), sbC = n => tSb.col(n);
  tSb.rows.forEach(r => {
    const per = perKey(at(r, sbC('periode'))), k = kodeOf(at(r, sbC('kode_dsr'))); if (!per || !k) return;
    const x = { bw: num(at(r, sbC('ss_bw'))), pc: num(at(r, sbC('ss_pc'))), hc: num(at(r, sbC('ss_hc'))), fo: num(at(r, sbC('ss_fo'))) };
    (histByPeriode[per] = histByPeriode[per] || {})[k] = Object.assign(x, { total: x.bw + x.pc + x.hc + x.fo, disimpanPada: str(at(r, sbC('disimpan_pada'))) });
  });

  /* MASTER_PRODUK */
  const tP = table(T.MASTER_PRODUK), pS = tP.col('SKUCode'), pB = tP.col('LEVEL-9'), pU = tP.col('BU'), pN = tP.col('nama_basepack'), pPD = tP.col('parent_desc'), pBc = tP.col('barcode'), pPb = tP.col('parent_barcode'), pPs = tP.col('parent_sku'), pCat = tP.col('category');
  const bpParCount = {}, bpSkuList = {};   // bp -> {parent_sku: jumlah baris} dan bp -> [SKUCode]: untuk bpKunciPeta (kategori 6P Kunjungan Toko)
  const sku2base = {}, base2bu = {}, base2cat = {}, base2name = {}, base2skus = {}, sku2par = {}, base2parCount = {}, base2pname = {}, bc2sku = {}, pbc2bp = {}, base2bc = {};
  tP.rows.forEach(r => {
    const sku = str(at(r, pS)), bp = str(at(r, pB)); if (!bp) return;
    if (sku) { sku2base[sku] = bp; (base2skus[bp] = base2skus[bp] || []).push(sku); }
    const bu = toBu(at(r, pU)); if (bu) base2bu[bp] = bu;
    const cat = pCat >= 0 ? str(at(r, pCat)) : ''; if (cat) base2cat[bp] = cat;   // category Product Hierarchy (Oral Care, Skin Cleansing, ...); ada setelah Product Hierarchy diupload ulang
    const nm = str(at(r, pN)); if (nm) base2name[bp] = nm;
    if (sku) { const l = bpSkuList[bp] = bpSkuList[bp] || []; if (l.indexOf(sku) < 0) l.push(sku); }
    const ps = str(at(r, pPs)); if (ps) { const m = bpParCount[bp] = bpParCount[bp] || {}; m[ps] = (m[ps] || 0) + 1; }
    const pd = str(at(r, pPD)); if (pd) { if (sku) sku2par[sku] = pd; const m = base2parCount[bp] = base2parCount[bp] || {}; m[pd] = (m[pd] || 0) + 1; }
    // Barcode produk dan barcode parent -> SKU atau LEVEL-9: Perfect Store (COTC, Market Maker) memantau dengan barcode, insentif Jasper dengan LEVEL-9
    const bcode = str(at(r, pBc)), pb = str(at(r, pPb)); if (bcode && sku && !bc2sku[bcode]) bc2sku[bcode] = sku;
    if (bcode) (base2bc[bp] = base2bc[bp] || []).push({ sku, bc: bcode });   // ditampilkan di Kunjungan Toko supaya SKU tidak tertukar if (pb) { const l = pbc2bp[pb] = pbc2bp[pb] || []; if (l.indexOf(bp) < 0) l.push(bp); }
  });
  /* Nama SKU di Kunjungan Toko = Parent SKU Description dari Product Hierarchy (kolom parent_desc di MASTER_PRODUK). Satu LEVEL-9 bisa punya beberapa parent: yang paling banyak SKU-nya dipakai. */
  Object.keys(base2parCount).forEach(bp => { const m = base2parCount[bp]; base2pname[bp] = Object.keys(m).reduce((a, k) => (m[k] > m[a] ? k : a)); });
  if (!tP.rows.length) warn.push('Tab MASTER_PRODUK kosong: norms SKU dan SKU Fokus tidak bisa dihitung.');

  /* OUTLET_MASTER -> pjp[kodeToko] = daftar pemilik (bisa >1 salesman, dual coverage per BU) */
  const tO = table(T.OUTLET_MASTER), oE = tO.col('Emp Code'), oC = tO.col('Outlet Code'), oN = tO.col('Outlet Name'), oS = tO.col('Salesman'), oP = tO.col('PJP Day'), oT = tO.col('Outlet Type Desc'), oU = tO.col('Outlet sub-Type Description', 'Outlet Sub-Type Description', 'Outlet Sub Type Desc');
  const pjp = {}, mapStat = { baris: 0, emp: 0, nama: 0, lain: 0, konflik: 0, contohKonflik: [], tanpaEmpCol: oE < 0 };
  tO.rows.forEach(r => {
    const full = str(at(r, oC)); if (!full) return;
    const suffix = dtKode && full.startsWith(dtKode) && full.length > dtKode.length ? full.slice(dtKode.length) : full;
    /* Master DMS mentah punya kolom Emp Code = kode salesman: itu kunci yang dipakai, nama hanya cadangan. Baris salesman yang
       kodenya tidak ada di tab DSR (salesman GT) dibiarkan apa adanya dan tidak masuk hitungan siapa pun. */
    const emp = oE >= 0 ? dsrByKode(kodeOf(at(r, oE))) : null, byNm = byName(str(at(r, oS)));
    mapStat.baris++;
    if (emp) { mapStat.emp++; if (byNm && byNm.kode !== emp.kode) { mapStat.konflik++; if (mapStat.contohKonflik.length < 3) mapStat.contohKonflik.push(`${str(at(r, oN)) || full} (Emp Code ${emp.kode} ${emp.nama}, nama ${byNm.nama})`); } }
    else if (byNm) mapStat.nama++; else mapStat.lain++;
    const rec = { kode: suffix, nama: str(at(r, oN)), sm: emp ? emp.nama : str(at(r, oS)), pjp: DAY_ID[str(at(r, oP))] || str(at(r, oP)) || 'Uncovered', ch: str(at(r, oT)), sub: str(at(r, oU)) };
    pjp[suffix] = pjp[suffix] || [];
    if (!pjp[suffix].some(x => x.sm === rec.sm)) pjp[suffix].push(rec);
  });

  /* Salinan toko dari Outlet Master saja (sebelum toko dari extract ditambahkan): acuan halaman Kunjungan. */
  const pjpMaster = {}; Object.keys(pjp).forEach(k => { pjpMaster[k] = pjp[k].map(x => Object.assign({}, x)); });

  /* DMS_EXTRACT */
  const tE = table(T.DMS_EXTRACT);
  const cK = tE.col('Salesman', 'DSR Code (Hygiene)'), cBu = tE.col('Sub_division', 'Category'), cG = tE.col('GSV'), cO = tE.col('Outlet', 'Kode Outlet Bersih'), cON = tE.col('Outlet Name', 'OutletName'), cCh = tE.col('SubChannel', 'Sub Channel'), cSku = tE.col('SKUCode', 'SKU Code'), cQty = tE.col('TotalQuantity(PCS)', 'TotalQuantity (PCS)'), cDate = tE.col('INVDate', 'InvDate', 'Tanggal');
  if (tE.rows.length && (cK < 0 || cG < 0)) warn.push('Tab DMS_EXTRACT: kolom Salesman/GSV tidak ditemukan. Header: ' + tE.hdr.slice(0, 12).join(', '));
  const ssAct = {}, ssMid = {}, ssByDay = {}, outlets = {}, ownerByBu = {}, qtyBy = {}, qtyHari = {}, weekMap = {}, unknown = new Set();
  let numericOutlet = 0, lastDay = null;
  const txAll = [];      // baris faktur per salesman untuk halaman Kunjungan
  const hariBaris = [];   // baris faktur per tanggal, dipakai laporan sore (hanya tanggal data terakhir yang diambil)
  const zero = () => ({ bw: 0, pc: 0, hc: 0, fo: 0 });
  if (cK >= 0 && cG >= 0) tE.rows.forEach(r => {
    const kode = kodeOf(r[cK]); if (!kode) return;
    const d = dsrByKode(kode); if (!d) { unknown.add(kode); return; }
    const b = toBu(at(r, cBu)), g = typeof r[cG] === 'number' ? r[cG] : parseFloat(str(r[cG]).replace(/,/g, '.')) || 0;
    const rawO = at(r, cO); if (typeof rawO === 'number' && rawO > 1e14) numericOutlet++;
    const ok = str(rawO);
    ssAct[kode] = ssAct[kode] || zero(); if (b) ssAct[kode][b] += g;
    const day = cDate >= 0 ? dayOf(r[cDate]) : null;
    if (day !== null && day <= 15) { ssMid[kode] = ssMid[kode] || zero(); if (b) ssMid[kode][b] += g; }
    /* Omset per hari, untuk lihat omset tanggal terakhir vs total s.d. sebelumnya. */
    if (day !== null) { ssByDay[kode] = ssByDay[kode] || {}; ssByDay[kode][day] = (ssByDay[kode][day] || 0) + g; if (lastDay === null || day > lastDay) lastDay = day; }
    if (ok) {
      const key = ok + '||' + kode;
      const o = outlets[key] = outlets[key] || { kode: ok, nama: str(at(r, cON)), sm: d.nama, dk: kode, omset: 0, bu: {}, ch: str(at(r, cCh)) };
      o.omset += g;
      if (day !== null) hariBaris.push({ day, kode, o: ok, nama: str(at(r, cON)), g, bp: cSku >= 0 ? sku2base[str(r[cSku])] : '', q: cQty >= 0 ? num(r[cQty]) : 0 });
      if (b) { o.bu[b] = (o.bu[b] || 0) + g; (ownerByBu[ok] = ownerByBu[ok] || {})[b] = kode; }
      if (day !== null) (weekMap[ok] = weekMap[ok] || new Set()).add(Math.min(5, Math.ceil(day / 7)));
      const iso = cDate >= 0 ? isoOf(r[cDate]) : '';
      if (iso) txAll.push({ dk: kode, o: ok, iso, sku: cSku >= 0 ? str(r[cSku]) : '', bp: cSku >= 0 ? sku2base[str(r[cSku])] || '' : '', g, q: cQty >= 0 ? num(r[cQty]) : 0 });
    }
    if (cSku >= 0 && cQty >= 0 && ok) {
      const bp = sku2base[str(r[cSku])];
      if (bp) {
        const q = num(r[cQty]); qtyBy[ok] = qtyBy[ok] || {}; qtyBy[ok][bp] = (qtyBy[ok][bp] || 0) + q;
        // qty per tanggal faktur: MOQ NPD Jasper harus tercapai dalam satu kali belanja, extract tidak memuat nomor faktur jadi satu tanggal dianggap satu belanja.
        const hr = (cDate >= 0 && isoOf(r[cDate])) || '-', qh = qtyHari[ok] = qtyHari[ok] || {}, qb = qh[bp] = qh[bp] || {}; qb[hr] = (qb[hr] || 0) + q;
      }
    }
  });
  if (!tE.rows.length) warn.push('Tab DMS_EXTRACT kosong: pencapaian SS, ECO, dan SKU belum bisa dihitung.');
  if (unknown.size) note.push('Kode salesman di DMS_EXTRACT yang tidak ada di tab DSR (dilewati): ' + [...unknown].join(', ') + '.');
  if (numericOutlet) warn.push(`${idn.format(numericOutlet)} kode outlet di DMS_EXTRACT tersimpan sebagai angka, digit belakangnya bisa hilang. Import ulang dengan "Convert text to numbers" tidak dicentang.`);

  /* Toko dari extract yang belum ada di Outlet Master ikut dihitung sebagai toko DSR itu. */
  Object.values(outlets).forEach(o => {
    pjp[o.kode] = pjp[o.kode] || [];
    if (!pjp[o.kode].some(x => x.sm === o.sm)) pjp[o.kode].push({ kode: o.kode, nama: o.nama, sm: o.sm, ch: o.ch, sub: '', pjp: 'Uncovered' });
  });

  /* Frekuensi belanja: weekly (>=3 minggu berbeda), biweekly (2), monthly (1) */
  const freqOf = ok => { const n = weekMap[ok] ? weekMap[ok].size : 0; return n >= 3 ? 'weekly' : n === 2 ? 'biweekly' : n === 1 ? 'monthly' : 'none'; };
  const eco = {};
  Object.entries(pjp).forEach(([suffix, owners]) => owners.forEach(p => {
    const d = byName(p.sm);
    eco[suffix + '||' + (d ? d.kode : p.sm)] = { kode: suffix, nama: p.nama, sm: p.sm, pjp: p.pjp, ch: p.ch, omset: 0, gapBu: '', freq: freqOf(suffix) };
  }));
  Object.values(outlets).forEach(o => {
    const e = eco[o.kode + '||' + o.dk]; if (!e) return;
    e.omset += o.omset; if (!e.nama) e.nama = o.nama;
    const miss = BU.filter(b => !(o.bu[b] > 0)), have = BU.filter(b => o.bu[b] > 0);
    e.gapBu = miss.length && have.length ? miss.map(b => b.toUpperCase()).join('·') : '';
  });
  const ecoList = Object.values(eco);

  /* Pemilik toko per BU: (1) bukti transaksi di extract, (2) cakupan BU target DSR, (3) satu-satunya pemilik */
  function ownerFor(suffix, bu) {
    if (bu && ownerByBu[suffix] && ownerByBu[suffix][bu]) return ownerByBu[suffix][bu];
    const owners = (pjp[suffix] || []).map(o => byName(o.sm)).filter(Boolean);
    if (bu) { const m = owners.find(d => buCoverage(d.kode).includes(bu)); if (m) return m.kode; }
    return owners.length === 1 ? owners[0].kode : null;
  }

  /* NGDMS_ASRT: cocokkan ke DSR lewat nama dulu, kode salesman sebagai cadangan */
  const ng = parseNgdms(T.NGDMS_ASRT), asrt = {};
  if (!ng) warn.push('Tab NGDMS_ASRT kosong atau header E2E/E2S tidak ditemukan.');
  else {
    if (ng.dist && dtKode && ng.dist !== dtKode) warn.push(`Report NGDMS milik distributor ${ng.dist}, bukan ${dtKode}.`);
    if (ng.period && periode && ng.period !== periode) warn.push(`Periode report NGDMS ${ng.period} berbeda dari periode aktif ${periode}.`);
    const miss = [];
    ng.rows.forEach(r => {
      const d = byName(r.nama) || dsrByKode(r.kode); if (!d) { miss.push(`${r.nama} (${r.kode})`); return; }
      const o = asrt[d.kode] = asrt[d.kode] || { e2eT: 0, e2sT: 0, e2eA: 0, e2sA: 0 };
      o.e2eT += r.e2eT; o.e2sT += r.e2sT; o.e2eA += r.e2eA; o.e2sA += r.e2sA;
    });
    if (miss.length) note.push('Salesman di report NGDMS yang tidak cocok dengan DSR aktif: ' + miss.join(', ') + '.');
  }

  /* NORMS_SKU + SKU_FOKUS: achievement selalu dari qty extract DMS */
  const bucket = () => ({ pastiLaku: { tot: 0, ach: 0 }, pastiUntung: { tot: 0, ach: 0 }, npdReg: { tot: 0, ach: 0, rp: 0 }, bigBets: { tot: 0, ach: 0, rp: 0 }, fokus: { tot: 0, ach: 0 } });
  const iq = {}; active.forEach(d => { iq[d.kode] = bucket(); });
  const detail = [];
  const pushDetail = (suffix, kode, sku, cat, soq, qty, ach, rp, sekali) => {
    const owners = pjp[suffix] || [], d = dsrByKode(kode), rec = owners.find(x => x.sm === d.nama) || owners[0];
    detail.push({ outlet: suffix, toko: rec ? rec.nama : suffix, pjp: rec ? rec.pjp : '', dk: kode, sku, skuName: base2name[sku] || sku, cat, soq, qty, ach, rp: rp || 0, sekali: !!sekali });
  };
  /* SKU_NPD: daftar NPD insentif Jasper bulan ini (file DT SKU Distribution). Kalau ada baris untuk periode aktif, NPD Regular dan Thematic
     dihitung dari daftar ini: toko bertipe sesuai yang pernah membeli >= MOQ dalam satu kali belanja (satu tanggal faktur) dihitung tercapai, insentif = rupiah per SKU x toko tercapai.
     Tanpa baris periode aktif, hitungan lama dari PACKTYPE NORMS_SKU tetap dipakai. */
  const tNp = table(T.SKU_NPD), npB = tNp.col('bulan'), npJ = tNp.col('jenis'), npS = tNp.col('subtype'), npP = tNp.col('LEVEL-9', 'basepack'), npM = tNp.col('moq'), npI = tNp.col('insentif');
  const npdBySub = {}; let npdBaris = 0, npdSalah = 0;
  tNp.rows.forEach(r => {
    if (perKey(at(r, npB)) !== periode) return;
    const sub = str(at(r, npS)).toUpperCase(), bp = str(at(r, npP)), moq = num(at(r, npM)), rp = num(at(r, npI));
    if (!sub || !bp || !(moq > 0) || !(rp >= 0)) { npdSalah++; return; }
    (npdBySub[sub] = npdBySub[sub] || []).push({ jenis: str(at(r, npJ)).toUpperCase(), bp, moq, rp }); npdBaris++;
  });
  const npdAktif = npdBaris > 0;
  if (npdSalah) warn.push(`${idn.format(npdSalah)} baris SKU_NPD dilewati: tipe toko, basepack, MOQ, atau insentif kosong atau bukan angka.`);
  if (!npdAktif && tNp.rows.length) warn.push(`Tab SKU_NPD tidak punya baris untuk periode ${periode || '(kosong)'}, NPD dihitung dari NORMS_SKU.`);

  const tN = table(T.NORMS_SKU), nPt = tN.col('PACKTYPE'), nOut = tN.col('OutletCode'), nSku = tN.col('LEVEL-9'), nSub = tN.col('SUB DIVISION2'), nSoq = tN.col('Target SOQ (in pcs)', 'Target SOQ', 'SOQ');
  let normsUnmapped = 0;
  /* SOQ per toko per basepack dari NORMS_SKU (angka terbesar bila ada beberapa baris): dipakai SKU Fokus, yang dapat insentif bila qty bulan ini >= SOQ. */
  const soqBy = {};
  if (tN.rows.length && (nPt < 0 || nOut < 0 || nSoq < 0)) warn.push('Tab NORMS_SKU: kolom PACKTYPE/OutletCode/Target SOQ tidak ditemukan.');
  else tN.rows.forEach(r => {
    const suffix = str(r[nOut]).replace(/^B/i, ''); if (!suffix) return;
    const pt = str(r[nPt]), sku = str(at(r, nSku)), soq = num(r[nSoq]);
    const kode = ownerFor(suffix, toBu(at(r, nSub)) || base2bu[sku]);
    if (!kode || !iq[kode]) { normsUnmapped++; return; }
    if (soq > 0 && sku) { const m = soqBy[suffix] = soqBy[suffix] || {}; if (!(m[sku] >= soq)) m[sku] = soq; }
    const qty = (qtyBy[suffix] && qtyBy[suffix][sku]) || 0, ach = soq > 0 && qty >= soq, b = iq[kode];
    if (pt === 'Everbilled' || pt === 'Redlines') { b.pastiLaku.tot++; if (ach) b.pastiLaku.ach++; }
    else if (pt === 'Width') { b.pastiUntung.tot++; if (ach) b.pastiUntung.ach++; }
    else if (pt === 'NPD') { b.pastiUntung.tot++; if (ach) b.pastiUntung.ach++; if (!npdAktif) { b.npdReg.tot++; if (ach) b.npdReg.ach++; } }
    else if (pt === 'Big Bets') { if (!npdAktif) { b.bigBets.tot++; if (ach) b.bigBets.ach++; } }
    if (npdAktif && (pt === 'Big Bets' || pt === 'NPD')) return;   // baris ini digantikan daftar SKU_NPD di bawah
    pushDetail(suffix, kode, sku, PT_LBL[pt] || pt, soq, qty, ach);
  });
  if (normsUnmapped) warn.push(`${idn.format(normsUnmapped)} baris NORMS_SKU tidak ketemu salesman-nya (toko tidak ada di OUTLET_MASTER atau extract), dilewati.`);
  if (npdAktif) {
    let tokoCocok = 0;
    Object.entries(pjp).forEach(([suffix, owners]) => {
      // Tipe toko dicocokkan dengan sub-type, lalu type, di Outlet Master. Satu SKU dihitung sekali per toko.
      const items = {};
      owners.forEach(p => [p.sub, p.ch].forEach(t => { (npdBySub[str(t).toUpperCase()] || []).forEach(it => { items[it.bp + '|' + it.jenis] = items[it.bp + '|' + it.jenis] || it; }); }));
      const list = Object.values(items); if (!list.length) return;
      let dipakai = false;
      list.forEach(it => {
        const kode = ownerFor(suffix, base2bu[it.bp]); if (!kode || !iq[kode]) return;
        const qty = Math.max(0, ...Object.values((qtyHari[suffix] && qtyHari[suffix][it.bp]) || {})), ach = qty >= it.moq, th = it.jenis === 'BIG BETS', b = th ? iq[kode].bigBets : iq[kode].npdReg;
        if (!th && it.jenis !== 'NPD') return;
        b.tot++; if (ach) { b.ach++; b.rp += it.rp; }
        pushDetail(suffix, kode, it.bp, th ? PT_LBL['Big Bets'] : PT_LBL.NPD, it.moq, qty, ach, it.rp, true); dipakai = true;
      });
      if (dipakai) tokoCocok++;
    });
    if (!tokoCocok) warn.push('Daftar SKU_NPD ada, tapi tidak ada toko PJP dengan tipe toko yang cocok (' + Object.keys(npdBySub).join(', ') + '). Cek kolom type atau sub-type di OUTLET_MASTER.');
  }

  const tF = table(T.SKU_FOKUS), fC = tF.col('channel'), fB = tF.col('LEVEL-9'), fokusBy = {};
  tF.rows.forEach(r => { const ch = str(at(r, fC)), bp = str(at(r, fB)); if (ch && bp) (fokusBy[ch] = fokusBy[ch] || []).push(bp); });
  Object.entries(pjp).forEach(([suffix, owners]) => {
    const lists = new Set(); owners.forEach(p => { if (fokusBy[p.ch]) lists.add(p.ch); if (fokusBy[p.sub]) lists.add(p.sub); });
    lists.forEach(ch => fokusBy[ch].forEach(bp => {
      // Penyebut = seluruh daftar SKU Fokus toko, sama dengan Kunjungan Toko. SKU yang belum pernah terbeli ikut sebagai belum tercapai, tanpa baris peluang (sama dengan v13).
      const qty = qtyBy[suffix] && qtyBy[suffix][bp];
      const kode = ownerFor(suffix, base2bu[bp]); if (!kode || !iq[kode]) return;
      if (qty === undefined) { iq[kode].fokus.tot++; return; }
      // Insentif SKU Fokus per SOQ (brief Jasper: per Assortment SoQ). Tanpa SOQ di NORMS_SKU untuk toko dan SKU itu, dipakai aturan lama: qty > 0.
      const soq = (soqBy[suffix] && soqBy[suffix][bp]) || 0, ach = soq > 0 ? qty >= soq : qty > 0;
      iq[kode].fokus.tot++; if (ach) iq[kode].fokus.ach++;
      pushDetail(suffix, kode, bp, 'SKU Fokus', soq > 0 ? soq : 1, qty, ach);
      if (!soq) detail[detail.length - 1].tanpaSoq = true;
    }));
  });

  /* Laporan sore: toko belanja dan SKU Fokus terdistribusi pada tanggal data terakhir, per salesman yang menulis faktur.
     Nilai dan qty bersih (retur mengurangi); hanya yang > 0 yang dihitung. Daftar fokus mengikuti channel toko, sama dengan hitungan bulanan. */
  const hariFor = k => {
    const toko = {}, qty = {};
    hariBaris.forEach(x => {
      if (x.kode !== k || x.day !== lastDay) return;
      const t = toko[x.o] = toko[x.o] || { kode: x.o, nama: x.nama, omset: 0 }; t.omset += x.g;
      const fokus = x.bp && (pjp[x.o] || []).some(p => (fokusBy[p.ch] || []).includes(x.bp) || (fokusBy[p.sub] || []).includes(x.bp));
      if (fokus) { const key = x.o + '||' + x.bp; const f = qty[key] = qty[key] || { kode: x.o, toko: t.nama, sku: base2name[x.bp] || x.bp, q: 0 }; f.q += x.q; }
    });
    return {
      toko: Object.values(toko).filter(t => t.omset > 0).sort((a, b) => b.omset - a.omset),
      fokus: Object.values(qty).filter(f => f.q > 0).map(f => ({ kode: f.kode, toko: f.toko, sku: f.sku })).sort((a, b) => a.toko.localeCompare(b.toko) || a.sku.localeCompare(b.sku)),
    };
  };

  /* KPI */
  const tK = table(T.KPI), kc = n => tK.col(n);
  const comps = tK.rows.filter(r => str(at(r, kc('id')))).map(r => ({
    id: str(at(r, kc('id'))), nama: str(at(r, kc('nama'))) || str(at(r, kc('id'))), tipe: str(at(r, kc('tipe'))), bu: toBu(at(r, kc('bu'))) || str(at(r, kc('bu'))).toLowerCase() || 'bw',
    bobot: num(at(r, kc('bobot'))),
    tiers: { juara: num(at(r, kc('tier_juara'))), achieve: num(at(r, kc('tier_achieve'))), bawah: num(at(r, kc('tier_bawah'))) },
    jasper: { juara: num(at(r, kc('jasper_juara'))), achieve: num(at(r, kc('jasper_achieve'))), bawah: num(at(r, kc('jasper_bawah'))) },
    dsr: str(at(r, kc('khusus_dsr'))).split(/[,;\s]+/).map(kodeOf).filter(Boolean),
  }));
  if (!comps.length) warn.push('Tab KPI kosong: skor dan jasper tidak bisa dihitung.');
  const rules = {
    comps,
    addInc: { midPct: num(cfg.add_mid_pct), reward: num(cfg.add_reward) },
    sku: { fokusRate: num(cfg.rate_sku_fokus), npdRate: num(cfg.rate_npd_regular), bbRate: num(cfg.rate_npd_thematic), bbEcoMin: num(cfg.npd_thematic_eco_min), daftar: npdAktif },
    band: { green: num(cfg.band_green) || 90, amber: num(cfg.band_amber) || 70 },
  };
  /* HK otomatis: hari kerja = semua hari kecuali Minggu dan tanggal di tab HARI_LIBUR.
     HK berjalan dihitung s.d. H-1 dari hari ini (jam perangkat), bukan dari tanggal data.
     Bulan periode sudah lewat = penuh; belum mulai = 0.
     Kalau periode/tanggal extract tidak valid, jatuh ke cfg.hk_total / cfg.hk_run. */
  const tL = table(T.HARI_LIBUR), lC = tL.col('tanggal'), libur = new Set();
  tL.rows.forEach(r => {
    const v = str(at(r, lC)); let m;
    if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v))) libur.add(m[1] + '-' + m[2] + '-' + m[3]);
    else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v))) libur.add(m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'));
  });
  const hkCount = (per, upto) => {
    const [y, mo] = per.split('-').map(Number); let n = 0;
    for (let d = 1; d <= upto; d++) {
      if (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() === 0) continue;
      if (libur.has(per + '-' + String(d).padStart(2, '0'))) continue;
      n++;
    }
    return n;
  };
  let hkTotal = num(cfg.hk_total) || 25, hkRun = num(cfg.hk_run) || 0;
  if (/^\d{4}-\d{2}$/.test(periode)) {
    const [py, pm] = periode.split('-').map(Number), dim = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    hkTotal = hkCount(periode, dim);
    // Tanggal eksplisit dari pemanggil adalah kalender uji. Jam perangkat dikonversi ke WIT.
    const t = now instanceof Date && !isNaN(now) ? now : null;
    const wit = new Date(Date.now() + 9 * 3600e3);
    const ty = t ? t.getFullYear() : wit.getUTCFullYear(), tm = (t ? t.getMonth() : wit.getUTCMonth()) + 1;
    const kemarin = (t ? t.getDate() : wit.getUTCDate()) - 1;
    const upto = (ty > py || (ty === py && tm > pm)) ? dim : (ty === py && tm === pm) ? Math.min(kemarin, dim) : 0;
    hkRun = hkCount(periode, upto);
    if (!libur.size) note.push('Tab HARI_LIBUR kosong: hari kerja dihitung hanya dengan mengecualikan hari Minggu.');
  }

  /* Rekap kuartal SS: 3 bulan berjalan (periode - 2, periode - 1, periode), tertua ke terbaru.
     Target selalu bisa dihitung (tab TARGET multi-periode). Aktual bulan berjalan = live dari
     DMS_EXTRACT (ssAct); 2 bulan sebelumnya = dari HASIL_PERHITUNGAN kalau sudah pernah disimpan,
     kalau belum tampil sebagai "belum disimpan" alih-alih 0 (supaya tidak salah dikira Rp 0). */
  const sumBu = o => BU.reduce((s, b) => s + (+(o && o[b]) || 0), 0);
  const qPeriods = [shiftPeriode(periode, -2), shiftPeriode(periode, -1), periode];
  function kuartalFor(k) {
    const bulanList = qPeriods.map(per => {
      const tgtBu = (tgtAllByPeriode[per] || {})[k] || null;
      const target = tgtBu ? sumBu(tgtBu) : null;
      let aktual, sumber;
      if (per === periode) { aktual = sumBu(ssAct[k] || zero()); sumber = 'live'; }
      else { const h = (histByPeriode[per] || {})[k]; aktual = h ? h.total : null; sumber = h ? 'tersimpan' : 'belum_disimpan'; }
      return { periode: per, bulan: bulanOf(per), target, aktual, sumber };
    });
    const totalTarget = bulanList.reduce((s, b) => s + (b.target || 0), 0);
    const lengkap = bulanList.every(b => b.aktual != null);
    const totalAktual = lengkap ? bulanList.reduce((s, b) => s + b.aktual, 0) : null;
    return { bulan: bulanList, totalTarget, totalAktual, lengkap };
  }

  /* KUNJUNGAN TOKO (lihat assets/kunjungan-calc.js). Daftar SKU KPI dari tab SKU_KPI; jenis FOKUS tanpa baris di SKU_KPI
     memakai tab SKU_FOKUS. Trend per outlet dari tab TREND_OUTLET (diisi tool upload). Pasangan salesman berbagi toko dari
     CONFIG dsr_berbagi_toko, hanya untuk halaman ini: ECO dan insentif tetap memakai Outlet Master apa adanya. */
  const KC = typeof window !== 'undefined' ? window.MHKunjCalc : null;
  const kpiRows = [];
  const tKp = table(T.SKU_KPI), kpJ = tKp.col('jenis'), kpC = tKp.col('channel'), kpB = tKp.col('LEVEL-9', 'basepack'), kpN = tKp.col('nama', 'nama_basepack'), kpS = tKp.col('berlaku_sd', 'berlaku s/d');
  /* Kolom LEVEL-9 di SKU_KPI boleh berisi kode LEVEL-9 atau barcode. Urutan: LEVEL-9 yang dikenal (ada di Master Produk) dulu, lalu barcode produk (SKU -> LEVEL-9),
     lalu barcode parent (semua LEVEL-9 di bawah parent itu). Nilai tak dikenal dipakai apa adanya. Barcode yang jatuh ke LEVEL-9 yang sama dengan SKU lain dihitung sebagai LEVEL-9 itu. */
  const kenalBp = v => !!(base2skus[v] || base2name[v] || base2pname[v]);
  const resolveBp = v => {
    if (kenalBp(v)) return [{ bp: v, nama: '' }];
    const sk = bc2sku[v]; if (sk && sku2base[sk]) return [{ bp: sku2base[sk], nama: sku2par[sk] || '' }];
    if (pbc2bp[v] && pbc2bp[v].length) return pbc2bp[v].map(b => ({ bp: b, nama: '' }));
    return [{ bp: v, nama: '' }];
  };
  let kpiBarcode = 0, kpiTakDikenal = 0;
  if (KC) {
    let kpSalah = 0;
    tKp.rows.forEach(r => {
      const j = KC.jenisOf(at(r, kpJ)), ch = str(at(r, kpC)), bp0 = str(at(r, kpB)); if (!ch && !bp0) return;
      if (!j || !ch || !bp0) { kpSalah++; return; }
      const res = resolveBp(bp0); if (!kenalBp(bp0)) { if (res[0].bp !== bp0) kpiBarcode++; else kpiTakDikenal++; }
      res.forEach(x => kpiRows.push({ jenis: j, ch, bp: x.bp, nama: x.nama || base2pname[x.bp] || base2name[x.bp] || str(at(r, kpN)) || x.bp, sd: isoOf(at(r, kpS)) }));
    });
    if (kpSalah) warn.push(`${idn.format(kpSalah)} baris SKU_KPI dilewati: jenis, channel, atau LEVEL-9 kosong atau jenis tidak dikenal.`);
    if (kpiBarcode) note.push(`${idn.format(kpiBarcode)} baris SKU_KPI berisi barcode dan dipetakan ke LEVEL-9 lewat Master Produk.`);
    if (kpiTakDikenal && tP.rows.length) note.push(`${idn.format(kpiTakDikenal)} baris SKU_KPI berisi nilai yang tidak dikenal sebagai LEVEL-9 maupun barcode (cek Master Produk atau upload ulang Product Hierarchy).`);
    // NPD insentif Jasper (reguler) dan NPD Thematic dari daftar SKU_NPD bulan ini: jadi flag NPD dan NPD Thematic per tipe toko, tanpa daftar terpisah.
    Object.keys(npdBySub).forEach(sub => npdBySub[sub].forEach(it => {
      const j = it.jenis === 'BIG BETS' ? 'THEMATIC' : it.jenis === 'NPD' ? 'NPD' : ''; if (!j) return;
      kpiRows.push({ jenis: j, ch: sub, bp: it.bp, nama: base2pname[it.bp] || base2name[it.bp] || it.bp, sd: '' });
    }));
    if (!kpiRows.some(x => x.jenis === 'FOKUS')) tF.rows.forEach(r => { const ch = str(at(r, fC)), bp = str(at(r, fB)); if (ch && bp) kpiRows.push({ jenis: 'FOKUS', ch, bp, nama: base2pname[bp] || base2name[bp] || bp, sd: '' }); });
  }
  // Trend per outlet memakai kode Parent SKU atau SKUCode; keduanya dipetakan ke LEVEL-9.
  const kodeBp = {};
  tP.rows.forEach(r => { const bp = str(at(r, pB)), ps = str(at(r, pPs)); if (bp && ps) { const l = kodeBp[ps] = kodeBp[ps] || []; if (l.indexOf(bp) < 0) l.push(bp); } });
  Object.keys(sku2base).forEach(k => { const l = kodeBp[k] = kodeBp[k] || []; if (l.indexOf(sku2base[k]) < 0) l.push(sku2base[k]); });
  const trendOut = {}, tTr = table(T.TREND_OUTLET), trO = tTr.col('outlet'), trB = tTr.col('bulan'), trS = tTr.col('sku');
  tTr.rows.forEach(r => { const o = str(at(r, trO)), b = perKey(at(r, trB)); if (!o || !/^\d{4}-\d{2}$/.test(b)) return; (trendOut[o] = trendOut[o] || {})[b] = str(at(r, trS)).split(',').map(x => x.trim()).filter(Boolean); });
  const pasangan = KC ? KC.pasanganOf(cfg.dsr_berbagi_toko) : [];
  // dsrAll, bukan hanya DSR aktif: di akun salesman baris pasangan dikirim server sebagai nonaktif (channel '-').
  if (KC && pasangan.length) KC.terapkanPasangan(pjpMaster, pasangan, k => { const d = dsrAll.find(x => x.kode === String(k)); return d ? d.nama : ''; });
  let kunjTanggal = '';
  txAll.forEach(x => { if (x.iso > kunjTanggal) kunjTanggal = x.iso; });

  /* Pemeriksaan mapping salesman, toko, dan SKU: ditulis ke "Cek data" supaya salah pasang terlihat, tidak diam-diam menghasilkan nol. */
  if (tO.rows.length) {
    const sebut = l => l.slice(0, 4).join(', ') + (l.length > 4 ? ` dan ${l.length - 4} lagi` : '');
    if (mapStat.tanpaEmpCol) note.push('Outlet Master tanpa kolom Emp Code: toko dicocokkan ke salesman lewat nama saja.');
    if (mapStat.konflik) warn.push(`${idn.format(mapStat.konflik)} baris Outlet Master: Emp Code dan nama Salesman menunjuk salesman berbeda, Emp Code yang dipakai. Contoh: ${mapStat.contohKonflik.join('; ')}.`);
    if (mapStat.lain) note.push(`${idn.format(mapStat.lain)} dari ${idn.format(mapStat.baris)} baris Outlet Master milik salesman yang tidak ada di tab DSR (misalnya salesman GT), tidak masuk hitungan.`);
    const tanpaToko = active.filter(d => !Object.values(pjpMaster).some(l => l.some(x => normName(x.sm) === normName(d.nama))));
    if (tanpaToko.length) warn.push(`Salesman tanpa toko di Outlet Master: ${sebut(tanpaToko.map(d => `${d.nama} (${d.kode})`))}. Cek kolom Emp Code atau Salesman di Outlet Master.`);
    const luar = active.map(d => { const ids = Object.values(outlets).filter(o => o.dk === d.kode && o.omset > 0 && !(pjpMaster[o.kode] || []).some(x => normName(x.sm) === normName(d.nama))).length; return ids ? `${d.nama} ${idn.format(ids)}` : ''; }).filter(Boolean);
    if (luar.length) note.push(`Toko bertransaksi yang tidak ada di daftar toko salesman itu di Outlet Master (tidak masuk Kunjungan Toko): ${sebut(luar)}.`);
  }
  function kunjFor(d) {
    if (!KC || !kunjTanggal) return null;
    const cov = buCoverage(d.kode), okBp = bp => !cov.length || !bp || !base2bu[bp] || cov.includes(base2bu[bp]);
    const toko = [];
    Object.values(pjpMaster).forEach(list => list.forEach(x => { if (normName(x.sm) === normName(d.nama)) toko.push(x); }));
    return KC.hitung({ toko, tx: txAll.filter(x => x.dk === d.kode), kpi: kpiRows, trend: trendOut, trendBp: k => kodeBp[k] || [], tanggal: kunjTanggal, target: num(cfg.target_belanja_minggu) || 3,
      skuOk: sku => okBp(sku2base[sku]), bpOk: okBp, buOf: bp => base2bu[bp] || '', catOf: bp => base2cat[bp] || '',
      fokusRate: num(cfg.rate_sku_fokus), soq: (kode, bp) => (soqBy[kode] && soqBy[kode][bp]) || 0, jasper: npdAktif ? t => { const m = {}; [t.sub, t.ch].forEach(tp => (npdBySub[str(tp).toUpperCase()] || []).forEach(it => { if (!m[it.bp]) m[it.bp] = it; })); return m; } : null });
  }

  /* Model per DSR */
  const perSales = new Map();
  for (const tx of txAll) {
    if (!perSales.has(tx.dk)) perSales.set(tx.dk, []);
    perSales.get(tx.dk).push(tx);
  }
  const dsrList = active.map(d => {
    const k = d.kode, t = tgtSs(k), a = ssAct[k] || zero(), m = ssMid[k] || zero(), q = iq[k], as = asrt[k];
    const sum = o => BU.reduce((s, b) => s + (+o[b] || 0), 0);
    const pjpCnt = Object.values(pjp).flat().filter(p => p.sm === d.nama).length;
    const mine = ecoList.filter(o => o.sm === d.nama);
    const bpAkt = Object.values(outlets).filter(o => o.dk === k && o.omset > 0).length;
    // Rincian aktual berasal dari baris pembentuk Ringkasan, tanpa pilihan simulator.
    const bbEco = q.pastiLaku.tot ? q.pastiLaku.ach / q.pastiLaku.tot : 0;
    const skuPaid = [];
    const kunj = kunjFor(d);
    const byOutlet = new Map();
    for (const x of detail) {
      if (x.dk !== k || !CAT_TO_CODE[x.cat]) continue;
      const flag = { F:'FOKUS', N:'NPD', B:'THEMATIC' }[CAT_TO_CODE[x.cat]];
      const rate = flag === 'FOKUS' ? rules.sku.fokusRate : flag === 'THEMATIC' && bbEco < rules.sku.bbEcoMin ? 0 :
        rules.sku.daftar ? x.rp : flag === 'NPD' ? rules.sku.npdRate : rules.sku.bbRate;
      if (!x.ach || !(rate > 0)) continue;
      const row = { ...x, flag, rp:rate };
      skuPaid.push(row);
      if (!byOutlet.has(x.outlet)) byOutlet.set(x.outlet, []);
      byOutlet.get(x.outlet).push(row);
    }
    for (const t of kunj || []) {
      const paid = byOutlet.get(t.kode) || [];
      const ins = { fokusN:0, fokusRp:0, jasperN:0, jasperRp:0, total:0 };
      for (const row of paid) {
        const type = row.flag === 'FOKUS' ? 'fokus' : 'jasper';
        ins[type + 'N']++; ins[type + 'Rp'] += row.rp; ins.total += row.rp;
      }
      t.ins = ins;
    }
    const lines = detail.filter(x => x.dk === k && !x.ach && CAT_TO_CODE[x.cat]).map(x => ({
      outlet: x.outlet, c: CAT_TO_CODE[x.cat], toko: x.toko, pjp: x.pjp, sku: x.skuName, soq: x.soq, qty: x.qty, need: x.sekali ? x.soq : Math.max(1, Math.ceil(x.soq - x.qty)), rp: x.rp || 0,
    })).sort((x, y) => x.need - y.need);
    /* Omset tanggal terakhir di extract (hariIni) vs total s.d. sebelum tanggal itu (kemarin). */
    const omsetHariIni = (lastDay !== null && ssByDay[k]) ? (ssByDay[k][lastDay] || 0) : 0;
    const omsetKemarin = sum(a) - omsetHariIni;
    return {
      kode: k, nama: d.nama, ch: d.ch,
      ss: { target: sum(t), aktual: sum(a), mid: sum(m), bu: Object.fromEntries(BU.map(b => [b, { t: t[b] || 0, a: a[b] || 0 }])), omsetHariIni, omsetKemarin },
      asrt: as ? { target: as.e2eT + as.e2sT, aktual: as.e2eA + as.e2sA, e2eT: as.e2eT, e2sT: as.e2sT, e2eA: as.e2eA, e2sA: as.e2sA, ref: t.asrt, ada: true }
        : { target: 0, aktual: 0, e2eT: 0, e2sT: 0, e2eA: 0, e2sA: 0, ref: t.asrt, ada: false },
      bp: { target: pjpCnt, aktual: bpAkt },
      eco: { pjp: pjpCnt, tx: mine.filter(o => o.omset > 0).length },
      sku: { fokus: q.fokus.ach, npd: q.npdReg.ach, bb: q.bigBets.ach, npdRp: q.npdReg.rp, bbRp: q.bigBets.rp, iq: q },
      bbEco, skuPaid,
      kuartal: kuartalFor(k),
      lines,
      transaksi: perSales.get(k) || [],
      histori: Array.from({length:12}, (_,i) => {
        const per = shiftPeriode(periode, -1-i), h = histByPeriode[per]?.[k];
        return { per, total:h ? h.total : null, ...riwayat[k]?.[per] };
      }),
      hari: hariFor(k),
      // Tanggal tanpa baris DMS tidak dianggap penjualan nol.
      harian: Object.entries(ssByDay[k] || {}).map(([day, nilai]) => ({ day: +day, nilai })),


      belum: mine.filter(o => o.omset <= 0).map(o => ({ toko_nama: o.nama, pjp_hari: o.pjp, ch: o.ch })),
      kunj,
      toko: mine,
    };
  });

  /* Tanggal data terbaru: ikut tanggal terakhir yang benar-benar ada di DMS_EXTRACT
     (bukan cfg.tanggal_data yang diisi manual dan bisa lupa diupdate). */
  const lastUploadDate = (lastDay !== null && /^\d{4}-\d{2}$/.test(periode)) ? periode + '-' + String(lastDay).padStart(2, '0') : '';

  return {
    rules, hkTotal, hkRun, hkLeft: Math.max(0, hkTotal - hkRun),
    dt: { nama: str(cfg.dt_nama), kode: dtKode, ket: str(cfg.dt_ket) },
    periode, bulan: bulanOf(periode), tanggalData: str(cfg.tanggal_data), ngdmsTanggal: str(cfg.ngdms_tanggal_data),
    gsCfg: { fop: num(cfg.fop_weekly) || 3, bandedSpm: num(cfg.banded_spm) || 0.8, bandedMinis: num(cfg.banded_minis) || 0.7, growth: str(cfg.asrt_growth) === '' ? 0.15 : num(cfg.asrt_growth) },
    sales: payload.sales ? str(payload.sales.kode) : '',
    dtTotal: payload.dtTotal && typeof payload.dtTotal === 'object' ? payload.dtTotal : null,   // akun salesman: total seluruh DSR di DT (angka saja) dari server
    arsip: Array.isArray(payload.arsip) ? payload.arsip.map(str).filter(x => /^\d{4}-\d{2}$/.test(x)) : [], periodeLihat: str(payload.periodeLihat),
    bpKunciPeta: Object.keys(bpSkuList).reduce((o, bp) => { const par = Object.keys(bpParCount[bp] || {}).sort((a, b) => bpParCount[bp][b] - bpParCount[bp][a] || (a < b ? -1 : 1)); o[bp] = par.concat(bpSkuList[bp].filter(k => par.indexOf(k) < 0)); return o; }, {}),
    hkBeforeData: lastUploadDate ? hkCount(periode, lastDay - 1) : null,
    hkThroughData: lastUploadDate ? hkCount(periode, lastDay) : null,
    lastDay, lastUploadDate, libur: Array.from(libur), kunjTanggal, kunjTrend: Object.keys(Object.values(trendOut).reduce((o, x) => Object.assign(o, x), {})).sort(), kunjJenis: kpiRows.reduce((o, x) => { const l = o[x.jenis] = o[x.jenis] || []; if (l.indexOf(x.ch) < 0) l.push(x.ch); return o; }, {}), kunjStok: KC ? KC.stokBp(payload.stokDt, base2skus, sku2par) : null, kunjStokTanggal: payload.stokDt && payload.stokDt.tanggal ? str(payload.stokDt.tanggal) : '', kunjAdaTrend: tTr.rows.length > 0, kunjAdaKpi: kpiRows.length > 0,
    kunjBarcode: base2bc,
    builtAt: payload.builtAt || '',
    counts: { extract: tE.rows.length, norms: tN.rows.length, fokus: tF.rows.length, outlet: tO.rows.length, produk: tP.rows.length },
    warn, note, dsrList,
  };
}

/** sim = {ss,asrt,eco,picks:Set<lineIndex>}, tambahan hipotetis di atas aktual sekarang. */
function zeroSim() { return { ss: 0, asrt: 0, eco: 0, picks: new Set() }; }

const applies = (c, d) => !c.dsr.length || c.dsr.includes(d.kode);

function achOf(c, d, sim) {
  switch (c.tipe) {
    case 'ss_total': return d.ss.target ? (d.ss.aktual + sim.ss) / d.ss.target : NaN;
    case 'ss_bu': { const b = d.ss.bu[c.bu] || { t: 0, a: 0 }; return b.t ? b.a / b.t : NaN; }
    case 'asrt': return d.asrt.target ? (d.asrt.aktual + sim.asrt) / d.asrt.target : NaN;
    case 'bp': return d.bp.target ? (d.bp.aktual + sim.eco) / d.bp.target : NaN;
    case 'eco': return d.eco.pjp ? Math.min(d.eco.pjp, d.eco.tx + sim.eco) / d.eco.pjp : NaN;
    default: return NaN;
  }
}

function calc(d, rules, sim) {
  const parts = []; let jasper = 0, scoreSum = 0, weightSum = 0;
  rules.comps.filter(c => applies(c, d)).forEach(c => {
    const ach = achOf(c, d, sim), tier = tierOf(ach, c.tiers), pay = tier === 'none' ? 0 : (c.jasper[tier] || 0);
    parts.push({ id: c.id, nama: c.nama, tipe: c.tipe, ach, tier, pay });
    jasper += pay;
    if (c.bobot > 0) { scoreSum += TIER_FACTOR[tier] * c.bobot; weightSum += c.bobot; }
  });
  const T = d.ss.target, A = d.ss.aktual + sim.ss;
  const addInc = (rules.addInc.reward && T > 0 && d.ss.mid >= rules.addInc.midPct * T && A >= T) ? rules.addInc.reward : 0;
  let fokus = d.sku.fokus, npd = d.sku.npd, bb = d.sku.bb, npdRp = d.sku.npdRp || 0, bbRp = d.sku.bbRp || 0;
  sim.picks.forEach(i => { const l = d.lines[i]; if (!l) return; if (l.c === 'F') fokus++; else if (l.c === 'N') { npd++; npdRp += l.rp || 0; } else if (l.c === 'B') { bb++; bbRp += l.rp || 0; } });
  const bbOk = d.bbEco >= rules.sku.bbEcoMin;
  // Daftar NPD Jasper (SKU_NPD) membayar per SKU: rupiah dijumlah per toko tercapai. Tanpa daftar, tarif tunggal dari CONFIG seperti sebelumnya.
  const npdPay = rules.sku.daftar ? npdRp : npd * rules.sku.npdRate, bbPay = rules.sku.daftar ? bbRp : bb * rules.sku.bbRate;
  const sku = fokus * rules.sku.fokusRate + npdPay + (bbOk ? bbPay : 0);
  const score = weightSum ? scoreSum * 100 / weightSum : 0;
  const band = score >= rules.band.green ? 'GREEN' : score >= rules.band.amber ? 'AMBER' : 'RED';
  const ach = {
    ss: T ? A / T : NaN,
    asrt: d.asrt.target ? (d.asrt.aktual + sim.asrt) / d.asrt.target : NaN,
    eco: d.eco.pjp ? Math.min(d.eco.pjp, d.eco.tx + sim.eco) / d.eco.pjp : NaN,
  };
  return { parts, ach, jasper, addInc, sku, total: jasper + addInc + sku, score, band };
}

/**
 * Baris untuk tab HASIL_PERHITUNGAN (satu per DSR), dipakai tombol "Simpan hasil ke Sheet".
 * c = hasil M.calc(d, rules, zeroSim()) tanpa simulator, supaya yang tersimpan angka real.
 */
function hasilRowFor(d, c, periode) {
  return {
    periode, kode_dsr: d.kode, nama_dsr: d.nama,
    ss_bw_target: d.ss.bu.bw.t, ss_bw_aktual: d.ss.bu.bw.a,
    ss_pc_target: d.ss.bu.pc.t, ss_pc_aktual: d.ss.bu.pc.a,
    ss_hc_target: d.ss.bu.hc.t, ss_hc_aktual: d.ss.bu.hc.a,
    ss_fo_target: d.ss.bu.fo.t, ss_fo_aktual: d.ss.bu.fo.a,
    ss_target: d.ss.target, ss_aktual: d.ss.aktual, ach_ss: c.ach.ss,
    asrt_target: d.asrt.target, asrt_aktual: d.asrt.aktual, ach_asrt: c.ach.asrt,
    eco_pjp: d.eco.pjp, eco_tx: d.eco.tx, ach_eco: c.ach.eco,
    skor: c.score, band: c.band,
    insentif_jasper: c.jasper, insentif_add: c.addInc, insentif_sku: c.sku, insentif_total: c.total,
  };
}

/** Langkah menuju tier berikutnya, diurutkan dari tambahan insentif per 1% target (paling murah dulu). */
/** Penyetaraan kuartal SS (brief Q4): bila total SS 3 bulan >= 95 persen target dan hygiene lolos tiap bulan, bulan yang SS-nya di bawah batas bawah dibayar
 *  insentif batas bawah komponen SS total (hanya itu). kt = d.kuartal. Hygiene tidak ada di data ini, jadi insentif berlaku bila syarat itu terpenuhi.
 *  Balikan: selisih per bulan (aktual - target, null bila belum disimpan), selisihTotal, lolos, perlu (Rp ke 95 persen), perHari, bulanBawah (indeks),
 *  insentif (dibayar bila lolos), potensi (bila nanti lolos); null bila ada bulan belum disimpan atau komponen SS total tidak ada. */
const PENYETARAAN_MIN = 0.95;
function kuartalRingkas(kt, rules, hkLeft, kodeDsr) {
  const bulan = (kt && kt.bulan) || [];
  const selisih = bulan.map(b => b.aktual == null ? null : b.aktual - (b.target || 0));
  const lengkap = !!(kt && kt.lengkap), T = kt ? kt.totalTarget : 0, A = lengkap ? kt.totalAktual : null;
  const lolos = lengkap && T > 0 ? A >= PENYETARAAN_MIN * T - 1e-6 : null;
  const perlu = lengkap && T > 0 ? Math.max(0, Math.round(PENYETARAAN_MIN * T - A)) : null;
  const comp = ((rules && rules.comps) || []).find(c => c.tipe === 'ss_total' && (!c.dsr || !c.dsr.length || c.dsr.indexOf(kodeDsr) >= 0));
  const batas = comp && comp.tiers && comp.tiers.bawah > 0 ? comp.tiers.bawah : 0, nilai = comp && comp.jasper && comp.jasper.bawah > 0 ? comp.jasper.bawah : 0;
  const bulanBawah = batas ? bulan.map((b, i) => b.aktual != null && b.target > 0 && b.aktual / b.target < batas ? i : -1).filter(i => i >= 0) : [];
  const potensi = lengkap && batas && nilai ? bulanBawah.length * nilai : null;
  return { selisih, selisihTotal: lengkap ? A - T : null, lolos, perlu, perHari: perlu != null && hkLeft > 0 ? perlu / hkLeft : null, bulanBawah, insentif: potensi == null ? null : lolos ? potensi : 0, potensi };
}
function stepsOf(d, rules, hkLeft) {
  const base = calc(d, rules, zeroSim());
  const ecoCap = Math.max(0, d.eco.pjp - d.eco.tx);
  const lev = {
    ss_total: { cur: d.ss.aktual, tgt: d.ss.target, cap: Infinity, unit: v => rp(v) },
    asrt: { cur: d.asrt.aktual, tgt: d.asrt.target, cap: Infinity, unit: v => idn.format(v) + ' lines' },
    eco: { cur: d.eco.tx, tgt: d.eco.pjp, cap: ecoCap, unit: v => idn.format(v) + ' toko' },
    bp: { cur: d.bp.aktual, tgt: d.bp.target, cap: ecoCap, unit: v => idn.format(v) + ' toko' },
  };
  const out = [];
  rules.comps.filter(c => applies(c, d) && LEVER[c.tipe]).forEach(c => {
    const L = lev[c.tipe], tiers = c.tiers, curAch = L.tgt ? L.cur / L.tgt : NaN;
    if (!L.tgt) return;
    [...new Set([tiers.bawah, tiers.achieve, tiers.juara])].filter(t => t > 0 && (!isFinite(curAch) || t > curAch)).sort((a, b) => a - b).forEach(thr => {
      const need = Math.ceil(thr * L.tgt - L.cur - 1e-9);
      if (need <= 0 || need > L.cap) return;
      const id = LEVER[c.tipe], sim = zeroSim(); sim[id] = need;
      const gain = calc(d, rules, sim).total - base.total;
      if (gain <= 0) return;
      const name = thr === tiers.juara ? 'JUARA' : thr === tiers.achieve ? 'ACHIEVE' : 'BATAS BAWAH';
      const rel = need / L.tgt;
      out.push({ id, comp: c.nama, thr, name, need, gain, per: rel ? gain / (rel * 100) : gain, perDay: (id === 'ss' && hkLeft) ? need / hkLeft : null, text: L.unit(need) });
    });
  });
  return out.sort((a, b) => b.per - a.per);
}

function skuCsv(model, d, onlySoq) {
  const rows = [['Periode','Extract','DT','Salesman','Kode DSR','Kode toko','Toko','PJP','Basepack','Nama SKU','Program','Aturan','Target pcs','Realisasi pcs','Insentif Rp']];
  for (const x of d.skuPaid) {
    if (onlySoq && (x.sekali || x.tanpaSoq)) continue;
    rows.push([model.periode, model.lastUploadDate, model.dt.kode, d.nama, d.kode, x.outlet, x.toko, x.pjp, x.sku, x.skuName,
      x.cat, x.sekali ? 'MOQ harian tertinggi' : x.tanpaSoq ? 'Tanpa SOQ (qty positif)' : 'SOQ bulanan',
      x.tanpaSoq ? '' : x.soq, x.qty, x.rp]);
  }
  const cell = v => {
    const s = String(v ?? '');
    return '"' + (typeof v === 'string' && /^\s*[=+@-]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"';
  };
  return rows.map(r => r.map(cell).join(',')).join('\r\n');
}


  return { buildModel };
})();

/** Total seluruh DSR di DT, hanya angka (tanpa nama atau baris salesman lain). Dipakai akun salesman untuk membandingkan posisinya. */
function dtTotal_(payload) {
  try {
    const m = MODEL_ENGINE_.buildModel(payload), L = m.dsrList;
    if (!L.length) return null;
    const sum = f => L.reduce((n, d) => n + f(d), 0), bu = {};
    Object.keys(L[0].ss.bu).forEach(k => { bu[k] = { t: sum(d => d.ss.bu[k].t), a: sum(d => d.ss.bu[k].a) }; });
    return { n: L.length, ss: { target: sum(d => d.ss.target), aktual: sum(d => d.ss.aktual), kemarin: sum(d => d.ss.omsetKemarin), hariIni: sum(d => d.ss.omsetHariIni), bu: bu }, asrt: { target: sum(d => d.asrt.target), aktual: sum(d => d.asrt.aktual) }, eco: { pjp: sum(d => d.eco.pjp), tx: sum(d => d.eco.tx) } };
  } catch (e) { return null; }
}
