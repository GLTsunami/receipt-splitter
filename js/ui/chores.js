// The Chores page: jobs that come back, whose turn it is and when each is due; and the chore window.
import {choreDue, diffDays, whoseTurn, ymd} from '../engines/calendar.js';
import {liveOf} from '../engines/hub.js';
import {tr} from '../lang.js';
import {HUB, nm, S} from '../state.js';
import {toast} from './feedback.js';
import {addRecord, backdropCloses, editRecord, fmtDay, hubById, onHub, options, removeRecord, whenText} from './hub.js';
import {me} from './notes.js';
import {$, esc, today} from '../util.js';

const created=c=>ymd(new Date(c.created||Date.now()));
export const dueOf=c=>choreDue(c,created(c));
// whose turn, said simply
// (yours when it's this phone's person, or the stand-in Me before names are given)
export const turnText=c=>{const w=whoseTurn(c);return !w?tr('Either of you'):w===me()||(!me()&&w==='a'&&S.names.a==='Me')?tr('Your turn'):tr('{a}\'s turn',{a:nm(w)})};
// when it's due: late, today, tomorrow, or in some days
export function dueText(c,t=today()){
  const d=diffDays(t,dueOf(c));
  return d<0?tr.n(-d,'{n} day late','{n} days late'):d===0?tr('Due today'):d===1?tr('Due tomorrow'):tr.n(d,'Due in {n} day','Due in {n} days');
}
const everyText=c=>c.unit==='month'?tr.n(c.every,'Every month','Every {n} months'):c.unit==='week'?tr.n(c.every,'Every week','Every {n} weeks'):tr.n(c.every,'Every day','Every {n} days');

export function renderChores(){
  const t=today(),L=liveOf(HUB.list,'chore').sort((a,b)=>dueOf(a)<dueOf(b)?-1:dueOf(a)>dueOf(b)?1:a.title.localeCompare(b.title));
  $('#chEmpty').hidden=!!L.length;
  $('#chL').innerHTML=L.map(c=>{const d=diffDays(t,dueOf(c));
    return `<li class="chr${d<0?' late':d===0?' due':''}"><button type="button" class="chopen" data-id="${esc(c.id)}"><b>${esc(c.title)}</b><small>${esc(dueText(c,t))} · ${esc(turnText(c))}</small><small class="chev2">${esc(everyText(c))}</small></button>`+
      `<button type="button" class="btn chdone" data-done="${esc(c.id)}">${tr('Done')}<span class="vh">: ${esc(c.title)}</span></button></li>`}).join('');
}
onHub(renderChores);

// done: the person whose turn it was did it (or whoever marked it, when either of you can); undo puts it back
export function doneChore(id){
  const c=hubById(id);if(!c)return;
  const by=whoseTurn(c)||me()||'';
  const x=editRecord(c,{last:today(),lastBy:by});
  toast(tr('{a} done. Next: {d}',{a:c.title,d:whenText(dueOf(x),today())}),()=>{const y=hubById(id);if(y)editRecord(y,{last:c.last,lastBy:c.lastBy})});
}
$('#chL').onclick=e=>{const d=e.target.closest('[data-done]');if(d)return doneChore(d.dataset.done);const o=e.target.closest('[data-id]');if(o)openChore(o.dataset.id)};
$('#chNew').onclick=()=>openChore(null);

// ----- the chore window -----
const dlg=$('#ch');let cur=null;
export function openChore(id){
  cur=id?hubById(id):null;
  $('#chH').textContent=cur?tr('Chore'):tr('New chore');
  $('#chT').value=cur?cur.title:'';$('#chEv').value=cur?cur.every:1;
  options($('#chU'),[['day',tr('Days')],['week',tr('Weeks')],['month',tr('Months')]],cur?cur.unit:'week');
  options($('#chW'),[['alt',tr('Take turns')],['any',tr('Either of us')],['a',nm('a')],['b',nm('b')]],cur?cur.turn:'alt');
  $('#chD').value=cur?dueOf(cur):today();$('#chRm').checked=cur?cur.remind:false;
  $('#chLast').textContent=cur&&cur.last?tr('Last done on {d}',{d:fmtDay(cur.last)})+(cur.lastBy?' '+tr('by {a}',{a:nm(cur.lastBy)}):''):'';
  $('#chE').textContent='';$('#chDel').hidden=!cur;
  dlg.showModal();if(!cur)$('#chT').focus();
}
$('#chS').onclick=()=>{
  const f={title:$('#chT').value.trim(),every:$('#chEv').value,unit:$('#chU').value,turn:$('#chW').value,remind:$('#chRm').checked},due=$('#chD').value;
  if(!f.title||!due){$('#chE').textContent=tr('Give it a name and when it\'s next due.');return}
  if(!(+f.every>=1&&+f.every<=365)){$('#chE').textContent=tr('Every how often? A number from 1 to 365.');$('#chEv').focus();return}
  if(cur){const c=hubById(cur.id)||cur;
    // a new due day: it starts again from there (whose turn it is stays)
    const x=editRecord(c,f);if(due!==dueOf(x))editRecord(x,{start:due,last:''})}
  else addRecord('chore',{...f,start:due});
  dlg.close();
};
$('#chDel').onclick=()=>{const r=cur&&hubById(cur.id);dlg.close();if(r)removeRecord(r)};
$('#chC').onclick=()=>dlg.close();
backdropCloses(dlg);
