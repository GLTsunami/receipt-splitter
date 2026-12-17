// Unit tests for the engines (no browser needed): npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseReceipt, sample, fixDigits} from '../js/engines/receipt.js';
import {calc} from '../js/engines/split.js';
import {balance, guessCat, catOf, dueCopies, applyMemory, cleanEntry, cleanRc, rcOfEntry, picOf, mergeEntries, unseen} from '../js/engines/ledger.js';
import {parseSplitwise, swEntries} from '../js/engines/splitwise.js';
import {backupOf, csvOf} from '../js/engines/export.js';
import {norm, pnum, r2} from '../js/util.js';

const SET={pct:50,savings:true,basis:'paid'};
const exp=(id,o)=>({id,type:'expense',desc:'x',amount:10,date:'2026-10-15',paidBy:'a',method:'equal',owe:{a:5,b:5},created:1,updated:1,...o});

test('the sample receipt reads €40.04 and splits €24.98 / €15.06', ()=>{
  const R=sample(),c=calc(R,SET);
  assert.equal(R.store,'Continente');
  assert.equal(c.total,40.04);
  assert.equal(c.a,24.98);
  assert.equal(c.b,15.06);
});

test('split adds up to what was paid, or to the cost after savings when asked', ()=>{
  const R=sample();
  const paid=calc(R,SET),cost=calc(R,{...SET,basis:'cost'});
  assert.equal(r2(paid.a+paid.b),paid.paid);
  assert.equal(r2(cost.a+cost.b),cost.cost);
});

test('an empty receipt owes nothing', ()=>{
  const c=calc({items:[],adjustments:[],total:12},SET);
  assert.equal(c.a,0);assert.equal(c.b,0);assert.ok(c.empty);
});

test('a plain receipt is read item by item', ()=>{
  const R=parseReceipt('MERCEARIA CENTRAL\nPAO 1,20\nLEITE 0,99\nQUEIJO 3,50\nCAFE 4,25\nTOTAL 9,94\n');
  assert.deepEqual(R.items.map(i=>i.price),[1.2,.99,3.5,4.25]);
  assert.equal(R.total,9.94);
});

test('a digit misread in a photo is put right when the subtotal says so', ()=>{
  const R={subtotal:2.19,items:[{price:1.20},{price:0.98}]};     // 0.99 read as 0.98
  fixDigits(R);
  assert.equal(R.items[1].price,.99);assert.equal(R.items[1].fixed,.98);
});

test('balance: what b owes a', ()=>{
  assert.equal(balance([exp('1'),exp('2',{paidBy:'b'}),exp('3')]),5);
  assert.equal(balance([exp('1'),{id:'p',type:'payment',from:'b',amount:5}]),0);
});

test('categories are guessed from the description', ()=>{
  assert.equal(guessCat('Continente Bom Dia'),'groc');
  assert.equal(guessCat('KFC'),'eat');
  assert.equal(catOf({desc:'whatever',cat:'fun'}),'fun');
});

test('monthly copies: one per month due, never one already made or deleted', ()=>{
  const e=exp('m1',{rep:'2026-11',date:'2026-10-31'});
  const due=dueCopies([e],'2026-12-31');
  assert.deepEqual(due.map(c=>[c.id,c.date,c.src]),[['m1r202611','2026-11-30','m1'],['m1r202612','2026-12-31','m1']]);
  const gone={...due[0],deleted:true};
  assert.deepEqual(dueCopies([e,gone],'2026-12-31').map(c=>c.id),['m1r202612']);
  assert.equal(dueCopies([e],'2026-11-29').length,0);
});

test('items go to whoever had them most often before', ()=>{
  const past=[exp('r1',{items:[{label:'Café',who:'a'},{label:'Leite',who:'b'}]}),exp('r2',{items:[{label:'cafe',who:'a'}]})];
  const R={items:[{label:'CAFE',who:'s'},{label:'Leite',who:'s'},{label:'Pão',who:'s'}]};
  assert.equal(applyMemory(R,past),2);
  assert.deepEqual(R.items.map(i=>i.who),['a','b','s']);
});

