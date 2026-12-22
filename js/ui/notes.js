// The Notes page, the note window and the notes card on Home: shared notes and checklists.
// All changes go through js/engines/notes.js; this module draws them, saves and sends them.
import {byAisle} from '../engines/aisles.js';
import {addItem, addMedia, cleanNote, clearDone, COLORS, compact, edit, emptyNote, hasLabel, listCount, mergeNotes, moveItem, moveNote, newNote, removeItem, removeMedia, replaceMedia, searchNotes, setAisle, setDeleted, setItem, setLabels, sortNotes, toList, toText, uncheckAll, visibleItems, visibleMedia} from '../engines/notes.js';
import {LOC, tr} from '../lang.js';
import {nm, NOTES, notesNews, nsave, pushNote, SYNC, synced} from '../state.js';
import {dragging, say, sortable} from './drag.js';
import {aisleName, openAisle} from './aisles.js';
import {openDraw} from './draw.js';
import {openItemPic} from './itempic.js';
import {newMark} from './expenses.js';
import {toast} from './feedback.js';
import {labelChips, labelFilter, openLabels, renderLabelChips} from './labels.js';
import {cardMedia, drawingMedia, drawMedia, fillMedia, imageMedia, mediaBlob, mediaLine, record, recording, stopRecording} from './notemedia.js';
import {zoomOpen} from './pictures.js';
import {$, esc, uid} from '../util.js';

// the colours a note can have (shown as a tint of the theme's own card colour)
const CNAME={'':'Default',yellow:'Yellow',green:'Green',blue:'Blue',pink:'Pink',purple:'Purple',grey:'Grey'};
export const me=()=>synced()&&SYNC.me||'';
let NQ='',NNEWS=new Map();
// choosing several notes: null, or the ids chosen
let SEL=null;

// ----- saving: on this device at once, to the shared list a moment later (typing doesn't send every key) -----
const sendT=new Map();
function commit(n){
  const i=NOTES.list.findIndex(x=>x.id===n.id);
  if(i<0)NOTES.list.push(n);else NOTES.list[i]=n;
  nsave();renderNotes();
  clearTimeout(sendT.get(n.id));sendT.set(n.id,setTimeout(()=>{sendT.delete(n.id);const x=NOTES.list.find(y=>y.id===n.id);if(x)pushNote(x)},700));
}
const byId=id=>NOTES.list.find(n=>n.id===id);
// for the labels window (ui/labels.js), changing notes other than the open one
export const commitNote=n=>commit(n);

