const assert = require('node:assert/strict');
const test = require('node:test');
const training = require('../src/js/domain/omega-training.js');

test('optional referred SP is spent once in queue order, preserving unused SP and inputs', () => {
  const skill = { rank: 1, primary: 'int', secondary: 'mem', requirements: [] };
  const input = {
    catalog: { Mining: skill, Barge: { ...skill, requirements: [['Mining', 2]] } },
    targets: { Barge: 1, Mining: 2 },
    progress: { Barge: { level: 0, sp: 0 }, Mining: { level: 1, sp: 1000 } },
    attributes: { int: 20, mem: 20 },
  };
  const partial = training.queue({ ...input, referredSP: 500 });
  assert.deepEqual(partial.steps.map(({ appliedSP, trainedSP }) => [appliedSP, trainedSP]),
    [[415, 0], [85, 165]]);
  assert.equal(partial.elapsedMinutes, 5.5);
  assert.equal(partial.usedReferredSP, 500);
  const full = training.queue({ ...input, referredSP: 1000000 });
  assert.equal(full.elapsedMinutes, 0);
  assert.equal(full.unusedReferredSP, 999335);
  assert.equal(training.queue(input).usedReferredSP, 0);
  assert.equal(input.progress.Mining.sp, 1000);
  assert.equal(training.queue({ ...input, referredSP: 1000001 }).status, 'invalid-input');
});

test('queue resolves prerequisites once and carries partial SP into milestones', () => {
  const skill = { rank: 1, primary: 'int', secondary: 'mem', requirements: [] };
  const result = training.queue({
    catalog: { Mining: skill, Barge: { ...skill, requirements: [['Mining', 2]] } },
    targets: { Barge: 1, Mining: 2 },
    progress: { Barge: { level: 0, sp: 0 }, Mining: { level: 1, sp: 1000 } },
    attributes: { int: 20, mem: 20 },
  });
  assert.equal(result.status, 'ok');
  assert.deepEqual(result.steps.map(({ skill, level, remainingSP }) => [skill, level, remainingSP]),
    [['Mining', 2, 415], ['Barge', 1, 250]]);
  assert.equal(result.milestones[0].elapsedMinutes, 415 / 30 + 250 / 30);
  assert.equal(result.milestones[1].elapsedMinutes, 415 / 30);
  assert.equal(training.queue({catalog:{Mining:skill},targets:{Mining:2},
    progress:{Mining:{level:1,sp:1415}},attributes:{int:20,mem:20}}).status,'unresolved-skill');
});

test('whole SP thresholds and partial progress drive Omega duration', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(level => training.threshold(1, level)),
    [0, 250, 1415, 8000, 45255, 256000]);
  assert.deepEqual(training.time({ rank: 1, level: 3, currentSP: 5000, primary: 20, secondary: 20 }),
    { targetSP: 8000, remainingSP: 3000, minutes: 100 });
});

// Independent literal SDE fixture, extracted directly from Pyfa staticdata
// build 3724492 (typedogma skillTimeConstant, primary/secondaryAttribute and
// requiredSkillN). Not a claim about starting skills granted to a new pilot.
const catalog = require('../src/js/domain/omega-catalog.js');
const literal = {
  'Astrogeology': [3410,3,'intelligence','memory',[['Science',4],['Mining',4]]],
  'Exhumers': [22551,5,'willpower','perception',[['Spaceship Command',4],['Industry',5],['Astrogeology',5]]],
  'Gas Cloud Harvesting': [25544,1,'memory','intelligence',[['Mining',4]]],
  'Industry': [3380,1,'memory','intelligence',[]],
  'Mining': [3386,1,'memory','intelligence',[]],
  'Mining Barge': [17940,4,'perception','willpower',[['Astrogeology',3],['Industry',5],['Mining Frigate',3]]],
  'Mining Frigate': [32918,2,'perception','willpower',[['Spaceship Command',1]]],
  'Science': [3402,1,'intelligence','memory',[]],
  'Spaceship Command': [3327,1,'perception','willpower',[]],
};
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const actualCatalog = Object.fromEntries(Object.keys(literal).map(k=>[k,catalog.skills[k]]));
const baseline = () => ({
  catalog:actualCatalog, attributes:{memory:23,intelligence:19,perception:25,willpower:17},
  progress:{
    'Astrogeology':{level:0,sp:0}, 'Exhumers':{level:0,sp:0}, 'Gas Cloud Harvesting':{level:0,sp:0},
    'Industry':{level:1,sp:250}, 'Mining':{level:3,sp:8000}, 'Mining Barge':{level:0,sp:0},
    'Mining Frigate':{level:0,sp:0}, 'Science':{level:4,sp:45255}, 'Spaceship Command':{level:1,sp:250}
  },
  targets:{'Mining Barge':1,'Gas Cloud Harvesting':1}
});

