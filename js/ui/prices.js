// The Prices page (under More): everything bought on a saved receipt, with what it cost last, how that
// moved since the time before, and which shop had it cheapest. Each opens to show its history.
import {priceHistory, priceList} from '../engines/prices.js';
import {LOC, tr} from '../lang.js';
import {efmt, live} from '../state.js';
import {$, esc} from '../util.js';

let Q='';
const day=d=>d?new Date(d+'T12:00').toLocaleDateString(LOC,{day:'numeric',month:'short',year:'numeric'}):'';
const move=c=>c?`<span class="pmv ${c.diff>0?'up':'down'}"><span aria-hidden="true">${c.diff>0?'▲':'▼'}</span> ${esc(c.diff>0?tr('{n}% up',{n:Math.abs(c.pct)}):tr('{n}% down',{n:Math.abs(c.pct)}))}</span>`:'';
export function renderPrices(){
  const H=priceHistory(live()),L=priceList(H,Q),all=Q?priceList(H):L;
  const ups=all.filter(x=>x.change&&x.change.diff>0).length;
  $('#tPr').textContent=!all.length?tr('What things cost, from your receipts'):ups?tr.n(ups,'{n} thing costs more than last time','{n} things cost more than last time'):tr.n(all.length,'{n} thing followed','{n} things followed');
  $('#prEmpty').hidden=!!all.length;$('#prFind').hidden=!all.length;
  $('#prL').innerHTML=L.slice(0,200).map(x=>{const shops=x.shops;
    return `<li><details class="prr"><summary><span class="prn"><b>${esc(x.name)}</b><small>${esc(tr('{p} at {s}, {d}',{p:efmt(x.last.unit),s:x.last.store||tr('a shop'),d:day(x.last.date)}))}</small></span>${move(x.change)}</summary>
      <div class="prd">${x.change?`<p>${esc(tr('Before: {p} on {d}',{p:efmt(x.change.prev),d:day(x.change.date)}))}</p>`:''}${x.cheapest&&x.cheapest.unit<x.last.unit?`<p class="pch down">${esc(tr('Cheapest at {s}: {p} ({d})',{s:x.cheapest.store,p:efmt(x.cheapest.unit),d:day(x.cheapest.date)}))}</p>`:''}
      ${shops.length>1?`<p>${esc(shops.map(s=>`${s.store} ${efmt(s.unit)}`).join(' · '))}</p>`:''}
      <ol class="prh">${H.get(x.key).buys.slice(-8).reverse().map(b=>`<li><span>${esc(day(b.date))}</span><span>${esc(b.store)}</span><b>${esc(efmt(b.unit))}</b></li>`).join('')}</ol></div></details></li>`}).join('')
    ||(all.length?`<li class="empty">${tr('Nothing bought matches.')}</li>`:'');
}
// the page with a search already made (from Search everything)
export function showPrices(q){Q=q||'';$('#pq').value=Q;location.hash='#prices';renderPrices()}
$('#pq').addEventListener('input',e=>{Q=e.target.value;renderPrices()});