// ----- the cards -----
function notePreview(n){
  if(n.list){const {todo,done}=visibleItems(n),shown=todo.slice(0,8);
    return `<ul class="nck">${shown.map(i=>`<li>${esc(i.text)}${i.pic?`<span class="nipic">${CAM}<span class="vh">${esc(tr(', with a picture'))}</span></span>`:''}</li>`).join('')}</ul>${todo.length>shown.length?`<small>${esc(tr('and {n} more',{n:todo.length-shown.length}))}</small>`:''}${done.length?`<small>${esc(tr.n(done.length,'{n} ticked item','{n} ticked items'))}</small>`:''}${!todo.length&&!done.length?`<small>${tr('Empty list')}</small>`:''}`}
  const lines=n.body.split('\n').filter(s=>s.trim()).slice(0,8);
  return lines.length?`<p class="nprev">${lines.map(esc).join('<br>')}</p>`:visibleMedia(n).length?'':`<small>${tr('Empty note')}</small>`;
}
// A card: the note (a button that opens it) and, always in sight, its pin (pressed when pinned).
// The pin's name is the same either way, with the note's title; aria-pressed says whether it is pinned.
const noteName=n=>n.title||tr(n.list?'Untitled list':'Untitled note');
const CHK='<span class="nchk" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg></span>';
const cardHTML=n=>`<div class="ncard${n.color?' nc-'+n.color:''}${n.pinned?' pinned':''}${SEL&&SEL.has(n.id)?' on':''}" data-id="${esc(n.id)}"><button type="button" class="nopen" ${SEL?`aria-pressed="${SEL.has(n.id)}"`:'aria-describedby="nMoveHint"'}>${cardMedia(n)}${n.title?`<b>${esc(n.title)}</b>`:''}${notePreview(n)}${n.labels&&n.labels.length?`<span class="nlabs">${labelChips(n)}</span>`:''}${NNEWS.has(n.id)?`<span class="nnew">${newMark(NNEWS.get(n.id))}</span>`:''}</button>${SEL?CHK:`<button type="button" class="npin" aria-pressed="${!!n.pinned}" aria-label="${esc(tr('Pin {a}',{a:noteName(n)}))}" title="${esc(tr(n.pinned?'Unpin':'Pin'))}">${PINSVG}</button>`}</div>`;
export function renderNotes(){
  if(dragging())return;          // drawn again when the drag ends
  const N=notesNews();NNEWS=N.kind;
  const dot=$('#navNotesNew');dot.hidden=!NNEWS.size;
  // a label chosen above the notes shows only that label's
  const all=sortNotes(NOTES.list.slice()),lf=labelFilter(),L=searchNotes(all,NQ).filter(n=>!lf||hasLabel(n,lf)),pin=L.filter(n=>n.pinned),oth=L.filter(n=>!n.pinned);
  $('#nPin').hidden=!pin.length;$('#nPinG').innerHTML=pin.map(cardHTML).join('');
  $('#nOthG').innerHTML=oth.map(cardHTML).join('');$('#nOthH').hidden=!pin.length||!oth.length;
  $('#nEmpty').hidden=!!all.length;$('#nFind').hidden=!all.length;$('#nNone').hidden=!all.length||!!L.length;
  $('#nSelect').hidden=!all.length||!!SEL;selBar(L);
  renderHomeNotes(all);renderLabelChips();fillMedia($('#notes'));
  if(ntDlg.open)ntFill(false);
}
// Home: the pinned notes first, then the latest, three at most
function renderHomeNotes(all){
  const H=all.slice(0,3);
  $('#hNotes').innerHTML=H.length?H.map(n=>{const c=listCount(n),sub=n.list?(c.todo?tr.n(c.todo,'{n} to do','{n} to do'):tr('All ticked')):(n.body.split('\n').find(s=>s.trim())||mediaLine(n));
    return `<li><button type="button" class="lrow" data-note="${esc(n.id)}"><span class="lt"><b>${n.pinned?`<span class="vh">${tr('Pinned note')}: </span>`:''}${esc(n.title||(n.list?tr('Untitled list'):tr('Untitled note')))}</b><small>${NNEWS.has(n.id)?newMark(NNEWS.get(n.id)):''}${esc(sub)}</small></span>${n.pinned?`<span class="npinm" aria-hidden="true">${PINSVG}</span>`:''}</button></li>`}).join('')
    :`<li class="empty">${tr('A shopping list, or anything you both need to remember.')}</li>`;
}
const PINSVG='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/></svg>';

