// Image engine: getting a photo of a paper receipt ready for text recognition. Works on grey pixels
// (a Float32Array of 0-255, row by row, w wide and h high). No page access, so it can be tested in Node.
//
// A phone photo of thermal paper has the table around it, a tilt, shadows and faded print. The steps,
// in the order files.js runs them: paperBox (cut the table off), maskOutside (blank what is left of it),
// flattenLight (even out shadows), sauvola (black and white, judged locally so faded print survives),
// skewAngle (the tilt, to straighten it).
// the grey level that best splits a picture into dark and light (Otsu's method)
export function otsu(g){
  const h=new Uint32Array(256);for(const v of g)h[Math.max(0,Math.min(255,v|0))]++;
  let sum=0,sb=0,wb=0,best=-1,t=127;const n=g.length;for(let i=0;i<256;i++)sum+=i*h[i];
  for(let i=0;i<256;i++){wb+=h[i];if(!wb)continue;const wf=n-wb;if(!wf)break;sb+=i*h[i];
    const v=wb*wf*(sb/wb-(sum-sb)/wf)**2;if(v>best){best=v;t=i}}
  return t;
}

// the mean of the square of side 2r+1 around each pixel (summed-area table)
export function boxMean(g,w,h,r){
  const W=w+1,I=new Float64Array(W*(h+1));
  for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=g[y*w+x];I[(y+1)*W+x+1]=I[y*W+x+1]+s}}
  const out=new Float32Array(w*h);
  for(let y=0;y<h;y++){const y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);
    for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1);
      out[y*w+x]=(I[y1*W+x1]-I[y0*W+x1]-I[y1*W+x0]+I[y0*W+x0])/((x1-x0)*(y1-y0))}}
  return out;
}

// The paper in a (small) photo: [x, y, width, height] of the rows and columns that are mostly light, or
// null when the paper fills the photo anyway (a scan) or can't be told from the table.
export function paperBox(g,w,h){
  const t=Math.max(otsu(g),90),row=y=>{let n=0;for(let x=0;x<w;x++)n+=g[y*w+x]>t;return n/w},col=x=>{let n=0;for(let y=0;y<h;y++)n+=g[y*w+x]>t;return n/h};
  let y0=0,y1=h-1,x0=0,x1=w-1;
  while(y0<h-1&&row(y0)<.3)y0++;while(y1>y0&&row(y1)<.3)y1--;while(x0<w-1&&col(x0)<.3)x0++;while(x1>x0&&col(x1)<.3)x1--;
  const m=Math.round(w/75);x0=Math.max(0,x0-m);y0=Math.max(0,y0-m);x1=Math.min(w-1,x1+m);y1=Math.min(h-1,y1+m);
  if((x1-x0+1)*(y1-y0+1)<w*h*.15||(x1-x0+1)*(y1-y0+1)>w*h*.97)return null;
  return [x0,y0,x1-x0+1,y1-y0+1];
}

// What is still table, not paper: the dark that reaches the picture's edge. Painted light, in place.
// Returns the mask (1 = table), to paint it white again after the other steps.
export function maskOutside(g,w,h){
  const t=Math.min(otsu(g),150),seen=new Uint8Array(w*h),st=[];
  for(let x=0;x<w;x++)st.push(x,(h-1)*w+x);for(let y=0;y<h;y++)st.push(y*w,y*w+w-1);
  while(st.length){const i=st.pop();if(seen[i]||g[i]>t)continue;seen[i]=1;const x=i%w;
    if(x>0)st.push(i-1);if(x<w-1)st.push(i+1);if(i>=w)st.push(i-w);if(i<w*(h-1))st.push(i+w)}
  for(let i=0;i<g.length;i++)if(seen[i])g[i]=235;
  return seen;
}

// shadows and uneven light evened out: each pixel against the light around it (in place)
export function flattenLight(g,w,h){
  const m=boxMean(g,w,h,Math.max(4,Math.round(w/25)));
  for(let i=0;i<g.length;i++)g[i]=Math.min(255,g[i]/Math.max(m[i],1)*235);
  return g;
}

// Black and white, each pixel judged against its neighbourhood (Sauvola's method), so faded print and
// a shadow don't decide it. k lower keeps more ink (thicker letters). In place.
export function sauvola(g,w,h,k=.2,r=Math.max(4,Math.round(w/60))){
  const m=boxMean(g,w,h,r),sq=new Float32Array(g.length);for(let i=0;i<g.length;i++)sq[i]=g[i]*g[i];
  const m2=boxMean(sq,w,h,r);
  for(let i=0;i<g.length;i++){const sd=Math.sqrt(Math.max(0,m2[i]-m[i]*m[i]));g[i]=g[i]>m[i]*(1+k*(sd/128-1))?255:0}
  return g;
}

// The tilt of the text, in radians (within ±max degrees): the angle at which rows of ink line up best,
// measured on a black-and-white page. Turn the picture by minus this to straighten it.
export function skewAngle(g,w,h,max=8,step=.5){
  const pts=[],every=Math.max(1,Math.round(Math.sqrt(w*h/120000)));
  for(let y=0;y<h;y+=every)for(let x=0;x<w;x+=every)if(g[y*w+x]<128)pts.push(x-w/2,y-h/2);
  if(pts.length<40)return 0;
  let best=0,bs=-1;const n=Math.ceil(Math.hypot(w,h)/every)+2,rows=new Float64Array(n);
  for(let a=-max;a<=max+1e-9;a+=step){const r=a*Math.PI/180,s=Math.sin(r),c=Math.cos(r);rows.fill(0);
    for(let i=0;i<pts.length;i+=2){const y=Math.round((pts[i]*s+pts[i+1]*c)/every+n/2);if(y>=0&&y<n)rows[y]++}
    let sc=0;for(let y=1;y<n;y++)sc+=(rows[y]-rows[y-1])**2;
    if(sc>bs){bs=sc;best=r}}
  return best;
}

// A screenshot rather than a photo: most of it is one flat shade (an app's background), which a photo of
// paper rarely is (its light changes across the page; a clean scan can be flat too). dark: light text on a
// dark background (dark mode), to turn round before reading. g: a small grey copy.
export function screenLook(g){
  const h=new Uint32Array(256);let sum=0;for(const x of g){const v=x<0?0:x>255?255:Math.round(x);h[v]++;sum+=v}
  let best=0,at=0;for(let i=0;i<256;i++){const s=h[i]+(i?h[i-1]:0)+(i<255?h[i+1]:0);if(s>best){best=s;at=i}}
  const n=Math.max(1,g.length),flat=best/n;let bright=0;for(let i=160;i<256;i++)bright+=h[i];bright/=n;
  // a receipt on a dark table is mostly bright paper; a dark-mode screen is mostly dark, with a little light text
  return {screen:flat>=.3,dark:at<100&&sum/n<110&&bright<.25,flat,bright};
}
// light and dark swapped
export function invert(g){for(let i=0;i<g.length;i++)g[i]=255-g[i];return g}
