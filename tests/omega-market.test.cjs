const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/js/services/esi.js','utf8');
function api(esiFetch,now=Date.now()){
  const segment=source.slice(source.indexOf('function pctPrice('),source.indexOf('let ccp=null'));
  return vm.runInNewContext(segment+'\n({marketBook,jitaBook,history30})',{esiFetch,FORGE:10000002,JITA44:60003760,
    Date:class extends Date{static now(){return now;}}});
}
test('market reference filters explicit station and reports depth without substituting Jita',async()=>{
  const requested=[];
  const mock=api(async path=>{requested.push(path);return {headers:{get:()=> '1'},json:async()=>[
    // D12: strict rows carry order_id; this mock answers every header (X-Pages, Last-Modified) with '1'.
    {order_id:1,location_id:123,price:15,volume_remain:20,is_buy_order:true,min_volume:1},
    {order_id:2,location_id:123,price:18,volume_remain:2,is_buy_order:true,min_volume:5},
    {order_id:3,location_id:123,price:19,volume_remain:10,is_buy_order:false},
    {order_id:4,location_id:60003760,price:99,volume_remain:40,is_buy_order:true}]}});
  const book=await mock.marketBook(42,10000043,123);
  assert.match(requested[0],/10000043/);
  assert.equal(book.eligibleTopBuy,15);assert.equal(book.buyDepth,20);assert.equal(book.topSell,19);
  assert.equal(book.sellDepth,10);
  const empty=await mock.marketBook(42,10000043,999);
  assert.equal(empty.eligibleTopBuy,null);assert.equal(empty.topSell,null);
});
test('candidate rejects truncated orderbook and history preserves calendar window evidence',async()=>{
  const blocked=api(async()=>({headers:{get:()=> '11'},json:async()=>[]}));
  await assert.rejects(blocked.marketBook(42,10000043,123),/page limit/);
  const today=Date.parse('2026-11-25T00:00:00Z');
  const history=api(async()=>({json:async()=>[
    {date:'2026-10-20',volume:100,average:500},
    {date:'2026-11-01',volume:10,average:100},
    {date:'2026-11-20',volume:20,average:200},
    {date:'2026-11-24',volume:10,average:100}]}),today);
  const result=await history.history30(42,10000043);
  assert.ok(Math.abs(result.avg7-5000/30)<1e-10);
  assert.equal(result.avg30Calendar,150);
  assert.equal(result.lastDate,'2026-11-24');
});

test('P3 history30: empty or non-array history reports null calendar fields, a failed request stays null',async()=>{
  const none={daily:0,avg30:null,avg7:null,avg30Calendar:null,lastDate:null};
  for(const body of [[],{},null]){
    const result=await api(async()=>({json:async()=>body})).history30(42,10000043);
    assert.deepEqual({...result},none,JSON.stringify(body));
  }
  const invalid=await api(async()=>({json:async()=>[{date:'bad',volume:0,average:1}]})).history30(42);
  assert.equal(invalid.avg7,null);assert.equal(invalid.avg30Calendar,null);assert.equal(invalid.lastDate,null);
  assert.equal(await api(async()=>{throw Error('ESI 503');}).history30(42),null);
});

// Review of step 03, finding 6 (P3 confirmation): daily and avg30 stay exactly as in main 47204b5.
const mainHistory30=async(esiFetch,id)=>{try{ // main history30 body, verbatim
  const arr=await (await esiFetch('/markets/10000002/history/?type_id='+id)).json();
  if(!Array.isArray(arr)||!arr.length)return{daily:0,avg30:null};
  const last=arr.slice(-30),vol=last.reduce((a,d)=>a+(d.volume||0),0);
  return{daily:vol/30,avg30:vol>0?last.reduce((a,d)=>a+d.average*d.volume,0)/vol:null};
}catch(e){return null;}};
test('P3: empty history is an object with null calendar fields; daily/avg30 equal main for 0, 3, 30 and 47 days',async()=>{
  const days=n=>Array.from({length:n},(_,i)=>({date:new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10),volume:i%4?10+i:0,average:100+i*3}));
  for(const n of [0,3,30,47]){
    const fetch=async()=>({json:async()=>days(n)});
    const now=await api(fetch,Date.parse('2026-11-25T00:00:00Z')).history30(42),before=await mainHistory30(fetch,42);
    assert.equal(typeof now,'object');assert.notEqual(now,null);
    assert.ok(Object.is(now.daily,before.daily)&&Object.is(now.avg30,before.avg30),String(n));
    if(n===0)assert.deepEqual({...now},{daily:0,avg30:null,avg7:null,avg30Calendar:null,lastDate:null});
  }
});
