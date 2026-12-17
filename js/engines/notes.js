// Notes engine: shared notes and checklists (a shopping list, say). No page or storage access.
//
// A note: {id, title, body, list, items, pinned, color, created, updated, by, deleted, t}. With `list`
// it shows `items` as a checklist, otherwise `body` as text. Each item: {id, text, done, o, u, x?}:
// o orders it, u is when it last changed, x marks it removed (kept a while so the other phone learns).
//
// Both phones can change the same note at once, even offline. Instead of the last save replacing the
// whole note, each field keeps the time it changed (t.title, t.body...) and each item its own time,
// so a merge keeps the newest of each: one of you ticking "milk" while the other adds "bread" keeps both.
import {norm} from '../util.js';

// rank: the note's place among the notes (higher first), set by dragging; new notes go first
const FIELDS=['title','body','list','pinned','color','deleted','rank'];
export const COLORS=['','yellow','green','blue','pink','purple','grey'];
const LIMITS={title:120,body:20000,items:500,text:300};
const MONTH=30*864e5;     // how long a removed item is remembered

const items=n=>Array.isArray(n.items)?n.items:[];
const maxT=(a,b)=>Math.max(a||0,b||0);

// a new note; `now` and `id` come from the caller, so the same input always gives the same note
export function newNote(id,now,by,{title='',body='',list=false,texts=[],pinned=false}={}){
  const t={};for(const k of FIELDS)t[k]=now;
  const n={id,title,body,list,items:[],pinned,color:'',rank:now,created:now,updated:now,deleted:false,t};
  if(by)n.by=by;
  return texts.reduce((x,s)=>addItem(x,s,now,by),n);
}

// a copy with some fields changed (title, body, list, pinned, color, deleted)
export function edit(n,changes,now,by){
  const x={...n,t:{...n.t}};
  for(const k of FIELDS)if(k in changes&&changes[k]!==n[k]){x[k]=changes[k];x.t[k]=now}
  return touch(x,n,now,by);
}
function touch(x,n,now,by){
  if(JSON.stringify(x)===JSON.stringify(n))return n;     // nothing changed: the same note back
  x.updated=maxT(now,n.updated+1);if(by)x.by=by;else delete x.by;return x;
}

// the checklist, in order: still to do, then done
export function visibleItems(n){
  const live=items(n).filter(i=>!i.x).sort((a,b)=>a.o-b.o);
  return {todo:live.filter(i=>!i.done),done:live.filter(i=>i.done)};
}
const nextO=n=>items(n).reduce((m,i)=>Math.max(m,i.o||0),0)+1;

// Items added at the end, or just after the item `after`. Text with several lines adds one item a line
// (a pasted list, with or without bullets). An item's id has who added it and when, so the two phones
// never make the same one.
export function addItem(n,text,now,by,after){
  const lines=String(text).split(/\r?\n/).map(s=>s.replace(/^\s*(?:[-*•]|\[[ xX]?\])\s*/,'').trim()).filter(Boolean);
  if(!lines.length)return n;
  const list=items(n),a=after&&list.find(i=>i.id===after&&!i.x);
  let start=nextO(n),step=1;
  if(a){const nx=list.filter(i=>!i.x&&i.o>a.o).reduce((m,i)=>Math.min(m,i.o),Infinity);
    step=(Number.isFinite(nx)?nx-a.o:1)/(lines.length+1);start=a.o+step}
  const have=new Set(list.map(i=>i.id)),base=(by||'')+now.toString(36);
  const added=lines.map((s,k)=>{let id=base+k.toString(36),j=0;while(have.has(id))id=base+k.toString(36)+'-'+(++j);have.add(id);
    return {id,text:s.slice(0,LIMITS.text),done:false,o:start+step*k,u:now}});
  return touch({...n,items:list.concat(added)},n,now,by);
}
// an item's text or done changed
export function setItem(n,id,changes,now,by){
  let hit=false;
  const list=items(n).map(i=>{if(i.id!==id)return i;const c={...i};
    if('text' in changes&&changes.text!==i.text){c.text=String(changes.text).slice(0,LIMITS.text);hit=true}
    if('done' in changes&&!!changes.done!==!!i.done){c.done=!!changes.done;hit=true}
    if(hit)c.u=now;return c});
  return hit?touch({...n,items:list},n,now,by):n;
}
export const removeItem=(n,id,now,by)=>touch({...n,items:items(n).map(i=>i.id===id&&!i.x?{...i,x:true,u:now}:i)},n,now,by);
export const clearDone=(n,now,by)=>touch({...n,items:items(n).map(i=>i.done&&!i.x?{...i,x:true,u:now}:i)},n,now,by);
export const uncheckAll=(n,now,by)=>touch({...n,items:items(n).map(i=>i.done&&!i.x?{...i,done:false,u:now}:i)},n,now,by);

