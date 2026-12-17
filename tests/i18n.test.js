// Translations: every text the app shows has its Portuguese, and the engine fills them in right: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {codeKeys, pageKeys, SAME} from './i18n-keys.js';
import {PT} from '../js/lang/pt.js';
import {translator, pickLang} from '../js/engines/i18n.js';

const {keys,bad}=codeKeys();for(const k of pageKeys())keys.add(k);

test('texts are written as keys with {names}, not built with ${}', ()=>assert.deepEqual(bad,[]));

test('every text the app shows is in the Portuguese dictionary', ()=>{
  assert.deepEqual([...keys].filter(k=>!SAME.has(k)&&!Object.hasOwn(PT,k)),[]);
});

test('nothing in the dictionary is left over', ()=>{
  assert.deepEqual(Object.keys(PT).filter(k=>!keys.has(k)),[]);
});

test('each translation keeps the {names} of its English text', ()=>{
  const names=s=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort().join();
  // a singular form may leave out its number ("Mostrar o artigo")
  const wrong=Object.entries(PT).filter(([en,pt])=>names(pt)!==names(en)&&!(names(en)==='n'&&!names(pt)));
  assert.deepEqual(wrong,[]);
  const tags=s=>(s.match(/<\/?\w+>/g)||[]).join();
  assert.deepEqual(Object.entries(PT).filter(([en,pt])=>tags(en)!==tags(pt)),[]);
});

test('the translator fills in names and picks singular or plural', ()=>{
  const tr=translator(PT),en=translator(null);
  assert.equal(tr('{a} owes {b} {n}',{a:'Ana',b:'Rui',n:'5 €'}),'Ana deve 5 € a Rui');
  assert.equal(en('{a} owes {b} {n}',{a:'Ana',b:'Rui',n:'€5'}),'Ana owes Rui €5');
  assert.equal(tr.n(1,'{n} item','{n} items'),'1 artigo');
  assert.equal(tr.n(0,'{n} item','{n} items'),'0 artigos');
  assert.equal(tr('Not in the dictionary'),'Not in the dictionary');
  assert.ok(tr.has('Save')&&!en.has('Save'));
});

test('language: the one chosen, else the phone\'s, else English', ()=>{
  assert.equal(pickLang('en',['pt-PT']),'en');
  assert.equal(pickLang('',['pt-PT','en']),'pt');
  assert.equal(pickLang(null,['fr-FR','pt-BR']),'pt');
  assert.equal(pickLang('',['de']),'en');
});
