// Small helpers used everywhere: DOM lookup, escaping, rounding, ids, numbers and dates.
export const $=s=>document.querySelector(s);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const r2=n=>Math.round((+n||0)*100)/100;
export const uid=()=>Math.random().toString(36).slice(2,9);
export const pnum=v=>{const n=parseFloat(String(v).replace(/\s/g,'').replace(',','.'));return isFinite(n)?r2(n):0};
// lower case without accents, for matching ("agua" finds "Água")
export const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
export const title=s=>s.toLowerCase().replace(/(^|[\s\/(.-])(\p{L})/gu,(m,a,b)=>a+b.toUpperCase());
export const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),ms))]);
export const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};

// 'YYYY-MM' of a date, and the month after one
export const ym=d=>d.slice(0,7),nextYm=m=>{let [y,n]=m.split('-').map(Number);n++;if(n>12){n=1;y++}return `${y}-${String(n).padStart(2,'0')}`};
