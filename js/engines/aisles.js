// Shopping lists sorted by aisle: which part of a shop a thing is in, from words it has (Portuguese and
// English), or where the two of you moved it before (`amap` on the list: its name → aisle). Plain functions.

// the aisles, in the order a shop is usually walked
export const AISLES=['produce','bakery','meat','dairy','pantry','snacks','drinks','frozen','household','care','baby','pets','other'];
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
// a few words together first (they settle what a single word wouldn't: "pasta de dentes" isn't pasta)
const PHRASES=[['papel higienico','care'],['pasta de dentes','care'],['escova de dentes','care'],['gel de banho','care'],['toilet paper','care'],
  ['rolo de cozinha','household'],['papel de cozinha','household'],['sacos do lixo','household'],['sacos de lixo','household'],['kitchen roll','household'],['bin bags','household'],['maquina da loica','household'],['washing up','household'],
  ['batatas fritas','snacks'],['frutos secos','snacks'],['ice cream','frozen'],['couve flor','produce'],['feijao verde','produce'],['alho frances','produce'],['batata doce','produce'],
  ['leite de coco','pantry'],['leite condensado','pantry'],['molho de tomate','pantry'],['polpa de tomate','pantry'],['tomate pelado','pantry'],['caldo de','pantry']];
const WORDS={
  produce:'fruta legume legumes verdura banana maca pera laranja limao lima tangerina clementina uva morango framboesa mirtilo kiwi ananas abacaxi manga melao melancia pessego ameixa cereja abacate tomate alface rucula espinafre couve brocolos cenoura cebola alho batata abobora curgete courgette beringela pepino pimento cogumelo salsa coentros hortela manjericao gengibre nabo beterraba aipo alecrim fruit vegetable veg apple orange lemon grape strawberry berry blueberry pineapple mango melon peach plum cherry avocado tomato lettuce spinach cabbage broccoli carrot onion garlic potato pumpkin zucchini aubergine eggplant cucumber mushroom herb ginger celery salad',
  bakery:'pao paes broa baguete carcaca bolo croissant tosta regueifa bola pastel queque bread baguette roll bagel cake muffin tortilla wrap',
  meat:'carne frango peru porco vaca novilho vitela bife costeleta entrecosto picada hamburguer salsicha chourico fiambre presunto bacon toucinho peixe pescada bacalhau salmao dourada robalo sardinha carapau polvo lula camarao marisco meat chicken turkey pork beef mince steak sausage ham fish salmon cod prawn shrimp',
  dairy:'leite iogurte queijo manteiga natas ovo ovos requeijao kefir margarina mozzarella milk yogurt yoghurt cheese butter cream egg eggs',
  pantry:'arroz massa massas esparguete macarrao farinha acucar sal azeite oleo vinagre feijao grao lentilha atum conserva molho ketchup maionese mostarda cereais aveia cafe cha cacau mel compota oregaos pimenta canela fermento rice pasta spaghetti noodle flour sugar salt oil vinegar bean chickpea lentil tuna sauce mayo mayonnaise mustard cereal oat coffee tea honey jam spice yeast',
  snacks:'bolacha bolachas biscoito chocolate aperitivo amendoim pistacho noz amendoa gomas rebucado pipocas snack biscuit cookie crisps chips nut peanut sweet candy popcorn',
  drinks:'agua sumo refrigerante cola cerveja vinho espumante gin vodka whisky sangria tonica water juice soda beer wine drink lemonade',
  frozen:'congelado congelados gelado gelados douradinhos frozen icecream',
  household:'detergente lixivia esfregao esponja guardanapo amaciador pastilhas loica vela pilha lampada aluminio pelicula limpa limpeza desinfetante detergent bleach sponge napkin softener dishwasher battery bulb foil cleaner',
  care:'champo condicionador sabonete dentifrico desodorizante lencos penso tampoes algodao cotonete lamina gilete protetor shampoo conditioner soap toothpaste toothbrush deodorant tissue razor sunscreen',
  baby:'fralda fraldas toalhitas bebe nappy nappies diaper diapers wipes baby',
  pets:'gato gatos cao caes racao areia petisco cat dog pet litter',
};
const LOOK=new Map();for(const [a,ws] of Object.entries(WORDS))for(const w of ws.split(' '))if(!LOOK.has(w))LOOK.set(w,a);
// a word on the list and one in the dictionary: the same, its plural, or (long words) the start of it
const fits=(w,k)=>w===k||w===k+'s'||w===k+'es'||(k.length>=5&&w.startsWith(k));
const KEYS=[...LOOK.keys()];

export const aisleKey=fold;
// the aisle of a thing on a list
export function aisleOf(text,amap){
  const t=fold(text);if(!t)return 'other';
  if(amap&&amap[t]&&AISLES.includes(amap[t]))return amap[t];
  for(const [p,a] of PHRASES)if(t.includes(p))return a;
  for(const w of t.split(/[^a-z0-9]+/)){if(w.length<2)continue;if(LOOK.has(w))return LOOK.get(w);const k=KEYS.find(k=>fits(w,k));if(k)return LOOK.get(k)}
  return 'other';
}
// a list's items in aisles, in the shop's order: [{aisle, items}] (only aisles with something in them;
// within an aisle, the list's own order)
export function byAisle(items,amap){
  const g=new Map();for(const i of items){const a=aisleOf(i.text,amap);if(!g.has(a))g.set(a,[]);g.get(a).push(i)}
  return AISLES.filter(a=>g.has(a)).map(a=>({aisle:a,items:g.get(a)}));
}
// the list's memory of where things go, with one thing moved (at most 300 remembered)
export function moveTo(amap,text,aisle){
  const m={...(amap||{})},k=fold(text);if(!k||!AISLES.includes(aisle))return m;
  delete m[k];m[k]=aisle;
  const keys=Object.keys(m);for(const x of keys.slice(0,Math.max(0,keys.length-300)))delete m[x];
  return m;
}
// a list's memory from outside, checked
export function cleanAmap(x){
  const m={};if(!x||typeof x!=='object')return m;
  for(const [k,v] of Object.entries(x).slice(-300))if(typeof k==='string'&&k.length<=300&&AISLES.includes(v))m[fold(k)]=v;
  return m;
}
