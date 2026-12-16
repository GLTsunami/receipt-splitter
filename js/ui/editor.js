// The expense and payment window.
import {pictureFromFiles} from '../engines/files.js';
import {balance, CAT, CATS, guessCat, other, picOf, repStart} from '../engines/ledger.js';
import {PICS} from '../engines/pics.js';
import {efmt, fnum, LG, live, lsave, nm, persistOnce, push, S, save, stamp, SYNC, synced} from '../state.js';
import {renderLedger, runRepeats} from './expenses.js';
import {toast} from './feedback.js';
import {loadPic, setPic, showPic, showThumb, upPic} from './pictures.js';
import {renderTotals, showRc, sig} from './split.js';
import {$, esc, pnum, r2, today, uid} from '../util.js';

// ----- the expense / payment form -----
let ED=null;
const edDlg=$('#ed');
var edPicURL=null;
$('#edPic').onclick=async()=>{const pb=$('#edPic'),s=$('#edPicS');if(!pb.dataset.pic)return $('#edPicF').click();pb.disabled=true;s.textContent='Getting the receipt…';
  // a message would be hidden behind this window as a toast, so it goes in the button itself
  let msg='';const ok=await showPic(pb.dataset.pic,null,m=>msg=m);pb.disabled=false;s.textContent=ok?'Check the items and prices against it':msg};
