// Google Calendar, both ways: the app's calendar kept the same as one Google calendar of this person's
// choosing (their main calendar, another of theirs, or a new one called Casa). Each of you connects your
// own; the app's shared list joins them. What to do comes from js/engines/gcal.js; this module asks Google
// for leave (sync.js), talks to Google's Calendar API and shows the switch on the More page, and a
// reminder to sync on the Calendar page.
import {addDays} from '../engines/calendar.js';
import {planSync, sig, toGoogle} from '../engines/gcal.js';
import {LOC, tr} from '../lang.js';
import {HUB} from '../state.js';
import {addRecord, editRecord, hubById, hubLoaded, onHub} from './hub.js';
import {$, esc, today, uid} from '../util.js';

const API='https://www.googleapis.com/calendar/v3',KEY='receipt-splitter-gcal',TOK='receipt-splitter-gcal-key',MARK='receipt-splitter',NEW='+new';
const TZ=(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}catch(e){return 'UTC'}})();
const label=(k,t)=>k==='chore'?tr('Chore: {a}',{a:t}):tr('Runs out: {a}',{a:t});
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')||d}catch(e){return d}};
const keep=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
// this phone's link: {cal, name, email, map, at (last synced), dirty (changed here since)}
let G=load(KEY,null),key=load(TOK,null),busy=false,again=false,msg='',cals=null;
export const gcalOn=()=>!!(G&&G.cal);
const can=()=>!!(window.RSSync&&window.RSSync.calendarToken);
const fresh=()=>!!(key&&key.token&&key.expires>Date.now());
const save=()=>keep(KEY,G);
// events from two months ago on are kept the same (older ones are left as they are)
const FROM=()=>addDays(today(),-60);

// ----- Google's Calendar API -----
class Gerr extends Error{constructor(status,m){super(m);this.status=status}}
async function api(method,path,body){
  if(!fresh())throw new Gerr(401,'key');
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),20000);
  let r;try{r=await fetch(API+path,{method,signal:ac.signal,headers:{Authorization:'Bearer '+key.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})}
  catch(e){throw new Gerr(0,ac.signal.aborted?'slow':'offline')}finally{clearTimeout(tm)}
  if(r.status===401){key=null;keep(TOK,null);throw new Gerr(401,'key')}
  if(method==='DELETE'&&(r.status===404||r.status===410||r.status===204))return null;
  if(!r.ok){let m='';try{m=(await r.json()).error.message}catch(e){}throw new Gerr(r.status,m)}
  return r.status===204?null:r.json();
}
const cal=()=>'/calendars/'+encodeURIComponent(G.cal);
const evPath=id=>cal()+'/events/'+encodeURIComponent(id);
// what went wrong, said simply
function why(e){
  if(e.status===0)return e.message==='slow'?tr('Google is taking too long to answer. Try again in a moment.'):tr('No internet: it syncs when you\'re back online.');
  if(e.status===401)return tr('Google needs asking again: tap Sync now.');
  if(e.status===403&&/insufficient|scope/i.test(e.message))return tr('Google didn\'t give access to the calendar. Tap Connect again and, when Google asks, tick every box.');
  if(e.status===403&&/not been used|disabled|enable/i.test(e.message))return tr('The Google Calendar API isn\'t turned on in Google Cloud yet.');
  return tr('Google said no ({m}).',{m:e.message||e.status});
}
// the calendars this person can change
async function listCalendars(){
  const out=[];let page='';
  do{const d=await api('GET','/users/me/calendarList?minAccessRole=writer&maxResults=250'+(page?'&pageToken='+encodeURIComponent(page):''));out.push(...(d.items||[]));page=d.nextPageToken}while(page);
  return out.sort((a,b)=>(b.primary?1:0)-(a.primary?1:0)||String(a.summary).localeCompare(String(b.summary)));
}
async function allEvents(){
  const out=[];let page='';const from=FROM().split('-').map(Number),min=new Date(from[0],from[1]-1,from[2]).toISOString();
  do{const d=await api('GET',cal()+'/events?showDeleted=true&maxResults=2500&timeMin='+encodeURIComponent(min)+(page?'&pageToken='+encodeURIComponent(page):''));out.push(...(d.items||[]));page=d.nextPageToken}while(page);
  return out;
}