// switching between text and checklist keeps the words: each line becomes an item, and back
export function toList(n,now,by){
  if(n.list)return n;
  let x=edit(n,{list:true,body:''},now,by);
  return x.body===''&&n.body?addItem(x,n.body,now,by):x;
}
export function toText(n,now,by){
  if(!n.list)return n;
  const {todo,done}=visibleItems(n);
  const body=[...todo,...done].map(i=>(i.done?'✓ ':'')+i.text).join('\n');
  let x=edit(n,{list:false,body},now,by);
  return touch({...x,items:items(x).map(i=>i.x?i:{...i,x:true,u:now})},x,now,by);
}

// The two copies of a note, put together: each field from the copy that changed it last, each item
// likewise. Either may be missing.
export function mergeNote(a,b){
  if(!a)return b;if(!b)return a;
  const x={...a,t:{...a.t}};
  for(const k of FIELDS){const ta=(a.t||{})[k]||0,tb=(b.t||{})[k]||0;if(tb>ta||(tb===ta&&k in b&&!(k in a))){x[k]=b[k];x.t[k]=tb}}
  const by=new Map(items(a).map(i=>[i.id,i]));
  for(const i of items(b)){const c=by.get(i.id);if(!c||(i.u||0)>(c.u||0))by.set(i.id,i)}
  x.items=[...by.values()].sort((p,q)=>p.o-q.o);
  x.created=Math.min(a.created||Infinity,b.created||Infinity);if(!Number.isFinite(x.created))x.created=0;
  x.updated=maxT(a.updated,b.updated);
  const nb=b.updated>a.updated?b:a;if(nb.by)x.by=nb.by;else delete x.by;
  return x;
}
// whether two copies hold the same note (whatever order their items are in)
export const sameNote=(a,b)=>!!a&&!!b&&noteSig(a)===noteSig(b);
const noteSig=n=>JSON.stringify([FIELDS.map(k=>[n[k],(n.t||{})[k]||0]),items(n).slice().sort((p,q)=>p.id<q.id?-1:1).map(i=>[i.id,i.text,!!i.done,i.o,i.u,!!i.x]),n.updated,n.by||'']);

// The notes on this phone and the shared ones put together. `push` lists the notes the shared list
// should get: newer here, or only here (once the server has answered, `complete`).
export function mergeNotes(local,remote,complete){
  const L=new Map(local.map(n=>[n.id,n])),R=new Map(remote.map(n=>[n.id,n])),out=[],push=[];
  for(const id of new Set([...L.keys(),...R.keys()])){
    const l=L.get(id),r=R.get(id),m=mergeNote(l,r);out.push(m);
    if(r?!sameNote(m,r):complete)push.push(m);
  }
  return {list:out,push,changed:local.length!==out.length||out.some(n=>!sameNote(n,L.get(n.id)))};
}

