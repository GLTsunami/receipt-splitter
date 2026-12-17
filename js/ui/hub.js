// The home hub's shared things (calendar, chores, meals, documents): saving them here, sending them to
// the shared list and taking in the other phone's. Each tool's page registers how it draws itself.
import {diffDays, parse} from '../engines/calendar.js';
import {change, cleanRecord, mergeHub, newRecord} from '../engines/hub.js';
import {LOC, tr} from '../lang.js';
import {HUB, hsave, nm, pushHub, synced} from '../state.js';
import {toast} from './feedback.js';
import {me} from './notes.js';
import {esc, uid} from '../util.js';

const drawers=new Set();
// a page that shows hub things: drawn again whenever they change
export const onHub=f=>{drawers.add(f)};
export function renderHub(){for(const f of drawers)f()}
export const hubById=id=>HUB.list.find(r=>r.id===id);

// saved on this phone at once, sent to the shared list a moment later (typing doesn't send every key)
const sendT=new Map();
export function commitHub(r){
  const i=HUB.list.findIndex(x=>x.id===r.id);
  if(i<0)HUB.list.push(r);else HUB.list[i]=r;
  hsave();renderHub();
  clearTimeout(sendT.get(r.id));sendT.set(r.id,setTimeout(()=>{sendT.delete(r.id);const x=hubById(r.id);if(x)pushHub(x)},700));
}
export const addRecord=(kind,fields,id)=>{const r=newRecord(kind,id||kind[0]+uid()+uid(),Date.now(),me(),fields);commitHub(r);return r};
export const editRecord=(r,changes)=>{const x=change(r,changes,Date.now(),me());if(x!==r)commitHub(x);return x};
// deleting has undo
export function removeRecord(r){
  editRecord(r,{deleted:true});
  toast(tr('Deleted {d}',{d:r.title||tr('it')}),()=>{const x=hubById(r.id);if(x)editRecord(x,{deleted:false})});
}

// the other phone's things: merged with this phone's, field by field; whatever this phone has newer goes up
let loaded=false;
// whether this phone has the shared list's things (always, without a shared list): Google Calendar waits for it
const since=Date.now();
export const hubLoaded=()=>loaded||!synced()||Date.now()-since>20000;   // (or, with no answer, after 20 s: merging is safe either way)
export function applyHub(remote,complete){
  if(complete)loaded=true;
  const r=mergeHub(HUB.list,remote.map(cleanRecord).filter(Boolean),complete);
  if(r.changed){HUB.list=r.list;hsave();renderHub()}
  for(const x of r.push)if(!sendT.has(x.id))pushHub(x);
}
// the Firestore rules on the server don't have the hub yet: say so once, and keep things on this phone
let warned=false;
export function hubBlocked(){if(warned)return;warned=true;toast(tr('The calendar, chores, meals and documents can\'t be shared yet: the Firestore rules need publishing again (see firestore.rules). They\'re kept on this phone meanwhile.'),false)}

// ----- shown on the pages -----
export const fmtDay=(s,o={weekday:'long',day:'numeric',month:'long'})=>parse(s).toLocaleDateString(LOC,o);
// a day said simply: today, tomorrow, a weekday this week, else a short date
export function whenText(s,today){
  const d=diffDays(today,s);
  if(d===0)return tr('Today');if(d===1)return tr('Tomorrow');if(d===-1)return tr('Yesterday');
  return d>1&&d<7?fmtDay(s,{weekday:'long'}):fmtDay(s,{weekday:'short',day:'numeric',month:'short'});
}
export const options=(sel,pairs,v)=>{sel.innerHTML=pairs.map(([k,n])=>`<option value="${esc(k)}">${esc(n)}</option>`).join('');sel.value=v};
export const whoName=w=>w?nm(w):tr('Both of us');
// a window closes when its backdrop is tapped
export const backdropCloses=d=>d.addEventListener('click',e=>{if(e.target===d)d.close()});
