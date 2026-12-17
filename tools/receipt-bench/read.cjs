// Reads each image with the app's own photo reader (engines/files.js: readQR, ocr), once per option set,
// in the app served over http (APP, default http://localhost:8766/). Saves {file:{qr, texts:{set:text}}}.
// usage: node read.js out.json 'k10p6w1600,k20p6w1600,k20p4w1600' img...
// option sets: k<n> (sauvola k, n/100), p<n> (Tesseract psm), w<n> (paper width), nomask, noflat, nodesk
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
(async()=>{const [out,vs,...files]=process.argv.slice(2);const b=await chromium.launch();const p=await b.newPage();await p.route(/googleapis|gstatic|firebaseapp/,r=>r.abort());
await p.goto(process.env.APP||'http://localhost:8766/');const res=fs.existsSync(out)?JSON.parse(fs.readFileSync(out)):{};
const opt=v=>{const o={};for(const m of v.matchAll(/(k|p|w)(\d+)|(nomask|noflat|nodesk)/g)){if(m[1]==='k')o.k=+m[2]/100;if(m[1]==='p')o.psm=+m[2];if(m[1]==='w')o.w=+m[2];if(m[3])o[m[3].slice(2)]=false}return o};
for(const f of files){const k=path.basename(f);res[k]=res[k]||{texts:{}};
  const b64=fs.readFileSync(f).toString('base64'),type=/\.png$/.test(f)?'image/png':/\.webp$/.test(f)?'image/webp':'image/jpeg';
  for(const v of vs.split(',')){if(res[k].texts[v]!=null)continue;const t0=Date.now();
    const r=await p.evaluate(async([b64,type,o,needQR])=>{const F=await import('./js/engines/files.js');const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const blob=new Blob([u],{type});return {qr:needQR?await F.readQR([blob]):undefined,text:await F.ocr([blob],()=>{},o)}},[b64,type,opt(v),res[k].qr==null]);
    if(r.qr!==undefined)res[k].qr=r.qr;res[k].texts[v]=r.text;res[k].ms=(res[k].ms||{});res[k].ms[v]=Date.now()-t0;process.stderr.write('.');fs.writeFileSync(out,JSON.stringify(res))}}
await b.close()})();
