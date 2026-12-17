// The More page: the home hub's tools (calendar, chores, meals, documents), each with a line on what's
// next; and a dot on the More tab when something is due today.
import {addDays, agenda, diffDays, docState} from '../engines/calendar.js';
import {liveOf} from '../engines/hub.js';
import {tr} from '../lang.js';
import {HUB} from '../state.js';
import {dueOf} from './chores.js';
import {onHub, whenText} from './hub.js';
import {tonight} from './meals.js';
import {$, today} from '../util.js';

export function renderMore(){
  const t=today();
  const next=agenda(HUB.list,t,addDays(t,60),t).find(x=>x.kind==='event');
  $('#tCal').textContent=next?tr('Next: {a}, {d}',{a:next.title,d:whenText(next.date,t).toLowerCase()}):tr('Birthdays, appointments, bills');
  const ch=liveOf(HUB.list,'chore'),due=ch.filter(c=>diffDays(t,dueOf(c))<=0).length;
  $('#tCh').textContent=due?tr.n(due,'{n} chore due','{n} chores due'):ch.length?tr('All done for today'):tr('Whose turn it is, and when');
  const m=tonight();$('#tMl').textContent=m?tr('Tonight: {a}',{a:m}):tr('Plan the week, then shop for it');
  const dc=liveOf(HUB.list,'doc'),soon=dc.filter(d=>['soon','expired'].includes(docState(d,t).state)).length;
  $('#tDc').textContent=soon?tr.n(soon,'{n} running out soon','{n} running out soon'):dc.length?tr.n(dc.length,'{n} document','{n} documents'):tr('Warranties, contracts, manuals');
  // the dot: a chore due or an event today
  $('#navMoreNew').hidden=!(due||agenda(HUB.list,t,t,t).some(x=>x.kind==='event'));
}
onHub(renderMore);
