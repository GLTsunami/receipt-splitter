// The shopping list, joined to the other tools: after a receipt is added to the expenses, what it bought
// that is still on a list can be ticked off; and things to buy (a meal's ingredients) are added to it.
import {newNote} from '../engines/notes.js';
import {addMissing, matchShopping, shoppingList, tickOff} from '../engines/shopping.js';
import {tr} from '../lang.js';
import {NOTES} from '../state.js';
import {toast} from './feedback.js';
import {backdropCloses} from './hub.js';
import {commitNote, me} from './notes.js';
import {$, esc, uid} from '../util.js';

// things added to the shopping list (made, and pinned, if there is none); says what happened
export function addToShopping(texts){
  let n=shoppingList(NOTES.list);
  if(!texts.length)return tr('There are no ingredients to add.');
  if(!n)n=newNote(uid()+uid(),Date.now(),me(),{list:true,title:tr('Shopping list'),pinned:true});
  const r=addMissing(n,texts,Date.now(),me());
  if(r.added)commitNote(r.note);
  const l=r.note.title||tr('Untitled list');
  return r.added?tr.n(r.added,'Added {n} thing to {l}.','Added {n} things to {l}.',{l}):tr('Everything is already on {l}.',{l});
}

// ----- after a receipt: tick off what it bought -----
const dlg=$('#shop');let picks=[];
export function offerShopping(names){
  picks=matchShopping(names,NOTES.list);if(!picks.length)return;
  $('#shopL').innerHTML=picks.map((p,k)=>`<label class="opt"><input type="checkbox" checked data-k="${k}"><span>${esc(p.text)}<small>${esc(p.list||tr('Untitled list'))}</small></span></label>`).join('');
  dlg.showModal();
}
$('#shopY').onclick=()=>{
  const on=[...$('#shopL').querySelectorAll('input:checked')].map(i=>picks[+i.dataset.k]);
  for(const n of tickOff(NOTES.list,on,Date.now(),me()))commitNote(n);
  dlg.close();if(on.length)toast(tr.n(on.length,'Ticked off {n} thing','Ticked off {n} things'),false);
};
$('#shopN').onclick=$('#shopC').onclick=()=>dlg.close();
backdropCloses(dlg);
