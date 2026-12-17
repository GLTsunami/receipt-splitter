// Drag and drop to put things in order, with a finger or a mouse (pointer events: the browser's own
// drag and drop doesn't work with a finger on Android). A copy of the thing follows the finger and a
// line shows where it will land; nearing the top or bottom scrolls.
//
// sortable(root, o): o.item: what can be moved (a selector, inside root); o.handle: only from this part
// of it (a grip; then a touch starts at once), else a touch starts after holding still for o.hold ms, so a
// swipe still scrolls; o.lists(): where it may be dropped (elements holding o.item); o.scroller: what
// scrolls (default the page); o.can(): false to not start; o.drop(id, above, below, list): the ids of the
// neighbours it landed between (null at an end), and the list it landed in.
import {calm} from '../util.js';

let active=null;
export const dragging=()=>!!active;
const MOVE=8;      // pixels a finger may wander while holding still

export function sortable(root,o){
  let pend=null,eat=false;
  root.addEventListener('click',e=>{if(eat){eat=false;e.stopPropagation();e.preventDefault()}},true);
  const at=e=>{const el=document.elementFromPoint(e.clientX,e.clientY);return el};
  root.addEventListener('pointerdown',e=>{
    eat=false;     // a new press: its click is a real one
    if(e.button!==0||active||(o.can&&!o.can()))return;
    const el=e.target.closest(o.item);if(!el||!root.contains(el))return;
    if(o.handle&&!e.target.closest(o.handle))return;
    const touch=e.pointerType!=='mouse';
    pend={el,id:e.pointerId,x:e.clientX,y:e.clientY,touch,tm:null};
    if(touch&&!o.handle)pend.tm=setTimeout(()=>{if(pend)start(pend.x,pend.y)},o.hold||350);
    else if(touch&&o.handle)start(e.clientX,e.clientY);
  });
  const start=(x,y)=>{
    const {el}=pend,r=el.getBoundingClientRect(),g=el.cloneNode(true);
    g.classList.add('drag-ghost');g.removeAttribute('id');for(const n of g.querySelectorAll('[id]'))n.removeAttribute('id');
    Object.assign(g.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',margin:0,pointerEvents:'none',zIndex:100});
    (el.closest('dialog')||document.body).append(g);
    const line=document.createElement('div');line.className='drop-line';line.hidden=true;(el.closest('dialog')||document.body).append(line);
    el.classList.add('drag-src');
    active={o,el,g,line,dx:x-r.left,dy:y-r.top,x,y,sy:y,target:null,before:false,raf:0};
    document.documentElement.classList.add('dragging');pend=null;try{navigator.vibrate&&navigator.vibrate(12)}catch(err){}
    if(o.start)o.start();
    move(x,y);
  };
  const move=(x,y)=>{
    const a=active;a.x=x;a.y=y;a.g.style.transform=`translate(${x-a.dx-parseFloat(a.g.style.left)}px,${y-a.dy-parseFloat(a.g.style.top)}px)`;
    const lists=o.lists(),hit=at({clientX:x,clientY:y});
    let t=hit&&hit.closest(o.item),list=t&&lists.find(L=>L.contains(t));
    if(!list){list=hit&&lists.find(L=>L.contains(hit)||L===hit);t=null}
    // just below a list (or above it), in line with it: at its end (or its start)
    if(!list&&!t)for(const L of lists){const r=L.getBoundingClientRect(),its=[...L.querySelectorAll(o.item)].filter(n=>n!==active.el);
      if(!its.length||x<r.left||x>r.right)continue;
      if(y>r.bottom&&y<r.bottom+160){list=L;t=its[its.length-1];break}
      if(y<r.top&&y>r.top-80){list=L;t=its[0];break}}
    a.list=list||null;a.target=t&&t!==a.el?t:null;
    if(a.target){const r=a.target.getBoundingClientRect();a.before=y<r.top+r.height/2;
      Object.assign(a.line.style,{left:r.left+'px',width:r.width+'px',top:(a.before?r.top-3:r.bottom+1)+'px'});a.line.hidden=false}
    else if(list&&!list.querySelector(`${o.item}:not(.drag-src)`)){const r=list.getBoundingClientRect();     // an empty list
      Object.assign(a.line.style,{left:r.left+'px',width:Math.max(r.width,120)+'px',top:r.top+'px'});a.line.hidden=false}
    else a.line.hidden=t!==a.el;
    if(!a.raf)a.raf=requestAnimationFrame(scroll);
  };
  // dragged towards the top or bottom edge and near it: scroll, faster the nearer (not just for having
  // been picked up near an edge)
  const scroll=()=>{const a=active;if(!a||a.o!==o)return;a.raf=0;
    const sc=o.scroller||null,r=sc?sc.getBoundingClientRect():{top:0,bottom:innerHeight},edge=60;
    const v=a.y<r.top+edge&&a.y<a.sy-10?-(r.top+edge-a.y):a.y>r.bottom-edge&&a.y>a.sy+10?a.y-(r.bottom-edge):0;
    if(v){const d=Math.max(-24,Math.min(24,v/2.5));if(sc)sc.scrollTop+=d;else scrollBy(0,d);move(a.x,a.y)}};
  const end=ok=>{
    if(pend){clearTimeout(pend.tm);pend=null}
    const a=active;if(!a||a.o!==o)return;active=null;cancelAnimationFrame(a.raf);     // only this list's own drag
    a.g.remove();a.line.remove();a.el.classList.remove('drag-src');document.documentElement.classList.remove('dragging');
    eat=true;setTimeout(()=>{eat=false},400);     // the tap that ends a drag mustn't also open what was dragged
    if(ok&&a.list&&(a.target||!a.list.querySelector(`${o.item}:not(.drag-src)`))){
      const sib=[...a.list.querySelectorAll(o.item)].filter(n=>n!==a.el),k=a.target?sib.indexOf(a.target):-1;
      let above=null,below=null;
      if(a.target){if(a.before){below=a.target;above=sib[k-1]||null}else{above=a.target;below=sib[k+1]||null}}
      o.drop(a.el.dataset.id,above&&above.dataset.id,below&&below.dataset.id,a.list);
    }
    if(o.end)o.end();
  };
  addEventListener('pointermove',e=>{
    if(pend&&e.pointerId===pend.id){const d=Math.hypot(e.clientX-pend.x,e.clientY-pend.y);
      if(pend.touch){if(d>MOVE){clearTimeout(pend.tm);pend=null}}       // a swipe: let it scroll
      else if(d>6)start(pend.x,pend.y);                                    // a mouse: drags once it moves
      return}
    if(active&&active.o===o){e.preventDefault();move(e.clientX,e.clientY)}
  },{passive:false});
  addEventListener('pointerup',()=>end(true));
  addEventListener('pointercancel',()=>end(false));
  addEventListener('keydown',e=>{if(e.key==='Escape'&&active&&active.o===o){e.preventDefault();end(false)}});
  // while dragging with a finger the page mustn't scroll, nor a hold open the phone's menu
  addEventListener('touchmove',e=>{if(active)e.preventDefault()},{passive:false});
  root.addEventListener('contextmenu',e=>{if(active||pend)e.preventDefault()});
  root.addEventListener('dragstart',e=>{if(e.target.closest&&e.target.closest(o.item))e.preventDefault()});
}
// for the screen reader: say where something moved
export function say(el,text){el.textContent='';setTimeout(()=>{el.textContent=text},calm()?0:50)}
