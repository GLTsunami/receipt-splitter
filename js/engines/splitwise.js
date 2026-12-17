// Splitwise import engine: Splitwise's CSV export in, expense list entries out.
import {guessCat} from './ledger.js';
import {norm, r2} from '../util.js';

// ----- import from Splitwise -----
// Splitwise's "Export as spreadsheet" gives a CSV: Date, Description, Category, Cost, Currency, then one
// column per person holding what they paid minus their share (+ is owed money). Payments are in the
// "Payment" category. The last line is each person's "Total balance", used here as a check.
function csvRows(t){
  t=t.replace(/^﻿/,'');const first=t.split('\n')[0],d=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;else if(c===d){row.push(f);f=''}else if(c==='\n'){row.push(f);rows.push(row);row=[];f=''}else if(c!=='\r')f+=c}
  if(f||row.length){row.push(f);rows.push(row)}
  return rows;
}
// 1234.56, 1,234.56, 1.234,56 and 12,5 all read right
function swNum(v){let s=String(v||'').replace(/[\s ]/g,'').replace(/[^\d.,-]/g,'');if(!s)return 0;
  const c=s.lastIndexOf(','),p=s.lastIndexOf('.');
  if(c>-1&&p>-1)s=c>p?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');else if(c>-1)s=/,\d{3}$/.test(s)&&s.split(',').length>2?s.replace(/,/g,''):s.replace(',','.');
  const n=parseFloat(s);return isFinite(n)?r2(n):0}
function swDate(v){const s=String(v||'').trim();let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if(m)return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  m=s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/);if(!m)return '';
  let [a,b]=[+m[1],+m[2]];if(b>12)[a,b]=[b,a];  // day first, unless that can't be
  return a>=1&&a<=31&&b>=1&&b<=12?`${m[3]}-${String(b).padStart(2,'0')}-${String(a).padStart(2,'0')}`:''}
export function parseSplitwise(text){
  const rows=csvRows(text),hi=rows.findIndex(r=>r.length>=6&&/^date$/i.test(r[0].trim())&&/^cost$/i.test((r[3]||'').trim()));
  if(hi<0)return null;
  const people=rows[hi].slice(5).map(s=>s.trim());while(people.length&&!people.at(-1))people.pop();
  if(people.length<2)return null;
  const out={people,rows:[],total:null};
  for(const r of rows.slice(hi+1)){
    if(r.every(c=>!String(c).trim()))continue;
    const vals=people.map((_,i)=>swNum(r[5+i]));
    if(/total balance/i.test(r[1]||'')){out.total=vals;continue}
    const date=swDate(r[0]);if(!date)continue;
    out.rows.push({date,desc:String(r[1]||'').trim(),cat:String(r[2]||'').trim(),cost:swNum(r[3]),cur:String(r[4]||'').trim().toUpperCase(),vals});
  }
  return out;
}
// the same row always gets the same id, so importing the file again adds only what's new
function swId(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}
  let h2=5381;for(let i=0;i<s.length;i++)h2=(Math.imul(h2,33)^s.charCodeAt(i))>>>0;
  return 'sw'+(h>>>0).toString(36)+h2.toString(36)}
// ia, ib: the columns of the two of you
// Splitwise's own category, in English or Portuguese, when it says more than "General"
function swCat(c,desc){const t=norm(c||'');
  const k=/grocer|mercearia|supermerc/.test(t)?'groc':/dining|restaur|food|comida|refei/.test(t)?'eat':/rent|renda|electric|eletric|gas\b|water|agua|heat|tv|phone|telef|internet|insurance|seguro|utilit|servi/.test(t)?'bills'
    :/taxi|car|fuel|combust|parking|estacion|bus|train|plane|aviao|transport|bicycle|bicicleta/.test(t)?'trans':/household|casa|furniture|mobil|maintenance|manuten|pets|animais|services|clean|limpeza/.test(t)?'home'
    :/movies|cinema|music|musica|game|jogo|sport|desporto|entertain|entreten|liquor|bebida|hotel|travel|viag/.test(t)?'fun':/medical|medic|saude|health|farm/.test(t)?'health':'';
  return k||guessCat(desc)}
// untitled: the description for an expense the file gives none (in the app's language)
export function swEntries(P,ia,ib,untitled='Splitwise expense'){
  const seen=new Map(),res={list:[],others:0,none:0,bal:0},now=Date.now();
  P.rows.forEach((r,k)=>{
    const va=r2(r.vals[ia]),vb=r2(r.vals[ib]);
    if(Math.abs(va)<.005&&Math.abs(vb)<.005){res.none++;return}           // nothing passes between you
    if(Math.abs(va+vb)>.015){res.others++;return}                          // someone else in the group is involved
    const key=[r.date,r.desc,r.cost,va].join('|'),n=(seen.get(key)||0)+1;seen.set(key,n);
    const base={id:swId(key+'#'+n),created:now-k,updated:now,date:r.date,deleted:false};
    let e;
    // Splitwise payments, and debts paid back that were entered as an expense all on one side
    // ("Pagamento dívida" for the whole amount): money passing between you, not spending
    const repay=Math.abs(Math.abs(va)-r.cost)<.01&&/\b(pagamento|payment|paid back|reembolso|devolu|d[ií]vida|debt|settle)/i.test(r.desc);
    if(/^payment$/i.test(r.cat)||repay)e={...base,type:'payment',amount:Math.abs(va),from:va>0?'a':'b'};
    else{const paidBy=va>0?'a':'b',owed=Math.abs(va);let amount=r.cost>0?r.cost:owed,own=r2(amount-owed);if(own<0){amount=owed;own=0}
      const owe=paidBy==='a'?{a:own,b:owed}:{a:owed,b:own};
      e={...base,type:'expense',desc:(r.desc||untitled).slice(0,60),amount:r2(amount),paidBy,method:'exact',owe,val:{a:owe.a,b:owe.b},cat:swCat(r.cat,r.desc)}}
    res.bal+=va;res.list.push(e);
  });
  res.bal=r2(res.bal);return res;
}
