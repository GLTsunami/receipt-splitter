// Unit tests for the engines (no browser needed): npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseReceipt, sample, fixDigits, reconciles, bestReading, tidyLine} from '../js/engines/receipt.js';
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

// a photo of a butcher's receipt (made-up shop and address), as Tesseract read it: each item's name on
// one line, then quantity, unit price, VAT rate and total on the next; misread bits left in
const TWO_LINE=`TALHO EXEMPLO
SEDE: R. DO EXEMPLO LTIO LOJA
1000-001 Lisboa
NIF:; 123456789
Fatura Simplificada
Natureza: Fatura Simplificada
2026-12-09 14:48 Geral
FS SIN21/00001 Original Ter:5
Quant. Pr. Unit, [VA Desc. Total
mo SEE. . é % —— Se at 206 am na pa sia ao dra
Carne Porco Merces
8,692 6,98 6% 4,83
Hamburguer - Preparado de Carne
4 0,99 6% 3,96
Bife de Frango
0,478 8,98 6% 4,29
Itens: 6
Total 13,068 EUR
Forma Pag. MULTIBANCO 13,08
Tva Incluído a Taxa Indicada
Taxa Valor Iva Base Imp. Valor Total
6% O,74 ASA 13,08
ATCUD: JFB3HCb8-B0001`;

test('names on one line, quantity, price and VAT rate on the next', ()=>{
  const R=parseReceipt(TWO_LINE);
  assert.deepEqual(R.items.map(i=>[i.label||i.name,i.price]),[['Carne Porco Merces',4.83],['Hamburguer - Preparado de Carne',3.96],['Bife de Frango',4.29]]);
  assert.equal(R.items[1].qty,4);
  assert.equal(R.total,13.08);
  assert.equal(R.date,'2026-12-09');
  // another reading of the same photo: the big bold "Total" came out as "otalL", and 6% as 6X
  const R2=parseReceipt(TWO_LINE.replace('Total 13,068 EUR','otalL 13,08 EUR').replace('0,478 8,98 6% 4,29','8,478 8,98 6X 4,29'));
  assert.deepEqual(R2.items.map(i=>i.price),[4.83,3.96,4.29]);
  assert.equal(R2.total,13.08);
});

test('a last line that equals the items is only a total when it says so or the payment agrees', ()=>{
  const R=parseReceipt('LOJA\nPao 1,00\nLeite 2,00\nQueijo 3,00\nSUBTOTAL 6,00\nTOTAL 6,00');
  assert.deepEqual(R.items.map(i=>i.price),[1,2,3]);
});

// Continente receipts of a few years ago (made-up store): VAT rate and product code before each item,
// savings under it, negative ones taken off at the till, positive "Desconto Cartao" ones that went onto
// the loyalty card; as a photo read them (2,79 read 2,73)
const CNT_OLD=`MH Exemplo
Rua do Exemplo
Fatura Simplificada Nro: TV AHW01
Mercearia:
23% 4781151 CEREAIS CHOCAPI 2,73
super preco cereais -1,40
DPH:
23% 4872269 DET.FAIRY 650ML 2,99
SUPER PRECO MANUAL FAIRY -1,50
Lazer:
23% 4630693 BIC ACO DS PROM 199,99
Desconto Cartao 50,00
SP BIC TEAM -100,00
23% 3717052 CAPACETE MENINA 9,99
Desconto Cartao 4,99
Parcerias Mkt Pa:
6% 5005153 REVISTA CONTINE 1,00
Desconto Cartao 0,50
TOTAL 113,86
Cartao Cliente 0,50
9813887410104 V. Fornecedor 1,00
Cartao Credito 112,36
Troco 0,00`;

test('older Continente receipts: VAT mark and code before items, savings at the till and on the card', ()=>{
  const R=parseReceipt(CNT_OLD);
  assert.deepEqual(R.items.map(i=>[i.label,i.price,i.discount]),[['Cereais Chocapi',2.73,1.4],['Det.Fairy 650ml',2.99,1.5],['Bic Aco Ds Prom',199.99,150],['Capacete Menina',9.99,4.99],['Revista Contine',1,.5]]);
  assert.equal(R.total,113.86);
  assert.ok(reconciles(R)===false);           // 2,73 is off by 6 cents
  fixDigits(R);                               // 2,73→2,79 or 1,00→1,06 both explain it: neither is guessed, both are flagged
  assert.equal(R.items[0].price,2.73);assert.ok(R.items[0].suspect&&R.items[4].suspect);
  const R2=parseReceipt(CNT_OLD.replace('CHOCAPI 2,73','CHOCAPI 2,79'));
  assert.ok(reconciles(R2));                  // the card savings don't come off the total; the till ones do
});

test('"Acumula Cartao" under an item is a saving on the card; quantities on the line below', ()=>{
  const R=parseReceipt('Fatura Simplificada\nLazer:\n23% 4098899 COBRAS E ESCADA\n3 x 9,99 29,97\nDesconto Cartao 29,98\n(C) PARKA LT PINK 22,99\nAcumula Cartao 11,50\nTOTAL 52,96');
  assert.deepEqual(R.items.map(i=>[i.label,i.price,i.qty]),[['Cobras E Escada',29.97,3],['Parka Lt Pink',22.99,1]]);
  assert.equal(R.items[1].discount,11.5);
  assert.equal(R.items[0].discount,0);        // a "saving" bigger than the item is a misreading, left out
  assert.ok(reconciles(R));
});

test('marks a photo leaves at the ends of lines', ()=>{
  assert.equal(tidyLine('| 8,478 8,98 6% 4,29 9'),'8,478 8,98 6% 4,29');
  assert.equal(tidyLine('Total 13,08 EUR : Á'),'Total 13,08 EUR');
  assert.equal(tidyLine('PAO 1,29 A'),'PAO 1,29 A');
  assert.equal(tidyLine("Bife de Frango '"),'Bife de Frango');assert.equal(tidyLine('Carne Porco Merces -'),'Carne Porco Merces');
  assert.equal(tidyLine('Hamburguer - Preparado de Carne'),'Hamburguer - Preparado de Carne');
  assert.equal(tidyLine('6% 0,74 12,34 13,08'),'6% 0,74 12,34 13,08');
});

test('a reading that adds up wins over one that reads more items', ()=>{
  const good='LOJA\nPAO 1,20\nLEITE 0,99\nTOTAL 2,19',bad='LOJA\nPAO 1,20\nLEITE 0,99\nQUEIJO 3,50\nTOTAL 2,19';
  assert.deepEqual(bestReading([bad,good]).items.map(i=>i.price),[1.2,.99]);
});

test('helpers', ()=>{
  assert.equal(norm('Água'),'agua');
  assert.equal(pnum('12,50'),12.5);
});
