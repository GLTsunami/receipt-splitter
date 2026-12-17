// Home hub engines (records, calendar, chores, documents, shopping, meals): npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newRecord, change, mergeRecord, mergeHub, cleanRecord, sameRecord, liveOf} from '../js/engines/hub.js';
import {addDays, addMonths, diffDays, monday, monthGrid, occurs, choreDue, whoseTurn, docState, agenda, reminders, after} from '../js/engines/calendar.js';
import {matchShopping, tickOff, shoppingList, addMissing, mealId, weekOf, ingredientsOf, daysIngredients, pastMeals, bought} from '../js/engines/shopping.js';
import {newNote, visibleItems} from '../js/engines/notes.js';

test('a record: made with defaults, changed field by field', ()=>{
  const r=newRecord('event','e1',10,'a',{title:'Dentist',date:'2026-12-20',time:'25:00',repeat:'often'});
  assert.equal(r.time,'');assert.equal(r.repeat,'');assert.equal(r.who,'');assert.equal(r.by,'a');
  assert.equal(change(r,{title:'Dentist'},20,'b'),r);                 // nothing really changed
  const x=change(r,{time:'09:30',nope:1},20,'b');
  assert.equal(x.time,'09:30');assert.equal(x.t.time,20);assert.equal(x.t.title,10);assert.equal(x.by,'b');assert.equal(x.updated,20);
  assert.equal(x.nope,undefined);
  assert.equal(change(x,{deleted:1},30).deleted,true);
});

test('two phones change different fields of one thing: both kept', ()=>{
  const r=newRecord('chore','c1',10,'a',{title:'Bins',every:1,unit:'week'});
  const a=change(r,{title:'Take the bins out'},20,'a'),b=change(r,{every:2},25,'b');
  const m=mergeRecord(a,b);
  assert.equal(m.title,'Take the bins out');assert.equal(m.every,2);assert.equal(m.by,'b');
  assert.ok(sameRecord(mergeRecord(b,a),m));
  const res=mergeHub([a],[b],true);
  assert.equal(res.list.length,1);assert.equal(res.push.length,1);assert.ok(res.changed);
  assert.deepEqual(mergeHub([m],[m],true).push,[]);
  assert.equal(mergeHub([a],[],true).push.length,1);assert.equal(mergeHub([a],[],false).push.length,0);
});

test('things from outside are checked', ()=>{
  assert.equal(cleanRecord({id:'x',kind:'spaceship'}),null);
  assert.equal(cleanRecord({kind:'meal'}),null);
  const d=cleanRecord({id:'d1',kind:'doc',title:'Fridge'.repeat(40),cat:'?',expires:'soon',remind:'7',pics:[{id:'p1',w:10},{bad:1}],by:'z',t:{title:3}});
  assert.equal(d.title.length,120);assert.equal(d.cat,'other');assert.equal(d.expires,'');assert.equal(d.remind,7);
  assert.deepEqual(d.pics,[{id:'p1',w:10,h:0}]);assert.equal(d.by,undefined);assert.equal(d.t.title,3);assert.equal(d.t.note,0);
  assert.equal(cleanRecord({id:'d2',kind:'doc'}).remind,30);
  assert.equal(liveOf([d,{...d,id:'d3',deleted:true}],'doc').length,1);
});

test('dates: days and months added, weeks, a month drawn', ()=>{
  assert.equal(addDays('2026-12-30',3),'2027-01-02');
  assert.equal(addMonths('2027-01-31',1),'2027-02-28');
  assert.equal(addMonths('2028-01-31',1),'2028-02-29');
  assert.equal(addMonths('2026-11-15',2),'2027-01-15');
  assert.equal(diffDays('2026-12-17','2027-01-01'),15);assert.equal(diffDays('2026-03-28','2026-03-30'),2);
  assert.equal(monday('2026-12-17'),'2026-12-14');assert.equal(monday('2026-12-14'),'2026-12-14');assert.equal(monday('2026-12-20'),'2026-12-14');
  const g=monthGrid('2026-12');assert.equal(g.length,42);assert.equal(g[0],'2026-11-30');assert.ok(g.includes('2026-12-31'));
  assert.equal(after('2026-12-17',2,'week'),'2026-12-31');
});

