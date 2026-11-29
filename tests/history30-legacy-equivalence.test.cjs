// Final D10 review, finding P2-01: history30 must keep daily and avg30 IDENTICAL to main 47204b5 for
// every input. Ventas reads only those two fields (liquidity context, price-vs-average warning and
// cadence). The calendar fields added for the Plan Omega candidate (avg7, avg30Calendar, lastDate)
// may be null on anomalous rows but can never change daily/avg30 or turn the result into null.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/js/services/esi.js','utf8');
const NOW=Date.parse('2026-11-25T00:00:00Z');

function candidate(esiFetch){
  const segment=source.slice(source.indexOf('function pctPrice('),source.indexOf('let ccp=null'));
  return vm.runInNewContext(segment+'\n({history30})',{esiFetch,FORGE:10000002,JITA44:60003760,
    Date:class extends Date{static now(){return NOW;}}}).history30;
}

// Oracle: history30 of origin/main 47204b5 (src/js/services/esi.js:118-125), verbatim except for the
// injected esiFetch and FORGE, which main resolves from its own scope.
function mainHistory30(esiFetch,FORGE=10000002){
  return async function history30(id){
    try{
      const arr=await (await esiFetch('/markets/'+FORGE+'/history/?type_id='+id)).json();
      if(!Array.isArray(arr)||!arr.length)return{daily:0,avg30:null};
      const last=arr.slice(-30),vol=last.reduce((a,d)=>a+(d.volume||0),0);
      return{daily:vol/30,avg30:vol>0?last.reduce((a,d)=>a+d.average*d.volume,0)/vol:null};
    }catch(e){return null;}
  };
}

function sameLegacy(now,before,label){
  if(before===null){assert.equal(now,null,label+': main returns null');return;}
  assert.equal(typeof now,'object',label);assert.notEqual(now,null,label+': main returns an object');
  assert.ok(Object.is(now.daily,before.daily),`${label}: daily ${now.daily} vs main ${before.daily}`);
  assert.ok(Object.is(now.avg30,before.avg30),`${label}: avg30 ${now.avg30} vs main ${before.avg30}`);
  for(const key of ['avg7','avg30Calendar'])
    assert.ok(now[key]===null||Number.isFinite(now[key]),`${label}: ${key} must be null or finite`);
  assert.ok(now.lastDate===null||typeof now.lastDate==='string',label+': lastDate must be null or a string');
}

async function compare(body,label,{throws=false,jsonThrows=false}={}){
  const esiFetch=async()=>{
    if(throws)throw Error('ESI 503');
    return {json:async()=>{if(jsonThrows)throw SyntaxError('bad json');return structuredClone(body);}};
  };
  sameLegacy(await candidate(esiFetch)(42),await mainHistory30(esiFetch)(42),label);
}

const day=i=>new Date(NOW-(i+1)*86400e3).toISOString().slice(0,10);
const row=(i,volume,average)=>({date:day(i),volume,average});

test('P2-01 reviewer case: an invalid row older than the last 30 keeps main daily=300 and avg30=100',async()=>{
  const body=[null,...Array.from({length:31},(_,i)=>row(30-i,300,100))];
  const esiFetch=async()=>({json:async()=>structuredClone(body)});
  const before=await mainHistory30(esiFetch)(42),now=await candidate(esiFetch)(42);
  assert.deepEqual(before,{daily:300,avg30:100});
  assert.notEqual(now,null,'a null row outside the legacy window must not discard the history');
  assert.equal(now.daily,300);assert.equal(now.avg30,100);
  sameLegacy(now,before,'reviewer case');
});

test('P2-01 fixed cases: empty, non-array, short, long, gaps, null rows, anomalous values and failures',async()=>{
  const valid=n=>Array.from({length:n},(_,i)=>row(n-1-i,10+i,100+i*3));
  const cases={
    empty:[],object:{},nullBody:null,string:'x',number:5,
    one:valid(1),short:valid(3),exact30:valid(30),thirtyOne:valid(31),long:valid(400),
    gaps:valid(60).filter((_,i)=>i%7!==3),
    nullOutside:[null,null,...valid(30)],nullInside:[...valid(20),null,...valid(9)],
    undefinedRow:[undefined,...valid(31)],numberRows:[1,2,...valid(30)],stringRow:['row',...valid(30)],
    zeroVolume:valid(30).map(r=>({...r,volume:0})),missingVolume:valid(30).map(({volume,...r})=>r),
    missingAverage:valid(30).map(({average,...r})=>r),nanValues:valid(30).map((r,i)=>i%5?r:{...r,volume:NaN,average:NaN}),
    negative:valid(30).map((r,i)=>i%3?r:{...r,volume:-5,average:-1}),stringVolume:valid(30).map((r,i)=>i%4?r:{...r,volume:'7'}),
    badDates:valid(35).map((r,i)=>i%6?r:{...r,date:i%2?'bad':12345}),noDate:valid(31).map(({date,...r})=>r),
    infinite:valid(30).map((r,i)=>i===4?{...r,average:Infinity}:r),nested:[[1,2],...valid(30)],
  };
  for(const [label,body] of Object.entries(cases))await compare(body,label);
  await compare(valid(30),'fetch throws',{throws:true});
  await compare(valid(30),'json throws',{jsonThrows:true});
});

test('P2-01 generated histories: zero differences in daily and avg30 against main',async()=>{
  let seed=0x2360236;
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
  const pick=list=>list[Math.floor(rand()*list.length)];
  const anomalous=[null,undefined,0,'x',[],{},{date:'bad'},{volume:NaN},{average:'1'},{volume:-1,average:2},
    {date:day(1),volume:'12',average:50},{date:day(2),volume:Infinity,average:3},{date:day(3),volume:5}];
  let compared=0;
  for(let n=0;n<1500;n++){
    const length=pick([0,1,2,5,29,30,31,45,90,200,410]);
    const body=[];
    for(let i=length;i>0;i--){
      if(rand()<0.15)continue; // gap: a missing day
      body.push(rand()<0.08?structuredClone(pick(anomalous)):row(i,Math.floor(rand()*5000)*(rand()<0.1?0:1),Math.round(rand()*1e6)/100));
    }
    await compare(body,'generated #'+n);compared++;
  }
  assert.equal(compared,1500);
});
