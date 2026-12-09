// FB-CHECKLIST-01: Fuel Blocks step-by-step plan. Pure option costs, recommendation, mining text figures
// and the defensive reader/writer of mm.production.checklist.v1. PASOS-HIELO-01 (six steps, ozone inside the ice
// step), PASOS-FALTA-01 (derived «Ya lo tienes» steps) and PASOS-MIGRA-01 (plan v1 → v2).
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const r=vm.runInNewContext(read('src/js/domain/production-materials.js')+read('src/js/domain/production-data.js')+read('src/js/domain/production.js')+
 read('src/js/domain/production-result.js')+read('src/js/domain/production-checklist.js')+
 '\n({PRODUCTION_CHECKLIST_KEY,CHECKLIST_STEPS,CHECKLIST_BUY_STEPS,CHECKLIST_ICE,checklistOptionCost,iceMiningPlan,checklistRecommend,checklistSetMode,checklistDone,checklistUndo,checklistDerived,checklistNext,checklistProgress,readChecklistPlan,readProductionChecklist,writeProductionChecklist,checklistApply,serializeChecklist,checklistDefaults})');
const plain=value=>JSON.parse(JSON.stringify(value));
const rows=[{id:1,qty:100,volume:2},{id:2,qty:10,volume:.5}];
const quotes={1:{topBuy:10,topSell:12},2:{topBuy:100,topSell:120}};
const cost=(option,extra={})=>r.checklistOptionCost({option,rows,quotes,broker:.03,courierM3:150,...extra});

test('option costs: contract without courier, order and instant with courier, local only with your price',()=>{
 const courier=(100*2+10*.5)*150;
 assert.deepEqual(plain(cost('make')),{key:'make',price:0,courier:0,total:0,available:true,custom:false});
 assert.deepEqual(plain(cost('contract')),{key:'contract',price:2000,courier:0,total:2000,available:true,custom:false});
 const order=cost('order');
 assert.equal(order.price,(100*10+10*100)*1.03);assert.equal(order.courier,courier);assert.equal(order.total,Math.round(2060+courier));
 const instant=cost('instant');
 assert.equal(instant.price,100*12+10*120);assert.equal(instant.courier,courier);assert.equal(instant.total,2400+courier);
 assert.equal(cost('local').available,false);
 // A missing quote makes the option unavailable, unless your price replaces the sum.
 const partial={1:{topBuy:10,topSell:12},2:{topBuy:null,topSell:0}};
 assert.equal(cost('contract',{quotes:partial}).available,false);
 assert.equal(cost('instant',{quotes:partial}).available,false);
 // Your price replaces the price; courier is only added where the goods travel (order/instant).
 assert.deepEqual(plain(cost('order',{custom:5000})),{key:'order',price:5000,courier,total:5000+courier,available:true,custom:true});
 assert.equal(cost('instant',{custom:5000,quotes:partial}).total,5000+courier);
 assert.equal(cost('contract',{custom:5000}).total,5000);
 assert.deepEqual(plain(cost('local',{custom:7000})),{key:'local',price:7000,courier:0,total:7000,available:true,custom:true});
 // Nothing to get: every buying option costs zero.
 assert.equal(r.checklistOptionCost({option:'instant',rows:[{id:1,qty:0,volume:2}],quotes:{},broker:.03,courierM3:150}).total,0);
});

test('a covered step costs nothing even with your price saved, and the price stays for later shortages',()=>{
 // REVISION-1-1 P1: «Ya tienes todo» with a saved own price of 50,000 ISK charged the 50,000 ISK.
 const covered=[{id:1,qty:0,volume:2},{id:2,qty:0,volume:.5}];
 for(const option of ['contract','order','instant','local']){
  const o=r.checklistOptionCost({option,rows:covered,quotes,broker:.03,courierM3:150,custom:50000});
  assert.deepEqual(plain(o),{key:option,price:0,courier:0,total:0,available:true,custom:false},option);
 }
 // The same saved price applies again as soon as something is missing.
 assert.equal(r.checklistOptionCost({option:'local',rows:[{id:1,qty:1,volume:2}],quotes,broker:.03,courierM3:150,custom:50000}).total,50000);
 // A covered ice step (Liquid Ozone included) with your local price saved: nothing is charged.
 const iceRows=[16274,16272,16275,16273].map(id=>({id,qty:0,volume:.4}));
 const list=[{id:'pi',options:[opt('make',0)]},{id:'ice',options:['make','contract','local'].map(option=>
  r.checklistOptionCost({option,rows:iceRows,quotes:{},broker:.03,courierM3:150,custom:option==='local'?50000:undefined}))}];
 const out=r.checklistRecommend({steps:list,mode:'profit',done:{pi:'make'},over:{ice:'local'},base:14300,bp:0});
 assert.equal(out.chosen.ice,'local');assert.equal(out.cost,0);assert.equal(out.profit,14300);assert.equal(out.loss,false);
});

