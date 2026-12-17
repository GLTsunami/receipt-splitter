// Searching everything at once: expenses (with their receipts' items and shop), notes and lists,
// calendar events, chores, meals and documents. Plain functions: what is searched in each, and the matches.
const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
// every word of the search somewhere in the text (amounts match with a comma or a point)
const has=(text,words)=>{const t=fold(text).replace(/(\d)[.,](\d)/g,'$1.$2');return words.every(w=>t.includes(w))};
export const searchWords=q=>fold(q).replace(/(\d),(\d)/g,'$1.$2').split(/\s+/).filter(Boolean);

// The matches, kind by kind, newest first: {expense:[...], note:[...], event, chore, meal, doc}, each
// {id, title, date, hit (what matched, when it isn't the title)}. name(k) gives a document kind's name.
export function searchAll({entries=[],notes=[],hub=[]},q,name=k=>k){
  const words=searchWords(q),out={expense:[],note:[],event:[],chore:[],meal:[],doc:[]};
  if(!words.length)return out;
  const add=(kind,r,title,date,parts)=>{if(!has([title,...parts].join(' \n '),words))return;
    const hit=has(title,words)?'':String(parts.find(p=>words.some(w=>fold(p).includes(w)))||'').split('\n').find(l=>words.some(w=>fold(l).includes(w)))||'';
    out[kind].push({id:r.id,title,date,hit:hit.trim().slice(0,90)})};
  for(const e of entries){if(e.deleted)continue;
    const items=(e.rc&&e.rc.items||e.items||[]).map(i=>i.label||i.name||'');
    add('expense',e,e.type==='payment'?'':e.desc||'',e.date||'',[...items,e.rc&&e.rc.store||'',String(e.amount)])}
  for(const n of notes){if(n.deleted)continue;
    add('note',n,n.title||'',new Date(n.updated||0).toISOString().slice(0,10),[n.body||'',...(n.items||[]).filter(i=>!i.x).map(i=>i.text),...(n.labels||[])])}
  for(const r of hub){if(r.deleted)continue;
    if(r.kind==='event')add('event',r,r.title,r.date,[r.note]);
    else if(r.kind==='chore')add('chore',r,r.title,r.last||r.start||'',[]);
    else if(r.kind==='meal'&&(r.title||r.ingredients))add('meal',r,r.title,r.date,[r.ingredients]);
    else if(r.kind==='doc')add('doc',r,r.title,r.expires||'',[r.note,name(r.cat)])}
  for(const k of Object.keys(out))out[k].sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
  return out;
}