// ----- syncing -----
// the app's changes and Google's, both ways; one at a time. A change Google refuses (say, an event of
// someone else's) is skipped, and the rest still go.
export async function syncNow(){
  if(!gcalOn())return;
  if(!fresh()){render();return}
  if(!navigator.onLine){msg=tr('No internet: it syncs when you\'re back online.');render();return}
  if(!hubLoaded()){msg=tr('Waiting for the shared list to load…');render();setTimeout(syncNow,3000);return}
  if(busy){again=true;return}
  busy=true;msg=tr('Syncing…');render();let skipped=0;
  const each=async(list,fn)=>{for(const x of list){try{await fn(x)}catch(e){if(e.status===0||e.status===401)throw e;skipped++}}};
  try{
    const events=await allEvents(),p=planSync(HUB.list,events,G.map,TZ,label,FROM()),M=G.map;
    const mark=(id,e,r)=>{M[id]={g:e.id,s:sig(r),u:e.updated};save()};
    await each(p.insert,async r=>{const e=await api('POST',cal()+'/events',toGoogle(r,null,TZ,label));mark(r.id,e,r)});
    await each(p.update,async ({r,g})=>{const e=await api('PUT',evPath(g.id),toGoogle(r,g,TZ,label));mark(r.id,e,r)});
    await each(p.remove,async g=>{await api('DELETE',evPath(g.id));const rs=((g.extendedProperties||{}).private||{}).rs;if(rs&&M[rs]&&M[rs].g===g.id){delete M[rs];save()}});
    for(const {r,g,f} of p.pull){const x=editRecord(hubById(r.id)||r,f);if(f.deleted)delete M[r.id];else mark(r.id,g,x);save()}
    // a new event from Google: into the app, and Google's copy marked as the app's (nothing else changes there)
    await each(p.create,async ({g,f,id})=>{const r=hubById(id)||addRecord('event',f,id||'e'+uid()+uid());
      const e=await api('PATCH',evPath(g.id),{extendedProperties:{private:{rs:r.id,rsk:'event',who:r.who||''}}});mark(r.id,e,r)});
    for(const {r,g} of p.link)mark(r.id,g,r);
    for(const id of p.forget){delete M[id];save()}
    G.at=Date.now();G.dirty=false;save();msg=skipped?tr.n(skipped,'{n} change couldn\'t go to Google (an event someone else organises, say).','{n} changes couldn\'t go to Google (events someone else organises, say).'):'';
  }catch(e){msg=e.status===401?'':why(e)}
  busy=false;render();
  if(again){again=false;syncNow()}
}
// a new key from Google (a pop-up: only from a tap)
async function ask(){
  msg='';render();
  try{key=await window.RSSync.calendarToken();keep(TOK,key);return true}
  catch(e){const c=e&&e.code||'';msg=/popup-closed|cancelled-popup/.test(c)?'':/popup-blocked/.test(c)?tr('The browser blocked Google\'s window. Allow pop-ups for this app and try again.'):tr('Google didn\'t give access ({m}).',{m:c||e.message||'?'});render();return false}
}
// connecting: Google's leave, then which of this person's calendars to keep the same
async function connect(){
  if(!(await ask()))return;
  msg=tr('Looking at your calendars…');render();
  try{cals=await listCalendars()}catch(e){msg=why(e);render();return}
  const mine=cals.find(c=>String(c.description||'').includes(MARK)),def=G&&cals.some(c=>c.id===G.cal)?G.cal:(cals.find(c=>c.primary)||mine||{id:NEW}).id;
  $('#gcPick').innerHTML=cals.map(c=>`<option value="${esc(c.id)}">${esc(c.summaryOverride||c.summary||c.id)}${c.primary?' '+esc(tr('(your main calendar)')):String(c.description||'').includes(MARK)?' '+esc(tr('(made by the app)')):''}</option>`).join('')
    +(mine?'':`<option value="${NEW}">${esc(tr('A new calendar called Casa'))}</option>`);
  $('#gcPick').value=def;msg='';render();$('#gcPick').focus();
}
async function use(){
  let id=$('#gcPick').value,c=cals&&cals.find(x=>x.id===id);
  try{if(id===NEW){msg=tr('Making the Casa calendar…');render();
      c=await api('POST','/calendars',{summary:'Casa',description:tr('The shared calendar of Receipt splitter: what you add here shows in the app, and the other way round.')+' ('+MARK+')',timeZone:TZ});id=c.id}}
  catch(e){msg=why(e);render();return}
  G={cal:id,main:!!(c&&c.primary),name:(c&&(c.summaryOverride||c.summary))||'Casa',email:key.email,map:(G&&G.cal===id&&G.map)||{},at:0,dirty:true};save();cals=null;msg='';
  await syncNow();
}

// ----- on screen: More (the switch) and Calendar (sync now, when Google needs asking again) -----
const when=t=>new Date(t).toLocaleTimeString(LOC,{hour:'2-digit',minute:'2-digit'});
export function render(){
  const sec=$('#gcal');if(!sec)return;sec.hidden=!can();
  const on=gcalOn(),pick=!!cals;
  $('#gcPickW').hidden=!pick;$('#gcBtns').hidden=pick;
  $('#gcOn').hidden=on;$('#gcNow').hidden=!on;$('#gcOff').hidden=!on;$('#gcNow').disabled=busy;
  $('#gcS').textContent=msg||(pick?'':!on?tr('Keep this calendar the same as one of your Google calendars, both ways: what either of you adds in one shows in the other, with Google\'s own reminders on time. Chores and documents show there too, to change in the app.')
    :tr('Kept the same as {c} ({e}).',{c:G.main?tr('your main calendar'):(G.name||'Casa'),e:G.email||'Google'})+' '+(G.at?tr('Last synced at {t}.',{t:when(G.at)}):'')+(fresh()?'':' '+tr('Google asks again every hour or so: tap Sync now.')));
  const bar=$('#gcBar');bar.hidden=!on||busy||fresh()||!(G.dirty||Date.now()-(G.at||0)>30*6e4);
}
$('#gcOn').onclick=()=>connect();
$('#gcUse').onclick=()=>use();
$('#gcCancel').onclick=()=>{cals=null;msg='';render();$('#gcOn').focus()};
$('#gcNow').onclick=$('#gcBarB').onclick=async()=>{if(!fresh()&&!(await ask()))return;syncNow()};
$('#gcOff').onclick=()=>{const n=G&&(G.main?tr('Your main calendar'):G.name);G=null;key=null;keep(KEY,null);keep(TOK,null);msg=tr('Disconnected. {c} stays as it is in Google; nothing more is sent to it.',{c:n||'Casa'});render()};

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
