// Prevent recurring UX-copy regressions: concise labels, semantic grouping and
// Raulito's canonical Item/Items spelling in user-facing ES/EN UI text.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const src=path.join(root,'src');
const messages=JSON.parse(fs.readFileSync(path.join(src,'i18n/ui.json'),'utf8'));
const ledger=fs.readFileSync(path.join(src,'js/ui/ledger.js'),'utf8');
const css=fs.readFileSync(path.join(src,'styles/80-product-ux.css'),'utf8');

const listFiles=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const file=path.join(dir,entry.name);
  return entry.isDirectory()?listFiles(file):/\.(?:js|json|html)$/.test(entry.name)?[file]:[];
});

const acronyms=new Set(['ISK','ESI','SCC','NPC','ID']);
const shouting=text=>(text.match(/\b[A-ZÁÉÍÓÚÑ]{3,}\b/g)||[]).filter(word=>!acronyms.has(word));
const accentedItem=/[Íí]tems?\b/iu;

test('all display sources honor Item/Items without the Spanish accent',()=>{
  // These are not user-facing strings: two code comments and an intentional
  // compatibility pattern for old Spanish text in the translation bridge.
  const nonDisplay=new Set([
    'mining.js','js/services/esi.js','js/i18n/translator.js'
  ]);
  const violations=[];
  for(const file of listFiles(src)){
    const name=path.relative(src,file).split(path.sep).join('/');
    if(nonDisplay.has(name))continue;
    const lines=fs.readFileSync(file,'utf8').split('\n');
    lines.forEach((line,index)=>{
      if(accentedItem.test(line))violations.push(`${name}:${index+1}`);
    });
  }
  assert.deepEqual(violations,[],`Accented Item/Items in display sources: ${violations.join(', ')}`);
});

test('copy checks reject shouting and the accented Item spelling',()=>{
 assert.deepEqual(shouting('Pulsa CANCELAR'),['CANCELAR']);
 assert.deepEqual(shouting('Consulta ISK en ESI'),[]);
 for(const text of ['Ítem','Un ítem más','ÍTEMS'])assert.match(text,accentedItem,text);
 assert.doesNotMatch('Item e Items',accentedItem);
});

