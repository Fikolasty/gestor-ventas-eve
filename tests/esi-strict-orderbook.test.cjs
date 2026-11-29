'use strict';
// Strict marketBook coherence (review of step 02, findings 1-2). Synthetic fixtures, no network.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/js/services/esi.js','utf8');
const JITA=60003760,FORGE=10000002;
function build(pages){
  const requested=[];
  const segment=source.slice(source.indexOf('function pctPrice('),source.indexOf('let ccp=null'));
  const esiFetch=async path=>{
    const page=Number(new URLSearchParams(path.split('?')[1]).get('page'));
    requested.push(page);
    const r=pages[page-1];
    if(!r)throw new Error('respondió 404');
    return {headers:{get:key=>r.headers[key]??null},json:async()=>r.rows};
  };
  const api=vm.runInNewContext(segment+'\n({marketBook,jitaBook})',{esiFetch,FORGE,JITA44:JITA});
  return {api,requested};
}
// D12: strict books require Last-Modified on every page and order_id on every row.
const LM='Thu, 26 Nov 2026 12:00:00 GMT';
const order=(order_id,price,volume_remain,is_buy_order=true)=>({order_id,location_id:JITA,price,volume_remain,is_buy_order,min_volume:1});
// Page 1: best buy order 1 (price 10, volume 20) and 999 orders at 9.
const fullPage=()=>[order(1,10,20),...Array.from({length:999},(_,i)=>order(i+2,9,1))];

test('strict book rejects an order repeated across pages from different snapshots (buyDepth=40 case)',async()=>{
  const {api}=build([
    {headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'},rows:fullPage()},
    {headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:05:00 GMT'},rows:[order(1,10,20)]}]);
  await assert.rejects(api.marketBook(42,FORGE,JITA,true),/Duplicate order|different snapshots/);
});
test('strict book rejects a repeated order_id even when snapshots match',async()=>{
  const lm={'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'};
  const {api}=build([{headers:lm,rows:fullPage()},{headers:lm,rows:[order(1,10,20)]}]);
  await assert.rejects(api.marketBook(42,FORGE,JITA,true),/Duplicate order in order book/);
});
test('strict book rejects pages from different snapshots without duplicates',async()=>{
  const {api}=build([
    {headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'},rows:fullPage()},
    {headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:05:00 GMT'},rows:[order(5000,8,3)]}]);
  await assert.rejects(api.marketBook(42,FORGE,JITA,true),/different snapshots/);
});
test('strict book rejects an invalid order_id',async()=>{
  const {api}=build([{headers:{'X-Pages':'1','Last-Modified':LM},rows:[{...order(1,10,20),order_id:-3}]}]);
  await assert.rejects(api.marketBook(42,FORGE,JITA,true),/Invalid order book row/);
});
test('coherent multi-page strict book keeps the real depth of the best order',async()=>{
  const lm={'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'};
  const {api,requested}=build([{headers:lm,rows:fullPage()},{headers:lm,rows:[order(5000,8,3)]}]);
  const book=await api.marketBook(42,FORGE,JITA,true);
  assert.deepEqual(requested.sort(),[1,2]);
  assert.equal(book.eligibleTopBuy,10);assert.equal(book.buyDepth,20);
});
test('strict book trusts explicit X-Pages=1 with 1000 valid rows and never asks for page 2',async()=>{
  const {api,requested}=build([{headers:{'X-Pages':'1','Last-Modified':LM},rows:fullPage()}]);
  const book=await api.marketBook(42,FORGE,JITA,true);
  assert.deepEqual(requested,[1]);
  assert.equal(book.eligibleTopBuy,10);assert.equal(book.buyDepth,20);
});
test('legacy jitaBook keeps main behaviour: 1000-row heuristic and no duplicate/snapshot checks',async()=>{
  const one=build([{headers:{'X-Pages':'1'},rows:fullPage()},{headers:{},rows:[]}]);
  await one.api.jitaBook(42);
  assert.deepEqual(one.requested.sort(),[1,2]);
  const dup=build([
    {headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:00:00 GMT'},rows:fullPage()},
    {headers:{'X-Pages':'2','Last-Modified':'Thu, 26 Nov 2026 12:05:00 GMT'},rows:[order(1,10,20)]}]);
  const book=await dup.api.jitaBook(42);
  assert.equal(book.buy,10);assert.equal(book.topBuy,10);
});
