/* Halaman Kunjungan Toko (index.html#kunj). Hitungan di assets/kunjungan-calc.js lewat buildModel (d.kunj).
   Pola sama dengan Weekly FOP: ringkasan tile, cari + chip filter (bawaan = yang perlu ditindak), kartu .rk per toko.
   Rincian SKU yang belum masuk ada di <details> per toko supaya daftar tetap ringkas di HP. */
(function () {
  const ICON = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', warn: '<path d="M12 4l9 16H3L12 4z"/><path d="M12 10v4M12 17h.01"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => iso ? +iso.slice(8, 10) + ' ' + BLN[+iso.slice(5, 7) - 1] : '';
  const STATUS = {
    gagal: ['neg', 'down', 'Target 3 minggu tidak terkejar bulan ini'],
    kritis: ['warn', 'warn', 'Harus order di setiap minggu yang tersisa'],
    kejar: ['warn', 'warn', 'Kejar order minggu ini'],
    aman: ['ok', 'check', 'Sudah order 3 minggu'],
  };
  const FILTER = [['minggu', 'Belum order minggu ini', x => !x.mingguIni], ['bulan', 'Belum order bulan ini', x => !x.minggu], ['kpi', 'SKU KPI belum lengkap', x => x.kpiKurang > 0], ['semua', 'Semua toko', () => true]];
  /* Hari ini menurut waktu Papua. ?hari=Jumat dipakai uji untuk mengunci hari. */
  const hariIni = () => { const q = new URLSearchParams(location.search).get('hari'); return q || window.MHKunjCalc.hariWit(Date.now()); };
  const filters = () => { const h = hariIni(); return h === 'Minggu' ? FILTER : [['hari', 'Rute hari ini · ' + h, x => String(x.pjp || '').trim() === h]].concat(FILTER); };
  const awal = list => filters()[0][0] === 'hari' && list.some(filters()[0][2]) ? 'hari' : 'minggu';
  const SORT = [['', 'Prioritas'], ['nama', 'Nama A-Z'], ['asrt', 'Assortment terendah']];
  const ST = { q: '', f: 'minggu', s: '', limit: 60, key: '', ch: '', h: '' };
  const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const chOf = x => x.sub || x.ch || '';
  let CTX = null, LAST = [];

  /* To-do kunjungan (hanya akun salesman, hanya pada filter Rute hari ini). Centang = rekap sementara; hasil resmi dari data sistem. */
  const TD = { rekapTutup: true, state: {}, fo: { meta: {}, q: [] }, key: '', timer: 0, kirim: '', fotoBusy: false, buka: new Set(), kode: new Set(), it: new Set(), fotoErr: null, f: { q: '', bu: new Set(), sudah: false, flag: new Set() }, sl: {}, slq: {}, slItems: { flag: [], bu: [] } };
  const who = () => { try { return JSON.parse(localStorage.getItem('mh_who') || 'null'); } catch (e) { return null; } };
  const todoAktif = () => !!(CTX && !CTX.model.periodeLihat && CTX.todo && CTX.todo.kode && window.MHTodoCalc && window.MHTodoStore && (who() || {}).peran === 'sales');
  /* Tanggal kunjungan = hari ini menurut WIT. ?tgl=YYYY-MM-DD mengunci tanggal untuk uji. */
  const tglIni = () => new URLSearchParams(location.search).get('tgl') || new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  /* Urutan flagging: SKU Fokus dulu, lalu NPD dan NPD Thematic (insentif Jasper), COTC, Market Maker, Banded. */
  const SKU_JENIS = [['FOKUS', 'SKU Fokus'], ['NPD', 'NPD'], ['THEMATIC', 'NPD Thematic'], ['COTC', 'COTC'], ['MM', 'Market Maker'], ['BANDED', 'Banded']];
  const BU_LABEL = { FO: 'Foods', HC: 'Home Care', PC: 'Personal Care', BW: 'Beauty & Wellbeing', IC: 'Ice Cream' };
  const judul = v => BU_LABEL[String(v).toUpperCase()] || String(v || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  function tdSimpan() { window.MHTodoStore.simpan(TD.key, TD.state); window.MHTodoStore.simpanFoto(TD.key, TD.fo); }
  function tdSinkron() {
    if (!todoAktif()) return;
    const key = TD.key, S = window.MHTodoStore;
    TD.kirim = 'jalan';
    S.sinkron({ state: TD.state, kirim: rows => CTX.todo.kirim(rows), ambil: () => CTX.todo.ambil(), sekarang: () => TD.state }).then(r => {
      if (TD.key !== key) return;
      TD.state = r.state; tdSimpan(); TD.kirim = r.gagal ? 'gagal' : 'ok';
      if (CTX) { tdRekap(); fill(); }
    });
    if (TD.fotoBusy || !CTX.todo.kirimFoto) return;
    TD.fotoBusy = true;
    const snap = TD.fo, kk = x => x.tanggal + '|' + x.toko + '|' + x.tipe, ada = new Set(snap.q.map(kk));
    S.sinkronFoto({ fo: snap, kirim: rec => CTX.todo.kirimFoto(rec), ambil: () => CTX.todo.ambilFoto() }).then(r => {
      TD.fotoBusy = false;
      if (TD.key !== key) return;
      // foto yang ditambah saat pengiriman berjalan tetap dipertahankan
      const baru = TD.fo.q.filter(x => !ada.has(kk(x)));
      TD.fo = { meta: Object.assign({}, r.fo.meta, ...Object.keys(TD.fo.meta).filter(k => !(k in snap.meta)).map(k => ({ [k]: TD.fo.meta[k] }))), q: r.fo.q.concat(baru) };
      tdSimpan(); if (CTX) fill();
    });
  }
  /* Ambil foto dari kamera: dikecilkan di HP, masuk antrean, terkirim otomatis begitu ada sinyal. */
  async function tdFoto(input) {
    const file = input.files && input.files[0], toko = input.dataset.toko, tipe = input.dataset.fo; input.value = '';
    if (!file || !window.MHKecil) return;
    try {
      const foto = await window.MHKecil.kecilkan(file);
      const r = window.MHTodoStore.tambahFoto(TD.fo, { tanggal: tglIni(), toko, tipe, foto }, new Date().toISOString());
      if (r.error) { TD.fotoErr = { toko, msg: 'Antrean foto di HP penuh. Tunggu foto sebelumnya terkirim, atau cari sinyal.' }; fill(); return; }
      TD.fo = r.fo; TD.fotoErr = null; tdSimpan(); fill(); tdSinkron();
    } catch (e) { TD.fotoErr = { toko, msg: String((e && e.message) || 'Foto gagal diproses.') }; fill(); }
  }
  /* Sembunyikan atau tampilkan baris SKU menurut pencarian, kategori, flag, dan "sudah dibeli". Tanpa render ulang supaya kolom cari tidak kehilangan fokus.
     Angka di judul bagian dan ringkasan toko dihitung ulang dari baris yang cocok dengan pencarian, kategori, dan flag (penyebut ikut berubah). */
  function tdTerapkan(root) {
    const f = TD.f, q = f.q.trim().toLowerCase(), nf = CTX.M.idn.format, plus = v => '+' + nf(v);
    (root || CTX.el).querySelectorAll('details.td').forEach(box => {
      const beli = {}, tot = {}, fok = {}, jp = {};
      let dic = 0;
      box.querySelectorAll('details.td-sec').forEach(sec => {
        let n = 0, ok = 0;
        sec.querySelectorAll('.td-sku').forEach(el => {
          const d = el.dataset, cocok = (!f.flag.size || f.flag.has(d.j)) && (!f.bu.size || f.bu.has(d.bu)) && (!q || d.nama.indexOf(q) >= 0), sudah = d.sudah === '1', on = d.on === '1';
          el.hidden = !cocok || (sudah && !on && !f.sudah);
          if (on) { if (d.j === 'FOKUS' && +d.rp > 0 && d.fgot !== '1') fok[d.bp] = +d.rp; if (+d.jp > 0 && d.jgot !== '1') jp[d.bp] = +d.jp; }
          if (!cocok) return;
          // centang dianggap sudah dibeli (asumsi sampai data sistem membuktikan)
          n++; if (sudah || on) ok++; if (on) dic++;
          beli[d.bp] = beli[d.bp] || sudah || on; tot[d.bp] = 1;
        });
        sec.hidden = !n;
        const p = sec.querySelector('summary .td-p');
        if (p) p.textContent = n ? `${nf(ok)}/${nf(n)} (${Math.round(ok / n * 100)}% sudah dibeli)` : '';
      });
      const sum = box.querySelector('.td-sum'), n = Object.keys(tot).length, ok = Object.keys(beli).filter(k => beli[k]).length;
      const est = Object.values(fok).reduce((a, v) => a + v, 0) + Object.values(jp).reduce((a, v) => a + v, 0);
      if (sum) sum.textContent = n ? `${nf(ok)}/${nf(n)} SKU (${Math.round(ok / n * 100)}% sudah dibeli)` + (f.flag.size || f.bu.size || q ? ' menurut filter' : '') + (dic ? ` · ${nf(dic)} dicentang, perkiraan tambahan ${plus(est)}` : '') : 'Tidak ada SKU yang cocok dengan filter';
    });
  }
  function tdKontrol() {
    CTX.el.querySelectorAll('.td-q').forEach(i => { if (i.value !== TD.f.q) i.value = TD.f.q; });
    CTX.el.querySelectorAll('.td-shc').forEach(c => { c.checked = TD.f.sudah; });
    slRender();
    kjBadge();
  }
  function tdCard(x, M) {
    const C = window.MHTodoCalc, esc = M.esc, tgl0 = tglIni(), rec = TD.state[tgl0 + '|' + x.kode] || { tugas: [], sku: [] };
    const semua = C.skuSemua(x), st = C.statusSku(Object.assign({ tanggal: tgl0 }, rec), x, CTX.model.kunjTanggal);
    const BADGE = { terbaca: ['ok', 'terbaca di sistem'], menunggu: ['wait', 'menunggu data sistem'], tidak: ['bad', 'belum terbaca di sistem'] };
    const lengkap = C.fotoLengkap(TD.fo.meta, tgl0, x.kode);
    const baris = (jenis, key, label, on, o) => {
      o = o || {};
      const kunci = !on && o.syarat && !o.syarat.ok;
      return `<div class="td-row${o.cls ? ' ' + o.cls : ''}"${o.attr || ''}><button type="button" class="td-i" data-td="${jenis}~${esc(key)}" data-toko="${esc(x.kode)}" aria-pressed="${on}"${kunci ? ' disabled' : ''}><span class="td-c" aria-hidden="true"></span><span class="td-t">${esc(label)}${o.badge || ''}${kunci ? `<small class="td-need">${esc(o.syarat.msg)}</small>` : ''}</span></button>${o.extra || ''}</div>`;
    };
    const fotoBtn = tipe => {
      const k = tgl0 + '|' + x.kode + '|' + tipe, m = TD.fo.meta[k], lbl = tipe === 'sebelum' ? 'Foto sebelum' : 'Foto sesudah';
      const info = !m ? 'Belum ada foto' : m.terkirim ? 'Terkirim' : 'Antre di HP, menunggu sinyal';
      return `<label class="btn plain td-fb${m ? ' ada' : ''}"><span>${lbl}${m ? ' (ganti)' : ''}</span><small>${info}</small><input type="file" accept="image/*" capture="environment" class="td-file" data-fo="${tipe}" data-toko="${esc(x.kode)}"></label>`;
    };
    const err = TD.fotoErr && TD.fotoErr.toko === x.kode ? `<p class="td-err" role="alert">${esc(TD.fotoErr.msg)}</p>` : '';
    const fotoBox = `<div class="td-fo">${fotoBtn('sebelum')}${fotoBtn('sesudah')}</div>${err}`;
    let h = C.TUGAS.map(([k, l]) => {
      const on = rec.tugas.indexOf(k) >= 0;
      return baris('tugas', k, l, on, k === 'pajangan' ? { extra: fotoBox, syarat: { ok: lengkap, msg: 'Kirim foto sebelum dan sesudah dulu' } } : {});
    }).join('');
    // SKU: filter di atas (cari, kategori, flag), lalu satu bagian lipat per flagging
    const buList = Array.from(new Set(semua.map(i => i.bu).filter(Boolean))).sort(), flagAda = SKU_JENIS.filter(([j]) => semua.some(i => i.jenis === j));
    const STK = CTX.model.kunjStok, STT = CTX.model.kunjStokTanggal, nf = M.idn.format, nf1 = M.idn1.format, rp = v => 'Rp ' + nf(v);
    const plusRp = v => '+' + nf(v);
    // Baris keterangan satu baris: flag lain, tanda Jasper, stok DT, intransit. Hanya yang perlu (pengecualian), bukan semua.
    const skuMeta = i => {
      const s0 = STK && STK[i.bp], ctn = s0 ? s0.skus.reduce((a, z) => a + z.ctn, 0) : 0, bk = TD.kode.has(i.bp), bi = TD.it.has(i.bp), m = [], pn = [];
      const lain = SKU_JENIS.filter(z => z[0] !== i.jenis && i.flags.indexOf(z[0]) >= 0).map(z => z[1]);
      if (lain.length) m.push(`<span class="td-ex">juga ${esc(lain.join(', '))}</span>`);
      if (i.soq > 0) m.push(i.got ? `<span class="td-got">SOQ ${esc(nf(i.soq))} pcs tercapai</span>` : `<span class="td-soq">SOQ ${esc(nf(i.soq))} pcs, sisa ${esc(nf(i.sisa))} pcs</span>`);
      if (i.jp) m.push('<em class="td-fg jp">SKU JASPER</em>' + (i.jp.got ? '<span class="td-got">MOQ tercapai</span>' : (i.jp.best > 0 ? `<span class="td-soq">terbesar ${esc(nf(i.jp.best))} dari ${esc(nf(i.jp.moq))} pcs</span>` : '')));
      if (s0) {
        m.push(s0.ada ? `<button type="button" class="td-lk td-ok" data-stok="${esc(i.bp)}" aria-expanded="${bk}">Stok DT ${esc(nf1(ctn))} karton</button>` : '<span class="td-no">Stok DT kosong</span>');
        if (s0.itCtn > 0) m.push(`<button type="button" class="td-lk" data-itn="${esc(i.bp)}" aria-expanded="${bi}">Intransit ${esc(nf1(s0.itCtn))} karton, ETA ${esc(s0.itEta ? tgl(s0.itEta) : 'belum ada')}</button>`);
        if (s0.ada) pn.push(`<div class="td-codes td-kd"${bk ? '' : ' hidden'}><small>Kode SKU yang stoknya ready di DT</small>${s0.skus.map(z => `<span><code>${esc(z.sku)}</code>${z.par ? ' ' + esc(z.par) : ''} · ${esc(nf1(z.ctn))} karton</span>`).join('')}</div>`);
        if (s0.itCtn > 0) pn.push(`<div class="td-codes td-itl"${bi ? '' : ' hidden'}><small>Shipment intransit (nomor, ETA, jumlah)</small>${s0.itShip.map(z => `<span><code>${esc(z.no)}</code> ETA ${esc(z.eta ? tgl(z.eta) : 'belum ada')} · ${esc(nf1(z.ctn))} karton</span>`).join('')}</div>`);
      }
      const bc = window.MHKunjCalc.infoSku((CTX.model.kunjBarcode || {})[i.bp], s0, !!STK).bc;
      return `<div class="td-mt td-bc">${bc ? 'Barcode ' + esc(bc) : 'Barcode belum ada di Master Produk'}</div>` + (m.length ? `<div class="td-mt">${m.join('')}</div>` : '') + pn.join('');
    };
    const barisSku = (i, on, b, sd) => {
      const fk = i.jenis === 'FOKUS' && i.rp > 0 ? i.rp : 0, jv = i.jp ? i.jp.rp : 0, fg = fk && i.got ? 1 : 0, jg = jv && i.jp.got ? 1 : 0;
      return `<div class="td-row td-sku" data-nama="${esc(i.nama.toLowerCase())}" data-bu="${esc(i.bu)}" data-bp="${esc(i.bp)}" data-j="${esc(i.jenis)}" data-sudah="${i.sudah ? 1 : 0}" data-on="${on ? 1 : 0}" data-rp="${fk}" data-jp="${jv}" data-fgot="${fg}" data-jgot="${jg}"><div class="td-sr">` +
        `<button type="button" class="td-i td-ck" data-td="sku~${esc(i.key)}" data-toko="${esc(x.kode)}" aria-pressed="${on}" aria-label="Centang ${esc(i.nama)}"><span class="td-c" aria-hidden="true"></span></button>` +
        `<div class="td-t"><div class="td-n"><span class="td-nm">${esc(i.nama)}</span>${b ? ` <em class="td-b ${b[0]}">${b[1]}</em>` : sd}</div>${skuMeta(i)}</div>` +
        (fk || jv ? `<div class="td-rpw">${fk ? `<span class="td-rp${fg ? ' got' : ''}">${plusRp(fk)}</span>` : ''}${jv ? `<span class="td-rp jp${jg ? ' got' : ''}">${plusRp(jv)}</span>` : ''}</div>` : '') + '</div></div>';
    };
    if (semua.length) {
      h += `<div class="td-ctl">` +
        `<p class="td-got-l">Insentif didapat dari toko ini bulan ini: <b>Rp ${nf(x.ins.total)}</b>${x.ins.total ? ` (SKU Fokus ${nf(x.ins.fokusN)}, Jasper ${nf(x.ins.jasperN)})` : ''}</p>` +
        `<p class="td-sum" aria-live="polite"></p></div>`;
    }
    SKU_JENIS.forEach(([j, lbl]) => {
      const l = semua.filter(i => i.jenis === j); if (!l.length) return;
      const beli = l.filter(i => i.sudah || rec.sku.indexOf(i.key) >= 0).length, sk = x.kode + '|' + j;
      h += `<details class="td-sec" data-tk="${esc(sk)}"${TD.buka.has(sk) ? ' open' : ''}><summary>${esc(lbl)} <span class="td-p">${nf(beli)}/${nf(l.length)} (${Math.round(beli / l.length * 100)}% sudah dibeli)</span></summary>` +
        l.map(i => { const on = rec.sku.indexOf(i.key) >= 0, b = on && BADGE[st[i.key]], sd = i.sudah ? ` <em class="td-b done">sudah dibeli${i.lalu && !(i.qty > 0) ? ' ' + BLN[+i.lalu[i.lalu.length - 1].slice(5, 7) - 1] : ''}</em>` : '';
          return barisSku(i, on, b, sd); }).join('') + '</details>';
    });
    // Flag yang tidak punya daftar untuk toko ini: jelaskan sebabnya (belum diupload, atau channel di SKU_KPI tidak cocok dengan tipe toko)
    const adaJ = CTX.model.kunjJenis || {}, tipe = x.sub || x.ch || 'tidak diketahui', tanpa = SKU_JENIS.filter(([j]) => !semua.some(i => i.jenis === j));
    const belum = tanpa.filter(([j]) => !(adaJ[j] || []).length).map(z => z[1]), beda = tanpa.filter(([j]) => (adaJ[j] || []).length);
    if (belum.length || beda.length) {
      h += `<p class="td-s td-miss">` + [belum.length ? `Belum ada daftar ${belum.join(', ')} di SKU_KPI` : '',
        ...beda.map(([j, l]) => `${l}: daftar hanya untuk channel ${adaJ[j].slice(0, 4).join(', ')}, toko ini ${tipe}`)].filter(Boolean).map(esc).join('<br>') + '</p>';
    }
    const sku = semua.length ? ` · ${rec.sku.length} SKU dicentang` : '';
    return `<details class="box td" data-tk="${esc(x.kode)}"${TD.buka.has(x.kode) ? ' open' : ''}><summary>To-do kunjungan <span class="td-p">${rec.tugas.length}/${C.TUGAS.length} tugas${sku}</span></summary>${h}</details>`;
  }
  /* Kartu "Centang Anda dan data sistem": ringkasan centang + tambahan insentif per flag atas toko yang sedang tampil.
     Baris flag = filter yang sama dengan filter flag di tiap kartu toko. Bar 20 kotak: gelap = sudah didapat menurut extract, abu = tambahan dari centang. */
  /* Keterangan insentif per toko untuk semua toko yang tampil (satu kali di kartu atas, bukan di tiap kartu toko). */
  function insInfo(list, M) {
    const C = window.MHTodoCalc, nf = M.idn.format, plus = v => '+' + nf(v), semua = list.reduce((a, x) => a.concat(C.skuSemua(x)), []);
    const jpAll = semua.filter(i => i.jp), fokRp = (semua.find(i => i.rp > 0) || {}).rp || 0, jpRp = jpAll.map(i => i.jp.rp), jpMoq = jpAll.map(i => i.jp.moq);
    const rentang = (l, f) => { const a = Math.min(...l), b = Math.max(...l); return a === b ? f(a) : f(a) + ' sampai ' + f(b); };
    return [fokRp ? `SKU Fokus ${plus(fokRp)}` : '', jpAll.length ? `SKU JASPER ${rentang(jpRp, plus)} (beli minimal ${rentang(jpMoq, v => nf(v) + ' pcs')} sekali order)` : ''].filter(Boolean).join('; ');
  }
  function tdRekap() {
    const box = CTX && CTX.el.querySelector('#tdRekap'); if (!box) return;
    const ro = !todoAktif();   // SPV dan pusat: rekap SKU dan insentif tanpa centang
    if (ro && !window.MHTodoCalc) { box.hidden = true; return; }
    const C = window.MHTodoCalc, M = CTX.M, esc = M.esc, nf = M.idn.format, rp = v => 'Rp ' + nf(v), byKode = {};
    const toko = LAST;
    if (!toko.length) { box.hidden = true; box.replaceChildren(); return; }
    toko.forEach(x => { byKode[x.kode] = x; });
    const recs = ro ? [] : Object.values(TD.state).filter(r => Object.hasOwn(byKode, r.toko)), flagF = ro ? [] : Array.from(TD.f.flag), r = ro ? { tugas: 0, sku: 0, lewat: 0, terbaca: 0, menunggu: 0, tidak: 0 } : C.ringkas(recs, byKode, CTX.model.kunjTanggal), f = C.ringkasFlag(toko, recs, CTX.model.kunjTanggal, flagF), T = f.total;
    const sy = { ok: 'Terkirim ke server', jalan: 'Mengirim ke server...', gagal: 'Tersimpan di HP, belum terkirim' }[TD.kirim] || 'Tersimpan di HP';
    const lbl = j => (SKU_JENIS.find(z => z[0] === j) || [j, j])[1], pc = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;
    const seg = (ada, est, max) => { const g = max > 0 ? Math.round(ada / max * 20) : 0, e = max > 0 ? Math.min(20 - g, Math.round(est / max * 20)) : 0; return `<div class="kj-seg" aria-hidden="true">${Array.from({ length: 20 }, (_, i) => `<i class="${i < g ? 'on' : i < g + e ? 'est' : ''}"></i>`).join('')}</div>`; };
    const paid = CTX.d.skuPaid;
    const total = paid.reduce((n,x) => n + x.rp, 0);
    const perFlag = {};
    for (const x of paid) {
      if (Object.hasOwn(byKode, x.outlet)) perFlag[x.flag] = (perFlag[x.flag] || 0) + x.rp;
    }
    const active = Object.entries(perFlag).reduce((n,[flag,rp]) => !flagF.length || flagF.includes(flag) ? n + rp : n, 0);
    for (const flag of f.flag) {
      const actual = perFlag[flag.j] || 0;
      flag.comparable = actual === flag.rpAda && ['FOKUS','NPD','THEMATIC'].includes(flag.j);
      flag.rpAda = actual;
    }
    const extra = Object.entries(perFlag).filter(([j]) => !f.flag.some(x => x.j === j))
      .map(([j,amount]) => `<div class="kj-fb ro"><span class="kj-fh"><b>${esc(lbl(j))}</b><span>${rp(amount)}</span></span></div>`).join('');
    const urut = f.flag.slice().sort((a, b) => SKU_JENIS.findIndex(z => z[0] === a.j) - SKU_JENIS.findIndex(z => z[0] === b.j));
    const uangT = T.rpMax > 0, sel = flagF.length ? flagF.map(lbl).join(', ') : 'Semua flag';
    const baris = x => {
      const uang = x.comparable && x.uang && x.rpMax > 0, pct = uang ? pc(x.rpAda, x.rpMax) : pc(x.sudah, x.n);
      return (ro ? `<div class="kj-fb ro">` : `<button type="button" class="kj-fb" data-sflag="${esc(x.j)}" aria-pressed="${TD.f.flag.has(x.j)}">`) + `<span class="kj-fh"><b>${esc(lbl(x.j))}</b><span>${uang ? `${rp(x.rpAda)} dari ${rp(x.rpMax)}` : `${x.rpAda ? rp(x.rpAda) + ' · ' : ''}${nf(x.sudah)}/${nf(x.n)} SKU masuk`} · ${pct}%</span></span>` +
        seg(uang ? x.rpAda : x.sudah, uang ? x.rpDic : 0, uang ? x.rpMax : x.n) +
        (uang || x.dic ? `<span class="kj-fs">${uang ? `${nf(x.sudah)}/${nf(x.n)} SKU masuk` : ''}${x.dic ? `${uang ? ' · ' : ''}${nf(x.dic)} dicentang${uang && x.rpDic ? `, tambahan <em>+${rp(x.rpDic)}</em>` : ''}` : ''}</span>` : '') + (ro ? '</div>' : '</button>');
    };
    const nC = ro ? 0 : C.hitungCentang(TD.state), st = nC ? TD.hps || 0 : 0;
    const hapus = !nC ? '' : st === 1 ? `<div class="kj-hps" role="alertdialog" aria-label="Hapus semua centang"><p>Hapus semua <b>${nf(nC)}</b> centang di seluruh toko?</p><div><button type="button" class="btn" data-hps="2">Lanjut</button><button type="button" class="btn plain" data-hps="0">Batal</button></div></div>`
      : st === 2 ? `<div class="kj-hps kj-hps2" role="alertdialog" aria-label="Konfirmasi hapus semua centang"><p><b>Yakin?</b> ${nf(nC)} centang di semua tanggal dan toko hilang dan tidak bisa dibatalkan. Foto tidak ikut terhapus.</p><div><button type="button" class="btn kj-del" data-hps="do">Ya, hapus semua</button><button type="button" class="btn plain" data-hps="0">Batal</button></div></div>`
      : '';
    const ii = insInfo(toko, M);
    const all = CTX.d.kunj;
    const scope = ST.q.trim() ? 'Hasil pencarian' : ST.f === 'hari' ? 'Rute ' + hariIni() :
      ST.h ? 'PJP ' + ST.h : ST.f === 'semua' ? (ST.ch || 'Semua toko') : 'Toko terpilih';
    const compare = (label,amount) => `<span class="kj-amount"><em>${esc(label)}</em><strong>${rp(amount)}</strong></span>`;
    const title = ro ? 'Insentif dan SKU per flag' : 'Insentif SKU';
    const detail = scope + ' · ' + nf(toko.length) + (scope === 'Semua toko' ? '' : ' toko') + (flagF.length ? ' · ' + sel : '');
    box.hidden = false;
    box.innerHTML = `<details class="kj-dash"${TD.rekapTutup !== false ? '' : ' open'}><summary><span class="kj-dt"><b>${title}</b>
      ${scope !== 'Semua toko' || flagF.length || active !== total ? compare('Semua toko · '+nf(all.length),total) : ''}
      ${compare(active !== total && scope === 'Semua toko' && !flagF.length ? 'Dalam PJP' : detail,active)}</span></summary>` +
      (ro ? '' : '<div class="kj-caption">Centang Anda dan data sistem</div>') +
      (active !== T.rpAda ? '<div class="kj-caption">Insentif mengikuti Ringkasan. Jumlah SKU mengikuti daftar KPI.</div>' : '') +
      (uangT && active === T.rpAda ? `<div class="kj-big"><b>${rp(T.rpAda)}</b><span>dari maksimal ${rp(T.rpMax)} · ${pc(T.rpAda, T.rpMax)}%</span></div>${seg(T.rpAda, T.rpDic, T.rpMax)}` : '') +
      (ro ? '' : `<div class="kj-mini"><div><small>Tugas dicentang</small><b>${nf(r.tugas)}</b></div><div><small>SKU dicentang${nC && !st ? ` <button type="button" class="kj-hp0" data-hps="1" aria-label="Hapus semua ${nf(nC)} centang">Hapus</button>` : ''}</small><b>${nf(r.sku - r.lewat)}</b><em>${nf(r.terbaca)} terbaca · ${nf(r.menunggu)} menunggu</em></div>` +
      `<div><small>Tambahan dari centang</small><b>${uangT ? '+' + rp(T.rpDic) : '-'}</b>${uangT ? `<em>estimasi, belum tercatat</em>` : ''}</div></div>`) +
      hapus +
      `<div class="kj-ph"><b>Per flag</b>${!ro && TD.f.flag.size ? '<button type="button" class="lnk" data-sflag="">Tampilkan semua flag</button>' : `<span>${esc(sel)}</span>`}</div>` +
      `<div class="kj-fg" role="group" aria-label="Ringkasan per flag">${urut.map(baris).join('')}${extra}</div>` +
      (r.tidak ? `<p class="td-warn">${nf(r.tidak)} SKU dicentang tetapi belum terbaca di sistem. Cek apakah order sudah masuk ke DMS dan kode toko di faktur sudah benar.</p><ul class="kj-l">${r.tidakList.slice(0, 10).map(z => `<li>${esc(z.toko)}: ${esc(z.nama)} (${esc(tgl(z.tanggal))})</li>`).join('')}</ul>` : '') +
      (ii ? `<p class="td-ins">Per toko bila tercapai: ${esc(ii)}.</p>` : '') +
      `<p class="td-s">${ro ? 'Data' : esc(sy) + ' · data'} sistem s.d. ${esc(tgl(CTX.model.kunjTanggal))}. ${CTX.model.kunjStok ? `Stok DT per ${esc(tgl(CTX.model.kunjStokTanggal))}.` : 'Stok DT belum diupload.'} Nilai final hanya dari data sistem.</p></details>`;
  }
  function tdToggle(b) {
    const v = b.dataset.td, i = v.indexOf('~'), jenis = v.slice(0, i), key = v.slice(i + 1), toko = b.dataset.toko;
    TD.state = window.MHTodoCalc.ubah(TD.state, tglIni(), toko, jenis, key, new Date().toISOString());
    tdSimpan(); TD.kirim = '';
    clearTimeout(TD.timer); TD.timer = setTimeout(tdSinkron, 800);
    tdRekap(); fill();
  }

  function rows(d) {
    const C = window.MHKunjCalc, prio = C.perluDihubungi(d.kunj), rank = new Map(prio.map((x, i) => [x, i]));
    return d.kunj.map(x => {
      const kpiKurang = C.JENIS.reduce((s, [j]) => s + x.kpi[j].kurang.length, 0), kpiTotal = C.JENIS.reduce((s, [j]) => s + x.kpi[j].total, 0);
      return Object.assign({}, x, { kpiKurang, kpiTotal, prio: rank.has(x) ? rank.get(x) : 1e6 + (x.status === 'aman' ? 1 : 0) });
    });
  }

  function asrtCell(a, M) {
    const nf = M.idn.format, cmp = [];
    if (a.avg3 !== null) cmp.push('3 bln: ' + M.idn1.format(a.avg3));
    if (a.ly !== null) cmp.push('thn lalu: ' + nf(a.ly));
    const naik = [a.naik3, a.naikLy].filter(v => v !== null), tone = !naik.length ? '' : naik.every(Boolean) ? 'okc' : naik.some(Boolean) ? 'amb' : 'neg';
    return `<div class="${tone}"><small>Assortment</small><b>${nf(a.now)} SKU</b>${cmp.length ? cmp.map(c => `<em>${M.esc(c)}</em>`).join('') : '<em>belum ada pembanding</em>'}</div>`;
  }

  function row(x, M) {
    const C = window.MHKunjCalc, s = STATUS[x.status], esc = M.esc;
    const sub = [x.pjp ? 'PJP ' + x.pjp : 'Tanpa hari PJP', x.terakhir ? 'order terakhir ' + tgl(x.terakhir) : 'belum order bulan ini'];
    const query = ST.q.trim().toLowerCase();
    if (query && ![x.nama,x.kode,x.pjp].join(' ').toLowerCase().includes(query)) sub.push(chOf(x));
    if (x.bersama) sub.push('toko bersama');
    const mTone = x.minggu >= x.target ? 'okc' : x.status === 'gagal' ? 'neg' : 'amb';
    const kurang = C.JENIS.filter(([j]) => x.kpi[j].kurang.length);
    const det = kurang.length ? `<details class="box kj-d"><summary>SKU KPI yang belum masuk (${M.idn.format(x.kpiKurang)})</summary>` +
      kurang.map(([j, lbl]) => `<p class="kj-j"><b>${esc(lbl)}</b> belum ${x.kpi[j].kurang.length} dari ${x.kpi[j].total}</p><ul class="kj-l">${x.kpi[j].kurang.map(k => `<li>${esc(k.nama)}</li>`).join('')}</ul>`).join('') + '</details>' : '';
    return `<div class="rk"><div class="rk-h"><span class="si ${s[0]}">${svg(s[1])}</span><div class="it-i"><div class="nm">${esc(x.nama)}</div><div class="sk">${esc(sub.join(' · '))}</div></div></div>` +
      `<p class="kj-act">${esc(x.mingguIni && x.status !== 'aman' && x.status !== 'gagal' && x.sisa > 0 ? 'Sudah order minggu ini, lanjut minggu depan' : s[2].replace('3 minggu',x.target+' minggu'))}</p>` +
      `<div class="rk-s"><div class="${mTone}"><small>Minggu order</small><b>${x.minggu} / ${x.target}</b><em>sisa ${x.sisa} minggu</em></div>${asrtCell(x.asrt, M)}` +
      `<div class="${!x.kpiTotal ? '' : x.kpiKurang ? 'amb' : 'okc'}"><small>SKU KPI masuk</small><b>${x.kpiTotal ? M.idn.format(x.kpiTotal - x.kpiKurang) + ' / ' + M.idn.format(x.kpiTotal) : '-'}</b><em>${x.kpiTotal ? 'bulan ini' : 'tidak ada daftar'}</em></div></div>${CTX && todoAktif() ? tdCard(x, M) : det}${CTX && CTX.p6 && CTX.p6.aktif && window.MHKunj6P ? window.MHKunj6P.html(x, CTX) : ''}</div>`;
  }

  function tiles(list, M) {
    const C = window.MHKunjCalc, r = C.ringkas(list), nf = M.idn.format, pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
    return `<div class="kpis">
      <div class="kpi"><div class="l">Order minggu ini</div><div class="v">${nf(r.mingguIni)} / ${nf(r.toko)}</div><div class="s">${pct(r.mingguIni, r.toko)} toko</div></div>
      <div class="kpi"><div class="l">Target ${list[0]?.target || 3} minggu</div><div class="v">${nf(r.aman)}</div><div class="s">target tercapai</div></div>
      <div class="kpi"><div class="l">Perlu dikejar</div><div class="v">${nf(r.kejar + r.kritis)}</div><div class="s">${nf(r.kritis)} harus order tiap minggu</div></div>
      <div class="kpi"><div class="l">Belum order bulan ini</div><div class="v">${nf(r.belumBulanIni)}</div><div class="s">${nf(r.gagal)} gagal target</div></div></div>`;
  }

  function fill() {
    const { M, model, d } = CTX, list = rows(d), q = ST.q.trim().toLowerCase();
    const box = CTX.el, nf = M.idn.format;
    const chList = Array.from(new Set(list.map(chOf).filter(Boolean))).sort(), hList = Array.from(new Set(list.map(x => String(x.pjp || '').trim()).filter(Boolean))).sort((a, b) => (HARI.indexOf(a) + 1 || 99) - (HARI.indexOf(b) + 1 || 99) || a.localeCompare(b));
    if (ST.ch && chList.indexOf(ST.ch) < 0) ST.ch = ''; if (ST.h && hList.indexOf(ST.h) < 0) ST.h = '';
    // Pencarian lintas rute hanya dalam daftar salesman aktif. Filter lama tetap tersimpan.
    const base = list.filter(x => q
      ? [x.nama,x.kode,x.pjp,x.sub,x.ch].join(' ').toLowerCase().includes(q)
      : (!ST.ch || chOf(x) === ST.ch) && (!ST.h || String(x.pjp || '').trim() === ST.h));
    const FL = filters(), cnt = Object.fromEntries(FL.map(([k, , t]) => [k, base.filter(t).length]));
    const selected = q || !(ST.f in cnt) ? 'semua' : ST.f;
    const chips = box.querySelector('#kjCh');
    chips.hidden = !!q;
    box.querySelector('#kjSel').hidden = !!q;
    box.querySelector('#kjSearchScope').hidden = !q;
    box.querySelector('#kjSearchScope').textContent = q ? nf(base.length)+' hasil dari seluruh '+nf(list.length)+' toko' : '';
    const selOpt = (v, l, cur) => `<option value="${M.esc(v)}"${v === cur ? ' selected' : ''}>${M.esc(l)}</option>`, selEl = box.querySelector('#kjSel');
    if (!selEl.dataset.sig || selEl.dataset.sig !== chList.join('|') + '#' + hList.join('|')) {
      selEl.dataset.sig = chList.join('|') + '#' + hList.join('|');
      selEl.innerHTML = (chList.length > 1 ? `<label class="sortsel">Channel: <select id="kjCha" aria-label="Filter channel toko">${selOpt('', 'Semua channel', ST.ch)}${chList.map(c => selOpt(c, c, ST.ch)).join('')}</select></label>` : '') +
        (hList.length > 1 ? `<label class="sortsel">Hari PJP: <select id="kjHr" aria-label="Filter hari PJP">${selOpt('', 'Semua hari', ST.h)}${hList.map(c => selOpt(c, c, ST.h)).join('')}</select></label>` : '');
    }
    const sa = box.querySelector('#kjCha'), sh = box.querySelector('#kjHr'); if (sa) sa.value = ST.ch; if (sh) sh.value = ST.h;
    cnt.semua = list.length;
    const ordered = FL.filter(([k])=>k==='hari').concat(FL.filter(([k])=>k==='semua'),FL.filter(([k])=>k!=='hari' && k!=='semua'));
    chips.innerHTML = ordered.map(([k, lbl]) => `<button type="button" data-kf="${k}" aria-pressed="${selected === k && !(k === 'semua' && (ST.h || ST.ch))}"${cnt[k] ? '' : ' class="z"'}>${M.esc(lbl)} <b>${nf(cnt[k])}</b></button>`).join('');
    const sorter = ST.s === 'nama' ? (a, b) => a.nama.localeCompare(b.nama) : ST.s === 'asrt' ? (a, b) => a.asrt.now - b.asrt.now || a.nama.localeCompare(b.nama) : (a, b) => a.prio - b.prio || a.nama.localeCompare(b.nama);
    const shown = base.filter(FL.find(f => f[0] === selected)[2]).sort(sorter);
    box.querySelector('#kjTiles').innerHTML = tiles(shown, M); box.querySelector('#kjTiles').hidden = !shown.length; kjBadge();
    box.querySelector('#kjMeta').textContent = q ? '' : shown.length === list.length ? nf(list.length) + ' toko' : nf(shown.length) + ' dari ' + nf(list.length) + ' toko';
    box.querySelector('#kjClr').hidden = !ST.q;
    box.querySelector('#kjLs').innerHTML = !shown.length ? `<div class="empty">${q ? 'Tidak ada toko yang cocok. <button type="button" class="lnk" data-kreset="1">Hapus pencarian</button>' : ST.f === 'minggu' ? 'Semua toko sudah order minggu ini.' : ST.f === 'hari' ? 'Tidak ada toko PJP ' + hariIni() + '.' : 'Tidak ada toko di filter ini.'}</div>`
      : `<div class="rk-list">${shown.slice(0, ST.limit).map(x => row(x, M)).join('')}</div>` + (shown.length > ST.limit ? `<button type="button" class="btn plain more" data-kmore="1">Tampilkan lebih banyak (${nf(shown.length - ST.limit)} lagi)</button>` : '');
    LAST = shown;
    if (todoAktif()) tdTerapkan(box);
    tdRekap();
  }

  /* Filter SKU (cari nama, flag, kategori, sudah dibeli) di bagian atas bersama filter toko. Hanya akun salesman; berlaku untuk semua kartu toko. */
  function skuFilter(d, M) {
    if (!todoAktif()) return '';
    const C = window.MHTodoCalc, esc = M.esc, semua = rows(d).reduce((a, x) => a.concat(C.skuSemua(x)), []);
    if (!semua.length) return '';
    const buList = Array.from(new Set(semua.map(i => i.bu).filter(Boolean))).sort(), flagAda = SKU_JENIS.filter(([j]) => semua.some(i => i.jenis === j));
    TD.slItems = { flag: flagAda.map(([j, l]) => ({ v: j, t: l })), bu: buList.map(b => ({ v: b, t: judul(b) })) };
    return `<div class="kj-skuf"><p class="kj-fk">Saring SKU di kartu toko</p><input type="search" class="td-q" placeholder="Cari nama SKU" aria-label="Cari nama SKU" autocomplete="off" value="${esc(TD.f.q)}">` +
      `<div id="kjSl" class="po-fbar"></div>` +
      `<label class="td-sh"><input type="checkbox" class="td-shc"${TD.f.sudah ? ' checked' : ''}><span>Tampilkan yang sudah dibeli bulan ini</span></label></div>`;
  }
  /* Dropdown Flag dan Kategori: slicer bersama (assets/slicer.js), centang beberapa, kosong = semua. */
  const SL_LBL = { flag: 'Flag', bu: 'Kategori' };
  function slRender() {
    const box = CTX && CTX.el.querySelector('#kjSl'); if (!box || !window.MHSlicer) return;
    box.innerHTML = ['flag', 'bu'].map(k => TD.slItems[k].length > 1 ? window.MHSlicer.html({ id: k, label: SL_LBL[k], items: TD.slItems[k], sel: TD.f[k], open: TD.sl[k], q: TD.slq[k] }) : '').join('');
  }
  function slPasang() {
    const box = CTX.el.querySelector('#kjSl'); if (!box || !window.MHSlicer) return;
    slRender();
    window.MHSlicer.bind(box, { sel: k => TD.f[k], items: k => TD.slItems[k], open: TD.sl, q: TD.slq, change: () => { slRender(); kjBadge(); tdTerapkan(); tdRekap(); } });
  }
  function kjBadge() {
    const b = CTX && CTX.el.querySelector('#kjBadge'); if (!b) return;
    const n = (ST.q.trim() ? 0 : Number(!!ST.ch) + Number(!!ST.h)) + (TD.f.flag.size ? 1 : 0) + (TD.f.bu.size ? 1 : 0) + (TD.f.q ? 1 : 0) + (TD.f.sudah ? 1 : 0);
    b.hidden = !n; b.textContent = n + ' aktif';
  }

  function render(el, ctx) {
    const { M, model } = ctx, d = ctx.d(), esc = M.esc;
    CTX = Object.assign({}, ctx, { el, d, repaint: fill });

    if (!window.MHKunjCalc || !d.kunj) {
      el.innerHTML = `<div class="card"><div class="empty">Belum ada data extract bulan ini. Upload Extract DMS lalu muat ulang.</div></div>`; return;
    }
    if (!d.kunj.length) {
      el.innerHTML = `<div class="card"><div class="empty">Tidak ada toko atas nama ${esc(d.nama)} di Outlet Master. Cek kolom Salesman sama dengan tab DSR.</div></div>`; return;
    }
    const key = [model.dt.kode,d.kode,model.periode,model.periodeLihat,hariIni()].join('|');
    if (ST.key !== key) {
      Object.assign(ST, {q:'', f:awal(rows(d)), s:'', limit:60, key, ch:'', h:''});
      TD.rekapTutup = true;
      TD.hps = 0;
      LAST = [];
    }
    const catat = [];
    if (!model.kunjAdaTrend) catat.push('Pembanding assortment muncul setelah trend per outlet diupload.');
    if (!model.kunjAdaKpi) catat.push('Daftar SKU KPI belum diupload.');
    el.innerHTML = `<section class="card kj-top">
      <div class="tb kj-tb"><label class="sbox">${svg('search')}<input type="search" id="kjQ" placeholder="Cari di semua toko" aria-label="Cari nama, kode, atau PJP di semua toko" autocomplete="off" value="${esc(ST.q)}"><button type="button" class="clr" id="kjClr" aria-label="Hapus pencarian"${ST.q ? '' : ' hidden'}>${svg('x')}</button></label>
      <div id="kjSearchScope" role="status" hidden></div>
      <div class="chips" id="kjCh" role="group" aria-label="Filter toko"></div>
      </div>
      <details class="kj-filter"><summary><span class="kj-fl">Filter<i id="kjBadge" hidden></i></span><span id="kjMeta"></span></summary>
      <div class="kj-sel" id="kjSel"></div><div class="tb-meta"><label class="sortsel">Urutkan <select id="kjSort" aria-label="Urutkan daftar toko">${SORT.map(([v, l]) => `<option value="${v}"${v === ST.s ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div><div class="kj-fb2">${skuFilter(d, M)}</div></details></section>
      <section class="card st-top" id="kjTiles"></section>
      <div class="card"><div class="card-head"><div class="ch-t"><h2>Hubungi atau kunjungi ulang</h2><p class="ch-s">${esc(d.nama)} · data s.d. ${esc(tgl(model.kunjTanggal))}</p></div></div>
      <details class="how"><summary>Cara baca</summary><p class="hint">Target: order di ${d.kunj[0].target} minggu berbeda per bulan (Senin sampai Minggu), sama dengan Weekly FOP. Urutan: paling berisiko tidak mencapai target, lalu paling lama tidak order. Assortment = jumlah SKU berbeda bulan ini, dibanding rata-rata 3 bulan terakhir dan tahun lalu. SKU KPI masuk bila terbeli bulan ini.</p></details>
      ${catat.map(c => `<p class="hint">${esc(c)}</p>`).join('')}

      <div id="kjLs"></div></div>`;
    slPasang();
    el.querySelector('#kjTiles').insertAdjacentHTML('afterend', '<section class="card" id="tdRekap" hidden></section>');
    if (todoAktif()) {
      const k = model.dt.kode + '_' + d.kode;
      if (TD.key !== k) { TD.key = k; TD.hps = 0; TD.state = window.MHTodoStore.muat(k); TD.fo = window.MHTodoStore.muatFoto(k); TD.kirim = ''; TD.buka = new Set(); tdSinkron(); }
    }
    el.querySelector('#kjQ').addEventListener('input', e => { ST.q = e.target.value; ST.limit = 60; fill(); });
    el.querySelector('#kjSel').addEventListener('change', e => { if (e.target.id === 'kjCha') ST.ch = e.target.value; else if (e.target.id === 'kjHr') ST.h = e.target.value; else return; if (ST.h && ST.h !== hariIni() && ST.f === 'hari') ST.f = 'semua'; ST.limit = 60; fill(); });
    el.querySelector('#kjSort').addEventListener('change', e => { ST.s = e.target.value; fill(); });
    fill();
  }

  document.addEventListener('click', e => {
    if (!CTX || !CTX.el.contains(e.target)) return;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.hps !== undefined) {
      const v = b.dataset.hps;
      if (v === 'do') {
        const r = window.MHTodoCalc.kosongkan(TD.state, new Date().toISOString());
        TD.state = r.state; TD.hps = 0; tdSimpan(); TD.kirim = '';
        clearTimeout(TD.timer); TD.timer = setTimeout(tdSinkron, 800); tdRekap(); fill();
      } else { TD.hps = +v; tdRekap(); }
      return;
    }
    if (b.dataset.sflag !== undefined) { const v = b.dataset.sflag; if (!v) TD.f.flag.clear(); else if (TD.f.flag.has(v)) TD.f.flag.delete(v); else TD.f.flag.add(v); tdKontrol(); tdTerapkan(); tdRekap(); return; }
    if (b.dataset.stok !== undefined || b.dataset.itn !== undefined) {
      const stok = b.dataset.stok !== undefined, k = stok ? b.dataset.stok : b.dataset.itn, set = stok ? TD.kode : TD.it, box = b.closest('.td-t').querySelector(stok ? '.td-kd' : '.td-itl');
      if (!box) return; if (set.has(k)) set.delete(k); else set.add(k);
      box.hidden = !set.has(k); b.setAttribute('aria-expanded', String(set.has(k))); return;
    }
    if (b.dataset.td) { tdToggle(b); return; }
    if (b.dataset.kf) { if (b.dataset.kf === 'hari' || b.dataset.kf === 'semua') ST.h = ''; if (b.dataset.kf === 'semua') ST.ch = ''; ST.f = b.dataset.kf; ST.limit = 60; fill(); }
    else if (b.id === 'kjClr' || b.dataset.kreset) { ST.q = ''; ST.limit = 60; const i = CTX.el.querySelector('#kjQ'); i.value = ''; fill(); i.focus(); }
    else if (b.dataset.kmore) { ST.limit += 60; fill(); }
  });

  document.addEventListener('toggle', e => {
    const dt = e.target; if (CTX && dt.classList && dt.classList.contains('kj-dash')) { TD.rekapTutup = !dt.open; return; }
    if (!CTX || !dt.classList || !(dt.classList.contains('td') || dt.classList.contains('td-sec')) || !CTX.el.contains(dt)) return;
    if (dt.open) TD.buka.add(dt.dataset.tk); else TD.buka.delete(dt.dataset.tk);
  }, true);

  document.addEventListener('input', e => {
    if (!CTX || !e.target.classList || !e.target.classList.contains('td-q') || !CTX.el.contains(e.target)) return;
    TD.f.q = e.target.value; tdKontrol(); tdTerapkan();
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!CTX || !t.classList || !CTX.el.contains(t)) return;
    if (t.classList.contains('td-shc')) { TD.f.sudah = t.checked; tdKontrol(); tdTerapkan(); }
    else if (t.dataset && t.dataset.fo) tdFoto(t);
  });

  window.MHKunj = { render };
})();
