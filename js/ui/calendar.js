// The Calendar page (a month, the chosen day, what's coming up) and the "This week" card on Home: events,
// chores due and documents running out, from the whole home hub. A tap opens the thing.
import {addDays, agenda, monthGrid, parse} from '../engines/calendar.js';
import {LOC, tr} from '../lang.js';
import {HUB, nm} from '../state.js';
import {openChore, turnText} from './chores.js';
import {kindName, openDoc} from './docs.js';
import {openEvent} from './event.js';
import {fmtDay, hubById, onHub, whenText} from './hub.js';
import {$, esc, today} from '../util.js';

// one line of the agenda: when, what, and a word on it
function row(x,t,withDay){
  const r=hubById(x.id);if(!r)return '';
  const when=x.kind==='event'?(x.time||tr('All day')):x.kind==='chore'?tr('Chore'):tr('Document');
  const sub=x.kind==='event'?(x.who?nm(x.who):''):x.kind==='chore'?(x.late?tr.n(x.late,'{n} day late','{n} days late')+' · ':'')+turnText(r):tr('{k} runs out',{k:kindName(r.cat)});
  return `<li><button type="button" class="agr k-${x.kind}${x.late?' late':''}" data-k="${x.kind}" data-id="${esc(x.id)}"><span class="agw">${withDay?`<b>${esc(whenText(x.date,t))}</b>`:''}<span>${esc(when)}</span></span><span class="agm"><b>${esc(x.title)}</b>${sub?`<small>${esc(sub)}</small>`:''}</span></button></li>`;
}
const open=b=>{const id=b.dataset.id;if(b.dataset.k==='event')openEvent(id);else if(b.dataset.k==='chore')openChore(id);else openDoc(id)};
for(const id of ['#calDay','#calUp','#hWeek'])$(id).onclick=e=>{const b=e.target.closest('[data-k]');if(b)open(b)};

// ----- Home: this week -----
export function renderWeek(){
  const t=today(),A=agenda(HUB.list,t,addDays(t,6),t),shown=A.slice(0,6);
  $('#hWeek').innerHTML=shown.map(x=>row(x,t,true)).join('')+(A.length>shown.length?`<li class="more"><a href="#calendar">${esc(tr('and {n} more',{n:A.length-shown.length}))}</a></li>`:'')
    ||`<li class="empty">${tr('Nothing planned this week. Add events, chores and meals from More.')}</li>`;
}

// ----- the Calendar page -----
let month=today().slice(0,7),day=today();
const WD=Array.from({length:7},(_,i)=>parse(addDays('2026-12-14',i)).toLocaleDateString(LOC,{weekday:'short'}));
export function renderCalendar(){
  const t=today(),G=monthGrid(month),A=agenda(HUB.list,G[0],G[41],t),by=new Map();
  for(const x of A){if(!by.has(x.date))by.set(x.date,[]);by.get(x.date).push(x)}
  $('#calM').textContent=parse(month+'-01').toLocaleDateString(LOC,{month:'long',year:'numeric'});
  $('#calWd').innerHTML=WD.map(w=>`<span>${esc(w)}</span>`).join('');
  $('#calG').innerHTML=G.map(d=>{const L=by.get(d)||[],n=L.length;
    const name=fmtDay(d)+(d===t?', '+tr('today'):'')+(n?', '+tr.n(n,'{n} thing','{n} things'):'');
    return `<button type="button" class="cday${d.slice(0,7)!==month?' out':''}${d===t?' now':''}" data-day="${d}" tabindex="${d===day?0:-1}" aria-pressed="${d===day}" aria-label="${esc(name)}"><span>${+d.slice(8)}</span>${n?`<i>${L.slice(0,3).map(x=>`<b class="k-${x.kind}"></b>`).join('')}</i>`:''}</button>`}).join('');
  $('#calToday').hidden=month===t.slice(0,7)&&day===t;
  // the chosen day
  $('#calDayH').textContent=day===t?tr('Today'):fmtDay(day);
  const D=agenda(HUB.list,day,day,t);
  $('#calDay').innerHTML=D.map(x=>row(x,t,false)).join('')||`<li class="empty">${tr('Nothing on this day.')}</li>`;
  // the next month
  const U=agenda(HUB.list,t,addDays(t,30),t).slice(0,15);
  $('#calUp').innerHTML=U.map(x=>row(x,t,true)).join('')||`<li class="empty">${tr('Nothing in the next 30 days.')}</li>`;
}
const pick=d=>{day=d;month=d.slice(0,7);renderCalendar();const b=document.querySelector(`#calG [data-day="${d}"]`);if(b)b.focus()};
$('#calG').onclick=e=>{const b=e.target.closest('[data-day]');if(b)pick(b.dataset.day)};
// one stop for the keyboard in the month (the chosen day); arrow keys move it; Home and End go to the week's ends
$('#calG').addEventListener('keydown',e=>{const k={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
  if(k){e.preventDefault();pick(addDays(day,k))}
  else if(e.key==='Home'||e.key==='End'){e.preventDefault();const w=(parse(day).getDay()+6)%7;pick(addDays(day,e.key==='Home'?-w:6-w))}});
const shift=n=>{const [y,m]=month.split('-').map(Number),d=new Date(y,m-1+n,1);month=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  day=month===today().slice(0,7)?today():month+'-01';renderCalendar()};
$('#calPrev').onclick=()=>shift(-1);$('#calNext').onclick=()=>shift(1);
$('#calToday').onclick=()=>{pick(today())};
$('#calNew').onclick=()=>openEvent(null,day);
$('#calAddDay').onclick=()=>openEvent(null,day);
onHub(renderCalendar);onHub(renderWeek);
