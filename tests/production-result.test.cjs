// FB-RESULT-01: Fuel Blocks Result. Pure formulas and the defensive reader of mm.production.result.v1.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const r=vm.runInNewContext(read('src/js/domain/production-materials.js')+read('src/js/domain/production-data.js')+read('src/js/domain/production.js')+read('src/js/domain/production-result.js')+
 '\n({PRODUCTION_RESULT_KEY,readProductionResult,resultAutoPrice,resultMaterialCost,resultEarnings,resultSellMaterials,resultVerdict,resultHeldValue})');
const plain=value=>JSON.parse(JSON.stringify(value));
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<=eps,`${a} ≠ ${b}`);

test('real cost per unit is the weighted average of what you had and what you paid (image 04)',()=>{
 // Robotics: 909 held at Jita Sell 88,160 plus a 5.4 B lot from another player.
 const robotics=r.resultMaterialCost({needed:75060,had:909,bought:74151,instant:88160,origin:'player',paid:5_400_000_000,auto:null});
 assert.equal(robotics.total,5_480_137_440);
 near(robotics.unit,5_480_137_440/75060);
 assert.equal(Math.round(robotics.unit),73010);
 // Coolant: buy order with a typed unit price.
 const coolant=r.resultMaterialCost({needed:576630,had:22463,bought:554167,instant:10760,origin:'order',paid:9913,auto:1});
 assert.equal(coolant.total,5_735_159_351);
 near(coolant.unit,5_735_159_351/576630);
 // Without a typed amount the automatic price is used, per unit.
 const auto=r.resultMaterialCost({needed:10,had:0,bought:10,instant:null,origin:'direct',paid:null,auto:20});
 assert.deepEqual(plain(auto),{total:200,unit:20,paid:200});
 // Nothing bought: the paid field does not count, even when it is empty or the origin has no automatic price.
 assert.equal(r.resultMaterialCost({needed:5,had:5,bought:0,instant:3,origin:'player',paid:null,auto:null}).total,15);
});

test('real cost stays pending without the instant value or the paid amount; no card without needed units',()=>{
 assert.equal(r.resultMaterialCost({needed:10,had:4,bought:6,instant:null,origin:'order',paid:5,auto:5}).total,null);
 assert.equal(r.resultMaterialCost({needed:10,had:0,bought:10,instant:null,origin:'player',paid:null,auto:null}).unit,null);
 assert.equal(r.resultMaterialCost({needed:0,had:0,bought:0,instant:1,origin:'order',paid:null,auto:1}),null);
});

test('automatic paid price: order includes the broker, direct is Jita Sell, another player has none',()=>{
 assert.equal(r.resultAutoPrice('order',{buy:100,sell:120},.03),103);
 assert.equal(r.resultAutoPrice('direct',{buy:100,sell:120},.03),120);
 assert.equal(r.resultAutoPrice('player',{buy:100,sell:120},.03),null);
 assert.equal(r.resultAutoPrice('order',{buy:null,sell:120},.03),null);
});

test('profit with and without transport: system sales pay no outbound and no market fees',()=>{
 const base={materials:47_461_299_570,install:100_425_000,inbound:0,outbound:9_000_000,price:56000,blocks:960000,rateJita:.9,seconds:164628};
 const here=r.resultEarnings({...base,where:'system'});
 assert.equal(here.revenue,53_760_000_000);
 assert.equal(here.spent,47_561_724_570);
 assert.equal(here.shipping,0);
 assert.equal(here.profit,6_198_275_430);
 near(here.perHour,6_198_275_430*3600/164628);
 const jita=r.resultEarnings({...base,where:'jita'});
 near(jita.revenue,960000*56000*.9);
 assert.equal(jita.shipping,9_000_000);
 assert.equal(jita.spent,47_561_724_570+9_000_000);
 near(jita.profit,960000*56000*.9-47_570_724_570,1e-3);
 // Missing pieces keep the figures pending.
 assert.equal(r.resultEarnings({...base,where:'system',price:null}).profit,null);
 assert.equal(r.resultEarnings({...base,where:'system',price:null}).spent,47_561_724_570);
 assert.equal(r.resultEarnings({...base,where:'system',materials:null}).spent,null);
 assert.equal(r.resultEarnings({...base,where:'system',seconds:null}).perHour,null);
});

