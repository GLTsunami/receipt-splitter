// Signing in and sharing: the account menu, the welcome window, and window.RSApp for sync.js.
import {balance, mergeEntries} from '../engines/ledger.js';
import {LANG, setLang, tr} from '../lang.js';
import {clearHub, clearLedger, clearNotes, efmt, LG, live, lsave, nm, S, save, SYNC, synced} from '../state.js';
import {balText, renderLedger, runRepeats} from './expenses.js';
import {toast} from './feedback.js';
import {later} from './later.js';
import {applyHub, hubBlocked, renderHub} from './hub.js';
import {applyNotes, notesBlocked, renderNotes} from './notes.js';
import {tidyPics} from './pictures.js';
import {renderAll, renderTotals} from './split.js';
import {$, esc, r2} from '../util.js';

let onbKey='';
const GLOGO='<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const PERSON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>';
const signedIn=()=>!['off','signedout'].includes(SYNC.state)&&!!SYNC.who;
const partner=()=>nm(SYNC.me==='b'?'a':'b');
// how sync is doing, in a few words: [dot style, text]
function syncLine(){const s=SYNC;
  if(s.state==='off')return ['none',tr('Saved on this device')];
  if(s.state==='signedout')return ['none',tr('Not signed in: expenses stay on this device')];
  if(s.state==='loading')return ['busy',tr('Connecting…')];
  if(s.state==='needonline')return ['off',tr('Connect to the internet once to finish setting up')];
  if(s.state==='nohousehold')return ['off',tr('Signed in, not sharing a list yet')];
  if(!s.online)return ['off',s.pending?tr('Offline: your changes will sync when you\'re back online'):tr('Offline: changes sync when you\'re back online')];
  if(s.pending||s.fromCache)return ['busy',tr('Syncing…')];
  return ['',s.members<2?tr('Synced. {a} hasn\'t joined yet',{a:partner()}):tr('Synced with the shared list')];
}
function initials(){const s=SYNC,n=synced()&&s.me?nm(s.me):s.display||s.who||'';
  return n.split(/[\s@._-]+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('')||'?'}
function avatarHTML(){const s=SYNC;if(!signedIn())return PERSON;
  return s.photo?`<img src="${esc(s.photo)}" alt="" referrerpolicy="no-referrer" data-i="${esc(initials())}">`:esc(initials())}
// a profile photo that can't load (offline, say) falls back to initials
addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'&&t.dataset.i!=null)t.replaceWith(document.createTextNode(t.dataset.i))},true);
export function renderAccount(){
  const s=SYNC,[c,t]=syncLine(),inS=signedIn();
  $('#meI').innerHTML=$('#mAv').innerHTML=avatarHTML();
  const d=$('#meDot');d.hidden=!inS;d.className=c;
  $('#me').setAttribute('aria-label',`${tr('Account and settings')}. ${t}`);
  $('#mName').textContent=inS?(synced()&&s.me?nm(s.me):s.display||s.who):tr('Not signed in');
  $('#mMail').textContent=inS?s.who:s.state==='off'?tr('Expenses are kept on this device'):tr('Sign in to share expenses with your partner');
  $('#mStat').innerHTML=`<span class="dot ${c}"></span><span>${esc(t)}</span>`;
  $('#mActs').innerHTML=s.state==='signedout'?`<button type="button" class="btn acc" data-act="onb">${tr('Sign in')}</button>`
    :s.state==='nohousehold'||s.state==='needonline'?`<button type="button" class="btn acc" data-act="onb">${tr('Finish setting up sharing')}</button>`
    :synced()&&s.members<2?`<button type="button" class="btn acc" data-act="onb">${esc(tr('Invite {a}',{a:partner()}))}</button>`:'';
  $('#mOut').hidden=!inS;
  $('#naL').textContent=tr(synced()&&s.me?(s.me==='a'?'You':'Your partner'):'First person');
  $('#nbL').textContent=tr(synced()&&s.me?(s.me==='b'?'You':'Your partner'):'Second person');
  $('#mPeople').textContent=synced()?tr('Shared with your partner: a name changed here changes on both phones.'):tr('The two people splitting, as shown everywhere in the app.');
  const TH=window.RSTheme;$('#mTheme').textContent=tr(TH.state.id==='custom'?'Your own colours':TH.theme(TH.state).name);
  for(const b of document.querySelectorAll('#langSeg [data-l]'))b.setAttribute('aria-pressed',b.dataset.l===LANG);
  // a reminder on the home and expenses pages until sharing is set up
  const ban=s.state==='signedout'?[tr('Share expenses with your partner'),tr('Sign in and you both see the same list, updated live. It keeps working without internet.'),tr('Sign in')]
    :s.state==='nohousehold'?[tr('Finish setting up sharing'),tr('Start a shared list, or join your partner\'s with their invite.'),tr('Continue')]
    :synced()&&s.members<2?[tr('Invite {a}',{a:partner()}),tr('Send the invite link so you both see the same list.'),tr('Invite')]:null;
  for(const id of ['#hBan','#lBan']){const el=$(id);el.hidden=!ban;el.innerHTML=ban?`<div><b>${esc(ban[0])}</b><span>${esc(ban[1])}</span></div><button type="button" class="btn acc" data-act="onb">${esc(ban[2])}</button>`:''}
  if(onbDlg.open)renderOnb();
}

// ----- welcome: sign in, start or join the shared list, invite the partner -----
const onbDlg=$('#onb'),menuDlg=$('#menu');
function openOnb(){onbKey='';renderOnb();if(!onbDlg.open)onbDlg.showModal()}
function onbHTML(){
  const s=SYNC,err=s.error?`<p class="err" role="alert">${esc(s.error)}</p>`:'',note=s.note?`<p>${esc(s.note)}</p>`:'';
  const steps=n=>`<div class="steps" aria-label="${tr('Step {n} of 3',{n})}">${[1,2,3].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}</div>`;
  const later=t=>`<div class="onfoot"><button type="button" class="link" data-act="later">${tr(t)}</button></div>`;
  // someone opening an invite: who sent it, and one button to join
  let iv=null;try{iv=s.invite&&JSON.parse(localStorage.getItem('receipt-splitter-invite-names')||'null')}catch(e){}
  const from=iv&&iv[iv.i],to=iv&&iv[iv.i==='a'?'b':'a'];
  if(s.state==='signedout')return `${steps(1)}<span class="logo" aria-hidden="true">R</span>
    <h2 id="onbH">${esc(s.invite?(from?(to?tr('{a} invited you, {b}',{a:from,b:to}):tr('{a} invited you',{a:from})):tr('Your partner invited you')):tr('Welcome to Receipt splitter'))}</h2>
    <p>${esc(s.invite?(from?tr('Join {a}\'s shared list of expenses: you\'ll both see the same list, updated live, and it keeps working without internet.',{a:from}):tr('Join your shared list of expenses: you\'ll both see the same list, updated live, and it keeps working without internet.')):tr('Split receipts item by item and keep one list of shared expenses with your partner. Sign in so you both see the same list, updated live. Without internet everything keeps working and syncs later.'))}</p>${err}${note}
    <div class="row"><button type="button" class="btn acc gbtn" data-act="google">${GLOGO}${tr('Continue with Google')}</button></div>
    <details><summary>${tr('Use email and password instead')}</summary>
      <div class="row"><input data-k="em" type="email" autocomplete="username" placeholder="${tr('Email')}" aria-label="${tr('Email')}"></div>
      <div class="row"><input data-k="pw" type="password" autocomplete="current-password" placeholder="${tr('Password, 6+ characters')}" aria-label="${tr('Password')}"></div>
      <div class="row"><button type="button" class="ghost" data-act="in">${tr('Sign in')}</button><button type="button" class="ghost" data-act="up">${tr('Create account')}</button></div>
      <button type="button" class="link" data-act="reset">${tr('Forgot password?')}</button></details>
    ${later(s.invite?'Not now':'Continue without signing in')}`;
  if(s.state==='loading'||s.state==='off')return `${steps(1)}<h2 id="onbH">${tr('Connecting…')}</h2><p>${tr('One moment.')}</p>${later('Close')}`;
  if(s.state==='needonline')return `${steps(1)}<h2 id="onbH">${tr('Almost there')}</h2><p>${tr('Connect to the internet once to finish setting up. Everything keeps working on this device meanwhile.')}</p>${later('Close')}`;
  if(s.state==='nohousehold'){const dn=S.names.a==='Me'&&S.names.b==='Partner';
    return `${steps(2)}<h2 id="onbH">${tr('Your shared list')}</h2><p>${tr('Signed in as <b>{a}</b>.',{a:esc(s.who)})}</p>${err}
    <p>${tr('<b>Starting it?</b> Enter both names, yours first.')}</p>
    <div class="row"><input data-k="na" maxlength="20" placeholder="${tr('Your name')}" aria-label="${tr('Your name')}" value="${dn?'':esc(S.names.a)}"><input data-k="nb" maxlength="20" placeholder="${tr('Partner\'s name')}" aria-label="${tr('Partner\'s name')}" value="${dn?'':esc(S.names.b)}"></div>
    <div class="row"><button type="button" class="btn acc" data-act="create">${tr('Start a shared list')}</button></div>
    <div class="or">${tr('or')}</div>
    <p>${tr('<b>Your partner already started one?</b> Paste the invite link or code they sent you.')}</p>
    <div class="row"><input data-k="code" placeholder="${tr('Invite link or code')}" aria-label="${tr('Invite link or code')}" autocomplete="off"><button type="button" class="ghost" data-act="join">${tr('Join')}</button></div>
    ${later('Later')}`}
  if(s.members<2)return `${steps(3)}<h2 id="onbH">${esc(tr('Invite {a}',{a:partner()}))}</h2>
    <p>${tr('Send this link. Opening it and signing in joins your list; after that, nobody else can.')}</p>${err}
    <div class="row"><span class="code">${esc(RSSync.inviteLink())}</span></div>
    <div class="row"><button type="button" class="btn acc" data-act="share">${tr('Share invite link')}</button></div>${later('Done')}`;
  const B=balText(),n=live().length;
  return `${steps(3)}<span class="logo" aria-hidden="true">✓</span><h2 id="onbH">${tr('You\'re all set')}</h2><p>${esc(tr('You and {a} share one list now. Changes show up on both phones, and anything done offline syncs when you\'re back online.',{a:partner()}))}</p>
    ${n?`<div class="onbal"><span>${B.settled?tr('Right now'):esc(B.line)}</span><b class="${B.cred||''}">${B.settled?tr('All settled up'):esc(efmt(B.abs))}</b><small>${esc(tr.n(n,'{n} entry in the list','{n} entries in the list'))}</small></div>`:''}
    <div class="row"><button type="button" class="btn acc" data-act="later">${tr('Start using it')}</button></div>`;
}
function renderOnb(){
  const box=$('#onbB'),key=JSON.stringify([SYNC.state,SYNC.members,SYNC.error,SYNC.note,SYNC.who,SYNC.invite,live().length,balance(live())]);
  if(key===onbKey)return;onbKey=key;
  const keep={};for(const i of box.querySelectorAll('input[data-k]'))keep[i.dataset.k]=i.value;const open=!!box.querySelector('details[open]');
  box.innerHTML=onbHTML();
  for(const i of box.querySelectorAll('input[data-k]'))if(keep[i.dataset.k])i.value=keep[i.dataset.k];
  const dd=box.querySelector('details');if(dd&&(open||keep.em))dd.open=true;
}
// every account button (welcome window, menu, reminders) goes through here
async function act(e){const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='onb'){if(menuDlg.open)menuDlg.close();openOnb();return}
  if(a==='later'){onbDlg.close();return}
  if(!window.RSSync)return;
  const box=$('#onbB'),val=k=>{const i=box.querySelector(`[data-k=${k}]`);return i?i.value.trim():''},fail=m=>window.RSApp.sync({...SYNC,error:m,note:''});
  if(a==='google')RSSync.google();
  else if(a==='in'||a==='up'||a==='reset'){const em=val('em'),pw=box.querySelector('[data-k=pw]').value;
    if(!em)return fail(tr('Enter your email.'));if(a==='reset')return RSSync.reset(em);if(!pw)return fail(tr('Enter a password.'));
    a==='in'?RSSync.emailIn(em,pw):RSSync.emailUp(em,pw)}
  else if(a==='join'){if(!val('code'))return fail(tr('Paste the invite link or code.'));RSSync.join(val('code'))}
  else if(a==='create'){const A=val('na'),B=val('nb');
    if(!A||!B)return fail(tr('Enter both names first.'));if(A.toLowerCase()===B.toLowerCase())return fail(tr('Use two different names.'));
    window.RSApp.setNames({a:A,b:B});RSSync.create({a:A.slice(0,20),b:B.slice(0,20)})}
  else if(a==='share'){const url=RSSync.inviteLink(),text=tr('Join our shared expenses in Receipt splitter: {url}',{url});
    try{if(matchMedia('(pointer:coarse)').matches&&navigator.share){await navigator.share({title:tr('Receipt splitter'),text,url});return}}catch(err){if(err&&err.name==='AbortError')return}
    try{await navigator.clipboard.writeText(url);toast(tr('Invite link copied'),false)}catch(err){toast(tr('Copy the link shown above'),false)}}
}
for(const id of ['#onb','#menu','#hBan','#lBan'])$(id).addEventListener('click',act);
for(const d of [onbDlg,menuDlg])d.addEventListener('click',e=>{if(e.target===d)d.close()});
$('#me').onclick=()=>{renderAccount();menuDlg.showModal()};
// menu items for windows that load when first opened
const fromMenu=(load,fn)=>()=>{menuDlg.close();later[load]().then(m=>m[fn]())};
$('#swB').onclick=fromMenu('splitwise','swOpen');
$('#themeBtn').onclick=fromMenu('theme','openTheme');
$('#tourBtn').onclick=fromMenu('welcome','openTour');
$('#expB').onclick=()=>later.backup().then(m=>m.exportBackup());
$('#csvB').onclick=()=>later.backup().then(m=>m.exportCsv());
$('#impB').onclick=()=>$('#impF').click();
$('#impF').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)later.backup().then(m=>m.importBackup(f))};
$('#langSeg').onclick=e=>{const b=e.target.closest('[data-l]');if(b&&b.dataset.l!==LANG)setLang(b.dataset.l)};
$('#menuC').onclick=()=>menuDlg.close();
$('#mOut').onclick=async()=>{
  if(SYNC.pending&&!confirm(tr('Some changes haven\'t reached the shared list yet, because there\'s no internet. If you sign out now they\'ll be lost. Sign out anyway?')))return;
  menuDlg.close();await RSSync.signOut();
  // the shared list stays online; this device's copy of it goes
  clearLedger();lsave();clearNotes();renderNotes();clearHub();renderHub();renderLedger();renderTotals();toast(tr('Signed out. The shared list is still there when you sign in again.'),false)};