// a receipt saved before pictures were kept: choose its PDF or photo to keep one with the expense
$('#edPicR').onclick=()=>$('#edPicF').click();
$('#edPicF').onchange=async ev=>{
  const files=[...ev.target.files].filter(f=>/^image\//.test(f.type)||f.type==='application/pdf'||/\.pdf$/i.test(f.name));ev.target.value='';
  const pb=$('#edPic'),s=$('#edPicS'),e=ED&&ED.id&&LG.entries.find(x=>x.id===ED.id&&!x.deleted);
  if(!files.length||!ED)return;
  pb.disabled=true;s.textContent='Making the picture…';
  const b=await pictureFromFiles(files).catch(()=>null);
  pb.disabled=false;
  if(!b){s.textContent='That file couldn\'t be turned into a picture. Try a PDF or a photo (JPG, PNG).';return}
  const id='p'+uid()+uid();
  try{await PICS.put({id,blob:b,created:Date.now(),used:Date.now(),up:false})}catch(err){s.textContent='There\'s no room to keep the picture on this device.';return}
  // a saved expense keeps it straight away; a new one when it is saved
  const old=e?picOf(e):ED.pic||'';
  if(e){setPic(e,id);e.updated=Date.now();stamp(e);lsave();push(e);renderLedger();upPic(id).catch(()=>{})}
  if(ED.rc)ED.rc.pic=id;ED.pic=id;
  if((e&&S.receipt.savedId===e.id)||(!e&&ED.fromReceipt)){S.receipt.pic=id;save();showThumb()}
  // the picture it replaces goes from the shared list (this device tidies its own copy later)
  if(old&&old!==id&&e&&synced()&&RSSync.delPic)RSSync.delPic(old).catch(()=>{});
  edPicShow(id);s.textContent=e?'Kept with this expense. Tap to see it.':'Kept with this expense when you save it.';
};
function edPicShow(pic){const pb=$('#edPic'),im=$('#edPicI');
  pb.dataset.pic=pic;im.hidden=true;$('#edPicT').textContent=pic?'See the original receipt':'Add a receipt picture';
  $('#edPicS').textContent=pic?'Check the items and prices against it':'A photo or PDF of the receipt, kept with this expense';$('#edPicR').hidden=!pic;
  if(pic)loadPic(pic,false).then(b=>{if(!b||pb.dataset.pic!==pic)return;if(edPicURL)URL.revokeObjectURL(edPicURL);edPicURL=URL.createObjectURL(b);im.src=edPicURL;im.hidden=false}).catch(()=>{});
}
export function openEd(init){
  ED={mode:'expense',desc:'',amount:0,date:today(),paidBy:synced()&&SYNC.me||S.paidBy,method:'equal',val:{},...init};
  ED.val={a:'',b:'',pa:50,sa:1,sb:1,...ED.val};
  const pay=ED.mode==='payment';
  // the category follows the description until one is picked; a monthly copy shows its original's setting
  ED.catAuto=!ED.cat;if(!ED.cat)ED.cat=ED.desc?guessCat(ED.desc):'other';
  const org=ED.src&&LG.entries.find(x=>x.id===ED.src&&!x.deleted);ED.org=org||null;
  ED.repOn=!!(org?org.rep:ED.rep);ED.showM=false;
  $('#edRep').checked=ED.repOn;$('#edRepW').hidden=pay||!!(ED.items&&ED.items.length)||(!!ED.src&&!org);
  $('#edRepS').textContent=org?`Added automatically each month from the ${new Date(org.date+'T12:00').toLocaleDateString(undefined,{day:'numeric',month:'short'})} expense. Untick to stop it.`:'Added again on the same day each month, split the same way';
  $('#edMore').open=false;$('#edMore').hidden=!ED.id;
  $('#edH').textContent=pay?(ED.id?'Edit payment':'Settle up'):(ED.id?'Edit expense':'Add expense');
  $('#edExp').hidden=$('#edExp2').hidden=pay;$('#edDirW').hidden=!pay;
  $('#edD').value=ED.desc;$('#edA').value=ED.amount?fnum(ED.amount):'';$('#edT').value=ED.date;
  // a saved receipt's picture: the button always, a preview when this phone already has it
  // (or, for a receipt saved before pictures were kept, a way to add one)
  const pic=pay?'':ED.pic||(ED.rc&&ED.rc.pic)||'';
  $('#edPic').hidden=pay;edPicShow(pic);
  edButtons();edMethod();edPreview();
  edDlg.showModal();
  if(!pay&&!ED.id&&!ED.fromReceipt)$('#edD').focus();
}
function edButtons(){
  for(const b of document.querySelectorAll('#edP button')){b.textContent=nm(b.dataset.p);b.setAttribute('aria-pressed',ED.paidBy===b.dataset.p)}
  for(const b of document.querySelectorAll('#edDir button')){b.textContent=`${nm(b.dataset.d)} paid ${nm(other(b.dataset.d))}`;b.setAttribute('aria-pressed',ED.from===b.dataset.d)}
  for(const b of document.querySelectorAll('#edM button')){b.hidden=b.dataset.m==='items'&&!ED.itemsOwe;b.setAttribute('aria-pressed',ED.method===b.dataset.m)}
  // a receipt split by its items: say so in a line, and tuck the other ways of splitting behind "Change"
  const tuck=ED.method==='items'&&!!ED.itemsOwe&&!ED.showM;$('#edMLine').hidden=!tuck;$('#edM').hidden=tuck;
  $('#edCat').innerHTML=CATS.map(([k,n,c])=>`<button type="button" data-c="${k}" aria-pressed="${ED.cat===k}" style="--cc:${c}"><i aria-hidden="true"></i>${esc(n)}</button>`).join('');
}
// a receipt's items, grouped by whose they are (as in the expenses list)
function edItemsHTML(){
  const pct=ED.pct!=null?ED.pct:50,g={a:[],s:[],b:[]};for(const i of ED.items)(g[i.who]||g.s).push(i);
  const head={a:nm('a'),b:nm('b'),s:`Shared · ${nm('a')} ${pct}% / ${nm('b')} ${100-pct}%`},sum=l=>l.reduce((t,i)=>t+(+i.price||0),0);
  return ['a','s','b'].map(w=>g[w].length?`<div class="rg ${w}"><div class="rgh"><b>${esc(head[w])}</b><span>${esc(efmt(sum(g[w])))}</span></div><ul>${g[w].map(i=>`<li><span>${esc(i.label)}</span><span>${esc(efmt(i.price))}</span></li>`).join('')}</ul></div>`:'').join('');
}
// the inputs under "Split" depend on the method; drawn only when the method changes, so typing keeps focus
function edMethod(){
  const v=ED.val,m=ED.method,inp=(k,who,label,mode)=>`<label class="fld f${who}"><span>${esc(label)}</span><input data-v="${k}" inputmode="${mode}" value="${esc(v[k])}" autocomplete="off"></label>`;
  $('#edX').innerHTML=m==='exact'?`<div class="two">${inp('a','a',nm('a')+' pays','decimal')}${inp('b','b',nm('b')+' pays','decimal')}</div>`
    :m==='percent'?`<div class="two">${inp('pa','a',nm('a')+' %','decimal')}${inp('pb','b',nm('b')+' %','decimal')}</div>`
    :m==='shares'?`<div class="two">${inp('sa','a',nm('a')+' shares','decimal')}${inp('sb','b',nm('b')+' shares','decimal')}</div>`
    :`<p class="note">${m==='items'?'Each person pays for the receipt items assigned to them, and half of the shared ones.':'Each pays half.'}</p>`;
  if(m==='percent'){const p=$('#edX [data-v=pb]');if(p)p.value=fnum(100-pnum(v.pa)).replace(/[.,]00$/,'')}
  $('#edA').disabled=m==='items';
  const box=$('#edItems');box.hidden=!(ED.items&&ED.items.length);
  if(!box.hidden){$('#edItemsL').innerHTML=edItemsHTML();$('#edItemsN').textContent=`${ED.items.length} item${ED.items.length===1?'':'s'}`;
    $('#edOpenRc').hidden=!ED.id||!!ED.fromReceipt}
}
function edCalc(){
  const T=r2(ED.amount),v=ED.val;
  if(!(T>0))return {err:'Enter the amount.'};
  let a;
  if(ED.method==='items'){const s=ED.itemsOwe.a+ED.itemsOwe.b;a=s?r2(T*ED.itemsOwe.a/s):0}
  else if(ED.method==='exact'){const A=pnum(v.a),B=pnum(v.b);if(Math.abs(A+B-T)>.004)return {err:`The two amounts add up to ${efmt(A+B)}, not ${efmt(T)}.`};if(A<0||B<0)return {err:'Amounts can\'t be negative.'};a=A}
  else if(ED.method==='percent'){const p=pnum(v.pa);if(p<0||p>100)return {err:'Use a percentage from 0 to 100.'};a=r2(T*p/100)}
  else if(ED.method==='shares'){const x=pnum(v.sa),y=pnum(v.sb);if(x<0||y<0||x+y<=0)return {err:'Give at least one share.'};a=r2(T*x/(x+y))}
  else a=r2(T/2);
  return {owe:{a,b:r2(T-a)}};
}
function edPreview(){
  const R=$('#edR');let bad=false,html;
  if(ED.mode==='payment'){
    const ok=ED.amount>0,to=other(ED.from);bad=!ok;
    let after=balance(live());if(ED.id){const old=LG.entries.find(e=>e.id===ED.id);if(old)after-=old.from==='a'?old.amount:-old.amount}
    after=r2(after+(ED.from==='a'?1:-1)*(ok?ED.amount:0));
    html=ok?`<b>${esc(nm(ED.from))} pays ${esc(nm(to))} ${esc(efmt(ED.amount))}</b>${Math.abs(after)<.005?'Afterwards you\'re all settled up.':`Afterwards ${esc(nm(after>0?'b':'a'))} owes ${esc(nm(after>0?'a':'b'))} ${esc(efmt(Math.abs(after)))}.`}`:'Enter the amount.';
  }else{
    const c=edCalc();bad=!!c.err;
    if(bad)html=esc(c.err);
    else{const o=other(ED.paidBy);html=`<b>${esc(nm('a'))} ${esc(efmt(c.owe.a))} · ${esc(nm('b'))} ${esc(efmt(c.owe.b))}</b>${c.owe[o]>0?`${esc(nm(o))} owes ${esc(nm(ED.paidBy))} ${esc(efmt(c.owe[o]))} for this.`:'Nobody owes anything for this.'}`}
  }
  R.innerHTML=html;R.className=bad?'bad':'';$('#edS').disabled=bad;
}
$('#edD').oninput=e=>{ED.desc=e.target.value;if(ED.catAuto){const c=guessCat(ED.desc);if(c!==ED.cat){ED.cat=c;edButtons()}}};
$('#edCat').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;ED.cat=b.dataset.c;ED.catAuto=false;edButtons()};
$('#edMChg').onclick=()=>{ED.showM=true;edButtons();$('#edM button[aria-pressed=true]')?.focus()};
$('#edRep').onchange=e=>{ED.repOn=e.target.checked};
$('#edOpenRc').onclick=()=>{const id=ED.id;edDlg.close();showRc(id)};
document.addEventListener('click',e=>{const m=$('#edMore');if(m.open&&!m.contains(e.target))m.open=false});
$('#edT').onchange=e=>{ED.date=/^\d{4}-\d\d-\d\d$/.test(e.target.value)?e.target.value:today()};
$('#edA').oninput=e=>{ED.amount=pnum(e.target.value);if(ED.method==='exact'&&ED.val.a!==''){ED.val.b=fnum(r2(ED.amount-pnum(ED.val.a)));const i=$('#edX [data-v=b]');if(i)i.value=ED.val.b}edPreview()};
$('#edA').onchange=e=>{if(e.target.value)e.target.value=fnum(ED.amount)};
$('#edP').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;ED.paidBy=b.dataset.p;edButtons();edPreview()};
$('#edDir').onclick=e=>{const b=e.target.closest('[data-d]');if(!b)return;ED.from=b.dataset.d;edButtons();edPreview()};
$('#edM').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;ED.method=b.dataset.m;
  if(b.dataset.m==='exact'&&ED.val.a===''){const h=r2(ED.amount/2);ED.val.a=fnum(h);ED.val.b=fnum(r2(ED.amount-h))}
  if(b.dataset.m==='items'&&ED.receiptTotal)ED.amount=ED.receiptTotal,$('#edA').value=fnum(ED.amount);
  edButtons();edMethod();edPreview()};
