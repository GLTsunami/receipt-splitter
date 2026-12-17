// The Split page: reading a receipt, its items and totals, the list of receipts, saving to expenses.
import {parseATQR} from '../engines/atqr.js';
import {makePic, ocr, pictureFromFiles, readPdf, readQR, READS} from '../engines/files.js';
import {applyMemory, picOf, rcOfEntry} from '../engines/ledger.js';
import {PICS} from '../engines/pics.js';
import {priceChange, priceHistory, priceKey, unitOf} from '../engines/prices.js';
import {bestReading, noReceipt, reconciles} from '../engines/receipt.js';
import {calc} from '../engines/split.js';
import {LOC, tr} from '../lang.js';
import {efmt, fmt, fnum, LG, live, lsave, nm, push, S, save, stamp, synced} from '../state.js';
import {renderAccount} from './account.js';
import {openEd} from './editor.js';
import {renderLedger} from './expenses.js';
import {busy, hideToast, showErr, toast} from './feedback.js';
import {renderHome} from './home.js';
import {setPic, showThumb, upPic, zoomOpen} from './pictures.js';
import {$, calm, esc, pnum, r2, today, uid} from '../util.js';

const hist=[];
const snap=()=>{hist.push(JSON.stringify(S.receipt));if(hist.length>40)hist.shift();$('#undo').disabled=false};
const undo=()=>{if(!hist.length)return;S.receipt=JSON.parse(hist.pop());$('#undo').disabled=!hist.length;save();renderAll();hideToast()};

// what each thing cost the last time (from the saved receipts, leaving this one out), for a word under it
let PH=new Map();
function priceNote(it){
  const ch=priceChange(PH.get(priceKey(it.label||it.name)),unitOf(it),S.receipt.date||today());if(!ch)return '';
  const up=ch.diff>0,p=efmt(ch.prev),d=new Date(ch.date+'T12:00').toLocaleDateString(LOC,{day:'numeric',month:'short'}),each=it.qty!==1;
  return `<span class="pch ${up?'up':'down'}"><span aria-hidden="true">${up?'▲':'▼'}</span> ${esc(up?(each?tr('Up from {p} each on {d}',{p,d}):tr('Up from {p} on {d}',{p,d})):(each?tr('Down from {p} each on {d}',{p,d}):tr('Down from {p} on {d}',{p,d})))}</span>`;
}
function rowHTML(it){
  const net=it.price-(S.savings?it.discount:0),R0=S.receipt;
  const bits=[it.qty!==1?`${esc(it.qty)} ×`:'',it.discount?`<em>${esc(tr('−{n} saving',{n:fnum(it.discount)}))}</em>`:'',
    it.fixed!=null?`<strong class="w">${esc(tr('Read as {n}, corrected to match the subtotal: check it',{n:fnum(it.fixed)}))}</strong>`:'',
    it.suspect?`<strong class="w">${tr('Possibly misread: check against the receipt')}</strong>`:'',it.mem?`<span class="memo">${tr('as last time')}</span>`:'',R0.none||R0.sample?'':priceNote(it)].filter(Boolean).join(' · ');
  return `<div class="it ${it.who}" data-id="${esc(it.id)}">
  <div class="seg" role="group" aria-label="${tr('Whose item')}">${['a','s','b'].map(w=>`<button type="button" data-w="${w}" aria-pressed="${it.who===w}">${w==='s'?tr('Shared'):esc(nm(w))}</button>`).join('')}</div>
  <div class="nm"><input value="${esc(it.label||it.name)}" data-f="label" aria-label="${tr('Item name')}" placeholder="${tr('Item name')}">${bits?`<small>${bits}</small>`:''}</div>
  <div class="pr"><input value="${fnum(it.price)}" data-f="price" inputmode="decimal" aria-label="${tr('Price')}">${it.discount&&S.savings?`<small>${esc(tr('pays {n}',{n:fnum(net)}))}</small>`:''}</div>
  <button class="x" type="button" aria-label="${tr('Remove item')}" title="${tr('Remove')}">×</button></div>`;
}