test('a quantity still pending (partial ESI inventory) leaves every option of the step pending',()=>{
 // REVISION-1-1 P1: unresolved stock must not read as a definitive shortage.
 const unsure=[{id:1,qty:null,volume:2},{id:2,qty:10,volume:.5}];
 for(const option of ['make','contract','order','instant','local']){
  const o=r.checklistOptionCost({option,rows:unsure,quotes,broker:.03,courierM3:150,custom:5000});
  assert.equal(o.available,false,option);assert.equal(o.total,null,option);
 }
 const list=steps();list[0].options=list[0].options.map(o=>({...o,total:null,available:false}));
 const out=r.checklistRecommend({steps:list,mode:'profit',done:{},over:{},base:1000,bp:0});
 assert.equal(out.chosen.pi,null);assert.equal(out.cost,null);assert.equal(out.profit,null);assert.equal(out.loss,false);
});

const opt=(key,total,available=true)=>({key,total,available});
const steps=()=>[
 {id:'pi',options:[opt('make',0),opt('contract',100),opt('order',120),opt('instant',150),opt('local',null,false)]},
 {id:'ice',options:[opt('make',0),opt('contract',200),opt('order',210),opt('instant',260),opt('local',null,false)]},
];

test('maximum profit: cheapest available option, ties go to the list order (make first)',()=>{
 const out=r.checklistRecommend({steps:steps(),mode:'profit',done:{},over:{},base:1000,bp:0});
 assert.deepEqual(plain(out.recommended),{pi:'make',ice:'make'});
 assert.deepEqual(plain(out.chosen),{pi:'make',ice:'make'});
 assert.equal(out.cost,0);assert.equal(out.profit,1000);assert.equal(out.extra,0);assert.equal(out.loss,false);
 const tie=[{id:'pi',options:[opt('make',5),opt('contract',5)]}];
 assert.equal(r.checklistRecommend({steps:tie,mode:'profit',done:{},over:{},base:10,bp:0}).recommended.pi,'make');
 // Make not available (no such ice in Catch): the next cheapest one.
 const noIce=steps();noIce[1].options[0].available=false;
 assert.equal(r.checklistRecommend({steps:noIce,mode:'profit',done:{},over:{},base:1000,bp:0}).recommended.ice,'contract');
 // The blueprint raises the cost and lowers the profit, never the recommendation.
 const bp=r.checklistRecommend({steps:steps(),mode:'profit',done:{},over:{},base:1000,bp:300});
 assert.deepEqual(plain(bp.recommended),{pi:'make',ice:'make'});
 assert.equal(bp.cost,300);assert.equal(bp.profit,700);assert.equal(bp.extra,0);
 // Blueprint counted but without a price: the profit stays pending.
 const pending=r.checklistRecommend({steps:steps(),mode:'profit',done:{},over:{},base:1000,bp:null});
 assert.equal(pending.profit,null);assert.equal(pending.cost,null);assert.equal(pending.loss,false);
});

