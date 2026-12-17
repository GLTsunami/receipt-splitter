// The shopping list, joined to the other tools: what a receipt just bought that is still on a list
// (to tick it off), and a meal plan's ingredients added to the list. Also the meal plan's own sums.
// Plain functions; the lists are notes (js/engines/notes.js).
import {addDays, monday} from './calendar.js';
import {liveOf} from './hub.js';
import {addItem, setItem, visibleItems} from './notes.js';

// words that say nothing about what a thing is (sizes, units, joining words, in both languages)
const STOP=new Set('de da do das dos e com sem o a os as em para kg gr g l lt ml cl un und uni x of the and with for pack emb'.split(' '));
const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const words=s=>fold(s).split(/[^a-z0-9]+/).filter(w=>w&&!STOP.has(w)&&!/^\d/.test(w));
const stem=w=>w.length>4&&w.endsWith('es')?w.slice(0,-2):w.length>3&&w.endsWith('s')?w.slice(0,-1):w;
// one word on the list and one on the receipt: the same, or the receipt's cut short ("IOG" for iogurte)
const wordFits=(l,r)=>{l=stem(l);r=stem(r);return l===r||(r.length>=3&&l.startsWith(r))||(l.length>=4&&r.startsWith(l))};
// whether a list item is something on the receipt: each of its words found in one receipt line
export const bought=(text,names)=>{const lw=words(text);return !!lw.length&&names.some(n=>{const rw=words(n);return lw.every(l=>rw.some(r=>wordFits(l,r)))})};

// The items still to buy, on any list, that the receipt's lines (their names) seem to have bought:
// [{note, item, text, list}] (list: the list's title).
export function matchShopping(names,notes){
  const out=[];
  for(const n of notes)if(n.list&&!n.deleted)for(const i of visibleItems(n).todo)if(bought(i.text,names))out.push({note:n.id,item:i.id,text:i.text,list:n.title});
  return out;
}
// ticked off, list by list: the notes changed
export function tickOff(notes,picks,now,by){
  const out=new Map();
  for(const p of picks){const n=out.get(p.note)||notes.find(x=>x.id===p.note);if(n)out.set(p.note,setItem(n,p.item,{done:true},now,by))}
  return [...out.values()];
}

// The list things to buy are added to: one called Shopping list (or Compras, Lista de compras...),
// pinned ones first; else the first pinned list; else none (a new one is made).
export function shoppingList(notes){
  const L=notes.filter(n=>n.list&&!n.deleted).sort((a,b)=>(b.pinned-a.pinned)||((b.rank??b.updated)-(a.rank??a.updated)));
  return L.find(n=>/shopping|compras|supermercado|groceries/.test(fold(n.title)))||L.find(n=>n.pinned)||null;
}
// things added to a list, leaving out those already on it to buy; {note, added}
export function addMissing(n,texts,now,by){
  const have=new Set(visibleItems(n).todo.map(i=>fold(i.text).trim())),seen=new Set(),add=[];
  for(const t of texts){const k=fold(t).trim();if(!k||have.has(k)||seen.has(k))continue;seen.add(k);add.push(t.trim())}
  return {note:add.length?addItem(n,add.join('\n'),now,by):n,added:add.length};
}

// ----- the meal plan -----
// one meal a day and slot, with the same id on both phones, so they fill the same one
export const mealId=(day,slot)=>'m'+day.replace(/-/g,'')+(slot==='lunch'?'l':'d');
export const weekOf=day=>{const m=monday(day);return Array.from({length:7},(_,i)=>addDays(m,i))};
// a meal's ingredients, one a line (with or without bullets)
export const ingredientsOf=text=>String(text||'').split(/\r?\n|;/).map(s=>s.replace(/^\s*[-*•]\s*/,'').trim()).filter(Boolean);
// the ingredients of every meal on some days
export const daysIngredients=(list,days)=>liveOf(list,'meal').filter(m=>days.includes(m.date)).sort((a,b)=>a.date<b.date?-1:1).flatMap(m=>ingredientsOf(m.ingredients));
// meals made before, the latest of each name: to pick again with their ingredients
export function pastMeals(list){
  const by=new Map();
  for(const m of liveOf(list,'meal').filter(m=>m.title.trim()).sort((a,b)=>a.updated-b.updated))by.set(fold(m.title).trim(),{title:m.title.trim(),ingredients:m.ingredients});
  return [...by.values()].sort((a,b)=>a.title.localeCompare(b.title));
}
