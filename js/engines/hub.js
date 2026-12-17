// The home hub's shared things: calendar events, chores, meals and documents. Each is one record,
// {id, kind, created, updated, by?, deleted, t, ...the fields of its kind}, where `t` holds when each
// field last changed, so two phones changing different fields of one thing keep both changes.
// Plain functions: no page, no storage. Changed only through newRecord and change.

const DATE=/^\d{4}-\d{2}-\d{2}$/,TIME=/^([01]\d|2[0-3]):[0-5]\d$/;
const str=m=>v=>String(v??'').slice(0,m);
const oneOf=(L,d)=>v=>L.includes(v)?v:d;
const date=v=>typeof v==='string'&&DATE.test(v)?v:'';
const time=v=>typeof v==='string'&&TIME.test(v)?v:'';
const int=(lo,hi,d)=>v=>{const n=Math.round(+v);return v!==''&&v!=null&&Number.isFinite(n)&&n>=lo&&n<=hi?n:d};
const pics=v=>(Array.isArray(v)?v:[]).filter(p=>p&&typeof p.id==='string'&&p.id&&p.id.length<=40).slice(0,20)
  .map(p=>({id:p.id,w:int(0,20000,0)(p.w),h:int(0,20000,0)(p.h)}));

export const WHO=['','a','b'];                        // both of you, or one
export const REPEAT=['','day','week','month','year'];
export const REMIND=['','at','10m','1h','1d'];        // an event's reminder: none, at the time, before it
export const UNIT=['day','week','month'];
export const TURN=['alt','any','a','b'];              // a chore: taking turns, either of you, always one
export const SLOTS=['lunch','dinner'];
export const DOCKINDS=['warranty','contract','insurance','manual','id','other'];

export const SCHEMA={
  event:{title:str(120),date,time,repeat:oneOf(REPEAT,''),who:oneOf(WHO,''),remind:oneOf(REMIND,''),note:str(2000)},
  chore:{title:str(120),every:int(1,365,1),unit:oneOf(UNIT,'week'),turn:oneOf(TURN,'alt'),start:date,last:date,lastBy:oneOf(WHO,''),remind:v=>!!v},
  meal:{date,slot:oneOf(SLOTS,'dinner'),title:str(120),ingredients:str(2000)},
  doc:{title:str(120),cat:oneOf(DOCKINDS,'other'),expires:date,remind:int(0,365,30),note:str(4000),pics},
};
export const KINDS=Object.keys(SCHEMA);
const fieldsOf=kind=>[...Object.keys(SCHEMA[kind]),'deleted'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// a new thing of a kind, its fields checked (missing ones take their default)
export function newRecord(kind,id,now,by,fields={}){
  const S=SCHEMA[kind],r={id,kind,created:now,updated:now,deleted:false,t:{}};
  for(const k of Object.keys(S)){r[k]=S[k](fields[k]);r.t[k]=now}
  r.t.deleted=now;if(by)r.by=by;
  return r;
}
// some fields changed (only those that really differ get a new time); the same record if nothing did
export function change(r,changes,now,by){
  const S=SCHEMA[r.kind];let x=null;
  for(const [k,v0] of Object.entries(changes)){
    const v=k==='deleted'?!!v0:S[k]?S[k](v0):undefined;if(v===undefined||same(v,r[k]))continue;
    if(!x)x={...r,t:{...r.t}};x[k]=v;x.t[k]=now;
  }
  if(!x)return r;
  x.updated=Math.max(now,r.updated||0);if(by)x.by=by;else delete x.by;
  return x;
}

// the two copies of a thing put together: each field from the copy that changed it last
export function mergeRecord(a,b){
  if(!a)return b;if(!b)return a;
  const x={...a,t:{...a.t}};
  for(const k of fieldsOf(a.kind)){const ta=(a.t||{})[k]||0,tb=(b.t||{})[k]||0;if(tb>ta){x[k]=b[k];x.t[k]=tb}}
  x.created=Math.min(a.created||0,b.created||0)||a.created||b.created||0;
  x.updated=Math.max(a.updated||0,b.updated||0);
  const nb=(b.updated||0)>(a.updated||0)?b:a;if(nb.by)x.by=nb.by;else delete x.by;
  return x;
}
const sig=r=>JSON.stringify([fieldsOf(r.kind).map(k=>[r[k],(r.t||{})[k]||0]),r.updated,r.by||'']);
export const sameRecord=(a,b)=>!!a&&!!b&&sig(a)===sig(b);

// This phone's things and the shared ones put together. `push`: what the shared list should get
// (newer here, or only here once the server has answered, `complete`).
export function mergeHub(local,remote,complete){
  const L=new Map(local.map(r=>[r.id,r])),R=new Map(remote.map(r=>[r.id,r])),out=[],push=[];
  for(const id of new Set([...L.keys(),...R.keys()])){
    const l=L.get(id),r=R.get(id);
    if(l&&r&&l.kind!==r.kind){out.push(l);continue}     // two different things under one id: keep ours
    const m=mergeRecord(l,r);out.push(m);
    if(r?!sameRecord(m,r):complete)push.push(m);
  }
  return {list:out,push,changed:local.length!==out.length||out.some(r=>!sameRecord(r,L.get(r.id)))};
}

// a thing from outside (the shared list, a backup) checked and rebuilt; null when it can't be used
export function cleanRecord(x){
  if(!x||typeof x!=='object'||typeof x.id!=='string'||!x.id||x.id.length>40||!SCHEMA[x.kind])return null;
  const num=v=>Number.isFinite(+v)?+v:0,S=SCHEMA[x.kind];
  const r={id:x.id,kind:x.kind,created:num(x.created),updated:num(x.updated),deleted:!!x.deleted,t:{}};
  for(const k of Object.keys(S))r[k]=S[k](x[k]);
  for(const k of fieldsOf(x.kind))r.t[k]=num(x.t&&x.t[k]);
  if(x.by==='a'||x.by==='b')r.by=x.by;
  return r;
}

// the things of one kind still in use
export const liveOf=(list,kind)=>list.filter(r=>r.kind===kind&&!r.deleted);
