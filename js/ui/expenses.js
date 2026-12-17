// The Expenses page: search, filters, months, and making the monthly copies.
import {balance, CAT, catOf, CATS, dueCopies, METHOD, other, picOf} from '../engines/ledger.js';
import {LOC, tr} from '../lang.js';
import {efmt, fnum, LG, live, lsave, news, nm, push, SYNC, synced} from '../state.js';
import {openEd} from './editor.js';
import {toast} from './feedback.js';
import {renderHome} from './home.js';
import {later} from './later.js';
import {showPic} from './pictures.js';
import {renderRcs, showRc} from './split.js';
import {$, calm, esc, norm, r2, today} from '../util.js';

export function runRepeats(){
  // a shared list: only once the server has answered, so a month already made (or deleted) on the other phone is known
  if(LG.hid&&!(synced()&&!SYNC.fromCache))return;
  const made=dueCopies(LG.entries,today());
  LG.entries.push(...made);
  if(!made.length)return;
  lsave();for(const c of made)push(c);renderLedger();
  toast(made.length===1?tr('Added this month\'s {d}',{d:made[0].desc}):tr('Added {n} monthly expenses',{n:made.length}),()=>{location.hash='expenses'},tr('View'));
}

// ----- search and filters on the expenses list -----
// Search ignores case and accents ("agua" finds "Água"), looks in receipt items too, and finds amounts
// written either way (17.40 or 17,40). Every word typed has to match.
export const F={q:'',per:'',who:'',type:'',cat:''};let QT=[];
// the other person's entries since this phone last looked: id -> 'added' or 'changed'
let NEWS=new Map();
const money=n=>{const s=(+n||0).toFixed(2);return s+' '+s.replace('.',',')};
function hay(e){
  if(e._h&&e._hk===e.updated+nm('a')+nm('b'))return e._h;
  const parts=e.type==='payment'?[tr('{a} paid {b}',{a:nm(e.from),b:nm(other(e.from))}),tr('payment settle up'),money(e.amount)]
    :[e.desc,tr('{a} paid',{a:nm(e.paidBy)}),METHOD[e.method]?tr(METHOD[e.method]):'',tr(CAT[catOf(e)].n),e.rep||e.src?tr('monthly'):'',money(e.amount),money(e.owe.a),money(e.owe.b),...(e.items||[]).map(i=>i.label)];
  Object.defineProperty(e,'_h',{value:norm(parts.join(' \u0001 ')),writable:true,configurable:true});
  Object.defineProperty(e,'_hk',{value:e.updated+nm('a')+nm('b'),writable:true,configurable:true});
  return e._h;
}
function fperiod(e){if(!F.per)return true;
  const now=new Date(),y=now.getFullYear(),m=now.getMonth()+1,ym=(Y,M)=>{while(M<1){M+=12;Y--}return `${Y}-${String(M).padStart(2,'0')}`};
  return F.per==='month'?e.date.slice(0,7)===ym(y,m):F.per==='last'?e.date.slice(0,7)===ym(y,m-1):F.per==='3m'?e.date>=ym(y,m-2)+'-01':e.date.slice(0,4)===String(y)}
function fpass(e){
  if(!fperiod(e))return false;
  if(F.who&&(e.type==='payment'?e.from:e.paidBy)!==F.who)return false;
  if(F.cat&&catOf(e)!==F.cat)return false;
  if(F.type&&(F.type==='receipt'?!(e.items&&e.items.length):e.type!==F.type))return false;
  if(QT.length){const h=hay(e);if(!QT.every(k=>h.includes(k)))return false}
  return true;
}
const filtering=()=>!!(QT.length||F.per||F.who||F.type||F.cat);
// wrap the typed words in <mark>, matching the same way the search does
function hl(text){const t=String(text);if(!QT.length)return esc(t);
  let n='';const map=[];for(let i=0;i<t.length;i++)for(const ch of norm(t[i])){n+=ch;map.push(i)}
  const on=new Array(t.length).fill(false);
  for(const k of QT){let p=n.indexOf(k);while(p>-1){for(let j=p;j<p+k.length;j++)on[map[j]]=true;p=n.indexOf(k,p+1)}}
  let out='',m=false;for(let i=0;i<t.length;i++){if(on[i]!==m){out+=on[i]?'<mark>':'</mark>';m=on[i]}out+=esc(t[i])}return out+(m?'</mark>':'')}
