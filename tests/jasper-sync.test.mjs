import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
function setup() {
  const queue = [], cache = new Map();
  const window = { MHUtil: {}, MHToko: { get: () => window.filter, param: () => '' }, filter: 'pilihan' };
  vm.runInNewContext(fs.readFileSync(new URL('../assets/jasper.js', import.meta.url), 'utf8'), {
    window, localStorage: { getItem: k => cache.get(k), setItem: (k,v) => cache.set(k,v) },
    fetch: () => new Promise(resolve => queue.push(data => resolve({ok:true,json:()=>data})))
  });
  const finish = async (i,data) => { queue[i](data); await new Promise(resolve => setImmediate(resolve)); };
  return { J: window.MHJasper, window, finish, queue, cache };
}
test('filter berubah, hasil lama tidak menimpa layar atau cache', async () => {
  const {J,window,finish,cache} = setup();
  const load = () => J.muat('A','rank',()=>{});
  load();
  window.filter='semua'; load();
  await finish(1,{mode:'rank',toko:'semua'});
  await finish(0,{mode:'rank',toko:'pilihan'});
  assert.equal(J.data('rank').toko,'semua');
  assert.equal(JSON.parse(cache.get('mh_rank_cache')).data.toko,'semua');
  window.filter='pilihan'; load();
  assert.equal(J.data('rank'),null);
});
test('pindah tab ketika memuat memakai satu permintaan dan memperbarui tab aktif', async () => {
  const {J,queue,finish} = setup();
  const drawn=[];
  for (const tab of ['jas','lap']) J.muat('A','rank',()=>drawn.push(tab));
  assert.equal(queue.length,1);
  await finish(0,{mode:'rank'});
  assert.deepEqual(drawn,['lap']);
});
test('akun berganti dan respons tanpa data tidak dianggap sukses', async () => {
  const {J,finish} = setup();
  for (const code of ['A','B']) J.muat(code,'hadir',()=>{});
  await finish(0,{mode:'hadir'});
  assert.equal(J.data('hadir'),null);
  await finish(1,{error:'invalid_code'});
  assert.equal(J.status('hadir'),'gagal');
});

function contoh() {
  const window = {MHUtil:{esc:String}};
  vm.runInNewContext(fs.readFileSync(new URL('../assets/app.js', import.meta.url), 'utf8'), {window});
  const M = window.MonitoringHarian;
  const rules = {
    comps:[{nama:'SSV', tipe:'ss_total', dsr:[], tiers:{juara:1,achieve:0.8,bawah:0}, jasper:{juara:100,achieve:50,bawah:900}}],
    addInc:{reward:20,midPct:0.5}, sku:{fokusRate:10,npdRate:0,bbRate:0,bbEcoMin:2}, band:{green:90,amber:70}
  };
  const d = {kode:'1', bp:{aktual:0,target:0}, ss:{aktual:50,target:100,mid:40}, asrt:{aktual:0,target:0}, eco:{pjp:5,tx:3},
    toko:[], sku:{fokus:1,npd:0,bb:0}, lines:[{c:'F'}]};
  return {M,d,model:{rules,hkRun:10,hkLeft:10,dt:{}}};
}
test('proyeksi laju, bonus bersyarat dan batas SKU terpisah dari aktual', () => {
  const {J} = setup(), x = contoh();
  const v = J.hitung(x);
  assert.equal(v.c.total,10);
  assert.equal(v.proyeksi.total,110);
  assert.equal(v.maks,120);
  assert.equal(v.langkah.length,1);
  assert.equal(v.langkah[0].sesuai,true);
  x.d.ss.mid=50;
  assert.equal(J.hitung(x).maks,140);
});
test('awal bulan, periode selesai dan arsip tidak menghasilkan proyeksi semu', () => {
  const {J} = setup(), x = contoh();
  x.model.hkRun=0;
  assert.equal(J.hitung(x).proyeksi,null);
  x.model.hkRun=20;
  x.model.hkLeft=0;
  assert.equal(J.hitung(x).langkah.length,0);
  assert.equal(J.hitung(x).proyeksi,null);
  x.model.hkLeft=1;
  x.model.periodeLihat='2026-11';
  assert.equal(J.hitung(x).langkah.length,0);
});
test('nama sama tidak mencampur kehadiran dua kode', () => {
  const {J} = setup();
  const data={sales:[['D','1','A'],['D','2','A']],rows:[['D','2','2026-11-02','08:00',1],['D','1','2026-11-02','10:00',1]]};
  assert.equal(J.hadirOf(data,'D',{kode:'1',nama:'A'},'2026-11').ok,0);
  assert.equal(J.hadirOf(data,'D',{kode:'3',nama:'A'},'2026-11'),null);
});

test('tim diurutkan menurut selisih omzet dan tersembunyi untuk sales', () => {
  const {J,window} = setup();
  window.MHUtil.toneTF = () => 'bad';
  const model = {hkRun:5,hkTotal:10,dsrList:[100,500,0].map(target => ({ss:{target,aktual:20}}))};
  assert.deepEqual([...J.tim(model)].map(r=>r.gap),[230,30,null]);
  model.sales = true;
  assert.equal(J.tim(model).length,0);
});
test('PJP hari ini lebih dulu, SKU dipasangkan berdasarkan kode meski nama sama', () => {
  const {J} = setup();
  const toko = ['A','B','C'].map(kode => ({kode,nama:'Toko',omset:kode==='A'?0:100,pjp:kode==='A'?'Senin':'Rabu'}));
  const rows = J.prioritas({toko,lines:[{outlet:'B',need:5},{outlet:'B',need:2}]},'Rabu');
  assert.deepEqual([...rows].map(r=>r.o.kode),['B','A']);
  assert.equal(rows[0].l.need,2);
  assert.equal(rows[1].l,undefined);
});

test('skenario gabungan memakai kebutuhan maksimum tiap tindakan, tanpa pembulatan atau SKU manual', () => {
  const {J} = setup(), {M} = contoh();
  const s = J.skenario(M,[{id:'ss',need:1234567},{id:'eco',need:4},{id:'eco',need:2},{id:'asrt',need:7}]);
  assert.deepEqual([s.ss,s.eco,s.asrt,s.picks.size],[1234567,4,7,0]);
});

test('Jasper dan Laporan memakai DT dan periode yang sama untuk kode salesman kembar', () => {
  const window={};
  for (const f of ['util','jasper']) vm.runInNewContext(fs.readFileSync(new URL('../assets/'+f+'.js',import.meta.url),'utf8'),{window});
  const rank={bulan:'2026-11',total:{rows:[{kode:'101',dt_kode:'A'}],belumCukup:[{kode:'101',dt_kode:'B'}]}};
  const get = window.MHJasper.rankOf;
  assert.equal(get(rank,'101','2026-11','B').dt_kode,'B');
  assert.equal(get(rank,'101','2026-11','C'),null);
  assert.equal(get(rank,'101','2026-10','A'),null);
  assert.equal(get(rank,'101','2026-11'),null);
  assert.equal(window.MHJasper.hadirOf({dts:[{kode:'A'}],rows:[['A','101','2026-11-03','08:00',1]]},'B',{kode:'101'},'2026-11'),null);
});
