// Makes Portuguese receipts in the layouts of real shops (invented data, with the AT QR code), a delivery
// app's order and an electricity bill, renders them and damages them like a photo of thermal paper (scan,
// photo, phone, hard), or shows them as a phone screenshot in light or dark mode (light, dark). Writes
// <OUT>/<name>.jpg (.png for screenshots) and truth.json.
// usage: OUT=bench/syn LEVELS=scan,photo,phone,hard,light,dark [KINDS=cont,bill] node gen.js <per layout> [seed]
const {chromium}=require('playwright');const fs=require('fs');const QR=require('qrcode');
const N=+(process.argv[2]||2);let seed=+(process.argv[3]||7);
const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
const pick=a=>a[Math.floor(rnd()*a.length)],int=(a,b)=>a+Math.floor(rnd()*(b-a+1)),r2=n=>Math.round(n*100)/100;
const pt=n=>n.toFixed(2).replace('.',','),pt3=n=>n.toFixed(3).replace('.',',');
const GROC=[['LEITE UHT M/GORDO MIMOSA 1L',0.89,'A'],['PAO CARCACA',0.18,'A'],['IOGURTE NATURAL 4X125G',1.29,'A'],['QUEIJO FLAMENGO FATIAS 200G',2.49,'A'],
 ['FIAMBRE PERU FATIAS',1.99,'C'],['ARROZ AGULHA CIGALA 1KG',1.69,'A'],['MASSA ESPARGUETE MILANEZA',0.99,'A'],['AZEITE V.EXTRA GALLO 75CL',8.49,'A'],
 ['OVOS CLASSE M 12UN',3.29,'A'],['MANTEIGA C/SAL MIMOSA 250G',2.79,'A'],['CAFE MOIDO DELTA 220G',3.99,'C'],['AGUA LUSO 1,5L',0.59,'A'],
 ['DETERGENTE ROUPA SKIP 40D',11.99,'C'],['PAPEL HIGIENICO RENOVA 12R',5.49,'C'],['COCA-COLA 33CL',0.79,'C'],['CERVEJA SUPER BOCK 6X33CL',4.99,'C'],
 ['VINHO TINTO ALENTEJO 75CL',4.29,'C'],['BOLACHA MARIA VIEIRA',1.19,'A'],['CEREAIS CHOCAPIC 375G',3.49,'A'],['ATUM RAMIREZ OLEO',1.89,'A'],
 ['CHOURICO CARNE',3.15,'A'],['SALSICHAS FRANKFURT',1.39,'A'],['GEL BANHO DOVE',3.79,'C'],['PASTA DENTES COLGATE',2.29,'C'],['SUMO COMPAL LARANJA 1L',1.79,'C'],
 ['NATAS UHT MIMOSA',1.09,'A'],['FARINHA TIPO 65 1KG',0.89,'A'],['ACUCAR BRANCO 1KG',1.15,'A'],['BACALHAU CRESCIDO',12.99,'A'],['PIZZA 4 QUEIJOS',3.99,'A']];
