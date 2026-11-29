// Independent Moon EOS boost observations through the product domain.
const fs=require('node:fs');
const dogma=require('../../src/js/domain/omega-dogma.js');
const extraction=require('../../src/js/domain/omega-extraction.js');
const fits=require('../../src/js/domain/omega-fit-cycles.js');
const catalog=require('../../src/js/domain/omega-catalog.js');
const [reference,out]=process.argv.slice(2);
if(!reference||!out)throw Error('Usage: reference.json output.json');
const doc=JSON.parse(fs.readFileSync(reference,'utf8'));
if(doc.reference_build!=='3724492')throw Error('SDE build mismatch');
const tolerance=1e-8;
const results=doc.results.map(row=>{
  const {variant,profile,support,core_active,skill_overrides}=row;
  const base={variant,profile,support,core_active,skill_overrides};
  if(row.status!=='OBSERVED'||!row.usable)return {...base,status:'BLOCKED',reason:row.error||'unusable reference'};
  const module=fits.evaluate(row,dogma,extraction);
  const fleet=fits.fleet(row,dogma,extraction);
  if(module.status!=='ok'||fleet.status!=='ok')return {...base,status:'FAIL',reason:`${module.status}/${fleet.status}`};
  const checks=[];
  const check=(metric,actual,expected)=>checks.push({metric,actual,expected,delta:actual-expected,status:Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance?'PASS':'FAIL'});
  const strip=row.modules.filter(m=>/Strip Miner/.test(m.name));
  check('fleet.receivedPerHour',fleet.receivedPerHour,row.received_m3_h);
  check('fleet.residuePerHour',fleet.residuePerHour,3600*(strip.reduce((s,m)=>s+m.mining_amount*m.residue_probability/100*m.residue_multiplier/(m.duration_ms/1000),0)+row.drones.reduce((s,d)=>s+d.active*(d.drain_m3_s-d.yield_m3_s),0)));
  for(const m of strip){
    check('strip.duration_ms',module.expected.seconds*1000,m.duration_ms);
    check('strip.amount',module.cycle.normal.received,m.mining_amount);
    check('strip.critChance',module.cycle.criticalChance,m.critical_chance);
    check('strip.critBonus',module.cycle.critical.received/module.cycle.normal.received-1,m.critical_bonus);
    check('strip.yield_m3_s',module.expected.received/module.expected.seconds,m.yield_m3_s);
    check('strip.drain_m3_s',(module.cycle.normal.received+module.expected.residue)/module.expected.seconds,m.drain_m3_s);
  }
  const fit=catalog.variants[variant];
  for(const d of row.drones.filter(d=>d.active>0)){
    const drone=fits.drone(d.name,extraction,{defaultLevel:5,overrides:skill_overrides},catalog);
    if(!drone){checks.push({metric:'drone unavailable',status:'FAIL'});continue;}
    const rig=fit.droneAmountFactor??1;
    check('drone.yield_m3_s',drone.received*rig/drone.seconds,d.yield_m3_s);
    check('drone.drain_m3_s',(drone.received+drone.residue)*rig/drone.seconds,d.drain_m3_s);
    check('drone.count',Math.min(fit.droneCount,fit.droneBandwidthLimit,skill_overrides.Drones??5),d.active);
  }
  return {...base,status:checks.every(c=>c.status==='PASS')?'PASS':'FAIL',checks};
});
fs.writeFileSync(out,JSON.stringify({tolerance,results},null,2));
const failures=results.filter(r=>r.status!=='PASS').map(r=>({...r,checks:r.checks?.filter(c=>c.status!=='PASS')}));
console.log(JSON.stringify({rows:results.length,pass:results.length-failures.length,failures},null,2));
process.exitCode=failures.length?1:0;
