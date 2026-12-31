/* Pembaca zip PO IDM (halaman PO IDM). Murni, tanpa DOM: dipakai halaman di browser dan tests/po-parse.test.mjs di Node.
   Teks sudah didekode (ISO-8859-1) oleh pemanggil. Zip berisi satu <NO_PO>.TXT per PO (format cetak) dan satu mcg-indo.txt (kolom tetap).
   Nilai .TXT menang; mcg-indo.txt dipakai untuk barcode dan pemeriksa silang (selisih jadi peringatan). */
(function () {
  const BLN = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  const num = s => Number(String(s).replace(/,/g, ''));
  const lines = t => String(t).split(/\r\n|\n|\r/);

  /** 'DD-MON-YY' (bulan Inggris) -> 'YYYY-MM-DD'; selain itu ''. */
  function parseIdDate(s) {
    const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/.exec(String(s || '').trim());
    const mo = m && BLN[m[2].toUpperCase()];
    if (!mo) return '';
    return `20${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  const ymd = s => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : '');

  const RE_ITEM1 = /^(\d{8}) (.*?)\s+([A-Za-z]+)\/(\d+)\s*$/;
  const RE_ITEM2 = /^(\d{8})\s+(\d+)\s+(\d+)\s+([\d,]+\.\d+)\s+([\d,]+\.\d+)\s+([\d,]+\.\d+)\s+([\d,]+\.\d+)\s*$/;

  /** Satu file .TXT PO -> kepala + baris barang. */
  function parseTxt(text) {
    const L = lines(text);
    const find = re => { for (const l of L) { const m = re.exec(l); if (m) return m; } return null; };
    const g = (re, i = 1) => { const m = find(re); return m ? m[i] : ''; };
    const tot = find(/TOTAL SELURUHNYA\s+([\d,]+(?:\.\d+)?)/);
    const out = {
      no_po: g(/NO\.PO\s*:\s*(\S+)/), tgl_po: parseIdDate(g(/^TGL\s*:\s*(\S+)/)),
      tgl_expired: parseIdDate(g(/SETELAH TGL\s+(\d{1,2}-[A-Za-z]{3}-\d{2})/)),
      div: g(/\bDIV\s*:\s*(\S*)/), top: Number(g(/\bTOP\s*:\s*(\d+)/)) || 0,
      krm_ke: (g(/KRM KE:\s*(.*)$/).split(/\s{2,}/)[0] || '').trim(),
      total: tot ? num(tot[1]) : null, lines: [],
    };
    // PO revisi (mis. selisih harga): catatan di bawah PO menyebut nomor PO lama yang digantikan, yang tidak boleh diproses lagi.
    const rev = g(/^-\s*Revisi\s*:\s*([A-Za-z0-9]{6,20})\b/) || g(/^-\s*Rev\s+Harga\s+([A-Za-z0-9]{6,20})\b/);
    if (rev && rev.toUpperCase() !== out.no_po.toUpperCase()) out.revisi_dari = rev.toUpperCase();
    // PO revisi memuat "BARANG DIKIRIM TGL dd-mm-yyyy" alih-alih batas berlaku; dipakai hanya bila batas berlaku tidak ada di TXT maupun mcg.
    const krm = find(/BARANG DIKIRIM TGL\s+(\d{2})-(\d{2})-(\d{4})/);
    if (krm) out.tgl_kirim = `${krm[3]}-${krm[2]}-${krm[1]}`;
    for (let i = 0; i < L.length - 1; i++) {
      const a = RE_ITEM1.exec(L[i]); if (!a) continue;
      const b = RE_ITEM2.exec(L[i + 1]); if (!b || b[1] !== a[1]) continue;
      const rinci = [];
      const d = /^DISC:(.*)$/.exec(L[i + 2] || '');
      if (d) { const re = /(\d+):([\d.]+)%/g; let m; while ((m = re.exec(d[1]))) rinci.push(`${m[1]}:${Number(m[2])}%`); }
      out.lines.push({
        plu: a[1], nama: a[2].trim(), satuan: a[3], isi: Number(a[4]), qty_ctn: Number(b[2]), fr: Number(b[3]),
        hrg_sat: num(b[4]), diskon: num(b[5]), disc_rinci: rinci.join(';'), ppn: num(b[6]), jumlah: num(b[7]),
      });
      i++;
    }
    return out;
  }

  /** mcg-indo.txt (kolom tetap) -> { [no_po]: { tgl_po, tgl_expired, lines } }. */
  function parseMcg(text) {
    const res = {}; let cur = null;
    lines(text).forEach(l => {
      const t = l.slice(0, 6);
      if (t === 'ORDMSG') {
        cur = res[l.slice(41, 50).trim()] = { tgl_po: ymd(l.slice(50, 58)), tgl_expired: ymd(l.slice(58, 66)), lines: [] };
      } else if (t === 'ORDDTL' && cur) {
        cur.lines.push({
          barcode: l.slice(6, 19).trim(), qty_ctn: Number(l.slice(19, 24)), isi: Number(l.slice(24, 28)),
          hrg_ctn: Number(l.slice(28, 36)), plu: l.slice(36, 44).trim(), nama: l.slice(44, 64).trim(),
        });
      }
    });
    return res;
  }

  /** Potongan teks pdf.js per halaman ([[{ str, width, transform }]]) -> teks baris seperti file .TXT. PDF PO dicetak dengan huruf lebar tetap,
      jadi kolom dihitung dari posisi x dibagi lebar satu karakter. */
  function teksPdf(pages) {
    return (pages || []).map(items => {
      const it = (items || []).filter(i => String(i.str || '').trim());
      if (!it.length) return '';
      const lebar = it.filter(i => i.width > 0).map(i => i.width / i.str.length).sort((a, b) => a - b);
      const cw = lebar[lebar.length >> 1] || 4, kiri = Math.min(...it.map(i => i.transform[4]));
      const baris = [];
      it.slice().sort((a, b) => b.transform[5] - a.transform[5]).forEach(i => {
        const r = baris[baris.length - 1];
        if (r && r.y - i.transform[5] <= 2) r.it.push(i); else baris.push({ y: i.transform[5], it: [i] });
      });
      return baris.map(r => r.it.sort((a, b) => a.transform[4] - b.transform[4]).reduce((s, i) => {
        const kol = Math.round((i.transform[4] - kiri) / cw);
        return s + ' '.repeat(Math.max(kol - s.length, s && !/\s$/.test(s) && !/^\s/.test(i.str) && kol > s.length ? 1 : 0)) + i.str;
      }, '').replace(/\s+$/, '')).join('\n');
    }).join('\n');
  }

  /** Gabung isi satu zip. files = [{ name, text }]. Hasil: { po: [PoRecord], warnings: [string] }. */
  function mergeZip(files, kodeZip) {
    const warnings = []; const txts = []; let mcg = null;
    (files || []).forEach(f => {
      const base = String(f.name || '').split(/[\\/]/).pop();
      if (/\.txt$/i.test(base) && base.toLowerCase() === 'mcg-indo.txt') {
        try { mcg = parseMcg(f.text); } catch (e) { warnings.push(`mcg-indo.txt tidak terbaca: ${e.message}`); }
      } else if (/\.(txt|pdf)$/i.test(base)) txts.push({ base, text: f.text });
      else warnings.push(`File ${base || '(tanpa nama)'} diabaikan (bukan .TXT atau .PDF PO, atau mcg-indo.txt).`);
    });
    const po = []; const seen = {};
    txts.forEach(f => {
      let p;
      try { p = parseTxt(f.text); } catch (e) { warnings.push(`${f.base} tidak terbaca: ${e.message}`); return; }
      if (!p.no_po || !p.lines.length) { warnings.push(`${f.base} diabaikan: tidak ada NO PO atau baris barang.`); return; }
      if (/\.pdf$/i.test(f.base) && (p.total === null || Math.abs(p.lines.reduce((s, l) => s + l.jumlah, 0) - p.total) > 1)) { warnings.push(`${f.base} diabaikan: jumlah baris yang terbaca tidak sama dengan total PO ${p.no_po}.`); return; }
      if (seen[p.no_po]) { warnings.push(`PO ${p.no_po} muncul dua kali di zip; dipakai yang pertama.`); return; }
      seen[p.no_po] = 1;
      const m = mcg && mcg[p.no_po];
      if (mcg && !m) warnings.push(`PO ${p.no_po} tidak ada di mcg-indo.txt.`);
      if (m) {
        if (!p.tgl_po) p.tgl_po = m.tgl_po;
        if (!p.tgl_expired) p.tgl_expired = m.tgl_expired;
        else if (m.tgl_expired && m.tgl_expired !== p.tgl_expired) warnings.push(`PO ${p.no_po}: tanggal expired TXT ${p.tgl_expired} beda dari mcg-indo.txt ${m.tgl_expired}; dipakai TXT.`);
      }
      if (!p.tgl_expired && p.tgl_kirim) { p.tgl_expired = p.tgl_kirim; warnings.push(`PO ${p.no_po}: tanpa batas berlaku; dipakai tanggal kirim ${p.tgl_kirim}.`); }
      const byPlu = {}; if (m) m.lines.forEach(x => { if (!byPlu[x.plu]) byPlu[x.plu] = x; });
      const lns = p.lines.map(l => {
        const x = byPlu[l.plu];
        if (m && !x) warnings.push(`PO ${p.no_po} PLU ${l.plu}: tidak ada di mcg-indo.txt.`);
        if (x) {
          const d = [];
          if (x.qty_ctn !== l.qty_ctn) d.push(`qty TXT ${l.qty_ctn} vs mcg ${x.qty_ctn}`);
          if (x.isi !== l.isi) d.push(`isi TXT ${l.isi} vs mcg ${x.isi}`);
          if (x.hrg_ctn !== Math.round(l.hrg_sat)) d.push(`harga TXT ${Math.round(l.hrg_sat)} vs mcg ${x.hrg_ctn}`);
          if (d.length) warnings.push(`PO ${p.no_po} PLU ${l.plu}: ${d.join(', ')}; dipakai nilai TXT.`);
        }
        return Object.assign({}, l, { barcode_po: x ? x.barcode : '' });
      });
      po.push(Object.assign({}, p, { kode_zip: kodeZip, lines: lns }));
    });
    return { po, warnings };
  }


  // ---- File master (xlsx -> array-of-arrays) ----
  const normH = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
  const emptyC = v => v == null || String(v).trim() === '';
  function idStr(v) {
    if (v == null) return '';
    if (typeof v === 'number') return isFinite(v) ? v.toFixed(0) : '';
    return String(v).trim().replace(/\.0+$/, '');
  }
  function numOrNull(v) {
    if (v == null || v === '') return null;
    const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '.').trim());
    return isFinite(n) ? n : null;
  }
  function serialIso(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'string') {
      const t = v.trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
      if (/^\d+(\.\d+)?$/.test(t)) v = Number(t); else return '';
    }
    if (typeof v !== 'number' || !isFinite(v)) return '';
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  function colIndex(hdr) { const m = {}; hdr.forEach((h, i) => { const k = normH(h); if (k && !(k in m)) m[k] = i; }); return m; }

  function parsePluMap(aoa) {
    aoa = aoa || [];
    let hi = -1, ix = {};
    for (let i = 0; i < Math.min(5, aoa.length); i++) {
      const m = colIndex(aoa[i] || []);
      if (['plu', 'barcode', 'material', 'description'].every(k => k in m)) { hi = i; ix = m; break; }
    }
    if (hi < 0) throw new Error('Header PLU, BARCODE, MATERIAL, DESCRIPTION tidak ditemukan di file PLU mapping.');
    const rows = []; let dilewati = 0;
    for (let i = hi + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      if (r.every(emptyC)) continue;
      const plu = idStr(r[ix.plu]);
      if (!/^\d{8}$/.test(plu)) { dilewati++; continue; }
      rows.push([plu, idStr(r[ix.barcode]), idStr(r[ix.material]), r[ix.description] == null ? '' : String(r[ix.description]).trim()]);
    }
    return { rows, dilewati };
  }

  function parsePricelist(aoa, areaPrefix) {
    aoa = aoa || [];
    areaPrefix = String(areaPrefix == null ? 'Papua Maluku' : areaPrefix).trim().toLowerCase();
    const need = ['SKU', 'Barcode', 'Jumlah per Fib', 'Mulai Berlaku', 'Harga Toko Tanpa PPN per Fib', 'Area Harga'];
    let hi = -1, ix = {};
    for (let i = 0; i < Math.min(10, aoa.length); i++) {
      const m = colIndex(aoa[i] || []);
      if (need.filter(n => normH(n) in m).length >= 2) { hi = i; ix = m; break; }
    }
    if (hi < 0) { hi = 0; ix = colIndex(aoa[0] || []); }
    const miss = need.filter(n => !(normH(n) in ix));
    if (miss.length) throw new Error(miss.map(n => `Kolom "${n}" tidak ditemukan.`).join(' '));
    const c = n => ix[normH(n)];
    const ti = ix[normH('Tanggal Pricelist')];
    let tanggal = '';
    const rows = [];
    for (let i = hi + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      if (!tanggal && ti != null && !emptyC(r[ti])) tanggal = serialIso(r[ti]);
      const area = String(r[c('Area Harga')] == null ? '' : r[c('Area Harga')]).trim().toLowerCase();
      if (!area.startsWith(areaPrefix)) continue;
      const harga = numOrNull(r[c('Harga Toko Tanpa PPN per Fib')]);
      rows.push([idStr(r[c('SKU')]), idStr(r[c('Barcode')]), numOrNull(r[c('Jumlah per Fib')]), serialIso(r[c('Mulai Berlaku')]), harga]);
    }
    return { tanggal, rows };
  }

  /* Report barkos asli IDM: sheet "BARKOS 28 DEC 26", header CAB, PLU MCG, DESKRIPSI; barcode di kolom tanpa judul sesudah CAB.
     Nomor minggu dari tanggal di nama sheet, minggu 1 = Senin pertama tahun itu (28 Des 2026 = W52, sama dengan penomoran CF ULI). */
  const RE_IDM = /^BARKOS (\d{1,2}) ([A-Z]{3})[A-Z]* (\d{2}|\d{4})$/i;
  const BLN_IDM = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, MEI: 4, JUN: 5, JUL: 6, AUG: 7, AGU: 7, SEP: 8, OCT: 9, OKT: 9, NOV: 10, DEC: 11, DES: 11 };
  function mingguKe(t) {
    const senin1 = y => { const d = new Date(Date.UTC(y, 0, 1)); return Date.UTC(y, 0, 1 + (8 - d.getUTCDay()) % 7); };
    const y = new Date(t).getUTCFullYear(), awal = t >= senin1(y) ? senin1(y) : senin1(y - 1);
    return Math.floor((t - awal) / 604800000) + 1;
  }
  function parseBarkosIdm(sheets, pilih) {
    const found = Object.keys(sheets).map(n => { const m = RE_IDM.exec(n.trim()), b = m && BLN_IDM[m[2].toUpperCase()]; return m && b !== undefined ? { n, t: Date.UTC(m[3].length === 2 ? 2000 + +m[3] : +m[3], b, +m[1]) } : null; }).filter(Boolean).sort((a, b) => b.t - a.t);
    if (!found.length) return null;
    const sel = found.find(f => f.n === pilih) || found[0], aoa = sheets[sel.n] || [];
    const hi = aoa.slice(0, 10).findIndex(r => { const ns = (r || []).map(normH); return ns.includes('cab') && ns.includes('plu mcg') && ns.includes('deskripsi'); });
    if (hi < 0) throw new Error(`Header CAB, PLU MCG, dan DESKRIPSI tidak ditemukan di sheet "${sel.n}".`);
    const hdr = aoa[hi], ix = colIndex(hdr), li = hdr.findIndex(h => /lama|hari/.test(normH(h))), bi = 'barcode' in ix ? ix.barcode : emptyC(hdr[ix.cab + 1]) ? ix.cab + 1 : -1;
    const rows = aoa.slice(hi + 1).filter(r => r && String(r[ix.cab] == null ? '' : r[ix.cab]).trim().toUpperCase() === 'SON').map(r => ({
      cab: 'SON', plu: idStr(r[ix['plu mcg']]), desc: r[ix.deskripsi] == null ? '' : String(r[ix.deskripsi]).trim(), barcode: bi >= 0 ? idStr(r[bi]) : '',
      stock_oh: 'stok dt' in ix ? numOrNull(r[ix['stok dt']]) : null, stock_it: null, remarks_cf: '', lama: li >= 0 ? numOrNull(r[li]) : null }));
    return Object.assign({ minggu: mingguKe(sel.t), sheet: sel.n, sumber: 'idm', sheets: found.map(f => f.n) }, pluUnik(rows));
  }
  /* PLU kembar: isi dari baris paling bawah (dianggap paling baru), urutan di posisi pertama. */
  function pluUnik(rows) {
    const akhir = {}, awal = {}, cnt = {};
    rows.forEach((r, i) => { akhir[r.plu] = i; if (!(r.plu in awal)) awal[r.plu] = i; cnt[r.plu] = (cnt[r.plu] || 0) + 1; });
    return { rows: rows.filter((r, i) => awal[r.plu] === i).map(r => rows[akhir[r.plu]]), kembar: Object.keys(cnt).filter(k => cnt[k] > 1).map(k => ({ plu: k, desc: rows[akhir[k]].desc, n: cnt[k] })) };
  }

  function parseBarkos(sheets, pilih) {
    sheets = sheets || {};
    const idm = pilih && !RE_IDM.test(pilih) ? null : parseBarkosIdm(sheets, pilih);
    if (idm) return idm;
    const found = [];
    Object.keys(sheets).forEach(n => { const m = /^Feedback Barkos W(\d+)$/.exec(n); if (m) found.push({ n, w: +m[1] }); });
    found.sort((a, b) => b.w - a.w);
    if (!found.length) throw new Error('Sheet "Feedback Barkos W..." (versi CF ULI) atau "BARKOS <tanggal>" (versi IDM) tidak ditemukan di file Barkos.');
    let sel = found[0];
    if (pilih) {
      const m = /^Feedback Barkos W(\d+)(?: \(\d+\))?$/.exec(pilih);
      if (!m || !(pilih in sheets)) throw new Error(`Sheet "${pilih}" tidak ditemukan di file Barkos.`);
      sel = { n: pilih, w: +m[1] };
    }
    const aoa = sheets[sel.n] || [];
    let hi = -1;
    for (let i = 0; i < Math.min(10, aoa.length); i++) {
      const ns = (aoa[i] || []).map(normH);
      if (ns.includes('cab') && ns.includes('plu')) { hi = i; break; }
    }
    if (hi < 0) throw new Error(`Header CAB dan PLU tidak ditemukan di sheet "${sel.n}".`);
    const hdr = aoa[hi], ix = colIndex(hdr);
    const need = ['cab', 'plu', 'desc', 'barcode', 'stock oh', 'stock it'];
    const miss = need.filter(k => !(k in ix));
    if (miss.length) throw new Error(miss.map(k => `Kolom "${k.toUpperCase()}" tidak ditemukan di sheet "${sel.n}".`).join(' '));
    let li = -1;
    hdr.forEach((h, i) => { const k = normH(h); if (li < 0 && k.length <= 60 && /lama|hari/.test(k)) li = i; });
    const rows = [];
    for (let i = hi + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      if (String(r[ix.cab] == null ? '' : r[ix.cab]).trim().toUpperCase() !== 'SON') continue;
      rows.push({
        cab: 'SON', plu: idStr(r[ix.plu]), desc: r[ix.desc] == null ? '' : String(r[ix.desc]).trim(), barcode: idStr(r[ix.barcode]),
        stock_oh: numOrNull(r[ix['stock oh']]), stock_it: numOrNull(r[ix['stock it']]),
        remarks_cf: 'remarks cf' in ix && r[ix['remarks cf']] != null ? String(r[ix['remarks cf']]).trim() : '',
        lama: li >= 0 ? numOrNull(r[li]) : null
      });
    }
    const sumber = rows.some(r => r.lama != null) && !rows.some(r => r.remarks_cf) ? 'idm' : 'cf';   // sheet Feedback Barkos berisi data IDM: ada lama hari, tanpa Remarks CF
    return Object.assign({ minggu: sel.w, sheet: sel.n, sumber, sheets: found.map(f => f.n) }, pluUnik(rows));
  }

  /* Daftar SKU aktif IDM (file ITEM AKTIF, satu sheet per cabang). Header: PLU, DESKRIPSI, STATUS, FRAC, SUPPLIER CABANG <X>, BARCODE.
     Baris header ganda (PLU lagi di baris berikutnya) dan PLU bukan 8 digit dilewati. STATUS selain Y/N disimpan ''. */
  function parseItemAktif(aoa) {
    aoa = aoa || [];
    let hi = -1, ix = {}, sup = -1;
    for (let i = 0; i < Math.min(5, aoa.length); i++) {
      const m = colIndex(aoa[i] || []);
      if (['plu', 'deskripsi', 'status', 'barcode'].every(k => k in m)) { hi = i; ix = m; sup = (aoa[i] || []).findIndex(h => /^supplier/.test(normH(h))); break; }
    }
    if (hi < 0) throw new Error('Header PLU, DESKRIPSI, STATUS, BARCODE tidak ditemukan. Pilih sheet cabang (mis. SORONG).');
    const rows = []; let dilewati = 0;
    const txt = v => v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
    for (let i = hi + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      if (r.every(emptyC)) continue;
      const plu = idStr(r[ix.plu]);
      if (!/^\d{8}$/.test(plu)) { dilewati++; continue; }
      const st = txt(r[ix.status]).toUpperCase();
      rows.push({ plu, deskripsi: txt(r[ix.deskripsi]), status: st === 'Y' || st === 'N' ? st : '', frac: 'frac' in ix ? txt(r[ix.frac]) : '',
        supplier: sup >= 0 ? txt(r[sup]) : '', barcode: idStr(r[ix.barcode]) });
    }
    return { rows, dilewati };
  }

  /* Tanggal sel Excel: nomor seri (raw), Date, atau teks YYYY-MM-DD / DD/MM/YYYY -> YYYY-MM-DD. */
  function xlTgl(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number' && isFinite(v) && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    const t = String(v).trim(), a = /^(\d{4})-(\d{2})-(\d{2})/.exec(t), b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
    if (a) return a[1] + '-' + a[2] + '-' + a[3];
    if (b) return b[3] + '-' + b[2].padStart(2, '0') + '-' + b[1].padStart(2, '0');
    return '';
  }
  /*
   * File intransit Unilever (Detention Dry): sheet "SKU DET & IT" = baris per shipment x material, Total = karton.
   * Sheet "DET & IT" (opsional) = satu baris per shipment, memberi ETA dan rencana bongkar (Feedback CFS).
   * Hanya baris Ship-to party = dtKode yang diambil. dtLain = jumlah baris distributor lain (dilewati).
   */
  function parseIntransit(sheets, dtKode) {
    sheets = sheets || {};
    const nama = Object.keys(sheets), cari = t => nama.find(n => normH(n) === t);
    const skuN = cari('sku det & it');
    if (!skuN) throw new Error('Sheet "SKU DET & IT" tidak ditemukan. Pastikan file intransit Detention Dry.');
    const aoa = sheets[skuN] || [];
    let hi = -1;
    for (let i = 0; i < Math.min(10, aoa.length); i++) { const ns = (aoa[i] || []).map(normH); if (ns.includes('shipment number') && ns.includes('material')) { hi = i; break; } }
    if (hi < 0) throw new Error('Header Shipment Number dan Material tidak ditemukan di sheet "' + skuN + '".');
    const ix = colIndex(aoa[hi]), need = ['ship-to party', 'shipment number', 'material', 'total'], miss = need.filter(k => !(k in ix));
    if (miss.length) throw new Error(miss.map(k => 'Kolom "' + k + '" tidak ditemukan di sheet "' + skuN + '".').join(' '));
    const info = {}, detN = cari('det & it');
    if (detN) {
      const d = sheets[detN] || [];
      let dh = -1;
      for (let i = 0; i < Math.min(10, d.length); i++) { if ((d[i] || []).map(normH).includes('shipment')) { dh = i; break; } }
      if (dh >= 0) {
        const dx = colIndex(d[dh]);
        for (let i = dh + 1; i < d.length; i++) {
          const r = d[i] || [], no = idStr(r[dx.shipment]);
          if (no && !info[no]) info[no] = { eta: xlTgl(r[dx.eta]), rencana: String(r[dx['feedback cfs']] == null ? '' : r[dx['feedback cfs']]).trim().slice(0, 80) };
        }
      }
    }
    const dt = String(dtKode || '').trim(), rows = [];
    let total = 0, dtLain = 0;
    for (let i = hi + 1; i < aoa.length; i++) {
      const r = aoa[i] || [], no = idStr(r[ix['shipment number']]), mat = idStr(r[ix.material]);
      if (!no || !mat) continue;
      total++;
      if (idStr(r[ix['ship-to party']]) !== dt) { dtLain++; continue; }
      const q = +r[ix.total], x = info[no] || {};
      rows.push({ shipment: no, status: String(r[ix['status shipment']] == null ? '' : r[ix['status shipment']]).trim(), tgl_kirim: xlTgl(r[ix['act. gds mvmnt date']]),
        eta: x.eta || '', rencana: x.rencana || '', material: mat, deskripsi: String(r[ix['material description']] == null ? '' : r[ix['material description']]).trim(), qty_ctn: isFinite(q) && q > 0 ? q : 0 });
    }
    return { rows, total, dtLain };
  }

  window.MHPoParse = { teksPdf, parseTxt, parseMcg, mergeZip, parseIdDate, parsePluMap, parsePricelist, parseBarkos, parseItemAktif, parseIntransit, xlTgl };
})();