// ----- the note window -----
const ntDlg=$('#nt');let cur=null,isNew=false;
export function openNote(id){const n=byId(id);if(!n)return;cur=n;isNew=false;showNote()}
function startNote(opts){cur=newNote(uid()+uid(),Date.now(),me(),opts);isNew=true;showNote()}
function showNote(){
  $('#ntMore').open=false;ntFill(true);
  if(!ntDlg.open)ntDlg.showModal();
  // a new note is ready to type in; an open list is shown from its top, without the phone's keyboard
  // popping up (reading the shopping list in the shop)
  if(isNew)(cur.list?$('#ntAdd'):$('#ntB')).focus();else ntDlg.scrollTop=0;
}
// draws the open note; while one of its fields is being typed in, that field is left as it is
function ntFill(all){
  const n=cur=byId(cur.id)||cur,f=document.activeElement;
  if(all||f!==$('#ntT'))$('#ntT').value=n.title;
  if(all||f!==$('#ntB')){$('#ntB').value=n.body;fit($('#ntB'))}
  $('#ntB').hidden=n.list;$('#ntL').hidden=!n.list;
  $('#ntPin').setAttribute('aria-pressed',!!n.pinned);$('#ntPin').lastChild.textContent=tr('Pin');     // the same name either way; aria-pressed says whether it is
  $('#ntMode').textContent=n.list?tr('Turn into text'):tr('Turn into a list');
  const {todo,done}=visibleItems(n);
  $('#ntUncheck').hidden=$('#ntClear').hidden=!n.list||!done.length;
  if(n.list){
    const editing=f&&f.closest&&f.closest('#ntTodo li,#ntDone li')?f.closest('li').dataset.id:null;
    // by aisle: the things to buy in the shop's order, under each aisle's name (no dragging then)
    if(!dragging()){if(n.aisles){if(!(f&&f.classList&&f.classList.contains('itx')&&$('#ntTodo').contains(f)&&$('#ntTodo').querySelector('.agrp')))drawAisles($('#ntTodo'),todo,n.amap)}else drawItems($('#ntTodo'),todo,editing,true);drawItems($('#ntDone'),done,editing)}
    $('#ntAis').setAttribute('aria-pressed',!!n.aisles);$('#ntAis').hidden=!todo.length&&!n.aisles;
    $('#ntDoneW').hidden=!done.length;$('#ntDoneS').textContent=tr.n(done.length,'{n} ticked item','{n} ticked items');
  }
  drawMedia(n);fillMedia($('#ntL'));$('#ntLabels').innerHTML=labelChips(n);
  ntDlg.className='sheet ntdlg'+(n.color?' nc-'+n.color:'');
  $('#ntCol').innerHTML=COLORS.map(c=>`<button type="button" role="radio" class="ncsw${c?' nc-'+c:''}" data-c="${c}" aria-checked="${n.color===c}" title="${esc(tr(CNAME[c]))}"><span class="vh">${esc(tr(CNAME[c]))}</span></button>`).join('');
  const when=n.updated?new Date(n.updated).toLocaleString(LOC,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
  $('#ntFoot').textContent=isNew?'':n.by&&synced()?tr('Changed by {a}, {d}',{a:nm(n.by),d:when}):tr('Changed {d}',{d:when});
}
// a list's things to buy, aisle by aisle; each has a button saying its aisle, to move it to another
// an item: its tick, its text, its picture (a camera to add one, or the picture itself) and remove
const CAM='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const picBtn=i=>i.pic?`<button type="button" class="ipic has" data-pic="${esc(i.pic.id)}"><img data-media="${esc(i.pic.id)}" alt="" hidden>${CAM}<span class="vh">${esc(tr('Picture of {a}',{a:i.text}))}</span></button>`
  :`<button type="button" class="ipic" title="${esc(tr('Add a picture'))}">${CAM}<span class="vh">${esc(tr('Add a picture to {a}',{a:i.text}))}</span></button>`;
const itemBody=i=>`<label class="ck"><input type="checkbox"${i.done?' checked':''}><span class="vh">${esc(i.done?tr('Untick {a}',{a:i.text}):tr('Tick {a}',{a:i.text}))}</span></label><input class="itx" value="${esc(i.text)}" aria-label="${esc(tr('Item'))}" maxlength="300" autocomplete="off" enterkeyhint="next">${picBtn(i)}<button type="button" class="x" aria-label="${esc(tr('Remove {a}',{a:i.text}))}">×</button>`;
function drawAisles(ul,list,amap){
  ul.innerHTML=byAisle(list,amap).map(g=>`<li class="agrp"><h3 class="aisleh">${esc(aisleName(g.aisle))}</h3><ul class="ntitems">${g.items.map(i=>`<li data-id="${esc(i.id)}"><button type="button" class="aib" data-a="${g.aisle}" aria-label="${esc(tr('Aisle for {a}: {b}',{a:i.text,b:aisleName(g.aisle)}))}" title="${esc(tr('Change aisle'))}">${AISLESVG}</button>${itemBody(i)}</li>`).join('')}</ul></li>`).join('');
}
const AISLESVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h10M4 17h6"/><path d="m16 15 3 3-3 3"/></svg>';
// a list's items; the one being typed in keeps its box (and the cursor in it)
function drawItems(ul,list,editing,grip){
  const keep=editing&&ul.querySelector(`li[data-id="${CSS.escape(editing)}"]`);
  const html=i=>`<li data-id="${esc(i.id)}"${i.pic?' class="hp"':''}>${grip?`<button type="button" class="grip" aria-label="${esc(tr('Move {a}',{a:i.text}))}" aria-describedby="ntMoveHint">${GRIP}</button>`:''}${itemBody(i)}</li>`;
  if(!keep){ul.innerHTML=list.map(html).join('');return}
  // rebuild around the item being edited
  const frag=document.createElement('template');frag.innerHTML=list.map(html).join('');
  const neu=frag.content.querySelector(`li[data-id="${CSS.escape(editing)}"]`);
  if(neu){const box=keep.querySelector('.itx'),val=box.value;neu.replaceWith(keep);keep.querySelector('input[type=checkbox]').checked=!!list.find(i=>i.id===editing).done;box.value=val}
  ul.replaceChildren(...frag.content.childNodes);
}
const fit=t=>{t.style.height='auto';t.style.height=Math.min(t.scrollHeight+2,innerHeight*.6)+'px'};
// a change to the open note: through the engine, then saved (a new note only once something is in it)
function change(fn){
  const n=fn(cur,Date.now(),me());if(n===cur)return;cur=n;
  if(isNew&&emptyNote(n)){return}
  isNew=false;commit(n);
}
$('#ntT').addEventListener('input',e=>change((n,t,b)=>edit(n,{title:e.target.value.slice(0,120)},t,b)));
$('#ntB').addEventListener('input',e=>{fit(e.target);change((n,t,b)=>edit(n,{body:e.target.value},t,b))});
$('#ntPin').onclick=()=>{change((n,t,b)=>edit(n,{pinned:!n.pinned},t,b));ntFill(false)};
$('#ntCol').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;change((n,t,by)=>edit(n,{color:b.dataset.c},t,by));ntFill(false)};
$('#ntMode').onclick=()=>{$('#ntMore').open=false;change((n,t,b)=>n.list?toText(n,t,b):toList(n,t,b));ntFill(true);(cur.list?$('#ntAdd'):$('#ntB')).focus()};
$('#ntUncheck').onclick=()=>{$('#ntMore').open=false;change(uncheckAll);ntFill(true)};
$('#ntClear').onclick=()=>{$('#ntMore').open=false;change(clearDone);ntFill(true)};
$('#ntDel').onclick=()=>{const n=cur;ntDlg.close();if(isNew)return;
  change((x,t,b)=>edit(x,{deleted:true},t,b));
  toast(tr('Deleted {d}',{d:n.title||tr(n.list?'the list':'the note')}),()=>{const x=byId(n.id);if(x){cur=x;change((y,t,b)=>edit(y,{deleted:false},t,b))}})};
