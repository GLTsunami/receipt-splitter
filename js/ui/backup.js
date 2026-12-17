// Backup, restore and the spreadsheet export.
import {backupOf, csvOf} from '../engines/export.js';
import {mergeEntries} from '../engines/ledger.js';
import {LG, lsave, nm, persistOnce, push, S, save} from '../state.js';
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
export const exportBackup=()=>giveFile(backupOf(LG.entries,S.names),`receipt-splitter-backup-${today()}.json`,'application/json');
export const exportCsv=()=>giveFile(csvOf(LG.entries,nm),`shared-expenses-${today()}.csv`,'text/csv');
export async function importBackup(f){
  const note=$('#lnote');let d;
  try{d=JSON.parse(await f.text())}catch(err){d=null}
  if(!d||d.app!=='receipt-splitter'||!Array.isArray(d.entries)){note.textContent='That file isn\'t a Receipt splitter backup.';return}
  const {add,upd,skip,changed}=mergeEntries(LG.entries,d.entries);for(const x of changed)push(x);
  let names='';const fn=d.names;
  if(fn&&typeof fn.a==='string'&&typeof fn.b==='string'&&fn.a.trim()&&fn.b.trim()){
    const A=fn.a.trim().slice(0,20),B=fn.b.trim().slice(0,20);
    if(S.names.a==='Me'&&S.names.b==='Partner'){S.names={a:A,b:B};save();$('#na').value=A;$('#nb').value=B}
    else if(A!==S.names.a||B!==S.names.b)names=` The file calls the two people ${A} and ${B}; they were matched to ${S.names.a} and ${S.names.b}, in that order.`}
  lsave();persistOnce();renderAll();renderLedger();
  note.textContent=`Imported ${add} new and ${upd} updated entr${add+upd===1?'y':'ies'}${skip?`, skipped ${skip} unreadable`:''}.${names}`;
}