test('entries from outside are checked field by field', ()=>{
  assert.equal(cleanEntry(null),null);
  assert.equal(cleanEntry({id:'a',date:'not a date'}),null);
  const e=cleanEntry({...exp('ok'),evil:'<script>'});
  assert.equal(e.id,'ok');assert.equal(e.evil,undefined);
  assert.equal(cleanRc({items:'no'}),null);
});

test('a saved expense gives back its receipt', ()=>{
  const e=exp('s',{items:[{label:'Pão',price:1.2,who:'a'}],pct:60});
  const {R,set}=rcOfEntry(e,true);
  assert.equal(R.savedId,'s');assert.equal(R.items[0].price,1.2);assert.equal(set.pct,60);
  assert.equal(picOf({rc:{pic:'p1'}}),'p1');assert.equal(picOf({pic:'p2'}),'p2');
});

test('Splitwise export: expenses and debts paid back', ()=>{
  const P=parseSplitwise('Date,Description,Category,Cost,Currency,Ana,Rui\n2026-10-01,Pingo Doce,Groceries,20.00,EUR,10.00,-10.00\n2026-10-03,Pagamento,Payment,5.00,EUR,-5.00,5.00\n\n2026-10-04,Total balance, , ,EUR,5.00,-5.00\n');
  assert.ok(P);
  const r=swEntries(P,0,1);
  assert.equal(r.list.length,2);
  assert.deepEqual([r.list[0].type,r.list[0].cat,r.list[0].owe.b],['expense','groc',10]);
  assert.deepEqual([r.list[1].type,r.list[1].from,r.list[1].amount],['payment','b',5]);
});

test('a backup merges by id: new ones added, newer changes win, bad ones skipped', ()=>{
  const list=[exp('1',{updated:5}),exp('2',{updated:5,desc:'kept'})];
  const r=mergeEntries(list,[exp('1',{updated:9,desc:'newer'}),exp('2',{updated:1,desc:'older'}),exp('3'),{id:'bad'}]);
  assert.deepEqual([r.add,r.upd,r.skip],[1,1,1]);
  assert.deepEqual(list.map(e=>e.desc),['newer','kept','x']);
});

test('spreadsheet: live entries oldest first, formulas made harmless', ()=>{
  const nm=w=>w==='a'?'Ana':'Rui';
  const csv=csvOf([exp('2',{date:'2026-10-02',desc:'=SUM(A1)'}),exp('1',{date:'2026-10-01',desc:'Pão'}),exp('3',{deleted:true})],nm);
  const rows=csv.replace('\ufeff','').split('\r\n');
  assert.equal(rows.length,3);
  assert.match(rows[0],/"Ana's share","Rui's share"$/);
  assert.match(rows[1],/^"2026-10-01","Expense","Pão"/);
  assert.match(rows[2],/"'=SUM\(A1\)"/);
  assert.equal(JSON.parse(backupOf([exp('1')],{a:'Ana',b:'Rui'})).entries.length,1);
});

test('new since you last looked: what the other person added or changed', ()=>{
  const L=[exp('old',{by:'b',created:1,updated:2}),exp('add',{by:'b',created:20,updated:20}),exp('chg',{by:'b',created:1,updated:20}),
    exp('mine',{by:'a',created:20,updated:20}),exp('gone',{by:'b',created:20,updated:20,deleted:true}),exp('copy',{created:20,updated:20})];
  const u=unseen(L,'a',10);
  assert.deepEqual(u.added.map(e=>e.id),['add']);
  assert.deepEqual(u.changed.map(e=>e.id),['chg']);
  assert.equal(u.kind.get('add'),'added');
  assert.equal(unseen(L,'',10).kind.size,0);     // not shared: no other phone
});

test('helpers', ()=>{
  assert.equal(norm('Água'),'agua');
  assert.equal(pnum('12,50'),12.5);
});
