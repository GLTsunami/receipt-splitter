// Backup, restore and the spreadsheet export.
import {CAT, catOf, cleanEntry, METHOD, other} from '../engines/ledger.js';
import {LG, live, lsave, nm, persistOnce, push, S, save} from '../state.js';
import {renderLedger} from './expenses.js';
import {renderAll} from './split.js';
import {$, today} from '../util.js';

// ----- backup, merge and spreadsheet -----
async function giveFile(text,name,type){
  const file=new File([text],name,{type});
  try{if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:name});return}}
  catch(e){if(e&&e.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.append(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);
}
$('#expB').onclick=()=>giveFile(JSON.stringify({app:'receipt-splitter',v:1,exported:new Date().toISOString(),names:S.names,entries:LG.entries}),`receipt-splitter-backup-${today()}.json`,'application/json');
$('#csvB').onclick=()=>{
  const q=v=>{let s=String(v);if(/^[=+\-@]/.test(s)&&isNaN(+s))s="'"+s;return `"${s.replace(/"/g,'""')}"`};
  const rows=[['Date','Type','Description','Category','Amount','Paid by','Split',`${nm('a')} share`,`${nm('b')} share`]];
  for(const e of live().sort((x,y)=>x.date.localeCompare(y.date)))rows.push(e.type==='payment'?[e.date,'Payment',`${nm(e.from)} paid ${nm(other(e.from))}`,'',e.amount,nm(e.from),'','','']:[e.date,'Expense',e.desc,CAT[catOf(e)].n,e.amount,nm(e.paidBy),METHOD[e.method]||'',e.owe.a,e.owe.b]);
  giveFile('﻿'+rows.map(r=>r.map(q).join(',')).join('\r\n'),`shared-expenses-${today()}.csv`,'text/csv');
};
$('#impB').onclick=()=>$('#impF').click();
$('#impF').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  const note=$('#lnote');let d;
  try{d=JSON.parse(await f.text())}catch(err){d=null}
  if(!d||d.app!=='receipt-splitter'||!Array.isArray(d.entries)){note.textContent='That file isn\'t a Receipt splitter backup.';return}
  const byId=new Map(LG.entries.map(x=>[x.id,x]));let add=0,upd=0,skip=0;
  for(const raw of d.entries){const x=cleanEntry(raw);if(!x){skip++;continue}const cur=byId.get(x.id);
    if(!cur){LG.entries.push(x);byId.set(x.id,x);push(x);add++}else if(x.updated>(cur.updated||0)){for(const k of Object.keys(cur))delete cur[k];Object.assign(cur,x);push(cur);upd++}}
  let names='';const fn=d.names;
  if(fn&&typeof fn.a==='string'&&typeof fn.b==='string'&&fn.a.trim()&&fn.b.trim()){
    const A=fn.a.trim().slice(0,20),B=fn.b.trim().slice(0,20);
    if(S.names.a==='Me'&&S.names.b==='Partner'){S.names={a:A,b:B};save();$('#na').value=A;$('#nb').value=B}
    else if(A!==S.names.a||B!==S.names.b)names=` The file calls the two people ${A} and ${B}; they were matched to ${S.names.a} and ${S.names.b}, in that order.`}
  lsave();persistOnce();renderAll();renderLedger();
  note.textContent=`Imported ${add} new and ${upd} updated entr${add+upd===1?'y':'ies'}${skip?`, skipped ${skip} unreadable`:''}.${names}`;
};
