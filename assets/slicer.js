/* Slicer bersama: dropdown dengan kolom cari dan centang, model sama dengan PO Monitoring (kelas .po-sl*). Tanpa centang = semua.
   html(o): o = { id, label, items:[{v, t, s}], sel:Set<string>, open, q, all }. Peristiwa dipasang lewat bind(). */
(function () {
  const esc = window.MHUtil.esc;
  const hay = x => (x.t + ' ' + (x.s || '')).toLowerCase();
  function html(o) {
    const n = [...o.sel].filter(v => o.items.some(x => x.v === v)), q = (o.q || '').toLowerCase();
    const sum = !n.length ? o.all || 'Semua' : n.length === 1 ? o.items.find(x => x.v === n[0]).t : n.length + ' dicentang';
    return '<details class="po-sl" id="sl-' + o.id + '" data-slx="' + o.id + '"' + (o.open ? ' open' : '') + '><summary><span class="po-sl-l">' + esc(o.label) + '</span><b>' + esc(sum) + '</b></summary><div class="po-sl-b">' +
      (o.items.length > 6 ? '<div class="sbox po-sl-q"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" data-slq="' + o.id + '" autocomplete="off" placeholder="Cari ' + esc(o.label) + '" aria-label="Cari ' + esc(o.label) + '" value="' + esc(o.q || '') + '"></div>' : '') +
      '<div class="po-sl-a"><button type="button" class="btn plain sm" data-slall="' + o.id + '">Centang semua</button><button type="button" class="btn plain sm" data-slnone="' + o.id + '">Kosongkan</button></div>' +
      '<ul class="po-sl-list">' + o.items.map(x => '<li data-t="' + esc(hay(x)) + '"' + (q && hay(x).indexOf(q) < 0 ? ' hidden' : '') + '><label><input type="checkbox" class="po-slc" data-slc="' + o.id + '" value="' + esc(x.v) + '"' + (o.sel.has(x.v) ? ' checked' : '') + '><span><b>' + esc(x.t) + '</b>' + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span></label></li>').join('') + '</ul></div></details>';
  }
  /* h = { sel(id) -> Set, items(id), open:{}, q:{}, change(id) } */
  function bind(root, h) {
    root.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.slx; if (k) h.open[k] = e.target.open; }, true);
    root.addEventListener('input', e => {
      const k = e.target.dataset && e.target.dataset.slq; if (!k) return;
      const q = e.target.value.trim().toLowerCase(); h.q[k] = e.target.value;
      root.querySelectorAll('#sl-' + k + ' li').forEach(li => { li.hidden = !!q && li.dataset.t.indexOf(q) < 0; });
    });
    const gulir = k => { const l = root.querySelector('#sl-' + k + ' .po-sl-list'); return l ? l.scrollTop : 0; };
    root.addEventListener('change', e => {
      const k = e.target.dataset && e.target.dataset.slc; if (!k) return;
      const s = h.sel(k), v = e.target.value, y = gulir(k); e.target.checked ? s.add(v) : s.delete(v); h.change(k);
      const l = root.querySelector('#sl-' + k + ' .po-sl-list'); if (l) l.scrollTop = y;
      const b = [...root.querySelectorAll('#sl-' + k + ' .po-slc')].find(x => x.value === v); if (b) b.focus({ preventScroll: true });
    });
    root.addEventListener('click', e => {
      const a = e.target.closest('[data-slall]'), n = e.target.closest('[data-slnone]'); if (!a && !n) return;
      const k = a ? a.dataset.slall : n.dataset.slnone, s = h.sel(k);
      if (a) h.items(k).forEach(x => s.add(x.v)); else s.clear();
      h.change(k);
    });
  }
  window.MHSlicer = { html, bind };
})();