test('selling the materials values every required unit in both modes; inbound counts, install does not',()=>{
 const rows=[{required:100,buy:10,sell:12},{required:50,buy:4,sell:5}];
 const out=r.resultSellMaterials({rows,inbound:20,materials:1000,rateInst:.9,rateJita:.8});
 near(out.instant.value,(100*10+50*4)*.9);
 near(out.instant.profit,(100*10+50*4)*.9-1020);
 near(out.order.value,(100*12+50*5)*.8);
 near(out.order.profit,(100*12+50*5)*.8-1020);
 // A missing quote leaves only that mode pending.
 const partial=r.resultSellMaterials({rows:[{required:100,buy:null,sell:12}],inbound:0,materials:1000,rateInst:.9,rateJita:.8});
 assert.equal(partial.instant.profit,null);
 near(partial.order.profit,100*12*.8-1000);
 assert.equal(r.resultSellMaterials({rows,inbound:0,materials:null,rateInst:.9,rateJita:.8}).order.profit,null);
});

test('verdict: the winner, ties to manufacturing, loss and pending',()=>{
 assert.deepEqual(plain(r.resultVerdict(6_198_275_430,472_322_723)),{best:'make',tone:'win',diff:5_725_952_707});
 assert.deepEqual(plain(r.resultVerdict(100,300)),{best:'materials',tone:'lose',diff:200});
 assert.equal(r.resultVerdict(50,50).best,'make');
 assert.deepEqual(plain(r.resultVerdict(-10,-5)),{best:'materials',tone:'loss',diff:5});
 assert.equal(r.resultVerdict(-10,-50).tone,'loss');
 assert.deepEqual(plain(r.resultVerdict(null,5)),{best:null,tone:'pending',diff:null});
 assert.equal(r.resultVerdict(5,null).tone,'pending');
});

test('mm.production.result.v1 round-trips and drops only what is invalid',()=>{
 assert.equal(r.PRODUCTION_RESULT_KEY,'mm.production.result.v1');
 const defaults={v:1,where:'system',price:'jita',materials:{}};
 const good={v:1,where:'jita',price:'mine',mine:56000,materials:{9848:{origin:'player',paid:5_400_000_000},9832:{origin:'order'}}};
 assert.deepEqual(plain(r.readProductionResult(JSON.stringify(good))),plain(good));
 for(const raw of ['{broken',null,'null','[]','"x"','5',JSON.stringify({...good,v:2}),JSON.stringify([good])])
  assert.deepEqual(plain(r.readProductionResult(raw)),defaults,String(raw));
 assert.deepEqual(plain(r.readProductionResult(JSON.stringify({v:1,where:'x',price:'y'}))),defaults);
 for(const mine of ['1,000',-5,1.5,1e300,0,null])
  assert.deepEqual(plain(r.readProductionResult(JSON.stringify({v:1,where:'jita',price:'mine',mine}))),{...defaults,where:'jita'},String(mine));
 assert.deepEqual(plain(r.readProductionResult(JSON.stringify({v:1,price:'jita',mine:7}))),{...defaults,mine:7},'a valid price of mine is kept even when not selected');
 const mixed=r.readProductionResult(JSON.stringify({v:1,materials:{
  9848:{origin:'player',paid:5},34:{origin:'order',paid:1},9832:{origin:'zz',paid:1},44:{origin:'direct',paid:'7'},
  3689:{origin:'order',paid:-1},16275:{origin:'order',paid:2e15},3683:[],16272:{origin:'direct',paid:0},'1e3':{origin:'order'}}}));
 assert.deepEqual(plain(mixed.materials),{9848:{origin:'player',paid:5},44:{origin:'direct'},3689:{origin:'order'},16275:{origin:'order'},16272:{origin:'direct',paid:0}});
 // NaN is not JSON: the reader also guards values built in memory.
 assert.deepEqual(plain(r.readProductionResult({v:1,materials:{9848:{origin:'order',paid:NaN}}}).materials),{9848:{origin:'order'}});
 assert.deepEqual(plain(r.readProductionResult(JSON.stringify({v:1,materials:[]})).materials),{});
});

