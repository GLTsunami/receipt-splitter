// First run: the tour and the names window.
import {LANG, setLang, tr} from '../lang.js';
import {efmt, fnum, nm, S, synced, TOUR} from '../state.js';
import {maybeOnb} from './account.js';
import {$, calm} from '../util.js';

// ----- first-time tour -----
const tourDlg=$('#tour'),slides=$('#slides');
const tourN=()=>slides.children.length,tourAt=()=>Math.round(slides.scrollLeft/(slides.clientWidth||1));
export function openTour(){
  for(const el of tourDlg.querySelectorAll('[data-n]'))el.textContent=nm(el.dataset.n);
  for(const el of tourDlg.querySelectorAll('[data-i]'))el.textContent=(nm(el.dataset.i)[0]||'?').toUpperCase();
  // the example amounts, written the way this language writes money
  for(const el of tourDlg.querySelectorAll('[data-eur]'))el.textContent=efmt(+el.dataset.eur);
  for(const el of tourDlg.querySelectorAll('[data-num]'))el.textContent=fnum(+el.dataset.num);
  tourDlg.querySelector('[data-owes]').textContent=tr('{a} owes {b}',{a:nm('b'),b:nm('a')});
  $('#tDots').innerHTML=[...slides.children].map((_,i)=>`<button type="button" data-k="${i}" aria-label="${tr('Page {n}',{n:i+1})}"></button>`).join('');
  if(!tourDlg.open)tourDlg.showModal();
  slides.scrollLeft=0;tourI=0;tourUI();tourPaint();slides.focus({preventScroll:true});
}
// tourI is the page being shown or headed to, so quick taps on Next keep moving forward mid-slide
let tourI=0;
function tourGo(i){tourI=Math.max(0,Math.min(tourN()-1,i));tourUI();slides.scrollTo({left:tourI*slides.clientWidth,behavior:calm()?'auto':'smooth'})}
function tourUI(){const last=tourI===tourN()-1;
  for(const d of $('#tDots').children)if(+d.dataset.k===tourI)d.setAttribute('aria-current','step');else d.removeAttribute('aria-current');
  $('#tNext').textContent=last?tr('Get started'):tr('Next');$('#tSkip').style.visibility=last?'hidden':''}
function tourEnd(){try{localStorage.setItem(TOUR,'1')}catch(e){}tourDlg.close()}
// as a slide moves away its picture drifts a little further than its text and fades: a sense of depth
let tourRaf=0;
function tourPaint(){tourRaf=0;const w=slides.clientWidth||1,x=slides.scrollLeft,still=calm();
  [...slides.children].forEach((s,i)=>{const o=Math.max(-1,Math.min(1,(i*w-x)/w)),art=s.querySelector('.art'),txt=s.querySelector('.txt');
    art.style.transform=still?'':`translateX(${o*38}%) scale(${1-Math.abs(o)*.1})`;art.style.opacity=still?'':1-Math.abs(o)*.7;
    txt.style.transform=still?'':`translateX(${o*14}%)`;txt.style.opacity=still?'':1-Math.abs(o)*.9});
}
// a swipe settles on a page: that page becomes the current one
let tourSettle=0;
slides.addEventListener('scroll',()=>{if(!tourRaf)tourRaf=requestAnimationFrame(tourPaint);
  clearTimeout(tourSettle);tourSettle=setTimeout(()=>{const k=tourAt();if(Math.abs(slides.scrollLeft-k*slides.clientWidth)<2&&k!==tourI){tourI=k;tourUI()}},140)},{passive:true});
addEventListener('resize',()=>{if(tourDlg.open){slides.scrollLeft=tourI*slides.clientWidth;tourPaint()}});
$('#tNext').onclick=()=>{if(tourI>=tourN()-1)tourEnd();else tourGo(tourI+1)};
$('#tSkip').onclick=tourEnd;
// choosing a language on the tour: the app opens again in it, at the tour's start
$('#tLang').onclick=e=>{const b=e.target.closest('[data-l]');if(b&&b.dataset.l!==LANG)setLang(b.dataset.l)};
for(const b of document.querySelectorAll('#tLang [data-l]'))b.setAttribute('aria-pressed',b.dataset.l===LANG);
$('#tDots').onclick=e=>{const b=e.target.closest('[data-k]');if(b)tourGo(+b.dataset.k)};
tourDlg.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){e.preventDefault();tourGo(tourI+1)}else if(e.key==='ArrowLeft'){e.preventDefault();tourGo(tourI-1)}});
// closing the tour any way (Skip, Get started, Esc) counts as seen, then sign-in is offered
tourDlg.addEventListener('close',()=>{try{localStorage.setItem(TOUR,'1')}catch(e){}setTimeout(()=>needNames()?openNames():maybeOnb(),250)});

// ----- the two names, asked once at the start (someone joining with an invite gets them from the list) -----
const nmDlg=$('#names'),NAMESK='receipt-splitter-names-asked',INVK='receipt-splitter-invite';
const inviteWaiting=()=>{try{return !!localStorage.getItem(INVK)||/^#join-/.test(location.hash)}catch(e){return false}};
export function needNames(){try{return S.names.a==='Me'&&S.names.b==='Partner'&&!localStorage.getItem(NAMESK)&&!inviteWaiting()&&!synced()}catch(e){return false}}
export function openNames(){const d=S.names.a==='Me'&&S.names.b==='Partner';$('#nmA').value=d?'':S.names.a;$('#nmB').value=d?'':S.names.b;$('#nmE').textContent='';
  if(!document.querySelector('dialog[open]'))nmDlg.showModal();setTimeout(()=>$('#nmA').focus(),60)}
const namesDone=()=>{try{localStorage.setItem(NAMESK,'1')}catch(e){}nmDlg.close()};
$('#nmF').addEventListener('submit',e=>{e.preventDefault();const a=$('#nmA').value.trim(),b=$('#nmB').value.trim();
  if(!a||!b){$('#nmE').textContent=tr('Enter both names, or tap Later.');return}
  if(a.toLowerCase()===b.toLowerCase()){$('#nmE').textContent=tr('Use two different names.');return}
  window.RSApp.setNames({a,b});if(synced())RSSync.setNames({...S.names});namesDone()});
$('#nmSkip').onclick=namesDone;
nmDlg.addEventListener('close',()=>{try{localStorage.setItem(NAMESK,'1')}catch(e){}setTimeout(maybeOnb,250)});
