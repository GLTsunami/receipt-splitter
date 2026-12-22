// Notes engine: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newNote, edit, setDeleted, addItem, setItem, removeItem, clearDone, uncheckAll, toList, toText, visibleItems,
  mergeNote, mergeNotes, sameNote, cleanNote, compact, sortNotes, searchNotes, listCount, moveItem, moveNote, between,
  addMedia, replaceMedia, removeMedia, visibleMedia, emptyNote, cleanLabels, setLabels, allLabels, renameLabel, removeLabel, hasLabel} from '../js/engines/notes.js';

const texts=n=>visibleItems(n).todo.map(i=>i.text);

test('a new list, and items added, ticked and removed', ()=>{
  let n=newNote('n1',1000,'a',{title:'Shopping',list:true,texts:['milk','bread']});
  assert.deepEqual(texts(n),['milk','bread']);
  n=addItem(n,'eggs',2000,'a');
  const milk=visibleItems(n).todo[0].id;
  n=setItem(n,milk,{done:true},3000,'b');
  assert.deepEqual(texts(n),['bread','eggs']);
  assert.deepEqual(visibleItems(n).done.map(i=>i.text),['milk']);
  assert.equal(n.by,'b');assert.equal(n.updated,3000);
  assert.deepEqual(listCount(n),{todo:2,done:1});
  n=removeItem(n,visibleItems(n).todo[0].id,4000,'a');
  assert.deepEqual(texts(n),['eggs']);
  assert.deepEqual(listCount(uncheckAll(n,5000)),{todo:2,done:0});
  assert.deepEqual(listCount(clearDone(n,5000)),{todo:1,done:0});
});

test('a pasted list becomes one item a line, bullets and ticks taken off', ()=>{
  const n=addItem(newNote('n',1,'a',{list:true}),'- milk\n• bread\n[ ] eggs\n\n  rice  ',2,'a');
  assert.deepEqual(texts(n),['milk','bread','eggs','rice']);
});

test('an item added after another goes right below it', ()=>{
  let n=newNote('n',1,'a',{list:true,texts:['a','c']});
  n=addItem(n,'b',2,'a',visibleItems(n).todo[0].id);
  assert.deepEqual(texts(n),['a','b','c']);
});

test('nothing changed gives the same note back', ()=>{
  const n=newNote('n',1,'a',{title:'x'});
  assert.equal(edit(n,{title:'x'},5,'b'),n);
  assert.equal(setItem(n,'nope',{done:true},5),n);
});

test('text to checklist and back keeps the words', ()=>{
  let n=newNote('n',1,'a',{body:'milk\nbread'});
  n=toList(n,2,'a');assert.ok(n.list);assert.deepEqual(texts(n),['milk','bread']);
  n=setItem(n,visibleItems(n).todo[0].id,{done:true},3,'a');
  n=toText(n,4,'a');assert.equal(n.body,'bread\n✓ milk');assert.equal(visibleItems(n).todo.length,0);
});

test('two phones changing one list at once: both changes kept', ()=>{
  const base=newNote('n',1000,'a',{title:'Shopping',list:true,texts:['milk','bread']});
  const milk=visibleItems(base).todo[0].id;
  const A=setItem(base,milk,{done:true},2000,'a');               // Ana ticks milk
  const B=edit(addItem(base,'coffee',2100,'b'),{pinned:true},2100,'b');   // meanwhile Rui adds coffee and pins it
  const m1=mergeNote(A,B),m2=mergeNote(B,A);
  assert.ok(sameNote(m1,m2));
  assert.deepEqual(texts(m1),['bread','coffee']);
  assert.deepEqual(visibleItems(m1).done.map(i=>i.text),['milk']);
  assert.ok(m1.pinned);assert.equal(m1.by,'b');
});

test('the same field changed on both phones: the later change wins', ()=>{
  const base=newNote('n',1,'a',{title:'x'});
  assert.equal(mergeNote(edit(base,{title:'Ana'},5,'a'),edit(base,{title:'Rui'},6,'b')).title,'Rui');
  // a delete on one phone and an edit to the text on the other: deleted, the text kept for undo
  const m=mergeNote(edit(base,{deleted:true},5,'a'),edit(base,{body:'more'},6,'b'));
  assert.ok(m.deleted);assert.equal(m.body,'more');
});

test('merging the lists: what to send up', ()=>{
  const a=newNote('a',1,'a'),b=newNote('b',1,'b'),a2=edit(a,{title:'new'},2,'a');
  const r=mergeNotes([a2,b],[a],false);
  assert.deepEqual(r.push.map(n=>n.id),['a']);          // newer here; b only here, but the server hasn't answered
  assert.deepEqual(mergeNotes([a2,b],[a],true).push.map(n=>n.id).sort(),['a','b']);
  assert.ok(r.changed===false||r.list.length===2);
  const back=mergeNotes([a],[a2],true);assert.equal(back.list[0].title,'new');assert.ok(back.changed);assert.equal(back.push.length,0);
});

