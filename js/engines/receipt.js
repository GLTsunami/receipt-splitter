// Receipt reader engine: text in (from a PDF or a photo), receipt out. No page or storage access.
import {applyATQR} from './atqr.js';
import {norm, pnum, r2, title, uid} from '../util.js';

// ---------- receipt parser (works on PDF text and on OCR text) ----------
const PRICE=/(-?\d{1,4}[.,]\d{2})\s*€?\s*$/;
const QTY=/^(\d+(?:[.,]\d+)?)\s*(?:KG|UN|L)?\s*[X×x]\s*(\d+[.,]\d{2,3})(?:\s*(?:EUR|€)?\s*\/\s*\S+)?\s+(-?\d+[.,]\d{2})\s*€?$/i;
const DISC=/^(POUPAN|DESCONTO|DESC\.|PROMO|OFERTA|REDU[CÇ]|CUP[AÃ]O|VANTAGEM|ACU[MN]UL[AO]|SUPER PRE)/i;     // ACUNULA: a photo's ACUMULA
// the VAT mark before an item, (A) or 23%, and the product code some print after it ("23% 4781151 CEREAIS")
const TAX=/^(?:[(\[{][A-Za-z0-9]{1,2}[)\]}]|NS|\d{1,2}\s?%)\s+(?:\d{5,8}\s+)?/;
function clean(l){return l.replace(/(\d)\s*[,.]\s+(\d{2})(?!\d)/g,'$1,$2').replace(/\s+/g,' ').trim()}
// Three readers: one tuned to Continente-style till receipts, one to delivery and online orders
// ("1 Name €9.99" lines, an item subtotal, then fees and discounts), and a general one for any other
// receipt or invoice. Each reads the text; the one whose items add up to the receipt's own subtotal
// or total wins (the first in that order when they agree).
// marks a photo leaves at a line's ends, from the paper's edge or the table under it: "| 8,478 8,98 6%",
// "4,83 ;", "4,29 9", "3,96 é", "Bife de Frango '". A tax code after an amount (A, (B), 23%) stays.
export const tidyLine=l=>l.replace(/^[|!¡“”"'*+—–;:,.\\/]+\s*(?=\S)/,'')
  .replace(/(\d[.,]\d{2}(?:\s*(?:€|EUR|[A-ZÀ-Ý]|\([A-Z0-9]{1,2}\)|\d{1,2}\s*%))?)(?:\s+(?:[^\s\w€%()-]{1,3}|[a-zà-ÿ]|\d))+\s*$/,'$1')
  .replace(/(\p{L}[\p{L}\d.)]*)(?:\s+[^\s\p{L}\d€%()]{1,3})+\s*$/u,'$1');      // and after a name ("Bife de Frango '")
// A screenshot's small amounts can lose their comma ("Service fee 181 €"): when the receipt's other amounts
// all have their cents, a bare amount of three or four figures before € is put back as euros and cents.
// (Also two other misreads of thin type, below.)
export function restoreCents(text){
  // two misreads of a screenshot's thin type: a 7 read as a slash among the cents ("2,/9A" for 2,79), and a
  // quantity line run together ("2Xx3,79" for 2 x 3,79)
  let L=String(text).split('\n').map(l=>l.replace(/(\d[.,])\/(\d)/g,'$17$2').replace(/^(\d{1,2})\s*[xX×]{1,2}\s*(\d{1,4}[.,]\d{2})$/,'$1 x $2'));
  const cents=L.filter(l=>/\d[.,]\d{2}\s*(?:€|EUR)\s*$/.test(l)).length,bare=L.filter(l=>/(?:^|\s)-?\d{3,4}\s*€\s*$/.test(l)).length;
  if(cents>=3&&bare<=cents)L=L.map(l=>l.replace(/(^|\s)([-−]?)(\d{1,2})(\d{2})\s*€\s*$/,(m,a,s,e,c)=>`${a}${s}${e},${c} €`));
  // the same on a till receipt whose prices end in a tax letter ("QUEIJO 249 A" for 2,49 A)
  const taxed=L.filter(l=>/\d[.,]\d{2}\s?[A-EÀ]\s*$/.test(l)).length;
  if(taxed>=2)L=L.map(l=>/\p{L}{3}/u.test(l)?l.replace(/(\s)(\d{1,2})(\d{2})(\s?[A-EÀ])\s*$/,'$1$2,$3$4'):l);
  return L.join('\n');
}
// A price with a stray figure ("MANTEIGA 2,719 A" for 2,79): read with its first two decimals, and the three
// ways it could be kept (dropping each figure) so the receipt's arithmetic can choose (see fixDigits).
// Only on a till receipt's item line, which ends in a tax letter: never a weight or a bill's 0,001 €.
export function strayFigures(text){
  const alts=[];
  const out=String(text).split('\n').map(l=>/total|pagar|troco|multibanco|visa|cart[ãa]o|numer[áa]rio|mb ?way/i.test(l)?l:l.replace(/(^|\s)(\d{1,3}),(\d)(\d)(\d)(\s?(?!EUR\b)[A-EÀ][A-Z€»*'.]{0,2})\s*$/,(m,a,i,d1,d2,d3,t)=>{
    alts.push({at:l.slice(0,l.length-m.length).trim(),c:[...new Set([`${i}.${d1}${d2}`,`${i}.${d1}${d3}`,`${i}.${d2}${d3}`])].map(Number)});return `${a}${i},${d1}${d2}${t}`})).join('\n');
  return {text:out,alts};
}
export function parseReceipt(text){
  text=restoreCents(String(text).split('\n').map(tidyLine).join('\n'));
  // a utility bill (electricity, gas, water, phone): its invoices' totals, when they add up to what is due
  const bill=parseBill(text);if(bill)return bill;
  const sf=strayFigures(text);text=sf.text;
  let best=null,bs=-Infinity;
  const all=[];
  for(const f of [parseShop,parseOnline,parseGeneric]){let R;try{R=f(text)}catch(e){continue}useAlts(R,sf.alts);all.push(R);const s=rscore(R);if(s>bs){best=R;bs=s}}
  if(!best)return parseShop(text);
  for(const o of all){if(!best.store&&o.store)best.store=o.store;if(!best.date&&o.date)best.date=o.date}   // what the winner missed
  return best;
}
// A price read with a stray figure: each reading keeps the other ways it could be read with its item, and takes
// the one that makes it add up to its subtotal or total when exactly one does (else fixDigits looks again).
function useAlts(R,alts){
  if(!alts.length)return;
  for(const a of alts){const at=norm(a.at);const it=R.items.find(i=>!i.alts&&at.includes(norm(i.label||i.name).trim()));if(it)it.alts=a.c}
  const c=v=>Math.round(v*100),net=R.items.reduce((s,i)=>s+c(i.price-(i.discount||0)),0),adj=c(R.adjustments.filter(a=>a.on).reduce((s,a)=>s+a.amount,0));
  const T=[R.subtotal,R.total!=null?R.total/1+adj/100:null].filter(t=>t!=null).map(c);if(!T.length||T.includes(net))return;
  const hits=[];for(const it of R.items)for(const v of it.alts||[])if(T.includes(net-c(it.price)+c(v)))hits.push([it,v]);
  if(hits.length===1){const [it,v]=hits[0];it.fixed=it.price;it.price=v}
}
// how good a reading looks: whether the items add up to the receipt's own subtotal or total, how clean
// their names are, how many there are
function rscore(R){
  if(!R.items.length)return -1;
  const sum=R.items.reduce((s,i)=>s+i.price,0),net=R.items.reduce((s,i)=>s+i.price-i.discount,0),adj=R.adjustments.filter(a=>a.on).reduce((s,a)=>s+a.amount,0);
  const near=(a,b)=>b!=null&&Math.abs(a-b)<.015;
  let s=Math.min(R.items.length,30)/30;
  if(near(sum,R.subtotal)||near(net,R.subtotal))s+=100;
  else if(near(net-adj,R.total)||near(net,R.total)||near(sum,R.total))s+=90;
  else if(R.subtotal!=null||R.total!=null){const t=R.subtotal!=null?R.subtotal:R.total;s+=Math.max(0,20-20*Math.abs(net-t)/Math.max(t,1))}
  if(R.total!=null)s+=2;
  if(R.total!=null&&near(net-adj,R.total))s+=10;                  // the whole bill reconciles
  // clean names beat names with prices, quantities or currency left in them
  const good=R.items.filter(i=>{const l=String(i.label||'');return !/\d[.,]\d{2}|€|%|^\d+\s*[x×]\s|\s[x×]\s?\d+$/i.test(l)&&/\p{L}{3}/u.test(l.replace(/\b(kg|un|x)\b/gi,''))}).length;
  s+=8*good/R.items.length;
  return s;
}

// ----- utility bills -----
// A Portuguese utility bill (EDP, Galp, Endesa, Goldenergy, Iberdrola, water, MEO, NOS, Vodafone...) isn't a list of
// things bought: its pages are meter readings, tariffs and taxes. What matters is what is due ("Quanto tenho a
// pagar?", "Total a pagar", "Valor a pagar"), and the invoices it is made of ("Eletricidade · Fatura nº … Valor:
// 51,05 €", "Contribuição Audiovisual · … Valor: 3,02 €"), named by the line above each. Read as a bill only when
// those invoices add up to what is due (or, with one invoice or none, when the bill says what is due).
const BILL_CO=[['EDP',/\bedp\b/i],['Galp',/\bgalp\b/i],['Endesa',/\bendesa\b/i],['Goldenergy',/goldenergy/i],['Iberdrola',/iberdrola/i],['Repsol',/\brepsol\b/i],
  ['SU Eletricidade',/su eletricidade/i],['Plenitude',/plenitude/i],['EPAL',/\bepal\b/i],['MEO',/\bmeo\b/i],['NOS',/\bNOS\b/],['Vodafone',/vodafone/i],['DIGI',/\bdigi\b/i]];
function parseBill(text){
  const L=text.split(/\r?\n/).map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean);
  const co=BILL_CO.find(([,re])=>re.test(text));
  const utility=/\b(eletricidade|electricidade|g[áa]s natural|kwh|m3|leituras?|contador|pot[êe]ncia contratada|tarif[áa]rio|mensalidade|per[íi]odo de fatura[çc][ãa]o)\b/i.test(text);
  if(!utility)return null;          // a shop receipt that names a brand (a Vodafone top-up) isn't a bill
  const amt=s=>{const m=s.match(/(-?\d{1,4}(?:[.\s]\d{3})*,\d{2})\s*€|€\s*(-?\d{1,4}(?:[.\s]\d{3})*,\d{2})/);return m?pnum((m[1]||m[2]).replace(/[.\s](?=\d{3})/g,'')):null};
  // what is due: the amount on the line after "a pagar?", or on the same line
  let due=null;
  for(let i=0;i<L.length&&due==null;i++)if(/(quanto tenho a pagar|total a pagar|valor a pagar|montante a pagar|a pagar\s*:|^a pagar\s*\??$)/i.test(L[i])){      // ("Quanto tenho" and "a pagar?" can be two lines)
    for(const l of [L[i],...L.slice(i+1,i+5)]){const a=amt(l);if(a!=null&&a>0&&/^[-\d\s.,€]+$/.test(l.replace(/^.*?(?=-?\d)/,'').trim())||a!=null&&a>0&&l===L[i]){due=a;break}}}
  // the invoices it is made of
  const inv=[];
  // (on a narrow page the invoice line wraps: its "Valor:" on the next line)
  L.forEach((l,i)=>{if(!/fatura\s*n\.?\s*[ºo°]?/i.test(l))return;const V=/\bvalor:?\s*(-?\d{1,4}(?:[.\s]\d{3})*,\d{2})\s*[^\d\s€]{0,2}\s*€/i,nx=L[i+1]&&!/fatura\s*n/i.test(L[i+1])?L[i+1]:'';
    const m=l.match(V)||nx.match(V)||(/\bvalor\b/i.test(l+' '+nx)?[null,null]:null);if(!m)return;      // "Valor: 3,0? €": known to be there, not what
    let name='';for(let k=i-1;k>=Math.max(0,i-3);k--){const c=L[k];if(/^\p{L}[\p{L} .,'’()-]{2,59}$/u.test(c)&&!/^\d|de \d/.test(c)){name=c;break}}
    inv.push({name:name||'Fatura',amount:m[1]==null?null:pnum(m[1].replace(/[.\s](?=\d{3})/g,''))})});
  // one invoice unreadable: it is what is due less the others
  const lost=inv.filter(x=>x.amount==null);
  if(lost.length===1&&due!=null){const rest=r2(inv.reduce((s,x)=>s+(x.amount||0),0)),v=r2(due-rest);if(v>0)lost[0].amount=v}
  if(inv.some(x=>x.amount==null))inv.length=0;
  const sum=r2(inv.reduce((s,x)=>s+x.amount,0)),near=(a,b)=>a!=null&&b!=null&&Math.abs(a-b)<.015;
  let items;
  if(inv.length&&(near(sum,due)||(due==null&&inv.length>1)))items=inv;
  else if(due!=null&&inv.length<=1)items=[{name:inv.length?inv[0].name:co?co[0]:'Fatura',amount:due}];
  else return null;
  const total=due!=null?due:sum;
  const R={store:co?co[0]:'',date:textDate(L.filter(l=>/emitid|data|de: \d|^\d{1,2} de /i.test(l)).concat(L)),currency:'EUR',subtotal:total,total,
    items:items.map(x=>({id:uid(),name:x.name,label:x.name.slice(0,120),qty:1,price:r2(x.amount),discount:0,who:'s'})),adjustments:[],raw:text.trim(),bill:true};
  return R;
}

// ----- the general reader -----
// an amount at the end of a line: 1.234,56  1,234.56  12,50 €  €12.50  -3,40  3,40-  $9.99  £4.00, maybe followed by a tax code
// (A, (B), 23%; a screenshot may set the letter right against it: "1,15A"); a photo may add a stray mark to the
// code ("C€", "À") or read % as X
const GCUR='(?:€|EUR|\\$|USD|£|GBP)';
const GAMT=new RegExp(`(?<![\\d.,])((?:[-−–]\\s*)?${GCUR}?\\s*(?:[-−–]\\s*)?\\d{1,3}(?:[ .,\\u00a0\\u202f]\\d{3})*[.,]\\d{2}(?:\\s*${GCUR})?(?:\\s*[-−–])?)(?:\\s*[A-ZÀ-Ý][A-Z€»*'.]{0,2}|\\s+\\([A-Z0-9]{1,2}\\)|\\s+\\d{1,2}(?:[.,]\\d{1,2})?\\s*[%X])?\\s*$`);
function gnum(s){const neg=/[-−–]/.test(s),t=s.replace(/[^\d.,]/g,''),k=Math.max(t.lastIndexOf(','),t.lastIndexOf('.'));
  const v=parseFloat(t.slice(0,k).replace(/[.,]/g,'')+'.'+t.slice(k+1));return isFinite(v)?r2(neg?-v:v):null}
const G_SUB=/\b(s[uv][bs8]\s*-?\s*t[o0]tal|soma|net total|items? (?:sub)?total|total (?:dos|de) (?:artigos|itens|produtos)|total liquido|total sem iva|total s\/ ?iva|valor liquido)\b/;
const G_TOT=/\b(total|a pagar|amount due|balance due|to pay|importe|montante)\b/;
const G_TAX=/\b(iva|vat|tax|taxes|imposto|incidencia|base tributavel|base de incidencia|tva|mwst)\b|^\d{1,2}(?:[.,]\d+)?\s*%/;
const G_DISC=/\b(desconto|descontos|discount|promo|promocao|promotion|poupanca|poupou|savings?|oferta|cupao|cupom|coupon|voucher|benefit|beneficio|reducao|rebate|vantagem)\b/;
const G_FEE=/\b(portes|envio|shipping|entrega|delivery|taxa|fee|servico|service|gorjeta|tip|embalagem|bag|saco|deposito|deposit|couvert|handling)\b/;
const G_PAY=/\b(pago|paid|pagamento|payment|multibanco|cartao|card|visa|mastercard|amex|mb ?way|numerario|cash|dinheiro|troco|change|paypal|recebido|tendered|apple pay|google pay|saldo)\b/;
const G_JUNK=/\b(nif|nipc|contribuinte|vat no|tel|telef|telefone|phone|fax|e-?mail|www|http|atcud|iban|swift|bic|entidade|referencia|codigo postal|n\.? ?de cliente|cliente n|pontos|points|acumulad)\b/;
function parseGeneric(text){
  // a photo may read a space into an amount ("0, 80"): put it back together
  const L=text.split(/\r?\n/).map(l=>l.replace(/[\s  ]+/g,' ').replace(/(\d)([.,]) (\d{2})(?!\d)/g,'$1$2$3').trim()).filter(Boolean);
  const cur=(text.match(/€|EUR/g)||[]).length>=(text.match(/\$|USD/g)||[]).length?((text.match(/€|EUR/g)||[]).length>=(text.match(/£|GBP/g)||[]).length?'EUR':'GBP'):'USD';
  const R={store:'',date:textDate(L),currency:cur,subtotal:null,total:null,items:[],adjustments:[],raw:text.trim()};
  if(cur==='USD'){const m=text.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\b/);if(m&&+m[1]<=12&&R.date===`${m[3]}-${m[2]}-${m[1]}`)R.date=`${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`}   // US dates: month first
  // the store: the first short name-like line at the top ("WORTEN - Equipamentos…" gives Worten, "Amazon.com order #1" Amazon.com)
  for(const l of L.slice(0,6)){
    const c=l.split(/\s+[-–|]\s+|,|\s+(?:order|encomenda|pedido)\b|\s+#/i)[0].trim();
    if(/^\p{L}[\p{L}\d .&'’()]{1,40}$/u.test(c)&&!G_JUNK.test(norm(c))&&!textDate([c])&&!/^(fatura|factura|invoice|recibo|receipt|talao|venda|items?|artigos?|descri|qtd|qty|price|preco|data|date|mesa|obrigad|thank|cliente|customer|morada|address)/.test(norm(c))){
      R.store=c===c.toUpperCase()?title(c):c;break}
  }
  const C=[];let pending=null,pendAt=-9;
  L.forEach((l,i)=>{
    const m=l.match(GAMT);
    if(!m){if(/\p{L}{3}/u.test(l)&&!G_JUNK.test(norm(l))&&!/:$/.test(l)){pending=l;pendAt=i}return}
    const amt=gnum(m[1]);if(amt==null)return;
    let name=l.slice(0,m.index).trim();
    // numbers left of the amount: "2 x 1,99", "2 1,99 23%" (a table's quantity and unit price)
    let qty=1;const qx=name.match(/(\d+(?:[.,]\d+)?)\s*(?:un|uni|und|kg|l|pcs?)?\s*[x×*]\s*\d+[.,]\d{2,3}/i);
    if(qx)qty=pnum(qx[1]);
    const tail=name.match(/(?:\s+(?:[x×*]|[-−]?\d+(?:[.,]\d+)?\s*(?:%|un|uni|kg|l)?|€|EUR|\([A-Z0-9]{1,2}\)))+$/i);
    if(tail&&/\d[.,]\d{2}|[x×*]/.test(tail[0])){
      if(!qx){const nums=tail[0].trim().split(/\s+/).filter(t=>/^\d+$/.test(t)).map(Number);const q=nums.find(q=>q>1&&q<100);if(q)qty=q}
      name=name.slice(0,tail.index).trim()}
    if(!amt&&!/\p{L}{2}/u.test(name))return;
    // only figures (and units): they belong to the line above, e.g. a weighed item "0,856 kg x 1,29 €/kg",
    // or a table's "quantity, unit price, VAT rate, total" under the item's name ("0,692 6,98 6% 4,83").
    // Not a VAT summary: that line starts with the rate ("6% 0,74 12,34 13,08"), or sits under a VAT heading.
    if(!/\p{L}{2}/u.test(name.replace(/\b(kg|un|uni|und|lt?|x|eur|gr?|ml|cl)\b|€\/?\p{L}*/giu,''))){
      if(pending&&pendAt===i-1&&!/^[-−]?\d{1,2}(?:[.,]\d+)?\s*%/.test(l)&&!G_TAX.test(norm(pending))){
        const fq=name.match(/^(\d{1,3})(?:\s|$)/);if(fq&&+fq[1]>1&&qty===1)qty=+fq[1];      // a whole number first: how many
        name=pending;pending=null}else return}
    const t=norm(name+' '+(m[0].match(/%/)?'%':''));
    let kind='item';
    const notTot=/^total (?:de |do |da |dos |das )?(iva|vat|tax|desconto|poupanca|pontos|points|items?|artigos|savings?|quantidade|qty)/.test(t)||/\b(pontos|points|poupado|saved|poupou)\b/.test(t);
    if(G_SUB.test(t))kind='sub';
    else if(/^(grand |order |invoice |valor |montante )?total\b/.test(t)&&!notTot)kind='total';
    else if(G_TOT.test(t)&&!G_DISC.test(t)&&!G_TAX.test(t)&&!notTot&&!/\b(items?|artigos)\b/.test(t))kind='total';
    else if(G_PAY.test(t))kind='pay';
    else if(G_TAX.test(t))kind='tax';
    else if(G_DISC.test(t)||amt<0)kind='disc';
    else if(G_JUNK.test(t)||/^(data|date|hora|time|n\.?º|no\.?|order|encomenda|pedido|fatura|invoice)\b/.test(t))kind='junk';
    else if(G_FEE.test(t))kind='fee';
    if(kind==='item'){
      const lq=name.match(/^(\d{1,2})\s*(?:[x×]|of:?)?\s+(?=\p{L})/u);if(lq&&qty===1){qty=+lq[1];name=name.slice(lq[0].length)}
      const rq=name.match(/\s+[x×]\s?(\d{1,2})$/i);if(rq){if(qty===1)qty=+rq[1];name=name.slice(0,rq.index)}
      name=name.replace(/^\d{5,}\s+/,'').replace(/\s*\([A-Z0-9]{1,2}\)\s*$/,'');
      if(name.split(' ').length>=3)name=name.replace(/\s[A-E]$/,'');      // a tax-rate letter after the name
      name=name.trim();if(/\p{Lu}{3}/u.test(name)&&name===name.toUpperCase())name=title(name)}
    if(!amt&&kind!=='total'&&kind!=='sub')return;
    C.push({i,kind,amt,name,qty});pending=null;
  });
  // where the items end: the first subtotal (or total) after the first item; anything after the
  // total itself (payment, change, tax summaries, points) is ignored
  const fi=C.findIndex(c=>c.kind==='item'||c.kind==='fee');
  const tots=C.filter(c=>c.kind==='total'),subs=C.filter(c=>c.kind==='sub');
  if(tots.length)R.total=Math.max(...tots.map(c=>Math.abs(c.amt)));
  if(subs.length)R.subtotal=Math.abs(subs[0].amt);
  const after=x=>fi>=0&&C.indexOf(x)>fi;
  const cutC=subs.find(after)||tots.find(after),cut=cutC?C.indexOf(cutC):C.length;
  const endC=tots.find(after),end=endC?C.indexOf(endC):C.length;
  let last=null;const run=[];
  C.forEach((c,k)=>{
    if(k<cut){
      if(c.kind==='item'||c.kind==='fee'){last={id:uid(),name:c.name,label:c.name.slice(0,120),qty:c.qty,price:r2(c.amt),discount:0,who:'s'};run.push(last)}
      else if(c.kind==='disc'&&last&&k>0&&C[k-1]&&(C[k-1].kind==='item'||C[k-1].kind==='disc'))last.discount=r2(last.discount+Math.abs(c.amt));
      else if(c.kind==='disc')R.adjustments.push({label:c.name.slice(0,60),amount:r2(Math.abs(c.amt)),kind:'discount',on:true});
    }else if(k>cut&&k<(end>cut?end:C.length)){
      if(c.kind==='disc')R.adjustments.push({label:c.name.slice(0,60),amount:r2(Math.abs(c.amt)),kind:'discount',on:true});
      else if(c.kind==='fee'||c.kind==='item')R.adjustments.push({label:c.name.slice(0,60),amount:r2(-Math.abs(c.amt)),kind:'fee',on:true,_t:c.kind});
      else if(c.kind==='tax')R.adjustments.push({label:c.name.slice(0,60),amount:r2(-Math.abs(c.amt)),kind:'fee',on:true,_t:'tax'});
    }
  });
  // a total whose word was misread ("otalL 13,08") comes out as one more item: an item that equals all the
  // items above it, when it still looks like "total" or a payment line paid that amount, is the total
  for(let k=2;k<run.length;k++){const above=r2(run.slice(0,k).reduce((s,i)=>s+i.price-i.discount,0)),it=run[k];
    if(Math.abs(it.price-above)<.015&&(/^t?[o0]ta[l1i]/.test(norm(it.name).replace(/[^a-z0-9]/g,''))||C.some(c=>c.kind==='pay'&&Math.abs(Math.abs(c.amt)-above)<.015))){
      if(R.total==null)R.total=it.price;run.length=k;break}}
  R.items=run;
  // no total could be read (a photo misread "13,08" as "13,068"): what was paid is the total, when the
  // items add up to it exactly (a cash line, "Numerário 20,00", doesn't)
  if(R.total==null&&run.length){const sum=r2(run.reduce((s,i)=>s+i.price-i.discount,0)),paid=C.find(c=>c.kind==='pay'&&Math.abs(Math.abs(c.amt)-sum)<.015);if(paid)R.total=Math.abs(paid.amt)}
  // keep only the extras that make the bill add up (prices with tax included list the tax just for information)
  const near=(a,b)=>Math.abs(a-b)<.015,net=run.reduce((s,i)=>s+i.price-i.discount,0),base=R.subtotal!=null?R.subtotal:net;
  if(R.total!=null){
    const sumA=list=>list.reduce((s,a)=>s+a.amount,0),all=R.adjustments,noTax=all.filter(a=>a._t!=='tax'),onlyDisc=all.filter(a=>a.kind==='discount');
    const pick=[all,noTax,onlyDisc,[]].find(l=>near(base-sumA(l),R.total));
    if(pick)R.adjustments=pick;
    // items that don't add up: look for the run of lines that does (a stray number above or below)
    const target=R.subtotal!=null?R.subtotal:R.total+sumA(R.adjustments);
    if(!near(net,target)&&run.length>1){
      let bestRun=null;
      for(let a=0;a<run.length;a++){let s=0;for(let b=a;b<run.length;b++){s+=run[b].price-run[b].discount;if(near(s,target)&&(!bestRun||b-a>bestRun[1]-bestRun[0]))bestRun=[a,b]}}
      if(bestRun)R.items=run.slice(bestRun[0],bestRun[1]+1);
    }
  }
  for(const a of R.adjustments)delete a._t;
  return R;
}
const MON={jan:1,feb:2,fev:2,mar:3,apr:4,abr:4,may:5,mai:5,jun:6,jul:7,aug:8,ago:8,sep:9,set:9,oct:10,out:10,nov:11,dec:12,dez:12};
// "Dec 15, 2026", "15 Dec 2026", "04 Aug, 2026", "15 de dezembro de 2026", "15/12/2026"
function textDate(L){
  for(const l of L){let m=l.match(/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})\b/);
    if(m&&MON[m[1].toLowerCase()])return `${m[3]}-${String(MON[m[1].toLowerCase()]).padStart(2,'0')}-${m[2].padStart(2,'0')}`;
    m=l.match(/\b(\d{1,2})\.?\s+(?:de\s+)?([A-Za-z]{3})[a-zç]*\.?,?\s+(?:de\s+)?(20\d{2})\b/i);
    if(m&&MON[m[2].toLowerCase()])return `${m[3]}-${String(MON[m[2].toLowerCase()]).padStart(2,'0')}-${m[1].padStart(2,'0')}`;
    m=l.match(/\b(\d{2})[\/.-](\d{2})[\/.-](20\d{2})\b/);if(m)return `${m[3]}-${m[2]}-${m[1]}`;
    m=l.match(/\b(20\d{2})[\/.-](\d{2})[\/.-](\d{2})\b/);if(m&&+m[2]<=12)return `${m[1]}-${m[2]}-${m[3]}`}
  return '';
}
// €9.99, -€3.40, 9,99 €, -3,40 € at the end of a line
const OPRICE=/(?:(-?)\s*€\s*(\d{1,5}[.,]\d{2})|(-?\d{1,5}[.,]\d{2})\s*(?:€|EUR))\s*$/;
const oamt=m=>m[2]!=null?(m[1]?-1:1)*pnum(m[2]):pnum(m[3]);
function parseOnline(text){
  const L=text.split(/\r?\n/).map(l=>l.replace(/\s+/g,' ').trim()).filter(Boolean);
  const R={store:'',date:textDate(L),currency:'EUR',subtotal:null,total:null,items:[],adjustments:[],raw:text.trim()};
  const sm=text.match(/receipt for\s+(.+?)\s*\.?\s*$/im)||text.match(/recibo\s+(?:de|do|da|para)\s+(?:a\s+|o\s+)?(?:sua\s+encomenda\s+(?:de|do|da|em)\s+)?(.+?)\s*\.?\s*$/im);
  R.store=(sm?sm[1]:/uber\s*eats/i.test(text)?'Uber Eats':'').slice(0,60);
  // a delivery app's order page (Bolt, Glovo): the restaurant's name is the line above "Delivered…" or "Order #…"
  if(!R.store){const k=L.findIndex(l=>/^(delivered|entregue|order\s*#|pedido\s*#|encomenda\s*#)/i.test(l));
    const c=k>0?L[k-1].replace(/^[^\p{L}]*(?:\p{L}{1,2}\s+(?=\p{Lu}))?/u,'').trim():'';if(/^\p{L}[\p{L}\d .&'’()-]{2,59}$/u.test(c)&&!/\d{1,2}:\d{2}/.test(c))R.store=c}
  let phase='items',check=null;
  for(const l of L){
    if(/^(payments?|pagamentos?|payment method|m[ée]todo de pagamento)\b|\b(online payment|pagamento online|card payment|paid (?:with|by)|pago (?:com|por))\b/i.test(l))break;   // how it was paid, not what
    const pm=l.match(OPRICE);if(!pm)continue;
    const amt=oamt(pm),name=l.replace(OPRICE,'').trim();
    if(/^total\b/i.test(name)){if(R.total==null)R.total=Math.abs(amt);continue}
    // "Item total" sums the items; a "Subtotal" after it (with discounts and fees in) is only a check
    if(/^(items? (?:sub)?total|total (?:dos |de )?(?:artigos|itens|produtos))\b/i.test(name)){R.subtotal=Math.abs(amt);phase='after';continue}
    if(/sub-?\s?total/i.test(name)){if(phase!=='after')R.subtotal=Math.abs(amt);else check={amt:Math.abs(amt),n:R.adjustments.length};phase='after';continue}
    if(!name||!/\p{L}{2}/u.test(name))continue;           // a lone figure, like the savings badge
    if(phase==='after'){
      // after the item subtotal: fees add to the bill, discounts and promotions take off it
      if(!amt)continue;
      // a discount takes off whatever its sign (a photo can lose the minus)
      if(amt<0||/\b(discount|desconto|promo|cup[ãa]o|voucher|oferta)\b/i.test(name))R.adjustments.push({label:name.slice(0,60),amount:r2(Math.abs(amt)),kind:'discount',on:true});
      else if(amt>0)R.adjustments.push({label:name.slice(0,60),amount:r2(-amt),kind:'fee',on:true});
      continue;
    }
    if(amt<0){const last=R.items.at(-1);if(last)last.discount=r2(last.discount-amt);continue}
    let q=name.match(/^(\d{1,2})\s*[x×]?\s+(.+)$/i);
    if(!q){const t=name.match(/^(.+?)\s+[x×]\s?(\d{1,2})$/i);if(t)q=[t[0],t[2],t[1]]}
    R.items.push({id:uid(),name:q?q[2]:name,label:(q?q[2]:name).slice(0,120),qty:q?+q[1]:1,price:r2(amt),discount:0,who:'s'});
  }
  // the total unreadable ("22,/D€"): when the order's own check (a "Subtotal" after the item total, with the
  // discounts and fees above it) agrees with what was read, the total is the items with all the extras
  const sumA=l=>l.reduce((s,a)=>s+a.amount,0);
  if(R.total==null&&check&&R.subtotal!=null&&Math.abs(R.subtotal-sumA(R.adjustments.slice(0,check.n))-check.amt)<.015)R.total=r2(R.subtotal-sumA(R.adjustments));
  return R;
}
function parseShop(text){
  const L=text.split(/\r?\n/).map(clean).filter(Boolean);
  const R={store:'',date:'',currency:'EUR',subtotal:null,total:null,items:[],adjustments:[],raw:text.trim()};
  const st=L.slice(0,4).find(l=>/^[A-Za-zÀ-ú][A-Za-zÀ-ú .&'-]{2,30}$/.test(l));R.store=st?title(st):'';
  for(const l of L){const m=l.match(/\b(\d{2})[\/.-](\d{2})[\/.-](20\d{2})\b/);if(m){R.date=`${m[3]}-${m[2]}-${m[1]}`;break}}
  let i=L.findIndex(l=>/DESCRI[CÇ]/i.test(l));i=i<0?0:i+1;
  let last=null,pending=null,phase='items';
  for(;i<L.length;i++){
    const l=L[i],up=l.toUpperCase(),pm=l.match(PRICE);
    // the total ends the receipt, unless it comes before any item (some print it at the top)
    // TOTAL, or a photo's reading of it (TOIAL, T0TAL, TOTA1)
    if(/^T[O0]T[AI4][LI1]\b|^T[O0][TI1][AI4]L\b/.test(up)&&!/DESCONTOS|POUPAN/.test(up)){if(pm)R.total=pnum(pm[1]);if(R.items.length)break;continue}
    // SUBTOTAL, or a photo's SUSTOTAL
    if(/^S[UV][BS8]-?\s?T[O0]T[AI4][LI1]/.test(up)){if(pm)R.subtotal=pnum(pm[1]);else R.subGuess=true;phase='after';continue}
    if(phase==='after'){
      if(pm&&/DESC|SALDO|CART|VALE|CUP|UTILIZ/.test(up))R.adjustments.push({label:title(l.replace(PRICE,'').trim()),amount:Math.abs(pnum(pm[1])),kind:/CART|SALDO|VALE|UTILIZ/.test(up)?'payment':'discount',on:!/CART|SALDO|VALE|UTILIZ/.test(up)});
      continue;
    }
    const q=l.match(QTY);
    if(q){
      const qty=pnum(q[1]),price=pnum(q[3]);
      if(pending){last={id:uid(),name:pending,label:title(pending),qty,price,discount:0,who:'s'};R.items.push(last);pending=null}
      else if(last){last.qty=qty;last.price=price}
      continue;
    }
    // a saving on the item above: a saving's name, or any line with a negative amount ("SP BIC TEAM -100,00").
    // A negative one came off at the till (till); others, like "Desconto Cartão 50,00", went onto the
    // loyalty card. Both count as the item's saving; till is what the total is checked against.
    if(pm&&last&&(DISC.test(l)||/^-/.test(pm[1]))){const v=Math.abs(pnum(pm[1]));if(v<=last.price+.005||/^-/.test(pm[1])){last.discount=r2(last.discount+v);if(/^-/.test(pm[1]))last.till=r2((last.till||0)+v)}continue}
    if(DISC.test(l))continue;
    if(pm){
      const name=l.replace(PRICE,'').replace(TAX,'').replace(/^[—–-]+\s*/,'').trim();
      if(!name||/^(IVA|NIF|NRO|TEL|ATCUD)\b/i.test(name)){continue}
      last={id:uid(),name,label:title(name),qty:1,price:pnum(pm[1]),discount:0,who:'s'};R.items.push(last);pending=null;continue;
    }
    if(/:$/.test(l)||/^IVA\b|DECRETO|^NIF|^NRO/i.test(l)){pending=null;continue}
    if(/[A-Za-z]{3}/.test(l))pending=l.replace(TAX,'').trim();
  }
  // subtotal line found but its figure unreadable: work it out from total + what came off after it
  if(R.subGuess&&R.total!=null)R.subtotal=r2(R.total+R.adjustments.reduce((s,a)=>s+a.amount,0));else delete R.subGuess;
  return R;
}

// What the receipt's own arithmetic settles, when a photo misread a figure: a saving bigger than its
// item ("Poupança -8,05" under a 0,18 bread roll) is what the subtotal leaves for it, and a total that
// isn't the subtotal less what came off after it ("TOTAL A PAGAR 335,43" under "SUBTOTAL 33,43") is.
// Both are flagged for checking.
function fixByArithmetic(R){
  if(!R.items.length||(R.subtotal==null&&R.total==null))return;
  const gross=R.items.reduce((s,i)=>s+i.price,0),bad=R.items.filter(i=>(i.discount||0)>i.price+.005);
  const allAfter=r2((R.adjustments||[]).reduce((s,a)=>s+a.amount,0)),net0=R.subtotal!=null?R.subtotal:R.total+allAfter;
  if(bad.length===1){const it=bad[0],others=R.items.reduce((s,i)=>s+(i===it?0:i.discount||0),0),d=r2(gross-others-net0);
    if(d>=0&&d<=it.price){it.discFixed=it.discount;it.discount=d;if(it.till!=null)it.till=d;it.suspect=true}}
  if(R.subtotal==null)return;
  const net=r2(R.items.reduce((s,i)=>s+i.price-(i.discount||0),0)),after=r2((R.adjustments||[]).reduce((s,a)=>s+a.amount,0));     // all of it, card balance used included
  if(Math.abs(net-R.subtotal)<.015&&R.total!=null&&Math.abs(R.total-(R.subtotal-after))>.005&&!R.qr){R.totalFixed=R.total;R.total=r2(R.subtotal-after)}
}

// Photos: if the items miss the subtotal by what one misread digit explains (0/9, 3/8, 1/7…), fix that price and flag it.
const LOOKALIKE={0:'986',9:'083',8:'0369',3:'89',6:'580',5:'63',1:'74',7:'1',4:'1'};
export function fixDigits(R){
  fixByArithmetic(R);
  // what the item prices should add up to: the subtotal, or else the total (with the extras and the
  // savings put back; savings that only go onto a loyalty card leave the total as the prices add up)
  const cents=v=>Math.round(v*100),adj=(R.adjustments||[]).filter(a=>a.on).reduce((s,a)=>s+a.amount,0),disc=R.items.reduce((s,i)=>s+(i.discount||0),0);
  // savings marked as taken off at the till (till) say exactly what came off; otherwise all of them, or none
  const till=R.items.some(i=>i.till!=null)?R.items.reduce((s,i)=>s+(i.till||0),0):null;
  const targets=R.subtotal!=null?[R.subtotal,R.subtotal+disc]:R.total!=null?[...new Set((till!=null?[R.total+adj+till]:[R.total+adj+disc,R.total+adj]).map(cents))].map(c=>c/100):[];
  const sum=R.items.reduce((s,i)=>s+cents(i.price),0);
  if(!targets.length||targets.some(t=>sum===cents(t)))return;
  if(R.subtotal!=null&&cents(R.items.reduce((s,i)=>s+i.price-(i.discount||0),0))===cents(R.subtotal))return;     // adds up after savings
  // a price read with a stray figure: the way of reading it that makes the receipt add up, when only one does
  for(const t of targets){const hits=[];
    for(const it of R.items)for(const a of it.alts||[])if(sum-cents(it.price)+cents(a)===cents(t))hits.push([it,a]);
    if(hits.length===1){const [it,p]=hits[0];it.fixed=it.price;it.price=p;for(const i of R.items)delete i.alts;return}
    if(hits.length)for(const [it] of hits)it.suspect=true}
  for(const i of R.items)delete i.alts;
  for(const t of targets){
    const diff=sum-cents(t),hits=[];
    for(const it of R.items){
      const s=String(cents(it.price));
      for(let k=0;k<s.length;k++)for(const d of LOOKALIKE[s[k]]||''){
        const alt=+(s.slice(0,k)+d+s.slice(k+1));if(cents(it.price)-alt===diff)hits.push([it,alt/100]);
      }
    }
    if(hits.length===1){const [it,p]=hits[0];it.fixed=it.price;it.price=p;return}
    if(hits.length)for(const [it] of hits)it.suspect=true;
  }
}

const SAMPLE_TEXT=`CONTINENTE
Nro:FS AJL204/068198 05/12/2026 15:42
IVA DESCRICAO VALOR
Mercearia Doce:
(C) SOMBRINHAS CHOC REGINA NATAL 35 1,29
POUPANCA 0,50
Soft Drinks:
(C) MONSTER VIKING BERRY LT 50CL
2 X 1,74 3,48
(C) CERV SB STOUT TP 15X 20CL 7,45
POUPANCA 2,54
(B) AGUA C/G.NAT.PEDRAS SALG.PET 1 0,69
POUPANCA 0,64
Taras e Valor de Deposito:
NS VALOR DE DEPOSITO UN
3 X 0,10 0,30
IVA Nao sujeito - Decreto-Lei n.o 152-D/2017, de 11/12
Laticinios/Beb. Veg.:
(A) OVOS AR LIVRE CLASS M/L CNT 1DZ 3,45
Padaria:
(A) BOLO MAR SCHAR S/GLUTEN 250G 4,99
Cultura:
(C) FAZ CONTA BANCADA DE FERRAMENTA 17,99
DESCONTO DIRETO 12,00
Petfood and Care:
(C) ABS GATO CNT PET PREM AGL PERF 13,99
Casa-Cozinha/Lavand:
(C) SACO PLAS RE CNT 0,10
SUBTOTAL 53,73
Desconto Cartao Utilizado 13,69
TOTAL A PAGAR 40,04`;
export function sample(){const R=parseReceipt(SAMPLE_TEXT);'sasbsssass'.split('').forEach((w,i)=>R.items[i]&&(R.items[i].who=w));R.sample=true;delete R.raw;return R}
// "no receipt": what's left after removing one
export const noReceipt=()=>({store:'',date:'',currency:'EUR',subtotal:null,total:null,items:[],adjustments:[],raw:'',none:true});

// whether the items add up to what the receipt says (its subtotal, or its total with the extras and savings)
export function reconciles(R){
  if(!R.items.length)return false;
  const near=(a,b)=>b!=null&&Math.abs(a-b)<.015,sum=R.items.reduce((s,i)=>s+i.price,0),net=R.items.reduce((s,i)=>s+i.price-(i.discount||0),0);
  const adj=R.adjustments.filter(a=>a.on).reduce((s,a)=>s+a.amount,0),till=R.items.reduce((s,i)=>s+(i.till||0),0);
  // savings that went onto the loyalty card don't come off the total; those taken off at the till (till) do
  return near(sum,R.subtotal)||near(net,R.subtotal)||near(net-adj,R.total)||near(sum-adj,R.total)||(till>0&&near(sum-till-adj,R.total));
}

// Several readings of one photo (each prepared differently): the receipt from the one that reads best.
// qr is the AT code's facts, if the photo had it: then its total and date are used, and a reading whose
// items add up to that total wins.
export function bestReading(texts,qr,photo=true){
  let best=null,bs=-Infinity;
  for(const t of texts){if(!t)continue;
    const R=applyATQR(parseReceipt(t),qr);
    if(photo||qr)fixDigits(R);
    const s=rscore(R)+(reconciles(R)?1000:0);if(s>bs){best=R;bs=s}}     // one that adds up always wins
  return best;
}
