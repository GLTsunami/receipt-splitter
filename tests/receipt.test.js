// Receipts from delivery apps (Bolt Food and the like), and their screenshots: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseReceipt, reconciles, restoreCents} from '../js/engines/receipt.js';

// Bolt Food (and similar delivery apps): an order page, often a dark-mode screenshot
const BOLT=`Khushi Sushi e Poke Bowl
Delivered 04 Aug, 2026 21:25
Order #OUKI5
1 × Large Grilled Salmon Poke Bowl 11,99 €
1 × Mini Mixed Box 3 (18 pieces) 14,95 €
chopstick without elastic
with wasabi and ginger
No cheese
Item total 26,94 €
Discount -8,08 €
Packaging fee 0,20 €
Subtotal 19,06 €
Service fee 1,81 €
Delivery fee 1,47 €
Delivery discount -1,47 €
Total 20,87 €
Online payment 20,87 €
Delivery address`;
const boltCheck=R=>{
  assert.equal(R.store,'Khushi Sushi e Poke Bowl');assert.equal(R.date,'2026-08-04');
  assert.deepEqual(R.items.map(i=>[i.label,i.qty,i.price]),[['Large Grilled Salmon Poke Bowl',1,11.99],['Mini Mixed Box 3 (18 pieces)',1,14.95]]);
  assert.equal(R.subtotal,26.94);assert.equal(R.total,20.87);
  assert.deepEqual(R.adjustments.map(a=>[a.label,a.amount]),[['Discount',8.08],['Packaging fee',-0.2],['Service fee',-1.81],['Delivery fee',-1.47],['Delivery discount',1.47]]);
  assert.ok(reconciles(R));
};
test('Bolt Food order: items, the order discount, fees and the delivery discount', ()=>boltCheck(parseReceipt(BOLT)));
test('Bolt Food, as read from a dark-mode screenshot: status bar, lost commas, a stray mark before the payment', ()=>{
  const t=BOLT.replace('Khushi','14:32 2 O REQ SS A 878%\n& Khushi').replace('Order #OUKI5','Order HOUKIS5').replace('×','x').replace('×','x')
    .replace('Service fee 1,81 €','Service fee 181 €').replace('Delivery fee 1,47 €','Delivery fee 147 €').replace('Delivery discount -1,47 €','Delivery discount -147 €').replace('Online payment','emp Online payment');
  boltCheck(parseReceipt(t));
});
test('a bare amount is only read as cents when the rest of the receipt has cents', ()=>{
  assert.equal(restoreCents('A 1,00 €\nB 2,00 €\nC 3,00 €\nFee 181 €'),'A 1,00 €\nB 2,00 €\nC 3,00 €\nFee 1,81 €');
  assert.equal(restoreCents('Rent 600 €\nWater 25 €'),'Rent 600 €\nWater 25 €');
  assert.equal(restoreCents('A 1,00 €\nOrder 2026'),'A 1,00 €\nOrder 2026');
});

// A utility bill (EDP): what is due, made of its invoices; the meter readings and tariff lines aren't items
const EDP=`C800000000000000
Documento emitido a: 30 de novembro 2026
Período de faturação: 28 de outubro a 27 de novembro 2026
A Quanto tenho
a pagar?
A B C D
54,07 €
Débito na minha
Eletricidade Gás Natural Serviços Taxas, Impostos e
Outros Encargos
23 dez 2026
45,00 € Aderir Aderir 9,07 € D
Leitura real a 27 de novembro 2026
Eletricidade
Fatura nº FT2026 K0000/000000000000 De: 30 de novembro 2026 Valor: 51,05 € ATCUD:XXXXXXXX-000000000000
28 out a 27 nov 2026 207 kWh 0,1671 € 34,59 € 27,67 €
20% (-6,92 €)
28 out a 27 nov 2026 31 dias 0,4347 € 13,48 € 10,78 €
Total 45,00 € sem IVA
IVA (27,67 €) 27,67 € 6 % 1,66 €
Total 6,05 €
EDP Comercial - Comercialização de Energia, S.A.
Contribuição Audiovisual
Fatura nº FT2026 K0000/000000000001 De: 30 de novembro 2026 Valor: 3,02 € ATCUD:XXXXXXXX-000000000001
Contribuição Audiovisual 1 mês 2,85 € 2,85 € 2,85 €
Total 3,02 €`;
test('an EDP bill: its two invoices, adding up to what is due', ()=>{
  const R=parseReceipt(EDP);
  assert.equal(R.store,'EDP');assert.equal(R.date,'2026-11-30');assert.equal(R.total,54.07);
  assert.deepEqual(R.items.map(i=>[i.label,i.price]),[['Eletricidade',51.05],['Contribuição Audiovisual',3.02]]);
  assert.ok(reconciles(R));
});
test('a bill with only what is due: one line', ()=>{
  const R=parseReceipt('Galp\nPeríodo de faturação: 1 a 31 de outubro 2026\nConsumo 120 kWh\nTotal a pagar\n38,40 €\nData limite 20 nov 2026');
  assert.deepEqual(R.items.map(i=>[i.label,i.price]),[['Galp',38.4]]);assert.equal(R.total,38.4);
});
test('a shop receipt that names a phone company is still a shop receipt', ()=>{
  const R=parseReceipt('WORTEN\nCarregamento Vodafone 10,00 €\nCabo USB 9,99 €\nTotal a pagar 19,99 €');
  assert.equal(R.items.length,2);
});
