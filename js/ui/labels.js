// Labels on notes: the chips that show only one label's notes (Notes page), choosing a note's labels
// (the note window), and renaming or deleting a label on all notes (the engine is engines/notes.js).
import {allLabels, cleanLabels, removeLabel, renameLabel} from '../engines/notes.js';
import {tr} from '../lang.js';
import {NOTES} from '../state.js';
import {commitNote, me, renderNotes} from './notes.js';
import {$, esc, norm} from '../util.js';

const TAG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.5"/></svg>';
let filter='';
// the label whose notes are shown ('' for all of them); one no note has any more is let go
export function labelFilter(){if(filter&&!allLabels(NOTES.list).some(l=>norm(l.name)===norm(filter)))filter='';return filter}
export function renderLabelChips(){
  const L=allLabels(NOTES.list),box=$('#nLabels'),f=labelFilter();box.hidden=!L.length;if(!L.length){box.innerHTML='';return}
  box.innerHTML=`<button type="button" class="fchip" data-l="" aria-pressed="${!f}">${tr('All')}</button>`
    +L.map(l=>`<button type="button" class="fchip" data-l="${esc(l.name)}" aria-pressed="${norm(f)===norm(l.name)}">${TAG}${esc(l.name)} <small>${l.count}</small></button>`).join('')
    +`<button type="button" class="fchip edl" data-edit>${tr('Edit labels')}</button>`;
}
$('#nLabels').onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if('edit' in b.dataset)return openManage();
  filter=b.dataset.l===filter?'':b.dataset.l;renderNotes()};
// a note's labels, small, on its card and in its window
export const labelChips=n=>(n.labels||[]).map(l=>`<span class="nlab">${esc(l)}</span>`).join('');

// ----- choosing a note's labels -----
const pickDlg=$('#lbl');let pick=null;
export function openLabels(n,change){pick={labels:[...(n.labels||[])],change};drawPick();$('#lblNew').value='';$('#lblNote').textContent='';pickDlg.showModal()}
function drawPick(){
  const names=[...new Set([...allLabels(NOTES.list).map(l=>l.name),...pick.labels])].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'})),has=l=>pick.labels.some(x=>norm(x)===norm(l));
  $('#lblList').innerHTML=names.length?names.map(l=>`<label class="opt lblopt"><input type="checkbox" data-l="${esc(l)}"${has(l)?' checked':''}><span>${esc(l)}</span></label>`).join('')
    :`<p class="note">${tr('No labels yet. Make the first one above.')}</p>`;
}
$('#lblList').onchange=e=>{const l=e.target.dataset.l;if(l==null)return;
  pick.labels=e.target.checked?[...pick.labels,l]:pick.labels.filter(x=>norm(x)!==norm(l));pick.change(cleanLabels(pick.labels))};
const addNew=()=>{const v=$('#lblNew').value.replace(/\s+/g,' ').trim();if(!v)return;
  if(pick.labels.length>=20){$('#lblNote').textContent=tr('A note can have up to 20 labels.');return}
  pick.labels=cleanLabels([...pick.labels,v]);pick.change(pick.labels);$('#lblNew').value='';drawPick();
  $('#lblNote').textContent=tr('Label {a} added',{a:v.slice(0,30)})};
$('#lblAdd').onclick=addNew;
$('#lblNew').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addNew()}});
$('#lblDone').onclick=$('#lblC').onclick=()=>pickDlg.close();
pickDlg.addEventListener('click',e=>{if(e.target===pickDlg)pickDlg.close()});

// ----- renaming or deleting a label on every note -----
const mdlg=$('#lbls');
function openManage(){drawManage();mdlg.showModal()}
function drawManage(){
  const L=allLabels(NOTES.list);
  $('#lblsList').innerHTML=L.length?L.map(l=>`<div class="lblrow" data-l="${esc(l.name)}"><input value="${esc(l.name)}" maxlength="30" aria-label="${esc(tr('Name of the label {a}',{a:l.name}))}"><small>${esc(tr.n(l.count,'{n} note','{n} notes'))}</small><button type="button" class="x" data-del aria-label="${esc(tr('Delete the label {a}',{a:l.name}))}">×</button></div>`).join('')
    :`<p class="note">${tr('No labels left.')}</p>`;
}

const rename=input=>{const row=input.closest('.lblrow'),from=row.dataset.l,to=input.value.replace(/\s+/g,' ').trim().slice(0,30);
  if(!to||to===from){input.value=from;return}
  for(const n of renameLabel(NOTES.list,from,to,Date.now(),me()))commitNote(n);
  if(norm(filter)===norm(from))filter=to;drawManage();renderNotes()};
$('#lblsList').addEventListener('change',e=>{if(e.target.tagName==='INPUT')rename(e.target)});
$('#lblsList').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();e.target.blur()}});
$('#lblsList').onclick=e=>{const b=e.target.closest('[data-del]');if(!b)return;const name=b.closest('.lblrow').dataset.l;
  if(!confirm(tr('Delete the label {a}? The notes stay, without it.',{a:name})))return;
  for(const n of removeLabel(NOTES.list,name,Date.now(),me()))commitNote(n);drawManage();renderNotes()};
$('#lblsC').onclick=()=>mdlg.close();
mdlg.addEventListener('click',e=>{if(e.target===mdlg)mdlg.close()});
