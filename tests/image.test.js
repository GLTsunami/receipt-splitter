// Image engine: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {otsu, boxMean, paperBox, maskOutside, flattenLight, sauvola, skewAngle} from '../js/engines/image.js';

const page=(w,h,fill=255)=>new Float32Array(w*h).fill(fill);

test('otsu splits dark from light', ()=>{
  const g=new Float32Array(100);g.fill(30,0,40);g.fill(220,40);const t=otsu(g);
  assert.ok(t>=30&&t<220,`threshold ${t}`);
});

test('box mean', ()=>{
  const g=page(5,5,10);g[12]=60;const m=boxMean(g,5,5,1);
  assert.equal(Math.round(m[12]),Math.round((8*10+60)/9));assert.equal(m[0],10);
});

test('the paper in a photo of it on a dark table', ()=>{
  const w=200,h=300,g=page(w,h,40);for(let y=50;y<260;y++)for(let x=60;x<150;x++)g[y*w+x]=230;
  const [x,y,bw,bh]=paperBox(g,w,h);
  assert.ok(Math.abs(x-60)<=4&&Math.abs(y-50)<=4&&Math.abs(bw-90)<=8&&Math.abs(bh-210)<=8,JSON.stringify([x,y,bw,bh]));
  assert.equal(paperBox(page(200,300,230),200,300),null);     // a scan: all paper
});

test('the table left around the paper is blanked, the print on the paper kept', ()=>{
  const w=60,h=60,g=page(w,h,230);for(let i=0;i<w;i++){g[i]=30;g[(h-1)*w+i]=30}g[30*w+30]=20;   // dark top and bottom edges, a dot of ink
  const m=maskOutside(g,w,h);
  assert.equal(m[0],1);assert.equal(g[0],235);assert.equal(m[30*w+30],0);assert.equal(g[30*w+30],20);
});

test('a shadow is evened out, then black and white keeps the ink', ()=>{
  const w=120,h=40,g=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)g[y*w+x]=(x<60?230:140);          // right half in shadow
  for(let x=10;x<110;x+=20)for(let y=15;y<25;y++)g[y*w+x]=(x<60?40:20);      // ink strokes on both sides
  flattenLight(g,w,h);sauvola(g,w,h);
  for(let x=10;x<110;x+=20)assert.equal(g[20*w+x],0,`stroke at ${x}`);
  assert.equal(g[5*w+30],255);assert.equal(g[5*w+90],255);                   // paper stays white, shadow or not
});

test('the tilt of rows of text', ()=>{
  for(const deg of [-4,0,3]){const w=400,h=300,g=page(w,h),t=deg*Math.PI/180;
    for(let row=40;row<260;row+=24)for(let x=20;x<380;x++){const y=Math.round(row+(x-200)*Math.tan(t));for(let d=0;d<3;d++)if(y+d>=0&&y+d<h)g[(y+d)*w+x]=0}
    const a=skewAngle(g,w,h)*180/Math.PI;
    assert.ok(Math.abs(a+deg)<=.5,`${deg}°: found ${a}`);      // turning the picture by a straightens it
  }
});

test('a screenshot is told from a photo, and dark mode is turned round', async ()=>{
  const {screenLook,invert}=await import('../js/engines/image.js');
  // an app's dark background with some light text
  const dark=new Float32Array(1000).fill(18);for(let i=0;i<150;i++)dark[i*6]=230;
  assert.deepEqual([screenLook(dark).screen,screenLook(dark).dark],[true,true]);
  // a light page
  const light=new Float32Array(1000).fill(250);for(let i=0;i<200;i++)light[i*5]=30;
  assert.deepEqual([screenLook(light).screen,screenLook(light).dark],[true,false]);
  // a photo: light that changes across the paper, no shade taking up much of it
  const photo=new Float32Array(1000).map((_,i)=>120+(i*7919%97)+(i%13));
  assert.equal(screenLook(photo).screen,false);
  assert.deepEqual([...invert(new Float32Array([0,255,100]))],[255,0,155]);
});
