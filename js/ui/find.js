// Search everything: one box for expenses (and the things on their receipts), notes and lists, calendar
// events, chores, meals, documents and prices. The button in the top bar, or Ctrl+K or / on a keyboard.
import {priceHistory, priceList} from '../engines/prices.js';
import {searchAll} from '../engines/search.js';
import {LOC, tr} from '../lang.js';
import {efmt, HUB, LG, NOTES} from '../state.js';
import {openChore} from './chores.js';
import {kindName, openDoc} from './docs.js';
import {openEvent} from './event.js';
import {openEntry} from './expenses.js';
import {showMeal} from './meals.js';
import {openNote} from './notes.js';
import {showPrices} from './prices.js';
import {$, esc} from '../util.js';

const dlg=$('#findDlg'),MAX=6;
const day=d=>d?new Date(d+'T12:00').toLocaleDateString(LOC,{day:'numeric',month:'short',year:'numeric'}):'';
const GROUPS=()=>[['expense',tr('Expenses')],['note',tr('Notes')],['event',tr('Calendar')],['chore',tr('Chores')],['meal',tr('Meals')],['doc',tr('Documents')],['price',tr('Prices')]];
let more=new Set();
function run(){
  const q=$('#fq').value.trim();
  if(!q){$('#fRes').innerHTML='';$('#fN').textContent='';return}
  const R=searchAll({entries:LG.entries,notes:NOTES.list,hub:HUB.list},q,kindName);
  const ex=new Map(LG.entries.map(e=>[e.id,e]));
  R.price=priceList(priceHistory(LG.entries),q).map(x=>({id:x.name,title:x.name,date:x.last.date,hit:tr('{p} at {s}',{p:efmt(x.last.unit),s:x.last.store||tr('a shop')})}));
  let n=0;
  $('#fRes').innerHTML=GROUPS().map(([k,name])=>{const L=R[k];if(!L.length)return '';n+=L.length;const shown=more.has(k)?L:L.slice(0,MAX);
    return `<section class="fgrp"><h3>${esc(name)} <small>${L.length}</small></h3><ul>${shown.map(x=>{
      const e=k==='expense'&&ex.get(x.id),title=x.title||(e&&e.type==='payment'?tr('Payment'):tr('Untitled'));
      const sub=[k==='price'?'':day(x.date),e?efmt(e.amount):'',x.hit].filter(Boolean).join(' · ');
      return `<li><button type="button" class="fres" data-k="${k}" data-id="${esc(x.id)}"><b>${esc(title)}</b>${sub?`<small>${esc(sub)}</small>`:''}</button></li>`}).join('')}</ul>${L.length>shown.length?`<button type="button" class="link fmore" data-more="${k}">${esc(tr('Show all {n}',{n:L.length}))}</button>`:''}</section>`}).join('')
    ||`<p class="note">${esc(tr('Nothing found for "{q}".',{q}))}</p>`;
  $('#fN').textContent=n?tr.n(n,'{n} found','{n} found'):'';
}
export function openFind(){more=new Set();if(!dlg.open)dlg.showModal();$('#fq').select();$('#fq').focus();run()}
let t=null;
$('#fq').addEventListener('input',()=>{clearTimeout(t);more=new Set();t=setTimeout(run,120)});
$('#fq').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const f=$('#fRes .fres');if(f)f.click()}});
$('#fRes').onclick=e=>{const m=e.target.closest('[data-more]');if(m){more.add(m.dataset.more);run();return}
  const b=e.target.closest('.fres');if(!b)return;const {k,id}=b.dataset;dlg.close();
  if(k==='expense'){location.hash='#expenses';openEntry(id)}else if(k==='note'){location.hash='#notes';openNote(id)}
  else if(k==='event'){location.hash='#calendar';openEvent(id)}else if(k==='chore'){location.hash='#chores';openChore(id)}
  else if(k==='meal')showMeal(id);else if(k==='doc'){location.hash='#docs';openDoc(id)}else if(k==='price')showPrices(id)};
$('#findBtn').onclick=openFind;$('#fC').onclick=()=>dlg.close();
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
// Ctrl+K anywhere, or / when not typing
addEventListener('keydown',e=>{
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement&&document.activeElement.tagName)||document.activeElement&&document.activeElement.isContentEditable;
  if((e.key==='k'||e.key==='K')&&(e.ctrlKey||e.metaKey)&&!e.altKey){e.preventDefault();openFind()}
  else if(e.key==='/'&&!typing&&!e.ctrlKey&&!e.metaKey&&!document.querySelector('dialog[open]')){e.preventDefault();openFind()}
});