function renderList(){
  const R=S.receipt;PH=priceHistory(live(),R.savedId);
  document.body.classList.toggle('norc',!!R.none);showThumb();$('#addPic').hidden=!!(R.none||R.sample||R.pic);
  $('#list').innerHTML=R.items.length?R.items.map(rowHTML).join(''):`<p class="empty">${tr('No items found yet. Add them by hand, or try a sharper photo.')}</p>`;
  $('#store').innerHTML=esc(R.store||tr('Receipt'))+(R.sample?`<span class="tag">${tr('Sample receipt')}</span>`:'');
  const sv=savedEntry(),day=sv?sv.date:R.date;
  let d='';if(day){const t=new Date(day+'T12:00');d=isNaN(t)?day:t.toLocaleDateString(LOC,{day:'numeric',month:'short',year:'numeric'})}
  $('#sub').textContent=[d,tr.n(R.items.length,'{n} item','{n} items'),R.sample?tr('Sample to show how it works: add your own receipt above'):''].filter(Boolean).join(' · ');
  $('#raw').hidden=!R.raw;$('#rawT').textContent=R.raw||'';
}

export function renderTotals(){
  const c=calc(S.receipt,S),R=S.receipt;
  $('#la').textContent=nm('a');$('#lb').textContent=nm('b');
  $('#ta').textContent=fmt(c.a);$('#tb').textContent=fmt(c.b);
  const sh=c.ns?tr(' + half of {n} shared',{n:c.ns}):'';
  $('#ca').textContent=tr.n(c.na,'{n} item','{n} items')+sh;$('#cb').textContent=tr.n(c.nb,'{n} item','{n} items')+sh;
  const t=c.a+c.b||1;$('#ba').style.width=Math.max(0,c.a/t*100)+'%';$('#bb').style.width=Math.max(0,c.b/t*100)+'%';
  $('#tt').textContent=fmt(c.total);
  $('#pa').textContent=nm('a');$('#pb').textContent=nm('b');
  for(const b of document.querySelectorAll('#payer button'))b.setAttribute('aria-pressed',b.dataset.p===S.paidBy);
  const payer=S.paidBy,other=payer==='a'?'b':'a';
  $('#owe').textContent=tr('{a} owes {b} {n}',{a:nm(other),b:nm(payer),n:fmt(c[other])});
  $('#ma').textContent=`${nm('a')} ${fmt(c.a)}`;$('#mb').textContent=`${nm('b')} ${fmt(c.b)}`;
  $('#alla').textContent=nm('a');$('#allb').textContent=nm('b');
  const saved=savedEntry();
  $('#rmRc').textContent=saved?tr('Delete receipt'):tr('Remove receipt');
  $('#saveExp').textContent=saved?tr('Update saved expense'):tr('Add to expenses');$('#saveExp').disabled=$('#mSave').disabled=!(c.total>0);
  $('#mSave').textContent=saved?tr('Update expense'):tr('Add to expenses');
  $('#saveN').textContent=saved?tr('Saved in expenses as "{d}". Changes here aren\'t copied over until you update it.',{d:saved.desc}):tr('Records {n} paid by {a} in your shared expenses, split the way you choose.',{n:fmt(c.total),a:nm(payer)});
  const ck=[];
  if(R.subtotal!=null){const ok=Math.abs(c.gross-R.subtotal)<.01;ck.push([(ok?tr('Items match the receipt subtotal'):tr('Items add up to {a}, receipt says {b}. Check for a missed or misread line',{a:fmt(c.gross),b:fmt(R.subtotal)}))+(R.subGuess?tr(' (worked out from the total)'):''),fmt(R.subtotal),!ok])}
  else ck.push([tr('Items before savings'),fmt(c.gross)]);
  if(c.sav)ck.push([S.savings?tr('Savings on items'):tr('Savings on items (ignored)'),'−'+fmt(c.sav)]);
  for(const a of R.adjustments)ck.push([a.label+(c.usePaid||a.on?'':tr(' (not split)')),a.amount<0?'+'+fmt(-a.amount):'−'+fmt(a.amount)]);
  if(R.total!=null)ck.push([R.adjustments.some(a=>a.kind==='fee')?tr('Total paid'):tr('Paid at the till'),fmt(R.total)]);
  else ck.push([tr('No total found on the receipt: splitting the items'),fmt(c.total),!!R.raw]);
  if(R.qr&&R.total!=null&&Math.abs(R.qr.total-R.total)<.005)ck.push([tr('✓ Total confirmed by the receipt\'s QR code'),'']);
  ck.push([c.usePaid?tr('Total to split (what was paid)'):tr('Total to split (cost after savings)'),fmt(c.total)]);
  $('#chk').innerHTML=ck.map(([l,v,w])=>`<li${w?' class="warn"':''}><span>${esc(l)}</span><span>${esc(v)}</span></li>`).join('');
  $('#basis').innerHTML=c.paid==null?'':[['paid',tr('What you paid at the till ({n})',{n:fmt(c.paid)}),tr('Matches the receipt total. Each person pays in proportion to their items.')],['cost',tr('The real cost after savings ({n})',{n:fmt(c.cost)}),tr('Savings that go back onto your loyalty card count as money back, so the split comes out lower than the till total.')]].map(([v,l,s])=>`<label class="opt"><input type="radio" name="basis" value="${v}"${(c.usePaid?'paid':'cost')===v?' checked':''}><span>${esc(l)}<small>${s}</small></span></label>`).join('');
  $('#adjs').innerHTML=c.usePaid?'':R.adjustments.map((a,i)=>`<label class="opt"><input type="checkbox" data-adj="${i}"${a.on?' checked':''}><span>${esc(a.amount<0?tr('Add {a} ({n}) to the total',{a:a.label,n:fmt(-a.amount)}):tr('Take {a} ({n}) off the total',{a:a.label,n:fmt(a.amount)}))}<small>${a.kind==='fee'?tr('A fee on the whole order, shared in proportion to each person\'s items.'):a.kind==='payment'?tr('Looks like a balance or voucher used to pay. That is a way of paying, not a saving, so it is usually left off.'):tr('A discount on the whole basket, shared in proportion to each person\'s items.')}</small></span></label>`).join('');
  $('#sav').checked=S.savings;$('#pct').value=S.pct;$('#pctl').textContent=`${nm('a')} ${S.pct}% · ${nm('b')} ${100-S.pct}%`;$('#pct').setAttribute('aria-valuetext',tr('{a} pays {p}%, {b} {q}%',{a:nm('a'),b:nm('b'),p:S.pct,q:100-S.pct}));
  // the panel says which receipt it is showing, and slides its numbers in when that changes
  const k=selKey(),as=$('#asel'),day=saved?saved.date:R.date,dt=day?new Date(day+'T12:00').toLocaleDateString(LOC,{day:'numeric',month:'short'}):'';
  as.innerHTML=`<b>${esc(saved?saved.desc:R.store||tr('Receipt'))}</b><span>${esc([dt,saved?tr('saved'):R.sample?tr('sample'):tr('not saved yet')].filter(Boolean).join(' · '))}</span>`;
  if(k!==aselK){if(aselK!==null&&!calm()){as.classList.remove('flash');void as.offsetWidth;as.classList.add('flash')}aselK=k}
  if(!$('#home').hidden)renderHome();
  renderRcs();
}
let aselK=null;
export const renderAll=()=>{renderList();renderTotals()};