const WEIGH=[['BANANA',1.19],['MACA GALA',1.79],['TOMATE CHUCHA',2.29],['CEBOLA',1.09],['BATATA BRANCA',0.99],['LARANJA',1.49],['PEITO FRANGO',6.99],['PERA ROCHA',1.69],['CENOURA',0.79]];
const CAFE=[['Galao',1.40],['Pastel de Nata',1.20],['Bica',0.80],['Tosta Mista',2.50],['Sumo Natural Laranja',2.80],['Prato do Dia',8.50],['Bitoque',9.90],['Agua 0,5L',1.00],['Imperial',1.60],['Sopa do Dia',2.20],['Croissant Misto',2.10],['Meia de Leite',1.30]];
const PHARM=[['BEN-U-RON 500MG 20 COMP',3.46],['BRUFEN 400MG 20 COMP',4.81],['ISDIN FOTOPROTECTOR 50ML',18.90],['STREPSILS MEL LIMAO',6.75],['GAZE ESTERIL 10UN',2.30],['VITAMINA C 1000 EFERV',5.95]];
const SHOP=[['Vestido Polka','VVES20-17100483',50.00],['Camisola Lã','VCAM21-2210331',39.90],['Calças Ganga Slim','VCAL19-1105882',45.00],['T-shirt Básica','VTSH22-3300147',12.99],['Casaco Malha','VCAS20-0071234',59.00]];
const STORES={cont:['MDL Exemplo','MODELO CONT.HIPERM.,SA'],pingo:['Pingo Doce Exemplo','PINGO DOCE - DISTRIB. ALIMENTAR SA'],lidl:['Lidl Exemplo','LIDL & CIA'],merc:['MERCADONA EXEMPLO','IRMÃDONA SUPERMERCADOS, UNIP. LDA'],
 cafe:['Pastelaria Exemplo','Café Central do Exemplo, Lda'],pharm:['Farmácia Exemplo','Farmácia Exemplo, Lda'],fuel:['Posto Exemplo','Combustíveis Exemplo SA'],shop:['Cute Clothes, Lda','Rua de Santa Catarina'],
 talho:['TALHO EXEMPLO','TALHO CENTRAL EXEMPLO LDA'],inter:['Intermarché Exemplo','ITMI EXEMPLO SUPERMERCADOS, SA'],
 deliv:['Sushi Exemplo','Bolt Food'],bill:['EDP','EDP Comercial - Comercialização de Energia, S.A.']};