function renderChips(){
  const y=new Date().getFullYear(),G=[['per',[['month',tr('This month')],['last',tr('Last month')],['3m',tr('Last 3 months')],['year',String(y)]]],
    ['who',[['a',tr('Paid by {a}',{a:nm('a')})],['b',tr('Paid by {a}',{a:nm('b')})]]],['type',[['expense',tr('Expenses')],['payment',tr('Payments')],['receipt',tr('From receipts')]]],['cat',CATS.map(([k,n])=>[k,tr(n)])]];
  const box=$('#fchips'),x=box.scrollLeft;
  box.innerHTML=G.map(([g,vs])=>vs.map(([v,l])=>`<button type="button" class="fchip${g==='who'?' '+v:''}" data-g="${g}" data-v="${v}" aria-pressed="${F[g]===v}"${g==='cat'?` style="--cc:${CAT[v].c}"`:''}>${g==='cat'?'<i class="cdot" aria-hidden="true"></i>':''}${esc(l)}</button>`).join('')).join('<i aria-hidden="true"></i>');
  box.scrollLeft=x;
}
// when the list gets shorter, bring the search bar back to where it sits under the cards
function keepFind(){const st=$('#ledger .stats');if(!st||$('#ledger').hidden)return;
  const top=st.getBoundingClientRect().bottom+scrollY-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toph'))||64)+6;
  if(scrollY>top)scrollTo({top,behavior:'auto'})}
let fRaf=0;
export const fRender=()=>{if(!fRaf)fRaf=setTimeout(()=>{fRaf=0;renderLedger();keepFind()},0)};
$('#q').addEventListener('input',e=>{F.q=e.target.value;QT=norm(F.q).split(/\s+/).filter(Boolean);$('#qx').hidden=!F.q;fRender()});
$('#q').addEventListener('keydown',e=>{if(e.key==='Escape'&&F.q){e.preventDefault();e.stopPropagation();$('#qx').click()}});
$('#qx').onclick=()=>{const q=$('#q');q.value='';q.dispatchEvent(new Event('input'));q.focus()};
$('#fchips').onclick=e=>{const b=e.target.closest('.fchip');if(!b)return;const g=b.dataset.g;F[g]=F[g]===b.dataset.v?'':b.dataset.v;fRender()};
export function clearFilters(){F.per=F.who=F.type=F.cat='';const q=$('#q');q.value='';F.q='';QT=[];$('#qx').hidden=true;fRender()}
// "/" jumps to the search box on the expenses page
addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!$('#ledger').hidden&&!document.querySelector('dialog[open]')&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();$('#q').focus()}});
const topH=()=>document.documentElement.style.setProperty('--toph',$('.top').offsetHeight+'px');
addEventListener('resize',topH);topH();