function summary(){
  const c=calc(S.receipt,S),R=S.receipt,payer=S.paidBy,other=payer==='a'?'b':'a';
  const line=it=>`  ${it.label||it.name}  ${fmt(it.price-(S.savings?it.discount:0))}`;
  const grp=(w,t)=>{const l=R.items.filter(i=>i.who===w);return l.length?`\n${t}:\n${l.map(line).join('\n')}`:''};
  return `${R.store||tr('Receipt')}${R.date?' · '+R.date:''} · ${fmt(c.total)}\n${nm('a')}: ${fmt(c.a)} · ${nm('b')}: ${fmt(c.b)}\n${tr('{a} owes {b} {n}',{a:nm(other),b:nm(payer),n:fmt(c[other])})}\n`+grp('a',nm('a'))+grp('b',nm('b'))+grp('s',tr('Shared ({p}/{q})',{p:S.pct,q:100-S.pct}));
}

export async function handle(files){
  files=[...files].filter(f=>/^image\//.test(f.type)||f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  if(!files.length){showErr(tr('That file type isn\'t supported. Use a photo (JPG, PNG, WebP) or a PDF.'));return}
  showErr('');busy(true,tr('Opening the receipt…'),files.length>1?tr('{n} files',{n:files.length}):files[0].name,undefined,0);
  try{
    let text='',imgs=[],scans=[];
    for(const f of files){
      if(/^image\//.test(f.type)){imgs.push(f);scans.push(f)}
      else{busy(true,tr('Opening the PDF…'),f.name,undefined,0);const r=await readPdf(f,(n,N)=>busy(true,tr('Reading the PDF…'),N>1?tr('Page {n} of {N}',{n,N}):'',(n-1)/N,1));imgs.push(...r.imgs);if(r.text.replace(/\s/g,'').length>60)text+=r.text+'\n';else scans.push(...r.imgs)}
    }
    // the AT's QR code, when the photo or PDF shows it: a certain total and date to check the reading by
    const qr=parseATQR(await readQR(imgs).catch(()=>''));
    // Photos are read one way, and only when the items don't add up to the receipt's total, read again
    // other ways (READS); the reading that adds up, or reads cleanest, is kept.
    let R;
    if(scans.length){const texts=[];
      for(const [n,o] of READS.entries()){
        if(n)busy(true,tr('Checking the reading…'),tr('The items didn\'t add up: reading the photo again another way'),undefined,1);
        texts.push(text+await ocr(scans,(t,d,p,v)=>busy(true,tr(n?'Checking the reading…':t,v),d&&tr(d,v),p,1),o));
        R=bestReading(texts,qr);if(reconciles(R))break}}
    else R=bestReading([text],qr,false);
    busy(true,tr('Finding the items…'),tr('Prices, discounts and the total'),undefined,2);
    await new Promise(r=>setTimeout(r,60));     // let that step show before the work
    const mem=applyMemory(R,live());
    snap();S.receipt=R;S.draft=null;rcOpen=rcScroll=true;save();busy(false);renderAll();
    // keep a small picture of it alongside (in the background: the items are already on screen)
    makePic(imgs).then(async b=>{if(!b)return;const id='p'+uid()+uid();await PICS.put({id,blob:b,created:Date.now(),used:Date.now(),up:false});
      R.pic=id;if(S.receipt===R){save();showThumb()}
      // saved to expenses before the picture was ready: give the expense its picture now
      const e=R.savedId&&LG.entries.find(x=>x.id===R.savedId&&!x.deleted);
      if(e&&!picOf(e)){setPic(e,id);e.updated=Date.now();lsave();push(e);renderLedger();upPic(id).catch(()=>{})}}).catch(()=>{});
    if(!R.items.length)showErr(tr('No items could be read. Try a flatter, sharper photo in good light, or add the items by hand. You can see what was read under the list.'));
    else{toast(tr.n(R.items.length,'Read {n} item','Read {n} items')+(mem?tr.n(mem,', {n} set the way you split it before',', {n} set the way you split them before'):'')+(scans.length?tr('. Check prices against the photo'):'')+tr('. Now tap whose each one is, then add it to expenses.'),false);
      $('#mSave').classList.remove('nudge');void $('#mSave').offsetWidth;$('#mSave').classList.add('nudge')}   // point at the save button below
    $('#rc').scrollIntoView({behavior:calm()?'auto':'smooth',block:'start'});
  }catch(e){busy(false);showErr(e&&e.message?tr(e.message):tr('Something went wrong reading that receipt.'))}
}

// ---------- events ----------
$('#pick').onclick=()=>$('#file').click();
// on a phone: straight to the camera
$('#cam').onclick=()=>$('#camF').click();
$('#camF').onchange=e=>{if(e.target.files.length)handle(e.target.files);e.target.value=''};
$('#file').onchange=e=>{if(e.target.files.length)handle(e.target.files);e.target.value=''};
let dc=0;
addEventListener('dragenter',e=>{if([...e.dataTransfer.types].includes('Files')){dc++;$('#over').classList.add('on')}});
addEventListener('dragleave',()=>{if(--dc<=0){dc=0;$('#over').classList.remove('on')}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();dc=0;$('#over').classList.remove('on');if(e.dataTransfer.files.length)handle(e.dataTransfer.files)});
addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])];if(f.length){e.preventDefault();handle(f)}});
addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==='z'&&!/INPUT/.test(document.activeElement.tagName)){e.preventDefault();undo()}
});
$('#thumb').onclick=()=>zoomOpen($('#thumb').src);
// a receipt typed in, or read before pictures were kept: add its picture here (a saved one keeps it too)
$('#addPic').onclick=()=>$('#addPicF').click();
$('#addPicF').onchange=async ev=>{
  const files=[...ev.target.files].filter(f=>/^image\//.test(f.type)||f.type==='application/pdf'||/\.pdf$/i.test(f.name));ev.target.value='';
  if(!files.length)return;const R=S.receipt,btn=$('#addPic');btn.disabled=true;btn.textContent=tr('Making the picture…');
  const b=await pictureFromFiles(files).catch(()=>null);
  btn.disabled=false;btn.textContent=tr('Add picture');
  if(!b){toast(tr('That file couldn\'t be turned into a picture. Try a PDF or a photo (JPG, PNG).'),false);return}
  const id='p'+uid()+uid();
  try{await PICS.put({id,blob:b,created:Date.now(),used:Date.now(),up:false})}catch(err){toast(tr('There\'s no room to keep the picture on this device.'),false);return}
  R.pic=id;save();
  const e=R.savedId&&LG.entries.find(x=>x.id===R.savedId&&!x.deleted);
  if(e){setPic(e,id);e.updated=Date.now();stamp(e);lsave();push(e);renderLedger();upPic(id).catch(()=>{})}
  if(S.receipt===R){renderList();toast(e?tr('Picture kept with the saved expense'):tr('Picture added: it\'s kept with the expense when you add it'),false)}};
$('#zoom').onclick=()=>$('#zoom').close();     // a tap anywhere closes it (Escape too, as for any window)
$('#undo').onclick=undo;

const item=el=>{const row=el.closest('.it');return row&&S.receipt.items.find(i=>i.id===row.dataset.id)};
$('#list').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const it=item(b);if(!it)return;
  if(b.dataset.w){if(it.who===b.dataset.w)return;snap();it.who=b.dataset.w;if(it.mem){delete it.mem;const m=b.closest('.it').querySelector('.memo');if(m)m.remove()}const row=b.closest('.it');row.className='it '+it.who;for(const x of row.querySelectorAll('[data-w]'))x.setAttribute('aria-pressed',x.dataset.w===it.who)}
  else if(b.classList.contains('x')){snap();S.receipt.items=S.receipt.items.filter(i=>i!==it);renderList();toast(tr('Removed {a}',{a:it.label||it.name||tr('item')}),undo)}
  save();renderTotals();
});
$('#list').addEventListener('focusin',e=>{if(e.target.dataset.f)snap()});
$('#list').addEventListener('input',e=>{const f=e.target.dataset.f,it=item(e.target);if(!f||!it)return;if(f==='price'){it.price=pnum(e.target.value);delete it.fixed;delete it.suspect}else it.label=e.target.value;save();renderTotals()});
$('#list').addEventListener('change',e=>{if(e.target.dataset.f==='price'){const it=item(e.target);if(it)e.target.value=fnum(it.price)}});
// Remove receipt: clears the split page (an expense already saved from it stays in expenses)
// a saved receipt is deleted from the shared expenses too (with undo); the one being made is just cleared
$('#rmRc').onclick=()=>{const e=savedEntry();
  if(e){const R=S.receipt,o=setOf(),del=v=>{e.deleted=v;e.updated=Date.now();stamp(e);lsave();push(e)};del(true);
    if(S.draft){S.receipt=S.draft.R;useSet(S.draft.set);S.draft=null}else S.receipt=noReceipt();
    hist.length=0;$('#undo').disabled=true;save();renderAll();renderLedger();
    toast(tr('Deleted {d} from expenses',{d:e.desc}),()=>{del(false);stashDraft();S.receipt=R;useSet(o);rcOpen=true;save();renderAll();renderLedger()});return}
  snap();const was=S.receipt.store||tr('Receipt');S.receipt=noReceipt();save();renderAll();toast(tr('Removed {a}',{a:was}),undo)};
