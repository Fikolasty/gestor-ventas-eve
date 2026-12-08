const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=n=>fs.readFileSync(path.join(__dirname,'../src/js/domain/',n),'utf8');
const {productionEstimate,productionRigBonus,recipes}=vm.runInNewContext(src('production-materials.js')+src('production-data.js')+src('production.js')+'\n({productionEstimate,productionRigBonus,recipes:FUEL_RECIPES})');
const rates={broker:.0115,instant:.9663,order:.9548};
const plan=()=>({fuel:4247,jobs:10,runs:200,me:10,te:20,slots:5,kind:'BPO',available:200,shipping:0,outbound:0,install:100,acquire:'sell',sale:'order',owned:{},sent:{},included:{},manual:{},discount:{},fuelPrice:null,facility:'station',security:'high',rigM:0,rigT:0,industry:1,advanced:0,index:5,facilityTax:.25,sccTax:4,alphaTax:0,regionTax:0});
const quotes=()=>Object.fromEntries(recipes.flatMap(f=>[f,...f.materials]).map(x=>[x.id,{topBuy:10,topSell:20,queriedAt:1}]));
const adj=()=>Object.fromEntries(recipes.flatMap(f=>f.materials).map(x=>[x.id,10]));
const estimate=(p=plan(),q=quotes(),a=adj(),r=recipes.find(x=>x.id===p.fuel))=>productionEstimate(p,r,q,a,rates);
test('All four SDE recipes use the correct isotope and produce 80000 blocks',()=>{
 for(const [id,bp,isotope] of [[4247,4315,16274],[4246,4316,17889],[4051,4314,17888],[4312,4313,17887]]){
  const p=plan();p.fuel=id;const r=recipes.find(x=>x.id===id),m=estimate(p);
  assert.equal(r.bp,bp);assert.equal(r.quantity,40);assert.equal(r.time,900);assert.equal(r.volume,5);
  assert.equal(m.blocks,80000);assert.equal(m.rows.find(x=>x.id===isotope).required,810000);
  assert.equal(m.rows.length,9);assert.equal(m.volume,400000);
 }
});
test('Material ceiling is per job and minimum is one per run',()=>{
 const p=plan();p.runs=1;const m=estimate(p);
 assert.equal(m.rows.find(x=>x.id===44).required,40); // aggregate ceiling would incorrectly give 36
 assert.equal(m.rows.find(x=>x.id===9848).required,10);
});
test('BPC availability applies per copy and does not restrict BPO',()=>{
 const p=plan();p.runs=201;p.kind='BPC';assert.equal(estimate(p).valid,false);
 p.kind='BPO';assert.equal(estimate(p).valid,true);
});
test('Stock buys only the shortage, caps usage and preserves excess',()=>{
 const p=plan();p.owned[44]=7000;const row=estimate(p).rows.find(x=>x.id===44);
 assert.equal(row.missing,200);assert.equal(row.cost,4000);assert.equal(row.used,7000);
 p.owned[44]=10000;assert.equal(estimate(p).rows.find(x=>x.id===44).remaining,2800);
});
test('Equal shipping is charged exactly once and changes both profits by 700',()=>{
 const p=plan(),before=estimate(p);p.shipping=700;p.included={44:true,3689:true};p.sent={44:500,3689:5000};
 const after=estimate(p);
 assert.equal(before.profit-after.profit,700);assert.equal(before.cashProfit-after.cashProfit,700);
 assert.equal(after.rows.find(x=>x.id===44).shipping,350);assert.equal(after.rows.find(x=>x.id===3689).shippingUnit,.07);
 p.included={};assert.equal(estimate(p).profit,null);assert.equal(estimate(p).allocation.complete,false);
});
test('Acquisition discount, manual override and order fees are explicit',()=>{
 const p=plan();p.acquire='discount';p.discount[44]=5;let row=estimate(p).rows.find(x=>x.id===44);
 assert.equal(row.price,19);assert.equal(row.cost,7200*19*1.0115);
 p.manual[44]=570;row=estimate(p).rows.find(x=>x.id===44);assert.equal(row.price,570);
 p.acquire='sell';assert.equal(estimate(p).rows.find(x=>x.id===44).cost,7200*570);
});
test('EIV uses unmodified base recipe and installation is separate from market tax',()=>{
 const p=plan();p.install=null;const m=estimate(p);
 assert.equal(m.eiv,20600000);assert.equal(m.install,1905500);
 p.me=0;assert.equal(estimate(p).install,m.install);
 p.facility='raitaru';assert.equal(estimate(p).install,Math.ceil(2060000*(.05*.97+.0025+.04))*10);
 p.install=123.45;assert.equal(estimate(p,quotes(),{}).install,123.45);
 p.install=null;assert.equal(estimate(p,quotes(),{}).install,null);
});
test('Manufacturing skills, structure and rigs multiply time; slots create waves',()=>{
 const p=plan();let m=estimate(p);assert.equal(m.waves,2);assert.equal(m.perJobSeconds,138240);assert.equal(m.seconds,276480);
 p.facility='raitaru';p.security='null';p.rigM=2;p.rigT=1;p.advanced=5;
 m=estimate(p);assert.ok(Math.abs(m.perJobSeconds-900*200*.8*.85*(1-.2*2.1)*.96*.85)<1e-8);
 assert.equal(m.rows.find(x=>x.id===44).perJob,Math.ceil(Math.round(4*200*.9*.99*(1-.024*2.1)*100)/100));
});
test('Missing quote/index/owned opportunity stays unknown; no invented profit',()=>{
 const p=plan(),q=quotes();delete q[44];let m=estimate(p,q);
 assert.equal(m.priceComplete,false);assert.equal(m.cashProfit,null);assert.equal(m.profit,null);
 p.owned[44]=10000;m=estimate(p,q);assert.equal(m.priceComplete,true);assert.equal(m.opportunity,null);assert.notEqual(m.cashProfit,null);assert.equal(m.profit,null);
 p.install=null;p.index=null;assert.equal(estimate(p).install,null);
});
test('Sale mode and own stock change economic profit without inventing cash spending',()=>{
 const p=plan();p.owned[44]=7200;let m=estimate(p);
 assert.equal(m.opportunity,7200*10*.9663);assert.ok(Math.abs(m.cashProfit-m.profit-m.opportunity)<1e-6);
 assert.equal(m.net,80000*20*.9548);p.sale='instant';assert.equal(estimate(p).net,80000*10*.9663);
});

