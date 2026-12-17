// The app's saved state: the open receipt and settings (S), the expense list (LG) and the sync
// status (SYNC). Each is one object for the whole app, changed in place, never replaced.
import {unseen} from './engines/ledger.js';
import {sample} from './engines/receipt.js';
import {LOC, tr} from './lang.js';
import {toast} from './ui/feedback.js';

const KEY='receipt-splitter-v1';
// set once the first-run tour has been seen (or skipped)
export const TOUR='receipt-splitter-tour';

// ---------- state ----------
function blank(){return {names:{a:'Me',b:'Partner'},paidBy:'a',pct:50,savings:true,basis:'paid',receipt:sample()}}
export const S=blank();try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
export const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};

const dec=(1.5).toLocaleString(LOC).charAt(1);
export const fmt=n=>{try{return new Intl.NumberFormat(LOC,{style:'currency',currency:S.receipt.currency||'EUR'}).format(n)}catch(e){return (+n).toFixed(2)}};
export const fnum=n=>(+n).toFixed(2).replace('.',dec);
// a person's name; the two stand-ins (Me, Partner) are shown in the app's language
export const nm=w=>{const d=w==='a'?'Me':'Partner',n=S.names[w];return !n||n===d?tr(d):n};

// ---------- expenses: the built-in Splitwise ----------
// An entry is an expense {paidBy, amount, owe:{a,b}} or a payment {from, amount}. Deleting keeps a
// tombstone (deleted:true) so that merging backups between phones also passes on deletions.
const LKEY='receipt-splitter-ledger';
export const LG={v:1,entries:[]};try{const g=JSON.parse(localStorage.getItem(LKEY)||'null');if(g&&Array.isArray(g.entries))Object.assign(LG,g)}catch(e){}
// empty the list on this device (signing out, or another shared list)
export const clearLedger=()=>{LG.entries=[];delete LG.hid};
export const lsave=()=>{try{localStorage.setItem(LKEY,JSON.stringify(LG))}catch(e){toast(tr('Couldn\'t save on this device: storage is full or blocked'),false)}};
let persistAsked=false;
export const persistOnce=()=>{if(!persistAsked&&navigator.storage&&navigator.storage.persist){persistAsked=true;navigator.storage.persist().catch(()=>{})}};
export const live=()=>LG.entries.filter(e=>!e.deleted);
export const efmt=n=>{try{return new Intl.NumberFormat(LOC,{style:'currency',currency:'EUR'}).format(n)}catch(e){return (+n).toFixed(2)}};
// when signed in to a shared list, each change remembers which of the two made it (shown in the activity list)
export function stamp(e){if(synced()&&SYNC.me)e.by=SYNC.me}

// ----- online sync (sync.js talks to Firebase; this is the app's side) -----
// The list on this device is always the one shown, so the app works the same offline. When signed in,
// each change is also sent to the shared list, and changes from the other phone are merged in.
export const SYNC={state:'off'};
export const synced=()=>SYNC.state==='on'&&!!window.RSSync;
export const push=e=>{if(synced())RSSync.put(e)};

// ----- "new since you last looked" -----
// When this phone last saw the expenses list. The first time, now: what came before isn't news.
const SEENK='receipt-splitter-seen';
const seen={at:0};
try{seen.at=+localStorage.getItem(SEENK)||0}catch(e){}
if(!seen.at)markSeen();
export function markSeen(){seen.at=Date.now();try{localStorage.setItem(SEENK,String(seen.at))}catch(e){}}
// the other person's news on this phone (none until signed in to a shared list)
export const news=()=>unseen(LG.entries,synced()&&SYNC.me||'',seen.at);