// no PDF or photo: start an empty receipt and type the items in
$('#manual').onclick=()=>{snap();S.draft=null;rcOpen=true;S.receipt={...noReceipt(),none:false,store:tr('Receipt'),date:today()};save();renderAll();$('#add').click()};
$('#add').onclick=()=>{snap();S.receipt.items.push({id:uid(),name:'',label:'',qty:1,price:0,discount:0,who:'s'});save();renderAll();const ins=$('#list').querySelectorAll('.it:last-child input');ins[0]&&ins[0].focus()};
for(const b of document.querySelectorAll('[data-all]'))b.onclick=()=>{snap();S.receipt.items.forEach(i=>i.who=b.dataset.all);save();renderAll()};
$('#payer').onclick=e=>{const b=e.target.closest('button');if(!b)return;S.paidBy=b.dataset.p;save();renderTotals()};
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(summary());toast(tr('Summary copied'),false)}catch(e){toast(tr('Copy was blocked by the browser'),false)}};
$('#basis').onchange=e=>{if(e.target.name!=='basis')return;S.basis=e.target.value;save();renderTotals()};
$('#sav').onchange=e=>{S.savings=e.target.checked;save();renderAll()};
$('#pct').oninput=e=>{S.pct=+e.target.value;save();renderTotals()};
$('#adjs').onchange=e=>{const i=e.target.dataset.adj;if(i==null)return;snap();S.receipt.adjustments[i].on=e.target.checked;save();renderTotals()};
for(const w of ['a','b']){const el=$('#n'+w);el.value=nm(w);el.oninput=()=>{S.names[w]=el.value.trim()||(w==='a'?'Me':'Partner');save();renderTotals();for(const x of document.querySelectorAll(`#list [data-w=${w}]`))x.textContent=nm(w);renderLedger();renderAccount();if(synced())RSSync.setNames({...S.names})}}
export function savedEntry(){const id=S.receipt.savedId;return id?LG.entries.find(e=>e.id===id&&!e.deleted):null}