test('fastest to get: the most convenient option while the project still makes money (two buying steps)',()=>{
 // Plenty of margin: buy everything instantly.
 const rich=r.checklistRecommend({steps:steps(),mode:'fast',done:{},over:{},base:1000,bp:0});
 assert.deepEqual(plain(rich.recommended),{pi:'instant',ice:'instant'});
 assert.equal(rich.profit,1000-410);assert.equal(rich.loss,false);
 // 400: instant in step 2 would lose; the next by convenience (contract) still makes money.
 const lower=r.checklistRecommend({steps:steps(),mode:'fast',done:{},over:{},base:400,bp:0});
 assert.deepEqual(plain(lower.recommended),{pi:'instant',ice:'contract'});
 assert.equal(lower.profit,50);
 // 250: step 2 has to be mined.
 const mined=r.checklistRecommend({steps:steps(),mode:'fast',done:{},over:{},base:250,bp:0});
 assert.deepEqual(plain(mined.recommended),{pi:'instant',ice:'make'});
 assert.equal(mined.profit,100);
 // 140: even step 1 goes down by convenience (instant 150 would lose with step 2 at its cheapest).
 const tight=r.checklistRecommend({steps:steps(),mode:'fast',done:{},over:{},base:140,bp:0});
 assert.deepEqual(plain(tight.recommended),{pi:'contract',ice:'make'});
 assert.equal(tight.profit,40);
 // Exactly zero is not a profit.
 const zero=r.checklistRecommend({steps:[{id:'pi',options:[opt('make',0),opt('instant',100)]}],mode:'fast',done:{},over:{},base:100,bp:0});
 assert.equal(zero.recommended.pi,'make');
 // No mix makes money: the cheapest one, flagged as a loss.
 const poor=r.checklistRecommend({steps:steps().map(s=>({...s,options:s.options.filter(o=>o.key!=='make')})),mode:'fast',done:{},over:{},base:100,bp:0});
 assert.deepEqual(plain(poor.recommended),{pi:'contract',ice:'contract'});
 assert.equal(poor.profit,-200);assert.equal(poor.loss,true);
 // Without a sale price the profit cannot be checked: same as maximum profit.
 const blind=r.checklistRecommend({steps:steps(),mode:'fast',done:{},over:{},base:null,bp:0});
 assert.deepEqual(plain(blind.recommended),{pi:'make',ice:'make'});
 assert.equal(blind.profit,null);
 // The blueprint counts in the check; without its price the check is not possible either.
 assert.deepEqual(plain(r.checklistRecommend({steps:steps(),mode:'fast',done:{},over:{},base:1000,bp:null}).recommended),{pi:'make',ice:'make'});
 assert.deepEqual(plain(r.checklistRecommend({steps:steps(),mode:'fast',done:{},over:{},base:600,bp:200}).recommended),{pi:'instant',ice:'contract'});
});

test('own choices: extra over the recommended mix and the loss flag',()=>{
 const mine=r.checklistRecommend({steps:steps(),mode:'profit',done:{},over:{ice:'instant'},base:1000,bp:0});
 assert.equal(mine.chosen.ice,'instant');assert.equal(mine.recommended.ice,'make');
 assert.equal(mine.extra,260);assert.equal(mine.profit,740);assert.equal(mine.loss,false);
 const losing=r.checklistRecommend({steps:steps(),mode:'profit',done:{},over:{pi:'instant',ice:'instant'},base:300,bp:0});
 assert.equal(losing.profit,-110);assert.equal(losing.loss,true);
 // A choice that is no longer available falls back to the recommendation.
 assert.equal(r.checklistRecommend({steps:steps(),mode:'profit',done:{},over:{ice:'local'},base:1000,bp:0}).chosen.ice,'make');
 // Done steps keep their frozen choice whatever is recommended now.
 const done=r.checklistRecommend({steps:steps(),mode:'fast',done:{pi:'contract'},over:{},base:1000,bp:0});
 assert.equal(done.chosen.pi,'contract');assert.equal(done.chosen.ice,'instant');
 // A done step is not «your mix against the recommended one»: only open own choices count as extra.
 assert.equal(done.recommended.pi,'instant');assert.equal(done.extra,0);
 assert.equal(r.checklistRecommend({steps:steps(),mode:'profit',done:{pi:'order'},over:{ice:'contract'},base:1000,bp:0}).extra,200);
});

test('PASOS-HIELO-01: six steps, Liquid Ozone inside the ice step, no gift between steps',()=>{
 assert.deepEqual([...r.CHECKLIST_STEPS],['pi','ice','haul','stock','jobs','sell']);
 assert.deepEqual([...r.CHECKLIST_BUY_STEPS],['pi','ice']);
 const src=read('src/js/domain/production-checklist.js');
 for(const gone of ['ozoneMiningPlan','checklistStepOptions','darkGlitter','gift:'])assert.ok(!src.includes(gone),gone);
 // Options of the joined step only charge what is missing; the courier carries the Liquid Ozone too.
 const iceRows=[{id:16274,qty:1000,volume:.1},{id:16272,qty:0,volume:.4},{id:16275,qty:50,volume:3},{id:16273,qty:2000,volume:.4}];
 const q={16274:{topBuy:500,topSell:600},16272:{topBuy:300,topSell:350},16275:{topBuy:700,topSell:800},16273:{topBuy:200,topSell:250}};
 const at=option=>r.checklistOptionCost({option,rows:iceRows,quotes:q,broker:.03,courierM3:150});
 const courier=(1000*.1+50*3+2000*.4)*150;
 assert.equal(at('instant').courier,courier);assert.equal(at('order').courier,courier);
 assert.equal(at('instant').total,Math.round(1000*600+50*800+2000*250+courier));
 assert.equal(at('order').total,Math.round((1000*500+50*700+2000*200)*1.03+courier));
 assert.equal(at('contract').total,1000*500+50*700+2000*200);
 // Without the Liquid Ozone row the courier would be lower: it is part of the trip.
 assert.ok(at('instant').courier>r.checklistOptionCost({option:'instant',rows:iceRows.slice(0,3),quotes:q,broker:.03,courierM3:150}).courier);
 // The recommendation works with the two buying steps, without a chain between them.
 const out=r.checklistRecommend({steps:steps(),mode:'profit',done:{},over:{ice:'contract'},base:1000,bp:0});
 assert.deepEqual(plain(out.chosen),{pi:'make',ice:'contract'});assert.equal(out.cost,200);assert.equal(out.extra,200);
});