test('every production.result* key used by the code exists in ES and EN',()=>{
 const ui=JSON.parse(read('src/i18n/ui.json')),code=read('src/js/ui/production.js');
 const keys=[...new Set([...code.matchAll(/\bt\('(result\w+)'/g)].map(m=>m[1]))];
 assert.ok(keys.length>=30,`only ${keys.length} result keys used`);
 for(const key of keys)for(const lang of ['es','en'])assert.ok(ui['production.'+key]?.[lang]?.trim(),`production.${key} ${lang}`);
});

// FB-INV-01: investment = materials (what you had, net of the courier you did not pay, plus what you bought) + installation
// + transport. The sign of that courier lives in resultHeldValue alone.
test('what you had is worth Jita minus the courier you did not pay, and only resultHeldValue decides that sign',()=>{
 assert.equal(r.resultHeldValue(1000,150),850);
 assert.equal(r.resultHeldValue(1000,0),1000);
 const args={needed:10,had:4,bought:6,instant:100,origin:'direct',paid:null,auto:120};
 assert.deepEqual(plain(r.resultMaterialCost(args)),{total:400+720,unit:112,paid:720},'heldCourier defaults to 0');
 assert.deepEqual(plain(r.resultMaterialCost({...args,heldCourier:30})),{total:370+720,unit:109,paid:720});
 assert.equal(r.resultMaterialCost({...args,had:0,bought:10,heldCourier:30}).total,1200,'nothing held, nothing discounted');
 const code=read('src/js/domain/production-result.js').replace(/\/\/.*$/gm,'');
 const body=code.slice(code.indexOf('function resultMaterialCost'),code.indexOf('function resultEarnings'));
 assert.match(body,/resultHeldValue\(/);
 assert.equal((code.match(/value-courier/g)||[]).length,1,'the sign is written in one place');
});
test('earned = sale − investment; ROI = earned ÷ investment, pending with no investment',()=>{
 // Held 400 net of 30 courier + bought 720 = 1090 materials; install 200; transport 60 of the bought m³.
 const materials=r.resultMaterialCost({needed:10,had:4,bought:6,instant:100,origin:'direct',paid:null,auto:120,heldCourier:30}).total;
 const out=r.resultEarnings({materials,install:200,inbound:60,outbound:500,where:'system',price:50,blocks:40,rateJita:.9,seconds:7200});
 assert.equal(out.spent,1090+200+60);
 assert.equal(out.revenue,2000);
 assert.equal(out.profit,2000-1350);
 near(out.roi,650/1350);
 near(out.perHour,650*3600/7200);
 const jita=r.resultEarnings({materials,install:200,inbound:60,outbound:500,where:'jita',price:50,blocks:40,rateJita:.9,seconds:7200});
 assert.equal(jita.spent,1850);near(jita.roi,(1800-1850)/1850);
 assert.equal(r.resultEarnings({materials:0,install:0,inbound:0,outbound:0,where:'system',price:50,blocks:40,rateJita:.9,seconds:1}).roi,null);
 assert.equal(r.resultEarnings({materials,install:200,inbound:60,outbound:0,where:'system',price:null,blocks:40,rateJita:.9,seconds:1}).roi,null);
});