window.RSApp={
  sync(s){const prev=SYNC.state;for(const k of Object.keys(SYNC))delete SYNC[k];Object.assign(SYNC,s);renderAccount();renderLedger();if(s.state!==prev)maybeOnb();if(s.state==='on'&&!s.fromCache)runRepeats();
    if(s.state==='on'&&prev!=='on')setTimeout(tidyPics,4000)},     // pictures waiting to go up, and tidying
  toast:m=>toast(m,false),
  // sync.js shows its messages in the app's language too
  tr:(s,v)=>tr(s,v),
  names:()=>({...S.names}),
  // opened from an invite link: greet by name, and take the list's names unless this phone already has expenses
  invited(n){try{localStorage.setItem('receipt-splitter-invite-names',JSON.stringify(n))}catch(e){}
    if(!live().length)this.setNames({a:n.a,b:n.b});
    renderAccount();if(onbDlg.open){onbKey='';renderOnb()}},
  setNames(n){if(!n||typeof n.a!=='string'||typeof n.b!=='string'||!n.a.trim()||!n.b.trim())return;
    const a=n.a.trim().slice(0,20),b=n.b.trim().slice(0,20);if(a===S.names.a&&b===S.names.b)return;
    S.names={a,b};save();$('#na').value=nm('a');$('#nb').value=nm('b');renderAll();renderLedger();renderAccount()},
  // the list on this device belongs to one shared list; a different one replaces it rather than mixing
  attach(h){if(LG.hid&&LG.hid!==h){clearLedger();clearNotes();renderNotes();clearHub();renderHub()}LG.hid=h;lsave()},
  entries:()=>LG.entries,
  // shared notes (js/ui/notes.js)
  applyNotes,notesBlocked,
  // the home hub (js/ui/hub.js)
  applyHub,hubBlocked,
  // A partner joining with expenses already on their phone: there "a" is themselves (the first name),
  // but in the shared list they are "b". Swap unless their names are already in the list's order.
  joining(names){
    const same=names&&String(names.a).toLowerCase()===S.names.a.toLowerCase()&&String(names.b).toLowerCase()===S.names.b.toLowerCase();
    const n=live().length;
    if(!same){const sw=w=>w==='a'?'b':w==='b'?'a':w;
      for(const e of LG.entries){if(e.type==='payment')e.from=sw(e.from);else{e.paidBy=sw(e.paidBy);e.owe={a:e.owe.b,b:e.owe.a};
        if(e.val)e.val={a:e.val.b,b:e.val.a,pa:e.val.pa!=null?r2(100-e.val.pa):50,sa:e.val.sb,sb:e.val.sa};
        if(e.itemsOwe)e.itemsOwe={a:e.itemsOwe.b,b:e.itemsOwe.a};if(e.items)for(const i of e.items)i.who=sw(i.who);if(e.rc)for(const i of e.rc.items)i.who=sw(i.who);if(e.pct!=null)e.pct=r2(100-e.pct)}if(e.by)e.by=sw(e.by);e.updated=Date.now()}
      S.paidBy=sw(S.paidBy);for(const i of S.receipt.items||[])i.who=sw(i.who);
      if(S.draft){S.draft.set.paidBy=sw(S.draft.set.paidBy);for(const i of S.draft.R.items)i.who=sw(i.who)}save()}
    lsave();if(names)this.setNames(names);
    if(n)toast(tr.n(n,'Added the {n} entry from this phone to the shared list','Added the {n} entries from this phone to the shared list'),false)},
  applyRemote(list){
    if(mergeEntries(LG.entries,list).changed.length){lsave();renderLedger();renderTotals();if(onbDlg.open)renderOnb();runRepeats()}}
};

// Offer to sign in once each time the app is opened (and always for an invite link), but never on
// top of something else (the tour, a form), and not offline, when signing in can't work anyway.
export function maybeOnb(){const s=SYNC;if(document.querySelector('dialog[open]'))return;
  const once=k=>{try{if(sessionStorage.getItem(k))return false;sessionStorage.setItem(k,'1')}catch(e){}return true};
  if(s.state==='signedout'&&navigator.onLine&&(s.invite||once('rs-onb')))openOnb();
  else if(s.state==='nohousehold'&&once('rs-onb2'))openOnb()}
