// Expense list engine: balance, categories, monthly copies, item memory, and checking entries that
// come from outside (sync, backups). Works on the lists it is given; no page or storage access.
import {nextYm, norm, r2, today, uid, ym} from '../util.js';

// where an expense keeps its picture: in its receipt when it has one, otherwise on the expense itself
export const picOf=e=>e&&(e.rc&&e.rc.pic||e.pic)||'';
export const other=w=>w==='a'?'b':'a';
export const METHOD={items:'by receipt items',equal:'split equally',exact:'by amounts',percent:'by percent',shares:'by shares'};

// ----- categories: guessed from the description, changeable in the expense window -----
export const CATS=[['groc','Groceries','#4f9d69'],['eat','Eating out','#e07a3f'],['home','Home','#8a6fd1'],['bills','Bills','#3f8fd6'],
  ['trans','Transport','#c99a2e'],['fun','Fun','#d65f8a'],['health','Health','#2fa89c'],['other','Other','#8b95a1']];
export const CAT=Object.fromEntries(CATS.map(([k,n,c])=>[k,{n,c}]));
const CAT_GUESS=[
  ['groc',/continente|pingo doce|lidl|aldi|auchan|jumbo|mercadona|minipre|intermarch|el corte|supermerc|mercearia|talho|peixaria|frutaria|padaria|celeiro|spar\b|dia\b|grocer|supermarket|tesco|carrefour/],
  ['eat',/kfc|mcdonald|burger|pizza|sushi|restaura|tasca|cafe\b|caf[eé]s?\b|pastelaria|uber ?eats|bolt ?food|glovo|telepizza|nando|starbucks|h3|vitaminas|kebab|jantar|almo[cç]o|dinner|lunch|brunch|bar\b|snack/],
  ['bills',/renda|rent\b|luz\b|agua\b|edp|endesa|goldenergy|iberdrola|internet|meo\b|nos\b|vodafone|digi\b|telemovel|phone|electric|gas natural|condominio|seguro|insurance|imi\b|netflix|spotify|disney|hbo|prime video|icloud|google one|youtube/],
  ['trans',/uber(?! ?eats)|bolt(?! ?food)|cp\b|comboio|metro|carris|navegante|portagem|via verde|combustivel|gasolina|gasoleo|galp|repsol|\bbp\b|cepsa|prio|estacionamento|parking|taxi|train|bus\b|flight|voo|ryanair|tap\b|easyjet/],
  ['home',/ikea|leroy|aki\b|maxmat|bricomarche|worten|fnac|casa\b|mobilia|moveis|limpeza|lavandaria|decathlon|primark|zara|h&m|amazon/],
  ['fun',/cinema|nos cinemas|teatro|concerto|bilhete|ticket|museu|jogo|steam|playstation|nintendo|ferias|hotel|airbnb|booking|viagem|festival|bowling/],
  ['health',/farmacia|wells|clinica|hospital|medic|dentist|consulta|ginasio|gym|fitness|holmes|optic|analises/]];
export function guessCat(desc){const d=norm(desc||'');for(const [k,re] of CAT_GUESS)if(re.test(d))return k;return 'other'}
export const catOf=e=>e.type==='payment'?'':CAT[e.cat]?e.cat:guessCat(e.desc);
export const repStart=date=>{const n=nextYm(ym(date)),c=ym(today());return n>c?n:c};
// ----- monthly expenses: each month gets its own copy, made by whichever phone is open first -----
// A copy's id comes from the original's id and the month, so the two phones make the same one and it
// is never added twice; deleting a copy leaves a tombstone, so that month isn't made again.
// the monthly copies due by day `now` that the list doesn't have yet (a deleted copy still counts as had)
export function dueCopies(entries,now){
  const have=new Set(entries.map(e=>e.id)),made=[];
  for(const e of entries){
    if(e.deleted||e.type!=='expense'||!e.rep||e.src)continue;
    const day=+e.date.slice(8,10);
    for(let m=e.rep;m<=ym(now)&&made.length<200;m=nextYm(m)){
      const [y,mo]=m.split('-').map(Number),last=new Date(y,mo,0).getDate(),date=`${m}-${String(Math.min(day,last)).padStart(2,'0')}`;
      const id=e.id+'r'+m.replace('-','');
      if(date>now||have.has(id)||date<=e.date)continue;
      const t=Date.now();
      made.push({id,type:'expense',desc:e.desc,amount:e.amount,date,paidBy:e.paidBy,method:e.method,owe:{...e.owe},val:{...(e.val||{})},cat:catOf(e),src:e.id,created:t,updated:t});have.add(id);
    }
  }
  return made;
}