$('#ntC').onclick=()=>ntDlg.close();
ntDlg.addEventListener('click',e=>{if(e.target===ntDlg)ntDlg.close()});
// closing: a note left empty goes (as an empty note does in a paper notebook), and changes go up now
ntDlg.addEventListener('close',()=>{if(recording())stopRecording(false);$('#ntMsg').textContent='';const n=byId(cur.id);
  if(n&&emptyNote(n)&&!n.deleted)change((x,t,b)=>edit(x,{deleted:true},t,b));
  const x=byId(cur.id);if(x&&sendT.has(x.id)){clearTimeout(sendT.get(x.id));sendT.delete(x.id);pushNote(x)}});
document.addEventListener('click',e=>{const m=$('#ntMore');if(m.open&&!m.contains(e.target))m.open=false});
// the checklist: add with Enter (and keep typing the next), tick, edit, remove
$('#ntAdd').addEventListener('keydown',e=>{if(e.key!=='Enter'||e.isComposing)return;e.preventDefault();const v=e.target.value;if(!v.trim())return;
  e.target.value='';change((n,t,b)=>addItem(n,v,t,b));ntFill(false)});
$('#ntAdd').addEventListener('paste',e=>{const v=e.clipboardData&&e.clipboardData.getData('text');if(!v||!v.includes('\n'))return;e.preventDefault();change((n,t,b)=>addItem(n,v,t,b));ntFill(false)});
for(const ul of ['#ntTodo','#ntDone']){const el=$(ul);
  el.addEventListener('change',e=>{if(e.target.type!=='checkbox')return;const id=e.target.closest('li').dataset.id;change((n,t,b)=>setItem(n,id,{done:e.target.checked},t,b));ntFill(false)});
  el.addEventListener('input',e=>{if(!e.target.classList.contains('itx'))return;const id=e.target.closest('li').dataset.id;change((n,t,b)=>setItem(n,id,{text:e.target.value},t,b))});
  el.addEventListener('focusout',e=>{if(e.target.classList.contains('itx')&&!e.target.value.trim()){const id=e.target.closest('li').dataset.id;change((n,t,b)=>removeItem(n,id,t,b));setTimeout(()=>ntFill(false))}});
  el.addEventListener('keydown',e=>{if(!e.target.classList.contains('itx'))return;
    if(e.key==='Enter'){e.preventDefault();$('#ntAdd').focus()}
    else if(e.key==='Backspace'&&!e.target.value){e.preventDefault();const li=e.target.closest('li'),prev=li.previousElementSibling;change((n,t,b)=>removeItem(n,li.dataset.id,t,b));ntFill(false);(prev?prev.querySelector('.itx'):$('#ntAdd')).focus()}});
  el.addEventListener('click',e=>{const x=e.target.closest('.x');if(!x)return;const id=x.closest('li').dataset.id;change((n,t,b)=>removeItem(n,id,t,b));ntFill(false);$('#ntAdd').focus()})}

