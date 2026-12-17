// Google Calendar sync engine: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toGoogle, fromGoogle, planSync, sig, sameAs} from '../js/engines/gcal.js';
import {newRecord, change} from '../js/engines/hub.js';

const TZ='Europe/Lisbon';
const ev=(id,f,t=1000)=>newRecord('event',id,t,'a',{title:'Dentist',date:'2026-12-18',...f});
const lbl=(k,t)=>(k==='chore'?'Chore: ':'Runs out: ')+t;
// a Google copy as Google would send it back
const G=(r,o={})=>({id:'g'+r.id,status:'confirmed',updated:'2026-12-17T10:00:00.000Z',...toGoogle(r,null,TZ,lbl),...o});

test('an event as Google writes it: timed, all day, repeats, reminders, tags', ()=>{
  const g=toGoogle(ev('e1',{time:'10:30',repeat:'week',remind:'1h',who:'b',note:'Bring the card'}),null,TZ);
  assert.equal(g.summary,'Dentist');assert.equal(g.description,'Bring the card');
  assert.deepEqual(g.start,{dateTime:'2026-12-18T10:30:00',timeZone:TZ});assert.deepEqual(g.end,{dateTime:'2026-12-18T11:30:00',timeZone:TZ});
  assert.deepEqual(g.recurrence,['RRULE:FREQ=WEEKLY']);assert.deepEqual(g.reminders,{useDefault:false,overrides:[{method:'popup',minutes:60}]});
  assert.deepEqual(g.extendedProperties.private,{rs:'e1',rsk:'event',who:'b'});
  const a=toGoogle(ev('e2',{remind:'1d'}),null,TZ);
  assert.deepEqual(a.start,{date:'2026-12-18'});assert.deepEqual(a.end,{date:'2026-12-19'});assert.equal(a.reminders.overrides[0].minutes,900);
  assert.deepEqual(a.recurrence,[]);
});

test('Google\'s own details are kept: length, other fields, other tags', ()=>{
  const old={id:'x',etag:'"1"',updated:'u',colorId:'5',attendees:[{email:'x@y.z'}],start:{dateTime:'2026-12-18T10:00:00Z'},end:{dateTime:'2026-12-18T12:30:00Z'},extendedProperties:{private:{mine:'1'},shared:{s:'1'}}};
  const g=toGoogle(ev('e1',{time:'09:00'}),old,TZ);
  assert.equal(g.colorId,'5');assert.equal(g.attendees.length,1);assert.equal(g.etag,undefined);assert.equal(g.updated,undefined);
  assert.equal(g.end.dateTime,'2026-12-18T11:30:00');
  assert.deepEqual(g.extendedProperties,{private:{mine:'1',rs:'e1',rsk:'event',who:''},shared:{s:'1'}});
  const day=toGoogle(ev('e1',{}),{start:{date:'2026-12-01'},end:{date:'2026-12-04'}},TZ);assert.equal(day.end.date,'2026-12-21');
});

test('chores and documents show all day, by name, without reminders', ()=>{
  const c=newRecord('chore','c1',1000,'a',{title:'Bins',start:'2026-12-20'});
  const g=toGoogle(c,null,TZ,lbl);
  assert.equal(g.summary,'Chore: Bins');assert.deepEqual(g.start,{date:'2026-12-20'});assert.equal(g.transparency,'transparent');assert.deepEqual(g.reminders.overrides,[]);
  const d=toGoogle(newRecord('doc','d1',1000,'a',{title:'Passport',expires:'2027-03-01'}),null,TZ,lbl);
  assert.equal(d.summary,'Runs out: Passport');assert.equal(d.start.date,'2027-03-01');
});

test('a Google event as a hub event', ()=>{
  const f=fromGoogle({summary:' Lunch with Ana ',description:'Table <b>4</b><br>Rua X &amp; Y',start:{dateTime:new Date(2026,11,19,13,15).toISOString()},end:{},
    recurrence:['EXDATE:x','RRULE:FREQ=MONTHLY;BYMONTHDAY=19'],reminders:{useDefault:false,overrides:[{method:'email',minutes:5},{method:'popup',minutes:30},{method:'popup',minutes:1440}]},extendedProperties:{private:{who:'a'}}});
  assert.deepEqual(f,{title:'Lunch with Ana',note:'Table 4\nRua X & Y',date:'2026-12-19',time:'13:15',repeat:'month',remind:'1h',who:'a'});
  const a=fromGoogle({start:{date:'2026-12-25'},reminders:{useDefault:true}});
  assert.equal(a.title,'(no title)');assert.equal(a.time,'');assert.equal(a.repeat,'');assert.equal('remind' in a,false);assert.equal('who' in a,false);
  assert.equal(fromGoogle({start:{date:'2026-12-25'},reminders:{useDefault:false,overrides:[]}}).remind,'');
  assert.equal(fromGoogle({start:{date:'2026-12-25'},reminders:{overrides:[{method:'popup',minutes:900}]}}).remind,'1d');
  // there and back: the same
  const r=ev('e1',{time:'10:30',repeat:'year',remind:'10m',who:'b',note:'x'});
  const back=fromGoogle({...toGoogle(r,null,TZ),start:{dateTime:new Date(2026,11,18,10,30).toISOString()}});
  for(const k of ['title','date','time','repeat','remind','note','who'])assert.equal(back[k],r[k],k);
  assert.ok(sameAs(r,G(r),TZ));assert.ok(!sameAs(change(r,{title:'Doctor'},5),G(r),TZ));
});

