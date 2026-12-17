// Moving between the pages, with a slide when motion is allowed.
import {markNotesSeen, markSeen} from '../state.js';
import {openEd} from './editor.js';
import {renderLedger} from './expenses.js';
import {renderNotes} from './notes.js';
import {renderPrices} from './prices.js';
import {foldSaved, renderRcs} from './split.js';
import {$, calm} from '../util.js';

// ----- views -----
// the pages: home (the start), expenses, splitting a receipt, notes, and More with the home hub's tools
// (calendar, chores, meals, documents). Links inside the split page (like #owe) keep it open.
let view='',slideN=0;
const ORDER={home:0,ledger:1,split:2,notes:3,more:4,cal:5,chores:6,meals:7,docs:8,prices:9};
const HASH={'#expenses':'ledger','#notes':'notes','#more':'more','#calendar':'cal','#chores':'chores','#meals':'meals','#docs':'docs','#prices':'prices'};
// the tools sit under More in the tabs
const TAB={cal:'more',chores:'more',meals:'more',docs:'more',prices:'more'};
const PAGES=Object.keys(ORDER);
export function route(){
  // "Add an expense" from the app icon's shortcuts: open the form over Home
  if(location.hash==='#add'){history.replaceState(null,'',location.pathname+location.search+'#home');setTimeout(()=>openEd({}),0)}
  const h=location.hash,v=HASH[h]||(!h||h==='#'||h==='#home'?'home':'split');
  const from=view,swap=()=>{
    for(const id of PAGES)$('#'+id).hidden=v!==id;
    $('#mini').hidden=v!=='split';
    // leaving the Split page folds a saved receipt, so coming back shows the list, not one receipt open
    if(from==='split'&&v!=='split')foldSaved();
    // leaving the expenses: what was new there has been seen
    if(from==='ledger'&&v!=='ledger')markSeen();
    if(from==='notes'&&v!=='notes'){markNotesSeen();renderNotes()}
    if(v==='split'&&from&&from!=='split')renderRcs();
    if(v==='prices'||v==='more')renderPrices();
    for(const a of document.querySelectorAll('.views a'))if(a.dataset.v===(TAB[v]||v))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    if(from&&from!==v)scrollTo(0,0);
    view=v;renderLedger();movePill(!from);
  };
  if(!from||from===v||calm()||document.hidden){swap();return}
  // pages further right in the switcher come in from the right; going back, from the left
  const back=ORDER[v]<ORDER[from],root=document.documentElement,mine=++slideN;
  root.classList.toggle('back',back);
  // a slide cut short by the next one mustn't clear the direction the next one just set
  // if the slide can't run (the app went to the background mid-way), still change the page
  if(document.startViewTransition){let done=false;const go=()=>{if(!done){done=true;swap()}};
    setTimeout(go,400);   // no frames being drawn: don't wait for them
    try{const vt=document.startViewTransition(go);vt.updateCallbackDone.catch(go);vt.finished.catch(()=>{}).finally(()=>{go();if(mine===slideN)root.classList.remove('back')})}catch(e){go()}}
  else{swap();const el=$('#'+v);el.classList.remove('in-l','in-r');void el.offsetWidth;el.classList.add(back?'in-l':'in-r');root.classList.remove('back')}
}
function movePill(instant){
  const a=document.querySelector('.views a[aria-current=page]'),p=$('#pill');if(!a)return;
  if(instant)p.style.transition='none';
  p.style.width=a.offsetWidth+'px';p.style.transform=`translateX(${a.offsetLeft}px)`;
  if(instant){void p.offsetWidth;p.style.transition=''}
}
addEventListener('resize',()=>movePill(true));
document.fonts&&document.fonts.ready.then(()=>movePill(true));
addEventListener('hashchange',route);
// the app put away while showing the expenses counts as having looked
document.addEventListener('visibilitychange',()=>{if(document.hidden&&view==='ledger')markSeen();if(document.hidden&&view==='notes')markNotesSeen()});
