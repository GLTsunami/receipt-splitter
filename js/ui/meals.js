// The Meals page: a week of lunches and dinners, each with its ingredients, which go to the shopping list.
import {addDays, monday} from '../engines/calendar.js';
import {liveOf} from '../engines/hub.js';
import {daysIngredients, ingredientsOf, mealId, pastMeals, weekOf} from '../engines/shopping.js';
import {tr} from '../lang.js';
import {HUB} from '../state.js';
import {addRecord, backdropCloses, editRecord, fmtDay, hubById, onHub} from './hub.js';
import {addToShopping} from './shopping.js';
import {$, esc, today} from '../util.js';

let week=monday(today());
const slotName=s=>s==='lunch'?tr('Lunch'):tr('Dinner');
const mealOf=(d,s)=>{const m=hubById(mealId(d,s));return m&&!m.deleted?m:null};
// today's dinner, for the More page
export const tonight=()=>{const m=mealOf(today(),'dinner');return m&&m.title};

export function renderMeals(){
  const days=weekOf(week),t=today();
  $('#mlW').textContent=tr('Week of {d}',{d:fmtDay(days[0],{day:'numeric',month:'long'})});
  $('#mlNow').hidden=days.includes(t);
  $('#mlL').innerHTML=days.map(d=>`<li class="mlday${d===t?' now':''}"><h3>${esc(fmtDay(d,{weekday:'long',day:'numeric'}))}${d===t?` <small>${tr('Today')}</small>`:''}</h3><div class="mlslots">${['lunch','dinner'].map(s=>{const m=mealOf(d,s);
    return `<button type="button" class="mlslot${m?' has':''}" data-d="${d}" data-s="${s}"><small>${slotName(s)}</small><b>${m?esc(m.title):`<span aria-hidden="true">+ </span>${tr('Add')}`}</b>${m&&m.ingredients.trim()?`<small>${esc(tr.n(ingredientsOf(m.ingredients).length,'{n} ingredient','{n} ingredients'))}</small>`:''}</button>`}).join('')}</div></li>`).join('');
  $('#mlShop').disabled=!liveOf(HUB.list,'meal').some(m=>days.includes(m.date)&&m.ingredients.trim());
}
onHub(renderMeals);
$('#mlPrev').onclick=()=>{week=addDays(week,-7);$('#mlMsg').textContent='';renderMeals()};
$('#mlNext').onclick=()=>{week=addDays(week,7);$('#mlMsg').textContent='';renderMeals()};
$('#mlNow').onclick=()=>{week=monday(today());$('#mlMsg').textContent='';renderMeals();$('#mlPrev').focus()};
$('#mlL').onclick=e=>{const b=e.target.closest('[data-d]');if(b)openMeal(b.dataset.d,b.dataset.s)};
$('#mlShop').onclick=()=>{$('#mlMsg').textContent=addToShopping(daysIngredients(HUB.list,weekOf(week)))};

// ----- a meal's window -----
const dlg=$('#ml');let at=null;
// a meal found elsewhere (Search everything): its week shown, and its window open
export function showMeal(id){const m=hubById(id);if(!m)return;week=monday(m.date);location.hash='#meals';renderMeals();openMeal(m.date,m.slot)}
function openMeal(d,s){
  at={d,s};const m=mealOf(d,s);
  $('#mlH').textContent=tr('{s}, {d}',{s:slotName(s),d:fmtDay(d)});
  $('#mlT').value=m?m.title:'';$('#mlI').value=m?m.ingredients:'';$('#mlM').textContent='';$('#mlDel').hidden=!m;
  $('#mlPast').innerHTML=pastMeals(HUB.list).map(p=>`<option value="${esc(p.title)}"></option>`).join('');
  dlg.showModal();if(!m)$('#mlT').focus();
}
// a meal made before: its ingredients come with it
$('#mlT').addEventListener('change',()=>{if($('#mlI').value.trim())return;const v=$('#mlT').value.trim().toLowerCase(),p=pastMeals(HUB.list).find(x=>x.title.toLowerCase()===v);
  if(p&&p.ingredients){$('#mlI').value=p.ingredients;$('#mlM').textContent=tr('Ingredients from last time added.')}});
function saveMeal(){
  const f={title:$('#mlT').value.trim(),ingredients:$('#mlI').value.trim()},id=mealId(at.d,at.s),m=hubById(id);
  if(!f.title&&!f.ingredients){if(m&&!m.deleted)editRecord(m,{deleted:true});return}
  if(m)editRecord(m,{...f,date:at.d,slot:at.s,deleted:false});else addRecord('meal',{...f,date:at.d,slot:at.s},id);
}
$('#mlS').onclick=()=>{saveMeal();dlg.close()};
$('#mlDel').onclick=()=>{const m=hubById(mealId(at.d,at.s));if(m)editRecord(m,{deleted:true});dlg.close()};
$('#mlAdd').onclick=()=>{saveMeal();$('#mlM').textContent=addToShopping(ingredientsOf($('#mlI').value))};
$('#mlC').onclick=()=>dlg.close();
backdropCloses(dlg);
