// Backup, restore and the spreadsheet export.
import {backupOf, csvOf} from '../engines/export.js';
import {mergeEntries} from '../engines/ledger.js';
import {cleanRecord, mergeHub, sameRecord} from '../engines/hub.js';
import {cleanNote, mergeNotes, sameNote} from '../engines/notes.js';
import {tr} from '../lang.js';
import {HUB, hsave, LG, lsave, nm, NOTES, nsave, persistOnce, push, pushHub, pushNote, S, save} from '../state.js';
import {renderHub} from './hub.js';
import {renderLedger} from './expenses.js';
import {renderNotes} from './notes.js';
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
export const exportBackup=()=>giveFile(backupOf(LG.entries,S.names,new Date(),NOTES.list,HUB.list),tr('receipt-splitter-backup-{d}.json',{d:today()}),'application/json');
export const exportCsv=()=>giveFile(csvOf(LG.entries,nm,tr),tr('shared-expenses-{d}.csv',{d:today()}),'text/csv');
export async function importBackup(f){
  const note=$('#lnote');let d;
  try{d=JSON.parse(await f.text())}catch(err){d=null}
  if(!d||d.app!=='receipt-splitter'||!Array.isArray(d.entries)){note.textContent=tr('That file isn\'t a Receipt splitter backup.');return}
  const {add,upd,skip,changed}=mergeEntries(LG.entries,d.entries);for(const x of changed)push(x);
  // notes too (a backup made before notes has none)
  let nn=0;if(Array.isArray(d.notes)){const r=mergeNotes(NOTES.list,d.notes.map(cleanNote).filter(Boolean),false),before=new Map(NOTES.list.map(n=>[n.id,n]));
    nn=r.list.filter(n=>!sameNote(n,before.get(n.id))).length;NOTES.list=r.list;nsave();for(const n of r.list)if(!sameNote(n,before.get(n.id)))pushNote(n);renderNotes()}
  // the home hub too (calendar, chores, meals, documents; a backup made before them has none)
  let nh=0;if(Array.isArray(d.hub)){const r=mergeHub(HUB.list,d.hub.map(cleanRecord).filter(Boolean),false),before=new Map(HUB.list.map(x=>[x.id,x]));
    const ch=r.list.filter(x=>!sameRecord(x,before.get(x.id)));nh=ch.length;HUB.list=r.list;hsave();for(const x of ch)pushHub(x);renderHub()}
  let names='';const fn=d.names;
  if(fn&&typeof fn.a==='string'&&typeof fn.b==='string'&&fn.a.trim()&&fn.b.trim()){
    const A=fn.a.trim().slice(0,20),B=fn.b.trim().slice(0,20);
    if(S.names.a==='Me'&&S.names.b==='Partner'){S.names={a:A,b:B};save();$('#na').value=A;$('#nb').value=B}
    else if(A!==S.names.a||B!==S.names.b)names=' '+tr('The file calls the two people {a} and {b}; they were matched to {c} and {d}, in that order.',{a:A,b:B,c:nm('a'),d:nm('b')})}
  lsave();persistOnce();renderAll();renderLedger();
  note.textContent=tr('Imported {a} new and {b} updated',{a:add,b:upd})+(nn?tr.n(nn,', and {n} note',', and {n} notes'):'')+(nh?tr.n(nh,', and {n} calendar, chore, meal or document item',', and {n} calendar, chore, meal or document items'):'')+(skip?tr(', skipped {n} unreadable',{n:skip}):'')+'.'+names;
}
