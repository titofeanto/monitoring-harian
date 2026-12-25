/* Helper bersama semua halaman. Dimuat sebelum skrip halaman lain. */
(function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Ikon status (komponen .st): satu kosakata di semua halaman. Hanya menampilkan klasifikasi yang sudah ada
     (kelas okc/amb/neg atau level hijau/kuning/merah dari data), tanpa ambang baru. Tidak bergantung pada warna:
     bentuk (centang, jam, silang) dan aria-label teks ikut. */
  const ST = {
    bad: ['Belum capai', '<path d="M8 8l8 8M16 8l-8 8"/>'],
    mid: ['Hampir', '<circle cx="12" cy="12" r="6.5"/><path d="M12 8.5V12l2.4 1.4"/>'],
    ok: ['Tercapai', '<path d="M6 12.5l4 4 8-9"/>'],
  };
  const stIcon = (k, deco) => ST[k] ? `<span class="st ${k}"${deco ? ' aria-hidden="true"' : ` role="img" aria-label="${ST[k][0]}"`}><svg viewBox="0 0 24 24" aria-hidden="true">${ST[k][1]}</svg></span>` : '';
  const stOf = cls => ({ okc: 'ok', amb: 'mid', neg: 'bad', green: 'ok', amber: 'mid', red: 'bad' }[cls] || '');
  const stLegend = () => '<div class="st-legend" role="note"><span class="lg-t">Arti ikon:</span>' +
    ['bad', 'mid', 'ok'].map(k => `<span class="lg-i">${stIcon(k, true)}${ST[k][0]}</span>`).join('') + '</div>';

  /* Tabel urut di browser: judul kolom jadi tombol, klik = naik, lagi = turun, lagi = urutan awal.
     Hanya mengurutkan baris yang sudah dimuat; nilai tidak dihitung ulang. Baris total (tr.tot) tetap di bawah.
     Pakai class "nosort" pada <table> untuk menolak. */
  const NUM = /^[-+]?\s*(?:Rp\.?\s*)?\d[\d.,]*/;
  const numOf = t => {
    const m = NUM.exec(String(t).trim()); if (!m) return null;
    const s = m[0].replace(/Rp\.?/, '').replace(/\s/g, '');
    const n = parseFloat(s.indexOf(',') >= 0 ? s.replace(/\./g, '').replace(',', '.') : (/^[-+]?\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s));
    return isNaN(n) ? null : n;
  };
  const cellOf = (tr, i) => { const c = tr.children[i]; if (!c) return ''; return c.dataset && c.dataset.v != null ? c.dataset.v : c.textContent; };
  function sortTable(table, col, dir) {
    const tb = table.tBodies[0]; if (!tb) return;
    const rows = [...tb.rows], fixed = rows.filter(r => r.classList.contains('tot')), body = rows.filter(r => !r.classList.contains('tot'));
    if (!body.some(r => r.dataset.o != null)) body.forEach((r, i) => { r.dataset.o = i; });
    if (!dir) body.sort((a, b) => a.dataset.o - b.dataset.o);
    else {
      const vals = body.map(r => cellOf(r, col)), nums = vals.map(numOf);
      const numeric = vals.some(v => String(v).trim() !== '') && vals.every((v, i) => String(v).trim() === '' || nums[i] != null);
      const key = new Map(body.map((r, i) => [r, numeric ? nums[i] : String(vals[i]).trim().toLowerCase()]));
      body.sort((a, b) => {
        const x = key.get(a), y = key.get(b);
        const c = numeric ? ((x == null) - (y == null) || x - y) : String(x).localeCompare(String(y), 'id');
        return (dir === 'desc' ? -c : c) || a.dataset.o - b.dataset.o;
      });
    }
    body.concat(fixed).forEach(r => tb.appendChild(r));
  }
  function enhance(table) {
    if (table.classList.contains('nosort') || !table.tHead || !table.tBodies[0] || table.tBodies[0].rows.length < 2 || table.tHead.querySelector('button[data-srt]')) return;
    const hr = table.tHead.rows[table.tHead.rows.length - 1]; if (!hr) return;
    table.classList.add('srt');
    [...hr.cells].forEach((th, i) => {
      const t = th.textContent.trim(); if (!t) return;
      th.setAttribute('aria-sort', 'none'); th.dataset.col = i;
      th.innerHTML = `<button type="button" class="th-b" data-srt="${i}">${th.innerHTML}<span class="th-a" aria-hidden="true"></span></button>`;
    });
  }
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button[data-srt]'); if (!b) return;
    const th = b.parentNode, table = th.closest('table'), col = +b.dataset.srt;
    const cur = th.getAttribute('aria-sort'), next = cur === 'none' ? 'ascending' : cur === 'ascending' ? 'descending' : 'none';
    [...th.parentNode.cells].forEach(x => { if (x.hasAttribute('aria-sort')) x.setAttribute('aria-sort', 'none'); });
    th.setAttribute('aria-sort', next);
    sortTable(table, col, next === 'ascending' ? 'asc' : next === 'descending' ? 'desc' : '');
  });
  const scan = root => (root.querySelectorAll ? root.querySelectorAll('.scroll table') : []).forEach(enhance);
  function watch() {
    scan(document);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { const t = n.closest && n.closest('.scroll table'); if (t) enhance(t); scan(n); } }))).observe(document.body, { childList: true, subtree: true });
  }
  if (typeof document !== 'undefined') { if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch); }

  /** Medali hanya untuk rank server 1-3 dan paling banyak 5 baris pertama (ord = urutan baris dari 0); rank kembar sama-sama bermedali. */
  const isMedal = (rank, ord) => rank >= 1 && rank <= 3 && ord < 5;

  /* ---- Baris KPI sederhana (cincin persen + angka besar + rincian buka-tutup). Hanya presentasi: persen berasal dari
     server atau aktual/target yang sudah ada; cincin dibatasi 0-100 untuk gambar, label teks memakai angka asli dibulatkan.
     Warna: kelas okc/amb/neg atau level server bila ada; bila tidak ada, hijau bila >= 100% selain itu merah (aturan tampilan saja). ---- */
  const RING_R = 42, RING_C = 2 * Math.PI * RING_R;
  const toneOf = (p, cls) => { if (!isFinite(p)) return ''; return stOf(cls) || (p >= 1 ? 'ok' : 'bad'); };
  /** Warna titik/cincin KPI di peringkat total (tampilan saja, mengikuti pola 100% / 70%): >=1 ok, >=0.7 mid, selain itu bad; null/NaN = abu (tanpa data). */
  const kpiTone = p => (typeof p !== "number" || !isFinite(p)) ? "" : p >= 1 ? "ok" : p >= 0.7 ? "mid" : "bad";
  const pctInt = p => Math.round(p * 100);
  const ring = (p, tone, name) => {
    if (typeof p !== 'number' || !isFinite(p)) return '';
    const n = pctInt(p), dash = Math.max(0, Math.min(1, p)) * RING_C;
    return `<svg class="ring" data-tone="${tone || ''}" viewBox="0 0 100 100" role="img" aria-label="${esc(name)}: ${n}%"><circle class="rg-t" cx="50" cy="50" r="${RING_R}"/>` +
      `<circle class="rg-f" cx="50" cy="50" r="${RING_R}" stroke-dasharray="${dash.toFixed(1)} ${RING_C.toFixed(1)}" transform="rotate(-90 50 50)"/><text class="rg-x" x="50" y="50" dy=".35em" text-anchor="middle">${n}%</text></svg>`;
  };
  /* ---- Aturan warna semua bar (keputusan pemilik 2026-12-14): bandingkan capaian dengan timegone (TF = hari kerja berjalan / hari kerja bulan ini).
     Capaian >= TF hijau, kurang dari TF tetapi masih dalam 10% dari TF (>= 90% TF) kuning, sisanya merah. Setiap bar punya garis TF.
     TF diisi halaman Monitoring Harian dari HK berjalan dan total di CONFIG DT (tfSet), diingat di perangkat untuk halaman lain; tanpa itu dipakai hari kerja
     Senin sampai Sabtu di kalender (tanpa hari libur). ---- */
  const TF_KEY = 'mh_tf', TF = { v: NaN };
  const ymNow = () => { const d = new Date(Date.now() + 9 * 36e5); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
  const tfKalender = () => {
    const d = new Date(Date.now() + 9 * 36e5), y = d.getUTCFullYear(), m = d.getUTCMonth(), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let tot = 0, run = 0; for (let i = 1; i <= last; i++) { if (new Date(Date.UTC(y, m, i)).getUTCDay() === 0) continue; tot++; if (i <= d.getUTCDate()) run++; }
    return tot ? run / tot : NaN;
  };
  /** TF kuartal untuk KPI kuartalan (Banded EVB): hari kerja kuartal berjalan sampai kemarin / total hari kerja kuartal (Senin sampai Sabtu, tanpa tanggal libur 'YYYY-MM-DD'). Hari pertama kuartal dihitung 1 hari supaya tidak 0. */
  const LIBUR_KEY = 'mh_libur';
  const liburSet = l => { try { if (Array.isArray(l) && l.length) localStorage.setItem(LIBUR_KEY, JSON.stringify(l)); } catch (e) { /* mode privat */ } };
  const tfKuartal = (libur, now) => {
    const w = new Date((now && isFinite(now.getTime && now.getTime()) ? now : new Date()).getTime() + 9 * 36e5), y = w.getUTCFullYear(), q0 = Math.floor(w.getUTCMonth() / 3) * 3, hari = Date.UTC(y, w.getUTCMonth(), w.getUTCDate()), L = libur || (() => { try { const a = JSON.parse(localStorage.getItem(LIBUR_KEY) || 'null'); return Array.isArray(a) ? a : []; } catch (e) { return []; } })();
    let tot = 0, run = 0;
    for (let t = Date.UTC(y, q0, 1); t < Date.UTC(y, q0 + 3, 1); t += 864e5) {
      const d = new Date(t); if (d.getUTCDay() === 0 || L.indexOf(d.toISOString().slice(0, 10)) >= 0) continue;
      tot++; if (t < hari) run++;
    }
    return tot ? Math.max(run, 1) / tot : NaN;
  };
  const tfSet = v => { if (!(isFinite(v) && v > 0)) return; TF.v = Math.min(1, v); try { localStorage.setItem(TF_KEY, JSON.stringify({ m: ymNow(), v: TF.v })); } catch (e) { /* mode privat */ } };
  const tf = () => {
    if (isFinite(TF.v)) return TF.v;
    try { const o = JSON.parse(localStorage.getItem(TF_KEY) || 'null'); if (o && o.m === ymNow() && isFinite(o.v) && o.v > 0) return Math.min(1, o.v); } catch (e) { /* salinan rusak */ }
    return tfKalender();
  };
  /** 'ok' (hijau) bila p >= tf, 'mid' (kuning) bila p >= 0,9 x tf, selain itu 'bad' (merah); '' bila p bukan angka. tf kosong = 100%. */
  const toneTF = (p, t) => { if (typeof p !== 'number' || !isFinite(p)) return ''; const x = isFinite(t) && t > 0 ? Math.min(1, t) : 1; return p >= x ? 'ok' : p >= 0.9 * x ? 'mid' : 'bad'; };
  /** Garis TF untuk di dalam bar (bar harus position:relative). */
  const tfMark = t => isFinite(t) && t > 0 ? `<u class="tf-m" style="left:${(Math.min(1, t) * 100).toFixed(1)}%" aria-hidden="true"></u>` : '';
  /** Bar penuh dengan warna menurut TF dan garis TF. cls = kelas tambahan (mis. js-bar). t = TF (bawaan tf()). */
  const tgBar = (p, cls, t) => { const x = t === undefined ? tf() : t, v = isFinite(p) ? Math.max(0, Math.min(1, p)) : 0; return `<div class="tg-bar${cls ? ' ' + cls : ''}" data-tf="1" data-tone="${toneTF(p, x)}" aria-hidden="true"><i style="width:${(v * 100).toFixed(1)}%"></i>${tfMark(x)}</div>`; };
  const barThin = (p, tone, t) => { const x = t === undefined ? tf() : t; return `<div class="bar-thin" data-tf="1" data-tone="${toneTF(p, x)}" aria-hidden="true"><i style="width:${(isFinite(p) ? Math.max(0, Math.min(1, p)) * 100 : 0).toFixed(0)}%"></i>${tfMark(x)}</div>`; };
  /** Item rincian: nama + (persen) | Sisa Target; bar tipis; angka capaian | angka target. */
  const barItem = o => `<div class="bar-item"><div class="bi-h"><b>${esc(o.name)}${isFinite(o.p) ? ` <span class="bi-p">(${pctInt(o.p)}%)</span>` : ''}</b>${o.sisa ? `<span class="bi-s">Sisa Target: ${esc(o.sisa)}</span>` : ''}</div>` +
    (isFinite(o.p) ? barThin(o.p, o.tone) : '') + `<div class="bi-f"><span>${esc(o.left)}</span><span>${esc(o.right)}</span></div></div>`;
  const OPEN = {};
  const CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  /** o: {id, name, icon (html ikon status), p (pecahan, NaN = tanpa target: tanpa cincin dan panah), tone, big, target, sisa, detail (html)} */
  const kpiRow = o => {
    const has = typeof o.p === 'number' && isFinite(o.p), exp = !!(o.detail && has && OPEN[o.id]), det = o.detail && has, tt = has ? toneTF(o.p, o.t === undefined ? tf() : o.t) : '';
    o = Object.assign({}, o, { tone: tt || o.tone });   // warna cincin dan bar mengikuti aturan TF
    return `<div class="kpi-row${has ? '' : ' no-ring'}" data-tone="${has ? o.tone || '' : ''}"><div class="kr-main">${ring(o.p, o.tone, o.name)}${has ? `<b class="kr-pc" aria-hidden="true">${pctInt(o.p)}%</b><span class="kr-bar" data-tf="1" aria-hidden="true"><i style="width:${(Math.max(0, Math.min(1, o.p)) * 100).toFixed(0)}%"></i>${tfMark(o.t === undefined ? tf() : o.t)}</span>` : ''}` +
      `<div class="kr-body"><div class="kpi-name">${o.icon || ''}<span>${o.name}</span></div><div class="kpi-big">${o.big}</div>` +
      `<div class="kpi-meta">${o.target ? `<span>Target ${o.target}</span>` : ''}${o.sisa ? `<span>Sisa Target ${o.sisa}</span>` : ''}${o.meta || ''}</div></div>` +
      (det ? `<button type="button" class="kpi-toggle" data-kt="${esc(o.id)}" aria-expanded="${exp}" aria-controls="kd-${esc(o.id)}" aria-label="Rincian ${esc(String(o.name).replace(/<[^>]*>/g, ''))}">${CHEV}</button>` : '') + '</div>' +
      (det ? `<div class="kpi-detail" id="kd-${esc(o.id)}"${exp ? '' : ' hidden'}>${o.detail}</div>` : '') + '</div>';
  };
  if (typeof document !== 'undefined') document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button.kpi-toggle'); if (!b) return;
    e.stopPropagation();
    const d = document.getElementById(b.getAttribute('aria-controls')); if (!d) return;
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open)); d.hidden = !open; OPEN[b.dataset.kt] = open;
  }, true);

  /* Layar login bersama (lihat DESIGN.md "Login"): nama dan tagline aplikasi dari MH_APP_NAME / MH_APP_TAGLINE, tombol tampilkan/sembunyikan kode,
     dan aria-invalid pada kolom saat ada pesan galat. Tidak menyentuh mekanisme login halaman. */
  function initLogin() {
    const $ = id => document.getElementById(id), inp = $('codeInput'), eye = $('codeToggle'), err = $('loginErr');
    if (!inp) return;
    const nm = window.MH_APP_NAME, tg = window.MH_APP_TAGLINE;
    if (nm) [].forEach.call(document.querySelectorAll('[data-app-name]'), el => { el.textContent = nm; });
    if (nm) [].forEach.call(document.querySelectorAll('img.lg-logo'), el => { el.alt = nm; });
    if (tg) [].forEach.call(document.querySelectorAll('[data-app-tagline]'), el => { el.textContent = tg; });
    if (eye) eye.addEventListener('click', () => {
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      eye.textContent = show ? 'Sembunyikan' : 'Tampilkan';
      eye.setAttribute('aria-pressed', String(show));
      inp.focus();
    });
    /* Penanda Caps Lock buatan sendiri (indikator bawaan Safari disembunyikan lewat CSS karena tampil kurus di dalam kolom). */
    const caps = document.createElement('p');
    caps.className = 'lg-caps'; caps.id = 'capsInfo'; caps.hidden = true; caps.setAttribute('role', 'status');
    caps.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l7 8h-4v4H9v-4H5zM9 20h6"/></svg><span>Caps Lock aktif</span>';
    const box = inp.closest('.lg-input'); if (box && box.parentNode) box.parentNode.insertBefore(caps, box.nextSibling);
    const cek = e => { const on = !!(e.getModifierState && e.getModifierState('CapsLock')); if (caps.hidden === on) caps.hidden = !on; };
    inp.addEventListener('keydown', cek); inp.addEventListener('keyup', cek);
    inp.addEventListener('blur', () => { caps.hidden = true; });
    if (err) {
      const sync = () => { if (err.textContent) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); };
      new MutationObserver(sync).observe(err, { childList: true, characterData: true, subtree: true });
      inp.addEventListener('input', () => { if (inp.getAttribute('aria-invalid')) inp.removeAttribute('aria-invalid'); });
      sync();
    }
  }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initLogin); else initLogin(); }

  /* Respons server harus objek biasa. `null`, angka, teks, array dari proxy/Apps Script rusak jangan sampai memicu TypeError. */
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const needObj = v => { if (isObj(v)) return v; const e = new Error('Server Apps Script bermasalah: respons tidak dikenali. Coba lagi sebentar lagi.'); e.bad = true; throw e; };

  /* Benang merah: satu sumber kalimat "apa gunanya untuk saya" untuk semua halaman. [manfaat, komponen Jasper yang dibantu] */
  const JALUR = {
    hadir: ['Kunjungan pertama tepat waktu menjaga syarat dasar', 'Jasper'],
    ps: ['Toko yang Perfect Store membuka tambahan insentif', 'BU Partnership'],
    banded: ['Toko mendapat nilai tambah, jadi order lebih mudah', 'SSV'],
    fop: ['Toko yang order tiap minggu membuat SSV tidak menumpuk di akhir bulan', 'SSV'],
    asrt: ['Makin banyak SKU di tiap toko, makin banyak norms dan SKU Fokus tercapai', 'Pasti Untung Pasti Laku dan SKU Fokus'],
    foto: ['Foto pajangan dan banded yang rapi menolong toko lolos Perfect Store', 'BU Partnership'],
    bup: ['Toko dapat insentif kalau sewa pajangan (AOE) dan target OT tercapai, jadi toko ikut mendorong order', 'SSV'],
    tema: ['Tiap SKU tematik tercapai menambah insentif SKU bila syarat ECO terpenuhi', 'insentif SKU'],
  };
  const jalur = k => JALUR[k] ? JALUR[k][0] + '. Membantu <b>' + JALUR[k][1] + '</b>' : '';
  function isiJalur() {
    document.querySelectorAll('[data-jalur]').forEach(el => {
      const k = el.dataset.jalur;
      if (!JALUR[k]) return;
      el.innerHTML = '<details><summary>Kaitan dengan Jasper</summary><span>' + jalur(k) + '</span></details><a href="index.html#jas">Jasper Saya</a>';
    });
  }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', isiJalur); else isiJalur(); }

  /* Varian toko untuk Banded dan Weekly FOP: 'pilihan' = toko pilihan HO (bawaan), 'semua' = semua outlet aktif. Salesman selalu semua outlet (diatur server). */
  const TOKO_KEY = 'mh_toko_view';
  const TOKO_LABEL = { pilihan: 'Toko pilihan HO', semua: 'Semua outlet' };
  const MHToko = {
    get() { try { return window.localStorage.getItem(TOKO_KEY) === 'semua' ? 'semua' : 'pilihan'; } catch (e) { return 'pilihan'; } },
    set(v) { try { window.localStorage.setItem(TOKO_KEY, v === 'semua' ? 'semua' : 'pilihan'); } catch (e) { /* mode privat */ } },
    bolehPilih: peran => peran !== 'sales',
    label: v => TOKO_LABEL[v === 'semua' ? 'semua' : 'pilihan'],
    /** Teks selisih JJ dan HO (dari ?view=banding) untuk dikirim sebagai feedback ke HO. */
    bandingTeks(b) {
      const pc = v => Math.round(v * 100) + '%', tg = t => String(t || '').slice(0, 10);
      const out = ['Banding JJ dengan HO · ' + ((b.dt && b.dt.nama) || '') + ' · data JJ ' + tg(b.tanggalData) + ' (toko pilihan HO)'];
      (b.rows || []).forEach(r => {
        const j = r.jj && r.jj.n ? 'JJ ' + r.jj.hit + ' dari ' + r.jj.n + ' (' + pc(r.jj.pct) + ')' : 'JJ belum ada';
        const h = r.ho ? 'HO ' + pc(r.ho.pct) : 'HO belum ada';
        out.push(r.label + ': ' + j + ', ' + h + (r.selisih === null || r.selisih === undefined ? '' : ', selisih ' + (r.selisih > 0 ? '+' : '') + r.selisih + ' poin' + (r.perhatian ? ' (perlu dicek)' : '')));
      });
      return out.join('\n');
    },
    param(peran) { return MHToko.bolehPilih(peran) ? '&toko=' + MHToko.get() : ''; },
  };
  window.MHToko = MHToko;

  // Kode salesman dapat berulang di DT lain. Data lama tanpa DT harus unik.
  function rankRow(data,kode,periode,dt) {
    const t = data?.total;
    if (!t || (periode && data.bulan && data.bulan !== periode)) return null;
    const rows = [...(t.rows || []), ...(t.belumCukup || [])].filter(r => String(r.kode) === String(kode));
    const exact = dt ? rows.filter(r => String(r.dt_kode) === String(dt)) : rows;
    if (exact.length) return exact.length === 1 ? exact[0] : null;
    return rows.length === 1 && !rows[0].dt_kode ? rows[0] : null;
  }

  window.MHUtil = { rankRow, JALUR, jalur, isObj, needObj, esc, isMedal, stIcon, stOf, stLegend, numOf, sortTable, toneOf, kpiTone, ring, barThin, barItem, kpiRow, tf, tfSet, tfKuartal, liburSet, toneTF, tfMark, tgBar };
})();
