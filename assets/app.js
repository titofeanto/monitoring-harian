"use strict";

/* ═══════════════════════════════════════════════════════════════
   BAGIAN 1: FUNGSI MURNI (tidak menyentuh DOM, bisa diuji lepas)
   Sheet hanya mengirim data mentah. Semua pencapaian dan insentif
   dihitung di sini, dengan aturan yang sama seperti Monitoring v13.
   Diekspor lewat window.MonitoringHarian untuk pengujian otomatis.
   ═══════════════════════════════════════════════════════════════ */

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

if (typeof window !== 'undefined') {
  window.MonitoringHarian = { skuCsv, tierOf, kuartalRingkas, PENYETARAAN_MIN, calc, stepsOf, buildModel, parseNgdms, zeroSim, hasilRowFor, shiftPeriode, rp, rpFull, pct, esc, idn, idn1, BU, BU_LONG, CAT_TO_CODE, CODE_TO_CAT, TL };
}
if (typeof module !== 'undefined') {
  module.exports = { tierOf, calc, stepsOf, buildModel, parseNgdms, zeroSim, hasilRowFor, shiftPeriode };
}

/* ═══════════════════════════════════════════════════════════════
   BAGIAN 2: DOM, login, render, dan simulator
   Berjalan hanya kalau elemen halamannya ada (aman dipakai di Node
   lewat require untuk mengetes Bagian 1 tanpa memicu ini).
   ═══════════════════════════════════════════════════════════════ */