test('mode change clears unfinished own choices, keeps done steps and your prices; undo',()=>{
 const state={v:1,mode:'profit',includeBp:true,done:{pi:'contract'},over:{pi:'order',ice:'instant'},custom:{ice:{order:5}}};
 const next=r.checklistSetMode(state,'fast');
 assert.equal(next.mode,'fast');assert.deepEqual(plain(next.over),{});
 assert.deepEqual(plain(next.done),{pi:'contract'});assert.deepEqual(plain(next.custom),{ice:{order:5}});assert.equal(next.includeBp,true);
 assert.deepEqual(plain(r.checklistSetMode(state,'nope')),plain(state));
 // Marking done freezes the effective choice; steps 4–7 store true.
 let s=r.checklistDone({...r.checklistDefaults(),over:{pi:'instant'}},'pi','instant');
 assert.deepEqual(plain(s.done),{pi:'instant'});assert.deepEqual(plain(s.over),{});
 s=r.checklistDone(s,'ice','make');s=r.checklistDone(s,'haul');
 assert.equal(s.done.haul,true);
 // Only the next step can be marked.
 assert.deepEqual(plain(r.checklistDone(s,'sell')),plain(s));
 // Undo only the last done step; a choice other than the current recommendation becomes an own choice again.
 assert.deepEqual(plain(r.checklistUndo(s,'pi')),plain(s));
 s=r.checklistUndo(s,'haul');assert.equal(s.done.haul,undefined);
 s=r.checklistUndo(s,'ice','order');assert.deepEqual(plain(s.over),{ice:'make'});
 s=r.checklistDone(s,'ice','make');s=r.checklistUndo(s,'ice','make');assert.deepEqual(plain(s.over),{});s=r.checklistUndo(s,'pi','make');
 assert.deepEqual(plain(s.done),{});assert.deepEqual(plain(s.over),{pi:'instant'});
});

test('mining: Clear Icicle IV-Grade for the isotopes, Krystallos for what is still short (ozone included)',()=>{
 // Image 05: 28,092,482 Helium Isotopes at 90.6%. 28,092,482 / (483 × 0.906) = 64,197.007: covering the need takes
 // 64,198 units (64,197 leave 28,092,479). DISENO's «64,197» was the rounded mock-up figure.
 const base=r.iceMiningPlan({isotope:28092482,heavyWater:0,strontium:0},90.6);
 assert.equal(base.icicle,64198);
 assert.ok(Math.floor(64197*483*.906)<28092482&&Math.floor(64198*483*.906)>=28092482);
 assert.equal(base.heavyWater,Math.floor(64198*104*.906));
 assert.equal(base.krystallos,0);assert.equal(base.strontiumShort,0);assert.equal(base.heavyWaterShort,0);
 assert.equal(base.ozoneGift,Math.floor(64198*55*.906));
 // Strontium decides Krystallos.
 const sr=r.iceMiningPlan({isotope:28092482,heavyWater:0,strontium:1276838},90.6);
 const srShort=1276838-Math.floor(64198*.906);
 assert.equal(sr.strontiumShort,srShort);
 assert.equal(sr.krystallos,Math.ceil(srShort/(173*.906)));
 assert.equal(sr.ozoneGift,Math.floor(64198*55*.906)+Math.floor(sr.krystallos*691*.906));
 // Heavy Water as the bottleneck.
 const hw=r.iceMiningPlan({isotope:28092482,heavyWater:20000000,strontium:1000},90.6);
 const hwShort=20000000-Math.floor(64198*104*.906);
 assert.equal(hw.heavyWaterShort,hwShort);assert.equal(hw.krystallos,Math.ceil(hwShort/(173*.906)));
 // Krystallos covers both shortages with one count.
 const both=r.iceMiningPlan({isotope:100,heavyWater:50000,strontium:20000},100);
 assert.equal(both.krystallos,Math.ceil(Math.max(20000-1,50000-104)/173));
 assert.equal(r.iceMiningPlan({isotope:0,heavyWater:0,strontium:0},90.6).icicle,0);
 assert.equal(r.iceMiningPlan({isotope:10,heavyWater:0,strontium:0},0),null);
});

