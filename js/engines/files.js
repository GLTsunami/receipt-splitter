// File engine: PDF text and page images (pdf.js), photo text (Tesseract) and the small receipt
// picture. Libraries load from vendor/ the first time they are needed.
import {PIC_MAX} from './pics.js';

const V=p=>new URL('vendor/'+p,location.href).href;

// ---------- reading files, all on this device ----------
const loaded={};
const addScript=src=>loaded[src]||(loaded[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete loaded[src];no(new Error('Could not load part of the app. Open it once while online so it can be saved for offline use.'))};document.head.append(s)}));
async function pdfjs(){await addScript(V('pdf.min.js'));pdfjsLib.GlobalWorkerOptions.workerSrc=V('pdf.worker.min.js');return pdfjsLib}
function toLines(items){
  const rows=[];
  for(const it of items){if(!it.str||!it.str.trim())continue;const x=it.transform[4],y=it.transform[5];let r=rows.find(r=>Math.abs(r.y-y)<2.5);if(!r){r={y,p:[]};rows.push(r)}r.p.push({x,s:it.str})}
  rows.sort((a,b)=>b.y-a.y);
  return rows.map(r=>r.p.sort((a,b)=>a.x-b.x).map(p=>p.s.trim()).join(' ')).join('\n');
}
const canvasBlob=(cv,q)=>new Promise(ok=>cv.toBlob(ok,'image/jpeg',q||.9));
// onPage(n, N) is told each page as it is read
export async function readPdf(f,onPage){
  const lib=await pdfjs();
  const doc=await lib.getDocument({data:await f.arrayBuffer()}).promise;
  let text='';const imgs=[];
  const N=Math.min(doc.numPages,6);
  for(let n=1;n<=N;n++){
    if(onPage)onPage(n,N);
    const pg=await doc.getPage(n);
    text+=toLines((await pg.getTextContent()).items)+'\n';
    const v1=pg.getViewport({scale:1});const sc=Math.min(4,1400/v1.width,9000/v1.height);const vp=pg.getViewport({scale:sc});
    const cv=document.createElement('canvas');cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
    const cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);
    await pg.render({canvasContext:cx,viewport:vp}).promise;
    imgs.push(await canvasBlob(cv));
  }
  return {text:text.trim(),imgs};
}
// grayscale + contrast stretch, and scale so receipt text is a size the recogniser likes
async function prep(blob){
  const bm=await createImageBitmap(blob);
  let k=Math.min(2.5,Math.max(1,1600/bm.width));k=Math.min(k,8000/Math.max(bm.width,bm.height));
  const w=Math.round(bm.width*k),h=Math.round(bm.height*k);
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;
  const cx=cv.getContext('2d',{willReadFrequently:true});cx.fillStyle='#fff';cx.fillRect(0,0,w,h);cx.drawImage(bm,0,0,w,h);
  const im=cx.getImageData(0,0,w,h),d=im.data,hist=new Uint32Array(256);
  for(let i=0;i<d.length;i+=4){const g=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)|0;d[i]=g;hist[g]++}
  let lo=0,hi=255,n=0,cut=w*h*.01;while(lo<255&&(n+=hist[lo])<cut)lo++;n=0;while(hi>0&&(n+=hist[hi])<cut)hi--;
  const sc=255/Math.max(1,hi-lo);
  for(let i=0;i<d.length;i+=4){const g=Math.max(0,Math.min(255,(d[i]-lo)*sc));d[i]=d[i+1]=d[i+2]=g}
  cx.putImageData(im,0,0);
  return canvasBlob(cv,.92);
}
let ocrW=null,ocrN=1,ocrK=1,ocrSay=()=>{};
// say(title, detail, progress, vars) tells how it's going: English texts with {name}s filled in from vars,
// which the page translates
export async function ocr(blobs,say=()=>{}){
  if(!ocrW){
    say('Getting text recognition ready…','First time only on this device');
    await addScript(V('tesseract.min.js'));
    ocrW=await Tesseract.createWorker('por',1,{workerPath:V('worker.min.js'),corePath:V('tesseract-core-simd-lstm.wasm.js'),langPath:new URL('vendor',location.href).href,gzip:true,workerBlobURL:false,
      logger:m=>{if(m.status==='recognizing text')ocrSay('Reading the text…',ocrN>1?'{p}% of photo {k} of {n}':'{p}%',m.progress,{p:Math.round(m.progress*100),k:ocrK,n:ocrN})}});
    await ocrW.setParameters({tessedit_pageseg_mode:'4',preserve_interword_spaces:'0'});
  }
  ocrSay=say;let text='';
  ocrN=blobs.length;ocrK=0;
  for(const b of blobs){ocrK++;say('Reading the text…',ocrN>1?'Sharpening the image (photo {k} of {n})':'Sharpening the image',undefined,{k:ocrK,n:ocrN});const {data}=await ocrW.recognize(await prep(b));text+=data.text+'\n'}
  return text;
}
// one tall picture of all the pages or photos, in grey, made smaller until it is under PIC_MAX
export async function makePic(blobs){
  const bms=[];for(const b of blobs.slice(0,6)){try{bms.push(await createImageBitmap(b))}catch(e){}}
  if(!bms.length)return null;
  const W0=Math.min(820,Math.max(...bms.map(b=>b.width))),H0=bms.reduce((s,b)=>s+b.height*W0/b.width,0);
  let k=Math.min(1,9000/H0),out=null;
  for(let n=0;n<4&&!out;n++,k*=.8){
    const w=Math.round(W0*k),h=Math.round(H0*k),cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,w,h);cx.filter='grayscale(1) contrast(1.15)';
    let y=0;for(const b of bms){const bh=b.height*w/b.width;cx.drawImage(b,0,y,w,bh);y+=bh}
    for(const q of [.6,.45,.32]){
      let b=await new Promise(ok=>cv.toBlob(ok,'image/webp',q));
      if(!b||b.type!=='image/webp')b=await new Promise(ok=>cv.toBlob(ok,'image/jpeg',q));   // Safari: no WebP
      if(b&&b.size<=PIC_MAX){out=b;break}
    }
  }
  for(const b of bms)b.close&&b.close();
  return out;
}
// photos and PDFs (each page) into one picture
export async function pictureFromFiles(files){const imgs=[];for(const f of files){if(/^image\//.test(f.type))imgs.push(f);else imgs.push(...(await readPdf(f)).imgs)}return makePic(imgs)}
