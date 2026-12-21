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
