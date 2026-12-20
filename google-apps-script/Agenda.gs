/* Pemicu per jam, nonaktif tanpa konfigurasi eksplisit. Tidak dihubungkan ke doGet/doPost. */
function jasperSlot_(date) {
  const wit = new Date(date.getTime()+9*3600000), hour=wit.getUTCHours(), dow=wit.getUTCDay();
  const slot = dow === 0 ? '' : hour===7 ? 'pagi' : hour===12 ? 'data' : hour===17 ? 'sore' : dow===6 && hour===18 ? 'mingguan' : '';
  return {slot:slot,day:wit.toISOString().slice(0,10)};
}
function jasperPesan_(m,job) {
  const hari=job.day, slot=job.slot;
  const uang=n=>'Rp '+String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
  const kemarin = new Date(hari+'T00:00:00Z');
  do { kemarin.setUTCDate(kemarin.getUTCDate()-1); }
  while (!kemarin.getUTCDay() || m.libur.includes(kemarin.toISOString().slice(0,10)));
  const lewat=!m.lastUploadDate || m.lastUploadDate<kemarin.toISOString().slice(0,10) || m.lastUploadDate>hari || m.periode!==hari.slice(0,7);
  const header=m.dt.nama+' · '+hari+' WIT · DMS '+(m.lastUploadDate||'belum ada');
  if (slot==='data' || lewat) return header+'\n'+(lewat?'Periksa unggahan dan periode DMS sebelum memakai angka.':'DMS terbaca sampai minimal hari kerja sebelumnya.');
  const judul={pagi:'Briefing pagi',sore:'Rekap sore',mingguan:'Rekap Senin–Sabtu'}[slot];
  const mulai=new Date(Date.parse(hari+'T00:00:00Z')-5*86400000).toISOString().slice(0,10);
  const baris=m.dsrList.map(d=>{
    const gap=Math.max(0,d.ss.target-d.ss.aktual);
    let isi;
    if(slot==='pagi') isi=gap && m.hkLeft?'kejar '+uang(Math.ceil(gap/m.hkLeft))+'/hari':'cek capaian akhir';
    else if(slot==='sore') isi='omzet tanggal data '+uang(d.ss.omsetHariIni)+' · bulan ini '+uang(d.ss.aktual);
    else isi='omzet faktur toko '+uang(d.transaksi.filter(r=>r.iso>=mulai&&r.iso<=hari).reduce((n,r)=>n+r.g,0));
    return d.nama+' · '+isi+' · ECO '+d.eco.tx+'/'+d.eco.pjp;
  });
  return [judul,header,slot==='mingguan'?'Cakupan mulai '+(mulai.slice(0,7)===m.periode?mulai:m.periode+'-01')+' sampai '+m.lastUploadDate:''].concat(baris).filter(Boolean).join('\n');
}
function jasperLog_(sheetId, m) {
  const sh=SpreadsheetApp.openById(sheetId).getSheetByName('(Log) Riwayat Upload');
  const r=sh && sh.getLastRow()>1 && sh.getRange(2,1,sh.getLastRow()-1,6).getValues().find(row=>row[0]==='DMS_EXTRACT');
  if(!r || !(r[2] instanceof Date))return 'Log unggahan DMS belum tersedia.';
  const date=r[5] instanceof Date?Utilities.formatDate(r[5],'Asia/Jayapura','yyyy-MM-dd'):String(r[5]||'');
  return 'Unggahan DMS '+Utilities.formatDate(r[2],'Asia/Jayapura','yyyy-MM-dd HH:mm')+' WIT · '+Number(r[3])+' baris · '+(date===m.lastUploadDate && r[3]>0?'tanggal cocok':'periksa tanggal atau jumlah baris');
}
function jalankanAgendaJasper() {
  const p=PropertiesService.getScriptProperties(), job=jasperSlot_(new Date());
  if(!job.slot || p.getProperty('JAS_AKTIF')!=='YA') return;
  const url=p.getProperty('JAS_WEBHOOK'), token=p.getProperty('JAS_TOKEN');
  if(!/^https:\/\/[a-z0-9.-]+\//i.test(url||'') || !token) throw Error('Gateway belum lengkap');
  const targets=JSON.parse(p.getProperty('JAS_RUTE')||'[]');
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(2000))return;
  try {
    const reg=readRegistry_();
    targets.forEach(t=>{
      if(!/^[a-zA-Z0-9_-]{1,40}$/.test(t.id||'') || !/^\d{9,15}$/.test(t.wa||''))return;
      const key='JAS_'+job.slot+'_'+t.id, uid=key+'_'+job.day;
      if(p.getProperty(key)===job.day)return;
      try {
        const found=reg.filter(r=>r.dt_kode===t.dt && r.peran==='dt' && r.sheet_id);
        if(found.length!==1)throw Error('DT');
        const data=getPayload_(found[0].sheet_id);
        const m=MODEL_ENGINE_.buildModel(data);
        if(m.dt.kode!==t.dt || !m.dsrList.length)throw Error('Model');
        if(m.libur.includes(job.day) && job.slot!=='mingguan')return;
        const individual=t.dsr!=null;
        if(individual){
          const sales=reg.filter(r=>isSalesPeran_(r.peran)&&r.dt_kode===t.dt&&r.sheet_id===found[0].sheet_id&&kodeNum_(r.kode_dsr)===String(t.dsr));
          m.dsrList=m.dsrList.filter(d=>d.kode===String(t.dsr));
          if(!sales.length || m.dsrList.length!==1)throw Error('Sales');
        } else if(t.tim!==true)throw Error('Cakupan');
        const text=jasperPesan_(m,job)+(job.slot==='data' && !individual?'\n'+jasperLog_(found[0].sheet_id,m):'');
        const res=UrlFetchApp.fetch(url,{method:'post',contentType:'application/json',followRedirects:false,muteHttpExceptions:true,
          headers:{Authorization:'Bearer '+token,'Idempotency-Key':uid},
          payload:JSON.stringify({to:String(t.wa),type:job.slot,text:text,id:uid})});
        if(res.getResponseCode()<200 || res.getResponseCode()>=300 || JSON.parse(res.getContentText()).accepted!==true)throw Error('Gateway');
        p.setProperty(key,job.day);
        p.setProperty('LOG_'+key,job.day+' diterima gateway');
      }catch(e){p.setProperty('LOG_'+key,job.day+' gagal');console.error('Agenda gagal: '+t.id+' '+job.slot);}
    });
  }finally{lock.releaseLock();}
}
