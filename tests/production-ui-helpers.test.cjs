const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const helpers=vm.runInNewContext(read('src/js/ui/format.js')+'\n({cleanDecimal,typeIconHtml,typeIconUrl})');
const production=read('src/js/ui/production.js');

test('cleanDecimal removes binary noise but keeps real precision',()=>{
  assert.equal(helpers.cleanDecimal(16.869999999999997),'16.87');
  assert.equal(helpers.cleanDecimal(0.012345*100),'1.2345');
  assert.equal(helpers.cleanDecimal(12.3456),'12.3456');
  assert.equal(helpers.cleanDecimal(5),'5');
  assert.equal(helpers.cleanDecimal(0),'0');
  assert.equal(helpers.cleanDecimal(null),'');
  assert.equal(helpers.cleanDecimal(Infinity),'');
  assert.equal(helpers.cleanDecimal(NaN),'');
});
test('typeIconHtml reuses the img.ti mechanism and rejects invalid ids',()=>{
  const html=helpers.typeIconHtml(44);
  for(const part of ['class="ti"','data-tid="44"','src="https://images.evetech.net/types/44/icon?size=64"','alt=""','width="24"','height="24"','referrerpolicy="no-referrer"'])assert.ok(html.includes(part),part);
  assert.ok(!html.includes('loading='));
  assert.equal(helpers.typeIconHtml(0),'');
  assert.equal(helpers.typeIconHtml(-3),'');
  assert.equal(helpers.typeIconHtml(1.5),'');
  assert.equal(helpers.typeIconHtml('abc'),'');
  assert.equal(helpers.typeIconUrl(44),'https://images.evetech.net/types/44/icon?size=64');
});
test('production.js applies cleanDecimal only to the industrial index field',()=>{
  const uses=production.match(/cleanDecimal/g)||[];
  assert.equal(uses.length,1);
  assert.match(production,/input\('index',t\('index'\),'any',cleanDecimal\)/);
});
test('profile buttons follow their fields and the inline margin is gone',()=>{
  const system=production.indexOf("input('systemId'"),index=production.indexOf("input('index'"),button=production.indexOf('data-production-system');
  assert.ok(system>0&&system<index&&index<button);
  const skills=production.indexOf("input('advanced'"),skillButton=production.indexOf('data-production-skills');
  assert.ok(skills>0&&skills<skillButton);
  assert.ok(!production.includes('class="fp-fields" style="margin-top:16px"'));
  assert.match(production,/id="fp-industry-profile" class="[^"]*mm-form-scope/);
  assert.equal((production.match(/mm-form-action/g)||[]).length,2);
});
test('material icon sits before and outside the name button',()=>{
  const wrap=production.indexOf('<span class="mm-type-label">'),icon=production.indexOf('typeIconHtml(r.id)'),button=production.indexOf('<button type="button" class="fp-material-toggle"');
  assert.ok(wrap>0&&wrap<icon&&icon<button);
  const toggleEnd=production.indexOf('</button>',button);
  assert.ok(toggleEnd>button&&!production.slice(button,toggleEnd).includes('typeIconHtml'));
});
test('shared form tokens and components exist once',()=>{
  const foundation=read('src/styles/00-foundation.css'),components=read('src/styles/10-components.css');
  for(const token of ['--control-h:40px','--control-fs:14px','--control-gap:7px'])assert.ok(foundation.includes(token),token);
  for(const selector of ['.mm-form-scope','.mm-form-grid','.mm-form-action','.mm-form-span2','.mm-form-solo','.mm-type-label','@container mm-form'])assert.ok(components.includes(selector),selector);
});
