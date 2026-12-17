// Readings of photos of Portuguese receipts, as the app's photo reader (Tesseract, prepared as in
// engines/files.js) really read them, misreadings and all: each must still come out right. The
// receipts are invented (tools/receipt-bench/gen.js: Continente, Pingo Doce, Lidl, Mercadona, cafés,
// pharmacies, petrol stations, shops, butchers), photographed as scans, photos and phone photos.
// To add cases, see tools/receipt-bench/README.md.   npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bestReading, reconciles} from '../js/engines/receipt.js';
import {parseATQR} from '../js/engines/atqr.js';

const cases=JSON.parse(readFileSync(new URL('./ocr-readings.json',import.meta.url),'utf8'));
for(const c of cases)test(`photo reading: ${c.name}`,()=>{
  // as the Split page does it: one reading after another until one adds up
  const qr=parseATQR(c.qr),texts=[];let R;
  for(const t of c.texts){texts.push(t);R=bestReading(texts,qr);if(reconciles(R))break}
  assert.equal(R.total,c.total);
  assert.deepEqual(R.items.map(i=>i.price).sort((a,b)=>a-b),c.prices);
});
