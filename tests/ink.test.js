// Ink engine: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addPoint, strokePath, drawStrokes} from '../js/engines/ink.js';

test('points too close together are left out', ()=>{
  const p=[];assert.ok(addPoint(p,10,10));assert.ok(!addPoint(p,10.5,10.4));assert.ok(addPoint(p,13,10));
  assert.deepEqual(p,[10,10,13,10]);
});

test('a smooth line through the points', ()=>{
  assert.deepEqual(strokePath([5,5]),[['D',5,5]]);
  assert.deepEqual(strokePath([0,0,10,0]),[['M',0,0],['L',10,0]]);
  assert.deepEqual(strokePath([0,0,10,0,10,10]),[['M',0,0],['Q',10,0,10,5],['L',10,10]]);
});

test('strokes drawn: pen over, eraser clearing', ()=>{
  const calls=[],c=new Proxy({},{get:(t,k)=>k in t?t[k]:(...a)=>calls.push([k,...a]),set:(t,k,v)=>{t[k]=v;calls.push(['set',k,v]);return true}});
  drawStrokes(c,[{color:'#000',size:4,pts:[1,1]},{color:'#000',size:8,erase:true,pts:[0,0,5,5]}]);
  assert.ok(calls.some(x=>x[0]==='arc'));
  assert.ok(calls.some(x=>x[0]==='set'&&x[1]==='globalCompositeOperation'&&x[2]==='destination-out'));
  assert.ok(calls.some(x=>x[0]==='lineTo'&&x[1]===5));
});