test('mining with Liquid Ozone: Krystallos can be driven by the ozone and the gift is only what is left over',()=>{
 // 100 Clear Icicle at 100% leave 48,300 He, 10,400 HW, 5,500 LO and 100 Sr.
 const lo=r.iceMiningPlan({isotope:48300,heavyWater:0,strontium:100,ozone:100000},100);
 assert.equal(lo.icicle,100);assert.equal(lo.liquidOzone,5500);
 assert.equal(lo.ozoneShort,100000-5500);assert.equal(lo.strontiumShort,0);assert.equal(lo.heavyWaterShort,0);
 assert.equal(lo.krystallos,Math.ceil(94500/691));
 assert.equal(lo.ozoneGift,5500+lo.krystallos*691-100000);
 // Exactly covered by the Icicle: no Krystallos and no gift.
 const exact=r.iceMiningPlan({isotope:48300,heavyWater:0,strontium:100,ozone:5500},100);
 assert.deepEqual([exact.krystallos,exact.ozoneGift,exact.ozoneShort],[0,0,0]);
 // Strontium decides Krystallos: the gift is the ozone above what you need.
 const sr=r.iceMiningPlan({isotope:28092482,heavyWater:0,strontium:1276838,ozone:3000000},90.6);
 const lo1=Math.floor(64198*55*.906);
 assert.equal(sr.krystallos,Math.ceil((1276838-Math.floor(64198*.906))/(173*.906)));
 assert.equal(sr.ozoneGift,Math.max(0,lo1+Math.floor(sr.krystallos*691*.906)-3000000));
 // Isotopes already in the hangar (N=0) and half the ozone missing: Krystallos only.
 const only=r.iceMiningPlan({isotope:0,heavyWater:0,strontium:0,ozone:5000},100);
 assert.deepEqual([only.icicle,only.liquidOzone,only.ozoneShort,only.krystallos],[0,0,5000,Math.ceil(5000/691)]);
 assert.equal(only.ozoneGift,Math.ceil(5000/691)*691-5000);
 // Pending (null) quantities count as nothing to mine; the step itself stays pending.
 assert.equal(r.iceMiningPlan({isotope:null,heavyWater:null,strontium:null,ozone:null},90.6).krystallos,0);
});

test('ice yields are the reprocessing dataset values (verify against the SDE)',()=>{
 const REFINE=vm.runInNewContext(read('src/refine.js')+'\nREFINE');
 const ice=r.CHECKLIST_ICE,icicle=REFINE['Enriched Clear Icicle'].out,kry=REFINE.Krystallos.out;
 assert.equal(ice.icicle.name,'Clear Icicle IV-Grade');
 assert.deepEqual(plain(ice.icicle.out),{He:icicle['Helium Isotopes'],HW:icicle['Heavy Water'],LO:icicle['Liquid Ozone'],Sr:icicle['Strontium Clathrates']});
 assert.deepEqual(plain(ice.krystallos),{HW:kry['Heavy Water'],LO:kry['Liquid Ozone'],Sr:kry['Strontium Clathrates']});
 assert.deepEqual(Object.keys(ice).sort(),['icicle','krystallos']);
});