test('first sync: new things go up, Google\'s own come in, the same are only remembered', ()=>{
  const a=ev('a1'),b=ev('b1',{title:'Gym'}),c=newRecord('chore','c1',1,'a',{title:'Bins',start:'2026-12-20'}),m=newRecord('meal','m1',1,'a',{date:'2026-12-18',title:'Soup'});
  const docNoDay=newRecord('doc','d1',1,'a',{title:'Manual'});
  const mine={id:'gx',status:'confirmed',updated:'2026-12-17T10:00:00Z',summary:'Party',start:{date:'2026-12-31'}};
  const p=planSync([a,b,c,m,docNoDay],[G(b),mine,{id:'bd',status:'confirmed',eventType:'birthday',summary:'B',start:{date:'2026-01-01'}}],{},TZ,lbl);
  assert.deepEqual(p.insert.map(r=>r.id),['a1','c1']);
  assert.deepEqual(p.link.map(x=>x.r.id),['b1']);
  assert.deepEqual(p.create.map(x=>x.f.title),['Party']);
  assert.equal(p.update.length+p.remove.length+p.pull.length,0);
});

const synced=rs=>Object.fromEntries(rs.map(r=>[r.id,{g:'g'+r.id,s:sig(r),u:'2026-12-17T10:00:00.000Z'}]));
test('later: a change on one side goes to the other', ()=>{
  const a=ev('a1'),b=ev('b1',{title:'Gym'}),map=synced([a,b]);
  assert.deepEqual(planSync([a,b],[G(a),G(b)],map,TZ),{insert:[],update:[],remove:[],pull:[],create:[],link:[],forget:[]});
  const a2=change(a,{title:'Doctor'},Date.parse('2026-12-17T11:00:00Z'),'a');
  const gb={...G(b),summary:'Swimming',updated:'2026-12-17T12:00:00.000Z'};
  const p=planSync([a2,b],[G(a),gb],map,TZ);
  assert.deepEqual(p.update.map(x=>x.r.title),['Doctor']);
  assert.deepEqual(p.pull.map(x=>x.f.title),['Swimming']);
  // both changed: the later wins
  const g2={...G(a),summary:'Optician',updated:'2026-12-17T10:30:00.000Z'};
  assert.equal(planSync([a2],[g2],map,TZ).update.length,1);
  assert.equal(planSync([a2],[{...g2,updated:'2026-12-17T11:30:00.000Z'}],map,TZ).pull[0].f.title,'Optician');
});

test('deleting on either side', ()=>{
  const a=ev('a1'),map=synced([a]);
  // deleted in Google, unchanged here: deleted here
  let p=planSync([a],[{...G(a),status:'cancelled',updated:'2026-12-17T12:00:00Z'}],map,TZ);
  assert.deepEqual(p.pull.map(x=>x.f),[{deleted:true}]);
  // ... but changed here since: it goes back up
  p=planSync([change(a,{title:'Doctor'},5e12)],[{...G(a),status:'cancelled'}],map,TZ);assert.equal(p.insert.length,1);
  // deleted here: out of Google
  const d=change(a,{deleted:true},Date.parse('2026-12-17T11:00:00Z'));
  p=planSync([d],[G(a)],map,TZ);assert.deepEqual(p.remove.map(g=>g.id),['ga1']);
  // ... unless changed in Google after that: it comes back
  p=planSync([d],[{...G(a),summary:'Moved',updated:'2026-12-17T12:00:00Z'}],map,TZ);assert.deepEqual(p.pull.map(x=>[x.f.title,x.f.deleted]),[['Moved',false]]);
  // both gone: forgotten
  p=planSync([d],[{...G(a),status:'cancelled'}],map,TZ);assert.deepEqual(p.forget,['a1']);
});

