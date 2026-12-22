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
import {cleanAmap, moveTo} from './aisles.js';

// rank: the note's place among the notes (higher first), set by dragging; new notes go first
// labels: the note's labels (names), to sort notes by topic and show only one topic's
// aisles: a list shown by the shop's aisles; amap: where the two of you moved things (engines/aisles.js)
const FIELDS=['title','body','list','pinned','color','deleted','rank','labels','aisles','amap'];
export const COLORS=['','yellow','green','blue','pink','purple','grey'];
const LIMITS={title:120,body:20000,items:500,text:300};
const MONTH=30*864e5;     // how long a removed item is remembered

const items=n=>Array.isArray(n.items)?n.items:[];
// A note's pictures, drawings and recordings: media, each {id, kind, type, w?, h?, dur?, o, u, x?}. Only
// these facts are in the note; the file itself is kept like a receipt picture (on the phone, and in the
// shared list's pics), under the same id. Merged like list items: the newest of each wins, x is removed.
const KINDS=['image','drawing','audio'];
const media=n=>Array.isArray(n.media)?n.media:[];
export const visibleMedia=n=>media(n).filter(m=>!m.x).sort((a,b)=>a.o-b.o);
export function addMedia(n,m,now,by){
  if(!m||!KINDS.includes(m.kind)||media(n).some(x=>x.id===m.id))return n;
  const o=media(n).reduce((s,x)=>Math.max(s,x.o||0),0)+1;
  return touch({...n,media:[...media(n),{...m,o,u:now}]},n,now,by);
}
// a drawing drawn on again is saved as a new picture (new id) in the old one's place
export function replaceMedia(n,id,m,now,by){
  const old=media(n).find(x=>x.id===id&&!x.x);if(!old)return addMedia(n,m,now,by);
  return touch({...n,media:[...media(n).map(x=>x.id===id?{...x,x:true,u:now}:x),{...m,o:old.o,u:now}]},n,now,by);
}
export const removeMedia=(n,id,now,by)=>touch({...n,media:media(n).map(x=>x.id===id&&!x.x?{...x,x:true,u:now}:x)},n,now,by);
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
  for(const k of FIELDS)if(k in changes&&JSON.stringify(changes[k])!==JSON.stringify(n[k])){x[k]=changes[k];x.t[k]=now}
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
const cleanPic=p=>p&&typeof p==='object'&&typeof p.id==='string'&&/^[a-z0-9]{2,40}$/i.test(p.id)?{id:p.id,w:Math.max(0,Math.round(+p.w||0)),h:Math.max(0,Math.round(+p.h||0))}:null;
// an item's text, done or picture changed
export function setItem(n,id,changes,now,by){
  let hit=false;
  const list=items(n).map(i=>{if(i.id!==id)return i;const c={...i};
    if('text' in changes&&changes.text!==i.text){c.text=String(changes.text).slice(0,LIMITS.text);hit=true}
    if('done' in changes&&!!changes.done!==!!i.done){c.done=!!changes.done;hit=true}
    // a picture of the item ({id,w,h}, the file kept like note pictures), or none
    if('pic' in changes){const p=cleanPic(changes.pic);if(JSON.stringify(p)!==JSON.stringify(i.pic||null)){if(p)c.pic=p;else delete c.pic;hit=true}}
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
  // the items' pictures go with the note, not lost with the list
  for(const i of [...todo,...done])if(i.pic&&!media(x).some(m=>m.id===i.pic.id))x=addMedia(x,{id:i.pic.id,kind:'image',type:'image/webp',w:i.pic.w,h:i.pic.h},now,by);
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
  const bm=new Map(media(a).map(i=>[i.id,i]));
  for(const i of media(b)){const c=bm.get(i.id);if(!c||(i.u||0)>(c.u||0))bm.set(i.id,i)}
  if(bm.size)x.media=[...bm.values()].sort((p,q)=>p.o-q.o);
  x.created=Math.min(a.created||Infinity,b.created||Infinity);if(!Number.isFinite(x.created))x.created=0;
  x.updated=maxT(a.updated,b.updated);
  const nb=b.updated>a.updated?b:a;if(nb.by)x.by=nb.by;else delete x.by;
  return x;
}
// whether two copies hold the same note (whatever order their items are in)
export const sameNote=(a,b)=>!!a&&!!b&&noteSig(a)===noteSig(b);
const noteSig=n=>JSON.stringify([FIELDS.map(k=>[n[k],(n.t||{})[k]||0]),items(n).slice().sort((p,q)=>p.id<q.id?-1:1).map(i=>[i.id,i.text,!!i.done,i.o,i.u,!!i.x]),media(n).slice().sort((p,q)=>p.id<q.id?-1:1).map(m=>[m.id,m.o,m.u,!!m.x]),n.updated,n.by||'']);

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
      .map(i=>{const p=cleanPic(i.pic);return {id:i.id,text:str(i.text,LIMITS.text),done:!!i.done,o:num(i.o),u:num(i.u),...(p?{pic:p}:{}),...(i.x?{x:true}:{})}})};
  if(x.by==='a'||x.by==='b')n.by=x.by;
  if(x.rank!=null&&Number.isFinite(+x.rank))n.rank=+x.rank;
  const md=(Array.isArray(x.media)?x.media:[]).slice(0,60).filter(m=>m&&typeof m.id==='string'&&m.id.length<=40&&KINDS.includes(m.kind))
    .map(m=>({id:m.id,kind:m.kind,type:/^(image|audio)\/[a-z0-9.+-]{1,30}(;[ a-z0-9=.,-]{0,40})?$/i.test(m.type)?m.type:(m.kind==='audio'?'audio/webm':'image/webp'),
      ...(m.w?{w:num(m.w)}:{}),...(m.h?{h:num(m.h)}:{}),...(m.dur?{dur:num(m.dur)}:{}),o:num(m.o),u:num(m.u),...(m.x?{x:true}:{})}));
  if(md.length)n.media=md;
  const lb=cleanLabels(x.labels);if(lb.length)n.labels=lb;
  if(x.aisles)n.aisles=true;const am=cleanAmap(x.amap);if(Object.keys(am).length)n.amap=am;
  return n;
}

