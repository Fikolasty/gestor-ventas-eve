// Compare the product's SDE-driven historical Moon Ore loadouts with archived,
// independent Pyfa EOS observations. No EOS production values enter the catalog.
const fs=require('node:fs');
const path=require('node:path');
const dogma=require('../../src/js/domain/omega-dogma.js');
const extraction=require('../../src/js/domain/omega-extraction.js');
const fits=require('../../src/js/domain/omega-fit-cycles.js');
const [catalogPath,out,...refs]=process.argv.slice(2);
if(!catalogPath||!out||!refs.length)throw Error('Usage: catalogPath out reference.json ...');
const catalog=require(path.resolve(catalogPath));
const results=[];
const tolerance=1e-8;
for(const file of refs){
  const doc=JSON.parse(fs.readFileSync(file,'utf8'));
  if(String(doc.reference_build)!=='3724492')throw Error('SDE build mismatch');
  for(const row of doc.results){
    if(row.status!=='OBSERVED'){results.push({variant:row.variant,profile:row.profile,status:'BLOCKED',reason:row.error||row.status});continue;}
    const [ship,material,tier]=row.variant.split('-');
    if(material!=='moon')throw Error('Not a Moon reference');
    const variant=`moon-legacy-${ship}-${tier}`;
    const max=row.profile.startsWith('All 5');
    const implants=row.implants||[];
    if(implants.length&&!max)throw Error('Unknown Moon implant profile');
    const expectedPair=[20700,22535];
    if(implants.length&&JSON.stringify(implants.map(i=>i.id).sort((a,b)=>a-b))!==JSON.stringify(expectedPair))throw Error('Unknown implants');
    const skill_overrides=max?{}:Object.fromEntries(row.requirements.map(x=>[x.name,x.level]));
    const scenario={variant,profile:max?'All 5':'All 0',skill_overrides,deploy:row.drones.some(d=>d.active>0),implant:implants.length?'Moon implant pair (MX-1005 + Michi)':null};
    const fleet=fits.fleet(scenario,dogma,extraction,catalog);
    if(!row.usable){results.push({variant,profile:row.profile,status:fleet.status==='skill-required'?'PASS':'FAIL',reason:fleet.status});continue;}
    const module=fits.evaluate(scenario,dogma,extraction,catalog);
    if(fleet.status!=='ok'||module.status!=='ok'){results.push({variant,profile:row.profile,status:'FAIL',reason:fleet.status});continue;}
    const checks=[];
    const check=(metric,actual,expected)=>checks.push({metric,actual,expected,delta:actual-expected,status:Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance?'PASS':'FAIL'});
    const extractors=row.modules.filter(m=>/Strip Miner/.test(m.name));
    check('receivedPerHour',fleet.receivedPerHour,row.received_m3_h);
    const residue=3600*(extractors.reduce((s,m)=>s+m.mining_amount*m.residue_probability/100*m.residue_multiplier/(m.duration_ms/1000),0)+row.drones.reduce((s,d)=>s+d.active*(d.drain_m3_s-d.yield_m3_s),0));
    check('residuePerHour',fleet.residuePerHour,residue);
    for(const m of extractors){
      check('duration_ms',module.expected.seconds*1000,m.duration_ms);
      check('mining_amount',module.cycle.normal.received,m.mining_amount);
      check('critical_chance',module.cycle.criticalChance,m.critical_chance);
      check('critical_bonus',module.cycle.critical.received/module.cycle.normal.received-1,m.critical_bonus);
      check('yield_m3_s',module.expected.received/module.expected.seconds,m.yield_m3_s);
      check('drain_m3_s',(module.cycle.normal.received+module.expected.residue)/module.expected.seconds,m.drain_m3_s);
    }
    const base=catalog.variants[variant];
    for(const d of row.drones.filter(d=>d.active>0)){
      const drone=fits.drone(d.name,extraction,{defaultLevel:max?5:0,overrides:skill_overrides},catalog);
      if(!drone){checks.push({metric:'drone-unavailable',status:'FAIL'});continue;}
      const rig=base.droneAmountFactor??1;
      check('drone_yield_m3_s',drone.received*rig/drone.seconds,d.yield_m3_s);
      check('drone_drain_m3_s',(drone.received+drone.residue)*rig/drone.seconds,d.drain_m3_s);
      check('drone_count',Math.min(base.droneCount,base.droneBandwidthLimit,skill_overrides.Drones??(max?5:0)),d.active);
    }
    results.push({variant,profile:row.profile,status:checks.every(c=>c.status==='PASS')?'PASS':'FAIL',checks});
  }
}
fs.writeFileSync(out,JSON.stringify({tolerance,results},null,2));
const counts=results.reduce((acc,row)=>(acc[row.status]=(acc[row.status]||0)+1,acc),{});
const failures=results.filter(row=>row.status!=='PASS').map(row=>({...row,checks:row.checks?.filter(c=>c.status!=='PASS')}));
console.log(JSON.stringify({counts,failures},null,2));
process.exitCode=failures.length?1:0;
