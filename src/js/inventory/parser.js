// ================= Pegado =================
// Números: 1,234.56 · 1.234,56 · 1 234,56
function num(s){
  if(s==null)return null;
  let t=String(s).replace(/(m3|m³|isk)/gi,'').replace(/[\s  ']/g,'').replace(/[^0-9.,\-]/g,'');
  if(!/\d/.test(t))return null;
  const lc=t.lastIndexOf(','),ld=t.lastIndexOf('.');
  if(lc>=0&&ld>=0){const dec=lc>ld?',':'.',th=dec===','?'.':',';t=t.split(th).join('').replace(dec,'.');}
  else if(lc>=0||ld>=0){
    const parts=t.split(lc>=0?',':'.');
    const th=parts.length>2||(parts[1].length===3&&parts[0]!=='0'&&parts[0]!=='-0'&&parts[0]!=='');
    t=th?parts.join(''):parts.join('.');
  }
  const v=parseFloat(t);return isNaN(v)?null:v;
}
// Columnas del juego en orden fijo: Name · Quantity · Group · Category · Size · Slot · Volume · Meta Level · Tech Level · Est. Price.
// Cualquiera menos Name puede ocultarse y las demás se corren:
//   Name = celda 1 · Quantity = SOLO la celda 2 si es número > 0 · Volume = "… m3" · Est. Price = "… ISK".
const isNumCell=c=>/\d/.test(c)&&/^[\d.,\s]+$/.test(c);
function parseTabLine(raw){
  const cells=raw.split('\t').map(c=>c.replace(/[  ]/g,' ').trim());
  let name=cells[0],qty=null,total=null,m3=null,m,qtyCol=false,cat=null;
  if(cells.length>1&&isNumCell(cells[1])){const v=num(cells[1]);if(v>0){qty=v;qtyCol=true;}}
  for(let i=1;i<cells.length;i++){
    const c=cells[i];if(!c)continue;
    if(i>1&&/^module$/i.test(c)){cat='Module';continue;} // columna Category
    if((m=c.match(/^(\d[\d.,\s]*?)\s*ISK$/i))){total=num(m[1]);continue;}
    if((m=c.match(/^(\d[\d.,\s]*?)\s*m(?:3|³)(?:\s+(\d[\d.,]*))?$/i))){m3=num(m[1]);if(m[2]&&total==null)total=num(m[2]);continue;}
  }
  if(qty==null){ // "Kerr Sequencer 600" en una sola celda, solo si no hay otras columnas de texto
    const otherText=cells.slice(1).some(c=>c&&!/(ISK|m3|m³)/i.test(c)&&!isNumCell(c));
    if(!otherText&&(m=name.match(/^(.+?)\s+x?\s*(\d[\d.,]*)$/i))){name=m[1].trim();qty=num(m[2]);qtyCol=true;}
  }
  if(qty==null)qty=1; // sin apilar o columna oculta: se verifica luego con la API
  return{name,qty,total,m3,qtyCol,cat};
}
const NUMRX='(\\d[\\d.,]*)';
function cutMatch(line,m){return line.slice(0,m.index)+'\t'+line.slice(m.index+m[0].length);}
function parseSpaceLine(raw){ // escrito a mano o pegado con espacios
  let line=raw.replace(/[  ]/g,' ').trim(),name,qty=null,total=null,m3=null,m;
  if((m=line.match(new RegExp(NUMRX+'\\s*ISK\\b','i')))){total=num(m[1]);line=cutMatch(line,m);}
  if((m=line.match(new RegExp(NUMRX+'\\s*m(?:3|³)(?![a-z])(?:\\s+'+NUMRX+'\\s*$)?','i')))){m3=num(m[1]);if(total==null&&m[2])total=num(m[2]);line=cutMatch(line,m);}
  const cells=line.split('\t').map(c=>c.trim()).filter(Boolean);
  if(!cells.length)return{bad:true};
  name=cells[0];
  if((m=name.match(/^(.+?)\s+x?\s*(\d[\d.,]*)$/i))){name=m[1].trim();qty=num(m[2]);}
  else if((m=name.match(/^(\d[\d.,]*)\s*x?\s+(.+)$/i))){name=m[2].trim();qty=num(m[1]);}
  // v1.0.46: Platinum 13,320 Moon Materials Material con espacios simples: nombre hasta el primer número suelto
  else if((m=name.match(/^(.*?[a-z].*?)\s+(\d[\d.,]*)\s+(.*[a-z].*)$/i))){name=m[1].trim();qty=num(m[2]);}
  if(qty==null&&(total!=null||m3!=null))qty=1;
  return{name,qty,total,m3,qtyCol:qty!=null};
}
function parseLine(raw){
  const line=String(raw);if(!line.trim())return null;
  // v1.0.46: si el portapapeles cambió los tabs por espacios (2 o más seguidos), se tratan como columnas
  const cols=line.includes('\t')?line:(/\S[ \u00a0\u202f]{2,}\S/.test(line)?line.replace(/[ \u00a0\u202f]{2,}/g,'\t'):null);
  const r=cols!=null?parseTabLine(cols):parseSpaceLine(line);
  if(r.bad)return r;
  r.name=(r.name||'').trim();
  if(!r.name||r.name.length>120||!/[a-z]/i.test(r.name)||!(r.qty>0))return{bad:true};
  return r;
}
function parsePaste(t){
  const map=new Map();let ignored=0,tabLines=0,qtyLines=0;
  String(t).replace(/\r/g,'').split('\n').slice(0,2000).forEach(l=>{
    const r=parseLine(l);if(!r)return;if(r.bad){ignored++;return;}
    if(l.includes('\t')){tabLines++;if(r.qtyCol)qtyLines++;}
    const k=r.name.toLowerCase(),ex=map.get(k);
    if(!ex)map.set(k,r);
    else{ex.qty+=r.qty;if(r.total!=null)ex.total=(ex.total||0)+r.total;if(r.m3!=null)ex.m3=(ex.m3||0)+r.m3;ex.qtyCol=ex.qtyCol&&r.qtyCol;}
  });
  const rows=[...map.values()];rows.ignored=ignored;rows.noQty=tabLines>1&&qtyLines===0;return rows;
}

// ================= Pegado «tipo Janice» =================
// Cada línea = nombre de item validado en ESI + cantidad, en cualquier orden; lo demás se descarta.
// El lector de arriba queda como respaldo cuando ESI no responde.
const PASTE_NAMES=new Map(); // caché de sesión: nombre en minúsculas -> {id,name} | null (aparte de idCache, que se poda)
const ISK_CELL=/^(\d[\d.,\s]*?)\s*ISK$/i,M3_CELL=/^(\d[\d.,\s]*?)\s*m(?:3|³)(?:\s+(\d[\d.,]*))?$/i;
const pasteName=s=>String(s).replace(/\s+/g,' ').trim();
const isQtyToken=t=>/^[x×]?\d[\d.,']*[x×]?$/i.test(t); // 600 · x600 · 600x
// Valor de una celda que es solo cantidad (600, x600, 600x, (600)); null si es otra cosa.
function cellQty(cell){
  const t=String(cell).replace(/^\((.*)\)$/,'$1').replace(/^[x×]\s*(?=\d)|(\d)\s*[x×]$/gi,'$1').trim();
  return isNumCell(t)?num(t):null;
}
// De los números que quedan fuera del nombre, el pegado a él. «1 200» es uno solo (1-3 cifras + grupos de 3).
function qtyGroups(tokens){ // [{text,size}]: size = tokens que ocupa cada cantidad
  const groups=[];
  for(const token of tokens){
    const t=token.replace(/[x×]/gi,''),last=groups[groups.length-1];
    // Una marca x (o paréntesis) separa cantidades: «400 x123 456» son 400 y 123 456.
    if(last&&!last.closed&&!/^[x×]/i.test(token)&&/^\d{3}$/.test(t)&&/^\d{1,3}(?: \d{3})*$/.test(last.text)){last.text+=' '+t;last.size++;}
    else groups.push({text:t,size:1});
    groups[groups.length-1].closed=/[x×]$/i.test(token);
  }
  return groups;
}
function nearestQty(tokens,afterName){
  const groups=qtyGroups(tokens);
  return (afterName?groups[0]:groups[groups.length-1]).text;
}
function nameVariants(cell){
  // Las marcas x se quedan pegadas a su número, sin borrarse: «X5 Enduring Stasis Webifier» es un item.
  const tokens=pasteName(cell
    .replace(/\(\s*(?:[x×]\s*)?(\d[\d.,' ]*?)\s*[x×]?\s*\)/gi,' x$1 ') // (600): queda como x600
    .replace(/:(?=\s*[x×]?\s*\d|\s*$)/gi,' ')                         // «Nombre: 600»
    .replace(/(^|\s)(\d[\d.,']*)\s*:/g,'$1$2 ')                       // «600: Nombre»
    .replace(/(^|\s)([x×]) +(?=\d)/gi,'$1$2')                          // x 600
    .replace(/(^|\s)(\d[\d.,']*) +([x×])(?=\s|$)/gi,'$1$2$3')           // 600 x
  ).split(' ').filter(Boolean);
  const size=tokens.length;
  let lead=0,tail=0;
  while(lead<size&&isQtyToken(tokens[lead]))lead++;
  while(tail<size-lead&&isQtyToken(tokens[size-1-tail]))tail++;
  const found=new Map();
  const add=(name,rest)=>{
    const key=name.toLowerCase();
    // ESI rechaza nombres de más de 100 caracteres (y ningún item los tiene).
    if(found.size<6&&!found.has(key)&&name.length>=2&&name.length<=100&&/[a-z]/i.test(name))found.set(key,{name,rest:rest||''});
  };
  // Cortes: primero en cada límite entre cantidades agrupadas («400 | 1 200 000»), luego 1, 2 o todos los tokens.
  // Al final, el nombre puede quedarse con el primer número de un grupo («Navy Cap Booster 400 | 123 456 789»).
  const strips=(run,fromEnd)=>{
    let acc=0;const n=run.length,groups=qtyGroups(run);
    const bounds=(fromEnd?groups.reverse():groups).map(g=>acc+=g.size);
    const inner=fromEnd&&groups.length&&groups[groups.length-1].size>1?[n-1]:[];
    return[...bounds,...inner,1,2,n].filter((c,i,all)=>c<=n&&all.indexOf(c)===i);
  };
  const leadCuts=strips(tokens.slice(0,lead),false),tailCuts=strips(tokens.slice(size-tail),true);
  const cut=(a,b)=>add(tokens.slice(a,size-b).join(' '),
    b?nearestQty(tokens.slice(size-b),true):a?nearestQty(tokens.slice(0,a),false):'');
  cut(0,0);
  tailCuts.forEach(b=>cut(0,b));
  leadCuts.forEach(a=>cut(a,0));
  leadCuts.forEach(a=>tailCuts.forEach(b=>cut(a,b)));
  // Número en medio («Platinum 13,320 Moon Materials Material»): el texto anterior a él.
  const core=tokens.slice(lead,size-tail),mid=core.findIndex(isQtyToken);
  if(mid>0){
    let end=mid;while(end<core.length&&isQtyToken(core[end]))end++;
    add(core.slice(0,mid).join(' '),nearestQty(core.slice(mid,end),true));
  }
  return[...found.values()].sort((a,b)=>b.name.length-a.name.length);
}
function pasteCandidates(line){
  const raw=String(line).replace(/[   ]/g,' ');
  if(!raw.trim())return null;
  // Columnas: tabs, o 2+ espacios (mismo criterio que parseLine).
  const cols=raw.includes('\t')?raw:(/\S {2,}\S/.test(raw)?raw.replace(/ {2,}/g,'\t'):null);
  let cells,total=null,m3=null,cat=null,m;
  if(cols!=null){
    cells=cols.split('\t').map(c=>c.trim());
    cells.forEach((c,i)=>{
      if(i>1&&/^module$/i.test(c))cat='Module';
      else if((m=c.match(ISK_CELL)))total=num(m[1]);
      else if((m=c.match(M3_CELL))){m3=num(m[1]);if(m[2]&&total==null)total=num(m[2]);}
    });
  }else{
    let text=raw.trim();
    if((m=text.match(new RegExp(NUMRX+'\\s*ISK\\b','i')))){total=num(m[1]);text=cutMatch(text,m);}
    if((m=text.match(new RegExp(NUMRX+'\\s*m(?:3|³)(?![a-z])(?:\\s+'+NUMRX+'\\s*$)?','i')))){m3=num(m[1]);if(total==null&&m[2])total=num(m[2]);text=cutMatch(text,m);}
    cells=text.split('\t').map(c=>c.trim());
  }
  const at=cells.findIndex(c=>/[a-z]/i.test(c)&&!ISK_CELL.test(c)&&!M3_CELL.test(c)&&cellQty(c)==null);
  let adj=null; // cantidad en la celda contigua al nombre
  if(at>=0){
    const prev=at===1?cellQty(cells[0]):null,next=cellQty(cells[at+1]||'');
    adj=prev>0?prev:next>0?next:null;
  }
  return{variants:at>=0?nameVariants(cells[at]):[],cells,total,m3,cat,adj};
}
// post(nombres) -> respuesta de /universe/ids/. Solo pide lo que no está en caché, en lotes de 500.
async function resolvePasteNames(names,post){
  const out=new Map(),miss=new Map();
  for(const raw of names){
    const name=pasteName(raw),key=name.toLowerCase();
    if(!key)continue;
    if(PASTE_NAMES.has(key))out.set(key,PASTE_NAMES.get(key));
    else if(!miss.has(key))miss.set(key,name);
  }
  const pending=[...miss];
  for(let i=0;i<pending.length;i+=500){
    const chunk=pending.slice(i,i+500),asked=new Set(chunk.map(([key])=>key));
    const reply=await post(chunk.map(([,name])=>name));
    const hits=new Map();
    for(const t of (reply&&reply.inventory_types)||[]){
      const key=pasteName(t.name).toLowerCase();
      if(asked.has(key)&&Number.isInteger(t.id))hits.set(key,{id:t.id,name:String(t.name)});
    }
    for(const key of asked){const hit=hits.get(key)||null;PASTE_NAMES.set(key,hit);out.set(key,hit);}
  }
  if(PASTE_NAMES.size>20000){PASTE_NAMES.clear();for(const [key,hit] of out)PASTE_NAMES.set(key,hit);}
  // resolveIds no repite la consulta al traer precios.
  if(typeof idCache!=='undefined')for(const [key,hit] of out)if(hit)idCache[key]=hit.id;
  return out;
}
// Fila de una línea: undefined = sin consultar todavía; null = ningún item.
function pasteRow(found,lookup){
  for(const v of found.variants){
    const hit=lookup(v.name.toLowerCase());
    if(hit===undefined)return undefined;
    if(!hit)continue;
    const own=v.rest?num(v.rest):null,qty=own>0?own:found.adj;
    return{name:hit.name,qty:qty||1,total:found.total,m3:found.m3,qtyCol:qty!=null,cat:found.cat};
  }
  return null;
}
async function parsePasteSmart(text,post){
  const lines=String(text).replace(/\r/g,'').split('\n').slice(0,2000)
    .map(line=>({line,found:pasteCandidates(line)})).filter(x=>x.found);
  let names;
  try{names=await resolvePasteNames(lines.flatMap(x=>x.found.variants.map(v=>v.name)),post);}
  catch(_){return{rows:parsePaste(text),unknown:[],fallback:true};}
  const map=new Map(),unknown=[];
  for(const {line,found} of lines){
    const r=pasteRow(found,key=>names.get(key)||null);
    if(!r){unknown.push(pasteName(line).slice(0,80));continue;}
    const k=r.name.toLowerCase(),ex=map.get(k);
    if(!ex)map.set(k,r);
    else{ex.qty+=r.qty;if(r.total!=null)ex.total=(ex.total||0)+r.total;if(r.m3!=null)ex.m3=(ex.m3||0)+r.m3;ex.qtyCol=ex.qtyCol&&r.qtyCol;}
  }
  return{rows:[...map.values()],unknown,fallback:false};
}
// Versión síncrona para quitar un item del texto: usa la caché y, si falta, el lector clásico.
function parseLineCached(line){
  const found=pasteCandidates(line);
  if(!found)return null;
  return pasteRow(found,key=>PASTE_NAMES.get(key))||parseLine(line);
}