// a picture on one item: the camera adds one (Android offers the camera or the gallery); the picture opens large,
// to replace or remove
let picFor=null;
for(const ul of ['#ntTodo','#ntDone'])$(ul).addEventListener('click',async e=>{const b=e.target.closest('.ipic');if(!b)return;
  const id=b.closest('li').dataset.id,it=(cur.items||[]).find(i=>i.id===id);if(!it)return;
  if(!it.pic){picFor=id;$('#itpF').click();return}
  const img=b.querySelector('img');let src=img&&img.src;if(!src){const bl=await mediaBlob(it.pic.id).catch(()=>null);if(!bl){$('#ntMsg').textContent=tr('That picture isn\'t on this phone yet. Try again with internet.');return}src=URL.createObjectURL(bl)}
  openItemPic(src,it.text,{replace:()=>{picFor=id;$('#itpF').click()},remove:()=>{change((n,t,by)=>setItem(n,id,{pic:null},t,by));ntFill(false);$('#ntMsg').textContent=tr('Picture removed')}})});
$('#itpF').onchange=async e=>{const f=e.target.files[0],id=picFor;e.target.value='';picFor=null;if(!f||!id)return;
  $('#ntMsg').textContent=tr('Making the picture…');const m=await imageMedia(f);if(!m)return;$('#ntMsg').textContent='';
  change((n,t,by)=>setItem(n,id,{pic:{id:m.id,w:m.w,h:m.h}},t,by));ntFill(false);
  const b=document.querySelector(`#ntL li[data-id="${CSS.escape(id)}"] .ipic`);if(b)b.focus()};

// moving a thing to another aisle: the list remembers it (for the two of you)
$('#ntTodo').addEventListener('click',e=>{const b=e.target.closest('.aib');if(!b)return;const li=b.closest('li'),it=visibleItems(cur).todo.find(i=>i.id===li.dataset.id);if(!it)return;
  openAisle(it.text,b.dataset.a,a=>{change((n,t,by)=>setAisle(n,it.text,a,t,by));ntFill(false);say($('#ntLive'),tr('{a} moved to {b}',{a:it.text,b:aisleName(a)}))})});
$('#ntAis').onclick=()=>{change((n,t,b)=>edit(n,{aisles:!n.aisles},t,b));ntFill(false)};

