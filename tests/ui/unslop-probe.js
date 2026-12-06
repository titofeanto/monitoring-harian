// Probe aturan "flat UI": satu tombol terisi per layar, link bergaris bawah, tab aktif bertanda. Dimuat oleh unslop-frame.html.
(function () {
  var f = document.querySelector('iframe');
  function run() {
    var w = f.contentWindow, d = f.contentDocument;
    var st = d.createElement('style'); st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; d.head.appendChild(st);
    function vis(el) { for (var e = el; e && e !== d.documentElement; e = e.parentElement) { if (e.hidden || e.inert) return false; var c = w.getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') return false; } var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
    function sel(el) { var s = el.tagName.toLowerCase(); var c = (typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.'); if (c) s += '.' + c; if (el.id) s += '#' + el.id; return s; }
    function rgb(c) { var m = c.match(/rgba?\(([^)]+)\)/); if (!m) return [255, 255, 255]; return m[1].split(/[ ,/]+/).filter(Boolean).slice(0, 3).map(Number); }
    function strong(c) { var v = rgb(c), l = (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255; return l < .3 || (v[0] > 200 && v[1] > 120 && v[2] < 90); }
    function alpha(c) { var m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 0; var p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? +p[3] : 1; }
    var out = { filled: [], links: [], tabs: [], text: [], pressedFill: [] };
    d.querySelectorAll('button,a[href],summary,[role=button]').forEach(function (el) {
      if (!vis(el) || el.closest('dialog:not([open])')) return;
      var cs = w.getComputedStyle(el), txt = (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28);
      var isTab = el.getAttribute('role') === 'tab';
      var isPress = el.hasAttribute('aria-pressed') || el.getAttribute('aria-current');
      if (isTab) { out.tabs.push({ sel: sel(el), t: txt, sel_: el.getAttribute('aria-selected'), bg: cs.backgroundColor, bb: cs.borderBottomWidth, bs: cs.boxShadow.slice(0, 40), td: cs.textDecorationLine, fw: cs.fontWeight }); return; }
      if (el.tagName !== 'SUMMARY' && alpha(cs.backgroundColor) > .5 && strong(cs.backgroundColor) && el.getBoundingClientRect().height >= 30 && !isPress && !el.closest('.side,.top,.modal-head,.skc,.po-h3,.side-i')) out.filled.push({ sel: sel(el), t: txt, bg: cs.backgroundColor });
      if ((el.tagName === 'BUTTON' || el.tagName === 'A') && alpha(cs.backgroundColor) < .1 && cs.boxShadow === 'none' && parseFloat(cs.borderTopWidth) === 0 && parseFloat(cs.borderBottomWidth) === 0 && cs.textDecorationLine.indexOf('underline') < 0 && !el.closest('.side,.top,.rk,.st-sum,.pd-l,.modal-head') && txt) out.text.push({ sel: sel(el), t: txt });
      if (el.tagName === 'A' && !el.classList.contains('btn') && cs.textDecorationLine.indexOf('underline') < 0 && !el.closest('.side,.top,nav,.identity-strip,.tabbar')) out.links.push({ sel: sel(el), t: txt, parent: sel(el.parentElement) });
      if (isPress && alpha(cs.backgroundColor) > .5 && strong(cs.backgroundColor)) out.pressedFill.push({ sel: sel(el), t: txt });
    });
    var s = d.createElement('script'); s.type = 'application/json'; s.id = 'unslop'; s.textContent = JSON.stringify(out); document.body.appendChild(s);
  }
  f.addEventListener('load', function () { setTimeout(run, 4000); });
})();
