// Two-way sync between the home hub's calendar and a Google Calendar ("Casa") in each person's Google
// account. Plain functions: what a hub thing looks like as a Google event and back, and what to do on
// each side, given both lists and what was last synced. The page side (js/ui/gcal.js) talks to Google.
//
// Each Google event the app writes carries extendedProperties.private {rs: the hub id, rsk: its kind,
// who}, so it is found again on any phone. `map` (kept on the phone, per Google calendar) holds for each
// hub id what was last synced: {g: Google's event id, s: the thing's signature then, u: Google's
// `updated` then}. Events change on both sides (the newer change wins); chores and documents are shown
// in Google but changed in the app only.
import {addDays, choreDue, ymd} from './calendar.js';
import {newRecord} from './hub.js';

const pad=n=>String(n).padStart(2,'0');
const KINDS=['event','chore','doc'];
// the day a chore or document shows on in Google ('' when it doesn't show)
const dayOf=r=>r.kind==='chore'?choreDue(r,ymd(new Date(r.created||Date.now()))):r.kind==='doc'?r.expires:r.date;
const wanted=r=>KINDS.includes(r.kind)&&!r.deleted&&!!r.title&&!!dayOf(r);
// what was synced of a thing: changes to anything else don't need sending
export const sig=r=>JSON.stringify(r.kind==='event'?[r.title,r.date,r.time,r.repeat,r.remind,r.note,r.who,!!r.deleted]:[r.kind,r.title,dayOf(r),!!r.deleted]);

// ----- a hub thing as a Google event -----
const MIN={at:0,'10m':10,'1h':60,'1d':1440};
const local=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
// how long an event lasts in Google (kept when the app changes it): minutes for a timed one, days for an all-day one
function span(g){
  if(!g||!g.start||!g.end)return null;
  if(g.start.date&&g.end.date)return {days:Math.max(1,Math.round((Date.parse(g.end.date)-Date.parse(g.start.date))/864e5))};
  if(g.start.dateTime&&g.end.dateTime)return {min:Math.max(5,Math.round((Date.parse(g.end.dateTime)-Date.parse(g.start.dateTime))/6e4))};
  return null;
}
// The whole Google event for a hub thing, starting from Google's copy when there is one (so what the app
// doesn't know, like attendees or colours, is kept). label(kind,title) names chores and documents.
export function toGoogle(r,g,tz,label=(k,t)=>t){
  const day=dayOf(r),s=span(g),priv={...((g&&g.extendedProperties&&g.extendedProperties.private)||{}),rs:r.id,rsk:r.kind};
  const e={...(g||{}),extendedProperties:{...((g&&g.extendedProperties)||{}),private:priv}};
  delete e.etag;delete e.updated;delete e.htmlLink;delete e.iCalUID;delete e.created;delete e.creator;delete e.organizer;delete e.sequence;
  if(r.kind==='event'){
    // what is the same as Google's copy stays written Google's way (a formatted description, a repeat
    // the app can't show exactly, a time zone, the calendar's own reminders): only what changed is rewritten
    const f=g&&g.start?fromGoogle(g):null,same=k=>!!f&&(f[k]??'')===(r[k]??'');
    e.summary=same('title')?g.summary:r.title;e.description=same('note')?(g.description||''):(r.note||'');priv.who=r.who||'';
    if(same('date')&&same('time')){e.start=g.start;e.end=g.end}
    else if(r.time){const [y,m,d]=day.split('-').map(Number),[h,mi]=r.time.split(':').map(Number),st=new Date(y,m-1,d,h,mi);
      e.start={dateTime:local(st),timeZone:tz};e.end={dateTime:local(new Date(st.getTime()+((s&&s.min)||60)*6e4)),timeZone:tz}}
    else{e.start={date:day};e.end={date:addDays(day,(s&&s.days)||1)}}
    e.recurrence=same('repeat')?(g.recurrence||[]):r.repeat?[`RRULE:FREQ=${{day:'DAILY',week:'WEEKLY',month:'MONTHLY',year:'YEARLY'}[r.repeat]}`]:[];
    e.reminders=f&&(same('remind')||(!('remind' in f)&&!r.remind))?(g.reminders||{useDefault:true})
      :{useDefault:false,overrides:r.remind?[{method:'popup',minutes:r.time?MIN[r.remind]:(r.remind==='1d'?900:0)}]:[]};
  }else{
    // a chore on its next due day, a document on the day it runs out: all day, not making anyone busy,
    // no reminder from Google (the app has its own)
    e.summary=label(r.kind,r.title);e.start={date:day};e.end={date:addDays(day,1)};e.transparency='transparent';
    e.recurrence=[];e.reminders={useDefault:false,overrides:[]};
  }
  return e;
}

