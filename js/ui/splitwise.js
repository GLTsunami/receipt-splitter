// The Splitwise import window.
import {balance} from '../engines/ledger.js';
import {parseSplitwise, swEntries} from '../engines/splitwise.js';
import {efmt, LG, live, lsave, nm, persistOnce, push, S, save, stamp, synced} from '../state.js';
import {menuDlg, renderAccount} from './account.js';
import {renderLedger} from './expenses.js';
import {toast} from './feedback.js';
import {renderAll, renderTotals} from './split.js';
import {$, esc, r2} from '../util.js';

const swDlg=$('#sw');let SW=null;
const swFirst=s=>(String(s).trim().split(/\s+/)[0]||'').slice(0,20);
export function swOpen(){SW=null;swRender();if(!swDlg.open)swDlg.showModal()}
function swRender(){
  const body=$('#swBody'),go=$('#swGo');$('#swAgain').hidden=!SW;
  if(!SW||SW.err){
    body.innerHTML=`${SW&&SW.err?`<p class="err on" role="alert">${esc(SW.err)}</p>`:''}
      <p class="note" style="margin-top:12px">Splitwise lets you download your expenses as a spreadsheet. Bring them here and they join your shared list with the same balance.</p>
      <ol class="swsteps"><li>On <b>splitwise.com</b>, open your partner's page (under <b>Friends</b>) or the group you share.</li>
      <li>Choose <b>Export as spreadsheet</b>. It downloads a .csv file.</li><li>Choose that file here.</li></ol>`;
    go.textContent='Choose the file';go.disabled=false;return}
  const P=SW.P,R=swEntries(P,SW.ia,SW.ib),have=new Set(LG.entries.map(e=>e.id)),fresh=R.list.filter(e=>!have.has(e.id));SW.fresh=fresh;
  const A=P.people[SW.ia],B=P.people[SW.ib],ex=R.list.filter(e=>e.type==='expense').length,pay=R.list.length-ex;
  const dates=R.list.map(e=>e.date).sort(),fd=s=>new Date(s+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  const balLine=(x,na,nb)=>Math.abs(x)<.005?'All settled up':x>0?`${nb} owes ${na} ${efmt(x)}`:`${na} owes ${nb} ${efmt(-x)}`;
  const check=P.total?r2(P.total[SW.ia]):null,curs=[...new Set(P.rows.map(r=>r.cur).filter(c=>c&&c!=='EUR'))];
  const who=P.people.length===2
    ?`<div class="seg" role="group" aria-label="Which one is you">${P.people.map((p,i)=>`<button type="button" data-me="${i}" aria-pressed="${i===SW.ia}">${esc(p)}</button>`).join('')}</div>`
    :`<div class="two"><label class="fld"><span>You</span><select id="swA">${P.people.map((p,i)=>`<option value="${i}"${i===SW.ia?' selected':''}>${esc(p)}</option>`).join('')}</select></label>
      <label class="fld"><span>Your partner</span><select id="swBsel">${P.people.map((p,i)=>`<option value="${i}"${i===SW.ib?' selected':''}${i===SW.ia?' disabled':''}>${esc(p)}</option>`).join('')}</select></label></div>`;
  const defNames=S.names.a==='Me'&&S.names.b==='Partner';
  body.innerHTML=`<p class="swfound">Found ${ex} expense${ex===1?'':'s'} and ${pay} payment${pay===1?'':'s'}${dates.length?`, ${esc(fd(dates[0]))} to ${esc(fd(dates.at(-1)))}`:''}.</p>
    <div class="swq"><b>Which one is you?</b><div style="margin-top:8px">${who}</div></div>
    ${defNames?`<label class="opt" style="margin-top:12px"><input type="checkbox" id="swNames"${SW.names?' checked':''}><span>Call you ${esc(swFirst(A))} and ${esc(swFirst(B))} in this app</span></label>`:''}
    <div class="swsum">
      <div><span>Balance in this file</span><b class="${R.bal>0?'a':R.bal<0?'b':''}">${esc(balLine(R.bal,A,B))}</b></div>
      ${check!=null?(Math.abs(check-R.bal)<.02?`<p class="swok">✓ Matches the Total balance line in the file</p>`:`<p class="swwarn">The file's Total balance says ${esc(balLine(check,A,B))}: the difference is from expenses shared with other people, which aren't brought in.</p>`):''}
      ${LG.entries.some(e=>!e.deleted)?`<div><span>Your list after importing</span><b>${esc(balLine(r2(balance(live())+fresh.reduce((s,e)=>s+(e.type==='payment'?(e.from==='a'?e.amount:-e.amount):(e.paidBy==='a'?e.owe.b:-e.owe.a)),0)),nm('a'),nm('b')))}</b></div>`:''}
    </div>
    ${R.list.length-fresh.length?`<p class="note">${R.list.length-fresh.length} of them ${R.list.length-fresh.length===1?'is':'are'} already in your list and will be skipped.</p>`:''}
    ${R.others?`<p class="note">${R.others} expense${R.others===1?'':'s'} involving other people in the group won't be brought in.</p>`:''}
    ${curs.length?`<p class="swwarn">Some amounts are in ${esc(curs.join(', '))}. They come in as they are, without converting to euros.</p>`:''}
    ${fresh.length?`<ul class="swfew">${fresh.slice().sort((x,y)=>y.date.localeCompare(x.date)).slice(0,4).map(e=>`<li><span>${esc(e.type==='payment'?`${e.from==='a'?A:B} paid ${e.from==='a'?B:A}`:e.desc)}</span><span>${esc(efmt(e.amount))}</span></li>`).join('')}${fresh.length>4?`<li><span>and ${fresh.length-4} more</span><span></span></li>`:''}</ul>`:''}`;
  go.textContent=fresh.length?`Import ${fresh.length} entr${fresh.length===1?'y':'ies'}`:'Nothing new to import';go.disabled=!fresh.length;
}
$('#swB').onclick=()=>{menuDlg.close();swOpen()};
$('#swC').onclick=()=>swDlg.close();
$('#swAgain').onclick=()=>$('#swF').click();
$('#swF').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  let P=null;try{P=parseSplitwise(await f.text())}catch(err){}
  if(!P){SW={err:'That file doesn\'t look like a Splitwise export. Use "Export as spreadsheet" on splitwise.com and choose the .csv file it downloads.'};swRender();return}
  if(!P.rows.length){SW={err:'That Splitwise file has no expenses in it.'};swRender();return}
  // guess who is who from the names already set in this app (or from who is signed in)
  const low=s=>s.toLowerCase(),me=low(swFirst(S.names.a)),pa=low(swFirst(S.names.b));
  let ia=P.people.findIndex(p=>me&&me!=='me'&&low(p).startsWith(me)),ib;
  if(ia<0){const j=P.people.findIndex(p=>pa&&pa!=='partner'&&low(p).startsWith(pa));ia=j===0&&P.people.length===2?1:0}
  ib=P.people.findIndex((p,i)=>i!==ia&&pa&&pa!=='partner'&&low(p).startsWith(pa));
  if(ib<0){// the person most often sharing with you
    let best=-1,bi=ia===0?1:0;P.people.forEach((_,i)=>{if(i===ia)return;const c=P.rows.filter(r=>Math.abs(r.vals[i])>.005&&Math.abs(r.vals[ia])>.005).length;if(c>best){best=c;bi=i}});ib=bi}
  SW={P,ia,ib,names:true};swRender();
};
$('#swBody').addEventListener('click',e=>{const b=e.target.closest('[data-me]');if(!b||!SW||!SW.P)return;SW.ia=+b.dataset.me;SW.ib=SW.ia?0:1;swRender()});
$('#swBody').addEventListener('change',e=>{if(!SW||!SW.P)return;
  if(e.target.id==='swA'){SW.ia=+e.target.value;if(SW.ib===SW.ia)SW.ib=SW.P.people.findIndex((_,i)=>i!==SW.ia);swRender()}
  else if(e.target.id==='swBsel'){SW.ib=+e.target.value;swRender()}
  else if(e.target.id==='swNames')SW.names=e.target.checked});
$('#swGo').onclick=()=>{
  if(!SW||!SW.P)return $('#swF').click();
  const list=SW.fresh||[];if(!list.length)return;
  for(const e of list){stamp(e);LG.entries.push(e);push(e)}
  if(SW.names&&$('#swNames')){const a=swFirst(SW.P.people[SW.ia]),b=swFirst(SW.P.people[SW.ib]);
    if(a&&b){S.names={a,b};save();$('#na').value=a;$('#nb').value=b;if(synced())RSSync.setNames({...S.names})}}
  lsave();persistOnce();renderAll();renderLedger();renderAccount();swDlg.close();
  toast(`Imported ${list.length} from Splitwise`,()=>{const now=Date.now();for(const e of list){e.deleted=true;e.updated=now;stamp(e);push(e)}lsave();renderLedger();renderTotals()});
  if(location.hash!=='#expenses')location.hash='expenses';
};