test('notes from outside are checked field by field', ()=>{
  assert.equal(cleanNote(null),null);
  assert.equal(cleanNote({id:''}),null);
  const n=cleanNote({id:'x',title:'t'.repeat(500),color:'evil',items:[{id:'i',text:'milk',x:1},{nope:1}],extra:'<script>',by:'z'});
  assert.equal(n.title.length,120);assert.equal(n.color,'');assert.equal(n.extra,undefined);assert.equal(n.by,undefined);
  assert.deepEqual(n.items,[{id:'i',text:'milk',done:false,o:0,u:0,x:true}]);
});

test('removed items are forgotten after 30 days', ()=>{
  let n=newNote('n',1,'a',{list:true,texts:['x','y']});n=removeItem(n,visibleItems(n).todo[0].id,10,'a');
  assert.equal(compact(n,20).items.length,2);
  assert.equal(compact(n,10+31*864e5).items.length,1);
});

test('order and search', ()=>{
  const a=newNote('a',1,'a',{title:'Old'}),b=newNote('b',5,'a',{title:'New'}),c=newNote('c',2,'a',{title:'Pinned',pinned:true}),d=edit(newNote('d',9,'a'),{deleted:true},9);
  assert.deepEqual(sortNotes([a,b,c,d]).map(n=>n.id),['c','b','a']);
  const s=newNote('s',1,'a',{title:'Compras',list:true,texts:['Pão','Água']});
  assert.deepEqual(searchNotes([a,s],'agua').map(n=>n.id),['s']);
  assert.deepEqual(searchNotes([a,s],'').length,2);
});

test('an item dragged to a new place', ()=>{
  let n=newNote('n',1,'a',{list:true,texts:['a','b','c','d']});
  const id=t=>visibleItems(n).todo.find(i=>i.text===t).id;
  n=moveItem(n,id('d'),id('a'),id('b'),2,'a');assert.deepEqual(texts(n),['a','d','b','c']);   // between a and b
  n=moveItem(n,id('c'),null,id('a'),3,'a');assert.deepEqual(texts(n),['c','a','d','b']);      // to the top
  n=moveItem(n,id('c'),id('b'),null,4,'a');assert.deepEqual(texts(n),['a','d','b','c']);      // to the end
  // many moves into the same gap: places are numbered again when there's no room left
  for(let k=0;k<80;k++){const t=k%2?'d':'b';n=moveItem(n,id(t),id('a'),id(t==='d'?'b':'d'),10+k,'a')}
  assert.equal(new Set(visibleItems(n).todo.map(i=>i.o)).size,4);
});

test('a move on one phone and a tick on the other: both kept', ()=>{
  const base=newNote('n',1,'a',{list:true,texts:['milk','bread','eggs']});
  const id=t=>visibleItems(base).todo.find(i=>i.text===t).id;
  const A=moveItem(base,id('eggs'),null,id('milk'),5,'a'),B=setItem(base,id('bread'),{done:true},6,'b');
  const m=mergeNote(A,B);
  assert.deepEqual(texts(m),['eggs','milk']);assert.deepEqual(visibleItems(m).done.map(i=>i.text),['bread']);
});

test('a note dragged to a new place, and into the pinned ones', ()=>{
  let L=[newNote('a',100,'a',{title:'A'}),newNote('b',200,'a',{title:'B'}),newNote('c',300,'a',{title:'C'}),newNote('p',50,'a',{title:'P',pinned:true})];
  const order=()=>sortNotes(L).map(n=>n.id).join('');
  const apply=ch=>{for(const x of ch)L=L.map(y=>y.id===x.id?x:y)};
  assert.equal(order(),'pcba');                                  // pinned first, newest first
  apply(moveNote(L,'a','c','b',false,400,'a'));assert.equal(order(),'pcab');
  apply(moveNote(L,'b','p',null,true,500,'a'));assert.equal(order(),'pbca');assert.ok(L.find(n=>n.id==='b').pinned);
  // notes from before they could be moved keep their order (by when they last changed)
  assert.deepEqual(sortNotes([{id:'x',updated:5,pinned:false},{id:'y',updated:9,pinned:false}]).map(n=>n.id),['y','x']);
  assert.equal(between(1,3),2);assert.equal(between(null,3),2);assert.equal(between(1,null),2);
});

test('pictures, drawings and recordings in a note', ()=>{
  let n=newNote('n',1,'a',{title:''});
  assert.ok(emptyNote(n));
  n=addMedia(n,{id:'p1',kind:'image',type:'image/webp',w:800,h:600},2,'a');
  assert.ok(!emptyNote(n));                                       // a picture alone is a note
  n=addMedia(n,{id:'r1',kind:'audio',type:'audio/webm',dur:12},3,'a');
  assert.deepEqual(visibleMedia(n).map(m=>m.id),['p1','r1']);
  assert.equal(addMedia(n,{id:'p1',kind:'image'},4,'a'),n);       // the same one twice: nothing changes
  assert.equal(addMedia(n,{id:'z',kind:'video'},4,'a'),n);        // only the three kinds
  n=replaceMedia(n,'p1',{id:'p2',kind:'drawing',type:'image/webp'},5,'a');
  assert.deepEqual(visibleMedia(n).map(m=>m.id),['p2','r1']);     // drawn on again: in the old one's place
  n=removeMedia(n,'r1',6,'b');assert.deepEqual(visibleMedia(n).map(m=>m.id),['p2']);
});

