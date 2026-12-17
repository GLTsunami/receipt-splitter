// Google Calendar, both ways: the app's calendar kept in a Google calendar called Casa in this person's
// Google account (each of you has your own; the app's shared list joins them). What to do comes from
// js/engines/gcal.js; this module asks Google for leave (sync.js), talks to Google's Calendar API and
// shows the switch on the More page, and a reminder to sync on the Calendar page.
import {planSync, sig, toGoogle} from '../engines/gcal.js';
import {LOC, tr} from '../lang.js';
import {HUB} from '../state.js';
import {addRecord, editRecord, hubById, hubLoaded, onHub} from './hub.js';
import {$, uid} from '../util.js';

const API='https://www.googleapis.com/calendar/v3',KEY='receipt-splitter-gcal',TOK='receipt-splitter-gcal-key',MARK='receipt-splitter';
const TZ=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch(e){return 'UTC'}})();
const label=(k,t)=>k==='chore'?tr('Chore: {a}',{a:t}):tr('Runs out: {a}',{a:t});
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')||d}catch(e){return d}};
const keep=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
// this phone's link: {cal, email, map, at (last synced), dirty (changed here since)}
let G=load(KEY,null),key=load(TOK,null),busy=false,again=false,msg='';
export const gcalOn=()=>!!(G&&G.cal);
const can=()=>!!(window.RSSync&&window.RSSync.calendarToken);
const fresh=()=>!!(key&&key.token&&key.expires>Date.now());
const save=()=>keep(KEY,G);

