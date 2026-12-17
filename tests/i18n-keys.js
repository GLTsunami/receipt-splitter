// Finds every English text the app shows, as the key the translation dictionaries use: the first
// argument of tr() and the two forms given to tr.n() in the code, the text of index.html, and texts
// that reach tr() from data (category, split and theme names; messages from the file and sync code).
// Used by tests/i18n.test.js; run it directly (node tests/i18n-keys.js) to print keys missing in pt.
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

const root=new URL('..',import.meta.url).pathname;
const read=f=>readFileSync(join(root,f),'utf8');
const walk=d=>readdirSync(join(root,d)).flatMap(n=>statSync(join(root,d,n)).isDirectory()?walk(join(d,n)):[join(d,n)]);
const unq=s=>s.slice(1,-1).replace(/\\(.)/g,(m,c)=>c==='n'?'\n':c);
const LIT=/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\$]|\\.|\$(?!\{))*`/g;

// the argument list of a call starting at i (just after its opening bracket), split at top-level commas
function args(src,i){
  const out=[];let depth=0,start=i,q=null;
  for(;i<src.length;i++){const c=src[i];
    if(q){if(c==='\\'){i++;continue}if(c===q)q=null;else if(q==='`'&&c==='$'&&src[i+1]==='{'){depth++;i++}continue}
    if(c==='\''||c==='"'||c==='`'){q=c;continue}
    if('([{'.includes(c))depth++;
    else if(')]}'.includes(c)){if(!depth){out.push(src.slice(start,i));return out}depth--}
    else if(c===','&&!depth){out.push(src.slice(start,i));start=i+1}
  }
  return out;
}
// the texts in an expression: string literals, leaving out ones that are compared (=== 'a')
const texts=x=>[...x.matchAll(LIT)].filter(m=>!/[=!]==?\s*$/.test(x.slice(0,m.index))&&!/^\s*[=!]==?/.test(x.slice(m.index+m[0].length))).map(m=>unq(m[0])).filter(s=>/[A-Za-z]/.test(s));

export function codeKeys(){
  const keys=new Set(),bad=[];
  for(const f of [...walk('js').filter(f=>f.endsWith('.js')&&!f.startsWith('js/lang/')),'sync.js']){
    const src=read(f);
    for(const m of src.matchAll(/(?<![\w$.])(tr|T)(\.n)?\(/g)){
      const a=args(src,m.index+m[0].length);
      const parts=m[2]?a.slice(1,3):a.slice(0,1);
      for(const p of parts){if(/^\s*`[^`]*\$\{/.test(p))bad.push(`${f}: ${p.trim().slice(0,60)}`);for(const t of texts(p))keys.add(t)}
    }
  }
  // texts that reach tr() from data
  const led=read('js/engines/ledger.js');
  for(const m of led.matchAll(/\['\w+','([^']+)','#/g))keys.add(m[1]);                               // CATS
  for(const m of (led.match(/METHOD=\{[^}]*\}/)||[''])[0].matchAll(/:'([^']+)'/g))keys.add(m[1]);     // METHOD
  const th=read('js/theme.js');
  for(const m of th.matchAll(/name:'([^']+)'/g))keys.add(m[1]);                                        // theme names
  for(const m of th.matchAll(/(?:fonts|radii)=\{[^\n]*/g))for(const n of m[0].matchAll(/:\['([^']+)'/g))keys.add(n[1]);
  const fl=read('js/engines/files.js');
  for(const m of fl.matchAll(/(?:say|ocrSay)\(([^;]*)\)/g))for(const t of texts(m[1]))keys.add(t);
  for(const m of fl.matchAll(/new Error\('((?:[^'\\]|\\.)*)'\)/g))keys.add(unq(`'${m[1]}'`));
  for(const m of read('js/ui/account.js').matchAll(/later\(([^)]*)\)/g))for(const t of texts(m[1]))keys.add(t);
  keys.add('Me');keys.add('Partner');
  // names in lists shown through tr(): pens and thicknesses (drawing), kinds of note, what an attachment is
  for(const m of read('js/ui/draw.js').matchAll(/\['#?[\w]+','([A-Z][a-z]+)'\]|\[\d+,'([A-Z][a-z]+)'\]/g))keys.add(m[1]||m[2]);
  for(const m of read('js/ui/notes.js').matchAll(/\['(?:text|list|image|drawing|audio)','([A-Z][a-z]+)'\]/g))keys.add(m[1]);
  for(const m of (read('js/ui/notemedia.js').match(/const kindName=[^\n]*/)||[''])[0].matchAll(/'(the [a-z]+)'/g))keys.add(m[1]);
  for(const m of (read('js/ui/notes.js').match(/CNAME=\{[^}]*\}/)||[''])[0].matchAll(/:'([^']+)'/g))keys.add(m[1]);    // note colours                                                                // nm(): the stand-in names
  for(const m of read('sync.js').matchAll(/'auth\/[^']+':\s*'((?:[^'\\]|\\.)*)'|'(?:permission-denied|unavailable)':\s*'((?:[^'\\]|\\.)*)'/g))keys.add(unq(`'${m[1]||m[2]}'`));
  return {keys,bad};
}

// index.html: text and the placeholder, aria-label, title and alt attributes; a data-t element whole
export function pageKeys(){
  let h=read('index.html').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g,'');
  const keys=new Set(),k=s=>s.trim().replace(/\s+/g,' ');
  h=h.replace(/<(\w+)([^>]*\sdata-t[\s>=][^>]*)>([\s\S]*?)<\/\1>/g,(m,tag,at,inner)=>{keys.add(k(inner));return `<${tag}${at}></${tag}>`});
  for(const m of h.matchAll(/\s(?:placeholder|aria-label|title|alt)="([^"]*)"/g))if(/[A-Za-z]{2}/.test(m[1]))keys.add(k(m[1]));
  for(const m of h.matchAll(/>([^<]+)</g)){const t=k(m[1].replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"'));if(/[A-Za-z]{2}/.test(t))keys.add(t)}
  return keys;
}

// shown as they are in every language: names, and the switch between languages
export const SAME=new Set(['English','Português','Language · Idioma','Receipt splitter','Splitwise','Google','PDF','R','splitwise.com']);

if(import.meta.url===`file://${process.argv[1]}`){
  const {PT}=await import('../js/lang/pt.js').catch(()=>({PT:{}}));
  const {keys,bad}=codeKeys();for(const x of pageKeys())keys.add(x);
  const miss=[...keys].filter(x=>!SAME.has(x)&&!Object.hasOwn(PT,x));
  console.log(JSON.stringify(miss,null,1));console.error(`${keys.size} keys, ${miss.length} missing`,bad.length?'\nbuilt with ${}: '+bad.join('\n'):'');
}
