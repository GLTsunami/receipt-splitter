// Messages: the toast at the bottom, the error line and the busy panel while a receipt is read.
import {tr} from '../lang.js';
import {$, calm} from '../util.js';

let tt;
let toastFn=null;
// toast(message, action?, label?): the action is a button on it (Undo unless labelled)
export function toast(msg,act,label){$('#toastT').textContent=msg;toastFn=typeof act==='function'?act:null;$('#toastU').textContent=label||tr('Undo');$('#toastU').hidden=!toastFn;$('#toast').classList.add('on');clearTimeout(tt);tt=setTimeout(hideToast,6000)}
export function hideToast(){$('#toast').classList.remove('on')}
$('#toastU').onclick=()=>{const f=toastFn;hideToast();f&&f()};
export function showErr(m){const e=$('#err');e.textContent=m;e.classList.toggle('on',!!m)}
// busy(on, title, detail, progress 0–1 or none for "working", step 0 open / 1 read text / 2 find items)
let busyT0=0,busyTm=null;
export function busy(on,t,s,p,step){
  const b=$('#busy'),was=b.classList.contains('on');
  b.classList.toggle('on',on);$('#rc').hidden=on;$('#pick').disabled=$('#manual').disabled=on;
  // nothing to save while a receipt is half read; put the buttons back as they were after
  if(on&&!was)b._sv=[$('#saveExp').disabled,$('#mSave').disabled];
  if(on)$('#saveExp').disabled=$('#mSave').disabled=true;else if(was&&b._sv)[$('#saveExp').disabled,$('#mSave').disabled]=b._sv;
  if(t)$('#busyT').textContent=t;$('#busyS').textContent=s||'';
  $('#busyP').parentNode.classList.toggle('ind',p==null);$('#busyP').style.width=p==null?'':(p*100)+'%';
  if(step!=null)[...$('#busyN').children].forEach((li,k)=>{li.className=k<step?'done':k===step?'on':''});
  clearInterval(busyTm);
  if(on){
    if(!was){busyT0=Date.now();$('#busyW').textContent='';
      const r=b.getBoundingClientRect();if(r.top>innerHeight-60||r.bottom<60)b.scrollIntoView({block:'center',behavior:calm()?'auto':'smooth'})}
    // reassure when it takes a while
    const tick=()=>{const sec=(Date.now()-busyT0)/1000;$('#busyW').textContent=sec>25?tr('Still working. A long or blurry photo can take up to a minute.'):sec>4?tr('This can take a little while. It is all read on this device, nothing is uploaded.'):''};
    tick();busyTm=setInterval(tick,1000);
  }
}
