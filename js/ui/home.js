// The Home page: balance, this month by category, the latest expenses.
import {CAT, catOf, other} from '../engines/ledger.js';
import {efmt, live, news, nm, S, SYNC, synced} from '../state.js';
import {openEd} from './editor.js';
import {balText, clearFilters, F, fRender, newMark, openEntry} from './expenses.js';
import {savedEntry} from './split.js';
import {$, esc, today} from '../util.js';

// ----- home: balance, last receipt and what happened lately -----
export function renderHome(){
  const h=new Date().getHours(),me=synced()&&SYNC.me?nm(SYNC.me):'';
  $('#hHi').textContent=(h<5?'Good evening':h<12?'Good morning':h<19?'Good afternoon':'Good evening')+(me?`, ${me}`:'');
  $('#hDate').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'});
  const B=balText();
  $('#hBalV').textContent=B.settled?'All settled up':efmt(B.abs);$('#hBalV').className='val '+(B.cred||'');
  $('#hBalL').textContent=B.settled?'Nobody owes anything':B.line;
  $('#hSettle').hidden=!!B.settled;
  // what the other person did since this phone last looked at the expenses
  const N=news(),na=N.added.length,nc=N.changed.length,hn=$('#hNew');hn.hidden=!(na||nc);
  if(na||nc)hn.innerHTML=`<i class="ndot" aria-hidden="true"></i>${esc(nm(other(SYNC.me)))} ${na?`added ${na}`:''}${na&&nc?' and ':''}${nc?`changed ${nc}`:''} since you last looked <span aria-hidden="true">›</span>`;
  // a receipt being split and not saved yet: say so on the button that leads to it
  const R=S.receipt,draft=!R.none&&!R.sample&&!savedEntry()&&R.items.length;
  $('#hSplitS').textContent=draft?`Continue ${R.store||'the receipt'}: not saved yet`:'A PDF or a photo, item by item';
  $('#hSplit').classList.toggle('pend',!!draft);
  // this month: what was spent, who paid it, and on what
  const mk=today().slice(0,7),mx=live().filter(e=>e.type==='expense'&&e.date.slice(0,7)===mk),tot=mx.reduce((s,e)=>s+e.amount,0);
  const pa=mx.filter(e=>e.paidBy==='a').reduce((s,e)=>s+e.amount,0);
  $('#hMonH').textContent=new Date().toLocaleDateString(undefined,{month:'long'}).replace(/^./,c=>c.toUpperCase());
  $('#hMonT').textContent=mx.length?efmt(tot):'';
  if(!mx.length){$('#hMonP').innerHTML='<p class="empty">Nothing spent yet this month.</p>';$('#hCats').innerHTML='';}
  else{
    $('#hMonP').innerHTML=`<div class="hpaid"><span class="a">${esc(nm('a'))} paid <b>${esc(efmt(pa))}</b></span><span class="b">${esc(nm('b'))} paid <b>${esc(efmt(tot-pa))}</b></span></div>
      <div class="bar" aria-hidden="true"><i class="a" style="width:${tot?pa/tot*100:50}%"></i><i class="b" style="width:${tot?(tot-pa)/tot*100:50}%"></i></div>`;
    const by=new Map();for(const e of mx){const k=catOf(e);by.set(k,(by.get(k)||0)+e.amount)}
    const L=[...by].sort((x,y)=>y[1]-x[1]),max=L[0][1]||1;
    $('#hCats').innerHTML=L.map(([k,v])=>`<li><button type="button" data-cat="${k}" style="--cc:${CAT[k].c}" aria-label="${esc(CAT[k].n)}: ${esc(efmt(v))}. Show these expenses"><span class="cn"><i class="cdot" aria-hidden="true"></i>${esc(CAT[k].n)}</span><span class="cv">${esc(efmt(v))}</span><span class="ct" aria-hidden="true"><i style="width:${Math.max(3,v/max*100)}%"></i></span></button></li>`).join('');
  }
  // the four latest, newest date first: one line each, with what it means for the balance
  const H=live().sort((x,y)=>y.date.localeCompare(x.date)||(y.created||0)-(x.created||0)).slice(0,4);
  $('#hist').innerHTML=H.length?H.map(e=>{const pay=e.type==='payment',d=new Date(e.date+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short'});
    const o=pay?'':other(e.paidBy),v=pay?e.amount:e.owe[o];
    const t=pay?`${nm(e.from)} paid ${nm(other(e.from))}`:e.desc,sub=pay?`${d} · settle up`:`${d} · ${nm(e.paidBy)} paid ${efmt(e.amount)}`;
    const eff=pay?`<b class="${e.from}">${esc(efmt(v))}</b>`:v>0?`<small>${esc(nm(o))} owes</small><b class="${e.paidBy}">${esc(efmt(v))}</b>`:'<small>not shared</small>';
    return `<li><button type="button" class="lrow" data-id="${esc(e.id)}"><span class="lt"><b>${pay?'':`<i class="cdot" style="--cc:${CAT[catOf(e)].c}" aria-hidden="true"></i>`}${esc(t)}</b><small>${newMark(N.kind.get(e.id))}${esc(sub)}</small></span><span class="lv">${eff}</span></button></li>`}).join('')
    :'<li class="empty">Nothing yet. Split a receipt or add an expense, and it shows up here.</li>';
}
$('#hSettle').onclick=()=>$('#settle').click();
$('#hAdd').onclick=()=>openEd({});
// a category on Home: this month's expenses in it
$('#hCats').onclick=e=>{const b=e.target.closest('[data-cat]');if(!b)return;clearFilters();F.per='month';F.cat=b.dataset.cat;location.hash='expenses';fRender()};
$('#hist').onclick=e=>{const b=e.target.closest('[data-id]');if(b)openEntry(b.dataset.id)};
