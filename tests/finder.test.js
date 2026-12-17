// Price memory, aisles and searching everything: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceHistory, priceChange, byStore, priceList, unitOf, priceKey} from '../js/engines/prices.js';
import {aisleOf, byAisle, moveTo, cleanAmap, AISLES} from '../js/engines/aisles.js';
import {searchAll, searchWords} from '../js/engines/search.js';
import {newRecord} from '../js/engines/hub.js';
import {newNote} from '../js/engines/notes.js';

const exp=(id,date,store,items,o={})=>({id,type:'expense',desc:store,amount:10,date,rc:{store,date,items},...o});
const E=[
  exp('e1','2026-11-03','Continente',[{label:'LEITE MIMOSA 1L',qty:6,price:5.34},{label:'Bananas',qty:1.2,price:1.43}]),
  exp('e2','2026-12-03','Pingo Doce',[{label:'Leite  Mimosa 1l',qty:6,price:5.70},{label:'Pão',qty:1,price:0.15}]),
  exp('e3','2026-12-10','Continente',[{label:'leite mimosa 1L',qty:1,price:0.95},{label:'Free bag',qty:1,price:0}]),
  exp('e4','2026-12-11','Lidl',[{label:'LEITE MIMOSA 1L',qty:1,price:0.79}],{deleted:true}),
  {id:'e5',type:'expense',desc:'Rent',amount:600,date:'2026-12-01'},
];

test('price history: one line per thing, the price for one, oldest first', ()=>{
  assert.equal(unitOf({qty:6,price:5.34}),0.89);assert.equal(unitOf({qty:0,price:2}),2);
  assert.equal(priceKey('  Leite  MIMOSA '),'leite mimosa');
  const H=priceHistory(E);
  assert.deepEqual(H.get('leite mimosa 1l').buys.map(b=>[b.date,b.store,b.unit]),[['2026-11-03','Continente',0.89],['2026-12-03','Pingo Doce',0.95],['2026-12-10','Continente',0.95]]);
  assert.equal(H.get('bananas').buys[0].unit,1.19);
  assert.equal(H.has('free bag'),false);
  assert.equal(priceHistory(E,'e3').get('leite mimosa 1l').buys.length,2);
});

test('how a price moved, and where it is cheapest', ()=>{
  const H=priceHistory(E,'e3'),h=H.get('leite mimosa 1l');
  assert.deepEqual(priceChange(h,0.99,'2026-12-10'),{prev:0.95,date:'2026-12-03',store:'Pingo Doce',diff:0.04,pct:4});
  assert.equal(priceChange(h,0.95,'2026-12-10'),null);
  assert.equal(priceChange(h,0.80,'2026-11-01'),null);       // nothing bought before then
  assert.equal(priceChange(undefined,1),null);
  assert.deepEqual(byStore(priceHistory(E).get('leite mimosa 1l')).map(s=>[s.store,s.unit]),[['Continente',0.95],['Pingo Doce',0.95]]);
  const L=priceList(priceHistory(E));
  assert.deepEqual(L.map(x=>[x.name,x.times]),[['leite mimosa 1L',3],['Pão',1],['Bananas',1]]);
  assert.equal(L[0].change,null);assert.equal(L[0].last.unit,0.95);
  const L2=priceList(priceHistory(E.slice(0,2)));assert.deepEqual([L2[0].change.prev,L2[0].change.diff,L2[0].change.pct],[0.89,0.06,7]);
  assert.equal(L2[0].cheapest.store,'Continente');
  assert.deepEqual(priceList(priceHistory(E),'pao').map(x=>x.name),['Pão']);
});

