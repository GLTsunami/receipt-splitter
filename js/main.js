// Starts the app: offline install, the first drawing of each page, the tour, monthly expenses and
// a file shared into the app. Loaded as a module by index.html; sync.js loads after it.
import {tr} from './lang.js';
import {S, TOUR} from './state.js';
import {renderAccount} from './ui/account.js';
import {runRepeats} from './ui/expenses.js';
import {showErr, toast} from './ui/feedback.js';
import './ui/find.js';
import './ui/calendar.js';
import './ui/docs.js';
import {startGcal} from './ui/gcal.js';
import {renderHub} from './ui/hub.js';
import {later} from './ui/later.js';
import './ui/meals.js';
import './ui/more.js';
import {renderNotes} from './ui/notes.js';
import {startReminders} from './ui/reminders.js';
import {route} from './ui/router.js';
import {handle, renderAll, sig} from './ui/split.js';
import {translatePage} from './ui/translate.js';
import {$} from './util.js';

// the page's own text in the chosen language, before anything is drawn
translatePage();

// ---------- offline install ----------
const off=$('#off');
if('serviceWorker' in navigator&&location.protocol!=='file:'){
  navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{off.textContent=tr('Saved for offline use: works with no internet.')}).catch(()=>{off.textContent=tr('Offline saving isn\'t available in this browser.')});
  // A new version finished downloading. Everything is saved as you go, so switch to it straight away
  // unless something is in progress (a form open, a receipt being read); then offer a button.
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data!=='updated')return;
    const busy=document.querySelector('dialog[open]')||$('#busy').classList.contains('on');
    const last=+sessionStorage.getItem('rs-reloaded')||0;
    if(!busy&&Date.now()-last>30000){sessionStorage.setItem('rs-reloaded',Date.now());location.reload()}
    else toast(tr('A new version of the app is ready.'),()=>location.reload(),tr('Reload'))});
}else off.textContent=location.protocol==='file:'?tr('Opened as a file, so some parts may not work. Open it from its web address to install it.'):'';

// a receipt saved before receipts could be told apart: take it as it is now
if(S.receipt.savedId&&!S.receipt.base)S.receipt.base=sig();
renderAll();
renderNotes();
// the home hub's pages (calendar, chores, meals, documents), drawn again when the app comes back on a new day
renderHub();
let hubDay=new Date().toDateString();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&new Date().toDateString()!==hubDay){hubDay=new Date().toDateString();renderHub()}});
startReminders();
startGcal();
route();
renderAccount();
// the very first time, show what the app does
// (the tour and the names window load only when needed: names still the defaults means not asked yet)
try{if(/^#join-/.test(location.hash))localStorage.setItem(TOUR,'1');     // someone joining with an invite: no tour
  if(!localStorage.getItem(TOUR))later.welcome().then(m=>m.openTour());
  else if(S.names.a==='Me'&&S.names.b==='Partner')later.welcome().then(m=>{if(m.needNames())setTimeout(()=>{if(m.needNames()&&!document.querySelector('dialog[open]'))m.openNames()},900)})}catch(e){}
// monthly expenses due since the app was last open; a file shared to the app from another one
runRepeats();
(async()=>{if(location.hash!=='#split-shared'||!('caches' in window))return;
  history.replaceState(null,'',location.pathname+'#split');
  try{const c=await caches.open('receipt-splitter-shared'),ks=await c.keys(),files=[];
    for(const k of ks){const r=await c.match(k);if(!r)continue;files.push(new File([await r.blob()],decodeURIComponent(r.headers.get('x-name')||'receipt'),{type:r.headers.get('content-type')||''}));await c.delete(k)}
    if(files.length)handle(files);else showErr(tr('The shared file didn\'t come through. Try choosing it here instead.'))}catch(e){}})();
