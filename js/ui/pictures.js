// Receipt pictures on screen: loading (this device, then the shared list), the zoom view, uploading
// and tidying old ones.
import {cleanRc, picOf, rcOfEntry} from '../engines/ledger.js';
import {DAY, PIC_KEEP, PICS} from '../engines/pics.js';
import {tr} from '../lang.js';
import {HUB, LG, NOTES, S, synced} from '../state.js';
import {toast} from './feedback.js';
import {$, withTimeout} from '../util.js';

// this device first, then the shared list
export async function loadPic(id,cloud=true){
  let r=null;try{r=await PICS.get(id)}catch(e){}
  if(r&&r.blob){r.used=Date.now();PICS.put(r).catch(()=>{});return r.blob}
  if(!cloud||!synced()||!RSSync.getPic)return null;
  const b=await withTimeout(RSSync.getPic(id),15000);
  if(b)PICS.put({id,blob:b,created:Date.now(),used:Date.now(),up:true}).catch(()=>{});
  return b;
}
let picWarned=false;
export async function upPic(id){
  if(!synced()||!navigator.onLine||!RSSync.putPic)return false;
  let r=null;try{r=await PICS.get(id)}catch(e){}
  if(!r||!r.blob||r.up)return !!(r&&r.up);
  try{await withTimeout(RSSync.putPic(id,r.blob),30000);r.up=true;await PICS.put(r);return true}
  catch(e){if(e&&e.code==='permission-denied'&&!picWarned){picWarned=true;toast(tr('Pictures and recordings can\'t go to the shared list yet: the Firestore rules need publishing again (see firestore.rules).'),false)}throw e}
}
let zoomURL=null;
export function zoomOpen(src){const z=$('#zoom');$('#zimg').src=src;z.scrollTop=0;if(!z.open)z.showModal()}
function zoomBlob(b){if(zoomURL)URL.revokeObjectURL(zoomURL);zoomURL=URL.createObjectURL(b);zoomOpen(zoomURL)}
export async function showPic(id,btn,say=m=>toast(m,false)){
  const t=btn&&btn.innerHTML;if(btn){btn.disabled=true;btn.textContent=tr('Getting the receipt…')}
  let b=null;try{b=await loadPic(id)}catch(e){}
  if(btn){btn.disabled=false;btn.innerHTML=t}
  if(b){zoomBlob(b);return true}
  say(tr(!navigator.onLine?'This receipt\'s picture isn\'t on this phone yet. Try again when you\'re online.':!synced()?'This receipt\'s picture isn\'t on this device.':'This receipt\'s picture hasn\'t reached the shared list yet. It goes up from the phone that read it the next time that phone is online.'));
  return false;
}
// the picture beside the receipt on the Split page
let thumbFor=null,thumbURL=null;
export async function showThumb(){
  const k=S.receipt.pic||'';if(k===thumbFor)return;thumbFor=k;const t=$('#thumb');
  if(!k){t.hidden=true;return}
  let b=null;try{b=await loadPic(k)}catch(e){}
  if(thumbFor!==k)return;
  if(thumbURL)URL.revokeObjectURL(thumbURL);thumbURL=b?URL.createObjectURL(b):null;t.hidden=!b;if(b)t.src=thumbURL;
}
export function setPic(e,id){if(e.items&&e.items.length){if(!e.rc){const R=rcOfEntry(e,S.savings).R;delete R.savedId;delete R.raw;e.rc=cleanRc(R)}e.rc.pic=id;delete e.pic}else e.pic=id}
const PIC_GONE='receipt-splitter-pics-gone';
let tidying=false;
export async function tidyPics(){
  if(tidying)return;tidying=true;
  try{
    const recs=await PICS.all(),now=Date.now(),cut=new Date(now-365*DAY).toISOString().slice(0,10);
    const used=new Map();for(const e of LG.entries)if(picOf(e))used.set(picOf(e),e);
    const keep=new Set([S.receipt.pic,S.draft&&S.draft.R.pic].filter(Boolean));
    // notes' pictures, drawings and recordings: kept while the note has them (and for 2 days after,
    // for undo); those let go are listed in noteGone, to take out of the shared list too
    const noteMedia=new Set(),noteGone=new Set();
    for(const n of NOTES.list)for(const m of n.media||[]){const off=n.deleted||m.x,since=Math.max(m.u||0,n.deleted?(n.t&&n.t.deleted)||0:0);
      if(!off||now-since<2*DAY)noteMedia.add(m.id);else noteGone.add(m.id)}
    // a list item's picture: the same, while the item is on the list (a removed or replaced one for 2 days, for undo)
    for(const n of NOTES.list){const live=new Set();for(const i of n.items||[])if(i.pic&&!i.x&&!n.deleted){live.add(i.pic.id);noteMedia.add(i.pic.id)}
      for(const i of n.items||[])if(i.pic&&!live.has(i.pic.id)){const since=Math.max(i.u||0,n.deleted?(n.t&&n.t.deleted)||0:0);if(now-since<2*DAY)noteMedia.add(i.pic.id);else noteGone.add(i.pic.id)}}
    // a document's photos (js/ui/docs.js): the same, while the document is there
    for(const d of HUB.list)if(d.kind==='doc')for(const p of d.pics||[]){if(!d.deleted||now-((d.t&&d.t.deleted)||0)<2*DAY)noteMedia.add(p.id);else noteGone.add(p.id)}
    for(const id of noteMedia)keep.add(id);
    // deleted (past the time to undo) or more than a year old
    const expired=e=>(e.deleted&&now-(e.updated||0)>2*DAY)||e.date<cut;
    // 1. send up pictures of saved expenses that haven't reached the shared list
    for(const r of recs){const e=used.get(r.id);if(((e&&!expired(e))||noteMedia.has(r.id))&&!r.up){try{await upPic(r.id)}catch(err){break}}}
    // 2. off this device: expired, receipts read but never saved (after 2 days), and beyond the PIC_KEEP most recently used that are safe in the shared list
    const del=new Set();
    for(const r of recs){if(keep.has(r.id))continue;const e=used.get(r.id);if(noteGone.has(r.id)||(e?expired(e):now-r.created>2*DAY))del.add(r.id)}
    recs.filter(r=>r.up&&!del.has(r.id)&&!keep.has(r.id)).sort((a,b)=>b.used-a.used).slice(PIC_KEEP).forEach(r=>del.add(r.id));
    for(const id of del)await PICS.del(id).catch(()=>{});
    // 3. out of the shared list: pictures of expired expenses, once each
    if(synced()&&navigator.onLine&&RSSync.delPic){
      let gone;try{gone=new Set(JSON.parse(localStorage.getItem(PIC_GONE))||[])}catch(e){gone=new Set()}
      let n=0;const out=[...[...used].filter(([,e])=>expired(e)).map(([id])=>id),...noteGone];
      for(const id of out)if(!gone.has(id)&&n<50){n++;try{await withTimeout(RSSync.delPic(id),15000);gone.add(id)}catch(err){break}}
      try{localStorage.setItem(PIC_GONE,JSON.stringify([...gone].slice(-800)))}catch(e){}
    }
  }catch(e){}
  tidying=false;
}
setTimeout(tidyPics,6000);
