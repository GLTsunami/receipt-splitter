// Scores readings (from read.js) against truth.json: each option set alone, and cascades as the app runs
// them (the next set only when the reading doesn't add up). BAD=1 lists the receipts read wrong.
// usage: node score.mjs readings.json truth.json [k10p6w1600+k20p6w1600+k20p4w1600 ...]
import fs from 'node:fs';
const v='?'+Date.now(),{bestReading,reconciles}=await import(new URL('../../js/engines/receipt.js',import.meta.url).href+v),{parseATQR}=await import(new URL('../../js/engines/atqr.js',import.meta.url).href+v);
const [af,tf,...cas]=process.argv.slice(2),A=JSON.parse(fs.readFileSync(af)),truth=new Map(JSON.parse(fs.readFileSync(tf)).map(t=>[t.file,t]));
const ok=(R,t)=>R&&R.total!=null&&Math.abs(R.total-t.total)<.005&&(t.partial||R.items.map(i=>i.price).sort((a,b)=>a-b).join()===t.items.map(i=>i.price).sort((a,b)=>a-b).join());
const keys=[...new Set(Object.values(A).flatMap(r=>Object.keys(r.texts)))];
for(const c of [...keys,...cas]){const steps=c.split('+');let n=0,good=0,passes=0;const lv={},bad=[];
  for(const [f,r] of Object.entries(A)){const t=truth.get(f);if(!t||!steps.every(s=>r.texts[s]!=null))continue;n++;
    const qr=parseATQR(r.qr||''),texts=[];let R;for(const s of steps){texts.push(r.texts[s]);passes++;R=bestReading(texts,qr);if(reconciles(R))break}
    const g=ok(R,t);good+=g;lv[t.level]=lv[t.level]||[0,0];lv[t.level][0]+=g;lv[t.level][1]++;if(!g)bad.push(f)}
  console.log(`${c.padEnd(28)} ${good}/${n} right  (${(passes/Math.max(n,1)).toFixed(2)} reads each)  `+Object.entries(lv).map(([k,[a,b]])=>`${k} ${a}/${b}`).join(' ')+(process.env.BAD?'  ✗ '+bad.join(' '):''))}
