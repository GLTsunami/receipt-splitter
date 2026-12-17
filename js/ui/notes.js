// The Notes page, the note window and the notes card on Home: shared notes and checklists.
// All changes go through js/engines/notes.js; this module draws them, saves and sends them.
import {addItem, cleanNote, clearDone, COLORS, compact, edit, listCount, mergeNotes, moveItem, moveNote, newNote, removeItem, searchNotes, setItem, sortNotes, toList, toText, uncheckAll, visibleItems} from '../engines/notes.js';
import {LOC, tr} from '../lang.js';
import {nm, NOTES, notesNews, nsave, pushNote, SYNC, synced} from '../state.js';
import {dragging, say, sortable} from './drag.js';
import {newMark} from './expenses.js';
import {toast} from './feedback.js';
import {$, esc, uid} from '../util.js';

// the colours a note can have (shown as a tint of the theme's own card colour)
const CNAME={'':'Default',yellow:'Yellow',green:'Green',blue:'Blue',pink:'Pink',purple:'Purple',grey:'Grey'};
const me=()=>synced()&&SYNC.me||'';
let NQ='',NNEWS=new Map();

// ----- saving: on this device at once, to the shared list a moment later (typing doesn't send every key) -----
const sendT=new Map();
function commit(n){
  const i=NOTES.list.findIndex(x=>x.id===n.id);
  if(i<0)NOTES.list.push(n);else NOTES.list[i]=n;
  nsave();renderNotes();
  clearTimeout(sendT.get(n.id));sendT.set(n.id,setTimeout(()=>{sendT.delete(n.id);const x=NOTES.list.find(y=>y.id===n.id);if(x)pushNote(x)},700));
}
const byId=id=>NOTES.list.find(n=>n.id===id);
const emptyNote=n=>!n.title.trim()&&!n.body.trim()&&!visibleItems(n).todo.length&&!visibleItems(n).done.length;

// ----- the cards -----
function notePreview(n){
  if(n.list){const {todo,done}=visibleItems(n),shown=todo.slice(0,8);
    return `<ul class="nck">${shown.map(i=>`<li>${esc(i.text)}</li>`).join('')}</ul>${todo.length>shown.length?`<small>${esc(tr('and {n} more',{n:todo.length-shown.length}))}</small>`:''}${done.length?`<small>${esc(tr.n(done.length,'{n} ticked item','{n} ticked items'))}</small>`:''}${!todo.length&&!done.length?`<small>${tr('Empty list')}</small>`:''}`}
  const lines=n.body.split('\n').filter(s=>s.trim()).slice(0,8);
  return lines.length?`<p class="nprev">${lines.map(esc).join('<br>')}</p>`:`<small>${tr('Empty note')}</small>`;
}
// A card: the note (a button that opens it) and, always in sight, its pin (pressed when pinned).
// The pin's name is the same either way, with the note's title; aria-pressed says whether it is pinned.
const noteName=n=>n.title||tr(n.list?'Untitled list':'Untitled note');
const cardHTML=n=>`<div class="ncard${n.color?' nc-'+n.color:''}${n.pinned?' pinned':''}" data-id="${esc(n.id)}"><button type="button" class="nopen" aria-describedby="nMoveHint">${n.title?`<b>${esc(n.title)}</b>`:''}${notePreview(n)}${NNEWS.has(n.id)?`<span class="nnew">${newMark(NNEWS.get(n.id))}</span>`:''}</button><button type="button" class="npin" aria-pressed="${!!n.pinned}" aria-label="${esc(tr('Pin {a}',{a:noteName(n)}))}" title="${esc(tr(n.pinned?'Unpin':'Pin'))}">${PINSVG}</button></div>`;
export function renderNotes(){
  if(dragging())return;          // drawn again when the drag ends
  const N=notesNews();NNEWS=N.kind;
  const dot=$('#navNotesNew');dot.hidden=!NNEWS.size;
  const all=sortNotes(NOTES.list.slice()),L=searchNotes(all,NQ),pin=L.filter(n=>n.pinned),oth=L.filter(n=>!n.pinned);
  $('#nPin').hidden=!pin.length;$('#nPinG').innerHTML=pin.map(cardHTML).join('');
  $('#nOthG').innerHTML=oth.map(cardHTML).join('');$('#nOthH').hidden=!pin.length||!oth.length;
  $('#nEmpty').hidden=!!all.length;$('#nFind').hidden=!all.length;$('#nNone').hidden=!all.length||!!L.length;
  renderHomeNotes(all);
  if(ntDlg.open)ntFill(false);
}
// Home: the pinned notes first, then the latest, three at most
function renderHomeNotes(all){
  const H=all.slice(0,3);
  $('#hNotes').innerHTML=H.length?H.map(n=>{const c=listCount(n),sub=n.list?(c.todo?tr.n(c.todo,'{n} to do','{n} to do'):tr('All ticked')):(n.body.split('\n').find(s=>s.trim())||'');
    return `<li><button type="button" class="lrow" data-note="${esc(n.id)}"><span class="lt"><b>${n.pinned?`<span class="vh">${tr('Pinned note')}: </span>`:''}${esc(n.title||(n.list?tr('Untitled list'):tr('Untitled note')))}</b><small>${NNEWS.has(n.id)?newMark(NNEWS.get(n.id)):''}${esc(sub)}</small></span>${n.pinned?`<span class="npinm" aria-hidden="true">${PINSVG}</span>`:''}</button></li>`}).join('')
    :`<li class="empty">${tr('A shopping list, or anything you both need to remember.')}</li>`;
}
const PINSVG='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/></svg>';