// ----- putting things in order: drag (a grip on items; hold a card), or the keyboard -----
const GRIP='<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>';
const moveItemTo=(id,above,below)=>{change((n,t,b)=>moveItem(n,id,above,below,t,b));ntFill(false)};
sortable($('#ntTodo'),{item:'li[data-id]',handle:'.grip',can:()=>!(cur&&cur.aisles),lists:()=>[$('#ntTodo')],scroller:ntDlg,drop:moveItemTo,end:()=>ntFill(false)});
// arrow keys on an item's grip move it a place up or down
$('#ntTodo').addEventListener('keydown',e=>{const g=e.target.closest('.grip');if(!g||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;e.preventDefault();
  const id=g.closest('li').dataset.id,{todo}=visibleItems(cur),k=todo.findIndex(i=>i.id===id),to=k+(e.key==='ArrowUp'?-1:1);if(to<0||to>=todo.length)return;
  const rest=todo.filter(i=>i.id!==id);moveItemTo(id,rest[to-1]?rest[to-1].id:null,rest[to]?rest[to].id:null);
  const ng=$(`#ntTodo li[data-id="${CSS.escape(id)}"] .grip`);if(ng)ng.focus();
  say($('#ntLive'),tr('{a}: place {p} of {n}',{a:todo[k].text,p:to+1,n:todo.length}))});
// a note dropped among the pinned ones is pinned, among the others unpinned
const moveCard=(id,above,below,pinned)=>{for(const n of moveNote(NOTES.list,id,above,below,pinned,Date.now(),me()))commit(n)};
sortable($('#notes'),{item:'.ncard',hold:350,lists:()=>[$('#nPinG'),$('#nOthG')],can:()=>!NQ&&!SEL,
  start:()=>{$('#notes').classList.add('ndrag');$('#nPin').hidden=false;$('#nOthH').hidden=false;
    $('#nPinG').dataset.hint=tr('Drop here to pin');$('#nOthG').dataset.hint=tr('Drop here to unpin')},
  drop:(id,above,below,list)=>moveCard(id,above,below,list===$('#nPinG')),
  end:()=>{$('#notes').classList.remove('ndrag');renderNotes()}});
// Alt and an arrow key on a card move it a place earlier or later among its own (pinned or not)
for(const g of ['#nPinG','#nOthG'])$(g).addEventListener('keydown',e=>{
  if(!e.altKey||!/^Arrow(Up|Down|Left|Right)$/.test(e.key)||NQ||SEL)return;const c=e.target.closest('.ncard');if(!c)return;e.preventDefault();
  const pin=g==='#nPinG',grp=sortNotes(NOTES.list.slice()).filter(n=>!!n.pinned===pin),k=grp.findIndex(n=>n.id===c.dataset.id),to=k+(/Up|Left/.test(e.key)?-1:1);
  if(to<0||to>=grp.length)return;const rest=grp.filter(n=>n.id!==c.dataset.id);
  moveCard(c.dataset.id,rest[to-1]?rest[to-1].id:null,rest[to]?rest[to].id:null,pin);
  const nc=document.querySelector(`.ncard[data-id="${CSS.escape(c.dataset.id)}"] .nopen`);if(nc)nc.focus();
  say($('#nLive'),tr('{a}: place {p} of {n}',{a:noteName(grp[k]),p:to+1,n:grp.length}))});

// ----- page and Home -----
// ----- a new note, of any kind: one button, a menu (as in Google Keep) -----
const ICON={text:'<path d="M4 6h16M4 12h16M4 18h10"/>',list:'<rect x="3" y="4" width="6" height="6" rx="1"/><path d="m4.5 7 1.5 1.5L8.5 5.5M12 7h9M3 15h6v6H3zM12 18h9"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>',drawing:'<path d="M15 4l5 5L9 20H4v-5z"/><path d="M13 6l5 5"/>',
  audio:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'};
const KIND=[['text','Text'],['list','List'],['image','Image'],['drawing','Drawing'],['audio','Audio']];
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
for(const [b,m] of [['#nNew','#nNewMenu'],['#hNewBtn','#hNewMenu']]){const btn=$(b),menu=$(m);
  menu.innerHTML=KIND.map(([k,n])=>`<button type="button" role="menuitem" data-k="${k}" tabindex="-1">${icon(k)}<span>${tr(n)}</span></button>`).join('');
  const items=()=>[...menu.querySelectorAll('[role=menuitem]')];
  const open=v=>{menu.hidden=!v;btn.setAttribute('aria-expanded',v);if(v)items()[0].focus()};
  btn.onclick=()=>open(menu.hidden);
  menu.addEventListener('keydown',e=>{const L=items(),k=L.indexOf(document.activeElement);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();L[(k+(e.key==='ArrowDown'?1:L.length-1))%L.length].focus()}
    else if(e.key==='Home'||e.key==='End'){e.preventDefault();L[e.key==='Home'?0:L.length-1].focus()}
    else if(e.key==='Escape'){e.preventDefault();open(false);btn.focus()}
    else if(e.key==='Tab')open(false)});
  menu.onclick=e=>{const it=e.target.closest('[data-k]');if(!it)return;open(false);newOf(it.dataset.k)};
  document.addEventListener('click',e=>{if(!menu.hidden&&!btn.contains(e.target)&&!menu.contains(e.target))open(false)});
}
let imgFor=null;
function newOf(k){
  if(k==='text')startNote({});
  else if(k==='list')startNote({list:true});
  else if(k==='image'){imgFor='new';$('#nImgF').click()}
  else if(k==='drawing')openDraw(null).then(cv=>cv&&drawingMedia(cv)).then(m=>{if(m){startNote({});addTo(cur.id,m)}});
  else if(k==='audio'){startNote({});const id=cur.id;record(m=>addTo(id,m))}
}
// a picture, drawing or recording added to a note (by id: a recording may finish after its window closed)
function addTo(id,m){const n=byId(id)||(cur&&cur.id===id?cur:null);if(!n)return;
  const x=addMedia(n,m,Date.now(),me());if(cur&&cur.id===id){cur=x;isNew=false}commit(x);if(ntDlg.open&&cur.id===id)ntFill(false)}
$('#nImgF').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  if(imgFor==='new'){startNote({});}const id=cur.id;$('#ntMsg').textContent=tr('Making the picture…');
  const m=await imageMedia(f);if(m){$('#ntMsg').textContent='';addTo(id,m)}};
