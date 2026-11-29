const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const current=require('../src/js/domain/omega-material-catalog.js');
const dogma=require('../src/js/domain/omega-catalog.js');
const mining=vm.runInNewContext(fs.readFileSync('src/mining_data.js','utf8')+'\nMINE;');
test('official recipe release covers every historical selectable gas, ice and lunar material',()=>{
 assert.equal(current.build,3744011);assert.equal(current.release,'20261125T110706Z');
 assert.equal(mining.mats.length,88);assert.equal(Object.keys(current.materials).length,72);
 for(const m of mining.mats){
  assert.equal(current.cargoVolumes[m.id],m.vol);
  assert.equal(current.cargoVolumes[m.id],dogma.cargoVolumes[m.id]);
  assert.equal(current.cargoVolumes[m.cid],dogma.cargoVolumes[m.cid]);
  if(m.cat==='gas'){assert.equal(current.materials[m.id],undefined);continue;}
  const recipe=current.materials[m.id];assert.equal(recipe.rawId,m.id);assert.equal(recipe.compressedId,m.cid);
  assert.equal(recipe.cat,m.cat);assert.ok(Number.isSafeInteger(recipe.batch)&&recipe.batch>0);
  for(const [name,count] of Object.entries(recipe.out)){
   assert.ok(Number.isSafeInteger(count)&&count>0);
   assert.ok(current.cargoVolumes[current.productIds[name]]>0);
  }
 }
});
test('rich grade lunar output is actual SDE quantity, not guessed multiplier, and compressed transport is 100x smaller',()=>{
 const base=current.materials[45494],twinkling=current.materials[46289];
 assert.equal(base.out.Cobalt,40);assert.equal(twinkling.out.Cobalt,80);
 assert.equal(base.batch,100);assert.equal(twinkling.batch,100);
 assert.equal(current.cargoVolumes[base.rawId]/current.cargoVolumes[base.compressedId],100);
});