test('aisles: from the words, phrases first, then what you moved', ()=>{
  const A=t=>aisleOf(t);
  assert.equal(A('Bananas'),'produce');assert.equal(A('Pão de forma'),'bakery');assert.equal(A('leite'),'dairy');assert.equal(A('Ovos'),'dairy');
  assert.equal(A('Esparguete'),'pantry');assert.equal(A('macarrão'),'pantry');assert.equal(A('Maçãs'),'produce');
  assert.equal(A('pasta de dentes'),'care');assert.equal(A('papel higiénico'),'care');assert.equal(A('batatas fritas'),'snacks');assert.equal(A('batatas'),'produce');
  assert.equal(A('Cerveja Super Bock'),'drinks');assert.equal(A('Detergente roupa'),'household');assert.equal(A('Areia gato'),'pets');
  assert.equal(A('Chicken breast'),'meat');assert.equal(A('tomatoes'),'produce');assert.equal(A('Bolachas maria'),'snacks');
  assert.equal(A('pilhas AA'),'household');assert.equal(A('presente da Ana'),'other');assert.equal(A(''),'other');
  const m=moveTo({},'Pilhas  AA','other');assert.equal(aisleOf('pilhas aa',m),'other');
  assert.deepEqual(moveTo(m,'x','nowhere'),m);
  assert.deepEqual(cleanAmap({' Pão ':'bakery',bad:'moon',x:1}),{'pao':'bakery'});
  assert.equal(AISLES[0],'produce');
});

test('a list in aisles, in the shop\'s order', ()=>{
  const items=[{id:1,text:'detergente'},{id:2,text:'leite'},{id:3,text:'maçãs'},{id:4,text:'queijo'},{id:5,text:'velas de aniversário'}];
  assert.deepEqual(byAisle(items,{}).map(g=>[g.aisle,g.items.map(i=>i.id)]),[['produce',[3]],['dairy',[2,4]],['household',[1,5]]]);
});

test('searching everything: every word, accents and amounts, newest first', ()=>{
  assert.deepEqual(searchWords('  Pão  12,50 '),['pao','12.50']);
  const notes=[newNote('n1',Date.parse('2026-12-01'),'a',{list:true,title:'Compras',texts:['Leite','Pão']}),{...newNote('n2',1,'a',{title:'Old leite'}),deleted:true}];
  const hub=[newRecord('event','v1',1,'a',{title:'Dentista',date:'2026-12-18',note:'Leva o cartão'}),newRecord('meal','m1',1,'a',{date:'2026-12-17',title:'Risotto',ingredients:'arroz\nleite'}),
    newRecord('doc','d1',1,'a',{title:'Frigorífico',cat:'warranty',note:'Loja Worten'}),newRecord('chore','c1',1,'a',{title:'Lixo',start:'2026-12-20'})];
  const r=searchAll({entries:E,notes,hub},'leite');
  assert.deepEqual(r.expense.map(x=>[x.id,x.hit]),[['e3','leite mimosa 1L'],['e2','Leite  Mimosa 1l'],['e1','LEITE MIMOSA 1L']]);
  assert.deepEqual(r.note.map(x=>[x.id,x.hit]),[['n1','Leite']]);
  assert.deepEqual(r.meal.map(x=>[x.title,x.hit]),[['Risotto','leite']]);
  assert.equal(searchAll({entries:E,notes,hub},'cartao dentista').event[0].id,'v1');
  assert.equal(searchAll({entries:E,notes,hub},'garantia',k=>k==='warranty'?'Garantia':k).doc[0].id,'d1');
  assert.equal(searchAll({entries:E,notes,hub},'600').expense[0].id,'e5');
  assert.equal(searchAll({entries:E,notes,hub},'lixo').chore[0].title,'Lixo');
  assert.deepEqual(searchAll({entries:E,notes,hub},'  '),{expense:[],note:[],event:[],chore:[],meal:[],doc:[]});
});

test('a list remembers aisles, and both phones keep them', async ()=>{
  const {setAisle,edit,mergeNote,cleanNote}=await import('../js/engines/notes.js');
  const n=newNote('n',1,'a',{list:true,texts:['pilhas']});
  const a=edit(n,{aisles:true},5,'a'),b=setAisle(n,'Pilhas','other',6,'b'),m=mergeNote(a,b);
  assert.equal(m.aisles,true);assert.deepEqual(m.amap,{pilhas:'other'});
  const c=cleanNote({...m,amap:{...m.amap,x:'moon'}});assert.deepEqual(c.amap,{pilhas:'other'});assert.equal(c.aisles,true);
  assert.equal(cleanNote({...n}).aisles,undefined);
});