// items removed over 30 days ago are forgotten (the other phone has long had them)
export function compact(n,now){
  const keep=items(n).filter(i=>!i.x||now-(i.u||0)<MONTH),km=media(n).filter(m=>!m.x||now-(m.u||0)<MONTH);
  return keep.length===items(n).length&&km.length===media(n).length?n:{...n,items:keep,...(n.media?{media:km}:{})};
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
// ----- labels -----
// A label is a name; the labels in use are those the notes have. Names are kept tidy (no spaces at the
// ends, at most 30 letters), each once whatever its capitals, in alphabetical order.
const lkey=s=>norm(s).trim();
export function cleanLabels(list){
  const out=[],seen=new Set();
  for(const v of Array.isArray(list)?list:[]){const s=String(v==null?'':v).replace(/\s+/g,' ').trim().slice(0,30);
    if(s&&!seen.has(lkey(s))){seen.add(lkey(s));out.push(s)}if(out.length>=20)break}
  return out.sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
}
const labelsOf=n=>Array.isArray(n.labels)?n.labels:[];
export const hasLabel=(n,name)=>labelsOf(n).some(l=>lkey(l)===lkey(name));
export const setLabels=(n,labels,now,by)=>edit(n,{labels:cleanLabels(labels)},now,by);
// the labels in use, each with how many notes have it
export function allLabels(list){
  const m=new Map();for(const n of list)if(!n.deleted)for(const l of labelsOf(n)){const k=lkey(l),c=m.get(k);if(c)c.count++;else m.set(k,{name:l,count:1})}
  return [...m.values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}));
}
// a label renamed on every note that has it (joining another label of that name); returns the notes changed
export function renameLabel(list,from,to,now,by){
  const out=[];for(const n of list)if(!n.deleted&&hasLabel(n,from)){const m=setLabels(n,[...labelsOf(n).filter(l=>lkey(l)!==lkey(from)),to],now,by);if(m!==n)out.push(m)}
  return out;
}
// a label taken off every note that has it (the notes stay); returns the notes changed
export function removeLabel(list,name,now,by){
  const out=[];for(const n of list)if(!n.deleted&&hasLabel(n,name)){const m=setLabels(n,labelsOf(n).filter(l=>lkey(l)!==lkey(name)),now,by);if(m!==n)out.push(m)}
  return out;
}
// several notes deleted (or brought back) at once; returns the notes changed
export function setDeleted(list,ids,deleted,now,by){
  const want=new Set(ids),out=[];
  for(const n of list)if(want.has(n.id)&&!!n.deleted!==!!deleted)out.push(edit(n,{deleted:!!deleted},now,by));
  return out;
}
export function searchNotes(list,q){
  const words=norm(q).split(/\s+/).filter(Boolean);if(!words.length)return list;
  return list.filter(n=>{const h=norm([n.title,n.body,...labelsOf(n),...visibleItems(n).todo.map(i=>i.text),...visibleItems(n).done.map(i=>i.text)].join(' '));return words.every(w=>h.includes(w))});
}
// how far a checklist is: {todo, done}
// whether a note has anything in it: a title, text, an item or a picture, drawing or recording
export const emptyNote=n=>!n.title.trim()&&!n.body.trim()&&!items(n).some(i=>!i.x)&&!visibleMedia(n).length;
export const listCount=n=>{const v=visibleItems(n);return {todo:v.todo.length,done:v.done.length}};
// a list's thing moved to another aisle: remembered on the list, for both phones
export const setAisle=(n,text,aisle,now,by)=>edit(n,{amap:moveTo(n.amap,text,aisle)},now,by);