test('Combined L/XL rigs cannot mix levels and fractional-cent freight is invalid',()=>{
 const p=plan();p.facility='azbel';p.rigM=1;p.rigT=2;assert.equal(estimate(p).valid,false);
 p.rigT=1;assert.equal(estimate(p).valid,true);p.shipping=1.001;assert.equal(estimate(p).valid,false);p.shipping=0;p.industry=0;assert.equal(estimate(p).valid,false);
});

test('productionRigBonus gives the effective rig bonus per facility and security',()=>{
 const close=(got,want)=>assert.ok(Math.abs(got-want)<1e-12,`${got} != ${want}`);
 for(const [security,rigM,rigT] of [['high',2,2],['null',1,1],['low',2,1]]){const b=productionRigBonus('station',security,rigM,rigT);assert.equal(b.material,0);assert.equal(b.time,0);}
 let b=productionRigBonus('raitaru','low',2,0);close(b.material,.0456);close(b.time,0);
 b=productionRigBonus('raitaru','null',0,1);close(b.material,0);close(b.time,.42);
 b=productionRigBonus('azbel','high',1,1);close(b.material,.02);close(b.time,.20);
 b=productionRigBonus('sotiyo','null',2,2);close(b.material,.0504);close(b.time,.504);
 assert.equal(productionRigBonus('raitaru',null,2,2),null);
 assert.equal(productionRigBonus('raitaru','high',3,0),null);
 assert.equal(productionRigBonus('unknown','high',0,0),null);
});
// Values fixed from the base (259aa71) before productionRigBonus was introduced.
const BASE_RIG_MATRIX=[
 "station|high|0|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|0|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|0|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|1|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|1|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|1|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|2|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|2|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|high|2|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|0|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|0|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|0|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|1|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|1|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|1|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|2|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|2|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|low|2|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|0|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|0|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|0|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|1|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|1|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|1|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|2|0|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|2|1|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "station|null|2|2|true|138240|200/720/720/1620/3600/3960/30600/63000/81000|37084000",
 "raitaru|high|0|0|true|117504|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|high|0|1|true|94003.2|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|high|0|2|true|89303.04|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|high|1|0|true|117504|200/699/699/1572/3493/3842/29689/61123/78587|35980800",
 "raitaru|high|1|1|true|94003.2|200/699/699/1572/3493/3842/29689/61123/78587|35980800",
 "raitaru|high|1|2|true|89303.04|200/699/699/1572/3493/3842/29689/61123/78587|35980800",
 "raitaru|high|2|0|true|117504|200/696/696/1566/3479/3827/29567/60874/78266|35834200",
 "raitaru|high|2|1|true|94003.2|200/696/696/1566/3479/3827/29567/60874/78266|35834200",
 "raitaru|high|2|2|true|89303.04|200/696/696/1566/3479/3827/29567/60874/78266|35834200",
 "raitaru|low|0|0|true|117504|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|low|0|1|true|72852.48|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|low|0|2|true|63922.17600000001|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|low|1|0|true|117504|200/686/686/1543/3429/3772/29143/60000/77143|35320400",
 "raitaru|low|1|1|true|72852.48|200/686/686/1543/3429/3772/29143/60000/77143|35320400",
 "raitaru|low|1|2|true|63922.17600000001|200/686/686/1543/3429/3772/29143/60000/77143|35320400",
 "raitaru|low|2|0|true|117504|200/681/681/1531/3402/3742/28913/59526/76534|35042000",
 "raitaru|low|2|1|true|72852.48|200/681/681/1531/3402/3742/28913/59526/76534|35042000",
 "raitaru|low|2|2|true|63922.17600000001|200/681/681/1531/3402/3742/28913/59526/76534|35042000",
 "raitaru|null|0|0|true|117504|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|null|0|1|true|68152.31999999999|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|null|0|2|true|58281.984|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "raitaru|null|1|0|true|117504|200/683/683/1537/3415/3756/29022/59751/76823|35174000",
 "raitaru|null|1|1|true|68152.31999999999|200/683/683/1537/3415/3756/29022/59751/76823|35174000",
 "raitaru|null|1|2|true|58281.984|200/683/683/1537/3415/3756/29022/59751/76823|35174000",
 "raitaru|null|2|0|true|117504|200/677/677/1523/3385/3723/28768/59227/76149|34865800",
 "raitaru|null|2|1|true|68152.31999999999|200/677/677/1523/3385/3723/28768/59227/76149|34865800",
 "raitaru|null|2|2|true|58281.984|200/677/677/1523/3385/3723/28768/59227/76149|34865800",
 "azbel|high|0|0|true|110592|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "azbel|high|0|1|false|||",
 "azbel|high|0|2|false|||",
 "azbel|high|1|0|false|||",
 "azbel|high|1|1|true|88473.59999999999|200/699/699/1572/3493/3842/29689/61123/78587|35980800",
 "azbel|high|1|2|false|||",
 "azbel|high|2|0|false|||",
 "azbel|high|2|1|false|||",
 "azbel|high|2|2|true|84049.92|200/696/696/1566/3479/3827/29567/60874/78266|35834200",
 "azbel|low|0|0|true|110592|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "azbel|low|0|1|false|||",
 "azbel|low|0|2|false|||",
 "azbel|low|1|0|false|||",
 "azbel|low|1|1|true|68567.04|200/686/686/1543/3429/3772/29143/60000/77143|35320400",
 "azbel|low|1|2|false|||",
 "azbel|low|2|0|false|||",
 "azbel|low|2|1|false|||",
 "azbel|low|2|2|true|60162.048|200/681/681/1531/3402/3742/28913/59526/76534|35042000",
 "azbel|null|0|0|true|110592|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "azbel|null|0|1|false|||",
 "azbel|null|0|2|false|||",
 "azbel|null|1|0|false|||",
 "azbel|null|1|1|true|64143.36|200/683/683/1537/3415/3756/29022/59751/76823|35174000",
 "azbel|null|1|2|false|||",
 "azbel|null|2|0|false|||",
 "azbel|null|2|1|false|||",
 "azbel|null|2|2|true|54853.632|200/677/677/1523/3385/3723/28768/59227/76149|34865800",
 "sotiyo|high|0|0|true|96768|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "sotiyo|high|0|1|false|||",
 "sotiyo|high|0|2|false|||",
 "sotiyo|high|1|0|false|||",
 "sotiyo|high|1|1|true|77414.4|200/699/699/1572/3493/3842/29689/61123/78587|35980800",
 "sotiyo|high|1|2|false|||",
 "sotiyo|high|2|0|false|||",
 "sotiyo|high|2|1|false|||",
 "sotiyo|high|2|2|true|73543.68|200/696/696/1566/3479/3827/29567/60874/78266|35834200",
 "sotiyo|low|0|0|true|96768|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "sotiyo|low|0|1|false|||",
 "sotiyo|low|0|2|false|||",
 "sotiyo|low|1|0|false|||",
 "sotiyo|low|1|1|true|59996.159999999996|200/686/686/1543/3429/3772/29143/60000/77143|35320400",
 "sotiyo|low|1|2|false|||",
 "sotiyo|low|2|0|false|||",
 "sotiyo|low|2|1|false|||",
 "sotiyo|low|2|2|true|52641.792|200/681/681/1531/3402/3742/28913/59526/76534|35042000",
 "sotiyo|null|0|0|true|96768|200/713/713/1604/3564/3921/30294/62370/80190|36713800",
 "sotiyo|null|0|1|false|||",
 "sotiyo|null|0|2|false|||",
 "sotiyo|null|1|0|false|||",
 "sotiyo|null|1|1|true|56125.43999999999|200/683/683/1537/3415/3756/29022/59751/76823|35174000",
 "sotiyo|null|1|2|false|||",
 "sotiyo|null|2|0|false|||",
 "sotiyo|null|2|1|false|||",
 "sotiyo|null|2|2|true|47996.928|200/677/677/1523/3385/3723/28768/59227/76149|34865800"
];
test('productionEstimate is unchanged across facility x security x rigM x rigT',()=>{
 const got=[];
 for(const facility of ['station','raitaru','azbel','sotiyo'])for(const security of ['high','low','null'])for(const rigM of [0,1,2])for(const rigT of [0,1,2]){
  const m=estimate({...plan(),install:null,facility,security,rigM,rigT});
  got.push([facility,security,rigM,rigT,m.valid,m.valid?m.perJobSeconds:null,m.valid?m.rows.map(r=>r.perJob).join('/'):null,m.valid?m.purchases:null].join('|'));
 }
 assert.equal(JSON.stringify(got),JSON.stringify(BASE_RIG_MATRIX));
});
test('A missing security is unknown and never becomes the null-sec multiplier',()=>{
 const p={...plan(),facility:'raitaru',security:null,rigM:2,rigT:2};
 assert.equal(estimate(p).valid,false);
 p.security='null';assert.equal(estimate(p).valid,true);
});