// typing one side fills in the other: amounts and percentages always add up
$('#edX').oninput=e=>{const k=e.target.dataset.v;if(!k)return;const v=ED.val;v[k]=e.target.value;
  const set=(key,val)=>{v[key]=val;const i=$(`#edX [data-v=${key}]`);if(i)i.value=val};
  if(k==='a')set('b',fnum(r2(ED.amount-pnum(v.a))));else if(k==='b')set('a',fnum(r2(ED.amount-pnum(v.b))));
  else if(k==='pa')set('pb',String(r2(100-pnum(v.pa))));else if(k==='pb')v.pa=String(r2(100-pnum(v.pb))),set('pa',v.pa);
  edPreview()};
$('#edF').addEventListener('submit',e=>e.preventDefault());
$('#edC').onclick=()=>edDlg.close();
$('#edF').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();if(!$('#edS').disabled)$('#edS').click()}});
$('#edS').onclick=()=>{
  const now=Date.now();let rec;
  if(ED.mode==='payment'){if(!(ED.amount>0))return;rec={type:'payment',amount:r2(ED.amount),date:ED.date,from:ED.from}}
  else{const c=edCalc();if(c.err)return;
    rec={type:'expense',desc:ED.desc.trim()||'Expense',amount:r2(ED.amount),date:ED.date,paidBy:ED.paidBy,method:ED.method,owe:c.owe,
      val:{a:pnum(ED.val.a),b:pnum(ED.val.b),pa:pnum(ED.val.pa),sa:pnum(ED.val.sa),sb:pnum(ED.val.sb)}};
    rec.cat=CAT[ED.cat]?ED.cat:'other';
    if(ED.items){rec.items=ED.items;rec.itemsOwe=ED.itemsOwe;if(ED.pct!=null)rec.pct=ED.pct;if(ED.rc)rec.rc=ED.rc}
    // the picture may have finished after the form opened
    if(rec.rc&&!rec.rc.pic&&ED.fromReceipt&&S.receipt.pic)rec.rc.pic=S.receipt.pic;
    if(rec.rc&&ED.pic)rec.rc.pic=ED.pic}
  let e=ED.id&&LG.entries.find(x=>x.id===ED.id);
  if(e)Object.assign(e,rec,{updated:now});else{e={id:uid()+uid(),created:now,updated:now,...rec};LG.entries.push(e)}
  // monthly: switched here on the expense itself, or (for a copy) on the expense it came from
  if(rec.type==='expense'&&!$('#edRepW').hidden){const o=ED.org||(e.src?null:e);
    if(o&&!!o.rep!==ED.repOn){if(ED.repOn)o.rep=repStart(o.date);else delete o.rep;if(o!==e){o.updated=now;stamp(o);push(o)}}}
  if(rec.type==='expense'&&ED.pic&&picOf(e)!==ED.pic)setPic(e,ED.pic);     // a picture added before saving
  stamp(e);lsave();push(e);persistOnce();edDlg.close();runRepeats();renderLedger();
  if(picOf(e))upPic(picOf(e)).catch(()=>{});      // its picture, to the shared list
  if(ED.fromReceipt){S.receipt.savedId=e.id;S.receipt.base=sig();delete S.receipt.sample;save();renderTotals();toast(ED.id?'Saved expense updated':'Added to expenses',()=>{location.hash='expenses'},'View')}
  else if(!$('#split').hidden)toast(rec.type==='payment'?'Payment recorded':ED.id?'Expense updated':'Expense added',()=>{location.hash='expenses'},'View');
  else toast(rec.type==='payment'?'Payment recorded':ED.id?'Expense updated':'Expense added',false);
};
$('#edDel').onclick=()=>{const e=LG.entries.find(x=>x.id===ED.id);if(!e)return;
  e.deleted=true;e.updated=Date.now();stamp(e);lsave();push(e);edDlg.close();renderLedger();renderTotals();
  toast(`Deleted ${e.type==='payment'?'payment':e.desc}`,()=>{e.deleted=false;e.updated=Date.now();stamp(e);lsave();push(e);renderLedger();renderTotals()})};
edDlg.addEventListener('click',e=>{if(e.target===edDlg)edDlg.close()});
