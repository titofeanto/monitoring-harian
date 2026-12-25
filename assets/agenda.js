/* Agenda Jasper. Semua angka berasal dari model DT yang sudah dibatasi server. */
(function () {
  const esc = window.MHUtil.esc, rp = n => window.MonitoringHarian.rp(n);
  const pct = n => n == null || !Number.isFinite(n) ? '–' : Math.round(n*100)+'%';
  const states = new WeakMap();
  const rows = a => a.map(([title,sub,val]) => `<div class="ag-row"><span><b>${esc(title)}</b><small>${esc(sub)}</small></span><strong>${esc(val)}</strong></div>`).join('');
  const card = (title,sub,body) => `<section class="card st-top"><h2>${esc(title)}</h2><p>${esc(sub)}</p>${body}</section>`;
  function metrics(d) {
    return [['Omzet',d.ss.aktual,d.ss.target],['Assortment',d.asrt.aktual,d.asrt.target],['Toko transaksi',d.eco.tx,d.eco.pjp]];
  }
  function warnings(d,m,v) {
    const list = [];
    for (const [name,a,t] of metrics(d)) {
      if (!t || a>=t || !m.hkRun || !v.sisa) continue;
      const factor = a>0 ? (t-a)*m.hkRun/(a*v.sisa) : Infinity;
      if (factor>1.001) list.push([name, name==='Omzet'?'Kejar toko dengan omzet turun':name==='Assortment'?'Cek SKU yang belum dibeli ulang':'Buka toko PJP tanpa transaksi',isFinite(factor)?pct(factor)+' dari laju':'Belum bergerak']);
    }
    const fop = (d.kunj||[]).filter(o=>o.status!=='gagal' && o.minggu<o.target && !o.mingguIni);
    if(v.sisa && fop.length) list.push(['Weekly FOP','Prioritaskan order minggu ini',fop.length+' toko']);
    if (v.hadir && v.hadir.ok < v.hadir.tot) list.push(['Kehadiran','Periksa jam dan lokasi kunjungan pertama',(v.hadir.tot-v.hadir.ok)+' hari']);
    if(v.sisa && d.eco.tx>=d.eco.pjp && d.bp.aktual<d.bp.target) list.push(['Cakupan toko','Periksa target BP dan daftar PJP','Sisa ECO habis']);
    if (v.sisa && d.lines.length) list.push(['Peluang SKU','Buka Simulator insentif di Jasper Saya',d.lines.length+' baris']);
    return list;
  }
  function cutoff(m,n) {
    if (!n) return 0;
    const off = new Set(m.libur);
    for (let i=1;i<=31;i++) {
      const iso=m.periode+'-'+String(i).padStart(2,'0'), date=new Date(iso+'T00:00:00Z');
      if (date.getUTCDate()!==i) break;
      if (date.getUTCDay() && !off.has(iso) && !--n) return i;
    }
    return 0;
  }
  function compare(m,d,old) {
    const before=old.dsrList.find(r=>r.kode===d.kode);
    if (!before || !m.lastDay || !old.lastDay || old.dt.kode!==m.dt.kode) return null;
    let n=Math.min(m.hkRun,old.hkTotal);
    while(n && (cutoff(m,n)>m.lastDay || cutoff(old,n)>old.lastDay)) n--;
    if (!n) return null;
    function sum(model,dsr) {
      const end=cutoff(model,n), shops=new Map();
      let total=0;
      for(const r of dsr.transaksi) {
        if (!r.iso.startsWith(model.periode+'-') || +r.iso.slice(8,10)>end) continue;
        const o=shops.get(r.o)||{g:0,sku:new Map()};
        o.g+=r.g; total+=r.g;
        if(r.sku) o.sku.set(r.sku,(o.sku.get(r.sku)||0)+r.q);
        shops.set(r.o,o);
      }
      return {total,shops};
    }
    const a=sum(m,d), b=sum(old,before), lost=[];
    for(const o of d.toko) {
      const prev=b.shops.get(o.kode), now=a.shops.get(o.kode);
      if (!prev || prev.g<=0) continue;
      const sku=[...prev.sku].filter(([s,q])=>q>0 && !(now?.sku.get(s)>0)).map(([s])=>s);
      const gap=prev.g-(now?.g||0);
      if (gap>0 || sku.length) lost.push({o,sku,gap});
    }
    return {n,now:a.total,prev:b.total,lost:lost.sort((a,b)=>b.gap-a.gap)};
  }
  function mount(el,ctx,x,v) {
    const {d,model:m,M}=x, now=new Date(Date.now()+32400000), day=now.toISOString().slice(0,10);
    const tabs=['Ringkas','Briefing','Peluang','Riwayat',...(!m.sales?['Tim']:[])];
    if (!states.has(m)) states.set(m,{tab:0,months:3});
    const st=states.get(m);
    if (st.person!==d) { st.person=d; st.tab=0; }
    const host=document.createElement('div');
    host.className='ag'; el.prepend(host);
    const key=(id,who=d)=>JSON.stringify(['jasper',day,m.dt.kode,m.periode,who.kode,m.sales?'sales':'tim',id]);
    function check(id,title,desc,who=d) {
      const k=key(id,who); let done=false;
      try { done=localStorage.getItem(k)==='1'; } catch {}
      return `<label class="ag-check"><input type="checkbox" aria-label="${esc(id==='coach'?'Coaching '+who.nama:title+' '+desc)}" data-ag-key="${esc(k)}" ${done?'checked':''}><span><b>${esc(title)}</b><small>${esc(desc)}</small></span></label>`;
    }
    function briefing() {
      const live=v.sisa && !m.periodeLihat;
      const targets=live?metrics(d).filter(([,a,t])=>t>0&&a<t).map(([name,a,t])=>{
        const need=Math.ceil((t-a)/v.sisa);
        return check(name,name==='Omzet'?M.rpFull(need):need+(name==='Assortment'?' lines':' toko'),name+' per hari menuju 100%');
      }).join(''):'';
      const w=warnings(d,m,v);
      const hour=now.getUTCHours(), greet=hour<11?'pagi':hour<15?'siang':hour<19?'sore':'malam';
      const focus=v.langkah[0];
      const result=!live?'Periode selesai':focus?focus.comp+' · '+focus.text+' lagi ke '+focus.name:'Periksa capaian terbaru';
      return card('Selamat '+greet+', '+d.nama,day+' WIT · '+v.sisa+' hari kerja tersisa',
        `<div class="ag-lead"><small>Fokus hari ini</small><b>${esc(result)}</b>${focus?'<span>Potensi +'+M.rpFull(focus.gain)+'</span>':''}</div>`+
        (targets?targets+'<p data-progress></p>':'<p>Tidak ada target harian yang perlu dikejar.</p>'))+
        card('Perlu perhatian','Laju harian yang dibutuhkan dibanding rata-rata sejauh ini.',rows(w)||'<p>Belum ada peringatan dari data yang tersedia.</p>');
    }
    function archive() {
      const per=M.shiftPeriode(m.periode,-1);
      const c=st.old && compare(m,d,st.old);
      if(c) return card('Perbandingan '+c.n+' hari kerja','Omzet faktur bertanggal dengan kode toko · '+per+' vs '+m.periode,
        rows([['Bulan lalu',per,rp(c.prev)],['Bulan terpilih',m.periode,rp(c.now)],['Perubahan','Periode setara',rp(c.now-c.prev)]]));
      return card('Perbandingan hari kerja',st.error|| (st.old?'Data belum cukup untuk dibandingkan.':m.arsip.includes(per)?'Gunakan arsip '+per+' untuk membandingkan tanggal transaksi.':'Arsip DMS '+per+' belum tersedia.'),
        m.arsip.includes(per)&&!st.old?`<button class="btn plain" data-archive ${st.loading?'disabled':''}>${st.loading?'Memuat…':'Bandingkan bulan lalu'}</button>`:'');
    }
    function peluang() {
      const skuToko=new Set(d.lines.map(l=>l.outlet));
      const list=(d.kunj||[]).map(o=>{
        const reasons=[];
        if(o.asrt.avg3>0 && !o.asrt.now) reasons.push('Pernah belanja, belum order');
        if(o.asrt.avg3>o.asrt.now) reasons.push('Kurang '+Math.ceil(o.asrt.avg3-o.asrt.now)+' SKU dari rerata');
        if(o.status!=='gagal' && !o.mingguIni && o.minggu<o.target) reasons.push('Kejar FOP');
        if(skuToko.has(o.kode)) reasons.push('Peluang SKU');
        return [o.nama,reasons.join(' · '),o.pjp,reasons.length];
      }).filter(r=>r[3]).sort((a,b)=>b[3]-a[3]);
      const c=st.old && compare(m,d,st.old);
      return card('Peluang lintas KPI','Urutan berdasarkan jumlah peluang. Riwayat SKU memakai hingga tiga bulan terakhir.',rows(list.slice(0,10))||'<p>Belum ada peluang teridentifikasi.</p>')+'<div>'+archive()+
        (c?card('Toko untuk dihubungi','Selisih omzet positif menunjukkan potensi pemulihan, bukan jaminan order.',rows(c.lost.map(r=>[r.o.nama,r.sku.length?'SKU belum berulang: '+r.sku.join(', '):'Omzet turun',r.gap>0?rp(r.gap):'–']))||'<p>Tidak ada penurunan terdeteksi.</p>'):'')+'</div>';
    }
    function history() {
      const h=d.histori.slice(0,st.months), valid=h.filter(r=>r.total!=null);
      let streak=0;
      for(const r of h){if(!(r.target>0 && r.total>=r.target)) break;streak++;}
      const max = Math.max(1,...valid.map(r=>r.total));
      const chart = valid.length ? '<div class="ag-chart" aria-hidden="true">'+[...h].reverse().map(r=>
        `<div><i style="height:${r.total==null?0:Math.max(2,Math.round(80*r.total/max))}px"></i><small>${r.per.slice(-2)}</small></div>`).join('')+'</div>' : '';
      const badges=[];
      if(d.ss.target>0 && d.ss.aktual>=d.ss.target) badges.push('Target SSV tercapai');
      if(streak) badges.push(streak+' bulan beruntun mencapai SSV');
      if(valid.length>=2 && d.ss.aktual>Math.max(...valid.map(r=>r.total))) badges.push('Rekor omzet periode ini');
      if(v.c.parts.length && v.c.parts.every(p=>p.tier==='juara')) badges.push('Jasper Champion');
      return card('Riwayat bulanan',valid.length+' dari '+st.months+' bulan memiliki data omzet. Nilai insentif mengikuti hasil yang disimpan.',
        '<div class="ag-tabs">'+[3,6,12].map(n=>`<button data-month="${n}" aria-pressed="${n===st.months}">${n} bulan</button>`).join('')+'</div>'+
        chart+rows(h.map(r=>[r.per,r.total==null?'Belum tersedia':'SSV '+pct(r.target?r.total/r.target:null)+' · ECO '+pct(r.eco)+' · ASRT '+pct(r.asrt)+' · Insentif '+(r.inc==null?'–':rp(r.inc)),r.total==null?'–':rp(r.total)])))+
        '<div>'+card('Pencapaian','Berdasarkan bulan terpilih dan riwayat yang tersedia. Tidak mengubah insentif.',badges.map(b=>'<div class="ag-lead"><b>★ '+esc(b)+'</b></div>').join('')||'<p>Capai 100% SSV untuk membuka lencana target.</p>')+archive()+'</div>';
    }
    function team() {
      const team=window.MHJasper.tim(m);
      const lag=team.filter(r=>r.gap>0);
      const plan=team.map(r=>{
        const s=v.sisa?M.stepsOf(r.d,m.rules,v.sisa)[0]:null;
        const sim=M.zeroSim();
        if(m.hkRun && v.sisa){
          sim.ss=Math.round(Math.max(0,r.d.ss.aktual)*v.sisa/m.hkRun);
          sim.asrt=Math.floor(Math.max(0,r.d.asrt.aktual)*v.sisa/m.hkRun);
          sim.eco=Math.min(Math.max(0,r.d.eco.pjp-r.d.eco.tx),Math.floor(r.d.eco.tx*v.sisa/m.hkRun));
        }
        const target=M.zeroSim();
        if(v.sisa){
          target.ss=Math.ceil(Math.max(0,r.d.ss.target-r.d.ss.aktual));
          target.asrt=Math.ceil(Math.max(0,r.d.asrt.target-r.d.asrt.aktual));
          target.eco=Math.max(0,r.d.eco.pjp-r.d.eco.tx);
        }
        const risk=Math.max(0,M.calc(r.d,m.rules,target).total-M.calc(r.d,m.rules,sim).total);
        return {...r,s,risk};
      });
      const gain=plan.reduce((sum,r)=>sum+(r.s?.gain||0),0);
      const improved=team.filter(r=>r.d.histori.slice(0,2).every(h=>h.target>0 && h.total!=null)).map(r=>{
        const [a,b]=r.d.histori;return [r.d.nama,a.total/a.target-b.total/b.target];
      }).sort((a,b)=>b[1]-a[1])[0];
      return card('Ringkasan tim',m.dt.nama+' · '+m.bulan,rows([['Di bawah laju SSV','Selisih omzet terbesar dulu',lag.length+' / '+team.length],['Peluang insentif','Satu langkah teratas per salesman',rp(gain)],...(m.hkRun && v.sisa ? [['Insentif berisiko','Selisih target 100% dan proyeksi per orang',rp(plan.reduce((n,r)=>n+r.risk,0))]] : []),...(improved?.[1]>0?[[improved[0],'Kenaikan SSV terbesar dua bulan lalu','+'+Math.round(improved[1]*100)+' poin']]:[])]))+
        card('Pantauan tim',m.periodeLihat?'Capaian SSV':'Centang setelah coaching.',plan.map(r=>{
          const status=({bad:'Kritis',mid:'Tertinggal',ok:'Aman'})[r.tone]||'';
          const desc=[r.gap?'Kurang '+rp(r.gap):'',r.s?r.s.comp+' +'+rp(r.s.gain):''].filter(Boolean).join(' · ');
          return `<div class="ag-person"><button type="button" data-jp-member="${r.i}">${esc(r.d.nama)}<small>${esc(desc)}</small></button>
            <span class="t-${r.tone}">${pct(r.pct)}<small>${status}</small></span>
            ${m.periodeLihat?'':check('coach','','',r.d)}</div>`;
        }).join('')+(m.periodeLihat?'':'<p data-progress></p>'));
    }
    function progress(){
      const p=host.querySelector('[data-progress]');
      if(p) p.textContent=host.querySelectorAll('input:checked').length+' / '+host.querySelectorAll('input').length+' selesai · Tersimpan di perangkat';
    }
    function draw(){
      el.classList.toggle('ag-open',!!st.tab);
      if (!el.hidden && host.isConnected) document.getElementById('dsrSec').hidden = st.tab===4;
      host.innerHTML='<div class="ag-tabs">'+tabs.map((t,i)=>`<button data-pane="${i}" aria-pressed="${i===st.tab}">${t}</button>`).join('')+'</div>'+
        (st.tab?'<div class="ag-grid">'+[null,briefing,peluang,history,team][st.tab]()+'</div>':'');
      progress();
    }
    st.draw=draw;
    host.onchange=e=>{
      if(!e.target.dataset.agKey)return;
      try{localStorage.setItem(e.target.dataset.agKey,e.target.checked?'1':'0');}catch{ctx.toast('Tidak dapat menyimpan di perangkat');}
      progress();
    };
    host.onclick=async e=>{
      const b=e.target.closest('button'); if(!b)return;
      if (b.dataset.jpMember!=null) {
        st.tab=0;
        document.querySelector('#dsrChips [data-i="'+b.dataset.jpMember+'"]')?.click();
        el.scrollIntoView({block:'start'});
        return;
      }
      if(b.dataset.pane!=null)st.tab=+b.dataset.pane;
      if(b.dataset.month)st.months=+b.dataset.month;
      if(b.hasAttribute('data-archive')){
        st.loading=true;st.error='';draw();
        try{st.old=await ctx.arsip(M.shiftPeriode(m.periode,-1));}
        catch{st.error='Arsip gagal dimuat. Coba lagi.';}
        st.loading=false;st.draw();return;
      }
      draw();
    };
    draw();
  }
  window.MHAgenda={mount,compare,cutoff,warnings};
})();
