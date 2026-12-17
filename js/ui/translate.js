// Puts the page's own text (the markup in index.html) into the chosen language: text, and the
// placeholder, aria-label, title and alt attributes. An element marked data-t is translated whole,
// its HTML being the key, for a sentence with bold words or a link inside.
import {LANG, tr} from '../lang.js';

const key=s=>s.trim().replace(/\s+/g,' ');
export function translatePage(root=document.body){
  document.documentElement.lang=LANG==='pt'?'pt-PT':'en';
  if(LANG!=='en'){
    for(const el of root.querySelectorAll('[data-t]')){const k=key(el.innerHTML);if(tr.has(k))el.innerHTML=tr(k)}
    const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    for(let n=w.nextNode();n;n=w.nextNode()){
      if(n.parentElement.closest('script,style,[data-t]'))continue;
      const k=key(n.data);if(k&&tr.has(k))n.data=n.data.replace(/\S[\s\S]*\S|\S/,tr(k));
    }
    for(const a of ['placeholder','aria-label','title','alt'])
      for(const el of root.querySelectorAll(`[${a}]`)){const k=key(el.getAttribute(a));if(tr.has(k))el.setAttribute(a,tr(k))}
    document.title=tr(key(document.title));
  }
  document.documentElement.classList.remove('i18n-wait');
}
