# Ikon aplikasi dari tanda JJ. Render master 1024 px dengan Chrome headless (di bawah ~500 px render headless terpotong),
# lalu perkecil dengan: sips -z <n> <n>. Pemetaan berkas: a=ikon-512/192/monogram, m=maskable, t=apple-touch, sq=ikon-resmi, g=monogram-56/112, f16/f32/f48=favicon.
D='M10 56 A50 50 0 0 1 110 56 Z M70 64 H110 V110 A50 50 0 0 1 60 160 L60 160 A50 50 0 0 1 10 110 H40 A30 30 0 0 0 70 140 Z M56 14 H64 V56 H56 Z M70 104 L94 80 V104 Z'
N=1024
def icon(k,r):
    h=N*k; s=h/160; w=120*s
    return f'<!doctype html><html><body style="margin:0;background:transparent"><svg style="display:block" xmlns="http://www.w3.org/2000/svg" width="{N}" height="{N}" viewBox="0 0 {N} {N}"><rect width="{N}" height="{N}" rx="{r*N}" fill="#0F0F10"/><g transform="translate({(N-w)/2},{(N-h)/2}) scale({s})"><path d="{D}" fill="#F5A623" fill-rule="evenodd"/></g></svg></body></html>'
for name,k,r in [('a',.62,.22),('m',.5,0),('t',.6,0),('f48',.72,.2),('f32',.74,.2),('f16',.8,.18),('g',.66,.22),('sq',.62,0)]:
    open(f'{name}.html','w').write(icon(k,r))