test('a repeating event falls on the right days', ()=>{
  const ev=(date,repeat)=>({date,repeat});
  assert.deepEqual(occurs(ev('2026-12-20',''),'2026-12-01','2026-12-31'),['2026-12-20']);
  assert.deepEqual(occurs(ev('2026-11-20',''),'2026-12-01','2026-12-31'),[]);
  assert.deepEqual(occurs(ev('2026-12-01','week'),'2026-12-10','2026-12-31'),['2026-12-15','2026-12-22','2026-12-29']);
  assert.deepEqual(occurs(ev('2026-01-31','month'),'2026-02-01','2026-04-30'),['2026-02-28','2026-03-31','2026-04-30']);
  assert.deepEqual(occurs(ev('2020-02-29','year'),'2027-01-01','2028-12-31'),['2027-02-28','2028-02-29']);
  assert.deepEqual(occurs(ev('2026-12-30','day'),'2026-12-01','2027-01-01'),['2026-12-30','2026-12-31','2027-01-01']);
  assert.deepEqual(occurs(ev('2027-01-05','week'),'2026-12-01','2026-12-31'),[]);
});

test('chores: when next due, and whose turn', ()=>{
  const c={every:1,unit:'week',turn:'alt',start:'2026-12-10',last:'',lastBy:''};
  assert.equal(choreDue(c,'2026-01-01'),'2026-12-10');assert.equal(whoseTurn(c),'a');
  const d={...c,last:'2026-12-15',lastBy:'a'};
  assert.equal(choreDue(d),'2026-12-22');assert.equal(whoseTurn(d),'b');assert.equal(whoseTurn({...d,lastBy:'b'}),'a');
  assert.equal(whoseTurn({...d,turn:'any'}),'');assert.equal(whoseTurn({...d,turn:'b'}),'b');
  assert.equal(choreDue({...d,every:1,unit:'month',last:'2026-01-31'}),'2026-02-28');
});

test('documents: fine, running out soon, run out', ()=>{
  assert.deepEqual(docState({expires:''},'2026-12-17'),{state:'none'});
  assert.equal(docState({expires:'2027-03-01',remind:30},'2026-12-17').state,'ok');
  assert.equal(docState({expires:'2027-01-10',remind:30},'2026-12-17').state,'soon');
  assert.equal(docState({expires:'2026-12-17',remind:0},'2026-12-17').state,'soon');
  const x=docState({expires:'2026-12-01',remind:30},'2026-12-17');assert.equal(x.state,'expired');assert.equal(x.days,-16);
});

const mk=(kind,id,f)=>newRecord(kind,id,1,'a',f);
test('coming up: events, chores due (late ones today) and documents, in order', ()=>{
  const list=[mk('event','e1',{title:'Gym',date:'2026-12-14',repeat:'week',time:'19:00'}),mk('event','e2',{title:'Dinner',date:'2026-12-18',time:'08:00'}),
    mk('chore','c1',{title:'Bins',start:'2026-12-10'}),mk('doc','d1',{title:'Passport',expires:'2026-12-20'}),{...mk('event','e3',{title:'Gone',date:'2026-12-18'}),deleted:true}];
  const a=agenda(list,'2026-12-17','2026-12-23','2026-12-17');
  assert.deepEqual(a.map(x=>[x.date,x.title]),[['2026-12-17','Bins'],['2026-12-18','Dinner'],['2026-12-20','Passport'],['2026-12-21','Gym']]);
  assert.equal(a[0].late,7);assert.equal(a[0].who,'a');
});

