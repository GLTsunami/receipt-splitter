// The calendar: dates as 'YYYY-MM-DD' text, when a repeating event falls, what is coming up across the
// hub (events, chores due, documents running out) and when to remind. Plain functions, local time.
import {liveOf} from './hub.js';

const pad=n=>String(n).padStart(2,'0');
export const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const parse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
export const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
// months later, on the same day, or the month's last day when it has no such day (31 Jan + 1 = 28/29 Feb)
export function addMonths(s,n){
  const [y,m,d]=s.split('-').map(Number),t=new Date(y,m-1+n,1),last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();
  return ymd(new Date(t.getFullYear(),t.getMonth(),Math.min(d,last)));
}
// days from a to b (b later: positive)
export const diffDays=(a,b)=>Math.round((Date.UTC(...b.split('-').map((v,i)=>i===1?v-1:+v))-Date.UTC(...a.split('-').map((v,i)=>i===1?v-1:+v)))/864e5);
// Monday of the week a day is in
export const monday=s=>addDays(s,-((parse(s).getDay()+6)%7));
// the 42 days drawn for a month (six weeks from the Monday on or before the 1st)
export const monthGrid=ym=>{const first=monday(ym+'-01');return Array.from({length:42},(_,i)=>addDays(first,i))};
export const after=(s,every,unit)=>unit==='month'?addMonths(s,every):addDays(s,unit==='week'?every*7:every);

// the days an event falls on between from and to (both included)
export function occurs(ev,from,to){
  if(!ev.date||ev.date>to)return [];
  if(!ev.repeat)return ev.date>=from?[ev.date]:[];
  const out=[];
  if(ev.repeat==='day'||ev.repeat==='week'){const step=ev.repeat==='day'?1:7;
    let k=Math.max(0,Math.ceil(diffDays(ev.date,from)/step));
    for(let d=addDays(ev.date,k*step);d<=to&&out.length<400;k++,d=addDays(ev.date,k*step))out.push(d);
  }else{const m=ev.repeat==='year'?12:1;
    const [fy,fm]=from.split('-').map(Number),[sy,sm]=ev.date.split('-').map(Number);
    let n=Math.max(0,Math.floor(((fy-sy)*12+(fm-sm))/m)-1);
    for(let d=addMonths(ev.date,n*m);d<=to&&out.length<400;n++,d=addMonths(ev.date,n*m))if(d>=from)out.push(d);
  }
  return out;
}

// ----- chores -----
// when a chore is next due: its interval after it was last done, else its first day
export const choreDue=(c,fallback)=>c.last?after(c.last,c.every,c.unit):(c.start||fallback);
// whose turn it is: the other one after each time when taking turns; '' when either of you
export const whoseTurn=c=>c.turn==='a'||c.turn==='b'?c.turn:c.turn==='alt'?(c.lastBy==='a'?'b':'a'):'';

// ----- documents -----
// how a document stands on a day: no end date, fine, running out soon (within its reminder), or run out
export function docState(d,today){
  if(!d.expires)return {state:'none'};
  const days=diffDays(today,d.expires);
  return {state:days<0?'expired':days===0||(d.remind>0&&days<=d.remind)?'soon':'ok',days};
}

// ----- what's coming up, across the hub -----
// Each: {date, time, kind:'event'|'chore'|'doc', id, title, who, late?}. A chore already late shows on
// today; a document shows on the day it runs out. In order of day and time.
export function agenda(list,from,to,today){
  const out=[];
  for(const e of liveOf(list,'event'))for(const d of occurs(e,from,to))out.push({date:d,time:e.time,kind:'event',id:e.id,title:e.title,who:e.who});
  for(const c of liveOf(list,'chore')){const due=choreDue(c,ymd(new Date(c.created||Date.now())));
    if(due<today&&today>=from&&today<=to)out.push({date:today,time:'',kind:'chore',id:c.id,title:c.title,who:whoseTurn(c),late:diffDays(due,today)});
    else if(due>=from&&due<=to)out.push({date:due,time:'',kind:'chore',id:c.id,title:c.title,who:whoseTurn(c)});}
  for(const d of liveOf(list,'doc'))if(d.expires&&d.expires>=from&&d.expires<=to)out.push({date:d.expires,time:'',kind:'doc',id:d.id,title:d.title,who:''});
  return out.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.time||'')<(b.time||'')?-1:(a.time||'')>(b.time||'')?1:0);
}

// ----- reminders -----
// The reminders due between two moments (ms), for one of you (me: 'a' or 'b'; '' shows everyone's).
// Each: {key, at, kind, id, title, date, time, days?}. The key is the same on every phone and each time,
// so a reminder already shown isn't shown again.
const at=(d,t)=>{const [y,m,dd]=d.split('-').map(Number),[h,mi]=(t||'09:00').split(':').map(Number);return new Date(y,m-1,dd,h,mi).getTime()};
const BEFORE={at:0,'10m':6e5,'1h':36e5,'1d':864e5};
export function reminders(list,from,to,me){
  const out=[],mine=w=>!w||!me||w===me,d0=addDays(ymd(new Date(from)),-1),d1=addDays(ymd(new Date(to)),2);
  for(const e of liveOf(list,'event'))if(e.remind&&mine(e.who))for(const d of occurs(e,d0,d1)){
    const w=at(d,e.time)-BEFORE[e.remind];if(w>from&&w<=to)out.push({key:`e:${e.id}:${d}`,at:w,kind:'event',id:e.id,title:e.title,date:d,time:e.time})}
  for(const c of liveOf(list,'chore'))if(c.remind&&mine(whoseTurn(c))){const due=choreDue(c,ymd(new Date(c.created||from))),w=at(due);
    if(w>from&&w<=to)out.push({key:`c:${c.id}:${due}`,at:w,kind:'chore',id:c.id,title:c.title,date:due})}
  for(const d of liveOf(list,'doc'))if(d.expires&&d.remind>0)for(const days of [d.remind,0]){
    const w=at(addDays(d.expires,-days));if(w>from&&w<=to)out.push({key:`d:${d.id}:${d.expires}:${days}`,at:w,kind:'doc',id:d.id,title:d.title,date:d.expires,days})}
  return out.sort((a,b)=>a.at-b.at);
}