// ----- Google's Calendar API -----
class Gerr extends Error{constructor(status,m){super(m);this.status=status}}
async function api(method,path,body){
  if(!fresh())throw new Gerr(401,'key');
  let r;try{r=await fetch(API+path,{method,headers:{Authorization:'Bearer '+key.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})}
  catch(e){throw new Gerr(0,'offline')}
  if(r.status===401){key=null;keep(TOK,null);throw new Gerr(401,'key')}
  if(method==='DELETE'&&(r.status===404||r.status===410||r.status===204))return null;
  if(!r.ok){let m='';try{m=(await r.json()).error.message}catch(e){}throw new Gerr(r.status,m)}
  return r.status===204?null:r.json();
}
const cal=()=>'/calendars/'+encodeURIComponent(G.cal);
// the app's own calendar in this account: found again by its description, else made
async function findCalendar(){
  let page='',found=null;
  do{const d=await api('GET','/users/me/calendarList?minAccessRole=owner&maxResults=250'+(page?'&pageToken='+encodeURIComponent(page):''));
    found=(d.items||[]).find(c=>String(c.description||'').includes(MARK));page=d.nextPageToken}while(!found&&page);
  if(found)return found.id;
  const c=await api('POST','/calendars',{summary:'Casa',description:tr('The shared calendar of Receipt splitter: what you add here shows in the app, and the other way round.')+' ('+MARK+')',timeZone:TZ});
  return c.id;
}
async function allEvents(){
  const out=[];let page='';
  do{const d=await api('GET',cal()+'/events?showDeleted=true&maxResults=2500'+(page?'&pageToken='+encodeURIComponent(page):''));out.push(...(d.items||[]));page=d.nextPageToken}while(page);
  return out;
}

// ----- syncing -----
// the app's changes and Google's, both ways; one at a time
export async function syncNow(){
  if(!gcalOn()||!fresh()||!navigator.onLine||!hubLoaded())return;
  if(busy){again=true;return}
  busy=true;msg=tr('Syncing…');render();
  try{
    const events=await allEvents(),p=planSync(HUB.list,events,G.map,TZ,label),M=G.map;
    const mark=(id,e,r)=>{M[id]={g:e.id,s:sig(r),u:e.updated};save()};
    for(const r of p.insert){const e=await api('POST',cal()+'/events',toGoogle(r,null,TZ,label));mark(r.id,e,r)}
    for(const {r,g} of p.update){const e=await api('PUT',cal()+'/events/'+encodeURIComponent(g.id),toGoogle(r,g,TZ,label));mark(r.id,e,r)}
    for(const g of p.remove){await api('DELETE',cal()+'/events/'+encodeURIComponent(g.id));const rs=((g.extendedProperties||{}).private||{}).rs;if(rs&&M[rs]&&M[rs].g===g.id){delete M[rs];save()}}
    for(const {r,g,f} of p.pull){const x=editRecord(hubById(r.id)||r,f);if(f.deleted)delete M[r.id];else mark(r.id,g,x);save()}
    for(const {g,f,id} of p.create){const r=addRecord('event',f,id||'e'+uid()+uid());
      const e=await api('PUT',cal()+'/events/'+encodeURIComponent(g.id),toGoogle(r,g,TZ,label));mark(r.id,e,r)}
    for(const {r,g} of p.link)mark(r.id,g,r);
    for(const id of p.forget){delete M[id];save()}
    G.at=Date.now();G.dirty=false;save();msg='';
  }catch(e){msg=e.status===0?tr('No internet: it syncs when you\'re back online.'):e.status===401?'':tr('Google said no ({m}). Check that the Google Calendar API is turned on and that you\'re a test user, then try again.',{m:e.message||e.status})}
  busy=false;render();
  if(again){again=false;syncNow()}
}
// a new key from Google (a pop-up: only from a tap)
async function ask(){
  try{key=await window.RSSync.calendarToken();keep(TOK,key);return true}
  catch(e){const c=e&&e.code||'';msg=/popup-closed|cancelled-popup/.test(c)?'':/popup-blocked/.test(c)?tr('The browser blocked Google\'s window. Allow pop-ups for this app and try again.'):tr('Google didn\'t give access ({m}).',{m:c||e.message||'?'});render();return false}
}
async function connect(){
  if(!(await ask()))return;
  msg=tr('Finding your Casa calendar…');render();
  try{const id=await findCalendar();G={cal:id,email:key.email,map:(G&&G.cal===id&&G.map)||{},at:0,dirty:true};save();msg=''}
  catch(e){msg=tr('Google said no ({m}). Check that the Google Calendar API is turned on and that you\'re a test user, then try again.',{m:e.message||e.status});render();return}
  await syncNow();
}

// ----- on screen: More (the switch) and Calendar (sync now, when Google needs asking again) -----
const when=t=>new Date(t).toLocaleTimeString(LOC,{hour:'2-digit',minute:'2-digit'});
export function render(){
  const sec=$('#gcal');if(!sec)return;sec.hidden=!can();
  const on=gcalOn();
  $('#gcOn').hidden=on;$('#gcNow').hidden=!on;$('#gcOff').hidden=!on;$('#gcNow').disabled=busy;
  $('#gcS').textContent=msg||(!on?tr('Keep this calendar in a Google calendar called Casa, both ways: what either of you adds in one shows in the other, with Google\'s own reminders on time. Chores and documents show there too, to change in the app.')
    :tr('Connected to Casa in {e}.',{e:G.email||'Google'})+' '+(G.at?tr('Last synced at {t}.',{t:when(G.at)}):'')+(fresh()?'':' '+tr('Google asks again every hour or so: tap Sync now.')));
  const bar=$('#gcBar');bar.hidden=!on||busy||fresh()||!(G.dirty||Date.now()-(G.at||0)>30*6e4);
}
$('#gcOn').onclick=()=>connect();
$('#gcNow').onclick=$('#gcBarB').onclick=async()=>{if(!fresh()&&!(await ask()))return;syncNow()};
$('#gcOff').onclick=()=>{G=null;key=null;keep(KEY,null);keep(TOK,null);msg=tr('Disconnected. The Casa calendar stays in Google; nothing more is sent to it.');render()};

// changes here go up a moment later; Google's come in every few minutes and when the app comes back
let t=null;
export function startGcal(){
  onHub(()=>{if(!gcalOn())return;if(!busy){G.dirty=true;save()}clearTimeout(t);t=setTimeout(()=>{syncNow();render()},4000)});
  setInterval(()=>{syncNow();render()},5*6e4);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncNow();render()}});
  addEventListener('online',()=>syncNow());
  // sync.js loads after the app: the switch shows once it's there
  render();setTimeout(()=>{render();syncNow()},2500);
}
