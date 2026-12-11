const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const helpers=vm.runInNewContext(read('src/js/ui/format.js')+'\n({cleanDecimal,typeIconHtml,typeIconUrl,formatIskInput,parseIskInput,formatDuration})');
const rigs=vm.runInNewContext(read('src/js/domain/production-data.js')+'\nPRODUCTION_RIGS');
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
test('production.js applies cleanDecimal to the index and the four percent fields only',()=>{
  const uses=production.match(/'any',cleanDecimal\)/g)||[];
  assert.equal(uses.length,5);
  for(const key of ['index','facilityTax','sccTax','alphaTax','regionTax'])assert.match(production,new RegExp(`input\\('${key}',t\\('${key}'\\),'any',cleanDecimal\\)`),key);
});
test('profile buttons follow their fields and the inline margin is gone',()=>{
  const system=production.indexOf("systemStationParts('site')"),index=production.indexOf("input('index'"),button=production.indexOf('mm-form-action" data-production-system');
  assert.ok(system>0&&system<index&&index<button);
  // IND-04: «Sincronizar Habilidades» is gone; Industry and Advanced Industry stay as the manual entries of the profile.
  assert.ok(production.indexOf("input('advanced'")>index);
  assert.ok(!production.includes('data-production-skills'));
  assert.ok(!production.includes('class="fp-fields" style="margin-top:16px"'));
  assert.match(production,/id="fp-industry-profile" class="[^"]*mm-form-scope/);
  assert.equal((production.match(/mm-form-action/g)||[]).length,1);
});
test('the profile has neither a System ID field nor a manual security select',()=>{
  assert.ok(!production.includes("input('systemId'"));
  assert.ok(!production.includes("pick('security'"));
  assert.ok(!/data-state="systemId"|data-state="security"/.test(production));
  const fetch=production.slice(production.indexOf('async function fetchInventory'),production.indexOf('const inventoryRoot'));
  assert.ok(!/state\.systemId\s*=/.test(fetch),'fetchInventory must not write state.systemId');
  const writers=production.match(/state\.systemId\s*=[^=]/g)||[];
  assert.equal(writers.length,1,'syncProductionSystem/setProductionSystem is the single writer');
});
test('PRODUCTION_RIGS lists the eight official Standup rig names',()=>{
  const expected=[
    [43875,'Standup M-Set Structure Manufacturing Material Efficiency I','raitaru','material',1],
    [43874,'Standup M-Set Structure Manufacturing Material Efficiency II','raitaru','material',2],
    [43876,'Standup M-Set Structure Manufacturing Time Efficiency I','raitaru','time',1],
    [43877,'Standup M-Set Structure Manufacturing Time Efficiency II','raitaru','time',2],
    [43720,'Standup L-Set Structure Manufacturing Efficiency I','azbel','combined',1],
    [43721,'Standup L-Set Structure Manufacturing Efficiency II','azbel','combined',2],
    [43704,'Standup XL-Set Structure and Component Manufacturing Efficiency I','sotiyo','combined',1],
    [43705,'Standup XL-Set Structure and Component Manufacturing Efficiency II','sotiyo','combined',2],
  ];
  assert.equal(rigs.length,8);
  assert.equal(JSON.stringify(rigs.map(r=>[r.id,r.name,r.facility,r.slot,r.level])),JSON.stringify(expected));
});
test('ISK inputs format with thousands separators and parse strictly',()=>{
  assert.equal(helpers.formatIskInput(70000000),'70,000,000');
  assert.equal(helpers.formatIskInput(70000.5),'70,000.5');
  assert.equal(helpers.formatIskInput(0),'0');
  assert.equal(helpers.formatIskInput(null),'');
  assert.equal(helpers.parseIskInput('70,000.5'),70000.5);
  assert.equal(helpers.parseIskInput('70000000'),70000000);
  assert.equal(helpers.parseIskInput('70000000.50'),70000000.5);
  assert.equal(helpers.parseIskInput('70,000,000'),70000000);
  assert.equal(helpers.parseIskInput('0'),0);
  assert.equal(helpers.parseIskInput(''),null);
  for(const bad of ['70,50','70.000.000','70,000.505','7,0000','-5','1e6','abc','70 000'])assert.equal(helpers.parseIskInput(bad),null,bad);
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
test('durations read like the game client: days, hours and minutes, truncated to the minute',()=>{
  const f=helpers.formatDuration;
  assert.equal(f(164628),'1d 21h 43m');
  assert.equal(f(138240),'1d 14h 24m');
  assert.equal(f(138239.99999999997),'1d 14h 24m','binary noise must not drop a minute');
  assert.equal(f(86400),'1d 0h 0m');
  assert.equal(f(3600),'1h 0m');
  assert.equal(f(2580),'43m');
  assert.equal(f(59),'0m');
  assert.equal(f(0),'0m');
  assert.equal(f(-5),'0m');
  assert.equal(f(90061,{seconds:true}),'1d 1h 1m 1s');
  assert.equal(f(42.9,{seconds:true}),'0m 42s');
  for(const bad of [NaN,null,undefined,Infinity,'60'])assert.equal(f(bad),'—',String(bad));
});
test('Production shows both planned durations in that format',()=>{
  assert.match(production,/formatDuration\(m\.perJobSeconds\)/);
  assert.match(production,/formatDuration\(m\.seconds\)/);
  assert.doesNotMatch(production,/num\(m\.perJobSeconds\/3600,2\)|\} h \$\{mins\} min/);
});