// the note window's own buttons: add a picture, a drawing, a recording; its labels
for(const [id,k,n] of [['#ntAddImg','image','Image'],['#ntAddDraw','drawing','Drawing'],['#ntAddRec','audio','Audio']])$(id).innerHTML=`${icon(k)}<span>${tr(n)}</span>`;
$('#ntAddImg').onclick=()=>{imgFor='add';$('#nImgF').click()};
$('#ntAddDraw').onclick=()=>{const id=cur.id;openDraw(null).then(cv=>cv&&drawingMedia(cv)).then(m=>{if(m)addTo(id,m)})};
$('#ntAddRec').onclick=()=>{const id=cur.id;record(m=>addTo(id,m))};
$('#ntLbl').onclick=()=>openLabels(cur,labels=>{change((n,t,b)=>setLabels(n,labels,t,b));ntFill(false)});
$('#ntMedia').onclick=async e=>{const w=e.target.closest('[data-id]');if(!w)return;const mid=w.dataset.id;
  if(e.target.closest('[data-see]')){const img=w.querySelector('img');if(img&&img.src)zoomOpen(img.src)}
  else if(e.target.closest('[data-rm]')){change((n,t,b)=>removeMedia(n,mid,t,b));ntFill(false);$('#ntMsg').textContent=tr('Removed')}
  else if(e.target.closest('[data-redraw]')){const id=cur.id,blob=await mediaBlob(mid).catch(()=>null);if(!blob)return;
    const cv=await openDraw(blob);if(!cv)return;const m=await drawingMedia(cv);if(!m)return;
    const n=byId(id);if(n){const x=replaceMedia(n,mid,m,Date.now(),me());if(cur.id===id)cur=x;commit(x);ntFill(false)}}};