// ----- remembering whose items are whose, from every receipt saved so far -----
const ikey=s=>norm(s).replace(/[^a-z0-9]+/g,' ').trim();
function itemMemory(entries){
  const m=new Map();
  for(const e of entries)if(e.items)for(const i of e.items){const k=ikey(i.label);if(!k)continue;const c=m.get(k)||{a:0,b:0,s:0};c[i.who]=(c[i.who]||0)+1;m.set(k,c)}
  return m;
}
// assigns each item the way it went most often before; a tie stays shared
export function applyMemory(R,entries){
  const m=itemMemory(entries);let n=0;if(!m.size)return 0;
  for(const it of R.items){const c=m.get(ikey(it.label||it.name));if(!c)continue;
    const best=['a','b','s'].reduce((x,w)=>c[w]>c[x]?w:x,'s');
    if(best!=='s'&&(c[best]===c.s||c.a===c.b))continue;
    it.who=best;it.mem=1;n++}
  return n;
}
// rebuild the receipt behind a saved expense; older ones saved only the items, at their price after savings
export function rcOfEntry(e,savings){const r=e.rc;
  const R=r?{...JSON.parse(JSON.stringify(r)),raw:''}:{store:e.desc,date:e.date,currency:'EUR',subtotal:null,total:e.amount,adjustments:[],raw:'',
    items:e.items.map(i=>({id:uid(),name:i.label,label:i.label,qty:1,price:i.price,discount:0,who:i.who}))};
  R.savedId=e.id;
  return {R,set:{paidBy:e.paidBy,pct:e.pct!=null?e.pct:50,savings:r?r.savings:savings,basis:r?r.basis:'paid'}};
}
// positive: b owes a; negative: a owes b
// what b owes a (negative: a owes b)
export function balance(entries){let x=0;for(const e of entries){if(e.type==='payment')x+=e.from==='a'?e.amount:-e.amount;else x+=e.paidBy==='a'?e.owe.b:-e.owe.a}return r2(x)}
// every field of an imported entry is checked and rebuilt: a backup file is data from outside
export function cleanEntry(x){
  if(!x||typeof x!=='object'||typeof x.id!=='string'||!x.id||x.id.length>40)return null;
  const n=v=>{const k=+v;return isFinite(k)?r2(k):NaN};
  if(!/^\d{4}-\d\d-\d\d$/.test(x.date))return null;
  const base={id:x.id,date:x.date,amount:n(x.amount),created:+x.created||0,updated:+x.updated||0,deleted:!!x.deleted};
  if(x.by==='a'||x.by==='b')base.by=x.by;
  if(!(base.amount>=0))return null;
  if(x.type==='payment')return ['a','b'].includes(x.from)?{...base,type:'payment',from:x.from}:null;
  if(x.type!=='expense'||!['a','b'].includes(x.paidBy)||!x.owe)return null;
  const owe={a:n(x.owe.a),b:n(x.owe.b)};if(!isFinite(owe.a)||!isFinite(owe.b))return null;
  const e={...base,type:'expense',desc:String(x.desc||'Expense').slice(0,60),paidBy:x.paidBy,method:METHOD[x.method]?x.method:'exact',owe,val:{}};
  if(x.val&&typeof x.val==='object')for(const k of ['a','b','pa','sa','sb'])if(isFinite(+x.val[k]))e.val[k]=+x.val[k];
  if(Array.isArray(x.items))e.items=x.items.slice(0,400).map(i=>({label:String(i&&i.label||'Item').slice(0,120),price:n(i&&i.price)||0,who:['a','b','s'].includes(i&&i.who)?i.who:'s'}));
  if(x.itemsOwe&&isFinite(+x.itemsOwe.a)&&isFinite(+x.itemsOwe.b))e.itemsOwe={a:+x.itemsOwe.a,b:+x.itemsOwe.b};
  if(e.items&&isFinite(+x.pct)&&+x.pct>=0&&+x.pct<=100)e.pct=+x.pct;
  else if(e.method==='items')e.method='exact';
  const rc=e.items&&cleanRc(x.rc);if(rc)e.rc=rc;
  if(typeof x.cat==='string'&&CAT[x.cat])e.cat=x.cat;
  if(typeof x.rep==='string'&&/^\d{4}-\d\d$/.test(x.rep))e.rep=x.rep;
  if(typeof x.src==='string'&&x.src.length<=40&&x.src)e.src=x.src;
  if(!e.rc&&typeof x.pic==='string'&&/^p[a-z0-9]{6,30}$/.test(x.pic))e.pic=x.pic;
  return e;
}
export function cleanRc(r){
  if(!r||typeof r!=='object'||!Array.isArray(r.items))return null;
  const n=v=>v==null||v===''||!isFinite(+v)?null:r2(+v),s=(v,m)=>String(v==null?'':v).slice(0,m);
  return {store:s(r.store,60),date:/^\d{4}-\d\d-\d\d$/.test(r.date)?r.date:'',currency:/^[A-Z]{3}$/.test(r.currency)?r.currency:'EUR',subtotal:n(r.subtotal),total:n(r.total),
    items:r.items.slice(0,400).map(i=>({id:s(i&&i.id,40)||uid(),label:s(i&&i.label,120)||'Item',qty:n(i&&i.qty)||1,price:n(i&&i.price)||0,discount:n(i&&i.discount)||0,who:['a','b','s'].includes(i&&i.who)?i.who:'s'})),
    adjustments:(Array.isArray(r.adjustments)?r.adjustments:[]).slice(0,20).map(a=>({label:s(a&&a.label,60)||'Adjustment',amount:n(a&&a.amount)||0,kind:['payment','fee'].includes(a&&a.kind)?a.kind:'discount',on:!!(a&&a.on)})),
    savings:r.savings!==false,basis:r.basis==='cost'?'cost':'paid',...(typeof r.pic==='string'&&/^p[a-z0-9]{6,30}$/.test(r.pic)?{pic:r.pic}:{})};
}
// Merges entries from outside (a backup) into list, by id: a new one is added, a newer change replaces
// the one there. Every entry is checked first. Returns the counts and the entries that changed.
export function mergeEntries(list,incoming){
  const byId=new Map(list.map(x=>[x.id,x])),res={add:0,upd:0,skip:0,changed:[]};
  for(const raw of incoming){const x=cleanEntry(raw);if(!x){res.skip++;continue}const cur=byId.get(x.id);
    if(!cur){list.push(x);byId.set(x.id,x);res.changed.push(x);res.add++}
    else if(x.updated>(cur.updated||0)){for(const k of Object.keys(cur))delete cur[k];Object.assign(cur,x);res.changed.push(cur);res.upd++}}
  return res;
}
// What the other person did since `since` (a time in ms), for "new since you last looked": entries
// they added, and ones they changed. me is who this phone is ('a' or 'b'); without it there is no
// other phone. Monthly copies the app made carry no `by`, so they are nobody's news.
export function unseen(entries,me,since){
  const res={added:[],changed:[],kind:new Map()};
  if(!me)return res;
  for(const e of entries){
    if(e.deleted||!e.by||e.by===me||!(e.updated>since))continue;
    const k=(e.created||0)>since?'added':'changed';res[k].push(e);res.kind.set(e.id,k);
  }
  return res;
}
