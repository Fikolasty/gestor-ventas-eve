const test=require('node:test');
const assert=require('node:assert/strict');
const catalog=require('../src/js/domain/omega-catalog.js');
test('SDE catalog preserves nine validated-capacity variants and training dependencies',()=>{
  assert.equal(catalog.build,3724492);
  assert.equal(Object.keys(catalog.fittings).length,57);
  assert.equal(Object.values(catalog.variants).filter(v=>!v.legacyPerformance).length,6);
  assert.equal(Object.entries(catalog.variants).filter(([k,v])=>v.legacyPerformance&&!k.startsWith('moon-')).length,30);
  assert.equal(Object.entries(catalog.variants).filter(([k,v])=>v.legacyPerformance&&k.startsWith('moon-')).length,18);
  assert.equal(Object.keys(catalog.support).length,3);
  for(const [target,starter] of Object.entries(catalog.legacyProgression)){
    assert.ok(catalog.variants[target]&&catalog.variants[starter].legacyPerformance);
    assert.ok(target.split('-')[0]===starter.split('-')[0]);
  }
  for(const fit of Object.values(catalog.fittings)){
    assert.ok(fit.eft.startsWith('['));
    assert.ok(fit.items.some(([id,q])=>id===fit.hullId&&q===1));
    assert.ok(fit.items.every(([id,q])=>Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(q)&&q>0));
  }
  const ice=catalog.fittings['ice-tech-ii-r2'];
  assert.equal(ice.mandatoryImplants[0].name,"Zainou 'Gypsy' CPU Management EE-601");
  assert.ok(ice.items.some(([id,q])=>id===ice.mandatoryImplants[0].id&&q===1));
  assert.ok(catalog.variants['ice-tech-ii-r2'].requirements.Cybernetics>=1);
  for(const meta of Object.values(catalog.skills)){
    assert.ok(meta.rank>=1&&meta.requirements.every(([name,level])=>catalog.skills[name]&&level>=1));
  }
  assert.equal(catalog.cargoVolumes['16264'],1000);
  assert.equal(catalog.cargoVolumes['28433'],100);
  assert.equal(catalog.cargoVolumes['25268'],10);
  assert.equal(catalog.cargoVolumes['62396'],1);
});
test('historical Moon tiers preserve exact hulls and zero conventional Ore presets',()=>{
  for(const hull of ['covetor','retriever','procurer','hulk','mackinaw','skiff']){
    for(const tier of ['t1','t2','faction']){
      const k=`moon-legacy-${hull}-${tier}`;
      const v=catalog.variants[k];
      assert.ok(v.legacyPerformance&&v.droneName&&v.droneCount===5);
      assert.match(catalog.fittings[k].eft,tier==='faction'?/ORE Strip Miner/:/Strip Miner I/);
      if(tier==='t2')assert.doesNotMatch(catalog.fittings[k].eft,/Modulated Strip Miner/);
    }
  }
  assert.ok(Object.keys(catalog.variants).every(k=>!k.startsWith('ore-')));
  assert.equal(catalog.legacyProgression['moon-legacy-hulk-faction'],'moon-legacy-covetor-t1');
  const pair=catalog.implants['Moon implant pair (MX-1005 + Michi)'];
  assert.equal(pair.amount,1.05*1.05);
  assert.deepEqual(pair.ids,[22535,20700]);
  const fs=require('node:fs');
  const recipeText=fs.readFileSync(require('node:path').join(__dirname,'../src/refine.js'),'utf8').split('const REFINE=')[1].split(';')[0];
  const recipes=JSON.parse(recipeText);
  for(const recipe of Object.values(recipes).filter(r=>['moon','ice'].includes(r.cat))){
    for(const name of Object.keys(recipe.out)){
      const id=catalog.productIds[name];
      assert.ok(Number.isSafeInteger(id)&&id>0&&catalog.cargoVolumes[id]>0);
    }
  }
});
test('all historical non-Hulk gas and ice tiers are exact performance-only loadouts',()=>{
  for(const material of ['gas','ice'])for(const hull of ['covetor','retriever','procurer','mackinaw','skiff'])for(const tier of ['t1','t2','faction']){
    const key=`${material}-legacy-${hull}-${tier}`;
    assert.ok(catalog.variants[key]?.legacyPerformance);
    assert.equal(catalog.variants[key].harvesterCount,2);
    const module=material==='gas'?'Gas Cloud Harvester':'Ice Harvester';
    const expected=tier==='faction'?'ORE '+module:module+(tier==='t2'?' II':' I');
    assert.ok(catalog.fittings[key].eft.split('\n').includes(expected));
  }
});