test('Item settings have three semantic groups with short bilingual labels',()=>{
  for(const key of [
    'ledger.itemData','ledger.marketReferences','ledger.pricingStrategy',
    'ledger.quantity','ledger.volumeUnit','ledger.volumeTotal',
    'ledger.jitaBuy','ledger.jitaSell','ledger.observedNullPrice',
    'ledger.manualNullPrice','ledger.adjustPct','ledger.manualResetShort',
    'ledger.buyOrderShort'
  ]){
    assert.ok(messages[key]?.es&&messages[key]?.en,`Missing bilingual label ${key}`);
    for(const locale of ['es','en']){
      assert.ok(messages[key][locale].length<=28,
        `${key}.${locale} wraps excessively: ${messages[key][locale]}`);
    }
  }
  assert.match(ledger,/itemGroup\.append\(itemTitle,fQty,fM3,fVol\)/);
  assert.match(ledger,/refsGroup\.append\(refsTitle,fBuy,fRef,fSeen,fBuyOrder\)/);
  assert.match(ledger,/strategyGroup\.append\(strategyTitle,manualEditor,fSk\)/);
  assert.match(ledger,/facts\.append\(itemGroup,refsGroup,strategyGroup\)/);
  assert.match(css,/\.fact-strategy\{\s*grid-column:1\/-1;border-top:1px solid var\(--line2\)/);
  assert.match(css,/text-transform:uppercase/);
});

test('financial wording does not present sale proceeds as Trading profit',()=>{
  assert.match(messages['ledger.saleNetHint'].es,/netos estimados de venta/);
  assert.match(messages['ledger.tradeNetHint'].en,/before subtracting purchase investment/);
  assert.match(messages['ledger.observedNullHelp'].es,/No reemplaza tu precio manual/);
});

test('route price guide is bilingual, accurate, and separate from calculation inputs',()=>{
  for(const key of ['ledger.priceContextTitle','ledger.priceContextBody','ledger.listingPrice',
                    'ledger.priceColumn','ledger.netColumn',
                    'ledger.jitaBuyReference','ledger.priceRoute.null','ledger.priceRoute.bb','ledger.priceRoute.fN']){
    assert.ok(messages[key]?.es&&messages[key]?.en,`Missing bilingual route copy ${key}`);
  }
  assert.match(messages['ledger.priceContextBody'].es,/no es beneficio/);
  assert.match(messages['ledger.priceContextBody'].en,/purchase costs are not deducted/);
  assert.match(messages['ledger.listingPrice'].es,/Precio de ruta/);
  assert.equal(messages['ledger.priceColumn'].es,'Precio · ISK/u');
  assert.equal(messages['ledger.netColumn'].es,'Neto · ISK/u');
  assert.match(ledger,/prices\.append\(pricesSummary,pt,priceContext\)/);
  assert.match(ledger,/buyReference\.append\(buyReferenceLabel,bBuyPrice\)/);
  assert.match(ledger,/buyCaption\.dataset\.i18n='ledger\.buyOrderShort'/);
  assert.match(ledger,/const where=lotRouteDisplay\(routeKey\),shown=lotPriceRouteDisplay\(routeKey\)/);
  assert.match(css,/body:not\(\.is-flip\) #ledger #lots \.lot-panel-grid>\.prices \.pr-buy-reference\{/);
  assert.match(css,/body\.is-flip #ledger #lots \.lot-panel-grid>\.lot-adjustments>\.facts>\.fact-market-references>\.fact-buy-reference\{/);
  assert.match(css,/body:not\(\.is-flip\) #ledger #lots \.lot-panel-grid>\.lot-adjustments>\.facts>\.fact-market-references>\.fact-buy-order\{/);
});


test('General separates affiliation status from estimated-price context in ES/EN',()=>{
  for(const lang of ['es','en']){
    const status=['detected','none','manual'].map(k=>messages['settings.general.'+k][lang]);
    assert.ok(status.every(s=>!s.includes('ESI')&&!s.includes('Jita')));
    const prices=messages['settings.general.priceHelp'][lang];
    assert.ok(prices.includes('{market}')&&prices.includes('Jita')&&prices.includes('ESI'));
    assert.ok(/estim/.test(prices));
  }
  assert.equal(messages['market.pickerLabel'].en,'Select Market');
  const shell=fs.readFileSync(path.join(src,'shell.html'),'utf8');
  assert.ok(shell.includes('<strong class="no-tr">ES</strong>'));
  assert.ok(shell.includes('<strong class="no-tr">EN</strong>'));
});

test('distribution copy has short bilingual headings and distinguishes sale value from proceeds',()=>{
 const catalog=JSON.parse(fs.readFileSync('src/i18n/ui.json','utf8'));
 for(const key of ['distribution.sale','distribution.destinations','distribution.help','distribution.net']){
  for(const lang of ['es','en']){
   assert.ok(catalog[key]?.[lang]?.trim(),key+' '+lang);
   assert.ok(catalog[key][lang].length<=30,key+' '+lang);
  }
 }
 assert.doesNotMatch(catalog['distribution.sale'].es,/beneficio|bruta/i);
 assert.doesNotMatch(catalog['distribution.sale'].en,/profit|gross/i);
 for(const key of ['distribution.order','distribution.instant','distribution.compressedOrder','distribution.compressedInstant','distribution.reprocessed']){
  for(const lang of ['es','en'])assert.ok(catalog[key][lang].includes('{market}'),key+' '+lang);
 }
});

test('sales quote and batch context labels stay short, bilingual and unambiguous',()=>{
 for(const key of ['ledger.tablePrice','ledger.jitaReference','ledger.quoteSell','ledger.quoteBuy','ledger.batchContext','ledger.batchSingle']){
  for(const lang of ['es','en'])assert.ok(messages[key]?.[lang]?.trim(),key+' '+lang);
 }
 for(const lang of ['es','en']){
  assert.ok(messages['ledger.tablePrice'][lang].length<=10);
  assert.ok(messages['ledger.quoteSell'][lang].includes('Sell'));
  assert.ok(messages['ledger.quoteBuy'][lang].includes('Buy'));
  assert.ok(messages['ledger.batchContext'][lang].includes('{count}'));
 }
});

test('production comparison distinguishes unit price, cash cost and inventory in ES/EN',()=>{
 for(const key of Object.keys(messages).filter(key=>key.startsWith('production.compare'))){
  for(const lang of ['es','en'])assert.ok(messages[key][lang]?.trim(),key+' '+lang);
 }
 for(const lang of ['es','en']){
  const read=key=>messages['production.'+key][lang];
  assert.notEqual(read('compareCost'),read('compareUnit'));
  assert.notEqual(read('compareCashTotal'),read('compareWithStock'));
  assert.match(read('compareHelpText'),/Jita Buy.*Jita Sell/);
 }
});

test('FB-PERFIL-01 profile copy is bilingual, short and has no System ID wording',()=>{
 const keys=['produceHere','securityBonus','securityValue','securityPending','rigBonus','rigBonusCombined','systemPending','systemUnresolved','iskFormat','siteNoAssets','specialHelp'];
 for(const key of keys){
  for(const lang of ['es','en']){
   const text=messages['production.'+key]?.[lang];
   assert.ok(text?.trim(),`production.${key} ${lang}`);
   assert.ok(text.length<=(key==='specialHelp'?200:90),`production.${key} ${lang} is too long: ${text.length}`);
   assert.deepEqual(shouting(text),[],`production.${key} ${lang} has capitals outside headings`);
  }
 }
 for(const [key,value] of Object.entries(messages)){
  if(!key.startsWith('production.'))continue;
  for(const lang of ['es','en'])assert.ok(!/(Sistema|System)\s·\sID/.test(value[lang]),`${key} ${lang} still shows System ID`);
 }
 assert.equal(messages['production.systemId'],undefined);
 assert.equal(messages['production.security'],undefined);
 for(const [key,params] of [['securityValue',['system','security','mult']],['rigBonus',['label','pct']],['rigBonusCombined',['label','material','time']],['systemPending',['system']],['systemUnresolved',['name']]]){
  for(const lang of ['es','en'])for(const param of params)assert.ok(messages['production.'+key][lang].includes('{'+param+'}'),`${key} ${lang} {${param}}`);
 }
 assert.match(messages['production.specialHelp'].es,/estaci[oó]n/i);
 assert.match(messages['production.specialHelp'].en,/station/i);
});

test('FB-JOBS-01 job panel copy is bilingual, short, in normal case and keeps its placeholders',()=>{
 const keys=['jobsTitle','jobsStart','jobsClose','jobsCloseConfirm','jobsEmpty','jobLabel','jobRuns','jobPlanned','jobQueued','jobActive','jobReady','jobDone','jobCancelled','jobFinish','jobCancel','jobsPages','jobsPrev','jobsNext','jobsPageOf','jobsNote','jobsChanged','jobsUnreadable','jobsReplaceConfirm','jobsSaveFail','jobsClearFail'];
 const long=new Set(['jobsNote','jobsUnreadable']);
 for(const key of keys){
  for(const lang of ['es','en']){
   const text=messages['production.'+key]?.[lang];
   assert.ok(text?.trim(),`production.${key} ${lang}`);
   assert.ok(text.length<=(long.has(key)?200:90),`production.${key} ${lang} is too long: ${text.length}`);
   assert.deepEqual(shouting(text),[],`production.${key} ${lang} has capitals outside headings`);
   assert.doesNotMatch(text,accentedItem,`production.${key} ${lang}`);
  }
 }
 for(const [key,params] of [['jobLabel',['n']],['jobRuns',['runs']],['jobsPageOf',['page','pages']]]){
  for(const lang of ['es','en'])for(const param of params)assert.ok(messages['production.'+key][lang].includes('{'+param+'}'),`${key} ${lang} {${param}}`);
 }
 // The panel must not be mistaken for the player's real industry jobs.
 assert.match(messages['production.jobsNote'].es,/este navegador.*no lee tus trabajos del juego/);
 assert.match(messages['production.jobsNote'].en,/this browser.*does not read your in-game jobs/);
});

test('privacy footer and Guide name Production jobs in ES and EN',()=>{
 const shell=fs.readFileSync(path.join(src,'shell.html'),'utf8');
 const en=JSON.parse(fs.readFileSync(path.join(src,'i18n/en.json'),'utf8'));
 // The EN bridge matches the exact visible text, so both keys come from the HTML.
 const footer=shell.match(/<p class="foot-sec">(?:<span[^>]*><\/span>)?([^<]*)<\/p>/)?.[1];
 const guide=[...shell.matchAll(/<p>([^<]*)<\/p>/g)].map(match=>match[1])
  .find(text=>text.includes('inventario pegado no se conserva'));
 for(const [name,es] of [['footer',footer],['guide',guide]]){
  assert.ok(es,name+' privacy paragraph');
  assert.match(es,/trabajos de Producción/,name);
  assert.doesNotMatch(es,/^Solo|Solo tus Ajustes/,name);
  assert.ok(en[es],name+' EN entry');
  assert.match(en[es],/Production jobs/,name);
  assert.doesNotMatch(en[es],/Only your Settings/,name);
 }
 assert.equal(en['Tu inventario no se guarda: al cerrar o recargar se borra. Solo tus Ajustes quedan en este navegador.'],undefined);
 assert.equal(en['Los Ajustes y el tema se guardan en este navegador. El inventario pegado no se conserva al recargar.'],undefined);
});

test('mineria-sistema-hielo copy is bilingual, Title Case, short and keeps Confirm In Game literal',()=>{
 const keys=['miningSystem','systemNotFound','iceTimeTitle','iceType','confirmInGame','iceShip','iceBest','iceMiners',
  'iceVolume','iceUnitGroup','iceEstimatedTime','iceRate','iceProducts','secHigh','secLow','secNull'];
 const minor=new Set(['·']);
 for(const key of keys){
  for(const lang of ['es','en']){
   const text=messages['lunar.'+key]?.[lang];
   assert.ok(text?.trim(),`lunar.${key} ${lang}`);
   assert.ok(!/[.!?]$/.test(text)&&!text.includes('\n'),`lunar.${key} ${lang} must not be a paragraph`);
   assert.deepEqual(shouting(text),[],`lunar.${key} ${lang} shouts`);
   assert.doesNotMatch(text,accentedItem,`lunar.${key} ${lang}`);
   const words=text.replace('{ship}','').split(/\s+/).filter(word=>word&&!minor.has(word));
   if(key!=='confirmInGame')assert.ok(words.length<=3,`lunar.${key} ${lang} has more than 3 words: ${text}`);
   for(const word of words)assert.match(word,/^[A-ZÁÉÍÓÚÑ]/u,`lunar.${key} ${lang} is not Title Case: ${text}`);
  }
 }
 assert.equal(messages['lunar.confirmInGame'].es,'Confirmar En El Juego');
 assert.equal(messages['lunar.confirmInGame'].en,'Confirm In Game');
 assert.equal(messages['lunar.iceEstimatedTime'].es,'Tiempo Estimado');
 assert.equal(messages['lunar.iceEstimatedTime'].en,'Estimated Time');
 for(const lang of ['es','en'])assert.ok(messages['lunar.iceBest'][lang].includes('{ship}'),`iceBest ${lang} {ship}`);
});

test('IND copy: the production.ind* keys are bilingual, short, Title Case and never say ESI; the old labels are untouched',()=>{
 const keys=Object.keys(messages).filter(key=>/^production\.ind[A-Z]/.test(key));
 assert.ok(keys.length>=25,'the Industria keys exist');
 for(const key of keys){
  for(const lang of ['es','en']){
   const text=messages[key]?.[lang];
   assert.ok(typeof text==='string'&&text.trim(),key+' '+lang);
   assert.ok(text.length<=40,key+' '+lang+' is short');
   assert.deepEqual(shouting(text),[],key+' '+lang+' does not shout');
   assert.doesNotMatch(text,/esi/i,key+' '+lang+' never says ESI');
   assert.doesNotMatch(text,accentedItem,key+' '+lang);
   // Title Case: every word of 4+ letters starts in capitals (words inside {braces} are values).
   for(const word of text.replace(/\{[^}]*\}/g,'').split(/[\s /]+/).filter(w=>/^[A-Za-zÁÉÍÓÚÑáéíóúñ]{4,}$/.test(w)))
    assert.match(word,/^[A-ZÁÉÍÓÚÑ]/,key+' '+lang+' «'+word+'»');
  }
 }
 // «Slots Libres X / Y»: the numbers and the slash cannot be split.
 for(const key of ['production.indSlotsFree','production.indResearch'])for(const lang of ['es','en']){
  assert.ok(messages[key][lang].includes('{free} / {max}'),key+' '+lang);
 }
 assert.equal(messages['production.indSlotsFree'].es,'Slots Libres {free} / {max}');
 for(const id of [1,3,4,5,8,9,11])assert.ok(messages['production.indActivity.'+id]?.es&&messages['production.indActivity.'+id]?.en,'activity '+id);
 // The labels that already existed keep their meaning: the Industry level of the profile and the finished/ready job words.
 assert.match(messages['production.industry'].es,/^Industry/);assert.match(messages['production.industry'].en,/^Industry/);
 assert.equal(messages['production.jobDone'].es,'Terminado');assert.equal(messages['production.jobDone'].en,'Finished');
 assert.equal(messages['production.jobReady'].es,'Lista');assert.equal(messages['production.jobReady'].en,'Ready');
 assert.equal(messages['production.indTab'].es,'Industria');assert.notEqual(messages['production.indTab'].es,messages['production.industry'].es);
});
test('the five Production tabs keep the first four in place and the Industria tab has its own route and label key',()=>{
 const production=fs.readFileSync(path.join(src,'js/ui/production.js'),'utf8'),settings=fs.readFileSync(path.join(src,'js/ui/settings.js'),'utf8');
 assert.match(production,/PRODUCTION_TABS=\['plan','materials','steps','result','industry'\]/);
 assert.match(production,/tabLabel=k=>k==='industry'\?'indTab':k/);
 assert.match(settings,/productionRoutes=\{plan:'plan',materials:'materiales',result:'resultado',steps:'pasos',industry:'industria'\}/);
});
