/* Mendaftar semua tombol, tautan, dan kendali yang tampil beserta keterangan hover-nya (assets/petunjuk.js). Dipanggil tip-audit.mjs lewat /__auditframe?p=tip. */
function tulisTip(items, errs) { var s = document.createElement('script'); s.type = 'application/json'; s.id = 'audit'; s.textContent = JSON.stringify({ items: items, errs: errs || [] }).replace(/</g, '\\u003c'); document.body.appendChild(s); }
/* ?m=laku: kejadian pointer tiruan untuk memeriksa kapan balon muncul dan hilang. */
async function lakuTip(w, d) {
  var tunggu = function (n) { return new Promise(function (r) { setTimeout(r, n); }); }, o = {}, b = d.querySelector('[data-act="kirim-row"]');
  var tampak = function () { var t = d.getElementById('mhTip'); return !!t && t.matches(':popover-open'); };
  var gerak = function (el, x, jenis) { var r = el.getBoundingClientRect(); el.dispatchEvent(new w.PointerEvent('pointermove', { bubbles: true, pointerType: jenis || 'mouse', clientX: r.left + x, clientY: r.top + 5 })); };
  gerak(b, 5, 'touch'); await tunggu(600); o.sentuh = tampak();
  gerak(b, 5); await tunggu(100); o.sebelumJeda = tampak(); await tunggu(500);
  var t = d.getElementById('mhTip'), k = t.getBoundingClientRect();
  o.muncul = [].map.call(t.children, function (x) { return x.textContent; }).join(' '); o.dijelaskan = b.getAttribute('aria-describedby') === 'mhTip';
  o.diLayar = k.left >= 0 && k.right <= w.innerWidth && k.top >= 0 && k.bottom <= w.innerHeight;
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); o.esc = tampak();
  var r = b.getBoundingClientRect(); b.dispatchEvent(new w.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', clientX: r.left + 5, clientY: r.top + 5 }));
  gerak(b, 6); await tunggu(600); o.setelahKlik = tampak();
  var z = d.getElementById('poZipBtn'); gerak(z, 5); await tunggu(600); o.title = z.hasAttribute('title');
  d.getElementById('sideLogout').click(); await tunggu(200); var l = d.getElementById('logoutBtn'); gerak(l, 5); await tunggu(600);
  var q = d.getElementById('mhTip').getBoundingClientRect(); o.dialog = tampak() && /Hapus kode/.test(d.getElementById('mhTip').textContent) && q.height > 0;
  return o;
}
setTimeout(function () {
  var f = document.querySelector('iframe'), w = f.contentWindow, d = f.contentDocument, seen = {}, out = [];
  if (/[?&]m=laku/.test(location.search)) { lakuTip(w, d).then(function (o) { tulisTip(o, w.__errs); }, function (e) { tulisTip({}, [String(e)]); }); return; }
  d.querySelectorAll('button,a[href],summary,select,label.btn,[role="tab"],[role="button"],[data-act],[tabindex="0"]').forEach(function (el) {
    if (!el.getClientRects().length || w.getComputedStyle(el).visibility === 'hidden' || el.closest('[inert]') || el.matches('.kt-pv')) return;   // .kt-pv: tabel yang bisa digeser, bukan tombol
    var data = [].filter.call(el.attributes, function (a) { return /^data-/.test(a.name); }).map(function (a) { return a.name.slice(5) + '=' + a.value.slice(0, 18); }).join(' ');
    var it = { tag: el.tagName.toLowerCase(), id: el.id, cls: String(el.getAttribute('class') || '').slice(0, 40), data: data, aria: el.getAttribute('aria-label') || '', t: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50),
      tip: w.MHTip ? w.MHTip.teks(el) : '' };
    var k = [it.tag, it.id.replace(/\d+/g, '#'), it.cls, data.replace(/=[^ ]*/g, ''), it.id || data ? '' : it.t, it.tip].join('|');
    if (seen[k] && (it.tip || !w.MHTip)) return; seen[k] = 1; out.push(it);
  });
  tulisTip(out, w.__errs);
}, 5000);
