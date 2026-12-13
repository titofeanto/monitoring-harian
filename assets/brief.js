/* Brief Jasper untuk satu peran. Dibuka dari tombol Brief Jasper (menu samping atau pintasan) di halaman mana pun.
   Brief diunggah pemilik lewat tool upload (halaman PDF jadi gambar), disimpan di Sheet pusat, dan dikirim server hanya untuk peran akun yang masuk:
   salesman membaca halaman SR LMT, akun DT membaca halaman DSS dan OM (OM tidak punya akun sendiri). Isinya memuat nilai insentif internal, jadi tidak ada salinan di repo dan tidak disimpan di perangkat.
   Kode akses dibaca dari penyimpanan yang sama dengan halaman lain; tidak pernah ditulis ke layar atau log. */
(function () {
  const LS_CODE = 'mh_code', PERAN = { sr: 'Salesman', dss: 'DSS', om: 'OM' };
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tgl = iso => /^\d{4}-\d{2}-\d{2}/.test(iso || '') ? +iso.slice(8, 10) + ' ' + BLN[+iso.slice(5, 7) - 1] : '';
  const ST = { peran: '', data: null, cache: {}, zoom: false, load: false, err: '' };
  let dlg = null;
  const kode = () => { try { return localStorage.getItem(LS_CODE) || ''; } catch (e) { return ''; } };
  const el = (t, c, txt) => { const x = document.createElement(t); if (c) x.className = c; if (txt !== undefined) x.textContent = txt; return x; };

  function bangun() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog'); dlg.className = 'brf'; dlg.setAttribute('aria-labelledby', 'brfT');
    dlg.innerHTML = '<header class="brf-h"><div class="brf-t"><h2 id="brfT">Brief Jasper</h2><p id="brfS"></p></div>' +
      '<button type="button" class="brf-zm" id="brfZm" aria-pressed="false">Perbesar</button>' +
      '<button type="button" class="brf-x" id="brfX" aria-label="Tutup"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>' +
      '<div class="brf-tabs" id="brfTabs" role="group" aria-label="Peran" hidden></div><div class="brf-b" id="brfB" tabindex="0"></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click', e => {
      if (e.target === dlg) { dlg.close(); return; }
      if (e.target.closest('#brfX')) { dlg.close(); return; }
      const z = e.target.closest('#brfZm'); if (z) { ST.zoom = !ST.zoom; paint(); return; }
      const t = e.target.closest('[data-brp]'); if (t) { muat(t.dataset.brp); return; }
      if (e.target.closest('#brfRetry')) muat(ST.peran);
    });
    return dlg;
  }

  function paint() {
    const d = ST.data, b = document.getElementById('brfB'), tabs = document.getElementById('brfTabs'), zm = document.getElementById('brfZm'), s = document.getElementById('brfS');
    b.textContent = ''; b.classList.toggle('zoom', ST.zoom); zm.setAttribute('aria-pressed', String(ST.zoom)); zm.hidden = !(d && d.halaman && d.halaman.length);
    if (ST.load) { b.appendChild(el('p', 'brf-i', 'Memuat brief…')); s.textContent = ''; tabs.hidden = true; return; }
    if (ST.err) {
      b.appendChild(el('p', 'brf-i', ST.err)); const r = el('button', 'btn plain', 'Coba lagi'); r.type = 'button'; r.id = 'brfRetry'; b.appendChild(r); s.textContent = ''; tabs.hidden = true; return;
    }
    s.textContent = [d.label, d.diunggah ? 'diupload ' + tgl(d.diunggah) : '', d.boleh && d.boleh.length === 1 ? 'untuk ' + PERAN[d.peran] : ''].filter(Boolean).join(' · ');
    const ada = Object.keys(d.tersedia || {});
    tabs.textContent = ''; tabs.hidden = !((d.boleh || []).length > 1);
    (d.boleh || []).forEach(p => { const x = el('button', '', PERAN[p] || p); x.type = 'button'; x.dataset.brp = p; x.setAttribute('aria-pressed', String(p === d.peran)); if (ada.indexOf(p) < 0) x.className = 'z'; tabs.appendChild(x); });
    if (!d.halaman || !d.halaman.length) {
      b.appendChild(el('p', 'brf-i', 'Brief untuk ' + (PERAN[d.peran] || 'peran ini') + ' belum diupload. Minta Deputy Account Manager mengunggahnya lewat tool upload.')); return;
    }
    d.halaman.forEach(h => {
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(h.img || '')) return;
      const f = el('figure', 'brf-p'), im = new Image(); im.src = h.img; im.alt = 'Halaman ' + h.halaman + ' Jasper Brief untuk ' + (PERAN[d.peran] || ''); im.decoding = 'async';
      f.appendChild(im); f.appendChild(el('figcaption', '', 'Halaman ' + h.halaman)); b.appendChild(f);
    });
  }

  async function muat(peran) {
    const base = (window.APP_CONFIG && window.APP_CONFIG.APPS_SCRIPT_URL) || '', c = kode();
    if (!c) { ST.err = 'Masuk dulu dengan kode akses, lalu buka Brief Jasper lagi.'; ST.data = null; ST.load = false; paint(); return; }
    if (peran && ST.cache[peran]) { ST.data = ST.cache[peran]; ST.err = ''; ST.load = false; ST.peran = peran; paint(); return; }
    ST.load = true; ST.err = ''; paint();
    try {
      const res = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'muatBrief', code: c, peran: peran || '' }) });
      if (!res.ok) throw new Error('http_' + res.status);
      const d = await res.json();
      if (d.error === 'invalid_code') { ST.err = 'Kode akses tidak dikenali. Keluar lalu masuk lagi.'; ST.data = null; }
      else if (d.error || !d.ok) { ST.err = 'Brief belum bisa dimuat (' + (d.message || d.error || 'galat') + ').'; ST.data = null; }
      else { ST.data = d; ST.peran = d.peran; ST.cache[d.peran] = d; }
    } catch (e) { ST.err = 'Brief belum bisa dimuat. Cek sinyal lalu coba lagi.'; ST.data = null; }
    ST.load = false; paint();
  }

  function buka() {
    bangun();
    if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
    muat(ST.peran || '');
  }
  window.MHBrief = { buka, _briefPeran: PERAN };
})();
