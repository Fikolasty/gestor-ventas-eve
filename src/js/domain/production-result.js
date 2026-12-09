// FB-RESULT-01: Fuel Blocks Result (brief §5). Pure formulas and the reader of what the user types there.
// No DOM, settings or storage: rates and quotes come in as arguments. Pending figures are null, never 0.
const PRODUCTION_RESULT_KEY='mm.production.result.v1';
const PRODUCTION_RESULT_ORIGINS=['order','direct','player'];
const resultNumber=v=>typeof v==='number'&&Number.isFinite(v);
// Automatic paid price, the same one Materials uses: buy order = Jita Buy + broker, direct = Jita Sell.
// Another player's lot has no public price: it stays pending until typed.
function resultAutoPrice(origin,{buy,sell}={},broker=0){
 const ok=v=>resultNumber(v)&&v>0;
 if(origin==='order')return ok(buy)?buy*(1+broker):null;
 if(origin==='direct')return ok(sell)?sell:null;
 return null;
}
// FB-INV-01: what you had in the hangar is worth its Jita price minus the courier you did not pay to bring it.
// This is the only place that decides that sign: lo del hangar vale Jita menos el courier que no pagaste; cambia `-` por `+` para sumarlo.
function resultHeldValue(value,courier){
 return value-courier;
}
// Real cost per unit = (held value + paid) ÷ needed. paid = bought × unit price, or the whole lot from another player.
// heldCourier: the courier of what you had (m³ × rate), taken off its value by resultHeldValue.
function resultMaterialCost({needed,had,bought,instant,origin,paid,auto,heldCourier=0}){
 if(!(needed>0))return null;
 const price=resultNumber(paid)&&paid>=0?paid:resultNumber(auto)&&auto>=0?auto:null;
 const spent=bought>0?price==null?null:origin==='player'?price:bought*price:0;
 const held=had>0?resultNumber(instant)&&instant>0?resultHeldValue(had*instant,heldCourier):null:0;
 const total=spent==null||held==null?null:held+spent;
 return {total,unit:total==null?null:total/needed,paid:spent};
}
// Profit = revenue − (materials + install + shipping). Blocks only travel (outbound) when sold in Jita,
// and only a Jita sell order pays sales tax, broker and relist (rateJita).
// FB-INV-01: spent is the investment (installation already carries its taxes); roi = profit ÷ investment, null without one.
function resultEarnings({materials,install,inbound,outbound,where,price,blocks,rateJita,seconds}){
 const jita=where==='jita',shipping=resultNumber(inbound)&&(!jita||resultNumber(outbound))?inbound+(jita?outbound:0):null;
 const spent=[materials,install,shipping].every(resultNumber)?materials+install+shipping:null;
 const rate=jita?rateJita:1;
 const revenue=resultNumber(price)&&price>0&&resultNumber(blocks)&&resultNumber(rate)?blocks*price*rate:null;
 const profit=revenue!=null&&spent!=null?revenue-spent:null;
 return {revenue,spent,shipping,profit,roi:profit!=null&&spent>0?profit/spent:null,perHour:profit!=null&&resultNumber(seconds)&&seconds>0?profit*3600/seconds:null};
}
// Selling the materials values every required unit: instantly to Jita Buy, or with a Jita sell order.
// Both carry the materials' inbound shipping; installation and block transport do not apply.
function resultSellMaterials({rows,inbound,materials,rateInst,rateJita}){
 const cost=resultNumber(materials)&&resultNumber(inbound)?materials+inbound:null;
 const mode=(key,rate)=>{
  const value=rows.every(row=>!(row.required>0)||resultNumber(row[key])&&row[key]>0)&&resultNumber(rate)?
   rows.reduce((sum,row)=>sum+(row.required>0?row.required*row[key]*rate:0),0):null;
  return {value,profit:value!=null&&cost!=null?value-cost:null};
 };
 return {instant:mode('buy',rateInst),order:mode('sell',rateJita)};
}
// Manufacturing wins ties. A negative manufacturing profit is a real loss whatever the other option made.
function resultVerdict(make,materials){
 if(!resultNumber(make)||!resultNumber(materials))return {best:null,tone:'pending',diff:null};
 const best=make>=materials?'make':'materials';
 return {best,tone:make<0?'loss':best==='make'?'win':'lose',diff:Math.abs(make-materials)};
}
// Defensive reader: anything unreadable gives the defaults, and each invalid field is dropped on its own.
function readProductionResult(raw){
 const out={v:1,where:'system',price:'jita',materials:{}};
 let data=raw;
 try{if(typeof raw==='string')data=JSON.parse(raw);}catch(e){return out;}
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if(!object(data)||data.v!==1)return out;
 if(['system','jita'].includes(data.where))out.where=data.where;
 if(['jita','system','mine'].includes(data.price))out.price=data.price;
 if(Number.isSafeInteger(data.mine)&&data.mine>=1)out.mine=data.mine;
 if(out.price==='mine'&&out.mine==null)out.price='jita';
 if(object(data.materials)){
  const ids=new Set(FUEL_RECIPES.flatMap(recipe=>recipe.materials.map(m=>String(m.id))));
  for(const [id,entry] of Object.entries(data.materials)){
   if(!ids.has(id)||!object(entry)||!PRODUCTION_RESULT_ORIGINS.includes(entry.origin))continue;
   out.materials[id]={origin:entry.origin};
   if(resultNumber(entry.paid)&&entry.paid>=0&&entry.paid<=1e15)out.materials[id].paid=entry.paid;
  }
 }
 return out;
}
