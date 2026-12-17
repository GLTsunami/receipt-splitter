// Export engine: the expense list as a backup file and as a spreadsheet (CSV). No page access.
import {CAT, catOf, METHOD, other} from './ledger.js';

// the backup file: every entry, deleted ones too, so merging a backup also passes on deletions
export const backupOf=(entries,names,at=new Date())=>JSON.stringify({app:'receipt-splitter',v:1,exported:at.toISOString(),names,entries});

// a spreadsheet of the live entries, oldest first; nm(w) gives a person's name. A cell starting
// with = + - @ gets a ' in front, so a spreadsheet never runs it as a formula.
export function csvOf(entries,nm){
  const q=v=>{let s=String(v);if(/^[=+\-@]/.test(s)&&isNaN(+s))s="'"+s;return `"${s.replace(/"/g,'""')}"`};
  const rows=[['Date','Type','Description','Category','Amount','Paid by','Split',`${nm('a')} share`,`${nm('b')} share`]];
  for(const e of entries.filter(x=>!x.deleted).sort((x,y)=>x.date.localeCompare(y.date)))rows.push(e.type==='payment'
    ?[e.date,'Payment',`${nm(e.from)} paid ${nm(other(e.from))}`,'',e.amount,nm(e.from),'','','']
    :[e.date,'Expense',e.desc,CAT[catOf(e)].n,e.amount,nm(e.paidBy),METHOD[e.method]||'',e.owe.a,e.owe.b]);
  return '\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n');     // the mark tells Excel it is UTF-8
}
