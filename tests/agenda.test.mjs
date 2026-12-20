import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const c={window:{MHUtil:{esc:String}}};
vm.createContext(c);
for(const f of ['assets/app.js','assets/agenda.js','google-apps-script/Agenda.gs']) vm.runInContext(read(f),c);
const {MHAgenda:A,MonitoringHarian:M}=c.window;
const fx=JSON.parse(read('tests/ui/fixtures/dummy-mh.json'));
const model=M.buildModel(fx,new Date(2026,10,18));
test('riwayat mencakup 12 bulan tanpa mengganti yang kosong dengan nol',()=>{
  const h=model.dsrList[0].histori;
  assert.equal(h.length,12);assert.equal(h[0].per,'2026-10');assert.equal(h[1].inc,381790);assert.equal(h[2].total,null);
});
test('periode sebanding mengecualikan Minggu dan libur, retur bersih dan SKU tidak berulang',()=>{
  const m={periode:'2026-11',hkRun:2,lastDay:5,libur:['2026-11-02'],dt:{kode:'A'}};
  assert.equal(A.cutoff(m,2),4);
  const d={kode:'1',toko:[{kode:'X'}],transaksi:[{iso:'2026-11-04',o:'X',sku:'a',g:10,q:1},{iso:'2026-11-05',o:'X',sku:'b',g:50,q:1}]};
  const old={...m,periode:'2026-10',hkTotal:26,dsrList:[{kode:'1',transaksi:[{iso:'2026-10-01',o:'X',sku:'b',g:40,q:1}]}]};
  const a=A.compare(m,d,old);
  assert.equal(a.n,2); assert.equal(a.lost[0].gap,30);assert.equal(a.lost[0].sku[0],'b');
  assert.equal(A.compare(m,d,{...old,dt:{kode:'B'}}),null);
});
test('peringatan laju tidak membagi nol',()=>{
  const d={ss:{aktual:0,target:100},asrt:{target:0},eco:{pjp:5,tx:1},lines:[]};
  const w=A.warnings(d,{hkRun:5},{sisa:5});assert.equal(w[0][2],'Belum bergerak');assert.equal(w[1][2],'400% dari laju');
});
test('jadwal WIT dan deteksi DMS lama',()=>{
  assert.equal(c.jasperSlot_(new Date('2026-11-17T22:00Z')).slot,'pagi');
  assert.equal(c.jasperSlot_(new Date('2026-11-21T09:00Z')).slot,'mingguan');
  assert.equal(c.jasperSlot_(new Date('2026-11-22T08:00Z')).slot,'');
  assert.match(c.jasperPesan_(model,{day:'2026-11-18',slot:'pagi'}),/Briefing pagi/);
  assert.match(c.jasperPesan_(model,{day:'2026-11-20',slot:'pagi'}),/Periksa unggahan/);
});
test('gateway simulasi nonaktif secara bawaan, membatasi DSR dan mencegah kirim ganda',()=>{
  const props={}, sent=[];
  const ctx={Date:class extends Date{constructor(...a){super(...(a.length?a:['2026-11-17T22:00Z']));}},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    readRegistry_:()=>[{dt_kode:'D01',sheet_id:'A',peran:'dt'},{dt_kode:'D01',sheet_id:'A',peran:'sales',kode_dsr:'101'}],
    isSalesPeran_:p=>p==='sales',kodeNum_:String,getPayload_:()=>fx,
    UrlFetchApp:{fetch:(url,opt)=>{sent.push(JSON.parse(opt.payload));return {getResponseCode:()=>200,getContentText:()=>'{"accepted":true}'}}}};
  vm.createContext(ctx);
  for(const f of ['Model.gs','Agenda.gs'])vm.runInContext(read('google-apps-script/'+f),ctx);
  ctx.jalankanAgendaJasper();assert.equal(sent.length,0);
  Object.assign(props,{JAS_AKTIF:'YA',JAS_WEBHOOK:'https://example.invalid/test',JAS_TOKEN:'dummy',JAS_RUTE:JSON.stringify([{dt:'D01',dsr:'101',id:'a',wa:'620000000000'}])});
  ctx.jalankanAgendaJasper();ctx.jalankanAgendaJasper();
  assert.equal(sent.length,1);assert.match(sent[0].text,/Timika 1/);assert.doesNotMatch(sent[0].text,/Timika 2/);
});