test('chores and documents: the app decides; leftovers and copies are cleared', ()=>{
  const c=newRecord('chore','c1',1,'a',{title:'Bins',start:'2026-12-20'}),map=synced([c]);
  // changed in Google: written over again
  assert.equal(planSync([c],[{...G(c,{}),summary:'Bins!',updated:'2026-12-17T12:00:00Z'}],map,TZ,lbl).update.length,1);
  // done in the app: moves to its next day
  const done=change(c,{last:'2026-12-20',lastBy:'a'},5);assert.equal(planSync([done],[G(c)],map,TZ,lbl).update.length,1);
  // deleted in Google: shown again
  assert.equal(planSync([c],[{...G(c),status:'cancelled'}],map,TZ,lbl).insert.length,1);
  // a chore Google has that the app doesn't: removed; an event: added back
  const old={...G(c),id:'gold',extendedProperties:{private:{rs:'zz',rsk:'chore'}}},ev2={...G(ev('q1')),id:'gq'};
  const p=planSync([],[old,ev2],{},TZ,lbl);assert.deepEqual(p.remove.map(g=>g.id),['gold']);assert.deepEqual(p.create.map(x=>x.id),['q1']);
  // two Google copies of one thing: one stays
  const a=ev('a1');assert.deepEqual(planSync([a],[G(a),{...G(a),id:'dup'}],synced([a]),TZ).remove.map(g=>g.id),['dup']);
  // one changed day of a repeating event is left alone
  assert.equal(planSync([],[{id:'i',recurringEventId:'r',status:'confirmed',start:{date:'2026-12-01'},summary:'x'}],{},TZ).create.length,0);
});

test('what didn\'t change stays as Google wrote it', ()=>{
  const g={id:'x',updated:'u',summary:'Yoga',description:'<b>Bring</b> a mat',start:{dateTime:'2026-12-18T09:00:00+00:00',timeZone:'Europe/London'},end:{dateTime:'2026-12-18T10:15:00+00:00',timeZone:'Europe/London'},
    recurrence:['RRULE:FREQ=WEEKLY;BYDAY=MO,TH'],reminders:{useDefault:true}};
  const f=fromGoogle(g),r=newRecord('event','e1',1,'a',f);
  const same=toGoogle(r,g,TZ);
  assert.equal(same.description,'<b>Bring</b> a mat');assert.deepEqual(same.start,g.start);assert.deepEqual(same.recurrence,g.recurrence);assert.deepEqual(same.reminders,{useDefault:true});
  assert.ok(sameAs(r,g,TZ));
  // only the title changed in the app: only the title is rewritten
  const t=toGoogle(change(r,{title:'Pilates'},5),g,TZ);
  assert.equal(t.summary,'Pilates');assert.deepEqual(t.recurrence,g.recurrence);assert.equal(t.description,g.description);
  // the repeat changed in the app: written the app's way
  assert.deepEqual(toGoogle(change(r,{repeat:'month'},5),g,TZ).recurrence,['RRULE:FREQ=MONTHLY']);
  assert.deepEqual(toGoogle(change(r,{remind:'10m'},5),g,TZ).reminders,{useDefault:false,overrides:[{method:'popup',minutes:10}]});
});

test('an invitation from someone else: Google\'s copy always wins', ()=>{
  const a=ev('a1'),g={...G(a),organizer:{email:'boss@x.y',self:false}},map=synced([a]);
  const a2=change(a,{title:'Mine now'},5e12);
  let p=planSync([a2],[g],map,TZ);assert.equal(p.update.length,0);assert.equal(p.pull.length,0);
  p=planSync([a2],[{...g,summary:'Moved',updated:'2026-12-17T12:00:00Z'}],map,TZ);assert.equal(p.pull[0].f.title,'Moved');
  p=planSync([change(a,{deleted:true},5e12)],[g],map,TZ);assert.equal(p.remove.length,0);assert.deepEqual(p.forget,['a1']);
});

test('only from a day on: older events are left alone on both sides', ()=>{
  const oldOne=ev('o1',{date:'2026-09-01'}),oldRep=ev('o2',{date:'2026-09-01',repeat:'week'}),cur=ev('c1',{date:'2026-12-20'});
  const map=synced([oldOne,oldRep,cur]);
  const p=planSync([oldOne,oldRep,cur],[G(oldRep),G(cur)],map,TZ,undefined,'2026-10-18');
  assert.deepEqual(p,{insert:[],update:[],remove:[],pull:[],create:[],link:[],forget:[]});
  assert.deepEqual(planSync([ev('n1',{date:'2026-09-01'})],[],{},TZ,undefined,'2026-10-18').insert,[]);
});
