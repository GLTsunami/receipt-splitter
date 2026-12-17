// The theme window (the theme itself is applied by theme.js).
import {tr} from '../lang.js';
import {nm} from '../state.js';
import {renderAccount} from './account.js';
import {$, esc} from '../util.js';

// ---------- theme picker ----------
const TH=window.RSTheme;
function preview(p){
  const L=p.light||p.dark,D=p.dark||p.light;
  return `<span class="pv" style="background:linear-gradient(135deg,${L.bg} 50%,${D.bg} 50%)">
  <i style="background:${L.ink};left:10px;top:12px;width:42%"></i><i style="background:${L.ink};left:10px;top:23px;width:26%;opacity:.5"></i>
  <i style="background:${D.ink};right:10px;top:12px;width:22%"></i>
  <i class="d" style="background:${L.a};left:10px"></i><i class="d" style="background:${L.b};left:28px"></i>
  <i class="d" style="background:${D.a};right:28px"></i><i class="d" style="background:${D.b};right:10px"></i></span>`;
}
function themeUI(){
  const s=TH.state,t=TH.theme(s),P=TH.palette(s);
  const own={id:'custom',name:'Your own',light:s.custom||P};     // names are translated where shown
  $('#swatches').innerHTML=[...TH.presets,own].map(p=>`<button type="button" role="radio" aria-checked="${(s.id==='custom'?'custom':t.id)===p.id}" data-t="${p.id}">${preview(p)}<b>${esc(tr(p.name))}</b></button>`).join('');
  const dual=TH.dual(s);
  for(const b of document.querySelectorAll('#tmode button')){b.disabled=!dual;b.setAttribute('aria-pressed',dual?s.mode===b.dataset.m:TH.scheme(s)===b.dataset.m)}
  $('#tmodeN').textContent=dual?(s.mode==='auto'?tr('Follows your device setting.'):''):tr('This theme has one look.');
  const f=TH.fonts[s.font]?s.font:t.font,r=TH.radii[s.radius]?s.radius:t.radius;
  $('#tfont').innerHTML=Object.entries(TH.fonts).map(([k,[n,ff]])=>`<button type="button" data-f="${k}" aria-pressed="${f===k}" style="font-family:${esc(ff)}">${esc(tr(n))}</button>`).join('');
  $('#trad').innerHTML=Object.entries(TH.radii).map(([k,[n,px]])=>`<button type="button" data-r="${k}" aria-pressed="${r===k}">${esc(tr(n))}</button>`).join('');
  for(const i of document.querySelectorAll('#tcols input'))if(i.value!==P[i.dataset.c]&&document.activeElement!==i)i.value=P[i.dataset.c];
  $('#tcA').textContent=nm('a');$('#tcB').textContent=nm('b');
  const warn=[];
  if(TH.contrast(P.ink,P.bg)<4.5)warn.push(tr('Text and background are too close: words may be hard to read.'));
  if(Math.min(TH.contrast(P.a,P.bg),TH.contrast(P.b,P.bg))<3)warn.push(tr('A name colour is hard to see on this background.'));
  if(TH.contrast(P.a,P.b)<1.4)warn.push(tr('The two people\'s colours look alike.'));
  $('#tcon').textContent=warn.join(' ')||tr('Pick any colour above to start your own theme from this one.');
  $('#tcon').className=warn.length?'note w':'note';
}
// moving from a built-in theme to your own keeps the font and corners you were looking at
const keepLook=()=>{const s=TH.state,t=TH.theme(s);return s.id==='custom'?{}:{font:TH.fonts[s.font]?s.font:t.font,radius:TH.radii[s.radius]?s.radius:t.radius}};
function setTheme(ch){Object.assign(TH.state,ch);TH.save(TH.state);TH.apply(TH.state);themeUI()}
const dlg=$('#theme');
export function openTheme(){themeUI();dlg.showModal()}
dlg.addEventListener('close',renderAccount);
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
$('#swatches').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;const id=b.dataset.t;
  if(id==='custom')setTheme({...keepLook(),id,custom:TH.state.custom||{...TH.palette(TH.state)}});else setTheme({id,font:'',radius:''})};
$('#tmode').onclick=e=>{const b=e.target.closest('[data-m]');if(b&&!b.disabled)setTheme({mode:b.dataset.m})};
$('#tfont').onclick=e=>{const b=e.target.closest('[data-f]');if(b)setTheme({font:b.dataset.f})};
$('#trad').onclick=e=>{const b=e.target.closest('[data-r]');if(b)setTheme({radius:b.dataset.r})};
$('#tcols').oninput=e=>{const k=e.target.dataset.c;if(!k||!TH.ok(e.target.value))return;const base=TH.palette(TH.state);
  setTheme({...keepLook(),id:'custom',custom:{bg:base.bg,ink:base.ink,a:base.a,b:base.b,[k]:e.target.value}})};
$('#treset').onclick=()=>setTheme({...TH.def});
