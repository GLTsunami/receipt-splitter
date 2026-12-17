// Ink engine: the maths of drawing with a finger or a mouse. No page access.
// A stroke is {color, size, erase, pts:[x,y, x,y, ...]} in the drawing's own pixels.
// a point is kept only once it is far enough from the last kept one (a finger sends many, a few
// pixels apart, that only make the line wobble)
export function addPoint(pts,x,y,min=1.5){
  const n=pts.length;if(n>=2&&Math.hypot(x-pts[n-2],y-pts[n-1])<min)return false;
  pts.push(Math.round(x*10)/10,Math.round(y*10)/10);return true;
}

// The smooth line through a stroke's points, as drawing steps: ['M',x,y] to start, ['L',x,y] for a
// lone step, ['Q',cx,cy,x,y] for a curve (through the midpoints, each point bending it). A single
// point is a dot (['D',x,y]).
export function strokePath(pts){
  const n=pts.length/2;if(!n)return [];
  if(n===1)return [['D',pts[0],pts[1]]];
  if(n===2)return [['M',pts[0],pts[1]],['L',pts[2],pts[3]]];
  const out=[['M',pts[0],pts[1]]];
  for(let i=1;i<n-1;i++){const x=pts[2*i],y=pts[2*i+1],mx=(x+pts[2*i+2])/2,my=(y+pts[2*i+3])/2;out.push(['Q',x,y,mx,my])}
  out.push(['L',pts[2*n-2],pts[2*n-1]]);
  return out;
}

// draws strokes on a 2D canvas context (an eraser stroke clears what is under it)
export function drawStrokes(c,strokes){
  for(const s of strokes){
    c.save();c.globalCompositeOperation=s.erase?'destination-out':'source-over';
    c.strokeStyle=c.fillStyle=s.color;c.lineWidth=s.size;c.lineCap=c.lineJoin='round';
    const p=strokePath(s.pts);
    if(p.length&&p[0][0]==='D'){c.beginPath();c.arc(p[0][1],p[0][2],s.size/2,0,Math.PI*2);c.fill()}
    else{c.beginPath();for(const [k,...a] of p){if(k==='M')c.moveTo(...a);else if(k==='L')c.lineTo(...a);else c.quadraticCurveTo(...a)}c.stroke()}
    c.restore();
  }
}
