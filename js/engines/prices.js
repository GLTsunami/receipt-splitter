// Price memory: what each thing cost every time a receipt was saved, from the expenses' receipts.
// Plain functions: the history, how a price moved, and which shop has it cheapest.
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
// the same thing on two receipts: its name without case, accents or spacing differences
export const priceKey=fold;
// what one costs: the shelf price for one (or for a kilo or litre, when weighed), before savings
export const unitOf=i=>{const q=+i.qty>0?+i.qty:1;return Math.round(((+i.price||0)/q)*100)/100};

// Every thing bought on a saved receipt: key → {name, buys:[{date, store, unit, entry}]} (oldest first).
// skip: an expense to leave out (the receipt being looked at, so it isn't compared with itself).
export function priceHistory(entries,skip){
  const H=new Map();
  for(const e of entries){if(e.deleted||e.type!=='expense'||!e.rc||!Array.isArray(e.rc.items)||e.id===skip)continue;
    const date=e.rc.date||e.date,store=String(e.rc.store||e.desc||'').trim();
    for(const i of e.rc.items){const name=String(i.label||i.name||'').trim(),k=fold(name),unit=unitOf(i);if(!k||!(unit>0))continue;
      if(!H.has(k))H.set(k,{name,buys:[]});const h=H.get(k);h.name=name;h.buys.push({date,store,unit,entry:e.id})}}
  for(const h of H.values())h.buys.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  return H;
}
// How a price compares with the last time it was bought (before `date`): {prev, date, store, diff, pct}
// or null (never bought before, or the same price).
export function priceChange(h,unit,date){
  const before=h?h.buys.filter(b=>!date||b.date<=date):[],last=before[before.length-1];
  if(!last||Math.abs(unit-last.unit)<0.005)return null;
  const diff=Math.round((unit-last.unit)*100)/100;
  return {prev:last.unit,date:last.date,store:last.store,diff,pct:Math.round(diff/last.unit*100)};
}
// Each shop's latest price for a thing, cheapest first: [{store, unit, date}]
export function byStore(h){
  const m=new Map();for(const b of h.buys)if(b.store)m.set(fold(b.store),{store:b.store,unit:b.unit,date:b.date});
  return [...m.values()].sort((a,b)=>a.unit-b.unit||(a.date<b.date?1:-1));
}
// The things bought, for the Prices page: most often bought first, each with its latest price and how it
// moved since the time before; `q` keeps only names with every word of it.
export function priceList(H,q=''){
  const words=fold(q).split(' ').filter(Boolean),out=[];
  for(const [key,h] of H){if(words.length&&!words.every(w=>fold(h.name).includes(w)))continue;
    const last=h.buys[h.buys.length-1],ch=h.buys.length>1?priceChange({buys:h.buys.slice(0,-1)},last.unit):null;
    const shops=byStore(h);
    out.push({key,name:h.name,times:h.buys.length,last,change:ch,cheapest:shops.length>1?shops[0]:null,shops})}
  return out.sort((a,b)=>b.times-a.times||(a.last.date<b.last.date?1:-1)||a.name.localeCompare(b.name));
}