test('persistence: defensive reader of one plan, field by field, and a whitelist writer',()=>{
 const defaults={v:2,done:{},mode:'profit',includeBp:false,over:{},custom:{}};
 assert.equal(r.PRODUCTION_CHECKLIST_KEY,'mm.production.checklist.v1');
 for(const raw of [null,'','{','[]','"x"','42',JSON.stringify({v:3,mode:'fast'}),JSON.stringify({mode:'fast'})])
  assert.deepEqual(plain(r.readChecklistPlan(raw)),defaults,String(raw));
 // A v1 plan (seven steps) is read and migrated to v2.
 const good={v:1,mode:'fast',includeBp:true,done:{pi:'instant',ice:'make',ozone:'local',haul:true},over:{stock:'make',ice:'order',sell:'x'},
  custom:{ice:{order:24918691125,make:5,local:-1},ozone:{local:3.5,contract:1e16},bp:150000000,pi:'x',haul:{order:1}}};
 assert.deepEqual(plain(r.readChecklistPlan(JSON.stringify(good))),{v:2,mode:'fast',includeBp:true,
  done:{pi:'instant',ice:'make',haul:true},over:{},custom:{ice:{order:24918691125},bp:150000000}});
 // Each invalid field falls back on its own.
 assert.deepEqual(plain(r.readChecklistPlan({v:2,mode:'slow',includeBp:'yes',done:[],over:{pi:'nope',ice:'contract'},custom:null})),
  {...defaults,over:{ice:'contract'}});
 // v1: done is a contiguous prefix of the seven old steps; step values must match the step kind.
 assert.deepEqual(plain(r.readChecklistPlan({v:1,done:{pi:'make',ozone:'make',haul:true}}).done),{pi:'make'});
 assert.deepEqual(plain(r.readChecklistPlan({v:1,done:{pi:true}}).done),{});
 assert.deepEqual(plain(r.readChecklistPlan({v:1,done:{pi:'make',ice:'make',ozone:'make',haul:'make'}}).done),{pi:'make',ice:'make'});
 assert.deepEqual(plain(r.readChecklistPlan({v:1,done:{pi:'make'},over:{pi:'order',ice:'order'}}).over),{ice:'order'});
 // v2: each step on its own (derived steps leave gaps), values must match the step kind, ozone is never read.
 assert.deepEqual(plain(r.readChecklistPlan({v:2,done:{pi:'make',stock:true,jobs:'make',ozone:'make',sell:'x'}}).done),{pi:'make',stock:true});
 assert.deepEqual(plain(r.readChecklistPlan({v:2,done:{ice:'order',haul:true}}).done),{ice:'order',haul:true});
 assert.deepEqual(plain(r.readChecklistPlan({v:2,over:{ozone:'order'},custom:{ozone:{local:9}}})),defaults);
 // The writer emits only the six persisted keys: transient UI state never reaches storage.
 const live={...r.readChecklistPlan(good),confirm:true,copied:'16274',editing:{step:'ice',key:'order'},draft:'123'};
 const saved=JSON.parse(r.serializeChecklist(live));
 assert.deepEqual(Object.keys(saved).sort(),['custom','done','includeBp','mode','over','v']);
 assert.equal(saved.v,2);
 for(const key of ['confirm','copied','editing','draft'])assert.ok(!r.serializeChecklist(live).includes('"'+key+'"'),key);
 // Round trip; a reset is the defaults.
 const once=r.readChecklistPlan(r.serializeChecklist(r.readChecklistPlan(good)));
 assert.deepEqual(plain(r.readChecklistPlan(r.serializeChecklist(once))),plain(once));
 assert.deepEqual(plain(r.checklistDefaults()),defaults);
});

test('PASOS-MIGRA-01: a v1 plan keeps its progress when the ozone step joins the ice step',()=>{
 const read1=plan=>plain(r.readChecklistPlan({v:1,...plan}));
 // Both done (and the haul after them): the joined step is done with the ice choice; the haul is kept.
 let p=read1({done:{pi:'make',ice:'contract',ozone:'instant',haul:true}});
 assert.deepEqual(p.done,{pi:'make',ice:'contract',haul:true});assert.deepEqual(p.over,{});assert.equal(p.v,2);
 // Ice done, ozone not: the joined step is pending and the frozen ice choice becomes your choice.
 p=read1({done:{pi:'make',ice:'order'},over:{ozone:'instant',ice:'local'}});
 assert.deepEqual(p.done,{pi:'make'});assert.deepEqual(p.over,{ice:'order'});
 // Neither: your old ice choice wins, then the ozone one (same option key; old make = Dark Glitter, new make = Krystallos).
 assert.deepEqual(read1({done:{pi:'make'},over:{ice:'contract',ozone:'order'}}).over,{ice:'contract'});
 assert.deepEqual(read1({done:{pi:'make'},over:{ozone:'make'}}).over,{ice:'make'});
 assert.deepEqual(read1({over:{ozone:'nope'}}).over,{});
 // Own prices: ice + ozone add up to the joined step; only ice stays; only ozone is dropped.
 assert.deepEqual(read1({custom:{ice:{order:100,local:7},ozone:{order:50,contract:3}}}).custom,{ice:{order:150,local:7}});
 assert.deepEqual(read1({custom:{ice:{instant:9}}}).custom,{ice:{instant:9}});
 assert.deepEqual(read1({custom:{ozone:{local:9}}}).custom,{});
 // A sum that is no longer a valid ISK amount keeps the ice price.
 assert.deepEqual(read1({custom:{ice:{order:9e14},ozone:{order:2e14}}}).custom,{ice:{order:9e14}});
 // Invalid values are ignored without losing the rest.
 assert.deepEqual(read1({custom:{ice:{order:'x',local:5},ozone:{order:-1,local:2.5,contract:4},pi:{order:3},bp:8}}).custom,
  {ice:{local:5},pi:{order:3},bp:8});
 // The next save writes v2 and never an ozone step.
 const raw=JSON.stringify({v:1,plans:{4247:{v:1,done:{pi:'make',ice:'make'},over:{ozone:'order'},custom:{ozone:{local:1},ice:{local:2}}}}});
 const text=r.writeProductionChecklist(raw,4246,r.checklistDefaults());
 assert.ok(!text.includes('ozone'),text);
 assert.deepEqual(JSON.parse(text).plans[4247],{v:2,done:{pi:'make'},mode:'profit',includeBp:false,over:{ice:'make'},custom:{ice:{local:3}}});
 assert.equal(JSON.parse(text).v,1);
});

