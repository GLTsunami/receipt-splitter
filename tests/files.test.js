// The page and the offline copy must know every file the app loads: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join, dirname, normalize} from 'node:path';

const root=new URL('..',import.meta.url).pathname;
const read=f=>readFileSync(join(root,f),'utf8');
const walk=d=>readdirSync(join(root,d)).flatMap(n=>statSync(join(root,d,n)).isDirectory()?walk(join(d,n)):[join(d,n)]);

// the modules loaded at start: main.js and everything it imports, not the ones loaded with import()
function startGraph(){
  const seen=new Set(),todo=['js/main.js'];
  while(todo.length){const f=todo.pop();if(seen.has(f))continue;seen.add(f);
    for(const m of read(f).matchAll(/^import\s+(?:[^'"]*from\s+)?'([^']+)'/gm))todo.push(normalize(join(dirname(f),m[1])))}
  return seen;
}

test('every css, js and icon file is in the offline copy (sw.js FILES)', ()=>{
  const files=new Set([...read('sw.js').matchAll(/'([^']+\.(?:js|css|png))'/g)].map(m=>m[1]));
  for(const f of [...walk('js'),...walk('css'),...walk('icons')])assert.ok(files.has(f),`${f} is missing from FILES in sw.js`);
});

test('index.html preloads exactly the modules needed at start', ()=>{
  const pre=new Set([...read('index.html').matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m=>m[1]));
  const need=startGraph();need.delete('js/main.js');
  assert.deepEqual([...pre].sort(),[...need].sort());
});