test('a recording added on one phone and a picture on the other: both kept', ()=>{
  const base=newNote('n',1,'a',{title:'Trip'});
  const m=mergeNote(addMedia(base,{id:'a1',kind:'audio',type:'audio/webm'},5,'a'),addMedia(base,{id:'b1',kind:'image',type:'image/webp'},6,'b'));
  assert.deepEqual(visibleMedia(m).map(x=>x.id).sort(),['a1','b1']);
  const c=cleanNote({...m,media:[...m.media,{id:'bad',kind:'video'},{id:'x',kind:'image',type:'text/html'}]});
  assert.deepEqual(c.media.map(x=>[x.id,x.type]).sort(),[['a1','audio/webm'],['b1','image/webp'],['x','image/webp']]);
});

test('labels: tidy names, in use, renamed and removed everywhere', ()=>{
  assert.deepEqual(cleanLabels(['  Casa ','casa','Compras','',' ']),['Casa','Compras']);
  let L=[setLabels(newNote('a',1,'a'),['Compras','Casa'],2,'a'),setLabels(newNote('b',1,'a'),['casa'],2,'a'),newNote('c',1,'a')];
  assert.deepEqual(allLabels(L),[{name:'Casa',count:2},{name:'Compras',count:1}]);
  assert.ok(hasLabel(L[1],'CASA'));
  const apply=ch=>{for(const x of ch)L=L.map(y=>y.id===x.id?x:y)};
  apply(renameLabel(L,'casa','Lar',3,'b'));assert.deepEqual(allLabels(L).map(l=>l.name),['Compras','Lar']);
  apply(renameLabel(L,'Lar','Compras',4,'b'));assert.deepEqual(allLabels(L),[{name:'Compras',count:2}]);   // joined
  apply(removeLabel(L,'compras',5,'a'));assert.deepEqual(allLabels(L),[]);
  assert.equal(L.length,3);                                         // the notes stay
  assert.deepEqual(searchNotes([setLabels(newNote('s',1,'a'),['Viagens'],2,'a'),newNote('t',1,'a')],'viagens').map(n=>n.id),['s']);
});

test('several notes deleted at once, and brought back', ()=>{
  const a=newNote('a',1,'x',{title:'A'}),b=newNote('b',1,'x',{title:'B'}),c=newNote('c',1,'x',{title:'C'});
  const gone=setDeleted([a,b,c],['a','c','zz'],true,5,'y');
  assert.deepEqual(gone.map(n=>n.id),['a','c']);
  assert.ok(gone.every(n=>n.deleted&&n.updated===5&&n.by==='y'));
  const list=[gone[0],b,gone[1]];
  assert.deepEqual(sortNotes(list).map(n=>n.id),['b']);
  assert.equal(setDeleted(list,['b'],false,6,'y').length,0);   // already there: nothing changes
  const back=setDeleted(list,['a','c'],false,7,'x');
  assert.ok(back.every(n=>!n.deleted));
  // the other phone keeps the deletion when it merges
  assert.equal(mergeNote(a,gone[0]).deleted,true);
});

test('a picture on one item: set, kept by both phones, checked, and kept when the list becomes text', ()=>{
  let n=newNote('n',1,'a',{list:true,texts:['Leite','Pão']});const [a,b]=n.items.map(i=>i.id);
  const p=setItem(n,a,{pic:{id:'mabc123',w:800,h:600}},5,'a');
  assert.deepEqual(p.items.find(i=>i.id===a).pic,{id:'mabc123',w:800,h:600});assert.equal(p.items.find(i=>i.id===a).u,5);
  assert.equal(setItem(p,a,{pic:{id:'mabc123',w:800,h:600}},6,'a'),p);           // the same: nothing changes
  // one phone adds the picture, the other ticks the other item: both kept
  const q=setItem(n,b,{done:true},6,'b'),m=mergeNote(p,q);
  assert.equal(m.items.find(i=>i.id===a).pic.id,'mabc123');assert.equal(m.items.find(i=>i.id===b).done,true);
  assert.equal(setItem(p,a,{pic:null},7,'a').items.find(i=>i.id===a).pic,undefined);
  // from outside: a bad picture is dropped
  const c=cleanNote({...p,items:p.items.map(i=>({...i,pic:i.id===a?{id:'../x',w:1}:undefined}))});assert.equal(c.items.find(i=>i.id===a).pic,undefined);
  assert.deepEqual(cleanNote(p).items.find(i=>i.id===a).pic,{id:'mabc123',w:800,h:600});
  // a list turned into text: the item's picture goes to the note
  const t=toText(p,8,'a');assert.deepEqual(visibleMedia(t).map(x=>x.id),['mabc123']);
});