test('T01 literal SDE prerequisite/rank/attribute fixture and unequal-attribute starter training',()=>{
  assert.equal(catalog.build,3724492);
  for(const [name,[id,rank,primary,secondary,requirements]] of Object.entries(literal)){
    assert.deepEqual(actualCatalog[name],{id,rank,primary,secondary,requirements});
  }
  const input=baseline(), before=structuredClone(input);
  const q=training.queue(input);
  assert.equal(q.status,'ok');
  // Rates: M/I=32.5, I/M=30.5, P/W=33.5. SP targets:
  // Mining IV 45255; Astrogeology III 24000; Industry V 256000;
  // Mining Frigate III 16000; Barge I 1000; Gas harvesting I 250.
  assert.equal(q.steps.reduce((s,x)=>s+x.trainedSP,0),334255);
  near(q.elapsedMinutes,293255/32.5+24000/30.5+17000/33.5);
  near(q.elapsedMinutes,10317.578701699573);
  assert.equal(q.usedReferredSP,0);
  assert.equal(q.steps.filter(s=>s.skill==='Mining'&&s.level===4).length,1);
  assert.equal(q.steps.filter(s=>s.skill==='Science').length,0);
  assert.deepEqual(input,before);
  const partial=baseline();
  partial.progress.Mining.sp=10000;
  partial.progress.Industry.sp=900;
  partial.progress.Science.sp=47500; // already at required level: no extra credits
  partial.progress['Spaceship Command'].sp=400;
  const p=training.queue(partial);
  assert.equal(p.status,'ok');
  assert.equal(p.steps.reduce((s,x)=>s+x.trainedSP,0),331605);
  near(p.elapsedMinutes,10236.040240161112);
});

test('T02 literal Exhumers target and optional referral SP with correct attribute rates',()=>{
  const input=baseline();
  input.targets={'Mining Barge':5,'Gas Cloud Harvesting':1,'Exhumers':1};
  const q=training.queue(input);
  assert.equal(q.status,'ok');
  assert.equal(q.steps.reduce((s,x)=>s+x.trainedSP,0),2147510);
  near(q.elapsedMinutes,66634.14047466304);
  // The same target with a 1M referral pool: before Barge
  // the exact queue spends 37255+24000+255750+16000=333005 SP.
  // Barge absorbs the other 666995. Nothing after Barge receives referral SP.
  const r=training.queue({...input,referredSP:1000000});
  assert.equal(r.status,'ok');
  assert.equal(r.usedReferredSP,1000000);
  assert.equal(r.unusedReferredSP,0);
  assert.equal(r.steps.reduce((s,x)=>s+x.trainedSP,0),1147510);
  assert.equal(r.steps.filter(s=>s.skill==='Mining Barge').reduce((s,x)=>s+x.appliedSP,0),666995);
  near(r.elapsedMinutes,(357005+45005)/33.5+250/32.5+744000/30.5+1250/29.5);
  near(r.elapsedMinutes,36443.80631946174);
  assert.ok(r.steps.every(s=>s.minutes>=0));
  assert.equal(training.queue(input).usedReferredSP,0);
});