test('PASOS-FALTA-01: steps already covered by your inventory are derived «have», never stored',()=>{
 const pi=qty=>({id:'pi',rows:qty.map(q=>({qty:q}))}),ice=qty=>({id:'ice',rows:qty.map(q=>({qty:q}))});
 const derive=(steps,chosen={},done={})=>[...r.checklistDerived({steps,chosen,done})];
 // PI all at 0 missing → have; one row missing or unknown → not.
 assert.deepEqual(derive([pi([0,0,0]),ice([5,0])],{pi:'make',ice:'make'}),['pi']);
 assert.deepEqual(derive([pi([0,1,0]),ice([5,0])],{pi:'make',ice:'make'}),[]);
 assert.deepEqual(derive([pi([0,null,0]),ice([0,0])],{pi:null,ice:'make'}),['ice']);
 // The haul is derived only when both buying steps are resolved (done or have) and nothing travels from Jita.
 assert.deepEqual(derive([pi([0]),ice([0])],{pi:'make',ice:'make'}),['pi','ice','haul']);
 assert.deepEqual(derive([pi([0]),ice([5])],{pi:'make',ice:'make'}),['pi']);
 assert.deepEqual(derive([pi([0]),ice([5])],{pi:'make',ice:'make'},{ice:'make'}),['pi','haul']);
 assert.deepEqual(derive([pi([0]),ice([5])],{pi:'make',ice:'contract'},{ice:'contract'}),['pi','haul']);
 assert.deepEqual(derive([pi([0]),ice([5])],{pi:'make',ice:'order'},{ice:'order'}),['pi']);
 assert.deepEqual(derive([pi([3]),ice([0])],{pi:'instant',ice:'make'},{pi:'instant'}),['ice']);
 assert.deepEqual(derive([pi([null]),ice([0])],{pi:'instant',ice:'make'},{pi:'instant'}),['ice']);
 // next skips derived steps; status per step; marking: a derived id is refused, the next one accepted.
 const base=r.checklistDefaults();
 assert.equal(r.checklistNext(base,['pi']),'ice');assert.equal(r.checklistNext(base),'pi');
 const pr=r.checklistProgress(base,['pi']);
 assert.deepEqual(plain(pr.status),{pi:'have',ice:'current',haul:'locked',stock:'locked',jobs:'locked',sell:'locked'});
 assert.equal(pr.count,1);assert.equal(pr.next,'ice');
 assert.deepEqual(plain(r.checklistDone(base,'pi','make',['pi'])),plain(base));
 let s=r.checklistDone(base,'ice','make',['pi']);
 assert.deepEqual(plain(s.done),{ice:'make'});
 // A done step stays «done» even when now covered.
 assert.equal(r.checklistProgress(s,['pi','ice','haul']).status.ice,'done');
 s=r.checklistDone(s,'stock',undefined,['pi','haul']);
 assert.deepEqual(plain(s.done),{ice:'make',stock:true});
 assert.deepEqual(plain(r.checklistProgress(s,['pi','haul']).status),{pi:'have',ice:'done',haul:'have',stock:'done',jobs:'current',sell:'locked'});
 // Stock drops again: PI is the current step even with later steps done.
 const back=r.checklistProgress(s,['haul']);
 assert.equal(back.next,'pi');assert.equal(back.status.pi,'current');assert.equal(back.status.stock,'done');assert.equal(back.status.jobs,'locked');
 // Everything done or derived: no current step.
 const all=r.checklistProgress({...base,done:{ice:'make',stock:true,jobs:true,sell:true}},['pi','haul']);
 assert.equal(all.next,null);assert.equal(all.count,6);
 // Nothing derived reaches storage: plan v2 without ozone, without «have», done without derived ids.
 const out=r.checklistApply(null,4247,plan=>r.checklistDone(plan,'ice','make',['pi']));
 const plan=JSON.parse(out.text).plans[4247];
 assert.deepEqual(plan,{v:2,done:{ice:'make'},mode:'profit',includeBp:false,over:{},custom:{}});
 assert.ok(!/ozone|have|haul/.test(out.text),out.text);
});