test('reminders: when each is due, for whom, the same key every time', ()=>{
  const T=(d,h=0,m=0)=>{const [y,mo,dd]=d.split('-').map(Number);return new Date(y,mo-1,dd,h,m).getTime()};
  const list=[mk('event','e1',{title:'Dentist',date:'2026-12-18',time:'10:00',remind:'1h',who:'b'}),mk('event','e2',{title:'Bday',date:'2026-12-18',remind:'1d',repeat:'year'}),
    mk('event','e3',{title:'Quiet',date:'2026-12-18'}),mk('chore','c1',{title:'Bins',start:'2026-12-18',remind:true,turn:'a'}),mk('doc','d1',{title:'Card',expires:'2027-01-17',remind:30})];
  const r=reminders(list,T('2026-12-17'),T('2026-12-18',23),'');
  assert.deepEqual(r.map(x=>x.key),['e:e2:2026-12-18','e:e1:2026-12-18','c:c1:2026-12-18','d:d1:2027-01-17:30']);
  assert.equal(r[1].at,T('2026-12-18',9));assert.equal(r[0].at,T('2026-12-17',9));assert.equal(r[3].at,T('2026-12-18',9));
  assert.deepEqual(reminders(list,T('2026-12-17'),T('2026-12-18',23),'a').map(x=>x.id),['e2','c1','d1']);   // the dentist is b's
  assert.deepEqual(reminders(list,T('2026-12-18',10),T('2026-12-18',23),'').map(x=>x.id),[]);
});

test('a receipt ticks off what it bought on the shopping list', ()=>{
  assert.ok(bought('Leite',['LEITE MIMOSA M/GORDO 1L']));
  assert.ok(bought('bananas',['BANANA DA MADEIRA KG']));
  assert.ok(bought('iogurtes',['IOG NATURAL ADOC 4X120G']));
  assert.ok(bought('Pão',['PAO DE FORMA']));
  assert.ok(bought('ovos',['OVOS CLASSE M 12UN']));
  assert.ok(!bought('Leite de coco',['LEITE MIMOSA']));               // every word must be there
  assert.ok(!bought('pilhas',['LEITE MIMOSA']));
  assert.ok(!bought('   ',['LEITE']));
  let n=newNote('n1',1,'a',{list:true,title:'Shopping list',texts:['Leite','Pilhas','Bananas']});
  const done=newNote('n2',1,'a',{list:true,title:'Old',texts:['leite']});
  const picks=matchShopping(['LEITE MIMOSA 1L','BANANA KG','ARROZ'],[n,done,{...done,id:'n3',deleted:true}]);
  assert.deepEqual(picks.map(p=>[p.note,p.text]),[['n1','Leite'],['n1','Bananas'],['n2','leite']]);
  const ch=tickOff([n,done],picks.slice(0,2),5,'b');
  assert.equal(ch.length,1);assert.deepEqual(visibleItems(ch[0]).todo.map(i=>i.text),['Pilhas']);
});

test('the shopping list: found, and ingredients added once', ()=>{
  const a=newNote('a',1,'a',{list:true,title:'Ideas',pinned:true}),b=newNote('b',2,'a',{list:true,title:'Lista de compras'}),c=newNote('c',3,'a',{title:'Shopping notes'});
  assert.equal(shoppingList([a,b,c]).id,'b');
  assert.equal(shoppingList([a,c]).id,'a');
  assert.equal(shoppingList([c]),null);
  const n=newNote('n',1,'a',{list:true,texts:['Leite']});
  const r=addMissing(n,['leite','Arroz','arroz ',' ','Tomates'],5,'a');
  assert.equal(r.added,2);assert.deepEqual(visibleItems(r.note).todo.map(i=>i.text),['Leite','Arroz','Tomates']);
  assert.equal(addMissing(n,['Leite'],5,'a').note,n);
});

test('meals: one per day and slot, a week, ingredients and meals made before', ()=>{
  assert.equal(mealId('2026-12-17','dinner'),'m20261217d');assert.equal(mealId('2026-12-17','lunch'),'m20261217l');
  assert.deepEqual(weekOf('2026-12-17'),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
  assert.deepEqual(ingredientsOf('- arroz\n• frango; limão\n\n'),['arroz','frango','limão']);
  const L=[newRecord('meal','m1',1,'a',{date:'2026-12-15',title:'Risotto',ingredients:'arroz\ncogumelos'}),newRecord('meal','m2',2,'a',{date:'2026-12-28',title:'Soup',ingredients:'cenoura'}),
    newRecord('meal','m3',3,'a',{date:'2026-12-16',title:'risotto ',ingredients:'arroz\nespargos'})];
  assert.deepEqual(daysIngredients(L,weekOf('2026-12-17')),['arroz','cogumelos','arroz','espargos']);
  assert.deepEqual(pastMeals(L),[{title:'risotto',ingredients:'arroz\nespargos'},{title:'Soup',ingredients:'cenoura'}]);
});
