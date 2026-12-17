// The AT's QR code: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseATQR, applyATQR} from '../js/engines/atqr.js';
import {parseReceipt, fixDigits} from '../js/engines/receipt.js';

// in the AT's format (invented NIFs and numbers)
const QR='A:500000000*B:999999990*C:PT*D:FS*E:N*F:20261209*G:FS SIN21/88272*H:JF53HC58-88272*I1:PT*I3:12.34*I4:0.74*N:0.74*O:13.08*Q:bU1g*R:2230';

test('reads the facts of the AT code', ()=>{
  const q=parseATQR(QR);
  assert.deepEqual(q,{nif:'500000000',buyer:'999999990',type:'FS',date:'2026-12-09',doc:'FS SIN21/88272',atcud:'JF53HC58-88272',total:13.08,vat:0.74});
});

test('other codes, and broken ones, are not taken', ()=>{
  assert.equal(parseATQR('https://example.com'),null);
  assert.equal(parseATQR('A:500000000*F:20261209'),null);          // no total
  assert.equal(parseATQR('A:123*O:5.00*F:20261209'),null);          // not a NIF
  assert.equal(parseATQR(null),null);
});

test('the code puts right a total and date the photo misread, and the digit check then fixes a price', ()=>{
  const R=parseReceipt('LOJA EXEMPLO\nPAO 1,20\nLEITE 0,98\nQUEIJO 3,50\nTOTAL 5,6B\n');   // 0,99 read as 0,98, the total unreadable
  applyATQR(R,parseATQR(QR.replace('O:13.08','O:5.69')));
  fixDigits(R);
  assert.equal(R.total,5.69);assert.equal(R.date,'2026-12-09');
  assert.deepEqual(R.items.map(i=>i.price),[1.2,.99,3.5]);
});