// ----- the receipts list on the split page -----
// One receipt is open at a time (S.receipt, with the split settings in S). The others are every receipt
// saved in the shared expenses (so both phones see them) plus, while a saved one is open, the receipt
// being made before it was opened (S.draft), kept so it isn't lost.
const setOf=()=>({paidBy:S.paidBy,pct:S.pct,savings:S.savings,basis:S.basis});
function useSet(o){for(const k of ['paidBy','pct','savings','basis'])if(o&&o[k]!=null)S[k]=o[k]}
// a fingerprint of the open receipt, to tell whether a saved one was changed since it was opened
export function sig(R=S.receipt){return JSON.stringify([R.items.map(i=>[i.label||i.name,i.price,i.discount,i.who]),R.adjustments.map(a=>!!a.on),setOf()])}
function selKey(){const R=S.receipt;return R.none?'':savedEntry()?R.savedId:'draft'}
function stashDraft(){const c=S.receipt;if(!c.savedId&&!c.none)S.draft={R:c,set:setOf()}}
// a receipt being worked on opens unfolded; an already saved one starts folded
let rcOpen=!S.receipt.savedId,rcMore=8,rcKey='',rcSel,rcScroll=false;
function pickRc(k){
  const cur=S.receipt;
  if(k===selKey()){rcOpen=!rcOpen;renderRcs();return}
  // leaving a saved receipt whose changes weren't copied to its expense: offer to go back to them
  let back=null;const ex=savedEntry();
  if(ex&&cur.base&&sig()!==cur.base){const o=setOf();back=()=>{stashDraft();S.receipt=cur;useSet(o);rcOpen=rcScroll=true;save();renderAll()}}
  if(k==='draft'){if(!S.draft)return;S.receipt=S.draft.R;useSet(S.draft.set);S.draft=null}
  else{const e=LG.entries.find(x=>x.id===k&&!x.deleted);if(!e)return;stashDraft();const {R,set}=rcOfEntry(e,S.savings);S.receipt=R;useSet(set);R.base=sig()}
  rcOpen=rcScroll=true;hist.length=0;$('#undo').disabled=true;save();renderAll();
  if(back)toast(tr('Changes to {d} weren\'t saved',{d:ex.desc}),back,tr('Go back'));
}
function rcHead(c,sel){
  let t,a,b,n,date,title,tags=[];
  if(c.e&&!sel){const e=c.e;t=e.amount;a=e.owe.a;b=e.owe.b;n=e.items.length;date=e.date;title=e.desc}
  else{const R=c.R||S.receipt,k=calc(R,sel?S:c.set);t=k.total;a=k.a;b=k.b;n=R.items.length;date=c.e?c.e.date:R.date;title=c.e?c.e.desc:R.store||tr('Receipt');
    if(c.k==='draft')tags.push(R.sample?tr('Sample'):tr('Not saved yet'));else if(R.base&&sig()!==R.base)tags.push(tr('Changes not saved'))}
  const d=date?new Date(date+'T12:00').toLocaleDateString(LOC,{day:'numeric',month:'short'}):'',tot=Math.abs(a)+Math.abs(b)||1;
  return `<span class="chev" aria-hidden="true">›</span><span class="rt"><b>${esc(title)}</b>${tags.map(x=>` <span class="tag">${esc(x)}</span>`).join('')}
    <small>${esc([d,tr.n(n,'{n} item','{n} items'),`${nm('a')} ${efmt(a)} · ${nm('b')} ${efmt(b)}`].filter(Boolean).join(' · '))}</small></span>
    <span class="rv"><b>${esc(efmt(t))}</b><span class="mb" aria-hidden="true"><i class="a" style="width:${Math.max(0,a)/tot*100}%"></i><i class="b" style="width:${Math.max(0,b)/tot*100}%"></i></span></span>`;
}
export function renderRcs(){
  try{LG}catch(e){return}
  const sel=selKey(),cards=[],box=$('#rcs');
  const d=sel==='draft'?{R:S.receipt,set:setOf()}:S.draft;
  if(d)cards.push({k:'draft',R:d.R,set:d.set});
  const saved=live().filter(e=>e.type==='expense'&&e.items&&e.items.length).sort((x,y)=>y.date.localeCompare(x.date)||(y.created||0)-(x.created||0));
  const shown=saved.slice(0,Math.max(rcMore,saved.findIndex(e=>e.id===sel)+1)),more=saved.length-shown.length;
  for(const e of shown)cards.push({k:e.id,e});
  const key=cards.map(c=>c.k).join()+'|'+sel+'|'+more,fresh=key!==rcKey;
  if(fresh){rcKey=key;
    $('#rcHold').append($('#rc'));  // the editor steps out while the list is rebuilt, then goes into the open card
    box.innerHTML=cards.map(c=>`<div class="rcard${c.k===sel?' sel':''}" data-k="${esc(c.k)}"><button type="button" class="rhead"></button><div class="rbody"><div></div></div></div>`).join('')
      +(more?`<button type="button" class="ghost rmore">${tr.n(more,'Show {n} older receipt','Show {n} older receipts')}</button>`:'');
    const host=box.querySelector('.rcard.sel .rbody>div');if(host)host.append($('#rc'));
  }
  for(const c of cards){const card=box.querySelector(`.rcard[data-k="${CSS.escape(c.k)}"]`),h=card.firstElementChild,on=c.k===sel;
    h.innerHTML=rcHead(c,on);h.setAttribute('aria-expanded',on&&rcOpen);
}
  const sc=box.querySelector('.rcard.sel');
  if(sc){// a card for a different receipt unfolds from its header (the same one, just saved, stays open)
    if(fresh&&rcSel!==undefined&&S.receipt!==rcSel&&rcOpen&&!calm())void sc.offsetHeight;
    sc.classList.toggle('open',rcOpen);
    if(rcScroll){const r=sc.getBoundingClientRect();if(r.top<70||r.top>innerHeight-120)sc.scrollIntoView({block:'start',behavior:calm()?'auto':'smooth'})}}
  rcSel=S.receipt;rcScroll=false;
}
// show a saved receipt on the Split page, opened
export function showRc(id){if(selKey()!==id)pickRc(id);else{rcOpen=true;renderRcs()}location.hash='split'}
// leaving the Split page folds a saved receipt again
export function foldSaved(){if(S.receipt.savedId)rcOpen=false}
$('#rcs').addEventListener('click',e=>{
  if(e.target.closest('.rmore')){rcMore+=10;renderRcs();return}
  const h=e.target.closest('.rhead');if(h)pickRc(h.parentElement.dataset.k)});

