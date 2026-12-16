// Split engine: who pays what for a receipt. No page or storage access.
import {r2} from '../util.js';

// the split of receipt R with settings o (pct, savings, basis)
export function calc(R,o){
  const p=o.pct/100;let A=0,B=0,gross=0,sav=0,na=0,nb=0,ns=0;
  // nothing left to split: no items means nothing is owed, whatever the receipt's total said
  if(!R.items.length)return {gross:0,sav:0,total:0,a:0,b:0,na:0,nb:0,ns:0,cost:0,paid:R.total!=null?r2(R.total):null,usePaid:false,empty:true};
  for(const it of R.items){
    const net=it.price-(o.savings?it.discount:0);gross+=it.price;sav+=it.discount;
    if(it.who==='a'){A+=net;na++}else if(it.who==='b'){B+=net;nb++}else{A+=net*p;B+=net*(1-p);ns++}
  }
  const sum=A+B,adj=R.adjustments.filter(x=>x.on).reduce((s,x)=>s+x.amount,0);
  const cost=r2(sum-adj),paid=R.total!=null?r2(R.total):null,usePaid=o.basis!=='cost'&&paid!=null;
  const total=usePaid?paid:cost,a=sum?r2(usePaid?total*A/sum:A-adj*A/sum):0,b=r2(total-a);
  return {gross:r2(gross),sav:r2(sav),total,a,b,na,nb,ns,cost,paid,usePaid};
}