// "New" or "Changed" in front of an entry the other person added or changed since this phone last looked
export const newMark=k=>k?`<span class="newm">${k==='added'?tr('New'):tr('Changed')}</span> `:'';
// the button that shows a saved receipt's items under its expense
const rtogText=(open,n,pic)=>(open?tr.n(n,'Hide the {n} item','Hide the {n} items'):tr.n(n,'Show the {n} item','Show the {n} items'))+(pic?tr(' and receipt'):'');
function entHTML(e){
  const d=new Date(e.date+'T12:00'),day=String(d.getDate()).padStart(2,'0'),mon=d.toLocaleDateString(LOC,{month:'short'});
  let t,sub,eff;
  if(e.type==='payment'){t=tr('{a} paid {b}',{a:nm(e.from),b:nm(other(e.from))});sub=tr('Settle up');eff=`<span class="ef ${e.from}"><small>${tr('paid')}</small><b>${esc(efmt(e.amount))}</b></span>`}
  else{const o=other(e.paidBy),v=e.owe[o];t=e.desc;sub=`${tr(CAT[catOf(e)].n)}${e.rep||e.src?' · '+tr('monthly'):''} · ${tr('{a} paid {n}',{a:nm(e.paidBy),n:efmt(e.amount)})} · ${METHOD[e.method]?tr(METHOD[e.method]):''}`;
    eff=v>0?`<span class="ef ${e.paidBy}"><small>${esc(tr('{a} owes',{a:nm(o)}))}</small><b>${esc(efmt(v))}</b></span>`:`<span class="ef"><small>${tr('not shared')}</small></span>`}
  const items=e.type==='expense'&&e.items&&e.items.length,open=items&&openRc.has(e.id),lone=!items&&e.type==='expense'&&e.pic;
  // found by a receipt item rather than its name: say which
  let subH=esc(sub);const k=NEWS.get(e.id);
  if(QT.length&&items){const nt=norm(t+' '+sub);if(!QT.every(k=>nt.includes(k))){const hit=e.items.filter(i=>QT.some(k=>norm(i.label).includes(k))).map(i=>i.label);
    if(hit.length)subH=`${hit.length===1?tr('Item'):tr('Items')}: ${hit.slice(0,2).map(hl).join(', ')}${hit.length>2?esc(tr(' and {n} more',{n:hit.length-2})):''}`}}
  return `<li><button type="button" class="ent${e.type==='payment'?' pay':''}" data-id="${esc(e.id)}"><span class="dt"><b>${day}</b>${esc(mon)}</span><span class="ds"><b>${e.type==='payment'?'':`<i class="cdot" style="--cc:${CAT[catOf(e)].c}" aria-hidden="true"></i>`}${hl(t)}</b><small>${newMark(k)}${subH}</small></span>${eff}</button>${items?`
    <button type="button" class="rtog" data-t="${esc(e.id)}" aria-expanded="${!!open}" aria-controls="rc-${esc(e.id)}"><span class="chev" aria-hidden="true">›</span>${esc(rtogText(open,items,!!picOf(e)))}</button>
    <div class="rcp${open?' open':''}" id="rc-${esc(e.id)}"><div>${open?rcpHTML(e):''}</div></div>`:''}${lone?`
    <button type="button" class="rtog rpic2" data-pic="${esc(e.pic)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>${tr('See the receipt')}</button>`:''}</li>`;
}
// the receipt behind an expense: who had which item, and how that adds up to each share
const openRc=new Set();
function rcpHTML(e){
  const pct=e.pct!=null?e.pct:50,g={a:[],s:[],b:[]};for(const i of e.items)(g[i.who]||g.s).push(i);
  const sum=l=>l.reduce((s,i)=>s+(+i.price||0),0);
  const head={a:nm('a'),b:nm('b'),s:tr('Shared · {a} {p}% / {b} {q}%',{a:nm('a'),b:nm('b'),p:pct,q:100-pct})};
  const grp=w=>g[w].length?`<div class="rg ${w}"><div class="rgh"><b>${esc(head[w])}</b><span>${esc(efmt(sum(g[w])))}</span></div><ul>${g[w].map(i=>`<li><span>${esc(i.label)}</span><span>${esc(efmt(i.price))}</span></li>`).join('')}</ul></div>`:'';
  const items=sum(e.items),diff=Math.abs(items-e.amount)>.005;
  const pic=e.rc&&e.rc.pic?`<button type="button" class="rpic" data-pic="${esc(e.rc.pic)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>${tr('See the original receipt')}</button>`:'';
  return `${pic}${grp('a')}${grp('s')}${grp('b')}
    <div class="rgt">${diff?`<p>${esc(tr('Items come to {a}; the {b} paid is split in the same proportions.',{a:efmt(items),b:efmt(e.amount)}))}</p>`:''}
    <div><span>${esc(tr('Paid by {a}',{a:nm(e.paidBy)}))}</span><b>${esc(efmt(e.amount))}</b></div>
    <div class="a"><span>${esc(tr('{a}\'s share',{a:nm('a')}))}</span><b>${esc(efmt(e.owe.a))}</b></div><div class="b"><span>${esc(tr('{a}\'s share',{a:nm('b')}))}</span><b>${esc(efmt(e.owe.b))}</b></div></div>
    <button type="button" class="link ropen" data-open="${esc(e.id)}">${tr('Open on the Split receipt page')}</button>`;
}
export function balText(){const b=balance(live()),abs=Math.abs(b),cred=b>0?'a':'b';return abs<.005?{settled:true,abs:0,line:tr('All settled up')}:{abs,cred,line:tr('{a} owes {b}',{a:nm(other(cred)),b:nm(cred)})}}
export function renderLedger(){
  const B=balText(),L=live(),N=news();NEWS=N.kind;
  const nn=$('#navNew');nn.hidden=!NEWS.size;nn.title=NEWS.size?tr('{n} new from {a}',{n:NEWS.size,a:nm(other(SYNC.me))}):'';
  $('#balL').textContent=B.line;
  $('#balV').textContent=efmt(B.abs);$('#balV').className='val '+(B.cred||'');
  const ex=L.filter(e=>e.type==='expense');
  $('#balS').textContent=L.length?`${tr.n(ex.length,'{n} expense','{n} expenses')} ${tr('and')} ${tr.n(L.length-ex.length,'{n} payment','{n} payments')} ${synced()?tr('in your shared list'):tr('on this device')}`:tr('No expenses yet. Save a receipt, or add one by hand.');
  $('#settle').disabled=!!B.settled;
  $('#navBal').textContent=B.settled?'':efmt(B.abs);
  // this month at a glance
  const mk=today().slice(0,7),mx=ex.filter(e=>e.date.slice(0,7)===mk),mt=mx.reduce((s,e)=>s+e.amount,0),mpa=mx.filter(e=>e.paidBy==='a').reduce((s,e)=>s+e.amount,0);
  const mon=new Date().toLocaleDateString(LOC,{month:'short'}).replace(/\.$/,'');
  $('#stML').textContent=tr('Spent in {m}',{m:mon});$('#stPL').textContent=tr('Paid in {m}',{m:mon});
  $('#stM').textContent=efmt(mt);$('#stMs').textContent=tr.n(mx.length,'{n} expense','{n} expenses');
  $('#stP').innerHTML=['a','b'].map(w=>`<div class="pp"><span class="${w}">${esc(nm(w))}</span><span>${esc(efmt(w==='a'?mpa:mt-mpa))}</span></div>`).join('');
  const groups=new Map(),FL=L.filter(fpass);
  $('#find').hidden=!L.length;renderChips();
  // what the search and filters found, and what it adds up to
  if(filtering()&&L.length){const fx=FL.filter(e=>e.type==='expense'),sp=fx.reduce((s,e)=>s+e.amount,0),pa=fx.filter(e=>e.paidBy==='a').reduce((s,e)=>s+e.amount,0),np=FL.length-fx.length;
    $('#fres').innerHTML=`<span><b>${FL.length}</b> ${FL.length===1?tr('result'):tr('results')}</span>${fx.length?`<span>${tr('Spent')} <b>${esc(efmt(sp))}</b></span><span><span class="a">${esc(nm('a'))}</span> ${tr('paid')} ${esc(efmt(pa))} · <span class="b">${esc(nm('b'))}</span> ${tr('paid')} ${esc(efmt(sp-pa))}</span>`:''}${np&&fx.length?`<span>${esc(tr.n(np,'{n} payment','{n} payments'))}</span>`:''}<button type="button" class="link" id="fclr">${tr('Clear all')}</button>`}
  else $('#fres').innerHTML='';
  for(const e of FL.sort((x,y)=>y.date.localeCompare(x.date)||(y.created||0)-(x.created||0))){const k=e.date.slice(0,7);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e)}
  $('#months').innerHTML=[...groups].map(([k,es])=>{
    const xs=es.filter(e=>e.type==='expense'),tot=xs.reduce((s,e)=>s+e.amount,0),pa=xs.filter(e=>e.paidBy==='a').reduce((s,e)=>s+e.amount,0);
    const name=new Date(k+'-01T12:00').toLocaleDateString(LOC,{month:'long',year:'numeric'}).replace(/^./,c=>c.toUpperCase());
    const open=monOpen(k);
    return `<section class="card mon${open?'':' fold'}" data-m="${k}"><div class="mh"><h2><button type="button" class="mtog" aria-expanded="${open}" aria-controls="m-${k}"><span class="chev" aria-hidden="true">›</span>${esc(name)}</button></h2><small>${esc(tr('Spent {n}',{n:efmt(tot)}))} · ${esc(tr('{a} paid {n}',{a:nm('a'),n:efmt(pa)}))} · ${esc(tr('{a} paid {n}',{a:nm('b'),n:efmt(tot-pa)}))} · ${esc(tr.n(es.length,'{n} entry','{n} entries'))}</small></div><div class="mbody" id="m-${k}"${open?'':' inert'}><div><ul class="ents">${es.map(entHTML).join('')}</ul></div></div></section>`;
  }).join('')||(L.length?`<section class="card nores"><b>${tr('Nothing matches')}</b><p class="note">${QT.length?esc(F.per||F.who||F.type||F.cat?tr('No expense mentions “{q}” with these filters.',{q:F.q.trim()}):tr('No expense mentions “{q}”.',{q:F.q.trim()})):tr('No expenses with these filters.')}</p><button type="button" class="ghost" data-clr>${tr('Clear search and filters')}</button></section>`:'')||`<section class="card"><p class="empty">${tr('Nothing here yet. Add your first shared expense, or save one from a receipt.')}</p><p class="note">${tr('Coming from Splitwise?')} <button type="button" class="link swhint">${tr('Import your history')}</button></p></section>`;
  renderHome();renderRcs();
}