function receiptDraft(){
  const c=calc(S.receipt,S),R=S.receipt;
  return {desc:R.store||tr('Receipt'),amount:c.total,receiptTotal:c.total,date:R.date||today(),paidBy:S.paidBy,method:'items',fromReceipt:true,
    items:R.items.map(i=>({label:i.label||i.name||tr('Item'),price:r2(i.price-(S.savings?i.discount:0)),who:i.who})),itemsOwe:{a:c.a,b:c.b},pct:S.pct,
    // the whole receipt, so either phone can open it again exactly as it was split
    rc:{store:String(R.store||'').slice(0,60),date:R.date||'',currency:R.currency||'EUR',subtotal:R.subtotal!=null?R.subtotal:null,total:R.total!=null?R.total:null,
      items:R.items.map(i=>({id:i.id,label:i.label||i.name||tr('Item'),qty:i.qty||1,price:i.price,discount:i.discount||0,who:i.who})),
      adjustments:R.adjustments.map(a=>({label:a.label,amount:a.amount,kind:a.kind,on:!!a.on})),savings:S.savings,basis:S.basis,...(R.pic?{pic:R.pic}:{})}};
}
$('#saveExp').onclick=()=>{const d=receiptDraft(),ex=savedEntry();
  if(!ex)return openEd(d);
  openEd({...d,id:ex.id,desc:ex.desc,cat:ex.cat||'',date:ex.date,method:ex.method,val:ex.method==='items'?{}:{...ex.val},amount:ex.method==='items'?d.amount:d.amount})};
$('#mSave').onclick=()=>$('#saveExp').click();
$('#mSum').onclick=()=>scrollTo({top:$('#split aside').getBoundingClientRect().top+scrollY-$('.top').offsetHeight-12,behavior:calm()?'auto':'smooth'});
$('#mSave').onanimationend=e=>e.target.classList.remove('nudge');
