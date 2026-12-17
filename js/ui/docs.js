// The Documents page: warranties, contracts, insurance, manuals... with photos and the day each runs out;
// and the document window.
import {docState} from '../engines/calendar.js';
import {liveOf} from '../engines/hub.js';
import {tr} from '../lang.js';
import {HUB} from '../state.js';
import {addRecord, backdropCloses, editRecord, fmtDay, hubById, onHub, options, removeRecord} from './hub.js';
import {fillMedia, imageMedia} from './notemedia.js';
import {zoomOpen} from './pictures.js';
import {$, esc, norm, today} from '../util.js';

const KINDS=()=>[['warranty',tr('Warranty')],['contract',tr('Contract')],['insurance',tr('Insurance')],['manual',tr('Manual')],['id',tr('ID or card')],['other',tr('Other')]];
export const kindName=k=>(KINDS().find(x=>x[0]===k)||KINDS()[5])[1];
const ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/></svg>';
// how a document stands, said simply
export function stateText(d,t=today()){
  const s=docState(d,t);
  return s.state==='none'?'':s.state==='expired'?tr('Ran out on {d}',{d:fmtDay(d.expires,{day:'numeric',month:'short',year:'numeric'})})
    :s.days===0?tr('Runs out today'):s.state==='soon'?tr.n(s.days,'Runs out in {n} day','Runs out in {n} days'):tr('Until {d}',{d:fmtDay(d.expires,{day:'numeric',month:'short',year:'numeric'})});
}
let Q='';
export function renderDocs(){
  const t=today(),all=liveOf(HUB.list,'doc'),q=norm(Q.trim());
  const rank=d=>{const s=docState(d,t).state;return s==='expired'||s==='soon'?0:1};
  const L=all.filter(d=>!q||norm(d.title+' '+d.note+' '+kindName(d.cat)).includes(q))
    .sort((a,b)=>rank(a)-rank(b)||(rank(a)===0?(a.expires<b.expires?-1:1):a.title.localeCompare(b.title)));
  $('#dcEmpty').hidden=!!all.length;$('#dcFind').hidden=all.length<4;
  $('#dcL').innerHTML=L.map(d=>{const s=docState(d,t).state,p=(d.pics||[])[0];
    return `<li><button type="button" class="dcr" data-id="${esc(d.id)}"><span class="dth">${p?`<img data-media="${esc(p.id)}" alt="" hidden>`:''}${ICON}</span><span class="dct"><b>${esc(d.title)}</b><small>${esc(kindName(d.cat))}</small></span>${s!=='none'?`<span class="dst ${s}">${esc(stateText(d,t))}</span>`:''}</button></li>`}).join('')
    ||(all.length?`<li class="empty">${tr('No documents match.')}</li>`:'');
  fillMedia($('#dcL'));
}
onHub(renderDocs);
$('#dq').addEventListener('input',e=>{Q=e.target.value;renderDocs()});
$('#dcL').onclick=e=>{const b=e.target.closest('[data-id]');if(b)openDoc(b.dataset.id)};
$('#dcNew').onclick=()=>openDoc(null);

// ----- the document window: changes are kept when Save is pressed -----
const dlg=$('#dc');let cur=null,pics=[];
const say=m=>{$('#dcM').textContent=m};
function drawPics(){
  $('#dcP').innerHTML=pics.map((p,k)=>`<div class="dcpic"><button type="button" class="dcsee" data-see="${k}"><img data-media="${esc(p.id)}" alt="" hidden><span class="vh">${tr('See picture {n}',{n:k+1})}</span></button><button type="button" class="x" data-rm="${k}" aria-label="${esc(tr('Remove picture {n}',{n:k+1}))}">×</button></div>`).join('');
  fillMedia($('#dcP'));
}
export function openDoc(id){
  cur=id?hubById(id):null;pics=cur?[...(cur.pics||[])]:[];
  $('#dcH').textContent=cur?tr('Document'):tr('New document');
  $('#dcT').value=cur?cur.title:'';options($('#dcK'),KINDS(),cur?cur.cat:'warranty');$('#dcX').value=cur?cur.expires:'';
  const R=[['0',tr('No reminder')],['7',tr('1 week before')],['30',tr('1 month before')],['90',tr('3 months before')]],r=String(cur?cur.remind:30);
  if(!R.some(x=>x[0]===r))R.push([r,tr.n(+r,'{n} day before','{n} days before')]);
  options($('#dcR'),R,r);
  $('#dcN').value=cur?cur.note:'';say('');$('#dcDel').hidden=!cur;drawPics();
  dlg.showModal();if(!cur)$('#dcT').focus();
}
$('#dcAdd').onclick=()=>$('#dcF').click();
$('#dcF').onchange=async e=>{const files=[...e.target.files];e.target.value='';
  for(const f of files){if(pics.length>=20)break;say(tr('Making the picture…'));const m=await imageMedia(f,say);if(m){pics.push({id:m.id,w:m.w,h:m.h});say('')}}
  drawPics()};
$('#dcP').onclick=e=>{const s=e.target.closest('[data-see]'),r=e.target.closest('[data-rm]');
  if(s){const img=s.querySelector('img');if(img&&img.src)zoomOpen(img.src)}
  else if(r){pics.splice(+r.dataset.rm,1);drawPics();say(tr('Removed'));$('#dcAdd').focus()}};
$('#dcS').onclick=()=>{
  const f={title:$('#dcT').value.trim(),cat:$('#dcK').value,expires:$('#dcX').value,remind:+$('#dcR').value,note:$('#dcN').value,pics};
  if(!f.title){say(tr('Give it a name.'));$('#dcT').focus();return}
  if(cur)editRecord(hubById(cur.id)||cur,f);else addRecord('doc',f);
  dlg.close();
};
$('#dcDel').onclick=()=>{const r=cur&&hubById(cur.id);dlg.close();if(r)removeRecord(r)};
$('#dcC').onclick=()=>dlg.close();
backdropCloses(dlg);