$('#nStart').onclick=()=>{startNote({list:true,title:tr('Shopping list'),pinned:true});$('#ntAdd').focus()};
$('#nq').addEventListener('input',e=>{NQ=e.target.value;renderNotes()});
// a card's pin pins or unpins it there and then; the rest of the card opens the note
for(const g of ['#nPinG','#nOthG'])$(g).onclick=e=>{const c=e.target.closest('.ncard');if(!c)return;const id=c.dataset.id;
  if(SEL){pick(id);return}
  if(!e.target.closest('.npin'))return openNote(id);
  const n=byId(id);if(!n)return;const m=edit(n,{pinned:!n.pinned},Date.now(),me());commit(m);
  const p=document.querySelector(`.ncard[data-id="${CSS.escape(id)}"] .npin`);if(p)p.focus();
  say($('#nLive'),tr(m.pinned?'{a} pinned':'{a} unpinned',{a:noteName(m)}))};

// ----- choosing several notes, to delete them at once -----
let SHOWN=[];
function selBar(L){SHOWN=L.map(n=>n.id);const bar=$('#nSel');bar.hidden=!SEL;if(!SEL)return;
  for(const id of [...SEL])if(!SHOWN.includes(id)&&!byId(id))SEL.delete(id);   // gone meanwhile (deleted on the other phone)
  const k=SEL.size,all=SHOWN.length&&SHOWN.every(id=>SEL.has(id));
  $('#nSelN').textContent=k?tr.n(k,'{n} note chosen','{n} notes chosen'):tr('Tap the notes to delete');
  $('#nSelAll').textContent=tr(all?'Choose none':'Select all');$('#nSelDel').disabled=!k}
function selecting(on){SEL=on?new Set():null;renderNotes();
  if(on){const f=document.querySelector('#notes .nopen');(f||$('#nSelX')).focus()}else $('#nSelect').focus()}
function pick(id){SEL.has(id)?SEL.delete(id):SEL.add(id);renderNotes();
  const c=document.querySelector(`.ncard[data-id="${CSS.escape(id)}"] .nopen`);if(c)c.focus()}
$('#nSelect').onclick=()=>selecting(true);
$('#nSelX').onclick=()=>selecting(false);
$('#nSelAll').onclick=()=>{const all=SHOWN.every(id=>SEL.has(id));SEL=new Set(all?[]:SHOWN);renderNotes()};
$('#nSelDel').onclick=()=>{const ids=[...SEL];if(!ids.length)return;
  for(const n of setDeleted(NOTES.list,ids,true,Date.now(),me()))commit(n);
  selecting(false);
  toast(tr.n(ids.length,'Deleted {n} note','Deleted {n} notes'),()=>{for(const n of setDeleted(NOTES.list,ids,false,Date.now(),me()))commit(n)})};
// Escape, or leaving the page, stops choosing
addEventListener('keydown',e=>{if(e.key==='Escape'&&SEL&&!document.querySelector('dialog[open]')){e.preventDefault();selecting(false)}});
addEventListener('hashchange',()=>{if(SEL&&location.hash!=='#notes'){SEL=null;renderNotes()}});
$('#hNotes').onclick=e=>{const b=e.target.closest('[data-note]');if(b)openNote(b.dataset.note)};

// ----- the shared list (sync.js) -----
let warned=false;
// notes from the shared list: merged with this phone's, item by item; whatever this phone has newer goes up
export function applyNotes(remote,complete){
  const r=mergeNotes(NOTES.list,remote.map(cleanNote).filter(Boolean),complete);
  if(r.changed){NOTES.list=r.list.map(n=>compact(n,Date.now()));nsave();renderNotes()}
  for(const n of r.push)if(!sendT.has(n.id))pushNote(n);
}
// the Firestore rules on the server don't have notes yet: say so once, and keep them on this phone meanwhile
export function notesBlocked(){if(warned)return;warned=true;toast(tr('Notes can\'t be shared yet: the Firestore rules need publishing again (see firestore.rules). They\'re kept on this phone meanwhile.'),false)}