// Every field of a note from outside (the shared list, a backup) checked and rebuilt.
export function cleanNote(x){
  if(!x||typeof x!=='object'||typeof x.id!=='string'||!x.id||x.id.length>40)return null;
  const num=v=>Number.isFinite(+v)?+v:0,str=(v,m)=>String(v==null?'':v).slice(0,m);
  const t={};for(const k of FIELDS)t[k]=num(x.t&&x.t[k]);
  const n={id:x.id,title:str(x.title,LIMITS.title),body:str(x.body,LIMITS.body),list:!!x.list,pinned:!!x.pinned,
    color:COLORS.includes(x.color)?x.color:'',deleted:!!x.deleted,created:num(x.created),updated:num(x.updated),t,
    items:(Array.isArray(x.items)?x.items:[]).slice(0,LIMITS.items*2).filter(i=>i&&typeof i.id==='string'&&i.id.length<=40)
      .map(i=>({id:i.id,text:str(i.text,LIMITS.text),done:!!i.done,o:num(i.o),u:num(i.u),...(i.x?{x:true}:{})}))};
  if(x.by==='a'||x.by==='b')n.by=x.by;
  if(x.rank!=null&&Number.isFinite(+x.rank))n.rank=+x.rank;
  return n;
}

// items removed over 30 days ago are forgotten (the other phone has long had them)
export function compact(n,now){
  const keep=items(n).filter(i=>!i.x||now-(i.u||0)<MONTH);
  return keep.length===items(n).length?n:{...n,items:keep};
}

// pinned first, then the most recently changed
// a note's place: its rank, or (a note from before notes could be moved) when it last changed
const rankOf=n=>n.rank??n.updated??0;
export const sortNotes=list=>list.filter(n=>!n.deleted).sort((a,b)=>(b.pinned-a.pinned)||(rankOf(b)-rankOf(a)));

// A place between two neighbours' places (lo below hi); either may be missing, at the start or the end.
export function between(lo,hi){
  if(lo==null&&hi==null)return 0;if(lo==null)return hi-1;if(hi==null)return lo+1;return (lo+hi)/2;
}
const tooClose=(lo,hi)=>lo!=null&&hi!=null&&!(hi-lo>1e-6);

// An item dragged to between the items above and below it (their ids; either missing at an end).
export function moveItem(n,id,above,below,now,by){
  let list=items(n);if(!list.some(i=>i.id===id&&!i.x))return n;
  const oOf=k=>{const i=k&&list.find(j=>j.id===k&&!j.x);return i?i.o:null};
  if(tooClose(oOf(above),oOf(below))){      // no room left between them after many moves: number them all again
    const live=list.filter(i=>!i.x&&i.id!==id).sort((p,q)=>p.o-q.o);
    list=list.map(i=>{const k=live.indexOf(i);return k<0?i:{...i,o:k+1,u:now}})}
  const o=between(oOf(above),oOf(below)),it=list.find(i=>i.id===id);
  if(it.o===o&&list===items(n))return n;
  return touch({...n,items:list.map(i=>i.id===id?{...i,o,u:now}:i)},n,now,by);
}

// A note dragged to between the notes above and below it in the list (ids; either missing at an end),
// pinned or not by where it was dropped. Returns the notes that changed (more than one only when the
// places had to be numbered again).
export function moveNote(list,id,above,below,pinned,now,by){
  const n=list.find(x=>x.id===id);if(!n)return [];
  const rOf=k=>{const x=k&&list.find(y=>y.id===k);return x?rankOf(x):null};
  let lo=rOf(below),hi=rOf(above);const out=[];
  if(tooClose(lo,hi)){       // number this group's notes again, keeping their order
    const group=sortNotes(list).filter(x=>!!x.pinned===!!pinned&&x.id!==id),top=now;
    group.forEach((x,k)=>{const y=edit(x,{rank:top-k*1000},now,by);if(y!==x)out.push(y)});
    const r=k=>{const y=out.find(z=>z.id===k);return y?y.rank:rOf(k)};lo=r(below);hi=r(above)}
  const m=edit(n,{rank:between(lo,hi),pinned:!!pinned},now,by);
  if(m!==n)out.push(m);
  return out;
}
// every word typed has to be in the title, the text or an item (case and accents ignored)
export function searchNotes(list,q){
  const words=norm(q).split(/\s+/).filter(Boolean);if(!words.length)return list;
  return list.filter(n=>{const h=norm([n.title,n.body,...visibleItems(n).todo.map(i=>i.text),...visibleItems(n).done.map(i=>i.text)].join(' '));return words.every(w=>h.includes(w))});
}
// how far a checklist is: {todo, done}
export const listCount=n=>{const v=visibleItems(n);return {todo:v.todo.length,done:v.done.length}};
