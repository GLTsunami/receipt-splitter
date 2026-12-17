// Shopping lists by aisle: the aisles' names, and the small window that moves a thing to another aisle
// (the list remembers it: js/engines/aisles.js and setAisle in js/engines/notes.js).
import {AISLES} from '../engines/aisles.js';
import {tr} from '../lang.js';
import {$, esc} from '../util.js';

const NAMES=()=>({produce:tr('Fruit and veg'),bakery:tr('Bakery'),meat:tr('Meat and fish'),dairy:tr('Dairy and eggs'),pantry:tr('Cupboard'),snacks:tr('Snacks and sweets'),
  drinks:tr('Drinks'),frozen:tr('Frozen'),household:tr('Cleaning and home'),care:tr('Personal care'),baby:tr('Baby'),pets:tr('Pets'),other:tr('Other')});
export const aisleName=a=>NAMES()[a]||NAMES().other;

const dlg=$('#aisle');let done=null;
// which aisle a thing goes in: done(aisle) when one is chosen
export function openAisle(text,now,cb){
  done=cb;$('#aisleT').textContent=text;
  $('#aisleL').innerHTML=AISLES.map(a=>`<button type="button" class="aisleb" data-a="${a}" aria-pressed="${a===now}">${esc(aisleName(a))}</button>`).join('');
  dlg.showModal();const b=$(`#aisleL [data-a="${now}"]`);if(b)b.focus();
}
$('#aisleL').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;const f=done;dlg.close();if(f)f(b.dataset.a)};
$('#aisleC').onclick=()=>dlg.close();
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