test('persistence by Fuel Block: switching recipe shows a new plan and keeps the previous one',()=>{
 // REVISION-1-1 P1: Helium progress must not apply to Oxygen (its ice cannot be mined in Catch).
 const HE=4247,OX=4312;
 let raw=r.writeProductionChecklist(null,HE,{...r.checklistDefaults(),done:{pi:'make',ice:'make'},custom:{ice:{local:9}}});
 assert.deepEqual(plain(r.readProductionChecklist(raw,HE).done),{pi:'make',ice:'make'});
 assert.deepEqual(plain(r.readProductionChecklist(raw,OX)),plain(r.checklistDefaults()));
 raw=r.writeProductionChecklist(raw,OX,{...r.checklistDefaults(),mode:'fast'});
 // Back to Helium (and after a reload, which reads the same text): the Helium plan is intact.
 assert.deepEqual(plain(r.readProductionChecklist(raw,HE).done),{pi:'make',ice:'make'});
 assert.deepEqual(plain(r.readProductionChecklist(raw,HE).custom),{ice:{local:9}});
 assert.equal(r.readProductionChecklist(raw,OX).mode,'fast');
 assert.deepEqual(Object.keys(JSON.parse(raw)).sort(),['plans','v']);
 // Resetting one recipe removes only its plan; the last one removes the key (null).
 raw=r.writeProductionChecklist(raw,OX,null);
 assert.deepEqual(Object.keys(JSON.parse(raw).plans),[String(HE)]);
 assert.equal(r.writeProductionChecklist(raw,HE,null),null);
 // Unreadable fuel ids or plans are dropped one by one.
 const mixed=JSON.stringify({v:1,plans:{x:{v:1,mode:'fast'},'4051':'nope','4246':{v:1,mode:'fast',done:{pi:true}}}});
 assert.deepEqual(Object.keys(JSON.parse(r.writeProductionChecklist(mixed,HE,r.checklistDefaults())).plans).sort(),['4246','4247']);
 assert.equal(r.readProductionChecklist(mixed,4246).mode,'fast');assert.deepEqual(plain(r.readProductionChecklist(mixed,4246).done),{});
 assert.deepEqual(plain(r.readProductionChecklist(mixed,'x')),plain(r.checklistDefaults()));
});

test('two tabs: every change applies to the stored plan, never to a stale copy',()=>{
 // REVISION-1-1 P1: tab A marks PI done, tab B (still showing the old plan) changes the priority.
 const HE=4247,stale=r.checklistDefaults();
 let stored=r.checklistApply(null,HE,s=>r.checklistDone(s,'pi','make')).text;
 const b=r.checklistApply(stored,HE,s=>r.checklistSetMode(s,'fast'));
 assert.equal(b.state.mode,'fast');assert.deepEqual(plain(b.state.done),{pi:'make'});
 assert.deepEqual(plain(r.readProductionChecklist(b.text,HE)),plain(b.state));
 assert.equal(stale.mode,'profit');
 // Tab A resets the plan; tab B, still showing PI done, changes the priority: the reset plan is not restored.
 stored=r.checklistApply(b.text,HE,()=>null).text;
 assert.equal(stored,null);
 const late=r.checklistApply(stored,HE,s=>r.checklistSetMode(s,'profit'));
 assert.deepEqual(plain(late.state.done),{});assert.equal(late.state.mode,'profit');
 // A stale «done» for a step the other tab already marked does nothing.
 stored=r.checklistApply(null,HE,s=>r.checklistDone(s,'pi','make')).text;
 const again=r.checklistApply(stored,HE,s=>r.checklistDone(s,'pi','instant'));
 assert.deepEqual(plain(again.state.done),{pi:'make'});
});

test('every new checklist and settings string has Spanish and English',()=>{
 const ui=JSON.parse(read('src/i18n/ui.json'));
 const keys=Object.keys(ui).filter(k=>/^production\.(steps|check)/.test(k)||/^settings\.production/.test(k));
 assert.ok(keys.length>=40,String(keys.length));
 for(const key of keys)assert.ok(ui[key].es?.trim()&&ui[key].en?.trim(),key);
 // Owner decisions: names of the two priorities (CAMBIO-2: same words, each one capitalized).
 assert.equal(ui['production.stepsModeFast'].es,'Más Rápido de Conseguir');
 assert.equal(ui['production.stepsModeFast'].en,'Fastest to Get');
 const ids=[...read('src/js/ui/production.js').matchAll(/t\('((?:steps|check)\w+)'/g)].map(m=>'production.'+m[1]);
 for(const key of ids)assert.ok(Object.hasOwn(ui,key),'Missing '+key);
});