const DISHES=[['Large Grilled Salmon Poke Bowl',11.99],['Mini Mixed Box 3 (18 pieces)',14.95],['Hot Roll Salmão (8 peças)',7.50],['Gyoza de Frango (5 un)',5.90],['Hosomaki Pepino',4.20],['Combinado Família 40 peças',32.00],['Ramen de Porco',12.50],['Coca-Cola 33cl',1.90]];
const EXTRAS=['without soya','with wasabi and ginger','No cheese','chopstick without elastic','extra spicy'];
const RATE={A:6,B:13,C:23};
function qrPayload(T,items){
  const by={6:0,13:0,23:0};for(const i of items)by[i.rate||23]+=i.price-(i.disc||0);
  const tax={};let N=0;
  for(const [r,k] of [[6,'3'],[13,'5'],[23,'7']]){const g=r2(by[r]);if(!g)continue;const b=r2(g/(1+r/100)),v=r2(g-b);N+=v;tax[k]=[b,v]}
  const f=x=>x.toFixed(2);
  let p=`A:${T.nif}*B:999999990*C:PT*D:FS*E:N*F:${T.date.replace(/-/g,'')}*G:FS ${T.series}/${T.no}*H:${T.atcud}*I1:PT`;
  for(const k of ['3','5','7'])if(tax[k])p+=`*I${k}:${f(tax[k][0])}*I${+k+1}:${f(tax[k][1])}`;
  return p+`*N:${f(N)}*O:${f(T.total)}*Q:${pick(['bU1g','Kp9x','a7Tz','Qm2c'])}*R:${int(1000,2999)}`;
}
// each layout: lines of [left, right] (right aligned), or {big:..}, {center:..}, {rule:1}, {qr:1}
function make(kind,k){
  const date=`2026-${String(int(1,12)).padStart(2,'0')}-${String(int(1,28)).padStart(2,'0')}`,time=`${int(8,21)}:${String(int(0,59)).padStart(2,'0')}`;
  const [name,company]=STORES[kind],T={kind,store:name,date,nif:String(int(500000000,599999999)),series:pick(['A1','SIN21','FS01','12/34']),no:int(1000,99999),atcud:`JF${int(10,99)}HC${int(10,99)}-${int(1000,99999)}`};
  const L=[],items=[];let total=0;
  const head=()=>{L.push({center:name.toUpperCase().includes('EXEMPLO')&&kind!=='shop'?name.toUpperCase():name},{center:company},{center:`Rua do Exemplo, ${int(1,200)}`},{center:`${int(1000,4999)}-${int(100,999)} Lisboa`},{center:`NIF: ${T.nif}`},{rule:1})};
  const fs1=()=>L.push(['Fatura Simplificada',''],[`${date.split('-').reverse().join('/')} ${time}`,`FS ${T.series}/${T.no}`]);
  const vat=()=>{L.push({rule:1},['Taxa   Base     IVA','Total']);const by={};for(const i of items)by[i.rate]=(by[i.rate]||0)+i.price-(i.disc||0);
    for(const r of Object.keys(by).sort()){const g=r2(by[r]),b=r2(g/(1+r/100));L.push([`${r}%   ${pt(b)}   ${pt(r2(g-b))}`,pt(g)])}};
  const foot=()=>{L.push({rule:1},{center:`ATCUD: ${T.atcud}`},{qr:1},{center:'Processado por programa certificado'},{center:`n. ${int(1000,2999)}/AT`},{center:'Obrigado pela preferência!'})};
  const pay=()=>{const m=pick(['MULTIBANCO','Cartão Débito','VISA','MB WAY','Numerário']);if(m==='Numerário'){const g=Math.ceil(total/5)*5+(total%5===0?5:0);L.push([m,pt(g)],['Troco',pt(r2(g-total))])}else L.push([m,pt(total)])};
  const grocs=n=>{const s=new Set();while(s.size<n)s.add(int(0,GROC.length-1));return [...s].map(i=>GROC[i])};
  if(kind==='cont'){head();fs1();L.push({rule:1},['IVA DESCRICAO','VALOR']);
    for(const [cat,list] of [['Laticinios/Beb. Veg.:',grocs(int(1,3))],['Mercearia:',grocs(int(1,4))],['Frutas e Legumes:',null]]){
      L.push([cat,'']);
      if(list)for(const [n,p,t] of list){const q=rnd()<.25?int(2,3):1,line=r2(p*q),it={name:n,price:line,rate:RATE[t]};
        if(q>1)L.push([`(${t}) ${n}`,''],[`   ${q} X ${pt(p)}`,pt(line)]);else L.push([`(${t}) ${n}`,pt(line)]);
        if(rnd()<.3){const d=r2(line*pick([.2,.25,.3,.5]));it.disc=d;L.push(['   Poupança',`-${pt(d)}`])}items.push(it)}
      else for(let j=0;j<int(1,2);j++){const [n,p]=pick(WEIGH),kg=r2(int(150,1600)/1000),line=r2(kg*p);L.push([`(A) ${n}`,''],[`   ${pt3(kg)} X ${pt(p)}`,pt(line)]);items.push({name:n,price:line,rate:6})}}
    const sub=r2(items.reduce((s,i)=>s+i.price-(i.disc||0),0));total=sub;L.push({rule:1},['SUBTOTAL',pt(sub)]);
    if(rnd()<.5){const d=r2(sub*.05);L.push(['Desconto Cartao Utilizado',pt(d)]);total=r2(sub-d)}
    L.push({big:['TOTAL A PAGAR',pt(total)]});pay();L.push([`Cartao cliente nº XXXXXXXX${int(1000,9999)}X`,'']);vat();foot()}
  else if(kind==='pingo'||kind==='inter'){head();fs1();L.push({rule:1});
    for(const [n,p,t] of grocs(int(4,9))){const q=rnd()<.2?int(2,4):1,line=r2(p*q),it={name:n,price:line,rate:RATE[t]};
      if(q>1)L.push([`${n}`,''],[`  ${q} x ${pt(p)}`,`${pt(line)} ${t}`]);else L.push([n,`${pt(line)} ${t}`]);
      if(rnd()<.25){const d=r2(Math.min(line*.3,1.5));it.disc=d;L.push(['  Desconto Imediato',`-${pt(d)}`])}items.push(it)}
    if(rnd()<.6){const [n,p]=pick(WEIGH),kg=r2(int(200,1500)/1000),line=r2(kg*p);L.push([n,`${pt(line)} A`],[`  ${pt3(kg)} kg x ${pt(p)} EUR/kg`,'']);items.push({name:n,price:line,rate:6})}
    total=r2(items.reduce((s,i)=>s+i.price-(i.disc||0),0));L.push({rule:1},{big:['TOTAL',pt(total)]});pay();vat();foot()}
  else if(kind==='lidl'){L.push({center:'LIDL'},{center:company},{center:`NIF: ${T.nif}`},{rule:1},['','EUR']);
    for(const [n,p,t] of grocs(int(4,10))){const q=rnd()<.25?int(2,5):1,line=r2(p*q),it={name:n.replace(/ \d.*$/,''),price:line,rate:RATE[t]};
      L.push([it.name,`${pt(line)} ${t}`]);if(q>1)L.push([`  ${q} x ${pt(p)}`,'']);
      if(rnd()<.2){const d=r2(Math.min(line*.25,1));it.disc=d;L.push(['  Lidl Plus desconto',`-${pt(d)}`])}items.push(it)}
    total=r2(items.reduce((s,i)=>s+i.price-(i.disc||0),0));L.push({rule:1},{big:['Total',pt(total)]});pay();vat();L.push([`${date.split('-').reverse().join('.')} ${time}`,`FS ${T.series}/${T.no}`]);foot()}
  else if(kind==='merc'){head();fs1();L.push({rule:1},['Qt Descrição          P.Unit','Importe']);
    for(const [n,p,t] of grocs(int(4,9))){const q=rnd()<.3?int(2,4):1,line=r2(p*q);L.push([q>1?`${q} ${n.slice(0,22)}   ${pt(p)}`:`${q} ${n.slice(0,22)}`,pt(line)]);items.push({name:n.slice(0,22),price:line,rate:RATE[t]})}
    total=r2(items.reduce((s,i)=>s+i.price,0));L.push({rule:1},{big:['TOTAL (€)',pt(total)]});pay();vat();foot()}
  else if(kind==='cafe'){head();fs1();L.push(['Mesa '+int(1,20),'']);L.push({rule:1},['Qtd Descrição','Total']);
    const s=new Set();while(s.size<int(2,5))s.add(int(0,CAFE.length-1));
    for(const i of s){const [n,p]=CAFE[i],q=rnd()<.4?int(2,3):1,line=r2(p*q);L.push([q>1?`${q} ${n}  ${pt(p)}`:`${q} ${n}`,pt(line)]);items.push({name:n,price:line,rate:13})}
    total=r2(items.reduce((s,i)=>s+i.price,0));L.push({rule:1},{big:['Total',pt(total)]});pay();vat();foot()}
  else if(kind==='pharm'){head();fs1();L.push({rule:1});
    const s=new Set();while(s.size<int(1,3))s.add(int(0,PHARM.length-1));
    for(const i of s){const [n,p]=PHARM[i],it={name:n,price:p,rate:6};L.push([`${int(1000000,9999999)} ${n}`,''],[`  1 x ${pt(p)}   6%`,pt(p)]);
      if(rnd()<.4){const d=r2(p*.37);it.disc=d;L.push(['  Comparticipação SNS',`-${pt(d)}`])}items.push(it)}
    total=r2(items.reduce((s,i)=>s+i.price-(i.disc||0),0));L.push({rule:1},{big:['Total',pt(total)]});pay();vat();foot()}
  else if(kind==='fuel'){head();fs1();L.push({rule:1});const lt=r2(int(1500,6000)/100),pp=r2(int(1550,1899)/1000),line=r2(lt*pp);
    const n=pick(['GASOLEO SIMPLES','GASOLINA 95','GASOLEO ADITIVADO']);L.push([`Bomba ${int(1,8)} ${n}`,''],[`  ${pt(lt)} L x ${pp.toFixed(3).replace('.',',')} EUR/L`,pt(line)]);items.push({name:n,price:line,rate:23});
    if(rnd()<.4){const [g,p]=pick([['AGUA 0,5L',0.99],['CAFE EXPRESSO',0.90],['PASTILHAS',1.50]]);L.push([g,pt(p)]);items.push({name:g,price:p,rate:23})}
    total=r2(items.reduce((s,i)=>s+i.price,0));L.push({rule:1},{big:['TOTAL',pt(total)]});pay();vat();foot()}
  else if(kind==='shop'){head();L.push(['Fatura',`FT ${T.series}/${T.no}`],{rule:1},['Documento Original',`${date} ${time}`],['NIF: ---------',''],['Nome: Consumidor Final',''],['Código Produto',''],['Qtd. x Preço  %IVA','Total'],{rule:1});
    const s=new Set();while(s.size<int(1,3))s.add(int(0,SHOP.length-1));
    for(const i of s){const [n,c,p]=SHOP[i],q=rnd()<.2?2:1,line=r2(p*q);L.push([`${c} ${n}`,''],[`  ${q} x ${pt(p)}        23`,pt(line)]);items.push({name:n,price:line,rate:23})}
    total=r2(items.reduce((s,i)=>s+i.price,0));L.push({big:['Total',pt(total)]});pay();vat();foot()}
  else if(kind==='talho'){head();fs1();L.push({rule:1},['Quant. Pr. Unit. IVA Desc.','Total']);
    for(const [n,p] of [['Carne Porco Merces',6.98],['Hamburguer - Preparado de Carne',0.99],['Bife de Frango',8.98],['Entrecosto',5.49],['Costeleta Novilho',12.90],['Febras de Porco',6.49]].sort(()=>rnd()-.5).slice(0,int(2,4))){
      const w=p<2?int(2,6):r2(int(250,1200)/1000),line=r2(w*p);L.push([n,''],[`${p<2?w:pt3(w)}   ${pt(p)}   6%`,pt(line)]);items.push({name:n,price:line,rate:6})}
    total=r2(items.reduce((s,i)=>s+i.price,0));L.push([`Itens: ${items.length*2}`,''],{big:['Total',`${pt(total)} EUR`]});pay();vat();foot()}
  else if(kind==='deliv'){L.push({big:[name,'']},['Delivered '+new Date(date+'T12:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}).replace(/ (\d{4})$/,', $1')+' '+time,''],['Order #'+pick(['OUKI5','KX3P2','ZT71Q','BB09M']),''],{rule:1});
    const s=new Set();while(s.size<int(1,4))s.add(int(0,DISHES.length-1));
    for(const i of s){const [n,p]=DISHES[i],q=rnd()<.25?2:1,line=r2(p*q);L.push([`${q} × ${n}`,`${pt(line)} €`]);for(let e=0;e<int(0,2);e++)L.push(['    '+pick(EXTRAS),'']);items.push({name:n,price:line,rate:13})}
    const it=r2(items.reduce((s,i)=>s+i.price,0)),disc=rnd()<.6?r2(it*pick([.2,.3])):0,pack=pick([0.2,0.4,0]),serv=r2(int(80,250)/100),del=r2(int(99,299)/100),free=rnd()<.5;
    L.push({rule:1},['Item total',`${pt(it)} €`]);if(disc)L.push(['Discount',`-${pt(disc)} €`]);if(pack)L.push(['Packaging fee',`${pt(pack)} €`]);
    L.push(['Subtotal',`${pt(r2(it-disc+pack))} €`],['Service fee',`${pt(serv)} €`],['Delivery fee',`${pt(del)} €`]);if(free)L.push(['Delivery discount',`-${pt(del)} €`]);
    total=r2(it-disc+pack+serv+(free?0:del));L.push({rule:1},{big:['Total',`${pt(total)} €`]},['Online payment',`${pt(total)} €`],['Delivery address',''],['Rua do Exemplo 1','']);
    T.total=total;T.items=items.map(i=>({name:i.name,price:i.price,disc:0}));T.qr='';T.lines=L;return T}
  else if(kind==='bill'){const months=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'],[y,m,d]=date.split('-').map(Number),em=`${d} de ${months[m-1]} ${y}`;
    const kwh=int(120,420),pr=0.1671,en=r2(kwh*pr*.8),days=int(28,31),pot=r2(days*.4347*.8),iva=r2(en*.06+pot*.23+.33*.23),elec=r2(en+pot+.07+.26+iva),cav=3.02;total=r2(elec+cav);
    L.push({center:'EDP'},['C800000000000000',''],[`Documento emitido a: ${em}`,''],[`Período de faturação: 1 a ${d} de ${months[m-1]} ${y}`,''],['Quanto tenho a pagar?',''],{big:['',`${pt(total)} €`]},
      ['Eletricidade  Gás Natural  Serviços',''],['Débito na minha conta a partir de:',''],['O que marca o meu contador',''],[`Vazio ${int(1000,9999)}  Ponta ${int(1000,9999)}`,''],{rule:1},
      {center:'Eletricidade'},[`Fatura nº FT${y} K0000/${int(1e8,9e8)} De: ${em} Valor: ${pt(elec)} €`,''],['Descrição  Quantidade x Preço = Valor',''],
      [`${kwh} kWh  0,1671 €  ${pt(r2(kwh*pr))} €`,`${pt(en)} €`],['20% (desconto)',''],[`Potência ${days} dias 0,4347 €`,`${pt(pot)} €`],
      ['DGEG 1 mês 0,07 €','0,07 €'],[`IEC ${kwh} kWh 0,001 €`,'0,26 €'],['IVA','  '+pt(iva)+' €'],{rule:1},
      {center:'Contribuição Audiovisual'},[`Fatura nº FT${y} K0000/${int(1e8,9e8)} De: ${em} Valor: 3,02 €`,''],['Contribuição Audiovisual 1 mês 2,85 €','2,85 €'],['IVA (2,85 €) 6 %','0,17 €'],{big:['Total','3,02 €']},
      {center:'EDP Comercial - Comercialização de Energia, S.A.'});
    T.store='EDP';T.total=total;T.items=[{name:'Eletricidade',price:elec,disc:0},{name:'Contribuição Audiovisual',price:cav,disc:0}];T.qr='';T.lines=L;return T}
  T.total=total;T.items=items.map(i=>({name:i.name,price:i.price,disc:i.disc||0}));T.qr=qrPayload(T,items);T.lines=L;return T;
}
(async()=>{
  const OUT=process.env.OUT||'bench/syn';fs.mkdirSync(OUT,{recursive:true});const b=await chromium.launch();const p=await b.newPage();const truth=[];
  const kinds=process.env.KINDS?process.env.KINDS.split(','):Object.keys(STORES),fonts=['DejaVu Sans Mono','Liberation Mono','FreeMono','Courier 10 Pitch','JetBrains Mono'];
  for(const kind of kinds)for(let k=0;k<N;k++)for(const level of (process.env.LEVELS||'scan,photo,hard').split(',')){
    const T=make(kind,k),font=pick(fonts),name=`${kind}-${k}-${level}`;
    const qr=T.qr?await QR.toDataURL(T.qr,{errorCorrectionLevel:'M',margin:1,scale:4}):'';
    const rows=T.lines.map(l=>l.rule?'<div class="r">----------------------------------------</div>':l.qr?`<div class="c"><img src="${qr}" width="150"></div>`:l.center?`<div class="c">${l.center}</div>`:l.big?`<div class="l big"><span>${l.big[0]}</span><span>${l.big[1]}</span></div>`:`<div class="l"><span>${l[0]}</span><span>${l[1]}</span></div>`).join('');
    await p.setViewportSize({width:420,height:400});
    // a screenshot: an app's or a PDF viewer's page on a phone, light or dark, in the phone's own font
    const scr=level==='light'||level==='dark',dk=level==='dark',ui=pick(['DejaVu Sans','Liberation Sans','Noto Sans']);
    await p.setContent(scr?`<style>body{margin:0;background:${dk?'#121212':'#fff'}}#r{width:380px;padding:22px 18px;font:${pick([14,15,16])}px/1.45 '${ui}',sans-serif;color:${dk?'#f1f1f1':'#151515'};background:${dk?pick(['#121212','#1b1b1d','#000']):'#fff'};white-space:pre-wrap}
      .l{display:flex;justify-content:space-between;gap:10px}.c{text-align:center}.r{overflow:hidden;color:${dk?'#555':'#ccc'};height:1px;margin:6px 0}.big{font-size:1.3em;font-weight:700;margin:4px 0}img{background:#fff;padding:6px}</style><div id="r">${rows.replace(/-{40}/g,'')}</div>`
    :`<style>body{margin:0;background:#fff}#r{width:360px;padding:24px 22px;font:${pick([13,14,15])}px/${pick([1.25,1.35])} '${font}',monospace;color:#1a1a1a;background:#fdfdfb;white-space:pre}
      .l{display:flex;justify-content:space-between;gap:8px}.c{text-align:center}.r{overflow:hidden;color:#444}.big{font-size:1.45em;font-weight:700;margin:4px 0}</style><div id="r">${rows}</div>`);
    const shot=await p.locator('#r').screenshot({type:'png'});
    if(scr){// a phone screenshot: about 2.6 device pixels to a CSS pixel, nothing else done to it
      const png=await p.evaluate(async b64=>{const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();const cv=document.createElement('canvas');cv.width=Math.round(img.width*2.6);cv.height=Math.round(img.height*2.6);
        const c=cv.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(img,0,0,cv.width,cv.height);return cv.toDataURL('image/png').split(',')[1]},shot.toString('base64'));
      fs.writeFileSync(`${OUT}/${name}.png`,Buffer.from(png,'base64'));truth.push({file:`${name}.png`,kind,level,store:T.store,date:T.date,total:T.total,items:T.items,qr:T.qr});process.stderr.write('.');continue}
    // the damage, drawn in a canvas: photo of paper on a table
    const out=await p.evaluate(async([b64,level,s])=>{let x=s;const R=()=>{x=(x*1103515245+12345)%2147483648;return x/2147483648};
      const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();
      const scale=level==='scan'?2:level==='photo'?1.8:level==='phone'?3.6:1.25,W=Math.round(img.width*scale),H=Math.round(img.height*scale);
      const pad=level==='scan'?0:Math.round(W*.12),cv=document.createElement('canvas');cv.width=W+pad*2;cv.height=H+pad*2;const c=cv.getContext('2d');
      c.fillStyle=level==='scan'?'#fff':`rgb(${40+R()*40|0},${35+R()*40|0},${30+R()*40|0})`;c.fillRect(0,0,cv.width,cv.height);
      c.save();c.translate(cv.width/2,cv.height/2);const ang=(level==='scan'?(R()-.5)*1:level==='photo'?(R()-.5)*5:level==='phone'?(R()-.5)*8:(R()-.5)*9)*Math.PI/180;c.rotate(ang);
      if(level!=='scan')c.transform(1,0,(R()-.5)*.04,1-(R()*.04),0,0);
      c.filter=`blur(${level==='scan'?0.3:level==='photo'?0.7+R()*.4:level==='phone'?1.6+R()*1.2:1.1+R()*.5}px) contrast(${level==='hard'?0.55+R()*.15:0.85+R()*.15}) brightness(${level==='hard'?1.05:1})`;
      c.drawImage(img,-W/2,-H/2,W,H);c.restore();
      // uneven light and a shadow across part of it
      if(level!=='scan'){const g=c.createLinearGradient(0,0,cv.width*R(),cv.height);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.5+R()*.3,`rgba(0,0,0,${level==='hard'?.35:.18})`);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,cv.width,cv.height)}
      // sensor noise
      const d=c.getImageData(0,0,cv.width,cv.height),a=d.data,amp=level==='scan'?6:level==='photo'?18:30;for(let i=0;i<a.length;i+=4){const n=(R()-.5)*amp;a[i]+=n;a[i+1]+=n;a[i+2]+=n}c.putImageData(d,0,0);
      return cv.toDataURL('image/jpeg',level==='scan'?.9:level==='photo'?.75:level==='phone'?.8:.55).split(',')[1]},[shot.toString('base64'),level,int(1,1e6)]);
    fs.writeFileSync(`${OUT}/${name}.jpg`,Buffer.from(out,'base64'));
    truth.push({file:`${name}.jpg`,kind,level,store:T.store,date:T.date,total:T.total,items:T.items,qr:T.qr});process.stderr.write('.');
  }
  fs.writeFileSync(`${OUT}/truth.json`,JSON.stringify(truth,null,1));await b.close();console.log('\n',truth.length,'receipts');
})();