(function boot() {
  if (typeof document === 'undefined' || !document.getElementById('loginForm')) return;

  const LS_CODE = 'mh_code';
  const $ = id => document.getElementById(id);
  const M = window.MonitoringHarian;
  let MODEL = null, CUR = 0;
  let PUSAT = null; // mode pusat: [{kode, nama, model, err}], VIEW 'all' atau indeks DT
  let VIEW = 'all';
  const sebelumPrioritas = new WeakMap();
  let SIM = []; // satu zeroSim() per DSR, indeks sinkron dengan MODEL.dsrList
  let PERIODE = ''; // '' = bulan berjalan; 'YYYY-MM' = arsip bulan lalu (feedback Jasper, rekap kuartal)
  let AUTH_CODE = ''; // kode akses yang dipakai login, dipakai lagi untuk tombol "Simpan hasil ke Sheet"

  function apiUrl(code, dt) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    return base + (base.includes('?') ? '&' : '?') + 'code=' + encodeURIComponent(code) + (dt ? '&dt=' + encodeURIComponent(dt) : '') + (PERIODE ? '&periode=' + encodeURIComponent(PERIODE) : '');
  }

  /* Apps Script kadang membalas 404 sesaat walau skripnya jalan normal. Coba ulang sampai 4 kali. */
  async function fetchApi(code, dt) {
    let last;
    for (let i = 0; i < 4; i++) {
      try {
        const res = await fetch(apiUrl(code, dt));
        if (res.ok) return (window.MHWho ? window.MHWho.set(await res.json()) : await res.json());
        last = new Error('http_' + res.status);
      } catch (err) { last = err; }
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
    throw last;
  }

  /* text/plain menghindari CORS preflight ke Apps Script; Code.gs tetap membaca body sebagai JSON. */
  async function postApi(action, code, dt, body) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    const res = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action, code, dt }, body)),
    });
    if (!res.ok) throw new Error('http_' + res.status);
    const data = await res.json();
    if (data.error) throw new Error(data.message || data.error);
    return data;
  }

  /* Server foto (terpisah dari server data): foto pajangan sebelum dan sesudah milik akun salesman. */
  async function fotoApi(action, body) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
    if (!base) throw new Error('FOTO_URL belum diisi');
    const res = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, code: AUTH_CODE }, body)) });
    if (!res.ok) throw new Error('http_' + res.status);
    const data = await res.json();
    if (data.error) throw new Error(data.message || data.error);
    return data;
  }

  async function fotoGet(query) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || '';
    if (!base) throw new Error('FOTO_URL belum diisi');
    const res = await fetch(base + (base.includes('?') ? '&' : '?') + query + '&code=' + encodeURIComponent(AUTH_CODE));
    if (!res.ok) throw new Error('http_' + res.status);
    const data = await res.json();
    if (data.error) throw new Error(data.message || data.error);
    return data;
  }

  /* Ambil semua respons mentah: {data} (satu DT) atau {data, dts:[{kode, nama, x, err}]} (pusat). */
  async function fetchAll(code, silent, quiet) {
    const data = window.MHUtil.needObj(await fetchApi(code));
    if (data.error || data.mode !== 'pusat') return { data };
    if (quiet) { /* ganti bulan: tanpa layar boot */ } else if (silent) window.MHBoot.stage(`Memuat ${data.dts.length} DT…`); else $('loginBtn').textContent = `Memuat ${data.dts.length} DT…`;
    // Tiap DT diambil terpisah supaya respons kecil dan cache per DT tetap terpakai.
    const dts = await Promise.all(data.dts.map(async d => {
      try {
        const x = window.MHUtil.needObj(await fetchApi(code, d.kode));
        if (x.error) throw new Error(x.message || x.error);
        return { kode: d.kode, nama: d.nama, x: x, err: '' };
      } catch (err) { return { kode: d.kode, nama: d.nama, x: null, err: err.message }; }
    }));
    return { data, dts };
  }

  /* Bangun model dari respons mentah (dari jaringan atau dari salinan). */
  function applyRaw(raw) {
    if (raw.dts) {
      PUSAT = raw.dts.map(d => {
        try { return { kode: d.kode, nama: d.nama, model: d.x ? M.buildModel(d.x) : null, err: d.err }; }
        catch (err) { return { kode: d.kode, nama: d.nama, model: null, err: err.message }; }
      });
      VIEW = 'all';
      MODEL = null;
    } else {
      PUSAT = null;
      setModel(M.buildModel(raw.data));
    }
  }

  const CACHE_KEY = 'app';
  let touched = false, pendingRaw = null, cacheAt = 0;
  const jam = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'); };
  /* Status data di header (titik hijau/kuning/merah). Banner hanya muncul untuk gagal atau data baru yang menunggu. */
  /* Bubble status di header: kesegaran data (sudah update / telat) memakai aturan tool upload; saat mengambil data tampil Memperbarui. */
  function refreshNote(txt, done, btn) {
    const banner = $('appRefresh');
    banner.hidden = true; $('appRefreshBtn').hidden = true;
    if (!txt) { window.MHFresh.set({ fetch: 'ok' }); return; }
    if (/^Memperbarui/.test(txt)) { window.MHFresh.set({ fetch: 'wait', text: 'Memperbarui…' }); return; }
    if (/^Data diperbarui/.test(txt)) { window.MHFresh.set({ fetch: 'ok', at: Date.now() }); return; }
    window.MHFresh.set({ fetch: btn ? 'wait' : 'off', text: btn ? 'Data baru siap' : '' });
    banner.hidden = false; $('appRefreshTxt').textContent = txt; $('appRefreshBtn').hidden = !btn;
  }
  let toastT;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200); }
  ['input', 'change'].forEach(ev => $('appScreen').addEventListener(ev, () => { touched = true; }));

  /* Ganti data di layar dengan data baru tanpa kehilangan DT/DSR yang sedang dipilih. */
  function swapIn(raw) {
    const prevView = VIEW, prevCur = CUR;
    applyRaw(raw);
    if (PUSAT && typeof prevView === 'number' && PUSAT[prevView] && PUSAT[prevView].model) { VIEW = prevView; setModel(PUSAT[prevView].model); }
    if (MODEL) CUR = Math.min(prevCur, Math.max(MODEL.dsrList.length - 1, 0));
    showApp();
  }
  $('appRefreshBtn').addEventListener('click', () => {
    if (!pendingRaw) return;
    swapIn(pendingRaw); pendingRaw = null; touched = false;
    refreshNote('Data diperbarui pukul ' + jam(Date.now()), true);
  });

  async function tryLogin(code, silent, noCache) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '';
    if (!base || base.includes('PASTE_URL')) {
      loginProblem('APPS_SCRIPT_URL belum diisi di assets/config.js. Lihat README bagian 3.', silent, false);
      return false;
    }
    if (!silent) { $('loginBtn').disabled = true; $('loginBtn').textContent = 'Memeriksa kode…'; }
    // Login otomatis: tampilkan salinan terakhir dulu, data baru menyusul di belakang.
    let shown = false;
    if (silent && !noCache) {
      const c = await window.MHBoot.cacheGet(CACHE_KEY);
      if (c && c.code === code && c.raw) {
        try {
          applyRaw(c.raw); AUTH_CODE = code; cacheAt = c.at || 0; showApp(); shown = true;
          refreshNote('Memperbarui data… (tampilan sementara dari ' + (cacheAt ? 'pukul ' + jam(cacheAt) : 'data tersimpan') + ')');
        } catch (err) { shown = false; }
      }
    }
    try {
      const raw = await fetchAll(code, silent);
      const data = raw.data;
      if (data.error === 'invalid_code') { dropShown(shown); loginProblem('Kode tidak cocok. Periksa huruf besar/kecil atau minta kode baru.', silent, true); return false; }
      if (data.error === 'missing_code') { dropShown(shown); loginProblem('Isi kode akses dulu.', silent, true); return false; }
      if (data.error) {
        if (shown) { refreshNote('Gagal memperbarui (' + (data.message || data.error) + '), ini data tersimpan' + (cacheAt ? ' pukul ' + jam(cacheAt) : '') + '.', true); return true; }
        loginProblem('Server Apps Script bermasalah: ' + (data.message || data.error), silent, false); return false;
      }
      AUTH_CODE = code;
      try { localStorage.setItem(LS_CODE, code); } catch {}
      const complete = !raw.dts || raw.dts.every(d => d.x);
      if (complete && !PERIODE) window.MHBoot.cacheSet(CACHE_KEY, { code: code, at: Date.now(), raw: raw });
      if (!shown) {
        if (!$('appScreen').hidden) { if (touched) { pendingRaw = raw; refreshNote('Data baru tersedia. Layar belum diganti supaya isian Anda tidak hilang.', true, true); } else swapIn(raw); } else { applyRaw(raw); showApp(); }
        refreshNote('Data diperbarui pukul ' + jam(Date.now()), true); return true;
      }
      if (touched) { pendingRaw = raw; refreshNote('Data baru tersedia. Layar belum diganti supaya isian Anda tidak hilang.', true, true); }
      else { swapIn(raw); refreshNote('Data diperbarui pukul ' + jam(Date.now()), true); }
      return true;
    } catch (err) {
      if (shown) { refreshNote('Gagal memperbarui, ini data tersimpan' + (cacheAt ? ' pukul ' + jam(cacheAt) : '') + '. Tarik layar untuk coba lagi.', true); return true; }
      loginProblem(err.bad ? err.message : 'Tidak bisa terhubung ke Apps Script. Cek koneksi internet, lalu coba lagi. (' + err.message + ')', silent, false);
      return false;
    } finally {
      if (!silent) { $('loginBtn').disabled = false; $('loginBtn').textContent = 'Masuk'; }
    }
  }
  /* Kode ternyata salah padahal salinan sudah tampil: tutup tampilan dan buang salinan. */
  function dropShown(shown) {
    if (!shown) return;
    $('appScreen').hidden = true; $('loginScreen').hidden = false; refreshNote('');
    MODEL = null; PUSAT = null; window.MHBoot.cacheClear(CACHE_KEY);
  }
  /* Login otomatis (silent) yang gagal tidak boleh melempar ke layar login kecuali kodenya memang salah. */
  function loginProblem(msg, silent, badCode) {
    if (!silent) { showLoginError(msg); return; }
    if (badCode) { window.MHBoot.invalid(msg); return; }
    window.MHBoot.fail(msg);
  }
  function showLoginError(msg) { $('loginErr').textContent = msg; }

  $('loginForm').addEventListener('submit', e => {
    e.preventDefault();
    const code = $('codeInput').value.trim();
    if (!code) { showLoginError('Isi kode akses dulu.'); return; }
    showLoginError('');
    tryLogin(code, false);
  });

  function setModel(m) {
    MODEL = m;
    if (m.libur) window.MHUtil.liburSet(m.libur);   // libur dipakai TF kuartal (Banded) di halaman lain
    if (m.hkTotal) window.MHUtil.tfSet(m.hkRun / m.hkTotal);   // TF bulan berjalan dari HK di CONFIG DT: dipakai semua bar dan diingat untuk halaman lain
    SIM = MODEL.dsrList.map(() => M.zeroSim());
    CUR = 0;
  }

  function showApp() {
    window.MHBoot.done();
    $('loginScreen').hidden = true;
    $('appScreen').hidden = false;
    $('loginAs').textContent = PUSAT ? `Masuk sebagai PUSAT · ${PUSAT.length} DT` : 'Masuk dengan kode akses DT';
    $('dtSec').hidden = !PUSAT;
    pilihDariRanking();
    if (PUSAT) renderDtChips();
    renderView();
    renderBulan();
  }

  /* Halaman Ranking menitipkan salesman yang dibuka (mh_dsr): pilih DT dan salesman itu sekali, lalu hapus titipannya. */
  function pilihDariRanking() {
    let p = null; try { p = JSON.parse(sessionStorage.getItem('mh_dsr') || 'null'); sessionStorage.removeItem('mh_dsr'); } catch (e) { /* mode privat */ }
    if (!p) return;
    if (PUSAT) { const i = PUSAT.findIndex(d => d.model && (d.kode === p.dt || d.nama === p.nama)); if (i < 0) return; VIEW = i; setModel(PUSAT[i].model); }
    const k = MODEL ? MODEL.dsrList.findIndex(d => String(d.kode) === String(p.kode)) : -1; if (k >= 0) CUR = k;
  }

  /* Pilihan bulan: bulan berjalan atau arsip bulan lalu yang tersimpan tool upload (extract DMS, Norms, NGDMS). Untuk feedback Jasper
     sekitar tanggal 22 dan rekap kuartal. Gagal memuat tidak mengubah tampilan sekarang. */
  const BLN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const blnLabel = p => BLN_ID[+p.slice(5, 7) - 1].slice(0, 3) + ' ' + p.slice(0, 4);
  function arsipSemua() {
    const ms = PUSAT ? PUSAT.map(d => d.model).filter(Boolean) : (MODEL ? [MODEL] : []);
    return [...new Set(ms.flatMap(m => m.arsip || []).concat(PERIODE ? [PERIODE] : []))].sort().reverse();
  }
  function renderBulan() {
    const list = arsipSemua(), sec = $('blnSec');
    sec.hidden = !list.length;
    $('blnChips').innerHTML = [['', 'Bulan ini']].concat(list.map(p => [p, blnLabel(p)])).map(([v, l]) => `<button type="button" class="chip" data-bln="${v}" aria-pressed="${v === PERIODE}">${M.esc(l)}</button>`).join('');
    $('blnBanner').hidden = !PERIODE;
    $('blnBannerTxt').textContent = PERIODE ? `Menampilkan arsip ${blnLabel(PERIODE)}: angka akhir bulan itu, dipakai untuk feedback Jasper dan rekap kuartal. Tidak bisa disimpan dari sini.` : '';
  }
  async function muatPeriode(p) {
    if (p === PERIODE || !AUTH_CODE) return;
    const prev = PERIODE; PERIODE = p; toast(p ? 'Memuat arsip ' + blnLabel(p) + '…' : 'Memuat bulan ini…');
    try {
      const raw = await fetchAll(AUTH_CODE, true, true);
      if (raw.data.error) throw new Error(raw.data.message || raw.data.error);
      if (raw.dts && !raw.dts.some(d => d.x)) throw new Error((raw.dts[0] && raw.dts[0].err) || 'arsip tidak ada');
      swapIn(raw); SIM = MODEL ? MODEL.dsrList.map(() => M.zeroSim()) : SIM;
    } catch (err) { PERIODE = prev; toast('Gagal memuat: ' + err.message); renderBulan(); }
  }
  $('blnChips').addEventListener('click', e => { const b = e.target.closest('[data-bln]'); if (b) muatPeriode(b.dataset.bln); });
  $('blnBannerBtn').addEventListener('click', () => muatPeriode(''));

  /* Tampilan satu DT atau gabungan semua DT (mode pusat). */
  function renderView() {
    const all = PUSAT && VIEW === 'all';
    $('trend').hidden = all;
    $('dsrSec').hidden = all;
    $('saveHasilBtn').hidden = all || !!PERIODE || !!(MODEL && (MODEL.sales || MODEL.periodeLihat));   // akun salesman tidak menulis ke Sheet (server juga menolak)
    $('saveHasilMsg').hidden = true; $('saveHasilMsg').textContent = '';
    $('ovTitleTxt').textContent = all ? 'Per DT' : 'Semua DSR';
    if (all) {
      openTab(CURTAB || $('tab-ring'), inSimulator);   // Simulator dan Peluang per DT: openTab menampilkan pilihan DT
      renderHeaderAll();
      renderAllDt();
      return;
    }
    renderHeader();
    renderDsrChips();
    renderAll();
    if (CURTAB) openTab(CURTAB, inSimulator);
  }

  function renderDtChips() {
    const items = [['all', 'Semua DT']].concat(PUSAT.map((d, i) => [String(i), d.nama || d.kode]));
    $('dtChips').innerHTML = items.map(([k, l]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${String(VIEW) === k}">${M.esc(l)}</button>`).join('');
    document.querySelectorAll('#dtChips .chip').forEach(b => b.onclick = () => {
      const k = b.dataset.k, d = k === 'all' ? null : PUSAT[+k];
      if (d && !d.model) { alert(`Data ${d.nama} gagal dimuat: ${d.err}`); return; }
      VIEW = k === 'all' ? 'all' : +k;
      if (d) setModel(d.model);
      document.querySelectorAll('#dtChips .chip').forEach(x => x.setAttribute('aria-pressed', x === b));
      renderView();
    });
  }


  /* ---- komponen tampilan bersama (pola: DESIGN.md) ---- */
  const ICON = {
    chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    warn: '<path d="M12 4l9 16H3L12 4z"/><path d="M12 10v4M12 17h.01"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5h4a1.8 1.8 0 0 1 0 3.6h-3a1.8 1.8 0 0 0 0 3.6h4M12 7.5v1.8M12 16.7v1.8"/>',
    box: '<path d="M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"/>',
    store: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  /* Bungkus tiap <h2> beserta isinya jadi kartu lipat; buka/tutup diingat selama halaman terbuka (ganti DSR tidak menutupnya). */
  const BUKA = {};
  document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.lk; if (k) BUKA[k] = e.target.open; }, true);
  function wrapCards(html) {
    return html.split(/(?=<h2)/).filter(Boolean).map(chunk => {
      if (!chunk.startsWith('<h2')) return chunk;
      const title = (chunk.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [, ''])[1].replace(/<[^>]+>/g, '');
      const key = title.replace(/^.*: /, ''), open = key in BUKA ? BUKA[key] : /^(Omset Harian|Rincian insentif simulasi)$/.test(title);
      return '<details class="card lipat" data-lk="' + M.esc(key) + '"' + (open ? ' open' : '') + '>' + chunk.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/, (m, t) => '<summary><h2>' + t + '</h2></summary>') + '</details>';
    }).join('');
  }
  /* Warna capaian dibanding timegone (tf = HK berjalan / HK total): >= timegone hijau, >= 90% timegone kuning, di bawahnya merah.
     Tanpa timegone (tf kosong) jatuh ke patokan 100% / 80%. */
  const tone = (v, tf) => { const t = isFinite(tf) && tf > 0 ? Math.min(1, tf) : 1; return !isFinite(v) ? '' : v >= t ? 'okc' : v >= 0.9 * t ? 'amb' : 'neg'; };
  /* Kartu satu DSR (atau satu DT): ikon status, nama, skor dan insentif, lalu tiga angka capaian. */
  const buRows = bu => M.BU.filter(b => bu[b] && (bu[b].t || bu[b].a)).map(b => ({ name: M.BU_LONG[b], t: bu[b].t, a: bu[b].a }));
  function overviewBars(o) {
    const metrics = [
      ['ss', o.ss, o.ssA, o.ssT, rp],
      ['as', o.as, o.asA, o.asT, x => idn1.format(x)],
      ['eco', o.eco, o.ecoA, o.ecoT, x => idn.format(x)]
    ];
    return metrics.map(([key, ratio, actual, target, format]) => {
      const width = isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
      return `<div class="ov-value" data-kpi="${key}">
        <span class="ov-track" aria-hidden="true"><i class="${ratio < o.tf ? 'behind' : ''}" style="width:${width}%"></i>${window.MHUtil.tfMark(o.tf)}</span>
        <b>${pct(ratio)}</b><span>${format(actual)} / ${target ? format(target) : '–'}</span>
      </div>`;
    }).join('');
  }

  function dsrCard(o) {
    const ic = o.band === 'GREEN' ? ['ok', 'check'] : o.band === 'AMBER' ? ['warn', 'warn'] : o.band === 'RED' ? ['neg', 'down'] : ['plus', 'chart'];
    const tag = o.band ? `<span class="tag ${o.band === 'GREEN' ? 'g' : o.band === 'AMBER' ? 'a' : 'r'}">${o.band.charAt(0) + o.band.slice(1).toLowerCase()}</span>` : (o.tagHtml || '');
    /* Baris cincin per KPI: persen = capaian yang sudah dihitung (ss/as/eco); angka besar = aktual; Target dan Sisa dari target yang sama. */
    const U = window.MHUtil, uid = 'dsr-' + String(o.nama).replace(/[^a-z0-9]/gi, '') + '-';
    const row = (key, label, v, a, t, f, bu) => {
      const tn = U.toneOf(v, tone(v, o.tf)), det = (bu || []).map(x => { const pv = x.t ? x.a / x.t : NaN; return U.barItem({ name: x.name, p: pv, tone: U.toneOf(pv, tone(pv, o.tf)), sisa: f(Math.max(0, x.t - x.a)), left: f(x.a), right: f(x.t) }); }).join('');
      return U.kpiRow({ id: uid + key, name: label, icon: U.stIcon(tn, false), p: v, tone: tn, big: f(a), target: t ? f(t) : '', sisa: t ? f(Math.max(0, t - a)) : '', detail: det });
    };
    const cells = row('ss', 'SS', o.ss, o.ssA, o.ssT, rp, o.ssBu) + row('as', 'Assortment', o.as, o.asA, o.asT, x => idn1.format(x)) + row('eco', 'ECO', o.eco, o.ecoA, o.ecoT, x => idn.format(x));
    const tiles = [['SS', o.ss], ['Assortment', o.as], ['ECO', o.eco]].map(([l, v]) => `<span class="rp-t" data-tone="${U.toneOf(v, tone(v, o.tf))}">${l}<b>${isFinite(v) ? Math.round(v * 100) + '%' : '–'}</b></span>`).join('');
    const sk = ` data-nm="${M.esc(String(o.nama).toLowerCase())}" data-ss="${isFinite(o.ss) ? o.ss : ''}" data-as="${isFinite(o.as) ? o.as : ''}" data-eco="${isFinite(o.eco) ? o.eco : ''}"${o.pin ? ' data-pin="1"' : ''}`;
    return `<div class="rk${o.cur ? ' is-cur' : ''}"${sk}${o.attr || ''}><div class="rk-h"><span class="si ${ic[0]}">${svg(ic[1])}</span><div class="it-i"><div class="nm">${M.esc(o.nama)}</div><div class="sk">${o.sub}</div></div>${tag}</div>
      ${o.overview ? overviewBars(o) : '<div class="rp-k">' + tiles + '</div>'}
      <details class="rp-more"><summary>Rincian target dan sisa</summary><div class="kpi-list dsr-k">${cells}</div></details></div>`;
  }

  /* Urut: di atas daftar kartu DSR/DT. Hanya mengurutkan ulang kartu yang sudah ada di layar (angka tidak dihitung ulang);
     kartu total (data-pin) tetap di bawah, "Bawaan" mengembalikan urutan awal. */
  const SORTS = { '': null, nama: ['nm', 1], ssh: ['ss', -1], ssl: ['ss', 1], asl: ['as', 1], ecol: ['eco', 1] };
  const sortBar = id => `<div class="tb-meta"><span></span><label class="sortsel">Urut: <select data-sortlist="${id}" aria-label="Urutkan daftar"><option value="">Bawaan</option><option value="nama">Nama A-Z</option><option value="ssh">SS tertinggi</option><option value="ssl">SS terendah</option><option value="asl">Assortment terendah</option><option value="ecol">ECO terendah</option></select></label></div>`;
  function applySort(list) {
    if (!list) return;
    const sel = document.querySelector(`select[data-sortlist="${list.id}"]`);
    const order = sel ? sel.value : '';
    const sp = order === 'high' || order === 'low' ? [list.dataset.metric, order === 'high' ? -1 : 1] : SORTS[order];
    const cards = [...list.children].filter(c => c.classList.contains('rk'));
    cards.forEach((c, i) => { if (c.dataset.o == null) c.dataset.o = i; });
    const body = cards.filter(c => !c.dataset.pin), pinned = cards.filter(c => c.dataset.pin);
    body.sort((a, b) => {
      if (!sp) return a.dataset.o - b.dataset.o;
      const x = a.dataset[sp[0]] || '', y = b.dataset[sp[0]] || '';
      const c = sp[0] === 'nm' ? x.localeCompare(y, 'id') : ((x === '') - (y === '') || sp[1] * (parseFloat(x) - parseFloat(y)));
      return c || a.dataset.o - b.dataset.o;
    });
    body.concat(pinned).forEach(c => list.appendChild(c));
  }
  document.addEventListener('change', e => { const sel = e.target.closest && e.target.closest('select[data-sortlist]'); if (sel) applySort($(sel.dataset.sortlist)); });

  if (window.matchMedia('(min-width:1280px)').matches) $('trend').open = true;   // tiga kolom: tren mengisi kolom kanan
  const overview = $('tOverview');
  overview.dataset.metric = 'ss';
  $('ovMetric').addEventListener('click', event => {
    const button = event.target.closest('[data-metric]');
    if (!button) return;
    overview.dataset.metric = button.dataset.metric;
    for (const item of $('ovMetric').children) item.setAttribute('aria-pressed', String(item === button));
    applySort(overview);
  });

  function ringTop(a, t, inc, n, tf, sendiri) {
    const ratio = t ? a / t : NaN;
    const all = PUSAT && VIEW === 'all';
    const days = !all && MODEL.hkTotal > 0 ? Math.max(0, MODEL.hkTotal - MODEL.hkRun) : null;
    const gap = Math.max(0, t - a);
    const width = t ? Math.max(0, Math.min(100, ratio * 100)) : 0;
    const daily = days > 0 && t > 0 ? rp(gap / days) : '–';
    const average = days !== null && MODEL.hkRun > 0 ? 'Rata-rata ' + rp(a / MODEL.hkRun) : '';
    const incentive = 'Insentif ' + (sendiri ? '' : n + ' DSR ') + M.rpFull(inc);
    $('ringTop').innerHTML = `<div>Penjualan SS${sendiri ? ' Anda' : ''}<b>${rp(a)}</b>
      <small>${t ? pct(ratio) + ' dari ' + rp(t) : 'Target belum tersedia'}</small><i style="width:${width}%"></i></div>
      <div>Sisa target<b>${t ? rp(gap) : '–'}</b><small>${days === null ? '' : days + ' hari kerja tersisa'}</small></div>
      <div>${all ? 'Insentif' : 'Kebutuhan per hari'}<b>${all ? M.rpFull(inc) : daily}</b>
      <small>${all ? n + ' DSR' : average}</small></div>`;
    $('ovName').textContent = all ? 'Distributor' : 'Nama DSR';
    $('ovPace').innerHTML = (isFinite(tf) ? '<span>Hari kerja berjalan ' + (all ? 'rata-rata ' : '') + pct(tf) + '</span>' : '') +
      (all ? '' : '<span>' + incentive + '</span>');
  }
  function renderHeaderAll() {
    $('dtName').textContent = 'Semua DT';
    $('dtIcon').textContent = 'ALL';
    const bulan = [...new Set(PUSAT.filter(d => d.model).map(d => d.model.bulan).filter(Boolean))].join(', ');
    $('dtSub').textContent = [PUSAT.length + ' DT', bulan].filter(Boolean).join(' · ');
    const tgl = PUSAT.filter(d => d.model).map(d => d.model.lastUploadDate || d.model.tanggalData).filter(Boolean).sort();
    $('dtUpdated').textContent = tgl.length ? 'Data extract paling lama per ' + tgl[0] : '';
    const m0 = PUSAT.find(d => d.model);
    window.MHFresh.set({ info: window.MHFresh.status(tgl[0], { label: 'Extract DMS paling lama', libur: m0 && m0.model.libur }) });
  }

  function renderAllDt() {
    const rows = PUSAT.map((d, i) => {
      if (!d.model) return { d, i, err: d.err };
      const m = d.model, cs = m.dsrList.map(x => ({ x, c: M.calc(x, m.rules, M.zeroSim()) }));
      const sum = f => cs.reduce((s, o) => s + f(o), 0);
      return {
        d, i, m,
        ssT: sum(o => o.x.ss.target), ssA: sum(o => o.x.ss.aktual),
        asT: sum(o => o.x.asrt.target), asA: sum(o => o.x.asrt.aktual),
        ecoP: sum(o => o.x.eco.pjp), ecoT: sum(o => o.x.eco.tx),
        inc: sum(o => o.c.total), nDsr: cs.length, lag: cs.filter(o => o.x.ss.target > 0 && o.c.ach.ss < m.hkRun / m.hkTotal).length,
        bands: ['GREEN', 'AMBER', 'RED'].map(b => cs.filter(o => o.c.band === b).length),
        warn: m.warn.length, tf: m.hkTotal ? m.hkRun / m.hkTotal : 0,
      };
    });
    const ok = rows.filter(r => !r.err), tot = f => ok.reduce((s, r) => s + r[f], 0);
    const T = { ssT: tot('ssT'), ssA: tot('ssA'), asT: tot('asT'), asA: tot('asA'), ecoP: tot('ecoP'), ecoT: tot('ecoT'), inc: tot('inc'), nDsr: tot('nDsr') };
    const ach = (a, t) => t ? a / t : NaN;
    const tfAll = ok.length ? ok.reduce((s, r) => s + r.tf, 0) / ok.length : NaN;
    const band = r => `<span class="tag g">${r.bands[0]}</span> <span class="tag a">${r.bands[1]}</span> <span class="tag r">${r.bands[2]}</span>`;
    $('tOverview').innerHTML = rows.map(r => r.err
        ? `<div class="rk"><div class="rk-h"><span class="si neg">${svg('warn')}</span><div class="it-i"><div class="nm">${M.esc(r.d.nama)}</div><div class="sk">Gagal dimuat: ${M.esc(r.err)}</div></div></div></div>`
        : dsrCard({ overview: true, nama: r.d.nama, attr: ` data-dt="${r.i}" role="button" tabindex="0"`,
            sub: `${r.nDsr} DSR · ${r.lag} di bawah laju SSV · timegone ${pct(r.tf)} · ${M.rpFull(r.inc)}${r.warn ? ' · ada data perlu dicek' : ''}`,
            tagHtml: band(r), tf: r.tf, ss: ach(r.ssA, r.ssT), ssA: r.ssA, ssT: r.ssT, as: ach(r.asA, r.asT), asA: r.asA, asT: r.asT, eco: ach(r.ecoT, r.ecoP), ecoA: r.ecoT, ecoT: r.ecoP })).join('')
      + dsrCard({ overview: true, nama: 'Total semua DT', cur: true, pin: true, tf: tfAll, sub: `${T.nDsr} DSR · insentif ${M.rpFull(T.inc)}`, ss: ach(T.ssA, T.ssT), ssA: T.ssA, ssT: T.ssT, as: ach(T.asA, T.asT), asA: T.asA, asT: T.asT, eco: ach(T.ecoT, T.ecoP), ecoA: T.ecoT, ecoT: T.ecoP });
    applySort($('tOverview'));
    document.querySelectorAll('#tOverview [data-dt]').forEach(b => { const go = () => document.querySelector(`#dtChips .chip[data-k="${b.dataset.dt}"]`).click(); b.onclick = e => { if (!e.target.closest('.rp-more')) go(); }; b.onkeydown = e => { if (e.key === 'Enter' && !e.target.closest('.rp-more')) go(); }; });

    const W = rows.filter(r => r.err || r.warn);
    showIssues(W.flatMap(r => (r.err ? [r.err] : r.m.warn).map(w => `${r.d.nama}: ${w}`)), []);

    const allCards = ok.flatMap(r => r.m.dsrList.map(x => { const c = M.calc(x, r.m.rules, M.zeroSim());
      return dsrCard({ nama: x.nama, band: c.band, tf: r.tf, sub: `${M.esc(r.d.nama)} · skor ${Math.round(c.score)} · ${M.rpFull(c.total)}`, ss: c.ach.ss, ssA: x.ss.aktual, ssT: x.ss.target, as: c.ach.asrt, asA: x.asrt.aktual, asT: x.asrt.target, eco: c.ach.eco, ecoA: x.eco.tx, ecoT: x.eco.pjp }); }));
    ringTop(T.ssA, T.ssT, T.inc, T.nDsr, tfAll);
    $('ringDetail').innerHTML = wrapCards(omsetHarianAllDt(ok))
      + `<section class="card"><div class="card-head"><div class="ch-t"><h2>Semua DSR</h2><p class="ch-s">${allCards.length} DSR dari ${ok.length} DT</p></div></div>${sortBar('allDsrList')}<div class="rk-list" id="allDsrList">${allCards.join('')}</div></section>`;
    applySort($('allDsrList'));
  }

  /* Omset s.d. kemarin vs omset tanggal terbaru, per DT (mode Semua DT) + total. */
  function omsetHarianAllDt(ok) {
    const rows = ok.map(r => {
      const kemarin = r.m.dsrList.reduce((s, x) => s + x.ss.omsetKemarin, 0);
      const hariIni = r.m.dsrList.reduce((s, x) => s + x.ss.omsetHariIni, 0);
      return { nama: r.d.nama, tgl: r.m.lastDay, bulan: r.m.bulan, kemarin, hariIni };
    });
    if (!rows.some(r => r.tgl !== null && r.tgl !== undefined)) return '';
    const tglSet = [...new Set(rows.map(r => r.tgl + ' ' + r.bulan))];
    const body = rows.map(r => `<tr><td>${M.esc(r.nama)}</td><td class="n">${rp(r.kemarin)}</td><td class="n">${rp(r.hariIni)}</td><td class="n">${rp(r.kemarin + r.hariIni)}</td></tr>`).join('');
    const totK = rows.reduce((s, r) => s + r.kemarin, 0), totH = rows.reduce((s, r) => s + r.hariIni, 0);
    return `<h2 style="margin-top:14px">Omset Harian</h2><p class="muted" style="font-size:13px">Omset tanggal terbaru per DT dibandingkan total s.d. sebelum tanggal itu.${tglSet.length > 1 ? ' Tanggal terbaru tidak sama antar DT: ' + tglSet.map(M.esc).join(', ') + '.' : ''}</p>
      <div class="scroll"><table><thead><tr><th>DT</th><th class="n">Omset s.d. Kemarin</th><th class="n">Omset ${tglSet.length === 1 ? M.esc(tglSet[0]) : 'Terbaru'}</th><th class="n">Total s.d. Hari Ini</th></tr></thead><tbody>${body}
      <tr class="tot"><td>Total</td><td class="n">${rp(totK)}</td><td class="n">${rp(totH)}</td><td class="n">${rp(totK + totH)}</td></tr></tbody></table></div>`;
  }

  /* Ganti banner besar yang selalu tampil: kalau tidak ada isu, sembunyikan total.
     Kalau ada, cuma tombol kecil "N isu data" di baris keterangan header (bukan di tengah halaman) — detailnya baru muncul di popup saat ditekan. */
  function showIssues(warn, note) {
    const btn = $('ringIssuesBtn'), n = warn.length + note.length;
    if (!n) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.setAttribute('aria-label', n + ' isu data, ketuk untuk lihat');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>' + n + ' isu data';
    btn.onclick = () => {
      const li = a => `<ul>${a.map(w => `<li>${M.esc(w)}</li>`).join('')}</ul>`;
      $('dataModalBody').innerHTML = (warn.length ? '<p><b>Perlu dicek:</b></p>' + li(warn) : '')
        + (note.length ? '<p style="margin-top:10px"><b>Catatan:</b></p>' + li(note) : '');
      $('dataModal').hidden = false;
    };
  }
  $('dataModalClose').addEventListener('click', () => { $('dataModal').hidden = true; });
  $('dataModal').addEventListener('click', e => { if (e.target.id === 'dataModal') $('dataModal').hidden = true; });

  $('logoutBtn').addEventListener('click', () => {
    try { localStorage.removeItem(LS_CODE); } catch {}
    window.MHBoot.cacheClear(CACHE_KEY); refreshNote(''); pendingRaw = null;
    MODEL = null; PUSAT = null; VIEW = 'all'; AUTH_CODE = '';
    $('appScreen').hidden = true;
    $('loginScreen').hidden = false;
    $('codeInput').value = '';
    $('codeInput').focus();
    $('saveHasilMsg').hidden = true; $('saveHasilMsg').textContent = '';
  });

  /* "Simpan hasil ke Sheet": kirim hasil hitung SEMUA DSR di DT yang sedang dibuka, periode aktif,
     ke tab HASIL_PERHITUNGAN. Dipakai untuk recheck manual dan sebagai riwayat aktual bulanan
     buat rekap kuartal SS bulan-bulan berikutnya. */
  $('saveHasilBtn').addEventListener('click', async () => {
    if (!MODEL) return;
    const btn = $('saveHasilBtn'), msg = $('saveHasilMsg');
    btn.disabled = true; btn.textContent = 'Menyimpan…';
    msg.hidden = false; msg.style.color = ''; msg.textContent = '';
    try {
      const dt = PUSAT ? PUSAT[VIEW].kode : undefined;
      const rows = MODEL.dsrList.map(d => M.hasilRowFor(d, M.calc(d, MODEL.rules, M.zeroSim()), MODEL.periode));
      const res = await postApi('simpanHasil', AUTH_CODE, dt, { periode: MODEL.periode, rows });
      msg.style.color = 'var(--success-text)';
      msg.textContent = `Tersimpan ke Sheet: ${res.saved} DSR untuk periode ${MODEL.periode}, ${new Date().toLocaleTimeString('id-ID')}.`;
    } catch (err) {
      msg.style.color = 'var(--bad-text)';
      msg.textContent = 'Gagal menyimpan: ' + err.message;
    } finally {
      btn.disabled = false; btn.textContent = 'Simpan hasil ke Sheet';
    }
  });

  function renderHeader() {
    $('dtName').textContent = MODEL.dt.nama || 'Monitoring Harian';
    $('dtIcon').textContent = initialsOf(MODEL.dt.nama);
    $('dtSub').textContent = [MODEL.dt.kode && ('DT ' + MODEL.dt.kode), MODEL.dt.ket, MODEL.bulan].filter(Boolean).join(' · ');
    const tgl = MODEL.lastUploadDate || MODEL.tanggalData;
    const upd = tgl ? ('Data extract per ' + tgl) : '';
    $('dtUpdated').textContent = [upd, MODEL.hkRun + '/' + MODEL.hkTotal + ' HK'].filter(Boolean).join(' · ');
    window.MHFresh.set({ info: MODEL.periodeLihat ? { lvl: 'ok', short: 'Arsip ' + MODEL.bulan, long: 'Menampilkan arsip ' + MODEL.bulan + ', angka akhir bulan itu.' } : window.MHFresh.status(tgl, { label: 'Extract DMS', libur: MODEL.libur }) });
  }
  function initialsOf(name) {
    const words = String(name || '').replace(/^(PT|CV)\.?\s+/i, '').trim().split(/\s+/).filter(Boolean);
    return (words.slice(0, 2).map(w => w[0]).join('') || 'MH').toUpperCase();
  }

  function renderDsrChips() {
    $('dsrChips').innerHTML = MODEL.dsrList.map((d, i) => `<button type="button" class="chip" data-i="${i}" aria-pressed="${i === CUR}">${M.esc(d.nama)}</button>`).join('');
    const picker = $('dsrPicker'), find = $('dsrFind');
    const buttons = [...$('dsrChips').querySelectorAll('.chip')];
    $('dsrName').textContent = MODEL.dsrList[CUR]?.nama || 'Pilih salesman';
    picker.hidden = buttons.length < 2;
    picker.open = false;
    find.value = '';
    $('dsrEmpty').hidden = true;
    find.oninput = () => {
      const q = find.value.trim().toLowerCase();
      buttons.forEach((b,i) => { b.hidden = !(b.textContent+' '+MODEL.dsrList[i].kode).toLowerCase().includes(q); });
      $('dsrEmpty').hidden = buttons.some(b => !b.hidden);
    };
    picker.ontoggle = () => {
      if (picker.open) find.focus({preventScroll:true});
      else { find.value = ''; find.oninput(); }
    };
    picker.onkeydown = e => {
      if (e.key === 'Escape') { picker.open = false; picker.querySelector('summary').focus(); }
      if (e.key === 'Enter' && e.target === find) buttons.find(b=>!b.hidden)?.click();
    };
    buttons.forEach(b => b.onclick = () => {
      CUR = +b.dataset.i;
      $('dsrName').textContent = b.textContent;
      if (picker.open) picker.querySelector('summary').focus({preventScroll:true});
      picker.open = false;
      buttons.forEach(x => x.setAttribute('aria-pressed', x === b));
      renderAll();
    });
  }

  /* tabs: hanya item menu (.side-i). Tombol lipat kelompok menu juga punya aria-controls dan bukan tab. */
  const tabs = () => [...document.querySelectorAll('#tabsNav .side-i[aria-controls]')];
  const HDR_SHORT = { 'tab-matriks': 'Matriks SKU KPI' }; /* judul header; nama halaman dulu "Low Hanging Fruit" */
  let CURTAB = null;
  let inSimulator = false;
  function openTab(t, simulator = false) {
    inSimulator = t.id === 'tab-jas' && simulator;
    CURTAB = t;
    // Semua DT (kode pusat): Simulator dan Peluang dihitung per DT, jadi minta pilih DT dulu; menunya tetap ada
    const perDt = !!PUSAT && VIEW === 'all' && t.id !== 'tab-ring', pd = $('pilihDt');
    pd.hidden = !perDt;
    if (perDt) {
      pd.innerHTML = '<div class="st-h"><h2>Pilih DT</h2><p>' + M.esc(t.textContent.trim()) + ' dihitung per DT.</p></div><div class="pd-l">' + PUSAT.map((d, i) => '<button type="button" data-pd="' + i + '"' + (d.model ? '' : ' disabled') + '><span>' + M.esc(d.nama || d.kode) + (d.model ? '' : ' (gagal dimuat)') + '</span><svg class="rk-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>').join('') + '</div>';
      pd.querySelectorAll('[data-pd]').forEach(b => { b.onclick = () => document.querySelector('#dtChips .chip[data-k="' + b.dataset.pd + '"]').click(); });
    }
    tabs().forEach(b => {
      const on = b === t;
      if (on) { b.setAttribute('aria-current', 'page'); $('greetBig').textContent = HDR_SHORT[b.id] || b.textContent.trim(); } else b.removeAttribute('aria-current');
      document.getElementById(b.getAttribute('aria-controls')).hidden = !on || perDt;
    });
    $('p-sim').hidden = !inSimulator || perDt;
    if (inSimulator && !perDt) {
      $('p-jas').hidden = true;
      $('greetBig').textContent = 'Simulator insentif';
    }
    if (t.id !== 'tab-lap') { const sd = $('dsrSec'); if (sd) sd.hidden = t.id === 'tab-matriks'; }   // Matriks SKU KPI memuat semua salesman, jadi pilihan salesman tidak dipakai   // Laporan menyembunyikan pilihan salesman untuk jenis laporan semua salesman
    $('akunCard').hidden = t.id !== 'tab-ring';   // Akun dan data (Simpan hasil ke Sheet, pasang aplikasi) hanya di Ringkasan
    renderJasper(); renderLap(); renderKunj(); renderMatriks(); fabPaint();
  }
  /* Pintasan melayang kanan bawah: ketuk tombol, kartu tipis transparan muncul, latar meredup. Isi: Kunjungan Toko, Ringkasan, Jasper Saya, Laporan. */
  function fabPaint() {
    const f = $('qnFab'); if (!f) return;
    let ada = 0;
    document.querySelectorAll('#qnCard .qn-i').forEach(b => {
      const t = $(b.dataset.qn), ok = b.dataset.brief !== undefined || (!!t && !t.hidden && !(t.closest('[hidden]')));
      b.hidden = !ok; if (ok) ada++;
      if (CURTAB && CURTAB.id === b.dataset.qn) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    f.hidden = ada < 2; document.body.classList.toggle('fab-on', !f.hidden);
    if (f.hidden) qnTutup();
  }
  function qnBuka() { $('qnCard').style.top = Math.ceil($('qnFab').getBoundingClientRect().bottom+8)+'px'; $('qnCard').hidden = false; $('qnScrim').hidden = false; $('qnFab').setAttribute('aria-expanded', 'true'); document.body.classList.add('qn-open'); const c = $('qnCard').querySelector('.qn-i:not([hidden])'); if (c) c.focus(); }
  function qnTutup() { const c = $('qnCard'); if (!c || c.hidden) return; c.hidden = true; $('qnScrim').hidden = true; $('qnFab').setAttribute('aria-expanded', 'false'); document.body.classList.remove('qn-open'); }
  document.addEventListener('click', e => {
    if (e.target.closest('#qnFab')) { $('qnCard').hidden ? qnBuka() : (qnTutup(), $('qnFab').focus()); return; }
    if (e.target.closest('#qnScrim')) { qnTutup(); return; }
    const i = e.target.closest('#qnCard .qn-i'); if (i && i.dataset.brief !== undefined) { qnTutup(); return; }   // Brief Jasper dibuka oleh nav.js
    if (i) { qnTutup(); openTab($(i.dataset.qn)); window.scrollTo(0, 0); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('qnCard') && !$('qnCard').hidden) { qnTutup(); $('qnFab').focus(); } });
  document.addEventListener('click', e => { const t = e.target.closest('#tabsNav .side-i[aria-controls]'); if (t) openTab(t); });
  $('backJas').onclick = () => {
    openTab($('tab-jas'));
    $('p-jas').querySelector('[data-ke="manual"]')?.focus();
  };
  {
    const hash = location.hash.slice(1), sim = ['sim','fruit'].includes(hash);
    const tab = $('tab-' + (sim ? 'jas' : hash));
    if (tab && tab.getAttribute('aria-controls')) openTab(tab, sim);
  }

  function renderAll() { fabPaint(); renderRingkasan(); renderFruit(); renderSimulator(); renderJasper(); renderLap(); renderKunj(); renderMatriks(); }
  function renderMatriks() {
    if (!CURTAB || CURTAB.id !== 'tab-matriks' || !MODEL || (PUSAT && VIEW === 'all') || !window.MHMatriksUi) return;
    window.MHMatriksUi.render($('p-matriks'), { M, model: MODEL, toast });
  }
  function renderKunj() {
    if (!CURTAB || CURTAB.id !== 'tab-kunj' || !MODEL || (PUSAT && VIEW === 'all') || !window.MHKunj) return;
    window.MHKunj.render($('p-kunj'), { M, model: MODEL, d: () => MODEL.dsrList[CUR], todo: {
      kode: AUTH_CODE,
      kirim: rows => postApi('simpanTodo', AUTH_CODE, MODEL.dt.kode, { rows }),
      ambil: () => postApi('muatTodo', AUTH_CODE, MODEL.dt.kode, {}).then(r => r.rows || []),
      kirimFoto: rec => fotoApi('unggahPajangan', rec),
      ambilFoto: () => fotoApi('muatPajangan', {}).then(r => r.rows || []),
    }, p6: {
      /* Penilaian 6P oleh akun DT (DSS, OM): server foto, kode toko Outlet Master. Pusat dan salesman tidak memakainya. */
      aktif: !PUSAT && !MODEL.sales && !!((window.APP_CONFIG && window.APP_CONFIG.FOTO_URL) || ''),
      muat: tgl => fotoApi('muatP6', { tgl: tgl || '', kunci: Array.from(new Set([].concat(...Object.values(MODEL.bpKunciPeta || {})))) }),
      kirim: body => fotoApi('simpanPenilaian', body),
      tugas: body => fotoApi('buatTugas', body),
    } });
  }
  function renderLap() {
    if (!CURTAB || CURTAB.id !== 'tab-lap' || !MODEL || (PUSAT && VIEW === 'all')) return;
    let code = ''; try { code = localStorage.getItem(LS_CODE) || ''; } catch (e) { /* mode privat */ }
    window.MHLap.render($('p-lap'), { model: MODEL, d: () => MODEL.dsrList[CUR], code: code || $('codeInput').value.trim(), toast });
  }
  function renderJasper() {
    if (!CURTAB || CURTAB.id !== 'tab-jas' || !MODEL || (PUSAT && VIEW === 'all')) return;
    let code = ''; try { code = localStorage.getItem(LS_CODE) || ''; } catch (e) { /* mode privat */ }
    window.MHJasper.render($('p-jas'), { M, model: MODEL, d: () => MODEL.dsrList[CUR], code: code || $('codeInput').value.trim(), arsip: async per => {
      const url = new URL(apiUrl(code || AUTH_CODE, MODEL.dt.kode));
      url.searchParams.set('periode',per);
      const res = await fetch(url), raw = await res.json();
      if (!res.ok || raw.periodeLihat !== per || raw.dt?.kode !== MODEL.dt.kode) throw Error('Arsip tidak cocok');
      return M.buildModel(raw);
    }, coba: plan => {
      const s = SIM[CUR];
      if (!sebelumPrioritas.has(s)) sebelumPrioritas.set(s, { ...s, picks: new Set(s.picks) });
      Object.assign(s, plan);
      renderSimulator();
    }, buka: id => { const sim = ['sim','manual','fruit'].includes(id);
      openTab($('tab-' + (sim ? 'jas' : id)), sim);
      if (id === 'fruit') $('simStores').scrollIntoView({block:'center'});
      else window.scrollTo(0, 0); }, toast });
  }

  /* RINGKASAN */
  function renderTrend(d) {
    const days = (d.harian || []).slice(-7);
    const chart = $('trendChart');
    chart.replaceChildren();
    if (!days.length) { chart.textContent = 'Belum ada transaksi bertanggal.'; return; }
    const values = days.map(x => x.nilai);
    const high = Math.max(0, ...values), low = Math.min(0, ...values);
    const raw = (high - low || 4) / 4;
    const unit = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].find(n => n * unit >= raw) * unit;
    const min = Math.floor(low / step), max = Math.ceil(high / step) || (min ? 0 : 1);
    const pos = n => 100 * (n / step - min) / (max - min);
    const ticks = Array.from({length:max-min+1}, (_,i) => min+i);
    chart.innerHTML = `<div class="trend-caption">${M.esc(d.nama)} · ${M.esc(MODEL.bulan)}</div>
      <div class="trend-plot">${ticks.map(n => `<div class="trend-line" style="bottom:${pos(n*step)}%"><span>${n ? rp(n*step) : 'Rp 0'}</span></div>`).join('')}
      ${days.map(({day,nilai}) => `<button type="button" aria-label="Tanggal ${day}, ${rpFullLocal(nilai)}" aria-pressed="false">
        <i style="bottom:${pos(Math.min(0,nilai))}%;height:${Math.abs(pos(nilai)-pos(0))}%"></i><span>${day}</span></button>`).join('')}</div>
      <output></output>`;
    const buttons = chart.querySelectorAll('button');
    buttons.forEach((b,i) => b.onclick = () => {
      buttons.forEach(btn => btn.setAttribute('aria-pressed',String(btn === b)));
      chart.querySelector('output').textContent = 'Tanggal ' + days[i].day + ' · ' + rpFullLocal(days[i].nilai);
    });
    buttons[buttons.length-1].click();
  }

  function renderRingkasan() {
    const calcs = MODEL.dsrList.map(d => M.calc(d, MODEL.rules, M.zeroSim()));
    /* Total DT: akun salesman hanya menerima barisnya sendiri, jadi totalnya datang dari server (MODEL.dtTotal). Selain itu dijumlah dari semua DSR. */
    const dt = MODEL.dtTotal, sumD = f => MODEL.dsrList.reduce((s, d) => s + f(d), 0);
    const ssT = dt ? dt.ss.target : sumD(d => d.ss.target), ssA = dt ? dt.ss.aktual : sumD(d => d.ss.aktual);
    const asT = dt ? dt.asrt.target : sumD(d => d.asrt.target), asA = dt ? dt.asrt.aktual : sumD(d => d.asrt.aktual);
    const ecoP = dt ? dt.eco.pjp : sumD(d => d.eco.pjp), ecoT = dt ? dt.eco.tx : sumD(d => d.eco.tx);
    const nDsr = dt ? dt.n : MODEL.dsrList.length, buT = b => dt ? dt.ss.bu[b] || { t: 0, a: 0 } : { t: sumD(d => d.ss.bu[b].t), a: sumD(d => d.ss.bu[b].a) };
    const incT = calcs.reduce((s, c) => s + c.total, 0);
    const achOf = (a, t) => t ? a / t : NaN;
    const tfDt = MODEL.hkTotal ? MODEL.hkRun / MODEL.hkTotal : NaN;
    /* Total DT: dasar perhitungan insentif DSS (supervisor), dilihat dari pencapaian total sales-nya, bukan per DSR. */
    $('tOverview').innerHTML = MODEL.dsrList.map((d, i) => { const c = calcs[i];
        return dsrCard({ overview: true, nama: d.nama, band: c.band, tf: tfDt, cur: i === CUR, attr: ` data-i="${i}" role="button" tabindex="0"`, sub: `Skor ${Math.round(c.score)} · insentif ${rpFullLocal(c.total)}`,
          ss: c.ach.ss, ssA: d.ss.aktual, ssT: d.ss.target, ssBu: buRows(d.ss.bu), as: c.ach.asrt, asA: d.asrt.aktual, asT: d.asrt.target, eco: c.ach.eco, ecoA: d.eco.tx, ecoT: d.eco.pjp }); }).join('')
      + dsrCard({ overview: true, nama: 'Total DT', pin: true, tf: tfDt, sub: dt ? `${nDsr} DSR di DT ini` : `${nDsr} DSR · insentif ${rpFullLocal(incT)}`, tagHtml: '<span class="tag a">DSS</span>', ss: achOf(ssA, ssT), ssA, ssT, ssBu: buRows(Object.fromEntries(M.BU.map(b => [b, buT(b)]))), as: achOf(asA, asT), asA, asT, eco: achOf(ecoT, ecoP), ecoA: ecoT, ecoT: ecoP });
    document.querySelectorAll('#tOverview [data-i]').forEach(b => { const go = () => { $('dsrChips').querySelector('[data-i="'+b.dataset.i+'"]')?.click(); }; b.onclick = e => { if (!e.target.closest('.rp-more')) go(); }; b.onkeydown = e => { if (e.key === 'Enter' && !e.target.closest('.rp-more')) go(); }; });
    applySort($('tOverview'));

    showIssues(MODEL.warn, MODEL.note);

    /* Kartu ringkas Total DT, buat DSS lihat pencapaian total sales-nya sendiri (dasar insentif DSS). */
    /* Akun salesman: angka utama = capaian salesman itu sendiri; total DT ada di kartu Total DT di bawahnya. */
    if (dt) { const i = Math.max(0, Math.min(CUR, MODEL.dsrList.length - 1)), d = MODEL.dsrList[i]; ringTop(d.ss.aktual, d.ss.target, calcs[i].total, 1, tfDt, true); }
    else ringTop(ssA, ssT, incT, nDsr, MODEL.hkTotal ? MODEL.hkRun / MODEL.hkTotal : NaN, false);
    const ot = $('ovTitleTxt'); if (ot) ot.textContent = dt ? 'Posisi Anda dan Total DT' : 'Semua DSR';

    const d = MODEL.dsrList[CUR], base = M.calc(d, MODEL.rules, M.zeroSim());
    renderTrend(d);
    $('ringDetail').innerHTML = wrapCards(omsetHarianTable(MODEL.dsrList, MODEL.lastDay, MODEL.bulan)
      + `<h2>${M.esc(d.nama)}: insentif</h2>` + breakdownTable(d, base, base)
      + (d.skuPaid.length ? '<details><summary style="padding:14px 0;cursor:pointer">Ekspor insentif SKU</summary><div class="muted">Semua toko · CSV</div><div id="skuExports"></div></details>' : '') + detailTables(d));
    const box = $('skuExports');
    if (!box) return;
    for (const onlySoq of [true, false]) {
      const rows = d.skuPaid.filter(x => !onlySoq || (!x.sekali && !x.tanpaSoq));
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'btn plain'; button.disabled = !rows.length;
      button.style.cssText = 'width:100%;margin-top:8px;white-space:normal';
      button.textContent = (onlySoq ? 'SOQ tercapai' : 'Semua insentif SKU') + ' · ' + M.rpFull(rows.reduce((a,x) => a + x.rp, 0));
      button.onclick = () => {
        const a = document.createElement('a');
        a.download = ['Jasper', onlySoq ? 'SOQ' : 'SKU', MODEL.dt.kode, d.kode, MODEL.periode].join('-') + '.csv';
        a.href = URL.createObjectURL(new Blob(['\uFEFF', M.skuCsv(MODEL,d,onlySoq)], { type:'text/csv;charset=utf-8' }));
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      };
      box.appendChild(button);
    }
  }

  /* Omset s.d. kemarin vs omset tanggal terbaru di DMS_EXTRACT, per DSR + total. */
  function omsetHarianTable(dsrList, lastDay, bulan) {
    if (lastDay === null || lastDay === undefined) return '';
    const tglLabel = lastDay + ' ' + (bulan || '');
    const rows = dsrList.map(d => `<tr><td>${M.esc(d.nama)}</td><td class="n">${rp(d.ss.omsetKemarin)}</td><td class="n">${rp(d.ss.omsetHariIni)}</td><td class="n">${rp(d.ss.aktual)}</td></tr>`).join('');
    const dt = MODEL.dtTotal && MODEL.dtTotal.ss.kemarin !== undefined ? MODEL.dtTotal.ss : null;   // akun salesman: baris Total = seluruh DT dari server
    const totKemarin = dt ? dt.kemarin : dsrList.reduce((s, d) => s + d.ss.omsetKemarin, 0), totHariIni = dt ? dt.hariIni : dsrList.reduce((s, d) => s + d.ss.omsetHariIni, 0);
    return `<h2>Omset Harian</h2><p class="muted" style="font-size:13px">Omset tanggal terbaru di DMS_EXTRACT (${M.esc(tglLabel)}) dibandingkan total s.d. sebelum tanggal itu.</p>
      <div class="scroll"><table><thead><tr><th>DSR</th><th class="n">Omset s.d. Kemarin</th><th class="n">Omset ${M.esc(tglLabel)}</th><th class="n">Total s.d. Hari Ini</th></tr></thead><tbody>${rows}
      <tr class="tot"><td>${dt ? 'Total DT' : 'Total'}</td><td class="n">${rp(totKemarin)}</td><td class="n">${rp(totHariIni)}</td><td class="n">${rp(totKemarin + totHariIni)}</td></tr></tbody></table></div>`;
  }

  /* Rincian pencapaian per DSR: SS per BU, assortment, toko, norms SKU */
  function belanjaMingguan(d) {
    const K = window.MHKunjCalc, ym = MODEL.periode, cut = MODEL.lastUploadDate;
    if (!K || !cut || !ym || !d.toko.length) return null;
    const weeks = K.weeksOfMonth(ym), sales = new Map();
    for (const t of d.transaksi) {
      if (t.iso.slice(0,7) !== ym || t.iso > cut) continue;
      if (!sales.has(t.o)) sales.set(t.o, new Map());
      const amounts = sales.get(t.o), w = K.isoWeek(t.iso);
      amounts.set(w, (amounts.get(w) || 0) + t.g);
    }
    const rows = d.toko.map(o => {
      const cells = weeks.map(({w,from,to,kerja},i) => {
        const net = sales.get(o.kode)?.get(w) || 0;
        const state = net > 0 ? 'ok' : !kerja || from > cut ? 'lib' : to > cut ? 'bad' : 'abs';
        const span = +from.slice(-2) + (from === to ? '' : '–' + +to.slice(-2));
        const value = from > cut ? 'Belum tiba' : net ? rpFullLocal(net) : !kerja ? 'Libur' : state === 'bad' ? 'Belum order' : 'Tidak order';
        return {state,span,value,label:'W'+(i+1)};
      });
      return {o,cells,n:cells.filter(c=>c.state==='ok').length,gap:cells.filter(c=>c.state==='abs').length};
    }).sort((a,b)=>b.gap-a.gap || a.n-b.n || String(a.o.nama).localeCompare(String(b.o.nama)));
    const tx = rows.filter(r=>r.o.omset>0);
    const count = n=>tx.filter(r=>n===3 ? r.n>=3 : r.n===n).length;
    const html = `<div class="shopweek" style="--weeks:${weeks.length}">
      <h3>Belanja per minggu</h3>
      <div class="shopweek-key"><span><i class="hd-c ok"></i>Order</span><span><i class="hd-c abs"></i>Kosong</span><span><i class="hd-c bad"></i>Belum order</span></div>
      <div class="shopweek-axis"><span>${M.esc(MODEL.bulan)}</span>${weeks.map((_,i)=>'<span>W'+(i+1)+'</span>').join('')}</div>
      ${rows.map(({o,cells,n})=>`<details><summary><span>${M.esc(o.nama || o.kode)}</span>
        ${cells.map(c=>`<i class="hd-c ${c.state}" aria-label="${c.label} ${c.value}"></i>`).join('')}</summary>
        <div class="shopweek-meta">${M.esc(o.kode)} · ${n} minggu belanja</div>
        ${cells.map(c=>`<div class="shopweek-info"><i class="hd-c ${c.state}"></i>${c.label} · ${c.span}<span>${c.value}</span></div>`).join('')}
      </details>`).join('')}</div>`;
    return {html, count};
  }

  function detailTables(d) {
    const tf = MODEL.hkTotal ? MODEL.hkRun / MODEL.hkTotal : 0;
    const ssRows = M.BU.filter(b => d.ss.bu[b].t || d.ss.bu[b].a).map(b => {
      const x = d.ss.bu[b], gap = Math.max(0, x.t - x.a);
      return `<tr><td>${M.BU_LONG[b]}</td><td class="n">${rp(x.t)}</td><td class="n">${rp(x.a)}</td><td class="n">${barCell(x.t ? x.a / x.t : NaN)}</td><td class="n">${rp(gap)}</td><td class="n">${MODEL.hkLeft ? rp(gap / MODEL.hkLeft) : '–'}</td></tr>`;
    }).join('');
    const gapTot = Math.max(0, d.ss.target - d.ss.aktual);
    const ss = `<h2 style="margin-top:14px">Secondary Sales</h2><p class="muted" style="font-size:13px">Timegone ${pct(tf)} · SS tanggal 1-15: ${rp(d.ss.mid)}</p>
      <div class="scroll"><table><thead><tr><th>BU</th><th class="n">Target</th><th class="n">Aktual</th><th class="n">Capaian</th><th class="n">Kurang</th><th class="n">Per hari sisa</th></tr></thead><tbody>${ssRows}
      <tr class="tot"><td>Total</td><td class="n">${rp(d.ss.target)}</td><td class="n">${rp(d.ss.aktual)}</td><td class="n">${barCell(d.ss.target ? d.ss.aktual / d.ss.target : NaN)}</td><td class="n">${rp(gapTot)}</td><td class="n">${MODEL.hkLeft ? rp(gapTot / MODEL.hkLeft) : '–'}</td></tr></tbody></table></div>`
      + kuartalTable(d);
    const a = d.asrt;
    const asrt = `<h2 style="margin-top:14px">Assortment (NGDMS)</h2>` + (a.ada
      ? `<div class="scroll"><table><thead><tr><th>Bagian</th><th class="n">Target</th><th class="n">Achieved</th><th class="n">Capaian</th></tr></thead><tbody>
        <tr><td>E2E</td><td class="n">${idn1.format(a.e2eT)}</td><td class="n">${idn1.format(a.e2eA)}</td><td class="n">${barCell(a.e2eT ? a.e2eA / a.e2eT : NaN)}</td></tr>
        <tr><td>E2S</td><td class="n">${idn1.format(a.e2sT)}</td><td class="n">${idn1.format(a.e2sA)}</td><td class="n">${barCell(a.e2sT ? a.e2sA / a.e2sT : NaN)}</td></tr>
        <tr class="tot"><td>Total</td><td class="n">${idn1.format(a.target)}</td><td class="n">${idn1.format(a.aktual)}</td><td class="n">${barCell(a.target ? a.aktual / a.target : NaN)}</td></tr></tbody></table></div>
        <p class="muted" style="font-size:12px">Report NGDMS ${M.esc(MODEL.ngdmsTanggal || '')}${a.ref ? ` · Target assortment di tab TARGET: ${idn.format(a.ref)} lines (referensi)` : ''}</p>`
      : `<p class="muted" style="font-size:13px">${M.esc(d.nama)} tidak ada di report NGDMS.</p>`);
    const q = d.sku.iq, r = (x, lbl) => `<tr><td>${lbl}</td><td class="n">${idn.format(x.ach)}</td><td class="n">${idn.format(x.tot)}</td><td class="n">${barCell(x.tot ? x.ach / x.tot : NaN)}</td></tr>`;
    const norms = `<h2 style="margin-top:14px">Norms SKU dan SKU Fokus</h2><div class="scroll"><table><thead><tr><th>Kelompok</th><th class="n">Tercapai</th><th class="n">Target</th><th class="n">Capaian</th></tr></thead><tbody>
      ${r(q.pastiLaku, 'Pasti Laku (Everbilled + Redlines)')}${r(q.pastiUntung, 'Pasti Untung (Width + NPD)')}${r(q.npdReg, 'NPD Regular')}${r(q.bigBets, 'NPD Thematic (Big Bets)')}${r(q.fokus, 'SKU Fokus')}</tbody></table></div>`;
    const weekly = belanjaMingguan(d);
    const toko = `<h2 style="margin-top:14px">Toko</h2><div class="kpis">
      <div class="kpi"><div class="l">ECO</div><div class="v">${d.eco.tx} / ${d.eco.pjp}</div><div class="s">${pct(d.eco.pjp ? d.eco.tx / d.eco.pjp : NaN)} toko transaksi</div></div>
      <div class="kpi"><div class="l">Billed Productive</div><div class="v">${d.bp.aktual} / ${d.bp.target}</div><div class="s">${pct(d.bp.target ? d.bp.aktual / d.bp.target : NaN)}</div></div>
      <div class="kpi"><div class="l">Frekuensi belanja</div><div class="v">${weekly ? [3,2,1].map(weekly.count).join(' · ') : '—'}</div><div class="s">≥3 minggu · 2 minggu · 1 minggu</div></div></div>${weekly?.html || ''}`;
    return ss + asrt + toko + norms;
  }

  /* Rekap SS 3 bulan berjalan (penyetaraan kuartal). Rekap tampilan saja, tidak mengubah cara
     hitung insentif bulanan. Bulan yang aktualnya belum pernah "Simpan hasil ke Sheet" tampil
     terang-terangan sebagai "belum disimpan", supaya tidak salah dibaca sebagai Rp 0. */
  function kuartalTable(d) {
    const kt = d.kuartal, R = kuartalRingkas(kt, MODEL.rules, MODEL.hkLeft, d.kode);
    const selCell = v => v == null ? '<span class="muted">–</span>' : v === 0 ? 'Rp 0' : `<span style="color:var(${v > 0 ? '--success' : '--bad'})">${v > 0 ? '+' : '-'}${rp(Math.abs(v))}</span>`;
    const rows = kt.bulan.map((b, i) => {
      const belum = b.aktual == null;
      const aktCell = belum ? '<span class="muted">belum disimpan</span>' : rp(b.aktual);
      const achCell = belum ? '<span class="muted">–</span>' : barCell(b.target ? b.aktual / b.target : NaN);
      return `<tr><td>${M.esc(b.bulan)}</td><td class="n">${rp(b.target)}</td><td class="n">${aktCell}</td><td class="n">${selCell(R.selisih[i])}</td><td class="n">${achCell}</td></tr>`;
    }).join('');
    const totAktCell = kt.lengkap ? rp(kt.totalAktual) : '<span class="muted">menunggu bulan yang belum disimpan</span>';
    const totAchCell = kt.lengkap ? barCell(kt.totalTarget ? kt.totalAktual / kt.totalTarget : NaN) : '<span class="muted">–</span>';
    const nmBawah = R.bulanBawah.map(i => kt.bulan[i].bulan.split(' ')[0]).join(', ');
    const kejar = R.perlu == null ? ['Perlu dikejar', '–', 'menunggu bulan yang belum disimpan']
      : R.lolos ? ['Perlu dikejar', 'Rp 0', `sudah di atas ${pct(PENYETARAAN_MIN)}, lebih ${rp(kt.totalAktual - PENYETARAAN_MIN * kt.totalTarget)} dari batas`]
        : ['Perlu dikejar', rp(R.perlu), `agar total mencapai ${pct(PENYETARAAN_MIN)}${R.perHari != null ? ' · ' + rp(R.perHari) + ' per hari sisa' : ''}`];
    const ins = R.insentif == null ? ['Insentif penyetaraan', '–', 'komponen SS total atau batas bawah belum ada di tab KPI, atau ada bulan yang belum disimpan']
      : R.lolos ? ['Insentif penyetaraan', rp(R.insentif), R.bulanBawah.length ? `batas bawah SS untuk bulan di bawah batas bawah: ${nmBawah}` : 'semua bulan sudah di atas batas bawah, tidak ada yang disetarakan']
        : ['Insentif penyetaraan', 'Rp 0', R.potensi ? `${rp(R.potensi)} bila total kuartal mencapai ${pct(PENYETARAAN_MIN)} (bulan ${nmBawah})` : 'belum lolos syarat'];
    const kpi = a => `<div class="kpi"><div class="l">${a[0]}</div><div class="v">${a[1]}</div><div class="s">${M.esc(a[2])}</div></div>`;
    return `<h2 style="margin-top:14px">Rekap SS 3 Bulan (Penyetaraan Kuartal)</h2>
      <p class="muted" style="font-size:13px">Penyetaraan hanya membayar batas bawah SS, untuk bulan yang tidak mencapai batas bawah. Syarat: total SS 3 bulan minimal ${pct(PENYETARAAN_MIN)} dan hygiene lolos setiap bulan (hygiene dicek terpisah). Rekap untuk dicek, tidak mengubah tier insentif bulanan. Bulan berjalan dihitung live dari DMS_EXTRACT; bulan sebelumnya diambil dari tab HASIL_PERHITUNGAN (klik "Simpan hasil ke Sheet" di akhir tiap bulan supaya tersimpan).</p>
      <div class="scroll"><table><thead><tr><th>Bulan</th><th class="n">Target</th><th class="n">Aktual</th><th class="n">Selisih</th><th class="n">Capaian</th></tr></thead><tbody>${rows}
      <tr class="tot"><td>Total kuartal</td><td class="n">${rp(kt.totalTarget)}</td><td class="n">${totAktCell}</td><td class="n">${selCell(R.selisihTotal)}</td><td class="n">${totAchCell}</td></tr></tbody></table></div>
      <div class="kpis">${kpi(kejar)}${kpi(ins)}</div>`;
  }
  function barCell(ach) {
    const v = isFinite(ach) ? Math.max(0, Math.min(1, ach)) : 0;
    const color = ach >= 1 ? 'var(--signal-ok)' : ach >= .8 ? 'var(--signal-warn)' : 'var(--signal-bad)';
    return `<div class="prow"><span class="pct">${pct(ach)}</span><div class="ptrack"><span class="pfill" style="width:${(v * 100).toFixed(0)}%;background:${color}"></span></div></div>`;
  }
  function breakdownTable(d, base, cur) {
    const rows = cur.parts.map((p, i) => {
      const diff = p.pay - base.parts[i].pay;
      return `<tr><td>${M.esc(p.nama)}</td><td class="n">${barCell(p.ach)}</td><td>${M.TL[p.tier]}</td><td class="n">${rpFullLocal(p.pay)}</td><td class="n">${diff > 0 ? '+' + rpFullLocal(diff) : '–'}</td></tr>`;
    }).join('')
      + `<tr><td>Add Incentive (SSV)</td><td class="n">${pct(cur.ach.ss)}</td><td>${cur.addInc ? 'CAPAI' : 'BELUM'}</td><td class="n">${rpFullLocal(cur.addInc)}</td><td class="n">${cur.addInc > base.addInc ? '+' + rpFullLocal(cur.addInc - base.addInc) : '–'}</td></tr>`
      + `<tr><td>SKU Distribution</td><td class="n">–</td><td>${d.sku.fokus + d.sku.npd + d.sku.bb} SKU</td><td class="n">${rpFullLocal(cur.sku)}</td><td class="n">${cur.sku > base.sku ? '+' + rpFullLocal(cur.sku - base.sku) : '–'}</td></tr>`
      + `<tr class="tot"><td>Total</td><td></td><td></td><td class="n">${rpFullLocal(cur.total)}</td><td class="n">${cur.total > base.total ? '+' + rpFullLocal(cur.total - base.total) : '–'}</td></tr>`;
    return `<div class="scroll"><table><thead><tr><th>Bagian</th><th class="n">Capaian</th><th>Tier</th><th class="n">Insentif</th><th class="n">Tambahan</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function rpFullLocal(v) { return M.rpFull(v); }

  /* SIMULATOR */
  function maxFor(d, id) {
    const steps = M.stepsOf(d, MODEL.rules, MODEL.hkLeft).filter(x => x.id === id).map(x => x.need);
    if (id === 'ss') return Math.max(5000000, Math.ceil((1.15 * d.ss.target - d.ss.aktual) / 1e6) * 1e6, ...steps, 1);
    if (id === 'asrt') return Math.max(10, Math.ceil(0.25 * d.asrt.target), ...steps, 1);
    return Math.max(0, d.eco.pjp - d.eco.tx);
  }
  function renderSimulator() {
    const d = MODEL.dsrList[CUR], s = SIM[CUR];
    const ssMax = maxFor(d, 'ss'), asMax = maxFor(d, 'asrt'), ecMax = maxFor(d, 'eco');
    s.ss = Math.min(s.ss, ssMax); s.asrt = Math.min(s.asrt, asMax); s.eco = Math.min(s.eco, ecMax);
    $('simControls').innerHTML = `
      <div class="ctl"><div class="row"><label for="cSs">Penjualan</label><output id="oSs">${rp(s.ss)}</output></div>
        <input type="range" id="cSs" min="0" max="${ssMax}" step="1" value="${s.ss}"><div class="hint" id="hSs"></div></div>
      <div class="ctl"><div class="row"><label for="cAs">Assortment</label><output id="oAs">${idn.format(s.asrt)} lines</output></div>
        <input type="range" id="cAs" min="0" max="${asMax}" step="1" value="${s.asrt}"><div class="hint" id="hAs"></div></div>
      <div class="ctl"><div class="row"><label for="cEc">Toko baru transaksi (ECO)</label><output id="oEc">${idn.format(s.eco)} toko</output></div>
        <input type="range" id="cEc" min="0" max="${ecMax}" step="1" value="${s.eco}"><div class="hint" id="hEc"></div></div>`;
    $('cEc').disabled = ecMax === 0;
    $('simActions').innerHTML = (sebelumPrioritas.has(s) ? '<button type="button" class="btn plain" id="simUndo">Pulihkan simulasi sebelumnya</button>' : '') +
      '<button type="button" class="btn plain" id="simClear">Kembali ke angka aktual</button>';
    if ($('simUndo')) $('simUndo').onclick = () => {
      Object.assign(s, sebelumPrioritas.get(s));
      sebelumPrioritas.delete(s);
      renderSimulator();
    };
    $('simClear').onclick = () => { Object.assign(s, M.zeroSim()); renderSimulator(); };
    // Pertahankan langkah tombol panah Rp500 ribu tanpa membulatkan target otomatis.
    $('cSs').onkeydown = e => {
      const arah = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!arah) return;
      e.preventDefault();
      e.target.value = s.ss + arah * 500000;
      e.target.dispatchEvent(new Event('input'));
    };
    $('cSs').oninput = e => { s.ss = +e.target.value; paintSim(); };
    $('cAs').oninput = e => { s.asrt = +e.target.value; paintSim(); };
    $('cEc').oninput = e => { s.eco = +e.target.value; paintSim(); };
    paintSim();
  }
  function paintSim() {
    const d = MODEL.dsrList[CUR], s = SIM[CUR], base = M.calc(d, MODEL.rules, M.zeroSim()), sim = M.calc(d, MODEL.rules, s), diff = sim.total - base.total;
    $('oSs').textContent = rpFullLocal(s.ss); $('oAs').textContent = idn.format(s.asrt) + ' lines'; $('oEc').textContent = idn.format(s.eco) + ' toko';
    $('hSs').textContent = `Simulasi ${rp(d.ss.aktual + s.ss)} dari ${rp(d.ss.target)} (${pct(sim.ach.ss)})${s.ss && MODEL.hkLeft && !MODEL.periodeLihat ? `, sekitar ${rp(s.ss / MODEL.hkLeft)} per hari` : ''}`;
    $('hAs').textContent = `Simulasi ${idn1.format(d.asrt.aktual + s.asrt)} dari ${idn1.format(d.asrt.target)} lines (${pct(sim.ach.asrt)})`;
    $('hEc').textContent = `Transaksi jadi ${Math.min(d.eco.pjp, d.eco.tx + s.eco)} dari ${d.eco.pjp} toko PJP (${pct(sim.ach.eco)})`;
    const delta = (diff > 0 ? '+' : '') + rpFullLocal(diff);
    $('simKpis').innerHTML = `
      <div>Estimasi insentif · ${M.esc(d.nama)}<b>${rpFullLocal(sim.total)}</b>
        <small>Skor ${Math.round(base.score)} → ${Math.round(sim.score)} · ${M.esc(sim.band)} · Hijau mulai ${MODEL.rules.band.green}</small></div>
      <div>Aktual<b>${rpFullLocal(base.total)}</b></div>
      <div>Selisih<b class="${diff > 0 ? 'sim-up' : diff < 0 ? 'sim-down' : ''}">${diff ? delta : 'Rp 0'}</b>${diff ? '' : '<small>Sama dengan sekarang</small>'}</div>`;
    $('simBreak').innerHTML = wrapCards('<h2>Rincian insentif simulasi</h2>' + breakdownTable(d, base, sim));
    document.querySelectorAll('#steps .btn').forEach(b => { const on = s[b.dataset.id] === +b.dataset.need; b.setAttribute('aria-pressed', on); b.textContent = on ? 'Batal' : 'Coba'; });
    document.querySelectorAll('#tLines input[type=checkbox]').forEach(c => { c.checked = s.picks.has(+c.dataset.i); });
  }

  /* LOW HANGING FRUIT */
  function renderFruit() {
    const d = MODEL.dsrList[CUR], s = SIM[CUR];
    const steps = [];
    for (const x of M.stepsOf(d, MODEL.rules, MODEL.hkLeft)) {
      const title = x.comp + ' · ' + x.name;
      const match = steps.find(row => row.id === x.id && row.need === x.need);
      if (match) match.title += ' / ' + title;
      else steps.push({ ...x, title });
    }
    $('steps').innerHTML = steps.length
      ? steps.map(x => `<div class="step"><div><h4>${M.esc(x.title)}</h4><p>Tambah ${x.id === 'ss' ? rpFullLocal(x.need) : x.text}${x.perDay && !MODEL.periodeLihat ? ` · ${rp(x.perDay)}/hari` : ''}</p></div><strong>+${rpFullLocal(x.gain)}</strong><button type="button" class="btn plain" data-id="${x.id}" data-need="${x.need}" aria-pressed="false">Coba</button></div>`).join('')
      : `<div class="empty"><div class="t">Tidak ada rekomendasi tambahan</div><p>Tidak ada tier yang bisa menambah insentif untuk ${M.esc(d.nama)} saat ini.</p></div>`;
    document.querySelectorAll('#steps .btn').forEach(b => b.onclick = () => {
      const id = b.dataset.id, need = +b.dataset.need;
      s[id] = s[id] === need ? 0 : need;
      const inputId = { ss: 'cSs', asrt: 'cAs', eco: 'cEc' }[id];
      const el = $(inputId); if (el) el.value = s[id];
      paintSim();
    });

    renderSimLines(d,s);
    BELUM.q = ''; $('belumQ').value = ''; renderBelum();
  }

  function renderSimLines(d,s,limit=40) {
    const more = $('simMoreLines');
    more.hidden = d.lines.length <= limit;
    if (!more.hidden) {
      more.textContent = 'Tampilkan ' + Math.min(40,d.lines.length-limit) + ' SKU lagi';
      more.onclick = () => renderSimLines(d,s,limit+40);
    }
    if (!d.lines.length) {
      $('tLines').innerHTML = '<li class="empty">Tidak ada SKU berinsentif yang nyaris capai untuk DSR ini.</li>';
    } else {
      $('tLines').innerHTML = d.lines.slice(0, limit).map((l, i) => `<li class="bk-row"><label><input type="checkbox" class="bk-ck" data-i="${i}" ${s.picks.has(i) ? 'checked' : ''} aria-label="Coba kejar ${M.esc(l.sku)} di ${M.esc(l.toko)}"><span class="bk-i"><b>${M.esc(l.sku)}</b><small>${M.esc(l.toko)} · ${M.CODE_TO_CAT[l.c]}</small></span><span class="bk-s">kurang ${idn.format(l.need)} pcs</span></label></li>`).join('');
      document.querySelectorAll('#tLines input[type=checkbox]').forEach(c => c.onchange = () => { const i = +c.dataset.i; c.checked ? s.picks.add(i) : s.picks.delete(i); paintSim(); });
    }

  }

  const BELUM = { q: '' };
  function renderBelum(limit=100) {
    const d = MODEL.dsrList[CUR], q = BELUM.q.trim().toLowerCase();
    $('belumTb').hidden = !d.belum.length;
    $('belumClr').hidden = !q;
    const list = q ? d.belum.filter(o => (o.toko_nama + ' ' + (o.ch || '') + ' ' + (o.pjp_hari || '')).toLowerCase().includes(q)) : d.belum;
    $('belumMeta').textContent = list.length === d.belum.length ? idn.format(d.belum.length) + ' toko' : idn.format(list.length) + ' dari ' + idn.format(d.belum.length) + ' toko';
    const more = $('simMoreStores');
    more.hidden = list.length <= limit;
    if (!more.hidden) {
      more.textContent = 'Tampilkan ' + Math.min(100,list.length-limit) + ' toko lagi';
      more.onclick = () => renderBelum(limit+100);
    }
    $('tBelum').innerHTML = !d.belum.length ? '<li class="empty">Tidak ada toko PJP yang belum transaksi untuk DSR ini.</li>'
      : !list.length ? '<li class="empty">Tidak ada toko yang cocok dengan pencarian.</li>'
      : list.slice(0, limit).map(o => `<li class="bk-row"><div><span class="bk-i"><b>${M.esc(o.toko_nama)}</b><small>${M.esc(o.ch || '–')}</small></span><span class="bk-s">${M.esc(o.pjp_hari || '–')}</span></div></li>`).join('');
  }
  $('belumQ').addEventListener('input', e => { BELUM.q = e.target.value; renderBelum(); });
  $('belumClr').addEventListener('click', () => { BELUM.q = ''; $('belumQ').value = ''; renderBelum(); $('belumQ').focus(); });

  let refreshing = false;   // satu permintaan segarkan sekaligus: klik berulang tidak menumpuk permintaan ke Apps Script
  $('refreshBtn').addEventListener('click', () => {
    if (refreshing) return; refreshing = true;
    const b = $('refreshBtn'); b.classList.remove('spin'); void b.offsetWidth; b.classList.add('spin');
    refreshNote('Memperbarui data…');
    tryLogin(AUTH_CODE, true, true).then(ok => { if (ok) toast('Data diperbarui'); }).finally(() => { refreshing = false; });
  });
  window.MHFresh.bind();

  /* login otomatis kalau kode tersimpan dari sesi sebelumnya */
  let saved = null; try { saved = localStorage.getItem(LS_CODE); } catch {}
  if (saved) { $('codeInput').value = saved; tryLogin(saved, true); }
})();
