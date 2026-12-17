// Export engine: the expense list as a backup file and as a spreadsheet (CSV). No page access.
import {translator} from './i18n.js';
import {CAT, catOf, METHOD, other} from './ledger.js';

const EN=translator(null);

// the backup file: every entry, note and hub thing (calendar, chores, meals, documents), deleted ones too, so merging a backup also passes on deletions
export const backupOf=(entries,names,at=new Date(),notes=[],hub=[])=>JSON.stringify({app:'receipt-splitter',v:1,exported:at.toISOString(),names,entries,notes,hub});

// a spreadsheet of the live entries, oldest first; nm(w) gives a person's name, tr translates (see
// engines/i18n.js; English when left out). A cell starting
// with = + - @ gets a ' in front, so a spreadsheet never runs it as a formula.
export function csvOf(entries,nm,tr=EN){
  const q=v=>{let s=String(v);if(/^[=+\-@]/.test(s)&&isNaN(+s))s="'"+s;return `"${s.replace(/"/g,'""')}"`};
  const rows=[[tr('Date'),tr('Type'),tr('Description'),tr('Category'),tr('Amount'),tr('Paid by'),tr('Split'),tr('{a}\'s share',{a:nm('a')}),tr('{a}\'s share',{a:nm('b')})]];
  for(const e of entries.filter(x=>!x.deleted).sort((x,y)=>x.date.localeCompare(y.date)))rows.push(e.type==='payment'
    ?[e.date,tr('Payment'),tr('{a} paid {b}',{a:nm(e.from),b:nm(other(e.from))}),'',e.amount,nm(e.from),'','','']
    :[e.date,tr('Expense'),e.desc,tr(CAT[catOf(e)].n),e.amount,nm(e.paidBy),METHOD[e.method]?tr(METHOD[e.method]):'',e.owe.a,e.owe.b]);
  return '\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n');     // the mark tells Excel it is UTF-8
}
