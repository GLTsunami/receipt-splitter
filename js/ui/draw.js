// The drawing window: draw with a finger or the mouse (the maths are in engines/ink.js). openDraw(base)
// shows it, with an old drawing (a picture) under the new lines when drawing on it again, and gives
// back the finished canvas (white paper), or null when left without keeping it.
import {addPoint, drawStrokes} from '../engines/ink.js';
import {tr} from '../lang.js';
import {$, esc} from '../util.js';

const drDlg=$('#draw'),cv=$('#drC'),cx=cv.getContext('2d');
const PENS=[['#1a1a1a','Black'],['#d93025','Red'],['#1a73e8','Blue'],['#188038','Green'],['#f9ab00','Yellow']];
const SIZES=[[3,'Thin'],[7,'Medium'],[16,'Thick']];
let base=null,strokes=[],undone=[],inkNow=null,pen=PENS[0][0],size=SIZES[1][0],erase=false,done=null,raf=0;

function paint(){raf=0;cx.clearRect(0,0,cv.width,cv.height);if(base)cx.drawImage(base,0,0,cv.width,cv.height);drawStrokes(cx,inkNow?[...strokes,inkNow]:strokes)}
const soon=()=>{if(!raf)raf=requestAnimationFrame(paint)};
function tools(){
  $('#drPens').innerHTML=PENS.map(([c,n])=>`<button type="button" role="radio" class="drpen" data-c="${c}" style="--pc:${c}" aria-checked="${!erase&&pen===c}" title="${esc(tr(n))}"><span class="vh">${esc(tr(n))}</span></button>`).join('');
  $('#drSizes').innerHTML=SIZES.map(([s,n])=>`<button type="button" role="radio" class="drsize" data-s="${s}" aria-checked="${size===s}" title="${esc(tr(n))}"><i style="width:${Math.max(4,s)}px;height:${Math.max(4,s)}px"></i><span class="vh">${esc(tr(n))}</span></button>`).join('');
  $('#drErase').setAttribute('aria-pressed',erase);$('#drUndo').disabled=!strokes.length&&!base;$('#drRedo').disabled=!undone.length;
}
export async function openDraw(baseBlob){
  base=null;strokes=[];undone=[];inkNow=null;erase=false;
  if(baseBlob){try{base=await createImageBitmap(baseBlob)}catch(e){base=null}}
  if(!drDlg.open)drDlg.showModal();
  // the paper: the old drawing's size, or the window's (sharp on the phone's screen)
  const r=$('#drWrap').getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);
  if(base){cv.width=base.width;cv.height=base.height}else{cv.width=Math.min(1600,Math.round(r.width*dpr));cv.height=Math.min(1600,Math.round(r.height*dpr))}
  tools();paint();
  return new Promise(ok=>{done=ok});
}
function finish(keep){
  const ok=done;done=null;if(!ok)return;
  if(drDlg.open)drDlg.close();
  if(!keep||(!strokes.length&&!base))return ok(null);
  const out=document.createElement('canvas');out.width=cv.width;out.height=cv.height;const c=out.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);c.drawImage(cv,0,0);ok(out);
}
// drawing: one finger (or the mouse) at a time
const ptOf=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
cv.addEventListener('pointerdown',e=>{if(inkNow||e.button>0)return;cv.setPointerCapture(e.pointerId);
  inkNow={color:pen,size:size*(cv.width/Math.max(1,cv.getBoundingClientRect().width)),erase,pts:[],id:e.pointerId};addPoint(inkNow.pts,...ptOf(e),0);soon()});
cv.addEventListener('pointermove',e=>{if(!inkNow||e.pointerId!==inkNow.id)return;
  for(const p of e.getCoalescedEvents?e.getCoalescedEvents():[e])addPoint(inkNow.pts,...ptOf(p));soon()});
const lift=e=>{if(!inkNow||e.pointerId!==inkNow.id)return;const s=inkNow;inkNow=null;delete s.id;strokes.push(s);undone=[];tools();soon()};
cv.addEventListener('pointerup',lift);cv.addEventListener('pointercancel',lift);
$('#drPens').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;pen=b.dataset.c;erase=false;tools()};
$('#drSizes').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;size=+b.dataset.s;tools()};
$('#drErase').onclick=()=>{erase=!erase;tools()};
// undo takes back the last line (and, after the last, clearing); redo puts it back
$('#drUndo').onclick=()=>{if(strokes.length)undone.push(strokes.pop());tools();soon()};
$('#drRedo').onclick=()=>{if(undone.length)strokes.push(undone.pop());tools();soon()};
$('#drClear').onclick=()=>{if(!strokes.length&&!base)return;strokes.push({color:'#fff',size:1e5,erase:true,pts:[cv.width/2,cv.height/2]});undone=[];tools();soon()};
$('#drOk').onclick=()=>finish(true);
$('#drX').onclick=()=>{if((strokes.length)&&!confirm(tr('Leave without keeping the drawing?')))return;finish(false)};
drDlg.addEventListener('cancel',e=>{e.preventDefault();$('#drX').click()});