// Folded months are remembered on this device. While searching or filtering, every month with a
// result opens, so nothing found is hidden; folding one then lasts only until the search ends.
var FOLD,FTMP;   // var, not const: the list can be drawn before this part of the script has run
function folds(){if(!FOLD){try{FOLD=new Set(JSON.parse(localStorage.getItem('receipt-splitter-folded-months'))||[])}catch(e){FOLD=new Set()}FTMP=new Set()}return FOLD}
function monOpen(k){folds();return filtering()?!FTMP.has(k):!FOLD.has(k)}
function toggleMonth(sec){
  folds();const k=sec.dataset.m,open=sec.classList.contains('fold'),S2=filtering()?FTMP:FOLD,MFOLD='receipt-splitter-folded-months';
  if(open)S2.delete(k);else S2.add(k);
  if(S2===FOLD)try{localStorage.setItem(MFOLD,JSON.stringify([...FOLD].sort().slice(-240)))}catch(e){}
  sec.classList.toggle('fold',!open);sec.querySelector('.mtog').setAttribute('aria-expanded',open);
  const body=sec.querySelector('.mbody');if(open)body.removeAttribute('inert');else body.setAttribute('inert','');
  // folding a month whose header is above the screen: bring the header back into view
  if(!open){const r=sec.getBoundingClientRect(),top=$('.top').offsetHeight+($('#find').offsetHeight||0);if(r.top<top)scrollTo({top:r.top+scrollY-top-8,behavior:calm()?'auto':'smooth'})}
}
$('#newExp').onclick=$('#newExp2').onclick=()=>openEd({});
$('#settle').onclick=()=>{const b=balance(live());openEd({mode:'payment',amount:Math.abs(b),from:b>0?'b':'a'})};
$('#fres').onclick=e=>{if(e.target.id==='fclr')clearFilters()};
$('#months').onclick=e=>{
  if(e.target.closest('.swhint'))return later.splitwise().then(m=>m.swOpen());
  if(e.target.closest('[data-clr]'))return clearFilters();
  const pb=e.target.closest('.rpic,.rpic2');if(pb)return showPic(pb.dataset.pic,pb);
  const mh=e.target.closest('.mh');if(mh)return toggleMonth(mh.parentElement);
  const o=e.target.closest('.ropen');if(o){showRc(o.dataset.open);return}
  const t=e.target.closest('.rtog');
  if(t){const id=t.dataset.t,box=$('#rc-'+CSS.escape(id)),open=!openRc.has(id);
    if(open){openRc.add(id);box.firstElementChild.innerHTML=rcpHTML(LG.entries.find(x=>x.id===id))}else openRc.delete(id);
    box.classList.toggle('open',open);t.setAttribute('aria-expanded',open);const x=LG.entries.find(y=>y.id===id);t.lastChild.textContent=rtogText(open,x.items.length,!!picOf(x));return}
  const b=e.target.closest('.ent');if(b)openEntry(b.dataset.id)};
export function openEntry(id){const x=LG.entries.find(y=>y.id===id&&!y.deleted);if(!x)return;
  if(x.type==='payment')openEd({mode:'payment',id:x.id,amount:x.amount,date:x.date,from:x.from});
  else openEd({id:x.id,pic:picOf(x),cat:x.cat||'',rep:x.rep||'',src:x.src||'',desc:x.desc,amount:x.amount,date:x.date,paidBy:x.paidBy,method:x.method,items:x.items,itemsOwe:x.itemsOwe,pct:x.pct,receiptTotal:x.itemsOwe&&r2(x.itemsOwe.a+x.itemsOwe.b),
    val:{a:fnum(x.val&&x.val.a||x.owe.a),b:fnum(x.val&&x.val.b||x.owe.b),pa:x.val&&x.val.pa!=null?x.val.pa:50,sa:x.val&&x.val.sa||1,sb:x.val&&x.val.sb||1}})};
