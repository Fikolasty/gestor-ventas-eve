const fs=require('node:fs');
const dogma=require('../../src/js/domain/omega-dogma.js');
const extraction=require('../../src/js/domain/omega-extraction.js');
const fits=require('../../src/js/domain/omega-fit-cycles.js');
const path=require('node:path');
const [catalogPath,out,...refs]=process.argv.slice(2);
const catalog=require(path.resolve(catalogPath));
const results=[];
const tolerance=1e-8;
for(const file of refs){
 const doc=JSON.parse(fs.readFileSync(file,'utf8'));
 for(const row of doc.results){
  if(row.status!=='OBSERVED'){results.push({variant:row.variant,profile:row.profile,status:'BLOCKED',reason:row.error||row.status});continue;}
  const [ship,material,tier]=row.variant.split('-');
  const variant=material+'-legacy-'+ship+'-'+tier;
  const skill_overrides=row.profile==='All 5'?{}:Object.fromEntries(row.requirements.map(x=>[x.name,x.level]));
  const cpu=row.profile.match(/CPU Management (\d)/);
  if(cpu)skill_overrides['CPU Management']=Number(cpu[1]);
  const scenario={variant,profile:row.profile==='All 5'?'All 5':'All 0',skill_overrides,deploy:row.drones.some(d=>d.active>0)};
  const fleet=fits.fleet(scenario,dogma,extraction,catalog);
  const checks=[];
  const check=(metric,actual,expected)=>checks.push({metric,actual,expected,delta:actual-expected,status:Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance?'PASS':'FAIL'});
  if(!row.usable){
   results.push({variant,profile:row.profile,status:fleet.status==='skill-required'?'PASS':'FAIL',reason:fleet.status});continue;
  }
  const module=fits.evaluate(scenario,dogma,extraction,catalog);
  if(fleet.status!=='ok'||module.status!=='ok'){results.push({variant,profile:row.profile,status:'FAIL',reason:fleet.status});continue;}
  check('receivedPerHour',fleet.receivedPerHour,row.received_m3_h);
  const harvesters=row.modules.filter(m=>/Gas Cloud Harvester|^(?:ORE )?Ice Harvester(?: I| II)?$/.test(m.name));
  const expectedResidue=3600*(harvesters.reduce((s,m)=>s+m.mining_amount*m.residue_probability/100*m.residue_multiplier/(m.duration_ms/1000),0)+row.drones.filter(d=>d.active>0).reduce((s,d)=>s+d.active*(d.drain_m3_s-d.yield_m3_s),0));
  check('residuePerHour',fleet.residuePerHour,expectedResidue);
  for(const m of harvesters){
   check('duration_ms',module.expected.seconds*1000,m.duration_ms);
   check('yield_m3_s',module.expected.received/module.expected.seconds,m.yield_m3_s);
   check('drain_m3_s',(module.cycle.normal.received+module.expected.residue)/module.expected.seconds,m.drain_m3_s);
  }
  results.push({variant,profile:row.profile,status:checks.every(c=>c.status==='PASS')?'PASS':'FAIL',checks});
 }
}
fs.writeFileSync(out,JSON.stringify({tolerance,results},null,2));
console.log(results.map(r=>[r.variant,r.profile,r.status,r.checks?.filter(c=>c.status!=='PASS')]).filter(r=>r[2]!=='PASS'));
console.log(results.filter(r=>r.status==='PASS').length+'/'+results.length);
process.exitCode=results.some(r=>r.status!=='PASS')?1:0;