// Exercise the actual browser view's calendar/formatter source. A full browser
// route remains a separate QA gate; this test is deterministic and standalone.
test('T04 1/3/6/12-month production calendars and 24D 18H 5M display',()=>{
  const fs=require('node:fs'), vm=require('node:vm');
  const src=fs.readFileSync(require.resolve('../src/js/ui/omega-product-view.js'),'utf8');
  const start=src.indexOf('const periods=[],windows=[];');
  const end=src.indexOf('const makeTraining=',start);
  assert.ok(start>=0&&end>start);
  const run=vm.runInNewContext('(s)=>{'+src.slice(start,end)+'; return {periods,windows};}');
  for(const [horizon,days] of [[1,28],[3,88],[6,178],[12,358]]){
    const result=run({horizon,days:30,hours:3});
    assert.equal(result.periods.length,horizon);
    assert.equal(result.windows.length,days);
    assert.equal(result.periods[0].startMinute,0);
    assert.equal(result.periods[0].endMinute,40320);
    assert.equal(result.periods.at(-1).endMinute,days*1440);
    assert.equal(result.windows.reduce((s,w)=>s+w.endMinute-w.startMinute,0),days*180);
    assert.ok(result.periods.every((p,i)=>i===0||result.periods[i-1].endMinute===p.startMinute));
  }
  assert.equal(run({horizon:12,days:7,hours:3}).windows.length,84);
  assert.equal(run({horizon:2,days:7,hours:3}).periods.length,0);
  assert.equal(run({horizon:1,days:7,hours:25}).periods.length,0);
  const ds=src.indexOf('const duration=n=>{'), de=src.indexOf('const section',ds);
  assert.ok(ds>=0&&de>ds);
  const format=vm.runInNewContext(src.slice(ds,de)+';duration;');
  assert.equal(format(35645),'24D 18H 5M');
  assert.equal(format(1439),'0D 23H 59M');
  assert.equal(format(1440),'1D 0H 0M');
  assert.equal(format(59.5),'0D 1H 0M');
  assert.equal(format(0),'0D 0H 0M');
  assert.equal(format(null),'—');
});

test('S04 replicate vs new explicit partial-SP profile: EOS baseline and acquisition/Omega reconciliation',()=>{
  const planner=require('../src/js/domain/omega-planner.js');
  // Two GCH II from independently observed EOS All V solo unimplanted row.
  // Literal rate, reference-increment-rebuilt/reference.json; no dependency on
  // the product's fit formula for the expected result.
  const receivedPerHour=2*2.471576866040534*3600;
  const group={id:'m',role:'miner',count:1,fit:{variant:'gas-tech-ii',profile:'All 5'},
    windows:[{startMinute:0,endMinute:60}],unitInvestmentISK:200};
  const scenario={groups:[group],periods:[{startMinute:0,endMinute:28*1440}],initialInvestmentISK:1000,
    commercial:{materialId:'gas',unitM3:10,mode:'manual',snapshot:{id:'q',market:'manual',source:'synthetic',at:'2026-11-25T00:00:00Z',quotes:{gas:{manual:{unitISK:5}}}},
      salesTaxPct:0,brokerPct:0,relistPct:0,refineryISK:0,freightLegs:[],plexPerAccount:500,plexUnitISK:1}};
  const initial=structuredClone(scenario);
  const replica=planner.run({...scenario,projection:{additions:[{referenceId:'m',count:2,training:'replicate'}]}});
  assert.equal(replica.status,'ok');
  near(replica.periods[0].received,receivedPerHour*3);
  assert.equal(replica.initialInvestmentISK,1400);
  const newConfig={fit:{...group.fit,skill_overrides:{'Gas Cloud Harvesting':4}},
    training:{catalog:{'Gas Cloud Harvesting':actualCatalog['Gas Cloud Harvesting'],Mining:actualCatalog.Mining},
      targets:{'Gas Cloud Harvesting':5},progress:{'Gas Cloud Harvesting':{level:4,sp:255500},Mining:{level:5,sp:256000}},
      attributes:{memory:20,intelligence:10},referredSP:0},unitInvestmentISK:300};
  // This fixture deliberately models one already-qualified skill dependency
  // and 500 SP left to V, not a fictional brand-new character's granted skills.
  const fresh=planner.run({...scenario,projection:{additions:[{referenceId:'m',count:2,training:'new'}],newProfiles:{m:newConfig}}});
  assert.equal(fresh.status,'ok');
  assert.equal(fresh.initialInvestmentISK,1600);
  const virtual=fresh.groups.find(g=>g.virtual);
  assert.equal(virtual.training.elapsedMinutes,20);
  assert.equal(virtual.milestones[0].rate,null);
  near(fresh.periods[0].received,receivedPerHour*(1+2*40/60));
  assert.equal(fresh.timeline.balanceISK,Math.floor(fresh.periods[0].received/10)*5-1500-1600);
  assert.equal(fresh.accounts,3);
  assert.equal(virtual.id,'projection:m');
  assert.deepEqual(scenario,initial);
  assert.equal(planner.run({...scenario,projection:{additions:[{referenceId:'m',count:2,training:'new'}]}}).reason,'projection-profile');
});
