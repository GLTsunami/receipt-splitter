// File engine: PDF text and page images (pdf.js), photo text (Tesseract) and the small receipt
// picture. Libraries load from vendor/ the first time they are needed.
import {flattenLight, invert, maskOutside, paperBox, sauvola, screenLook, skewAngle} from './image.js';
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
// ----- a photo made ready for text recognition (the pixel work is in engines/image.js) -----
const drawn=(src,w,h,box)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const c=cv.getContext('2d',{willReadFrequently:true});
  c.fillStyle='#fff';c.fillRect(0,0,w,h);if(box)c.drawImage(src,box[0],box[1],box[2],box[3],0,0,w,h);else c.drawImage(src,0,0,w,h);return cv};
const greyOf=cv=>{const d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,cv.width,cv.height).data,g=new Float32Array(cv.width*cv.height);
  for(let i=0,j=0;i<d.length;i+=4,j++)g[j]=d[i]*.299+d[i+1]*.587+d[i+2]*.114;return g};
// o: k (how much ink black-and-white keeps, see sauvola), w (how wide the paper is made, in pixels), and
// mask, flat, desk: false to leave out blanking the table, evening out light, straightening
async function prepare(blob,o={}){
  const bm=await createImageBitmap(blob);
  // the paper, found on a small copy; then cut out at a size the recogniser reads best
  const sw=300,sh=Math.max(1,Math.round(bm.height*sw/bm.width)),small=greyOf(drawn(bm,sw,sh)),look=screenLook(small);
  // a dark-mode screenshot (a delivery app's order): no paper to cut out, no tilt, no uneven light; only made
  // bigger, turned dark-on-light, and made black and white. (A light one goes the usual way: a clean scan looks
  // the same, and that way reads both well.)
  if(look.screen&&look.dark&&o.screen!==false){
    let W=Math.round(bm.width*Math.min(3,Math.max(1,(o.sw||1800)/bm.width))),H=Math.round(bm.height*W/bm.width);
    if(W*H>12e6){const f=Math.sqrt(12e6/(W*H));W=Math.round(W*f);H=Math.round(H*f)}
    const cv=drawn(bm,W,H);bm.close&&bm.close();const g=invert(greyOf(cv));
    if(o.sbin!==false)sauvola(g,W,H,o.sk??.15);
    const c=cv.getContext('2d'),im=c.createImageData(W,H),d=im.data;
    for(let j=0,i=0;j<g.length;j++,i+=4){d[i]=d[i+1]=d[i+2]=g[j];d[i+3]=255}c.putImageData(im,0,0);
    return cv;
  }
  const box=paperBox(small,sw,sh),q=bm.width/sw;
  const [bx,by,bw,bh]=box?box.map(v=>v*q):[0,0,bm.width,bm.height];
  let k=Math.min(3,(o.w||1600)/bw),W=Math.round(bw*k),H=Math.round(bh*k);
  if(W*H>8e6){const f=Math.sqrt(8e6/(W*H));W=Math.round(W*f);H=Math.round(H*f)}      // a phone's memory
  let cv=drawn(bm,W,H,[bx,by,bw,bh]);bm.close&&bm.close();
  // the tilt, measured on a small black-and-white copy; the photo itself is turned while still grey
  // (turning a black-and-white page blurs its letters)
  if(o.desk!==false){const sw2=Math.min(800,W),sh2=Math.round(H*sw2/W),s2=drawn(cv,sw2,sh2),g2=greyOf(s2);
    maskOutside(g2,sw2,sh2);flattenLight(g2,sw2,sh2);sauvola(g2,sw2,sh2,o.k??.2);const a=skewAngle(g2,sw2,sh2);
    if(Math.abs(a)>=.003){const t=document.createElement('canvas');t.width=W;t.height=H;const tc=t.getContext('2d',{willReadFrequently:true});
      tc.fillStyle='#fff';tc.fillRect(0,0,W,H);tc.translate(W/2,H/2);tc.rotate(a);tc.drawImage(cv,-W/2,-H/2);cv=t}}
  const g=greyOf(cv);
  const table=o.mask===false?null:maskOutside(g,W,H);if(o.flat!==false)flattenLight(g,W,H);sauvola(g,W,H,o.k??.2);
  if(table)for(let i=0;i<g.length;i++)if(table[i])g[i]=255;
  const c=cv.getContext('2d'),im=c.createImageData(W,H),d=im.data;
  for(let j=0,i=0;j<g.length;j++,i+=4){d[i]=d[i+1]=d[i+2]=g[j];d[i+3]=255}c.putImageData(im,0,0);
  return cv;
}
// the ways a photo is read, in order: the second only when the first reading doesn't add up (see
// bestReading in engines/receipt.js), and so on; chosen on a test set of Portuguese receipts
export const READS=[{k:.1,psm:6},{k:.2,psm:6},{k:.2,psm:4}];
let ocrW=null,ocrN=1,ocrK=1,ocrSay=()=>{};
// say(title, detail, progress, vars) tells how it's going: English texts with {name}s filled in from vars,
// which the page translates. o: how to prepare the photos (see prepare) and psm, Tesseract's way of
// finding the lines (6, one block of text, suits a receipt best; 4 is the other to try).
export async function ocr(blobs,say=()=>{},o={}){
  if(!ocrW){
    say('Getting text recognition ready…','First time only on this device');
    await addScript(V('tesseract.min.js'));
    ocrW=await Tesseract.createWorker('por',1,{workerPath:V('worker.min.js'),corePath:V('tesseract-core-simd-lstm.wasm.js'),langPath:new URL('vendor',location.href).href,gzip:true,workerBlobURL:false,
      logger:m=>{if(m.status==='recognizing text')ocrSay('Reading the text…',ocrN>1?'{p}% of photo {k} of {n}':'{p}%',m.progress,{p:Math.round(m.progress*100),k:ocrK,n:ocrN})}});
  }
  await ocrW.setParameters({tessedit_pageseg_mode:String(o.psm||6),preserve_interword_spaces:'0'});
  ocrSay=say;let text='';
  ocrN=blobs.length;ocrK=0;
  for(const b of blobs){ocrK++;say('Reading the text…',ocrN>1?'Sharpening the image (photo {k} of {n})':'Sharpening the image',undefined,{k:ocrK,n:ocrN});const {data}=await ocrW.recognize(await prepare(b,o));text+=data.text+'\n'}
  return text;
}
// one tall picture of all the pages or photos, in grey, made smaller until it is under PIC_MAX
// The AT's QR code on a receipt photo or PDF page: its text, or '' when there isn't one. The phone's own
// barcode reader when it has one (Android's Chrome does), else jsQR (vendor/, loaded when first needed).
// The code is small on a long receipt, so the whole picture is tried and then its lower parts, larger.
let qrDet;
export async function readQR(blobs){
  if(qrDet===undefined)try{qrDet=('BarcodeDetector' in window)&&(await BarcodeDetector.getSupportedFormats()).includes('qr_code')?new BarcodeDetector({formats:['qr_code']}):null}catch(e){qrDet=null}
  for(const b of blobs){
    let bm;try{bm=await createImageBitmap(b)}catch(e){continue}
    const parts=[[0,0,1,1],[0,.45,1,.55],[0,.6,1,.4],[0,.3,1,.4]];
    for(const [x,y,w,h] of parts){
      const sw=bm.width*w,sh=bm.height*h,k=Math.min(2,1400/Math.max(sw,1)),cv=document.createElement('canvas');
      cv.width=Math.round(sw*k);cv.height=Math.round(sh*k);const c=cv.getContext('2d',{willReadFrequently:true});
      c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);c.drawImage(bm,bm.width*x,bm.height*y,sw,sh,0,0,cv.width,cv.height);
      if(qrDet){try{const r=await qrDet.detect(cv);const t=r.find(z=>/^A:\d{9}\*/.test(z.rawValue));if(t)return t.rawValue}catch(e){qrDet=null}}
      if(!qrDet){try{await addScript(V('jsQR.min.js'))}catch(e){return ''}
        const im=c.getImageData(0,0,cv.width,cv.height),r=window.jsQR(im.data,cv.width,cv.height,{inversionAttempts:'dontInvert'});
        if(r&&/^A:\d{9}\*/.test(r.data))return r.data}
    }
  }
  return '';
}
// A note's picture or drawing: in colour, at most 1600 pixels on its longer side, small enough to share
// (MEDIA_MAX). Returns {blob, w, h}, or null when the file isn't a picture.
export const MEDIA_MAX=600000;
export async function makeImage(src){
  let bm;try{bm=src instanceof HTMLCanvasElement?src:await createImageBitmap(src)}catch(e){return null}
  const W0=bm.width,H0=bm.height;if(!W0||!H0)return null;
  for(let k=Math.min(1,1600/Math.max(W0,H0)),n=0;n<4;n++,k*=.8){
    const w=Math.max(1,Math.round(W0*k)),h=Math.max(1,Math.round(H0*k)),cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,w,h);c.drawImage(bm,0,0,w,h);
    for(const q of [.82,.7,.55]){
      let b=await new Promise(ok=>cv.toBlob(ok,'image/webp',q));
      if(!b||b.type!=='image/webp')b=await new Promise(ok=>cv.toBlob(ok,'image/jpeg',q));     // Safari: no WebP
      if(b&&b.size<=MEDIA_MAX)return {blob:b,w,h};
    }
  }
  return null;
}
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
