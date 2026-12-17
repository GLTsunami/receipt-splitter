// Reminders for the home hub: events with a reminder, chores due (for whoever's turn it is) and documents
// running out. Shown as phone notifications once they're allowed, while the app is open; and, on an
// installed app whose phone allows it, now and then while it is closed (sw.js reads the week's list kept
// here). Without notifications, a reminder that comes due while the app is open shows as a message.
import {addDays, parse, reminders} from '../engines/calendar.js';
import {tr} from '../lang.js';
import {HUB} from '../state.js';
import {toast} from './feedback.js';
import {gcalOn} from './gcal.js';
import {onHub, whenText} from './hub.js';
// with Google Calendar connected, Google reminds of events itself (on time, even with the app closed)
const mine=()=>gcalOn()?HUB.list.filter(r=>r.kind!=='event'):HUB.list;
import {me} from './notes.js';
import {$, today} from '../util.js';

const CACHE='receipt-splitter-reminders',LASTK='receipt-splitter-reminded';
const can=()=>'Notification' in window&&'serviceWorker' in navigator&&'caches' in window;
const allowed=()=>can()&&Notification.permission==='granted';
// what a reminder says, and the page a tap opens
function textOf(x){
  const t=today();
  if(x.kind==='event')return {title:x.title,body:x.time?tr('{d} at {t}',{d:whenText(x.date,t),t:x.time}):whenText(x.date,t),url:'./#calendar'};
  if(x.kind==='chore')return {title:x.title,body:tr('Chore due {d}',{d:whenText(x.date,t).toLowerCase()}),url:'./#chores'};
  return {title:x.title,body:x.days>0?tr.n(x.days,'Runs out in {n} day','Runs out in {n} days'):tr('Runs out today'),url:'./#docs'};
}
async function shownKeys(){try{const r=await (await caches.open(CACHE)).match('shown');return new Set(r?await r.json():[])}catch(e){return new Set()}}
const keepShown=async s=>{try{await (await caches.open(CACHE)).put('shown',new Response(JSON.stringify([...s].slice(-300))))}catch(e){}};

// the reminders that came due since the last look (at most a day and a half back), each shown once
let last=0;try{last=+localStorage.getItem(LASTK)||0}catch(e){}
if(!last)last=Date.now();
let checking=false;
async function check(){
  if(checking)return;checking=true;
  try{const now=Date.now(),due=reminders(mine(),Math.max(last,now-36*36e5),now,me());
    last=now;try{localStorage.setItem(LASTK,String(now))}catch(e){}
    if(due.length){const shown=can()?await shownKeys():new Set();
      for(const x of due){if(shown.has(x.key))continue;shown.add(x.key);const m=textOf(x);
        if(allowed()){try{const reg=await navigator.serviceWorker.ready;await reg.showNotification(m.title,{body:m.body,tag:x.key,data:{url:m.url},icon:'icon-192.png'})}catch(e){toast(m.title+': '+m.body,false)}}
        else toast(m.title+': '+m.body,false)}
      if(can())await keepShown(shown)}
  }catch(e){}
  checking=false;
}
// the next week's reminders, for sw.js to show while the app is closed
let schedT=null;
function schedule(){clearTimeout(schedT);schedT=setTimeout(async()=>{if(!can())return;
  const now=Date.now(),L=reminders(mine(),now,parse(addDays(today(),8)).getTime(),me()).map(x=>({key:x.key,at:x.at,...textOf(x)}));
  try{await (await caches.open(CACHE)).put('schedule',new Response(JSON.stringify(L)))}catch(e){}},500)}
async function background(){
  try{const reg=await navigator.serviceWorker.ready;if(!reg.periodicSync)return;
    const p=await navigator.permissions.query({name:'periodic-background-sync'}).catch(()=>null);
    if(p&&p.state==='granted')await reg.periodicSync.register('reminders',{minInterval:6*36e5})}catch(e){}
}

// ----- the switch, on the More page -----
export function renderRem(){
  const b=$('#remOn'),s=$('#remS');
  if(!can()){s.textContent=tr('This browser can\'t show reminders as notifications. They show as a message while the app is open, and everything is on the calendar.');b.hidden=true;return}
  const p=Notification.permission;b.hidden=p!=='default';
  s.textContent=p==='granted'?tr('Reminders are on. They come while the app is open, and on an installed app now and then while it is closed, so the time can be a little late.')
    :p==='denied'?tr('Notifications are blocked for this app. Allow them in the browser\'s site settings to get reminders.')
    :tr('Get a notification for events with a reminder, chores on your turn and documents about to run out.');
}
$('#remOn').onclick=async()=>{try{await Notification.requestPermission()}catch(e){}renderRem();if(allowed()){background();schedule();check()}};

export function startReminders(){
  renderRem();schedule();if(allowed())background();
  setTimeout(check,2500);setInterval(check,60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  onHub(schedule);
}
