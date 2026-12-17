// The calendar event window: a new event, or changing or deleting one.
import {tr} from '../lang.js';
import {nm} from '../state.js';
import {addRecord, backdropCloses, editRecord, hubById, options, removeRecord} from './hub.js';
import {$, today} from '../util.js';

const dlg=$('#ev');let cur=null;
export function openEvent(id,day){
  cur=id?hubById(id):null;
  $('#evH').textContent=cur?tr('Event'):tr('New event');
  $('#evT').value=cur?cur.title:'';$('#evD').value=cur?cur.date:(day||today());$('#evTm').value=cur?cur.time:'';
  options($('#evR'),[['',tr('Doesn\'t repeat')],['day',tr('Every day')],['week',tr('Every week')],['month',tr('Every month')],['year',tr('Every year')]],cur?cur.repeat:'');
  options($('#evW'),[['',tr('Both of us')],['a',nm('a')],['b',nm('b')]],cur?cur.who:'');
  options($('#evRm'),[['',tr('No reminder')],['at',tr('At the time')],['10m',tr('10 minutes before')],['1h',tr('1 hour before')],['1d',tr('The day before')]],cur?cur.remind:'');
  $('#evN').value=cur?cur.note:'';$('#evE').textContent='';$('#evDel').hidden=!cur;
  dlg.showModal();if(!cur)$('#evT').focus();
}
$('#evS').onclick=()=>{
  const f={title:$('#evT').value.trim(),date:$('#evD').value,time:$('#evTm').value,repeat:$('#evR').value,who:$('#evW').value,remind:$('#evRm').value,note:$('#evN').value};
  if(!f.title||!f.date){$('#evE').textContent=tr('Give it a name and a day.');($('#evT').value.trim()?$('#evD'):$('#evT')).focus();return}
  if(cur)editRecord(hubById(cur.id)||cur,f);else addRecord('event',f);
  dlg.close();
};
$('#evDel').onclick=()=>{const r=cur&&hubById(cur.id);dlg.close();if(r)removeRecord(r)};
$('#evC').onclick=()=>dlg.close();
backdropCloses(dlg);
