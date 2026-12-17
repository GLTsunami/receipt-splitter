// Pictures, drawings and voice recordings in notes: making them, keeping them (on this phone, and in the
// shared list like receipt pictures: engines/pics.js, ui/pictures.js), and showing them.
import {makeImage, MEDIA_MAX} from '../engines/files.js';
import {visibleMedia} from '../engines/notes.js';
import {PICS} from '../engines/pics.js';
import {tr} from '../lang.js';
import {synced} from '../state.js';
import {loadPic, upPic} from './pictures.js';
import {$, esc, uid} from '../util.js';

const MIC='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const durText=s=>{s=Math.max(0,Math.round(s||0));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
const tell=m=>{$('#ntMsg').textContent=m};

// ----- the files -----
const urls=new Map();
async function mediaURL(id){
  if(urls.has(id))return urls.get(id);
  let b=null;try{b=await loadPic(id)}catch(e){}
  if(!b)return null;const u=URL.createObjectURL(b);urls.set(id,u);return u;
}
// pictures and players in root get their file (from this phone, else the shared list); one that isn't
// here yet says so
export function fillMedia(root){
  for(const el of root.querySelectorAll('[data-media]:not([data-asked])')){el.dataset.asked='1';
    mediaURL(el.dataset.media).then(u=>{if(u){el.src=u;el.hidden=false}else{const w=el.closest('.nmw');if(w)w.classList.add('missing')}})}
}
// a new file kept on this phone, and sent to the shared list when there is one; returns its id
async function keep(blob){
  const id='m'+uid()+uid();
  await PICS.put({id,blob,created:Date.now(),used:Date.now(),up:false,note:true});
  if(synced())upPic(id).catch(()=>{});
  return id;
}

// ----- making them -----
// (say: where to put a message; the note window's by default)
export async function imageMedia(file,say=tell){
  if(!file||!/^image\//.test(file.type)){say(tr('That file isn\'t a picture.'));return null}
  const r=await makeImage(file);if(!r){say(tr('That picture couldn\'t be read.'));return null}
  return {id:await keep(r.blob),kind:'image',type:r.blob.type,w:r.w,h:r.h};
}
export async function drawingMedia(canvas){
  const r=await makeImage(canvas);if(!r)return null;
  return {id:await keep(r.blob),kind:'drawing',type:r.blob.type,w:r.w,h:r.h};
}
export const mediaBlob=id=>loadPic(id);

// a voice recording, until Stop (or 3 minutes, or as much as can be shared); done(media) when kept
const MAXS=180;let rec=null;
export async function record(done){
  if(rec)return;tell('');
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder){tell(tr('This browser can\'t record sound.'));return}
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}
  catch(e){tell(tr('The microphone isn\'t available. Allow it for this app in the browser\'s settings, then try again.'));return}
  const type=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'';
  const mr=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),audioBitsPerSecond:24000}),chunks=[];let size=0;
  const t0=Date.now(),R={mr,stream,cancel:false};rec=R;
  const tick=()=>{const s=(Date.now()-t0)/1000;$('#ntRecT').textContent=`${durText(s)} / ${durText(MAXS)}`;if(s>=MAXS&&mr.state==='recording')mr.stop()};
  R.timer=setInterval(tick,250);tick();
  mr.ondataavailable=e=>{if(!e.data.size)return;chunks.push(e.data);size+=e.data.size;if(size>MEDIA_MAX*.95&&mr.state==='recording')mr.stop()};
  mr.onstop=async()=>{clearInterval(R.timer);stream.getTracks().forEach(t=>t.stop());rec=null;$('#ntRec').hidden=true;
    if(R.cancel){$('#ntRecS').textContent=tr('Recording cancelled');return}
    const blob=new Blob(chunks,{type:(mr.mimeType||type||'audio/webm').split(';')[0]});
    if(!blob.size){tell(tr('Nothing was recorded.'));return}
    const dur=Math.round((Date.now()-t0)/1000);$('#ntRecS').textContent=tr('Recording kept: {d}',{d:durText(dur)});
    done({id:await keep(blob),kind:'audio',type:blob.type,dur})};
  $('#ntRec').hidden=false;mr.start(1000);$('#ntRecStop').focus();
}
export const recording=()=>!!rec;
export function stopRecording(cancel){if(!rec)return;rec.cancel=!!cancel;if(rec.mr.state==='recording')rec.mr.stop()}
$('#ntRecStop').onclick=()=>stopRecording(false);
$('#ntRecX').onclick=()=>stopRecording(true);

// ----- showing them -----
const kindName=m=>m.kind==='drawing'?'the drawing':m.kind==='audio'?'the recording':'the picture';
// in the note window: pictures and drawings (tap to see them big), players for recordings
export function drawMedia(n){
  const box=$('#ntMedia'),list=visibleMedia(n),key=list.map(m=>m.id).join();box.hidden=!list.length;
  if(box.dataset.key===key)return;box.dataset.key=key;
  box.innerHTML=list.map(m=>m.kind==='audio'
    ?`<div class="ntaud nmw" data-id="${esc(m.id)}">${MIC}<audio controls preload="metadata" data-media="${esc(m.id)}" aria-label="${esc(tr('Recording, {d}',{d:durText(m.dur)}))}"></audio><span class="dur">${esc(durText(m.dur))}</span><span class="miss">${tr('Not on this phone yet')}</span><button type="button" class="x" data-rm aria-label="${esc(tr('Remove {a}',{a:tr(kindName(m))}))}">×</button></div>`
    :`<figure class="ntm nmw${m.kind==='drawing'?' drw':''}" data-id="${esc(m.id)}"><button type="button" class="ntimgb" data-see aria-label="${esc(tr(m.kind==='drawing'?'See the drawing':'See the picture'))}"><img data-media="${esc(m.id)}" alt="" hidden${m.w?` width="${m.w}" height="${m.h}"`:''}></button><span class="miss">${tr('Not on this phone yet')}</span>${m.kind==='drawing'?`<button type="button" class="ghost drawon" data-redraw>${tr('Draw on it')}</button>`:''}<button type="button" class="x" data-rm aria-label="${esc(tr('Remove {a}',{a:tr(kindName(m))}))}">×</button></figure>`).join('');
  fillMedia(box);
}
// on a card: the first picture or drawing, and a line for each recording
export function cardMedia(n){
  const list=visibleMedia(n),pic=list.find(m=>m.kind!=='audio'),aud=list.filter(m=>m.kind==='audio');
  return (pic?`<span class="nmw ncimg${pic.kind==='drawing'?' drw':''}"><img data-media="${esc(pic.id)}" alt="" hidden${pic.w?` width="${pic.w}" height="${pic.h}"`:''}></span>`:'')
    +aud.map(m=>`<span class="ncaud">${MIC}${esc(tr('Recording, {d}',{d:durText(m.dur)}))}</span>`).join('');
}
// what a note is, in a few words, when it has no text (Home)
export function mediaLine(n){
  const list=visibleMedia(n);if(!list.length)return '';
  const k=list[0];return k.kind==='audio'?tr('Recording, {d}',{d:durText(k.dur)}):tr(k.kind==='drawing'?'Drawing':'Picture');
}