// ----- a Google event as a hub event -----
const FREQ={DAILY:'day',WEEKLY:'week',MONTHLY:'month',YEARLY:'year'};
const text=s=>String(s||'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
// the fields of a hub event, from a Google event (in this phone's time). `remind` is left out when
// Google uses the calendar's own default (the app's stays as it is).
export function fromGoogle(g){
  const f={title:String(g.summary||'').trim().slice(0,120)||'(no title)',note:text(g.description).slice(0,2000)};
  if(g.start&&g.start.dateTime){const d=new Date(g.start.dateTime);f.date=ymd(d);f.time=`${pad(d.getHours())}:${pad(d.getMinutes())}`}
  else{f.date=(g.start&&g.start.date)||'';f.time=''}
  const rr=(g.recurrence||[]).find(x=>/^RRULE:/.test(x)),fq=rr&&(rr.match(/FREQ=(\w+)/)||[])[1];f.repeat=FREQ[fq]||'';
  const rem=g.reminders||{};
  if(!rem.useDefault){const ms=(rem.overrides||[]).filter(o=>o.method==='popup'||!o.method).map(o=>+o.minutes);
    if(!ms.length)f.remind='';
    else{const m=Math.min(...ms);f.remind=!f.time?(m>=600?'1d':'at'):m===0?'at':m<=10?'10m':m<=60?'1h':'1d'}}
  const p=(g.extendedProperties&&g.extendedProperties.private)||{};if(p.who==='a'||p.who==='b'||p.who==='')f.who=p.who;
  return f;
}
// whether a Google event says the same as a hub thing (nothing to send either way)
export const sameAs=(r,g,tz,label)=>{const a=toGoogle(r,g,tz,label);
  const k=e=>JSON.stringify([e.summary||'',text(e.description||''),e.start&&(e.start.date||e.start.dateTime&&local(new Date(e.start.dateTime))),e.recurrence||[],(e.reminders&&e.reminders.overrides||[]).map(o=>o.minutes),((e.extendedProperties||{}).private||{}).who||'']);
  return k(a)===k(g)};

// ----- what to do -----
// records: the hub's things; events: the Google calendar's (with deleted ones, status 'cancelled');
// map: what was synced last. Returns the work for each side:
//   insert [r]       new in Google
//   update [{r,g}]   Google's copy written over from the app
//   remove [g]       taken out of Google
//   pull [{r,g,f}]   the app's thing changed from Google (f: its fields; {deleted:true} when deleted there)
//   create [{g,f}]   a new event made in Google, to add to the app (then tag it in Google)
//   link [{r,g}]     the same on both sides: only remember it
//   forget [id]      nothing to remember any more
// from: the first day looked at ('' for all): events that ended before it are left as they are on both
// sides (Google is only asked for what is on or after it). An event organised by someone else (an
// invitation) can't be changed from here: Google's copy always wins.
export function planSync(records,events,map,tz,label,from=''){
  const out={insert:[],update:[],remove:[],pull:[],create:[],link:[],forget:[]};
  const old=r=>!!from&&r.kind==='event'&&!r.repeat&&r.date<from;
  const theirs=g=>!!(g&&g.organizer&&g.organizer.self===false);
  const byRs=new Map(),recs=new Map(records.filter(r=>KINDS.includes(r.kind)).map(r=>[r.id,r]));
  for(const g of events){if(g.recurringEventId)continue;   // one changed day of a repeating event: left to Google
    const p=(g.extendedProperties&&g.extendedProperties.private)||{};
    if(p.rs){const o=byRs.get(p.rs);if(!o||(o.status==='cancelled'&&g.status!=='cancelled'))byRs.set(p.rs,g);else if(g.status!=='cancelled')out.remove.push(g)}  // a second copy: removed
    else if(g.status!=='cancelled'&&(!g.eventType||g.eventType==='default')&&g.start)out.create.push({g,f:fromGoogle(g)})}
  for(const r of recs.values()){
    if(old(r)&&!byRs.has(r.id))continue;
    const g=byRs.get(r.id),live=g&&g.status!=='cancelled',m=map[r.id],rch=!m||sig(r)!==m.s,gch=!m||!g||g.updated!==m.u;
    if(wanted(r)){
      if(!live){
        // gone from Google: an event deleted there (and not changed here since) is deleted here too
        if(m&&r.kind==='event'&&!rch)out.pull.push({r,g,f:{deleted:true}});
        else out.insert.push(r);
      }else if(theirs(g)){if(gch)out.pull.push({r,g,f:fromGoogle(g)});else if(!m)out.link.push({r,g})}
      else if(r.kind!=='event'){if(rch||gch)out.update.push({r,g});else if(!m)out.link.push({r,g})}
      else if(!m){if(sameAs(r,g,tz,label))out.link.push({r,g});else if(Date.parse(g.updated||0)>(r.updated||0))out.pull.push({r,g,f:fromGoogle(g)});else out.update.push({r,g})}
      else if(rch&&gch){if(Date.parse(g.updated||0)>(r.updated||0))out.pull.push({r,g,f:fromGoogle(g)});else out.update.push({r,g})}
      else if(rch)out.update.push({r,g});
      else if(gch)out.pull.push({r,g,f:fromGoogle(g)});
    }else{
      // deleted here (or a chore or document no longer shown): out of Google, unless the event was
      // changed in Google after it was deleted here; then it comes back
      if(live&&theirs(g)){if(m)out.forget.push(r.id)}
      else if(live){if(r.kind==='event'&&r.deleted&&m&&gch&&Date.parse(g.updated||0)>((r.t&&r.t.deleted)||r.updated||0))out.pull.push({r,g,f:{...fromGoogle(g),deleted:false}});else out.remove.push(g)}
      if(m&&!live)out.forget.push(r.id);
    }
  }
  // tagged in Google but not known here: a chore or document left over is removed; an event is added
  for(const [id,g] of byRs)if(!recs.has(id)&&g.status!=='cancelled'){const p=g.extendedProperties.private;
    if(p.rsk==='event')out.create.push({g,f:fromGoogle(g),id});else out.remove.push(g)}
  return out;
}
// a new hub event from a Google one
export const recordFrom=(id,f,now,by)=>newRecord('event',id,now,by,f);
