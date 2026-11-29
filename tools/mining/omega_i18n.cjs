// Synchronize only the new Omega product keys with the existing ES/EN catalog.
const fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync('src/js/ui/omega-product-view.js','utf8');
const path='src/i18n/ui.json',original=JSON.parse(fs.readFileSync(path,'utf8'));
const catalog={...original};
for(const key of Object.keys(catalog))if(key.startsWith('omega.product.'))delete catalog[key];
const pairs=[];
for(const pattern of [/\bt\(\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/g,
  /\bgroup\([^,]+,\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/g,
  /\bfield\([^,]+,\s*'[^']*'\s*,\s*'([^']*)'\s*,\s*'([^']*)'/g]){
  for(const match of source.matchAll(pattern))pairs.push([match[1],match[2]]);
}
for(const [es,en] of pairs){
  const key='omega.product.'+en.toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');
  if(catalog[key]&&(catalog[key].es!==es||catalog[key].en!==en))throw Error('Translation key collision: '+key);
  catalog[key]={es,en};
}
if(process.argv.includes('--write'))fs.writeFileSync(path,JSON.stringify(catalog,null,2)+'\n');
else assert.deepEqual(catalog,original,'Omega translations are out of sync; use --write and review the diff');
console.log('Omega ES/EN pairs:',pairs.length);
