// Synthetic timing fixture (no real market or EOS result is manufactured).
const {performance}=require('node:perf_hooks');
const planner=require('../../src/js/domain/omega-planner.js');
const periods=[],windows=[];
let start=0;
for(let month=0;month<12;month++){
  const length=month===0?28:30;
  periods.push({startMinute:start,endMinute:start+length*1440});
  for(let d=0;d<length;d++)windows.push({startMinute:start+d*1440,endMinute:start+d*1440+180});
  start+=length*1440;
}
const scenario={groups:[{id:'miner',role:'miner',count:99,fit:{variant:'gas-tech-ii',profile:'All 5'},windows},
  {id:'booster',role:'booster',count:1,fit:{variant:'orca',profile:'All 5',core_active:true,charges:['Mining Laser Optimization Charge','Mining Laser Efficiency Charge','Mining Laser Field Enhancement Charge']}}],
  periods,initialInvestmentISK:1000000,commercial:{materialId:'synthetic',unitM3:10,mode:'manual',
    snapshot:{id:'benchmark',market:'manual',source:'synthetic benchmark',at:'2026-11-25T00:00:00Z',quotes:{synthetic:{manual:{unitISK:100}}}},
    salesTaxPct:0,brokerPct:0,relistPct:0,refineryISK:0,freightLegs:[],plexPerAccount:500,plexUnitISK:1000}};
const times=[];
for(let i=0;i<35;i++){
  const begin=performance.now(),result=planner.run(scenario),elapsed=performance.now()-begin;
  if(result.status!=='ok'||result.accounts!==100||result.timeline.periods.length!==12)throw Error('Invalid benchmark');
  if(i>=5)times.push(elapsed);
}
times.sort((a,b)=>a-b);
console.log(JSON.stringify({accounts:100,periods:12,iterations:times.length,medianMS:times[15],p95MS:times[Math.ceil(times.length*.95)-1],maxMS:times.at(-1)}));
