// Classic script loaded in <head>, before the page draws (not a module).
// Theme engine: runs before the page draws, so the saved theme shows with no flash.
(()=>{
const T=window.RSTheme={KEY:'receipt-splitter-theme'};
T.presets=[
 {id:'sage',name:'Sage',font:'sans',radius:'soft',light:{bg:'#eef3ef',ink:'#16211a',a:'#1f5fa8',b:'#b5481c',acc:'#2f6b3c'},dark:{bg:'#0e1411',ink:'#e6ede8',a:'#8ab8f0',b:'#f0a37c',acc:'#b5d6ae',warn:'#e8c46a'}},
 {id:'ink',name:'Ink',font:'serif',radius:'soft',light:{bg:'#ffffff',ink:'#10131a',a:'#0b4f8a',b:'#c1121f',warn:'#8a5a00'},dark:{bg:'#0f1217',ink:'#e8eaef',a:'#79b2ee',b:'#ff8086',warn:'#f3c25b'}},
 {id:'ocean',name:'Ocean',font:'sans',radius:'soft',light:{bg:'#eef6fb',ink:'#0d2533',a:'#00648a',b:'#c2410c'},dark:{bg:'#071a24',ink:'#dcecf3',a:'#4cc3e6',b:'#ff9a5c'}},
 {id:'forest',name:'Forest',font:'sans',radius:'soft',light:{bg:'#f3f7f1',ink:'#1b2a1f',a:'#2e6b3a',b:'#8b3fa8'},dark:{bg:'#0f1a12',ink:'#e3efe5',a:'#7fd08f',b:'#d199ea'}},
 {id:'sunset',name:'Sunset',font:'rounded',radius:'round',light:{bg:'#fff7f0',ink:'#2d1b14',a:'#6b3fa0',b:'#c8321a'},dark:{bg:'#1e120d',ink:'#f7e6dc',a:'#c3a0f0',b:'#ff8a70'}},
 {id:'paper',name:'Paper',font:'serif',radius:'sharp',light:{bg:'#f4efe4',ink:'#2b2620',a:'#2f5d50',b:'#9c3d54'},dark:{bg:'#1d1a16',ink:'#efe6d6',a:'#8cc2ae',b:'#e892a8'}},
 {id:'mono',name:'High contrast',font:'mono',radius:'sharp',light:{bg:'#ffffff',ink:'#000000',a:'#0038e0',b:'#c40000'},dark:{bg:'#000000',ink:'#ffffff',a:'#7fa8ff',b:'#ff7070'}},
 {id:'midnight',name:'Midnight',font:'sans',radius:'round',dark:{bg:'#0b0d1a',ink:'#e6e8ff',a:'#7aa2ff',b:'#ff6fae'}},
 {id:'candy',name:'Candy',font:'rounded',radius:'round',light:{bg:'#fff5fb',ink:'#3a1834',a:'#1565c0',b:'#c2185b'}}
];
T.fonts={serif:['Classic','"Iowan Old Style","Palatino Linotype",Georgia,serif'],sans:['Clean','system-ui,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif'],rounded:['Rounded','ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold",system-ui,sans-serif'],mono:['Typewriter','ui-monospace,"Cascadia Mono",Consolas,"Courier New",monospace']};
T.radii={sharp:['Sharp',2],soft:['Soft',8],round:['Round',16]};
const hex=h=>{h=String(h).replace('#','');if(h.length===3)h=[...h].map(c=>c+c).join('');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)||0)};
const toHex=c=>'#'+c.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
T.mix=(x,y,t)=>{const a=hex(x),b=hex(y);return toHex(a.map((v,i)=>v+(b[i]-v)*t))};
T.lum=h=>{const c=hex(h).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
T.contrast=(x,y)=>{const a=T.lum(x),b=T.lum(y);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
T.ok=h=>/^#[0-9a-f]{6}$/i.test(h);
const on=c=>T.contrast(c,'#ffffff')>=T.contrast(c,'#10131a')?'#ffffff':'#10131a';
// Every colour the app uses is worked out from four: background, text and the two people's colours
// (plus, optionally, an accent for the main buttons; without one they use the text colour).
function full(p){const dark=T.lum(p.bg)<.2,acc=p.acc||p.ink;return {bg:p.bg,ink:p.ink,a:p.a,b:p.b,acc,'on-acc':on(acc),warn:p.warn||(dark?'#f3c25b':'#8a5a00'),mute:T.mix(p.bg,p.ink,.64),line:T.mix(p.bg,p.ink,dark?.13:.14),soft:T.mix(p.bg,p.ink,.05),
  card:dark?T.mix(p.bg,p.ink,.035):T.mix(p.bg,'#ffffff',.85),card2:T.mix(p.bg,p.ink,dark?.075:.045),glow:T.mix(p.bg,acc,dark?.09:.1),bbg:T.mix(p.bg,p.b,.14),'on-a':on(p.a),'on-b':on(p.b)}}
T.def={id:'sage',mode:'auto',font:'',radius:'',custom:null};
T.load=()=>{try{const s=Object.assign({},T.def,JSON.parse(localStorage.getItem(T.KEY)||'{}'));if(s.custom&&!['bg','ink','a','b'].every(k=>T.ok(s.custom[k])))s.custom=null;return s}catch(e){return {...T.def}}};
T.save=s=>{try{localStorage.setItem(T.KEY,JSON.stringify(s))}catch(e){}};
T.theme=s=>{if(s.id==='custom'&&s.custom){const d=T.lum(s.custom.bg)<.2;return {id:'custom',name:'Your own',font:'sans',radius:'soft',light:d?null:s.custom,dark:d?s.custom:null}}return T.presets.find(p=>p.id===s.id)||T.presets[0]};
T.dual=s=>{const t=T.theme(s);return !!(t.light&&t.dark)};
T.scheme=s=>{const t=T.theme(s);if(!t.light)return 'dark';if(!t.dark)return 'light';return s.mode==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):s.mode};
T.palette=s=>{const t=T.theme(s);return T.scheme(s)==='dark'?(t.dark||t.light):(t.light||t.dark)};
T.apply=s=>{
  const t=T.theme(s),r=document.documentElement.style,L=full(t.light||t.dark),D=full(t.dark||t.light);
  for(const k in L)r.setProperty('--'+k,L[k]===D[k]?L[k]:`light-dark(${L[k]},${D[k]})`);
  r.colorScheme=!t.light?'dark':!t.dark?'light':s.mode==='auto'?'light dark':s.mode;
  r.setProperty('--font',(T.fonts[s.font]||T.fonts[t.font])[1]);
  r.setProperty('--r',(T.radii[s.radius]||T.radii[t.radius])[1]+'px');
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=T.palette(s).bg;
};
T.state=T.load();T.apply(T.state);
// Language (as pickLang in js/engines/i18n.js): in Portuguese the page stays hidden until
// js/ui/translate.js has put its text in Portuguese, so the English markup never flashes. Shown
// anyway after 3 s, in case something went wrong.
try{const s=localStorage.getItem('receipt-splitter-lang'),have=['en','pt'];
  const l=have.includes(s)?s:(navigator.languages||[navigator.language]).map(x=>String(x).slice(0,2).toLowerCase()).find(k=>have.includes(k));
  if(l==='pt'){const h=document.documentElement;h.lang='pt-PT';h.classList.add('i18n-wait');setTimeout(()=>h.classList.remove('i18n-wait'),3000)}}catch(e){}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>T.apply(T.state));
})();