// ----- the note window -----
const ntDlg=$('#nt');let cur=null,isNew=false;
function openNote(id){const n=byId(id);if(!n)return;cur=n;isNew=false;showNote()}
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
    if(!dragging()){drawItems($('#ntTodo'),todo,editing,true);drawItems($('#ntDone'),done,editing)}
    $('#ntDoneW').hidden=!done.length;$('#ntDoneS').textContent=tr.n(done.length,'{n} ticked item','{n} ticked items');
  }
  ntDlg.className='sheet ntdlg'+(n.color?' nc-'+n.color:'');
  $('#ntCol').innerHTML=COLORS.map(c=>`<button type="button" role="radio" class="ncsw${c?' nc-'+c:''}" data-c="${c}" aria-checked="${n.color===c}" title="${esc(tr(CNAME[c]))}"><span class="vh">${esc(tr(CNAME[c]))}</span></button>`).join('');
  const when=n.updated?new Date(n.updated).toLocaleString(LOC,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
  $('#ntFoot').textContent=isNew?'':n.by&&synced()?tr('Changed by {a}, {d}',{a:nm(n.by),d:when}):tr('Changed {d}',{d:when});
}
// a list's items; the one being typed in keeps its box (and the cursor in it)
function drawItems(ul,list,editing,grip){
  const keep=editing&&ul.querySelector(`li[data-id="${CSS.escape(editing)}"]`);
  const html=i=>`<li data-id="${esc(i.id)}">${grip?`<button type="button" class="grip" aria-label="${esc(tr('Move {a}',{a:i.text}))}" aria-describedby="ntMoveHint">${GRIP}</button>`:''}<label class="ck"><input type="checkbox"${i.done?' checked':''}><span class="vh">${esc(i.done?tr('Untick {a}',{a:i.text}):tr('Tick {a}',{a:i.text}))}</span></label><input class="itx" value="${esc(i.text)}" aria-label="${esc(tr('Item'))}" maxlength="300" autocomplete="off" enterkeyhint="next"><button type="button" class="x" aria-label="${esc(tr('Remove {a}',{a:i.text}))}">×</button></li>`;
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
ntDlg.addEventListener('close',()=>{const n=byId(cur.id);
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

// ----- putting things in order: drag (a grip on items; hold a card), or the keyboard -----
const GRIP='<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></g></svg>';
const moveItemTo=(id,above,below)=>{change((n,t,b)=>moveItem(n,id,above,below,t,b));ntFill(false)};
sortable($('#ntTodo'),{item:'li[data-id]',handle:'.grip',lists:()=>[$('#ntTodo')],scroller:ntDlg,drop:moveItemTo,end:()=>ntFill(false)});
// arrow keys on an item's grip move it a place up or down
$('#ntTodo').addEventListener('keydown',e=>{const g=e.target.closest('.grip');if(!g||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;e.preventDefault();
  const id=g.closest('li').dataset.id,{todo}=visibleItems(cur),k=todo.findIndex(i=>i.id===id),to=k+(e.key==='ArrowUp'?-1:1);if(to<0||to>=todo.length)return;
  const rest=todo.filter(i=>i.id!==id);moveItemTo(id,rest[to-1]?rest[to-1].id:null,rest[to]?rest[to].id:null);
  const ng=$(`#ntTodo li[data-id="${CSS.escape(id)}"] .grip`);if(ng)ng.focus();
  say($('#ntLive'),tr('{a}: place {p} of {n}',{a:todo[k].text,p:to+1,n:todo.length}))});
// a note dropped among the pinned ones is pinned, among the others unpinned
const moveCard=(id,above,below,pinned)=>{for(const n of moveNote(NOTES.list,id,above,below,pinned,Date.now(),me()))commit(n)};
sortable($('#notes'),{item:'.ncard',hold:350,lists:()=>[$('#nPinG'),$('#nOthG')],can:()=>!NQ,
  start:()=>{$('#notes').classList.add('ndrag');$('#nPin').hidden=false;$('#nOthH').hidden=false;
    $('#nPinG').dataset.hint=tr('Drop here to pin');$('#nOthG').dataset.hint=tr('Drop here to unpin')},
  drop:(id,above,below,list)=>moveCard(id,above,below,list===$('#nPinG')),
  end:()=>{$('#notes').classList.remove('ndrag');renderNotes()}});
// Alt and an arrow key on a card move it a place earlier or later among its own (pinned or not)
for(const g of ['#nPinG','#nOthG'])$(g).addEventListener('keydown',e=>{
  if(!e.altKey||!/^Arrow(Up|Down|Left|Right)$/.test(e.key)||NQ)return;const c=e.target.closest('.ncard');if(!c)return;e.preventDefault();
  const pin=g==='#nPinG',grp=sortNotes(NOTES.list.slice()).filter(n=>!!n.pinned===pin),k=grp.findIndex(n=>n.id===c.dataset.id),to=k+(/Up|Left/.test(e.key)?-1:1);
  if(to<0||to>=grp.length)return;const rest=grp.filter(n=>n.id!==c.dataset.id);
  moveCard(c.dataset.id,rest[to-1]?rest[to-1].id:null,rest[to]?rest[to].id:null,pin);
  const nc=document.querySelector(`.ncard[data-id="${CSS.escape(c.dataset.id)}"] .nopen`);if(nc)nc.focus();
  say($('#nLive'),tr('{a}: place {p} of {n}',{a:noteName(grp[k]),p:to+1,n:grp.length}))});

// ----- page and Home -----
$('#nNewText').onclick=()=>startNote({});
$('#nNewList').onclick=$('#hNewList').onclick=()=>startNote({list:true});
$('#nStart').onclick=()=>{startNote({list:true,title:tr('Shopping list'),pinned:true});$('#ntAdd').focus()};
$('#nq').addEventListener('input',e=>{NQ=e.target.value;renderNotes()});
// a card's pin pins or unpins it there and then; the rest of the card opens the note
for(const g of ['#nPinG','#nOthG'])$(g).onclick=e=>{const c=e.target.closest('.ncard');if(!c)return;const id=c.dataset.id;
  if(!e.target.closest('.npin'))return openNote(id);
  const n=byId(id);if(!n)return;const m=edit(n,{pinned:!n.pinned},Date.now(),me());commit(m);
  const p=document.querySelector(`.ncard[data-id="${CSS.escape(id)}"] .npin`);if(p)p.focus();
  say($('#nLive'),tr(m.pinned?'{a} pinned':'{a} unpinned',{a:noteName(m)}))};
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