// FB-SPLIT-01: jobs split between 1–99 manual characters (FB-PLAN-02), 11 slots each.
const split=vm.runInNewContext(src('production-materials.js')+src('production-data.js')+src('production.js')+
 fs.readFileSync(path.join(__dirname,'../src/js/ui/format.js'),'utf8')+'\n({productionEstimate,productionWaves,PRODUCTION_SLOTS_PER_CHARACTER,formatDuration})');
const splitPlan=(parts,extra={})=>{const p={...plan(),...extra,split:parts,jobs:parts.reduce((a,b)=>a+b,0)};delete p.slots;return p;};
test('the split total drives blocks and every "needed" figure',()=>{
 const one=estimate(splitPlan([1])),m=estimate(splitPlan([10,9,11])),r=recipes.find(x=>x.id===4247);
 assert.equal(m.valid,true);
 assert.equal(m.blocks,30*200*r.quantity);
 for(const row of m.rows){const per=one.rows.find(x=>x.id===row.id).perJob;assert.equal(row.perJob,per);assert.equal(row.required,per*30);}
 const more=estimate(splitPlan([10,12,11]));
 assert.equal(more.blocks,33*200*r.quantity);
 assert.equal(more.rows[0].required,more.rows[0].perJob*33);
});
test('waves are set by the busiest character: max(ceil(j/11))',()=>{
 assert.equal(split.PRODUCTION_SLOTS_PER_CHARACTER,11);
 assert.equal(split.productionWaves([10,9,11]),1);
 assert.equal(split.productionWaves([12,1]),2);
 assert.equal(split.productionWaves([23]),3);
 assert.equal(split.productionWaves([11,11,11]),1);
 assert.equal(estimate(splitPlan([12,1])).waves,2);
 // The old single-pool formula would say 1 wave here: the split must win.
 assert.equal(estimate({...splitPlan([12,1]),slots:13}).waves,2);
});
test('characters run in parallel: 2744 min per job is also the batch duration',()=>{
 const r={...recipes.find(x=>x.id===4247),time:171500};
 const p=extra=>({...splitPlan([10,9,11]),runs:1,te:0,...extra});
 const m=split.productionEstimate(p(),r,quotes(),adj(),rates);
 assert.equal(Math.round(m.perJobSeconds),164640);
 assert.equal(Math.round(m.seconds),164640);
 assert.equal(split.formatDuration(m.seconds),'1d 21h 44m');
 const twice=split.productionEstimate({...splitPlan([12]),runs:1,te:0},r,quotes(),adj(),rates);
 assert.equal(Math.round(twice.seconds),2*164640);
 assert.equal(split.formatDuration(twice.seconds),'3d 19h 28m');
});
test('an invalid split is rejected, never coerced',()=>{
 for(const parts of [[],[0],[1.5],Array(100).fill(1),['3'],[NaN],[-1]]){
  const p={...plan(),split:parts,jobs:3};delete p.slots;
  assert.equal(estimate(p).valid,false,JSON.stringify(parts));
 }
 assert.equal(estimate({...splitPlan([3,4]),jobs:8}).valid,false,'the split must add up to the total');
 assert.equal(estimate(splitPlan([5000,5001])).valid,false,'the total keeps its 10000 cap');
 assert.equal(estimate(splitPlan([1,1,1,1,1,1])).valid,true);
 assert.equal(estimate(splitPlan(Array(99).fill(1))).valid,true);
});
